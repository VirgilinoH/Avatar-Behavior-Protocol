/**
 * ABP Reference — runtime/behavior.ts
 * Decisor comportamental (ABP-0008): camadas estrutural, episódica,
 * modulatória e de governo. Desfechos da §3.2; conflitos da §8.3.
 */

import { EMOTIONS, INTENSITIES, contradicts } from "../core/catalog.js";
import { AvatarManifest } from "./manifest.js";

export type BasicState = "idle" | "listening" | "thinking" | "speaking";
export type Outcome = "accepted" | "adapted" | "degraded" | "refused" | "expired";
export type Cause = "client" | "autonomy" | "system";
export type Priority = "background" | "normal" | "urgent";

const PRIORITY_RANK: Record<Priority, number> = { background: 0, normal: 1, urgent: 2 };

export interface Episode {
  id: string;
  kind: "expression" | "gesture";
  name: string;
  intentId: string;
  priority: Priority;
  timer?: ReturnType<typeof setTimeout>;
}

export interface Decision {
  outcome: Outcome;
  refusalCategory?: string;
  delta?: string;
  detail?: string;
}

export interface BehaviorEvents {
  onStateChanged(from: BasicState, to: BasicState, cause: Cause): void;
  onEpisodeStarted(ep: Episode, cause: Cause): void;
  onEpisodeEnded(ep: Episode, end: "completed" | "cancelled" | "interrupted" | "failed", by?: string): void;
  onEmotionChanged(active: { quality: string; intensity: string }[], replaced?: string): void;
}

const EPISODE_DURATION_MS: Record<string, number> = { expression: 1500, gesture: 2000 };
const IDEM_TTL_MS = Number(process.env.ABP_IDEM_TTL_MS ?? 60_000);
const IDEM_MAX_ENTRIES = 500;

export class BehaviorEngine {
  state: BasicState = "idle";
  emotions: { quality: string; intensity: string }[] = [{ quality: "neutral", intensity: "subtle" }];
  attention = "diffuse";
  presence = "full";
  current: Episode | null = null;
  private epCounter = 0;
  /** ABP-0009 §7.3 — janela limitada de idempotência: chave → decisão original + expiração. */
  private idem = new Map<string, { decision: Decision; expiresAt: number }>();

  constructor(private manifest: AvatarManifest, private events: BehaviorEvents) {}

  private pruneIdem(now: number) {
    for (const [k, entry] of this.idem) {
      if (entry.expiresAt <= now) this.idem.delete(k);
    }
    while (this.idem.size >= IDEM_MAX_ENTRIES) {
      const oldest = this.idem.keys().next().value;
      if (oldest === undefined) break;
      this.idem.delete(oldest);
    }
  }

  /** Ponto único de decisão sobre Intents (ABP-0004 §4.2: todo desfecho é observável). */
  decide(
    intentId: string,
    idemKey: string | undefined,
    body: any,
    granted: (capability: string) => boolean = () => true,
  ): Decision {
    const now = Date.now();
    if (idemKey) {
      const hit = this.idem.get(idemKey);
      if (hit && hit.expiresAt > now) {
        return { ...hit.decision, detail: "idempotent-replay" }; // devolve o desfecho original
      }
      if (hit) this.idem.delete(idemKey);
    }
    const d = this.decideFresh(intentId, body, granted);
    if (idemKey) {
      this.pruneIdem(now);
      this.idem.set(idemKey, { decision: d, expiresAt: now + IDEM_TTL_MS });
    }
    return d;
  }

  private decideFresh(intentId: string, body: any, granted: (capability: string) => boolean): Decision {
    // Capability negociada? (ABP-0007 §6 / §2) — vale também para cada parte de um composite.
    const needed: unknown[] =
      body.target === "episode"
        ? [body.episode?.kind]
        : body.target === "modulation"
          ? [body.emotion && "emotion", body.attention && "attention"]
          : [];
    const missing = needed.find((cap) => cap && !granted(cap as string));
    if (missing) return { outcome: "refused", refusalCategory: "capability", detail: `'${missing}' not in vigent set` };
    // Janela de validade (ABP-0008 §9): avaliada na recepção.
    if (typeof body.validityMs === "number" && body.validityMs <= 0) {
      return { outcome: "expired" };
    }
    switch (body.target) {
      case "state":
        return this.decideState(body.state);
      case "episode":
        return this.decideEpisode(intentId, body.episode, body.priority ?? "normal");
      case "modulation":
        return this.decideModulation(body);
      case "composite": {
        // Composição mínima: decide parte a parte.
        // Vazio ou todas recusadas -> refused; mistura de resultados -> degraded (composite-partial).
        const parts: any[] = body.parts ?? [];
        if (parts.length === 0)
          return { outcome: "refused", refusalCategory: "capability", detail: "composite without parts" };
        const decisions = parts.map((part) => this.decideFresh(intentId, part, granted));
        if (decisions.every((d) => d.outcome === "refused")) {
          return { outcome: "refused", refusalCategory: decisions[0].refusalCategory ?? "capability", detail: "all composite parts refused" };
        }
        const notAccepted = decisions.find((d) => d.outcome !== "accepted");
        if (!notAccepted) return { outcome: "accepted" };
        return { outcome: "degraded", refusalCategory: notAccepted.refusalCategory, delta: "composite-partial", detail: notAccepted.detail };
      }
      default:
        return { outcome: "refused", refusalCategory: "capability", detail: `unknown target '${body.target}'` };
    }
  }

  private decideState(to: string): Decision {
    const basics = this.manifest.states.basic as string[];
    if (!basics.includes(to)) {
      return { outcome: "refused", refusalCategory: "capability", detail: `state '${to}' not declared` };
    }
    const from = this.state;
    if (from === to) return { outcome: "accepted", detail: "no-op" };
    this.state = to as BasicState;
    this.events.onStateChanged(from, this.state, "client");
    return { outcome: "accepted" };
  }

  private decideEpisode(intentId: string, ep: any, priority: Priority): Decision {
    const kind = ep?.kind as "expression" | "gesture";
    const adm = (this.manifest.states.episodeAdmissibility as any)[kind] as string[] | undefined;
    const repertoire: string[] =
      (this.manifest.capabilities.find((c) => c.name === kind)?.params as any)?.repertoire ?? [];

    if (!adm) return { outcome: "refused", refusalCategory: "capability", detail: `unknown episode kind '${kind}'` };
    if (!repertoire.includes(ep.name))
      return { outcome: "refused", refusalCategory: "capability", detail: `'${ep.name}' not in ${kind} repertoire` };
    // ABP-0008 §4.1 — admissibilidade por estado:
    if (!adm.includes(this.state))
      return { outcome: "refused", refusalCategory: "state", detail: `${kind} not admissible in state '${this.state}'` };

    // ABP-0008 §8.3 — conflito: este runtime não compõe episódios (maxInFlightEpisodes: 1).
    if (this.current) {
      const rankNew = PRIORITY_RANK[priority];
      const rankCur = PRIORITY_RANK[this.current.priority];
      if (rankNew >= rankCur) {
        this.endEpisode(this.current, "interrupted", `e-${this.epCounter + 1}`); // §8.1.4: recência em empate
      } else {
        return { outcome: "refused", refusalCategory: "conflict", detail: `lower priority than running episode ${this.current.id}` };
      }
    }

    const episode: Episode = { id: `e-${++this.epCounter}`, kind, name: ep.name, intentId, priority };
    this.current = episode;
    this.events.onEpisodeStarted(episode, "client");
    episode.timer = setTimeout(() => {
      if (this.current?.id === episode.id) this.endEpisode(episode, "completed");
    }, EPISODE_DURATION_MS[kind]);
    return { outcome: "accepted" };
  }

  private decideModulation(body: any): Decision {
    // Valida tudo antes de aplicar qualquer parte: recusa não altera estado nem emite evento.
    if (body.emotion) {
      const declaredQualities =
        (this.manifest.capabilities.find((c) => c.name === "emotion")?.params as any)?.qualities as string[] | undefined;
      for (const q of body.emotion) {
        if (!EMOTIONS[q.quality])
          return { outcome: "refused", refusalCategory: "capability", detail: `emotion '${q.quality}' outside abp-core-8` };
        if (declaredQualities && !declaredQualities.includes(q.quality))
          return {
            outcome: "refused",
            refusalCategory: "capability",
            detail: `emotion '${q.quality}' not declared by avatar '${this.manifest.identity.avatarId}'`,
          };
        if (!INTENSITIES.includes(q.intensity))
          return { outcome: "refused", refusalCategory: "capability", detail: `intensity '${q.intensity}' invalid` };
      }
    }
    if (body.attention) {
      const targets: string[] =
        (this.manifest.capabilities.find((c) => c.name === "attention")?.params as any)?.targets ?? [];
      if (!targets.includes(body.attention.target))
        return { outcome: "refused", refusalCategory: "capability", detail: `attention target '${body.attention.target}' not declared` };
    }
    // Aplicação: só depois de toda a validação.
    if (body.emotion) {
      // Contradição modulatória (ABP-0008 §8.3.4): prevalece a mais recente.
      let replaced: string | undefined;
      const incoming: { quality: string; intensity: string }[] = body.emotion;
      const kept = this.emotions.filter((cur) => {
        const clash = incoming.some((n) => contradicts(cur.quality, n.quality));
        if (clash) replaced = cur.quality;
        return !clash;
      });
      this.emotions = [...kept.filter((k) => !incoming.some((n) => n.quality === k.quality)), ...incoming];
      this.events.onEmotionChanged(this.emotions, replaced);
    }
    if (body.attention) this.attention = body.attention.target;
    if (body.presence) this.presence = body.presence;
    return { outcome: "accepted" };
  }

  endEpisode(ep: Episode, end: "completed" | "cancelled" | "interrupted" | "failed", by?: string) {
    if (ep.timer) clearTimeout(ep.timer);
    if (this.current?.id === ep.id) this.current = null;
    this.events.onEpisodeEnded(ep, end, by);
  }

  /** Encerramento gracioso (ABP-0005 §7): retorno autônomo a idle. */
  gracefulWinddown() {
    if (this.current) this.endEpisode(this.current, "cancelled");
    if (this.state !== "idle") {
      const from = this.state;
      this.state = "idle";
      this.events.onStateChanged(from, "idle", "autonomy");
    }
  }
}
