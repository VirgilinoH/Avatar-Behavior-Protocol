/**
 * Testes do adaptador TalkingHead (public/abp-talkinghead.js) com um `head` falso
 * que só registra as chamadas. Não carrega o TalkingHead nem acessa a rede.
 */
import assert from "node:assert";
import { EMOTIONS } from "../core/catalog.js";
import { ARIA_MANIFEST } from "../runtime/manifest.js";

// Import por URL: o módulo é um JS estático servido ao navegador, fora do rootDir.
const { createTalkingHeadAdapter } = await import(
  new URL("../../public/abp-talkinghead.js", import.meta.url).href
);

// Nomes reais do TalkingHead 1.8.2 (animMoods, gestureTemplates, animEmojis).
const MOODS = ["neutral", "happy", "angry", "sad", "fear", "disgust", "love", "sleep"];
const GESTURES = ["handup", "index", "ok", "thumbup", "thumbdown", "side", "shrug", "namaste"];
const EMOJIS = ["👋", "😊", "😱", "yes"];

function fake() {
  const calls: [string, ...unknown[]][] = [];
  const rec = (name: string) => (...args: unknown[]) => void calls.push([name, ...args]);
  const head = {
    setMood: rec("setMood"),
    playGesture: rec("playGesture"),
    stopGesture: rec("stopGesture"),
    lookAtCamera: rec("lookAtCamera"),
    makeEyeContact: rec("makeEyeContact"),
    lookAhead: rec("lookAhead"),
  };
  return { calls, adapter: createTalkingHeadAdapter(head) };
}

const emotion = (...names: string[]) => ({
  type: "modulation.emotion",
  body: { active: names.map((quality) => ({ quality, intensity: "moderate" })) },
});

// Toda emoção do catálogo vira um humor válido.
for (const name of Object.keys(EMOTIONS)) {
  const { calls, adapter } = fake();
  adapter.handle(emotion(name));
  assert.strictEqual(calls.length, 1, name);
  assert.strictEqual(calls[0][0], "setMood", name);
  assert.ok(MOODS.includes(calls[0][1] as string), `${name} -> ${calls[0][1]}`);
}

// Vale a emoção mais recente (última da lista); humor igual não é reenviado.
{
  const { calls, adapter } = fake();
  adapter.handle(emotion("neutral", "joy"));
  adapter.handle(emotion("excitement")); // mesmo humor
  adapter.handle(emotion("joy", "neutral"));
  adapter.handle(emotion("sadness"));
  adapter.handle(emotion("affection"));
  assert.deepStrictEqual(calls.map((c) => c[1]), ["happy", "neutral", "sad", "love"]);
}

// Todo gesto e expressão da Aria toca um gesto/emoji real, com a duração do runtime.
for (const kind of ["gesture", "expression"]) {
  const repertoire = ARIA_MANIFEST.capabilities.find((c) => c.name === kind)!.params.repertoire as string[];
  for (const name of repertoire) {
    const { calls, adapter } = fake();
    adapter.handle({ type: "episode.started", body: { kind, name } });
    assert.strictEqual(calls.length, 1, name);
    assert.strictEqual(calls[0][0], "playGesture", name);
    assert.ok([...GESTURES, ...EMOJIS].includes(calls[0][1] as string), `${name} -> ${calls[0][1]}`);
    assert.strictEqual(calls[0][2], kind === "gesture" ? 2 : 1.5, name);
  }
}

// Fim antecipado interrompe o gesto; fim natural deixa o timer do TalkingHead agir.
{
  const { calls, adapter } = fake();
  adapter.handle({ type: "episode.ended", body: { kind: "gesture", name: "wave", end: "completed" } });
  assert.strictEqual(calls.length, 0);
  for (const end of ["interrupted", "cancelled", "failed"]) {
    adapter.handle({ type: "episode.ended", body: { kind: "gesture", name: "wave", end } });
  }
  assert.deepStrictEqual(calls.map((c) => c[0]), ["stopGesture", "stopGesture", "stopGesture"]);
}

// Estados viram direção do olhar; repetição do mesmo estado não faz nada.
{
  const { calls, adapter } = fake();
  const state = (to: string) => adapter.handle({ type: "state.changed", body: { to } });
  state("listening");
  state("listening");
  assert.deepStrictEqual(calls.map((c) => c[0]), ["lookAtCamera", "makeEyeContact"]);
  calls.length = 0;
  state("thinking");
  state("speaking");
  state("idle");
  assert.deepStrictEqual(calls.map((c) => c[0]), ["lookAhead", "lookAtCamera"]);
}

// Nomes e eventos desconhecidos são ignorados.
{
  const { calls, adapter } = fake();
  adapter.handle(emotion("nostalgia"));
  adapter.handle(emotion("constructor"));
  adapter.handle(emotion());
  adapter.handle({ type: "episode.started", body: { kind: "gesture", name: "moonwalk" } });
  adapter.handle({ type: "episode.started", body: { kind: "gesture", name: "toString" } });
  adapter.handle({ type: "state.changed", body: { to: "dancing" } });
  adapter.handle({ type: "session.closed", body: {} });
  assert.deepStrictEqual(calls, []);
}

console.log("talkinghead.test: ok");
