// Cliente ABP real: uma sessão WebSocket por avatar em /abp/<id>.
// A animação muda somente a partir dos eventos devolvidos pelo runtime.
import { createInlineParser } from "/lib/inline-parser.js";

const AVATARS = ["pingo", "lia", "zeca"];
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const OUTCOMES = { accepted: "aceito", adapted: "adaptado", degraded: "degradado", refused: "recusado", expired: "expirado" };
const REASONS = { capability: "capacidade não disponível", state: "não admitido neste estado", conflict: "conflito com outro episódio" };

/** Descrição curta de um intent para o cartão. */
function describe(body) {
  if (body.target === "state") return `estado ${body.state}`;
  if (body.target === "episode") return `${body.episode.kind} ${body.episode.name}`;
  if (body.emotion) return `emoção ${body.emotion[0].quality} (${body.emotion[0].intensity})`;
  return `atenção ${body.attention.target}`;
}

class AvatarSession {
  constructor(manifest, svgText) {
    this.id = manifest.identity.avatarId;
    this.token = null;
    this.sessionId = null;
    this.active = false;
    this.retry = 500;
    this.pending = new Map(); // id do intent -> body, até chegar o intent.outcome
    this.card = el("article", { className: "card off", id: `card-${this.id}` });
    this.card.innerHTML = `<h2>${manifest.identity.name} <small>${manifest.identity.profile}</small></h2>
      <div class="conn">conectando…</div><div class="stage"></div>
      <div class="meta">Negociado: <b class="caps">-</b></div>
      <div class="meta">Estado: <b class="st">-</b></div>
      <div class="outcome">Nenhum intent enviado.</div>`;
    this.card.querySelector(".stage").innerHTML = svgText;
    this.svg = this.card.querySelector("svg");
    $("cards").append(this.card);
    this.connect();
    this.watch();
  }

  /**
   * Espelha o que OUTRAS sessões fazem neste avatar (ex.: um cliente MCP).
   * Usa o canal /view do runtime, que é manifestação da demo e não faz parte do ABP.
   */
  watch() {
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${scheme}://${location.host}/view?avatar=${this.id}`);
    ws.onmessage = (m) => this.mirror(JSON.parse(m.data));
    ws.onclose = () => setTimeout(() => this.watch(), 2000);
  }

  mirror({ snapshot, event }) {
    // Sem evento é o último snapshot guardado, possivelmente de uma sessão já encerrada.
    if (!event || snapshot.session === this.sessionId) return;
    this.setState(snapshot.state);
    if (snapshot.emotions.length) this.setEmotion(snapshot.emotions);
    else delete this.svg.dataset.emotion;
    this.svg.dataset.attention = snapshot.attention;
    delete this.svg.dataset.expression;
    delete this.svg.dataset.gesture;
    if (snapshot.episode) this.svg.dataset[snapshot.episode.kind] = snapshot.episode.name;
    if (event.type === "intent.outcome") {
      const { outcome, detail } = event.body;
      const ok = outcome !== "refused" && outcome !== "expired";
      this.outcome(ok, `agente externo: ${OUTCOMES[outcome] ?? outcome}${detail && detail !== "no-op" ? ` (${detail})` : ""}`);
    }
  }

  connect() {
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${scheme}://${location.host}/abp/${this.id}`, "abp.v1");
    this.ws = ws;
    this.seq = 0;
    ws.onopen = () => {
      if (this.token) this.send("control", "resume", { sessionId: this.sessionId, resumeToken: this.token });
      else {
        this.sessionId = null;
        this.send("control", "hello", { client: "abp-playground/1.0", protocolVersions: ["1.0"], nonce: String(Math.random()).slice(2) });
      }
    };
    ws.onmessage = (m) => this.receive(JSON.parse(m.data));
    ws.onclose = () => {
      this.active = false;
      this.pending.clear();
      this.card.classList.add("off");
      this.status("desconectado, tentando reconectar…");
      setTimeout(() => this.connect(), this.retry);
      this.retry = Math.min(this.retry * 2, 5000);
    };
  }

  send(family, type, body) {
    const id = `p-${this.id}-${Math.random().toString(16).slice(2, 10)}`;
    const env = { abp: "1.0", id, family, type, seq: ++this.seq, ts: new Date().toISOString(), body };
    if (this.sessionId && type !== "hello") env.session = this.sessionId;
    this.ws.send(JSON.stringify(env));
    return id;
  }

  intent(body) {
    if (!this.active) return this.outcome(false, `${describe(body)}: não enviado (desconectado)`);
    this.pending.set(this.send("request", "intent", body), body);
  }

  status(text) {
    this.card.querySelector(".conn").textContent = text;
  }

  outcome(ok, text) {
    const box = this.card.querySelector(".outcome");
    box.className = `outcome ${ok ? "ok" : "no"}`;
    box.textContent = text;
  }

  ready(vigentSet) {
    this.active = true;
    this.retry = 500;
    this.card.classList.remove("off");
    this.status("conectado");
    this.card.querySelector(".caps").textContent = vigentSet.capabilities.map((c) => c.name).join(", ");
  }

  setState(state) {
    this.svg.dataset.state = state;
    this.card.querySelector(".st").textContent = state;
  }

  setEmotion(active) {
    const last = active.at(-1);
    this.svg.dataset.emotion = last.quality;
    this.svg.dataset.intensity = last.intensity;
  }

  receive({ family, type, body, session }) {
    if (family === "control" && type === "hello") {
      this.sessionId = session;
      this.send("control", "negotiate", { required: ["emotion"], desired: ["expression", "gesture", "attention"] });
    } else if (family === "control" && type === "negotiated") {
      this.token = body.resumeToken;
      delete this.svg.dataset.expression;
      delete this.svg.dataset.gesture;
      delete this.svg.dataset.emotion;
      delete this.svg.dataset.attention;
      this.ready(body.vigentSet);
    } else if (family === "control" && type === "resumed") {
      delete this.svg.dataset.expression;
      delete this.svg.dataset.gesture;
      this.ready(body.vigentSet);
      this.setState(body.resync.state);
      this.setEmotion(body.resync.emotions);
      this.svg.dataset.attention = body.resync.attention;
    } else if (family === "error") {
      // Retomada impossível (janela expirada ou servidor reiniciado): abre sessão nova.
      if (body.severity === "session") {
        this.token = null;
        this.retry = 500;
        this.ws.close();
      }
      this.outcome(false, `erro ${body.codeName}: ${body.detail}`);
    } else if (family === "event") {
      this.event(type, body);
    }
  }

  event(type, body) {
    if (type === "session.initialized") this.setState(body.initialState);
    else if (type === "state.changed") this.setState(body.to);
    else if (type === "modulation.emotion") this.setEmotion(body.active);
    else if (type === "episode.started") this.svg.dataset[body.kind] = body.name;
    else if (type === "episode.ended") delete this.svg.dataset[body.kind];
    else if (type === "intent.outcome") {
      const sent = this.pending.get(body.intent);
      this.pending.delete(body.intent);
      if (!sent) return;
      const ok = body.outcome === "accepted" || body.outcome === "adapted" || body.outcome === "degraded";
      // O runtime não emite evento próprio de atenção: o desfecho aceito é a confirmação.
      if (ok && sent.attention) this.svg.dataset.attention = sent.attention.target;
      const why = body.refusalCategory ? `: ${REASONS[body.refusalCategory] ?? body.refusalCategory}` : "";
      const detail = body.detail && body.detail !== "no-op" ? ` (${body.detail})` : "";
      this.outcome(ok, `${describe(sent)}: ${OUTCOMES[body.outcome] ?? body.outcome}${why}${detail}`);
    }
  }
}

const sessions = [];
const broadcast = (body) => sessions.forEach((s) => s.intent(body));

const [manifests, svgs] = await Promise.all([
  Promise.all(AVATARS.map((id) => fetch(`/.well-known/abp/avatars/${id}`).then((r) => r.json()))),
  Promise.all(AVATARS.map((id) => fetch(`/avatars/${id}/avatar.svg`).then((r) => r.text()))),
]);
manifests.forEach((m, i) => sessions.push(new AvatarSession(m, svgs[i])));

// ---- controles gerados pela união dos manifests ----
const union = (pick) => [...new Set(manifests.flatMap((m) => pick(m) ?? []))];
const params = (name, key) => union((m) => m.capabilities.find((c) => c.name === name)?.params[key]);
const vocab = {
  states: union((m) => m.states.basic),
  emotions: params("emotion", "qualities"),
  expressions: params("expression", "repertoire"),
  gestures: params("gesture", "repertoire"),
  targets: params("attention", "targets"),
};

const intensity = el("select", { id: "intensity", ariaLabel: "Intensidade da emoção" });
for (const level of ["subtle", "moderate", "strong"]) intensity.append(el("option", { value: level, textContent: level }));
intensity.value = "moderate";

function group(label, kind, names, toBody, extra) {
  const row = el("div", { className: "row" }, el("span", { className: "label", textContent: label }));
  for (const name of names) {
    const button = el("button", { type: "button", textContent: name, onclick: () => broadcast(toBody(name)) });
    button.dataset.kind = kind;
    row.append(button);
  }
  if (extra) row.append(extra);
  $("controls").append(row);
}
const episode = (kind) => (name) => ({ target: "episode", episode: { kind, name }, priority: "normal" });
group("Estado", "state", vocab.states, (state) => ({ target: "state", state }));
group("Emoção", "emotion", vocab.emotions, (quality) => ({ target: "modulation", emotion: [{ quality, intensity: intensity.value }] }), intensity);
group("Expressão", "expression", vocab.expressions, episode("expression"));
group("Gesto", "gesture", vocab.gestures, episode("gesture"));
group("Atenção", "attention", vocab.targets, (target) => ({ target: "modulation", attention: { target } }));
$("tags").textContent = "Tags aceitas: " + [...vocab.emotions, ...vocab.expressions, ...vocab.gestures].map((n) => `<${n}>`).join(" ") + " (emoções aceitam :subtle, :moderate, :strong)";

// ---- roteiros: um novo cancela o anterior ----
let run = 0;
const setAll = (state) => broadcast({ target: "state", state });

$("conversa").onclick = async () => {
  const mine = ++run;
  for (const [state, ms] of [["listening", 2000], ["thinking", 2000], ["speaking", 3000], ["idle", 0]]) {
    if (mine !== run) return;
    setAll(state);
    await sleep(ms);
  }
};

$("form").onsubmit = async (event) => {
  event.preventDefault();
  const mine = ++run;
  const text = $("text").value;
  const parser = createInlineParser(vocab);
  const bubble = $("bubble");
  bubble.textContent = "";
  const handle = async (outs) => {
    for (const out of outs) {
      if (mine !== run) return;
      if (out.kind === "intent") {
        broadcast(out.body);
        // Pausa curta para o episódio aparecer antes do próximo.
        if (out.body.target === "episode") await sleep(900);
      } else {
        bubble.textContent += out.text;
        await sleep(out.text.length * 45);
      }
    }
  };
  setAll("speaking");
  // Simula o stream do LLM em pedaços pequenos; uma tag pode chegar partida.
  for (let i = 0; i < text.length && mine === run; i += 3) await handle(parser.push(text.slice(i, i + 3)));
  await handle(parser.end());
  await sleep(1500);
  if (mine === run) setAll("idle");
};
