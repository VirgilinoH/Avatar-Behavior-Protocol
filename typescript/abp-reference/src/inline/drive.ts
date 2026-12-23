/**
 * Consumo do stream de tokens do LLM: texto vai ao callback na hora, intenções são enviadas
 * no mesmo instante em que as tags fecham, sem esperar o resto do stream.
 *
 * Métricas medidas a partir do início da chamada, com o relógio injetado (`now`).
 */

import type { InlineParser } from "./parser.js";

export interface DriveIntent {
  /** id devolvido por sendIntent (usado para casar com intent.outcome). */
  id: string;
  body: Record<string, unknown>;
  /** Instante do envio, em ms desde o início da chamada. */
  sentMs: number;
}

export interface DriveResult {
  /** Primeiro texto emitido (ms desde o início), ou null se nunca houve texto. */
  firstTextMs: number | null;
  /** Primeira intenção enviada (ms desde o início), ou null se nunca houve intenção. */
  firstIntentMs: number | null;
  intents: DriveIntent[];
  /** Texto final, sem as tags. */
  text: string;
}

export async function drive(
  stream: AsyncIterable<string>,
  parser: InlineParser,
  sendIntent: (body: Record<string, unknown>) => string,
  onText: (text: string) => void,
  now: () => number,
): Promise<DriveResult> {
  const start = now();
  let firstTextMs: number | null = null;
  let firstIntentMs: number | null = null;
  const intents: DriveIntent[] = [];
  let text = "";

  const handle = (outs: ReturnType<InlineParser["push"]>) => {
    for (const out of outs) {
      const t = now() - start;
      if (out.kind === "text") {
        if (firstTextMs === null) firstTextMs = t;
        text += out.text;
        onText(out.text);
      } else {
        // Envio síncrono: nenhuma espera entre chunks, o texto continua fluindo.
        if (firstIntentMs === null) firstIntentMs = t;
        intents.push({ id: sendIntent(out.body), body: out.body, sentMs: t });
      }
    }
  };

  for await (const chunk of stream) {
    handle(parser.push(chunk));
  }
  handle(parser.end());

  return { firstTextMs, firstIntentMs, intents, text };
}
