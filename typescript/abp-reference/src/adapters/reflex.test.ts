/**
 * Testes da camada reflexa: eventos de voz -> estado básico do avatar, sem LLM.
 */

import assert from "node:assert/strict";
import type { BasicState } from "../runtime/behavior.js";
import { createReflex } from "./reflex.js";

function setup(initialState?: BasicState) {
  const sent: BasicState[] = [];
  const reflex = createReflex((s) => sent.push(s), initialState ? { initialState } : undefined);
  return { sent, reflex };
}

function testFullTurn() {
  const { sent, reflex } = setup();
  reflex("userSpeechStart");
  reflex("userSpeechEnd");
  reflex("agentAudioStart");
  reflex("agentAudioEnd");
  assert.deepEqual(sent, ["listening", "thinking", "speaking", "idle"]);
}

function testNoResend() {
  const { sent, reflex } = setup();
  reflex("agentAudioEnd"); // já está idle
  reflex("userSpeechStart");
  reflex("userSpeechStart");
  assert.deepEqual(sent, ["listening"]);

  const other = setup("speaking");
  other.reflex("agentAudioStart");
  assert.deepEqual(other.sent, []);
}

function testBargeIn() {
  const { sent, reflex } = setup();
  reflex("agentAudioStart");
  reflex("userSpeechStart");
  // O fim do áudio interrompido chega depois: não pode tirar o avatar de "listening".
  reflex("agentAudioEnd");
  assert.deepEqual(sent, ["speaking", "listening"]);
}

function testSpeechEndOnlyFromListening() {
  // O áudio do agente começa antes de o VAD fechar a fala do usuário.
  const { sent, reflex } = setup();
  reflex("userSpeechStart");
  reflex("agentAudioStart");
  reflex("userSpeechEnd");
  reflex("agentAudioEnd");
  assert.deepEqual(sent, ["listening", "speaking", "idle"]);
}

function main() {
  testFullTurn();
  testNoResend();
  testBargeIn();
  testSpeechEndOnlyFromListening();
  console.log("✔ reflex.test.ts: all reflex assertions passed");
}

main();
