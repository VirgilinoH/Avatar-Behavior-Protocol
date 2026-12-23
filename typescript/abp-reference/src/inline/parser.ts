/**
 * Parser de tags inline para o stream de tokens do LLM.
 *
 * Separa texto normal de tags como `<joy>`, `<joy:strong>` ou `<wave>`.
 * Cada tag reconhecida vira uma intenção ABP (mesmo formato de python/abp/client.py);
 * o resto volta como texto, na ordem em que chegou.
 *
 * Regras:
 * - tag quebrada entre chunks continua valendo;
 * - tag desconhecida e "<" solto passam como texto;
 * - texto sai o mais cedo possível: só um prefixo que pode virar tag fica segurado,
 *   com no máximo MAX_HOLD caracteres.
 */

export type Out =
  | { kind: "text"; text: string }
  | { kind: "intent"; body: Record<string, unknown> };

export interface InlineVocab {
  emotions: string[];
  gestures: string[];
  expressions: string[];
}

export interface InlineParser {
  push(chunk: string): Out[];
  end(): Out[];
}

const MAX_HOLD = 32;
const INTENSITIES = ["subtle", "moderate", "strong"];

export function createInlineParser(vocab: InlineVocab): InlineParser {
  // Texto de uma tag em andamento, começando por "<". null quando não há tag aberta.
  let pending: string | null = null;

  /** Corpo da tag (sem "<" e ">") pode ainda virar uma tag válida? */
  function isPrefixAlive(body: string): boolean {
    const colon = body.indexOf(":");
    if (colon >= 0) {
      // Só emoções aceitam intensidade.
      const name = body.slice(0, colon);
      const level = body.slice(colon + 1);
      return (
        vocab.emotions.includes(name) && INTENSITIES.some((lv) => lv.startsWith(level))
      );
    }
    if (body === "") return true;
    return [...vocab.emotions, ...vocab.gestures, ...vocab.expressions].some((name) =>
      name.startsWith(body),
    );
  }

  /** Converte o corpo de uma tag completa em intenção, ou null se for desconhecida. */
  function resolve(body: string): Out | null {
    const colon = body.indexOf(":");
    if (colon >= 0) {
      const name = body.slice(0, colon);
      const level = body.slice(colon + 1);
      if (!vocab.emotions.includes(name) || !INTENSITIES.includes(level)) return null;
      return emotionIntent(name, level);
    }
    if (vocab.emotions.includes(body)) return emotionIntent(body, "moderate");
    if (vocab.gestures.includes(body)) return episodeIntent("gesture", body);
    if (vocab.expressions.includes(body)) return episodeIntent("expression", body);
    return null;
  }

  function emotionIntent(quality: string, intensity: string): Out {
    return {
      kind: "intent",
      body: { target: "modulation", emotion: [{ quality, intensity }] },
    };
  }

  function episodeIntent(kind: "gesture" | "expression", name: string): Out {
    return {
      kind: "intent",
      body: { target: "episode", episode: { kind, name }, priority: "normal" },
    };
  }

  /** Acrescenta texto; funde com o último item se for texto também, para manter a saída enxuta. */
  function emitText(outs: Out[], text: string): void {
    if (text === "") return;
    const last = outs[outs.length - 1];
    if (last?.kind === "text") {
      last.text += text;
    } else {
      outs.push({ kind: "text", text });
    }
  }

  function step(outs: Out[], chunk: string): void {
    for (const ch of chunk) {
      if (pending === null) {
        if (ch === "<") {
          pending = "<";
        } else {
          emitText(outs, ch);
        }
        continue;
      }

      if (ch === "<") {
        // Um "<" nunca cabe dentro de tag: o pendente era texto.
        emitText(outs, pending);
        pending = "<";
        continue;
      }

      if (ch === ">") {
        const intentOut = resolve(pending.slice(1));
        if (intentOut) {
          outs.push(intentOut);
        } else {
          emitText(outs, pending + ">");
        }
        pending = null;
        continue;
      }

      const candidate = pending + ch;
      if (candidate.length <= MAX_HOLD && isPrefixAlive(candidate.slice(1))) {
        pending = candidate;
      } else {
        // Não pode mais virar tag (ou estourou o limite): sai como texto.
        emitText(outs, candidate);
        pending = null;
      }
    }
  }

  return {
    push(chunk: string): Out[] {
      const outs: Out[] = [];
      step(outs, chunk);
      return outs;
    },
    end(): Out[] {
      const outs: Out[] = [];
      if (pending !== null) {
        emitText(outs, pending);
        pending = null;
      }
      return outs;
    },
  };
}
