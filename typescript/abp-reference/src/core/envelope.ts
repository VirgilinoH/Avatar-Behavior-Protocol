/**
 * ABP Reference — core/envelope.ts
 * Materializa ABP-0017 §2 (envelope) e §5 (validação de borda).
 */

export type Family = "request" | "response" | "error" | "event" | "control";

export interface Envelope {
  abp: string;
  id: string;
  session?: string;
  family: Family;
  type: string;
  seq: number;
  ts: string;
  correl?: string;
  idem?: string;
  auth?: Record<string, unknown>;
  body?: Record<string, unknown>;
  // ABP-0009 §8 / P6: campos desconhecidos são tolerados e ignorados.
  [unknown: string]: unknown;
}

const FAMILIES: Family[] = ["request", "response", "error", "event", "control"];

export interface ValidationFailure {
  code: number;
  codeName: string;
  detail: string;
}

/** Validação estrutural do envelope (ABP-0017 §5). Retorna null se válido. */
export function validateEnvelope(raw: unknown): ValidationFailure | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return fail(1001, "protocol:malformed_message", "root must be a JSON object");
  }
  const m = raw as Record<string, unknown>;
  for (const f of ["abp", "id", "family", "type"]) {
    if (typeof m[f] !== "string" || (m[f] as string).length === 0) {
      return fail(1004, "protocol:invalid_envelope", `missing or invalid '${f}'`);
    }
  }
  if (!FAMILIES.includes(m.family as Family)) {
    return fail(1002, "protocol:unknown_family", `unknown family '${m.family}'`);
  }
  if (!Number.isInteger(m.seq) || (m.seq as number) < 1) {
    return fail(1004, "protocol:invalid_envelope", "'seq' must be integer >= 1");
  }
  if (typeof m.ts !== "string" || Number.isNaN(Date.parse(m.ts))) {
    return fail(1004, "protocol:invalid_envelope", "'ts' must be RFC 3339");
  }
  return null;
}

function fail(code: number, codeName: string, detail: string): ValidationFailure {
  return { code, codeName, detail };
}

export function parseMessage(text: string): { env?: Envelope; err?: ValidationFailure } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { err: fail(1001, "protocol:malformed_message", "invalid JSON") };
  }
  const v = validateEnvelope(raw);
  return v ? { err: v } : { env: raw as Envelope };
}
