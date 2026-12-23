/**
 * ABP Reference — runtime/runtime.ts
 * SDK declarativo do Runtime ABP (transport-agnostic): gerencia registro de avatares,
 * descoberta, ciclo de vida de Session (incl. SUSPENDED + control/resume) e hooks.
 */

import crypto from "node:crypto";
import { parseMessage, Envelope } from "../core/envelope.js";
import { ERRORS, ErrorDef } from "../core/catalog.js";
import { AbpTransport } from "../core/transport.js";
import { AvatarManifest } from "./manifest.js";
import { BasicState, BehaviorEngine, Cause, Episode } from "./behavior.js";
import { ViewSnapshot } from "./view.js";

const PROTOCOL_VERSION = "1.0";
const RECONNECT_WINDOW_OVERRIDE_MS = process.env.ABP_RECONNECT_WINDOW_MS
  ? Number(process.env.ABP_RECONNECT_WINDOW_MS)
  : null;

export type Phase = "created" | "initializing" | "active" | "suspended" | "terminated"; // ABP-0005 §3

export interface AvatarHooks {
  onSnapshot?(snapshot: ViewSnapshot, event?: { type: string; body: unknown }): void;
  onStateChanged?(from: BasicState, to: BasicState, cause: Cause): void;
  onEpisodeStarted?(ep: Episode, cause: Cause): void;
  onEpisodeEnded?(ep: Episode, end: "completed" | "cancelled" | "interrupted" | "failed", by?: string): void;
  onEmotionChanged?(active: { quality: string; intensity: string }[], replaced?: string): void;
}

interface RegisteredAvatar {
  manifest: AvatarManifest;
  hooks: AvatarHooks;
}

interface SuspendedEntry {
  session: Session;
  timer: ReturnType<typeof setTimeout>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  expired: boolean;
}

const isObject = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);

/** Forma mínima do body que o runtime percorre; devolve o problema, ou null se estiver ok. */
function bodyProblem(env: Envelope): string | null {
  const body: any = env.body;
  if (env.family === "control") {
    const bad = ["protocolVersions", "required", "desired"].find((f) => body?.[f] != null && !Array.isArray(body[f]));
    return bad ? `'${bad}' must be an array` : null;
  }
  return env.type === "intent" ? intentProblem(body) : null;
}

function intentProblem(body: any): string | null {
  if (body?.emotion && !(Array.isArray(body.emotion) && body.emotion.every(isObject))) {
    return "'emotion' must be an array of objects";
  }
  if (body?.target !== "composite" || body.parts == null) return null;
  if (!Array.isArray(body.parts) || !body.parts.every(isObject)) return "'parts' must be an array of objects";
  for (const part of body.parts) {
    const problem = intentProblem(part);
    if (problem) return problem;
  }
  return null;
}

export class Session {
  id = `s-${crypto.randomBytes(4).toString("hex")}`;
  resumeToken = crypto.randomBytes(16).toString("hex");
  phase: Phase = "created";
  vigentSet: any = null;
  clientSeq = 0; // último seq visto (ABP-0009 §7.1)
  outSeq = 0;
  engine: BehaviorEngine;

  constructor(
    private transport: AbpTransport,
    public readonly manifest: AvatarManifest,
    private hooks: AvatarHooks,
    private onSuspend: (session: Session) => void,
    private onLookupResume: (
      token: string,
      sessionId: string | undefined,
      avatarId: string
    ) => { ok: true; session: Session } | { ok: false; err: ErrorDef; detail: string },
    private onResumeSwap: (resumed: Session, resumeEnv: Envelope) => void
  ) {
    this.engine = new BehaviorEngine(this.manifest, {
      onStateChanged: (from, to, cause) => {
        this.hooks.onStateChanged?.(from, to, cause);
        this.event("state.changed", { from, to, cause });
      },
      onEpisodeStarted: (ep, cause) => {
        this.hooks.onEpisodeStarted?.(ep, cause);
        this.event("episode.started", { episode: ep.id, kind: ep.kind, name: ep.name, intent: ep.intentId, cause });
      },
      onEpisodeEnded: (ep, end, by) => {
        this.hooks.onEpisodeEnded?.(ep, end, by);
        this.event("episode.ended", {
          episode: ep.id,
          kind: ep.kind,
          name: ep.name,
          intent: ep.intentId,
          end,
          ...(by ? { by } : {}),
          cause: "client" as Cause,
        });
      },
      onEmotionChanged: (active, replaced) => {
        this.hooks.onEmotionChanged?.(active, replaced);
        this.event("modulation.emotion", { active, ...(replaced ? { replaced } : {}), cause: "client" as Cause });
      },
    });
  }

  send(partial: Partial<Envelope>) {
    const msg: Envelope = {
      abp: PROTOCOL_VERSION,
      id: `r-${crypto.randomBytes(4).toString("hex")}`,
      session: this.id,
      seq: ++this.outSeq,
      ts: new Date().toISOString(),
      family: "event",
      type: "unknown",
      ...partial,
    } as Envelope;
    if (this.transport.isOpen) {
      this.transport.send(JSON.stringify(msg));
    }
  }

  event(type: string, body: Record<string, unknown>) {
    this.send({ family: "event", type, body });
    this.hooks.onSnapshot?.(this.snapshot(), { type, body });
  }

  snapshot(): ViewSnapshot {
    const e = this.engine;
    return {
      avatar: this.manifest.identity.avatarId,
      session: this.id,
      phase: this.phase,
      state: e.state,
      emotions: e.emotions,
      attention: e.attention,
      episode: e.current ? { kind: e.current.kind, name: e.current.name } : null,
    };
  }

  error(def: ErrorDef, detail: string, correl?: string, extra: Record<string, unknown> = {}) {
    this.send({
      family: "error",
      type: "error",
      ...(correl ? { correl } : {}),
      body: {
        category: def.category,
        code: def.code,
        codeName: def.codeName,
        severity: def.severity,
        recovery: def.recovery,
        detail,
        ...extra,
      },
    });
    if (def.severity === "session") this.terminate(def.codeName);
  }

  response(correl: string, body: Record<string, unknown> = { accepted: true }) {
    this.send({ family: "response", type: "ack", correl, body });
  }

  /** ABP-0005 §3.4 — transição ACTIVE → SUSPENDED em queda inesperada de conexão. */
  suspend() {
    if (this.phase !== "active") return;
    this.phase = "suspended";
    this.engine.gracefulWinddown();
    this.onSuspend(this);
  }

  /** ABP-0005 §6 — restaura Session suspensa em um novo transporte. */
  attachTransport(transport: AbpTransport, resumeEnv: Envelope) {
    this.transport = transport;
    this.phase = "active";
    this.clientSeq = resumeEnv.seq;
    this.outSeq = 0;
    this.send({
      family: "control",
      type: "resumed",
      correl: resumeEnv.id,
      body: {
        sessionId: this.id,
        vigentSet: this.vigentSet,
        resumeToken: this.resumeToken,
        resync: {
          state: this.engine.state,
          emotions: this.engine.emotions,
          attention: this.engine.attention,
          eventsLost: false,
        },
      },
    });
    this.event("session.resumed", { state: this.engine.state, cause: "system" });
  }

  handle(env: Envelope) {
    // Ordenação por direção (ABP-0009 §7.1) — sobre conexão confiável, exige-se estritamente crescente.
    if (env.seq <= this.clientSeq) {
      return this.error(ERRORS.SEQ_VIOLATION, `seq ${env.seq} <= last ${this.clientSeq}`);
    }
    this.clientSeq = env.seq;

    if (env.abp !== PROTOCOL_VERSION && env.family !== "control") {
      return this.error(ERRORS.VERSION_MISMATCH, `message version '${env.abp}' != negotiated '${PROTOCOL_VERSION}'`, env.id);
    }

    // Mensagem malformada nunca derruba o processo: forma conferida antes, try/catch como rede.
    const problem = bodyProblem(env);
    if (problem) return this.error(ERRORS.MALFORMED, problem, env.id);
    try {
      this.dispatch(env);
    } catch (err) {
      this.error(ERRORS.MALFORMED, `could not process body: ${(err as Error).message}`, env.id);
    }
  }

  private dispatch(env: Envelope) {
    if (env.family === "control") return this.handleControl(env);
    if (this.phase !== "active") {
      return this.error(ERRORS.SESSION_NOT_ACTIVE, `phase is '${this.phase}'`, env.id);
    }
    if (env.family === "request" && env.type === "intent") return this.handleIntent(env);
    return this.error(ERRORS.UNKNOWN_TYPE, `unsupported ${env.family}/${env.type}`, env.id);
  }

  private handleControl(env: Envelope) {
    switch (env.type) {
      case "hello": {
        const versions: string[] = (env.body as any)?.protocolVersions ?? [];
        if (!versions.includes(PROTOCOL_VERSION)) {
          return this.error(ERRORS.UNSUPPORTED_VERSION, `no common version among [${versions.join(", ")}]`, env.id);
        }
        this.phase = "initializing";
        this.send({
          family: "control",
          type: "hello",
          correl: env.id,
          body: {
            runtime: "abp-reference-runtime/0.1",
            avatarId: this.manifest.identity.avatarId,
            protocolVersion: PROTOCOL_VERSION,
            nonceEcho: (env.body as any)?.nonce,
          },
        });
        return;
      }
      case "negotiate": {
        if (this.phase !== "initializing") {
          return this.error(ERRORS.ALREADY_NEGOTIATED, "negotiate outside initializing", env.id);
        }
        const required: string[] = (env.body as any)?.required ?? [];
        const desired: string[] = (env.body as any)?.desired ?? [];
        const offered = this.manifest.capabilities.map((c) => c.name);
        const missing = required.filter((r) => !offered.includes(r));
        if (missing.length > 0) {
          // ABP-0007 §4 — falha rápida e diagnóstica, com a enumeração das ausências.
          return this.error(ERRORS.REQUIRED_MISSING, "required capabilities missing", env.id, { missing });
        }
        const granted = [...required, ...desired.filter((d) => offered.includes(d))];
        this.vigentSet = {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: this.manifest.capabilities.filter((c) => granted.includes(c.name)),
          states: this.manifest.states,
          extensions: [],
        };
        this.send({
          family: "control",
          type: "negotiated",
          correl: env.id,
          body: { vigentSet: this.vigentSet, resumeToken: this.resumeToken },
        });
        this.phase = "active";
        this.event("session.initialized", {
          vigentSet: this.vigentSet,
          initialState: this.engine.state,
          cause: "system",
        });
        return;
      }
      case "resume": {
        if (this.phase !== "created") {
          return this.error(ERRORS.ALREADY_NEGOTIATED, "resume only valid before initialization", env.id);
        }
        const token = (env.body as any)?.resumeToken as string | undefined;
        const sessionId = (env.body as any)?.sessionId as string | undefined;
        if (!token) {
          return this.error(ERRORS.SESSION_NOT_FOUND, "missing resumeToken", env.id);
        }
        const lookup = this.onLookupResume(token, sessionId, this.manifest.identity.avatarId);
        if (!lookup.ok) {
          return this.error(lookup.err, lookup.detail, env.id);
        }
        this.onResumeSwap(lookup.session, env);
        return;
      }
      case "ping":
        return this.send({ family: "control", type: "pong", correl: env.id });
      case "bye": {
        this.response(env.id);
        this.engine.gracefulWinddown(); // ABP-0005 §7
        // O motivo vai para o close do WebSocket: só texto de até 123 bytes.
        const reason = (env.body as any)?.reason;
        this.terminate(typeof reason === "string" && Buffer.byteLength(reason) <= 123 ? reason : "client-request");
        return;
      }
      default:
        return this.error(ERRORS.UNKNOWN_TYPE, `unknown control '${env.type}'`, env.id);
    }
  }

  private handleIntent(env: Envelope) {
    this.response(env.id); // desfecho formal (ABP-0009 §2, nota)
    const body: any = env.body ?? {};
    const d = this.engine.decide(env.id, env.idem, body, (capability) =>
      this.vigentSet.capabilities.some((c: any) => c.name === capability),
    );
    this.event("intent.outcome", {
      intent: env.id,
      outcome: d.outcome,
      ...(d.refusalCategory ? { refusalCategory: d.refusalCategory } : {}),
      ...(d.delta ? { delta: d.delta } : {}),
      ...(d.detail ? { detail: d.detail } : {}),
      cause: "client",
    });
  }

  terminate(reason: string) {
    if (this.phase === "terminated") return;
    this.phase = "terminated";
    this.event("session.terminated", { reason, cause: "system" });
    if (this.transport.isOpen) {
      setTimeout(() => {
        if (this.transport.isOpen) this.transport.close(1000, reason);
      }, 50);
    }
  }
}

export class AbpRuntime {
  private avatars = new Map<string, RegisteredAvatar>();
  private suspendedSessions = new Map<string, SuspendedEntry>();

  registerAvatar(manifest: AvatarManifest, hooks: AvatarHooks = {}): this {
    this.avatars.set(manifest.identity.avatarId, { manifest, hooks });
    return this;
  }

  getManifest(avatarId: string): AvatarManifest | undefined {
    return this.avatars.get(avatarId)?.manifest;
  }

  listAvatars(wsBaseUrl: string) {
    const base = wsBaseUrl.replace(/\/$/, "");
    return {
      avatars: Array.from(this.avatars.values()).map(({ manifest: m }) => ({
        avatarId: m.identity.avatarId,
        profile: m.identity.profile,
        manifest: `/.well-known/abp/avatars/${m.identity.avatarId}`,
        bindings: [{ binding: "websocket", subprotocol: "abp.v1", url: `${base}/abp/${m.identity.avatarId}` }],
      })),
    };
  }

  summary(): string {
    return Array.from(this.avatars.values())
      .map(({ manifest: m }) => `${m.identity.avatarId}(${m.identity.profile ?? "-"})`)
      .join(", ");
  }

  connect(avatarId: string, transport: AbpTransport): Session {
    const reg = this.avatars.get(avatarId);
    if (!reg) {
      throw new Error(`Unknown avatar '${avatarId}'`);
    }

    let activeSession: Session;
    const onSuspend = (s: Session) => {
      const windowMs = RECONNECT_WINDOW_OVERRIDE_MS ?? s.manifest.policies.reconnectWindowMs;
      const entry: SuspendedEntry = {
        session: s,
        expired: false,
        timer: setTimeout(() => {
          entry.expired = true;
          s.terminate("resume-window-expired");
          entry.cleanupTimer = setTimeout(
            () => this.suspendedSessions.delete(s.resumeToken),
            Math.max(windowMs, 30_000)
          );
        }, windowMs),
      };
      this.suspendedSessions.set(s.resumeToken, entry);
    };

    const onLookupResume = (
      token: string,
      sessionId: string | undefined,
      targetAvatarId: string
    ): { ok: true; session: Session } | { ok: false; err: ErrorDef; detail: string } => {
      const entry = this.suspendedSessions.get(token);
      if (!entry) return { ok: false, err: ERRORS.SESSION_NOT_FOUND, detail: "unknown resumeToken" };
      if (entry.expired) return { ok: false, err: ERRORS.RESUME_EXPIRED, detail: "reconnect window expired" };
      if (
        entry.session.manifest.identity.avatarId !== targetAvatarId ||
        (sessionId && sessionId !== entry.session.id)
      ) {
        return { ok: false, err: ERRORS.SESSION_NOT_FOUND, detail: "session mismatch" };
      }
      clearTimeout(entry.timer);
      if (entry.cleanupTimer) clearTimeout(entry.cleanupTimer);
      this.suspendedSessions.delete(token);
      return { ok: true, session: entry.session };
    };

    const onResumeSwap = (resumed: Session, resumeEnv: Envelope) => {
      activeSession = resumed;
      resumed.attachTransport(transport, resumeEnv);
    };

    activeSession = new Session(transport, reg.manifest, reg.hooks, onSuspend, onLookupResume, onResumeSwap);

    transport.onMessage((raw) => {
      const { env, err } = parseMessage(raw);
      if (err) {
        return activeSession.error(
          {
            code: err.code,
            codeName: err.codeName,
            category: err.codeName.split(":")[0],
            severity: "message",
            recovery: "correctable",
          },
          err.detail
        );
      }
      activeSession.handle(env!);
    });

    transport.onClose(() => {
      if (activeSession.phase === "active") {
        activeSession.suspend();
      }
    });

    return activeSession;
  }

  dispose(): void {
    for (const entry of this.suspendedSessions.values()) {
      clearTimeout(entry.timer);
      if (entry.cleanupTimer) clearTimeout(entry.cleanupTimer);
    }
    this.suspendedSessions.clear();
  }
}
