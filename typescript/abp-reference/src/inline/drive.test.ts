/**
 * Testes do drive (consumo do stream + envio de intenções) com relógio falso (zero rede, sem framework).
 */

import assert from "node:assert/strict";
import { createInlineParser } from "./parser.js";
import { drive } from "./drive.js";

const vocab = {
  emotions: ["joy", "sad"],
  gestures: ["wave", "nod"],
  expressions: ["smile"],
};

async function* chunksWithClock(
  setClock: (t: number) => void,
  script: [number, string][],
): AsyncGenerator<string> {
  for (const [t, chunk] of script) {
    setClock(t);
    yield chunk;
  }
}

async function testMetricsAndOrder() {
  let clock = 0;
  const now = () => clock;
  const log: string[] = [];
  let seq = 0;
  const sent: { body: Record<string, unknown> }[] = [];

  const stream = chunksWithClock((t) => (clock = t), [
    [10, "Oi "],
    [40, "<joy"],
    [50, ":strong> tudo"],
    [60, " <wave>"],
  ]);

  const result = await drive(
    stream,
    createInlineParser(vocab),
    (body) => {
      sent.push({ body });
      log.push(`intent:${JSON.stringify(body)}`);
      return `i-${++seq}`;
    },
    (text) => log.push(`text:${text}`),
    now,
  );

  // Texto sai no primeiro chunk, antes de qualquer tag completar.
  assert.equal(result.firstTextMs, 10);
  // Primeira intenção sai quando a tag "<joy:strong>" fecha (t=50).
  assert.equal(result.firstIntentMs, 50);
  assert.equal(result.text, "Oi  tudo ");
  assert.deepEqual(
    result.intents.map((i) => [i.id, i.sentMs]),
    [
      ["i-1", 50],
      ["i-2", 60],
    ],
  );
  assert.deepEqual(result.intents[0].body, {
    target: "modulation",
    emotion: [{ quality: "joy", intensity: "strong" }],
  });
  assert.deepEqual(sent.length, 2);
  // Ordem preservada entre texto e intenções.
  assert.deepEqual(log, [
    "text:Oi ",
    `intent:${JSON.stringify(result.intents[0].body)}`,
    "text: tudo",
    "text: ",
    `intent:${JSON.stringify(result.intents[1].body)}`,
  ]);
}

async function testEndFlushesHeldPrefix() {
  let clock = 0;
  const result = await drive(
    chunksWithClock((t) => (clock = t), [
      [5, "fim <jo"],
      [9, ""],
    ]),
    createInlineParser(vocab),
    () => "x",
    () => {},
    () => clock,
  );
  // "<jo" ficou segurado como prefixo de tag; end() devolve como texto.
  assert.equal(result.text, "fim <jo");
  assert.equal(result.firstIntentMs, null);
  assert.equal(result.intents.length, 0);
}

async function testEmptyStream() {
  const result = await drive(
    chunksWithClock(() => {}, []),
    createInlineParser(vocab),
    () => "x",
    () => {},
    () => 0,
  );
  assert.deepEqual(result, { firstTextMs: null, firstIntentMs: null, intents: [], text: "" });
}

async function testIntentsOnlyHaveNoText() {
  let clock = 0;
  const result = await drive(
    chunksWithClock((t) => (clock = t), [[3, "<wave>"]]),
    createInlineParser(vocab),
    () => "i-1",
    () => {},
    () => clock,
  );
  assert.equal(result.firstTextMs, null);
  assert.equal(result.firstIntentMs, 3);
  assert.equal(result.text, "");
}

async function main() {
  await testMetricsAndOrder();
  await testEndFlushesHeldPrefix();
  await testEmptyStream();
  await testIntentsOnlyHaveNoText();
  console.log("✔ drive.test.ts: all drive assertions passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
