/**
 * ABP Reference — runtime/view.ts
 * Camada de manifestação da demo (ABP-0004 §3.2): espelha o estado do avatar
 * para páginas de visualização via WebSocket `/view?avatar=<id>` e serve os
 * estáticos de `public/`. Este canal é interno ao Runtime — NÃO faz parte do ABP.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, WebSocket } from "ws";

const PUBLIC_DIR = fileURLToPath(new URL("../../public/", import.meta.url));

/** Módulos compilados que a página pode importar: lista fechada, casada por caminho exato. */
const MODULES: Record<string, string> = {
  "/lib/inline-parser.js": fileURLToPath(new URL("../inline/parser.js", import.meta.url)),
};

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
};

export interface ViewSnapshot {
  avatar: string;
  session: string | null;
  phase: string;
  state: string;
  emotions: { quality: string; intensity: string }[];
  attention: string;
  episode: { kind: string; name: string } | null;
}

export class ViewChannel {
  private wss = new WebSocketServer({ noServer: true });
  private sockets = new Map<WebSocket, string | null>();
  private lastByAvatar = new Map<string, ViewSnapshot>();

  handleUpgrade(req: http.IncomingMessage, socket: any, head: Buffer) {
    const parsed = new URL(req.url ?? "/view", "http://localhost");
    const filter = parsed.searchParams.get("avatar") || null;

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.sockets.set(ws, filter);
      ws.on("close", () => this.sockets.delete(ws));
      if (filter) {
        const snap = this.lastByAvatar.get(filter);
        if (snap) ws.send(JSON.stringify({ kind: "snapshot", snapshot: snap }));
      } else {
        for (const snap of this.lastByAvatar.values()) {
          ws.send(JSON.stringify({ kind: "snapshot", snapshot: snap }));
        }
      }
    });
  }

  /** Publica o snapshot corrente e, opcionalmente, o evento ABP que o causou. */
  publish(snapshot: ViewSnapshot, event?: { type: string; body: unknown }) {
    this.lastByAvatar.set(snapshot.avatar, snapshot);
    const msg = JSON.stringify({ kind: "snapshot", snapshot, ...(event ? { event } : {}) });
    for (const [ws, filter] of this.sockets) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (filter && filter !== snapshot.avatar) continue;
      ws.send(msg);
    }
  }
}

/** Serve `public/` (página da demo e assets). Retorna true se atendeu a rota. */
export function serveStatic(req: http.IncomingMessage, res: http.ServerResponse): boolean {
  const urlPath = (req.url ?? "/").split("?")[0];
  const module = Object.hasOwn(MODULES, urlPath) ? MODULES[urlPath] : undefined;
  if (module) {
    res.writeHead(200, { "Content-Type": MIME[".js"] });
    res.end(fs.readFileSync(module));
    return true;
  }
  const rel = urlPath === "/" ? "playground.html" : urlPath.slice(1);
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) return false; // path traversal
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" });
  res.end(fs.readFileSync(file));
  return true;
}
