/**
 * Zero-socket unit tests for AbpRuntime + InMemoryTransport.
 */

import assert from "node:assert/strict";
import { InMemoryTransport } from "../core/transport.js";
import { ARIA_MANIFEST, AvatarManifest, BIT_MANIFEST } from "./manifest.js";
import { AbpRuntime } from "./runtime.js";

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

function makeSender(client: InMemoryTransport, sessionId?: () => string | undefined) {
  let seq = 0;
  return (family: string, type: string, body?: Record<string, unknown>, idem?: string): string => {
    const id = `u-${++seq}`;
    const msg: Record<string, unknown> = {
      abp: "1.0",
      id,
      family,
      type,
      seq,
      ts: new Date().toISOString(),
    };
    const sid = sessionId?.();
    if (sid) msg.session = sid;
    if (body !== undefined) msg.body = body;
    if (idem) msg.idem = idem;
    client.send(JSON.stringify(msg));
    return id;
  };
}

async function main() {
  const customBit: AvatarManifest = {
    ...BIT_MANIFEST,
    identity: { ...BIT_MANIFEST.identity, avatarId: "custom-bit", name: "CustomBit" },
  };
  const statesSeen: string[] = [];
  const runtime = new AbpRuntime().registerAvatar(customBit, {
    onStateChanged: (_from, to) => statesSeen.push(to),
  });

  // 1. Register & discovery check
  const listing = runtime.listAvatars("ws://in-memory");
  assert.equal(listing.avatars.length, 1);
  assert.equal(listing.avatars[0].avatarId, "custom-bit");

  // 2. Handshake + negotiate + state + emotion + out-of-tier refusal over InMemoryTransport
  const [client1, server1] = InMemoryTransport.createPair();
  const inbox1: any[] = [];
  client1.onMessage((raw) => inbox1.push(JSON.parse(raw)));
  runtime.connect("custom-bit", server1);

  let sessionId: string | undefined;
  const send1 = makeSender(client1, () => sessionId);

  send1("control", "hello", { client: "unit-test", protocolVersions: ["1.0"], nonce: "n1" });
  await flush();
  const hello = inbox1.find((m) => m.type === "hello");
  assert.ok(hello, "expected hello");
  sessionId = hello.session;

  send1("control", "negotiate", { required: ["emotion"], desired: ["gesture"] });
  await flush();
  const neg = inbox1.find((m) => m.type === "negotiated");
  assert.ok(neg, "expected negotiated");
  const resumeToken = neg.body.resumeToken as string;
  assert.equal(neg.body.vigentSet.capabilities.length, 1);

  send1("request", "intent", { target: "state", state: "speaking" });
  send1("request", "intent", { target: "modulation", emotion: [{ quality: "joy", intensity: "moderate" }] }, "idem-inmem-1");
  const badGestureId = send1("request", "intent", { target: "episode", episode: { kind: "gesture", name: "wave" } });
  await flush();

  const badOutcome = inbox1.find((m) => m.type === "intent.outcome" && m.body?.intent === badGestureId);
  assert.equal(badOutcome.body.outcome, "refused");
  assert.equal(badOutcome.body.refusalCategory, "capability");
  assert.deepEqual(statesSeen, ["speaking"]);

  // 3. Abrupt close -> SUSPENDED -> control/resume on a fresh InMemoryTransport pair
  client1.close();
  await flush();
  assert.deepEqual(statesSeen, ["speaking", "idle"]);

  const [client2, server2] = InMemoryTransport.createPair();
  const inbox2: any[] = [];
  client2.onMessage((raw) => inbox2.push(JSON.parse(raw)));
  runtime.connect("custom-bit", server2);

  const send2 = makeSender(client2, () => sessionId);
  send2("control", "resume", { sessionId, resumeToken });
  await flush();

  const resumed = inbox2.find((m) => m.family === "control" && m.type === "resumed");
  assert.ok(resumed, "expected control/resumed");
  assert.equal(resumed.body.sessionId, sessionId);
  assert.equal(resumed.body.resync.state, "idle");

  // 4. Verify idempotency survived suspend/resume
  const replayId = send2("request", "intent", { target: "modulation", emotion: [{ quality: "joy", intensity: "moderate" }] }, "idem-inmem-1");
  await flush();
  const replayOutcome = inbox2.find((m) => m.type === "intent.outcome" && m.body?.intent === replayId);
  assert.equal(replayOutcome.body.outcome, "accepted");
  assert.equal(replayOutcome.body.detail, "idempotent-replay");

  client2.close();
  runtime.dispose();

  await malformed();
  await compositeCapabilities();
  console.log("✔ runtime.test.ts: all InMemoryTransport + AbpRuntime assertions passed");
}

/** Sessão Aria ativa, só com as capabilities pedidas. */
async function activeAria(desired: string[]) {
  const runtime = new AbpRuntime().registerAvatar(ARIA_MANIFEST);
  const [client, server] = InMemoryTransport.createPair();
  const inbox: any[] = [];
  client.onMessage((raw) => inbox.push(JSON.parse(raw)));
  const session = runtime.connect("aria", server);
  const send = makeSender(client);
  send("control", "hello", { protocolVersions: ["1.0"] });
  send("control", "negotiate", { required: [], desired });
  await flush();
  return { runtime, session, inbox, send, client };
}

/** Corpo malformado nunca derruba o processo: vira erro ABP e a sessão segue. */
async function malformed() {
  const { runtime, session, inbox, send, client } = await activeAria(["emotion", "gesture"]);
  const bodies: Record<string, unknown>[] = [
    { target: "composite", parts: [null] },
    { target: "composite", parts: 5 },
    { target: "composite", parts: [{ target: "state", state: "speaking" }, null] },
    { target: "modulation", emotion: 5 },
    { target: "modulation", emotion: [null] },
    { target: "state", state: { toString: 1 } },
  ];
  for (const body of bodies) {
    const id = send("request", "intent", body);
    await flush();
    const err = inbox.find((m) => m.family === "error" && m.correl === id);
    assert.equal(err?.body.codeName, "protocol:malformed_message", JSON.stringify(body));
    assert.equal(session.engine.state, "idle", "nada é aplicado pela metade");
  }
  client.close();
  runtime.dispose();

  const cases: [string, Record<string, unknown>][] = [
    ["hello", { protocolVersions: 5 }],
    ["hello", { protocolVersions: "1.0" }],
    ["negotiate", { desired: 5 }],
    ["negotiate", { required: 5 }],
    ["negotiate", { required: [], desired: "emotion" }],
  ];
  for (const [type, body] of cases) {
    const rt = new AbpRuntime().registerAvatar(ARIA_MANIFEST);
    const [c, s] = InMemoryTransport.createPair();
    const got: any[] = [];
    c.onMessage((raw) => got.push(JSON.parse(raw)));
    rt.connect("aria", s);
    const sendRaw = makeSender(c);
    if (type === "negotiate") sendRaw("control", "hello", { protocolVersions: ["1.0"] });
    const id = sendRaw("control", type, body);
    await flush();
    const err = got.find((m) => m.family === "error" && m.correl === id);
    assert.equal(err?.body.codeName, "protocol:malformed_message", JSON.stringify(body));
    c.close();
    rt.dispose();
  }

  // O motivo do bye vai para o close do WebSocket: precisa ser texto de até 123 bytes.
  for (const reason of [5, "x".repeat(500), "é".repeat(100)]) {
    const rt = new AbpRuntime().registerAvatar(ARIA_MANIFEST);
    const [c, s] = InMemoryTransport.createPair();
    let closedWith: unknown;
    s.close = (_code, r) => void (closedWith = r);
    rt.connect("aria", s);
    makeSender(c)("control", "bye", { reason });
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(typeof closedWith, "string", String(reason));
    assert.ok(Buffer.byteLength(closedWith as string) <= 123);
    rt.dispose();
  }
}

/** Partes de um composite respeitam o conjunto negociado, como as intenções avulsas. */
async function compositeCapabilities() {
  const { runtime, session, inbox, send, client } = await activeAria(["emotion"]);
  send("request", "intent", { target: "state", state: "speaking" });
  const wave = { target: "episode", episode: { kind: "gesture", name: "wave" } };
  const joy = { target: "modulation", emotion: [{ quality: "joy", intensity: "moderate" }] };
  const mixed = send("request", "intent", { target: "composite", parts: [joy, wave] });
  const none = send("request", "intent", {
    target: "composite",
    parts: [wave, { target: "composite", parts: [{ target: "modulation", attention: { target: "user" } }] }],
  });
  await flush();
  const outcome = (id: string) => inbox.find((m) => m.type === "intent.outcome" && m.body.intent === id).body;
  assert.equal(outcome(mixed).outcome, "degraded");
  assert.equal(outcome(mixed).refusalCategory, "capability");
  assert.equal(outcome(none).outcome, "refused");
  assert.equal(outcome(none).refusalCategory, "capability");
  assert.equal(session.engine.current, null, "gesto não negociado não toca");
  assert.equal(session.engine.attention, "diffuse");
  client.close();
  runtime.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
