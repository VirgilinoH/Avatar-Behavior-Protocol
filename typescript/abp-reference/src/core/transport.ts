/**
 * ABP Reference — core/transport.ts
 * Abstração de transporte (ABP-0010): desacopla o protocolo ABP do meio físico.
 * Inclui WebSocketTransport (produção/demo) e InMemoryTransport (testes unitários sem sockets).
 */

import { WebSocket } from "ws";

export interface AbpTransport {
  readonly isOpen: boolean;
  send(raw: string): void;
  close(code?: number, reason?: string): void;
  onMessage(handler: (raw: string) => void): void;
  onClose(handler: () => void): void;
}

/** Adapter fino sobre ws.WebSocket (ABP-0018). */
export class WebSocketTransport implements AbpTransport {
  constructor(private ws: WebSocket) {}

  get isOpen(): boolean {
    return this.ws.readyState === WebSocket.OPEN;
  }

  send(raw: string): void {
    if (this.isOpen) this.ws.send(raw);
  }

  close(code = 1000, reason = ""): void {
    if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
      this.ws.close(code, reason);
    }
  }

  onMessage(handler: (raw: string) => void): void {
    this.ws.on("message", (data) => handler(data.toString()));
  }

  onClose(handler: () => void): void {
    this.ws.on("close", () => handler());
  }
}

/**
 * Transporte pareado em memória para testes rápidos sem abrir portas TCP.
 * Entrega mensagens e fechamentos via queueMicrotask para espelhar I/O assíncrono real.
 */
export class InMemoryTransport implements AbpTransport {
  private _open = true;
  private peer: InMemoryTransport | null = null;
  private messageHandlers: ((raw: string) => void)[] = [];
  private closeHandlers: (() => void)[] = [];

  static createPair(): [InMemoryTransport, InMemoryTransport] {
    const a = new InMemoryTransport();
    const b = new InMemoryTransport();
    a.peer = b;
    b.peer = a;
    return [a, b];
  }

  get isOpen(): boolean {
    return this._open;
  }

  send(raw: string): void {
    const target = this.peer;
    if (!this._open || !target || !target._open) return;
    queueMicrotask(() => {
      if (!target._open) return;
      for (const h of target.messageHandlers) h(raw);
    });
  }

  close(_code = 1000, _reason = ""): void {
    if (!this._open) return;
    const target = this.peer;
    this._open = false;
    queueMicrotask(() => {
      for (const h of this.closeHandlers) h();
    });
    if (target && target._open) {
      target._open = false;
      queueMicrotask(() => {
        for (const h of target.closeHandlers) h();
      });
    }
  }

  onMessage(handler: (raw: string) => void): void {
    this.messageHandlers.push(handler);
  }

  onClose(handler: () => void): void {
    this.closeHandlers.push(handler);
  }
}
