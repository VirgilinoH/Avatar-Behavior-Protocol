/**
 * ABP Reference — adaptador de eventos ABP para o TalkingHead 1.8.2
 * (https://github.com/met4citizen/TalkingHead, MIT).
 *
 * `createTalkingHeadAdapter(head)` devolve `handle({ type, body })`.
 * Só usa métodos públicos documentados: setMood, playGesture, stopGesture,
 * lookAtCamera, makeEyeContact e lookAhead. O lip sync fica com o áudio do
 * próprio TalkingHead. Nomes desconhecidos são ignorados.
 */

// Emoção ABP -> humor do TalkingHead. Ele só tem 8 humores e não tem
// intensidade, então várias emoções compartilham um humor (ou ficam neutras).
const MOODS = {
  joy: "happy",
  interest: "happy",
  serenity: "neutral",
  surprise: "neutral", // não há humor de surpresa
  neutral: "neutral",
  concern: "sad",
  sadness: "sad",
  frustration: "angry",
  excitement: "happy",
  amusement: "happy",
  pride: "happy",
  affection: "love",
  confusion: "neutral",
  embarrassment: "sad",
  boredom: "neutral", // "sleep" fecharia os olhos
  fear: "fear",
};

// Gesto/expressão da Aria -> gesto de mão ou emoji animado aceito por playGesture.
const EPISODES = {
  gesture: {
    wave: "👋", // mão levantada
    point: "index",
    nod: "yes", // aceno de cabeça
  },
  expression: {
    greeting: "👋",
    smile: "😊",
    surprise: "😱", // o único emoji disponível com olhos arregalados
  },
};

// Segundos, iguais à duração dos episódios no runtime.
const DURATION_S = { gesture: 2, expression: 1.5 };

// Estado -> para onde o avatar olha. `idle` fica com a animação padrão.
const STATES = {
  idle: () => {},
  listening: (head) => {
    head.lookAtCamera(500);
    head.makeEyeContact(5000);
  },
  thinking: (head) => head.lookAhead(2000),
  speaking: (head) => head.lookAtCamera(500),
};

const own = (map, key) => (map && Object.hasOwn(map, key) ? map[key] : undefined);

export function createTalkingHeadAdapter(head) {
  let mood;
  let state;

  return {
    handle(event) {
      const body = event?.body ?? {};
      switch (event?.type) {
        case "state.changed": {
          const look = own(STATES, body.to);
          if (!look || body.to === state) return;
          state = body.to;
          look(head);
          return;
        }
        case "modulation.emotion": {
          // O runtime põe a emoção mais recente no fim da lista.
          const next = own(MOODS, body.active?.at(-1)?.quality);
          if (!next || next === mood) return;
          mood = next;
          head.setMood(next);
          return;
        }
        case "episode.started": {
          const name = own(own(EPISODES, body.kind), body.name);
          if (name) head.playGesture(name, DURATION_S[body.kind]);
          return;
        }
        case "episode.ended":
          // Fim natural: o próprio TalkingHead encerra pela duração.
          if (body.end !== "completed") head.stopGesture();
          return;
      }
    },
  };
}
