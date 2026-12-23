/**
 * ABP Reference — adapters/reflex.ts
 * Camada reflexa: converte eventos de voz (VAD / áudio do agente) direto em estado básico,
 * sem esperar o LLM.
 *
 * Quem chama deve descartar eventos de áudio de turnos cancelados (ex.: um `agentAudioStart`
 * atrasado após barge-in): os eventos não trazem id de turno, então o reflexo não os distingue.
 */

import type { BasicState } from "../runtime/behavior.js";

export type VoiceEvent = "userSpeechStart" | "userSpeechEnd" | "agentAudioStart" | "agentAudioEnd";

const STATE_FOR: Record<VoiceEvent, BasicState> = {
  userSpeechStart: "listening", // vale também no barge-in (usuário interrompe o agente)
  userSpeechEnd: "thinking",
  agentAudioStart: "speaking",
  agentAudioEnd: "idle",
};

/**
 * `sendState` envia o intent de estado (ex.: `{ target: "state", state }`).
 * O estado corrente é o último enviado por este reflexo; o mesmo estado não é reenviado.
 */
export function createReflex(
  sendState: (state: BasicState) => void,
  opts: { initialState?: BasicState } = {},
): (event: VoiceEvent) => void {
  let current: BasicState = opts.initialState ?? "idle";
  return (event) => {
    // Após barge-in, o fim do áudio interrompido não pode derrubar "listening"/"thinking".
    if (event === "agentAudioEnd" && current !== "speaking") return;
    // O fim da fala só vale se ainda ouvimos: o agente pode já estar falando.
    if (event === "userSpeechEnd" && current !== "listening") return;
    const next = STATE_FOR[event];
    if (next === current) return;
    current = next;
    sendState(next);
  };
}
