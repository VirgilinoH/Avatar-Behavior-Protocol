/**
 * Demo inline: runtime ABP in-process (InMemoryTransport + manifesto da Aria), stream com tags
 * e medição de latência. Sem rede: o LLM só entra por endpoint local OpenAI-compatível
 * (ABP_LLM_URL + ABP_LLM_MODEL, ex.: Ollama); sem essas variáveis, roteiro fixo.
 *
 * Nota: o transporte é em memória, então o RTT medido é o custo de processamento do runtime,
 * não de rede.
 */

import { InMemoryTransport } from "../core/transport.js";
import { ARIA_MANIFEST } from "../runtime/manifest.js";
import { AbpRuntime } from "../runtime/runtime.js";
import { drive, DriveIntent } from "./drive.js";
import { createInlineParser, InlineVocab } from "./parser.js";

const CHUNK_DELAY_MS = 30;

// Roteiro fixo, quebrado de propósito no meio das tags (o parser precisa juntar).
const SCRIPT_FALA = [
  "Oi, eu sou a ", "Aria. ", "<wa", "ve>", " Que bom ", "te ver ",
  "<joy:strong>", " hoje! ", "<smi", "le>", " Quer ", "conversar ",
  "sobre ", "o ", "<inter", "est>", " projeto? ", "<po", "int>",
  " Ele está aqui. ", "<nod>", " Pode ", "perguntar.",
];

// Segunda cena: estado "listening" não admite gestos (ABP-0008 §4.1), então as tags são recusadas.
const SCRIPT_OUVINDO = ["Estou ", "ouvindo. ", "<wa", "ve>", " Continue ", "<nod>", " por favor."];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function* scripted(chunks: string[]): AsyncGenerator<string> {
  for (const chunk of chunks) {
    await sleep(CHUNK_DELAY_MS);
    yield chunk;
  }
}

/** Stream do LLM via endpoint OpenAI-compatível local (SSE, chat/completions com stream=true). */
const LLM_TIMEOUT_MS = 60_000;

async function* llmChunks(url: string, model: string, system: string, user: string): AsyncGenerator<string> {
  const res = await fetch(`${url.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS), // aborta também um stream que parou no meio
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok || !res.body) throw new Error(`LLM respondeu HTTP ${res.status}`);
  const decoder = new TextDecoder();
  let buf = "";
  for await (const bytes of res.body) {
    buf += decoder.decode(bytes, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      const delta = JSON.parse(data).choices?.[0]?.delta?.content;
      if (delta) yield delta as string;
    }
  }
}

function systemPrompt(vocab: InlineVocab): string {
  return [
    "Você é a Aria, um avatar. Responda em português, em 2 a 3 frases.",
    "Você pode marcar sua reação com tags entre < e >, usando só estas:",
    `emoções (<nome> ou <nome:subtle|moderate|strong>): ${vocab.emotions.join(", ")}`,
    `gestos: ${vocab.gestures.join(", ")}`,
    `expressões: ${vocab.expressions.join(", ")}`,
  ].join("\n");
}

function label(i: DriveIntent): string {
  const b = i.body as any;
  if (b.target === "modulation") {
    const e = b.emotion[0];
    return `emoção ${e.quality}/${e.intensity}`;
  }
  return `${b.episode.kind} ${b.episode.name}`;
}

async function main() {
  const runtime = new AbpRuntime().registerAvatar(ARIA_MANIFEST);
  const [client, server] = InMemoryTransport.createPair();
  const inbox: any[] = [];
  const outcomeAt = new Map<string, number>();
  client.onMessage((raw) => {
    const msg = JSON.parse(raw);
    inbox.push(msg);
    if (msg.type === "intent.outcome") outcomeAt.set(msg.body.intent, performance.now());
  });
  runtime.connect("aria", server);

  let seq = 0;
  let session: string | undefined;
  const send = (family: string, type: string, body: Record<string, unknown>): string => {
    const id = `c-${++seq}`;
    client.send(
      JSON.stringify({ abp: "1.0", id, family, type, seq, ts: new Date().toISOString(), ...(session ? { session } : {}), body }),
    );
    return id;
  };
  const waitFor = async (pred: () => boolean, what: string) => {
    const deadline = performance.now() + 3000;
    while (!pred()) {
      if (performance.now() > deadline) throw new Error(`timeout esperando ${what}`);
      await sleep(5);
    }
  };

  // Handshake e negociação.
  send("control", "hello", { client: "demo-inline", protocolVersions: ["1.0"], nonce: "demo" });
  await waitFor(() => inbox.some((m) => m.type === "hello"), "hello");
  session = inbox.find((m) => m.type === "hello").session;
  send("control", "negotiate", { required: ["emotion"], desired: ["gesture", "expression"] });
  await waitFor(() => inbox.some((m) => m.type === "negotiated"), "negotiated");
  const vigent = inbox.find((m) => m.type === "negotiated").body.vigentSet;

  // Vocabulário vem só do que foi negociado. "surprise" existe como emoção e como expressão;
  // o parser trata como emoção, então a expressão homônima é omitida do vocabulário.
  const cap = (name: string) => vigent.capabilities.find((c: any) => c.name === name)?.params ?? {};
  const emotions: string[] = cap("emotion").qualities ?? [];
  const gestures: string[] = cap("gesture").repertoire ?? [];
  const expressions: string[] = (cap("expression").repertoire ?? []).filter((e: string) => !emotions.includes(e));
  const vocab: InlineVocab = { emotions, gestures, expressions };

  const llmUrl = process.env.ABP_LLM_URL;
  const llmModel = process.env.ABP_LLM_MODEL;
  const useLlm = Boolean(llmUrl && llmModel);
  console.log(`modo: ${useLlm ? `LLM local (${llmModel})` : "roteiro fixo (sem ABP_LLM_URL/ABP_LLM_MODEL)"}`);
  console.log(`vocabulário negociado: emoções=${emotions.length}, gestos=[${gestures}], expressões=[${expressions}]`);

  // Envia um estado e espera o desfecho.
  const setState = async (state: string) => {
    const id = send("request", "intent", { target: "state", state });
    await waitFor(() => outcomeAt.has(id), `desfecho de state ${state}`);
    const out = inbox.find((m) => m.type === "intent.outcome" && m.body.intent === id);
    console.log(`estado -> ${state}: ${out.body.outcome}${out.body.detail ? ` (${out.body.detail})` : ""}`);
  };

  const sentAt = new Map<string, number>();
  const runScenario = async (titulo: string, source: AsyncIterable<string>, roteiro: boolean) => {
    console.log(`\n=== ${titulo} ===`);
    const t0 = performance.now();
    const result = await drive(
      source,
      createInlineParser(vocab),
      (body) => {
        const id = send("request", "intent", body);
        sentAt.set(id, performance.now());
        return id;
      },
      (text) => process.stdout.write(text),
      () => performance.now() - t0,
    );
    process.stdout.write("\n");
    const ids = result.intents.map((i) => i.id);
    await waitFor(() => ids.every((id) => outcomeAt.has(id)), "desfechos");

    const origem = roteiro ? ` (atraso roteirizado de ${CHUNK_DELAY_MS} ms por trecho, não é LLM)` : "";
    console.log(`primeiro texto: ${result.firstTextMs?.toFixed(1) ?? "-"} ms${origem}`);
    console.log(`primeira intenção enviada: ${result.firstIntentMs?.toFixed(1) ?? "-"} ms`);
    console.log("intenções (enviada em ms | desfecho | ida e volta in-process em ms):");
    for (const i of result.intents) {
      const out = inbox.find((m) => m.type === "intent.outcome" && m.body.intent === i.id);
      const rtt = (outcomeAt.get(i.id)! - sentAt.get(i.id)!).toFixed(3);
      const cat = out.body.refusalCategory ? ` [${out.body.refusalCategory}]` : "";
      const det = out.body.detail ? ` — ${out.body.detail}` : "";
      console.log(`  ${i.sentMs.toFixed(1).padStart(7)} | ${label(i)} -> ${out.body.outcome}${cat}${det} | ${rtt}`);
    }
    return result;
  };

  // Cena 1: estado speaking admite gestos.
  await setState("speaking");
  const system = systemPrompt(vocab);
  const fala = useLlm
    ? llmChunks(llmUrl!, llmModel!, system, "Apresente-se em uma frase e reaja com entusiasmo.")
    : scripted(SCRIPT_FALA);
  await runScenario("cena 1: fala (speaking)", fala, !useLlm);

  // Cena 2: estado listening recusa gestos; o demo mostra a recusa como ela veio.
  await setState("listening");
  await runScenario(`cena 2: escuta (listening)${useLlm ? ", roteiro fixo" : ""}`, scripted(SCRIPT_OUVINDO), true);

  client.close();
  await sleep(10);
  runtime.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
