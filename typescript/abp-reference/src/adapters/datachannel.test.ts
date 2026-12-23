/**
 * Testes do DataChannelTransport com uma sala falsa ligada a um AbpRuntime real (zero rede).
 */

import assert from "node:assert/strict";
import { AbpRuntime } from "../runtime/runtime.js";
import { ARIA_MANIFEST } from "../runtime/manifest.js";
import { DataChannelTransport, fromLiveKitRoom } from "./datachannel.js";

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

/** Sala falsa: imita os eventos `dataReceived` e `disconnected` do Room do LiveKit. */
class FakeRoom {
  peer: FakeRoom | null = null;
  published: { opts: Record<string, any>; bytes: number }[] = [];
  private listeners = new Map<string, Set<(...args: any[]) => void>>();

  constructor(public identity = "peer") {}

  publishData(data: Uint8Array, opts: { reliable: boolean; topic: string }): Promise<void> {
    this.published.push({ opts, bytes: data.byteLength });
    const copy = data.slice();
    queueMicrotask(() => this.peer?.emit("dataReceived", copy, { identity: this.identity }, 0, opts.topic));
    return Promise.resolve();
  }
  on(event: string, listener: (...args: any[]) => void) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
    return this;
  }
  off(event: string, listener: (...args: any[]) => void) {
    this.listeners.get(event)?.delete(listener);
    return this;
  }
  emit(event: string, ...args: unknown[]) {
    for (const l of [...(this.listeners.get(event) ?? [])]) l(...args);
  }
  count(event: string): number {
    return this.listeners.get(event)?.size ?? 0;
  }
  static pair(): [FakeRoom, FakeRoom] {
    const a = new FakeRoom("client");
    const b = new FakeRoom("agent");
    a.peer = b;
    b.peer = a;
    return [a, b];
  }
}

async function testRuntimeOverDataChannel() {
  const runtime = new AbpRuntime().registerAvatar(ARIA_MANIFEST);
  const [clientRoom, serverRoom] = FakeRoom.pair();
  const client = new DataChannelTransport(clientRoom, "agent");
  const server = new DataChannelTransport(serverRoom, "client");
  const inbox: any[] = [];
  client.onMessage((raw) => inbox.push(JSON.parse(raw)));
  const session = runtime.connect("aria", server);

  let seq = 0;
  const send = (family: string, type: string, body: Record<string, unknown>): string => {
    const id = `u-${++seq}`;
    client.send(JSON.stringify({ abp: "1.0", id, family, type, seq, ts: new Date().toISOString(), body }));
    return id;
  };

  send("control", "hello", { client: "test", protocolVersions: ["1.0"], nonce: "n1" });
  await flush();
  assert.ok(inbox.find((m) => m.type === "hello"), "expected hello");

  send("control", "negotiate", { required: ["emotion"], desired: ["gesture"] });
  await flush();
  assert.ok(inbox.find((m) => m.type === "negotiated"), "expected negotiated");

  // Outro tópico é ignorado: se chegasse ao runtime, o seq 99 quebraria a ordem da sessão.
  clientRoom.publishData(
    new TextEncoder().encode(
      JSON.stringify({ abp: "1.0", id: "x", family: "control", type: "ping", seq: 99, ts: new Date().toISOString() }),
    ),
    { reliable: true, topic: "chat" },
  );
  await flush();
  assert.equal(inbox.find((m) => m.type === "pong"), undefined);

  const intent = send("request", "intent", { target: "state", state: "speaking" });
  await flush();
  const outcome = inbox.find((m) => m.type === "intent.outcome" && m.body?.intent === intent);
  assert.equal(outcome.body.outcome, "accepted");

  // Tudo publicado como confiável no tópico "abp".
  for (const p of [...clientRoom.published.filter((p) => p.opts.topic !== "chat"), ...serverRoom.published]) {
    assert.equal(p.opts.reliable, true);
    assert.equal(p.opts.topic, "abp");
  }
  // As mensagens do runtime cabem no limite de 15 KiB do pacote confiável.
  assert.ok(Math.max(...serverRoom.published.map((p) => p.bytes)) < 15 * 1024);

  // Sala desconectada: fecha o transporte e a sessão suspende.
  let closes = 0;
  server.onClose(() => closes++);
  serverRoom.emit("disconnected");
  serverRoom.emit("disconnected");
  await flush();
  assert.equal(server.isOpen, false);
  assert.equal(closes, 1);
  assert.equal(session.phase, "suspended");
  assert.equal(serverRoom.count("dataReceived"), 0);
  assert.equal(serverRoom.count("disconnected"), 0);
  runtime.dispose();
}

async function testCloseDetachesFromRoom() {
  const [a, b] = FakeRoom.pair();
  const ta = new DataChannelTransport(a, "agent");
  const tb = new DataChannelTransport(b, "client");
  let received = 0;
  let closed = 0;
  ta.onMessage(() => received++);
  ta.onClose(() => closed++);
  ta.close();
  ta.close();
  tb.send("{}");
  ta.send("{}");
  await flush();
  assert.equal(ta.isOpen, false);
  assert.equal(closed, 1);
  assert.equal(received, 0);
  assert.equal(a.published.length, 0);
  assert.equal(a.count("dataReceived"), 0);
}

async function testPublishFailuresAreReported() {
  const errors: unknown[] = [];
  const room = new FakeRoom();
  const onError = (e: unknown) => errors.push(e);

  room.publishData = () => Promise.reject(new Error("too large"));
  new DataChannelTransport(room, "peer", { onError }).send("{}");
  room.publishData = () => {
    throw new Error("not connected");
  };
  new DataChannelTransport(room, "peer", { onError }).send("{}");
  await flush();
  assert.deepEqual(errors.map((e) => (e as Error).message).sort(), ["not connected", "too large"]);
}

async function testLiveKitRoomShim() {
  // No LiveKit, publishData fica em room.localParticipant e os eventos ficam no Room.
  const events = new FakeRoom();
  const calls: unknown[] = [];
  const localParticipant = {
    calls,
    async publishData(data: Uint8Array, opts: { reliable?: boolean; topic?: string }) {
      this.calls.push([new TextDecoder().decode(data), opts]);
    },
  };
  const room = { localParticipant, on: events.on.bind(events), off: events.off.bind(events) };
  const t = new DataChannelTransport(fromLiveKitRoom(room), "peer");
  const inbox: string[] = [];
  t.onMessage((raw) => inbox.push(raw));
  t.send("oi");
  events.emit("dataReceived", new TextEncoder().encode("olá"), { identity: "peer" }, 0, "abp");
  assert.deepEqual(calls, [
    ["oi", { reliable: true, topic: "abp", destinationIdentities: ["peer"], destination_identities: ["peer"] }],
  ]);
  assert.deepEqual(inbox, ["olá"]);
}

function testDropsOtherParticipants() {
  const room = new FakeRoom();
  const inbox: string[] = [];
  new DataChannelTransport(room, "user").onMessage((raw) => inbox.push(raw));
  const data = (text: string) => new TextEncoder().encode(text);
  room.emit("dataReceived", data("intruso"), { identity: "other" }, 0, "abp");
  room.emit("dataReceived", data("anônimo"), undefined, 0, "abp");
  room.emit("dataReceived", data("ok"), { identity: "user" }, 0, "abp");
  assert.deepEqual(inbox, ["ok"]);
}

function testPublishesOnlyToPeer() {
  const room = new FakeRoom();
  new DataChannelTransport(room, "user").send("{}");
  // livekit-client lê destinationIdentities; @livekit/rtc-node lê destination_identities.
  assert.deepEqual(room.published[0].opts.destinationIdentities, ["user"]);
  assert.deepEqual(room.published[0].opts.destination_identities, ["user"]);
}

async function testPeerLeavingSuspendsSession() {
  const runtime = new AbpRuntime().registerAvatar(ARIA_MANIFEST);
  const [clientRoom, serverRoom] = FakeRoom.pair();
  const client = new DataChannelTransport(clientRoom, "agent");
  const server = new DataChannelTransport(serverRoom, "client");
  const session = runtime.connect("aria", server);
  const send = (seq: number, type: string, body: Record<string, unknown>) =>
    client.send(JSON.stringify({ abp: "1.0", id: `u-${seq}`, family: "control", type, seq, ts: new Date().toISOString(), body }));
  send(1, "hello", { protocolVersions: ["1.0"] });
  send(2, "negotiate", {});
  await flush();
  assert.equal(session.phase, "active");

  serverRoom.emit("participantDisconnected", { identity: "other" });
  await flush();
  assert.equal(server.isOpen, true);
  assert.equal(session.phase, "active");

  serverRoom.emit("participantDisconnected", { identity: "client" });
  await flush();
  assert.equal(server.isOpen, false);
  assert.equal(session.phase, "suspended");
  assert.equal(serverRoom.count("participantDisconnected"), 0);
  runtime.dispose();
}

async function main() {
  testDropsOtherParticipants();
  testPublishesOnlyToPeer();
  await testPeerLeavingSuspendsSession();

  await testRuntimeOverDataChannel();
  await testCloseDetachesFromRoom();
  await testPublishFailuresAreReported();
  await testLiveKitRoomShim();
  console.log("✔ datachannel.test.ts: all DataChannelTransport assertions passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
