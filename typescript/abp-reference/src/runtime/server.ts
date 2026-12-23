/**
 * ABP Reference — runtime/server.ts
 * Binding HTTP + WebSocket fino (ABP-0018) sobre AbpRuntime + WebSocketTransport.
 * Nota de demo: usa ws:// local em vez de wss:// (desvio declarado da §3;
 * TLS é obrigatório em produção — ABP-0018 §7).
 */

import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { WebSocketTransport } from "../core/transport.js";
import {
  ARIA_MANIFEST,
  BIT_MANIFEST,
  LIA_MANIFEST,
  PINGO_MANIFEST,
  ZECA_MANIFEST,
} from "./manifest.js";
import { AbpRuntime } from "./runtime.js";
import { ViewChannel, serveStatic } from "./view.js";

const PORT = Number(process.env.ABP_PORT ?? 8787);
// Só loopback por padrão; ABP_HOST (ex.: 0.0.0.0) expõe na rede de forma explícita.
const HOST = process.env.ABP_HOST || "127.0.0.1";
const view = new ViewChannel();

const runtime = new AbpRuntime()
  .registerAvatar(ARIA_MANIFEST, { onSnapshot: (snap, ev) => view.publish(snap, ev) })
  .registerAvatar(BIT_MANIFEST, { onSnapshot: (snap, ev) => view.publish(snap, ev) })
  .registerAvatar(PINGO_MANIFEST, { onSnapshot: (snap, ev) => view.publish(snap, ev) })
  .registerAvatar(LIA_MANIFEST, { onSnapshot: (snap, ev) => view.publish(snap, ev) })
  .registerAvatar(ZECA_MANIFEST, { onSnapshot: (snap, ev) => view.publish(snap, ev) });

// ---- Descoberta well-known (ABP-0018 §2) + upgrade WebSocket ----
const httpServer = http.createServer((req, res) => {
  const urlPath = (req.url ?? "/").split("?")[0];
  const json = (obj: unknown) => {
    res.writeHead(200, { "Content-Type": "application/abp+json" });
    res.end(JSON.stringify(obj));
  };
  if (urlPath === "/.well-known/abp/avatars") {
    return json(runtime.listAvatars(`ws://localhost:${PORT}`));
  }
  const match = urlPath.match(/^\/\.well-known\/abp\/avatars\/([^/]+)$/);
  if (match) {
    const manifest = runtime.getManifest(match[1]);
    if (manifest) return json(manifest);
    res.writeHead(404).end();
    return;
  }
  if (serveStatic(req, res)) return; // página da demo (manifestação, fora do ABP)
  res.writeHead(404).end();
});

const wss = new WebSocketServer({
  noServer: true,
  handleProtocols: (protocols) => (protocols.has("abp.v1") ? "abp.v1" : false), // ABP-0018 §3.1
});

httpServer.on("upgrade", (req, socket, head) => {
  const url = (req.url ?? "").split("?")[0];
  const abpMatch = url.match(/^\/abp\/([^/]+)$/);
  if (abpMatch && runtime.getManifest(abpMatch[1])) {
    const avatarId = abpMatch[1];
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req, avatarId));
  } else if (url === "/view") {
    view.handleUpgrade(req, socket, head); // canal de visualização (fora do ABP)
  } else {
    socket.destroy();
  }
});

wss.on("connection", (ws: WebSocket, _req: http.IncomingMessage, avatarId: string) => {
  runtime.connect(avatarId, new WebSocketTransport(ws));
});

httpServer.listen(PORT, HOST, () => {
  console.log(`[abp-runtime] discovery: http://localhost:${PORT}/.well-known/abp/avatars`);
  console.log(`[abp-runtime] avatars [${runtime.summary()}] listening (subprotocol abp.v1)`);
  console.log(`[abp-runtime] demo page: http://localhost:${PORT}/ (bind ${HOST})`);
});
