/**
 * Testes unitários do BehaviorEngine (sem sockets): validação atômica de modulação
 * e desfecho de composite (ABP-0008 §3.2).
 */

import assert from "node:assert/strict";
import { ARIA_MANIFEST } from "./manifest.js";
import { BehaviorEngine, BehaviorEvents, BasicState, Cause, Episode } from "./behavior.js";

interface Recorder extends BehaviorEvents {
  emotionEvents: number;
  stateEvents: number;
  episodeEvents: number;
}

function makeEngine(): { engine: BehaviorEngine; rec: Recorder } {
  const rec: Recorder = {
    emotionEvents: 0,
    stateEvents: 0,
    episodeEvents: 0,
    onStateChanged(_from: BasicState, _to: BasicState, _cause: Cause) {
      rec.stateEvents++;
    },
    onEpisodeStarted(_ep: Episode, _cause: Cause) {
      rec.episodeEvents++;
    },
    onEpisodeEnded(_ep: Episode, _end: string, _by?: string) {},
    onEmotionChanged(_active, _replaced) {
      rec.emotionEvents++;
    },
  };
  return { engine: new BehaviorEngine(ARIA_MANIFEST, rec), rec };
}

function snapshot(engine: BehaviorEngine) {
  return JSON.stringify({ emotions: engine.emotions, attention: engine.attention, presence: engine.presence, state: engine.state });
}

// ---- 1. Modulação: valida emoção E atenção antes de aplicar qualquer uma ----
{
  // Emoção válida + atenção inválida: recusa sem alterar estado nem emitir evento.
  const { engine, rec } = makeEngine();
  const before = snapshot(engine);
  const d = engine.decide("i-1", undefined, {
    target: "modulation",
    emotion: [{ quality: "joy", intensity: "moderate" }],
    attention: { target: "nobody" },
  });
  assert.equal(d.outcome, "refused");
  assert.equal(d.refusalCategory, "capability");
  assert.equal(snapshot(engine), before, "refused modulation must not change any state");
  assert.equal(rec.emotionEvents, 0, "refused modulation must not emit emotion event");
}

{
  // Emoção inválida + atenção válida: recusa e a atenção também não muda.
  const { engine, rec } = makeEngine();
  const before = snapshot(engine);
  const d = engine.decide("i-2", undefined, {
    target: "modulation",
    emotion: [{ quality: "not-a-quality", intensity: "moderate" }],
    attention: { target: "interlocutor" },
  });
  assert.equal(d.outcome, "refused");
  assert.equal(snapshot(engine), before);
  assert.equal(engine.attention, "diffuse");
  assert.equal(rec.emotionEvents, 0);
}

{
  // Ambas válidas: aplica as duas e emite o evento de emoção.
  const { engine, rec } = makeEngine();
  const d = engine.decide("i-3", undefined, {
    target: "modulation",
    emotion: [{ quality: "joy", intensity: "moderate" }],
    attention: { target: "interlocutor" },
  });
  assert.equal(d.outcome, "accepted");
  assert.equal(engine.attention, "interlocutor");
  assert.deepEqual(engine.emotions.map((e) => e.quality), ["neutral", "joy"]); // neutral não contradiz joy
  assert.equal(rec.emotionEvents, 1);
}

// ---- 2. Composite: desfecho agregado ----
{
  // Todas as partes recusadas -> refused, mantendo refusalCategory.
  const { engine } = makeEngine();
  const d = engine.decide("i-4", undefined, {
    target: "composite",
    parts: [
      { target: "modulation", emotion: [{ quality: "bogus", intensity: "moderate" }] },
      { target: "state", state: "not-a-state" },
    ],
  });
  assert.equal(d.outcome, "refused");
  assert.equal(d.refusalCategory, "capability");
  assert.equal(d.delta, undefined);
}

{
  // Parte recusada por estado (episódio inadmissível) mantém a categoria "state".
  const { engine } = makeEngine(); // estado inicial idle: gesto não é admissível
  const d = engine.decide("i-5", undefined, {
    target: "composite",
    parts: [{ target: "episode", episode: { kind: "gesture", name: "wave" } }],
  });
  assert.equal(d.outcome, "refused");
  assert.equal(d.refusalCategory, "state");
}

{
  // Mistura: uma aceita e uma recusada -> degraded com composite-partial.
  const { engine } = makeEngine();
  const d = engine.decide("i-6", undefined, {
    target: "composite",
    parts: [
      { target: "state", state: "listening" },
      { target: "modulation", emotion: [{ quality: "bogus", intensity: "moderate" }] },
    ],
  });
  assert.equal(d.outcome, "degraded");
  assert.equal(d.delta, "composite-partial");
  assert.equal(engine.state, "listening", "accepted part must still be applied");
}

{
  // Todas aceitas -> accepted, sem delta.
  const { engine } = makeEngine();
  const d = engine.decide("i-7", undefined, {
    target: "composite",
    parts: [
      { target: "state", state: "listening" },
      { target: "modulation", emotion: [{ quality: "joy", intensity: "subtle" }] },
    ],
  });
  assert.equal(d.outcome, "accepted");
  assert.equal(d.delta, undefined);
}

{
  // Composite vazio -> refused com categoria capability.
  const { engine } = makeEngine();
  const d = engine.decide("i-8", undefined, { target: "composite", parts: [] });
  assert.equal(d.outcome, "refused");
  assert.equal(d.refusalCategory, "capability");
  const d2 = engine.decide("i-9", undefined, { target: "composite" });
  assert.equal(d2.outcome, "refused");
  assert.equal(d2.refusalCategory, "capability");
}

console.log("✔ behavior.test.ts: modulation atomicity and composite outcome assertions passed");
