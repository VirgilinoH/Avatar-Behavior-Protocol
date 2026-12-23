// Minimal ABP Intelligence Client over plain WebSocket. No dependencies (Node 22+).
//
//   node examples/websocket-client/client.mjs [ws://127.0.0.1:8787/abp/aria]
//
// Flow (ABP-0005 / ABP-0007 / ABP-0008): hello -> negotiate -> intents -> bye.
// Each intent gets an observable outcome (intent.outcome event), never silence.

const url = process.argv[2] ?? "ws://127.0.0.1:8787/abp/aria";
const ws = new WebSocket(url, "abp.v1"); // ABP-0018 §3.1: the subprotocol is mandatory

let seq = 0;
let sessionId;
const pending = new Map(); // request id -> resolve (matched by `correl`)
const outcomes = new Map(); // intent id -> resolve (matched by body.intent)

const envelope = (family, type, body) => ({
  abp: "1.0",
  id: `m-${crypto.randomUUID().slice(0, 8)}`,
  family,
  type,
  seq: ++seq,
  ts: new Date().toISOString(),
  ...(sessionId ? { session: sessionId } : {}),
  ...(body !== undefined ? { body } : {}),
});

function send(msg) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no reply to ${msg.type}`)), 5000);
    pending.set(msg.id, (reply) => {
      clearTimeout(timer);
      resolve(reply);
    });
    ws.send(JSON.stringify(msg));
  });
}

ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.correl && pending.has(msg.correl)) {
    const resolve = pending.get(msg.correl);
    pending.delete(msg.correl);
    resolve(msg);
  }
  if (msg.family === "event" && msg.type === "intent.outcome" && outcomes.has(msg.body.intent)) {
    const resolve = outcomes.get(msg.body.intent);
    outcomes.delete(msg.body.intent);
    resolve(msg.body);
  }
});

function intent(body) {
  const msg = envelope("request", "intent", body);
  const outcome = new Promise((resolve) => outcomes.set(msg.id, resolve));
  return send(msg).then(() => outcome); // formal response first, then the semantic outcome
}

ws.addEventListener("open", async () => {
  try {
    const hello = await send(
      envelope("control", "hello", {
        client: "abp-example-js/0.1",
        protocolVersions: ["1.0"],
        nonce: crypto.randomUUID().replaceAll("-", ""),
      }),
    );
    if (hello.family === "error") throw new Error(JSON.stringify(hello.body));
    sessionId = hello.session;

    const negotiated = await send(
      envelope("control", "negotiate", {
        required: ["emotion"], // what this client cannot work without
        desired: ["gesture", "expression"], // nice to have; the runtime grants what it supports
      }),
    );
    if (negotiated.family === "error") throw new Error(JSON.stringify(negotiated.body));
    console.log("vigentSet:", JSON.stringify(negotiated.body.vigentSet));

    const steps = [
      { target: "state", state: "speaking" },
      { target: "modulation", emotion: [{ quality: "joy", intensity: "strong" }] },
      { target: "episode", episode: { kind: "gesture", name: "wave" }, priority: "normal" },
      { target: "state", state: "idle" },
    ];
    for (const body of steps) {
      const result = await intent(body);
      console.log(`${body.target.padEnd(10)} -> ${result.outcome}`);
    }

    await send(envelope("control", "bye", { reason: "example-done" }));
  } catch (err) {
    console.error("example failed:", err.message);
    process.exitCode = 1;
  } finally {
    ws.close();
  }
});

ws.addEventListener("error", () => {
  console.error(`could not connect to ${url}. Is the runtime running? (npm start)`);
  process.exitCode = 1;
});
