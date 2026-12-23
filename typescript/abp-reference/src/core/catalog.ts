/**
 * ABP Reference — core/catalog.ts
 * Materializa: ABP-0014 Anexo A (códigos) e ABP-0008 Anexo A (emoções).
 */

export type Severity = "message" | "session" | "endpoint";
export type Recovery = "retryable" | "correctable" | "terminal";

export interface ErrorDef {
  code: number;
  codeName: string;
  category: string;
  severity: Severity;
  recovery: Recovery;
}

const E = (code: number, codeName: string, severity: Severity, recovery: Recovery): ErrorDef => ({
  code,
  codeName,
  category: codeName.split(":")[0],
  severity,
  recovery,
});

export const ERRORS = {
  MALFORMED: E(1001, "protocol:malformed_message", "message", "correctable"),
  UNKNOWN_FAMILY: E(1002, "protocol:unknown_family", "message", "correctable"),
  UNKNOWN_TYPE: E(1003, "protocol:unknown_type", "message", "correctable"),
  INVALID_ENVELOPE: E(1004, "protocol:invalid_envelope", "message", "correctable"),
  SEQ_VIOLATION: E(1005, "protocol:sequence_violation", "session", "terminal"),
  UNSUPPORTED_VERSION: E(2001, "version:unsupported_protocol_version", "session", "terminal"),
  VERSION_MISMATCH: E(2002, "version:message_version_mismatch", "message", "correctable"),
  SESSION_NOT_FOUND: E(3001, "session:not_found", "session", "terminal"),
  SESSION_NOT_ACTIVE: E(3003, "session:not_active", "message", "correctable"),
  RESUME_EXPIRED: E(3004, "session:resume_window_expired", "session", "terminal"),
  REQUIRED_MISSING: E(4001, "negotiation:required_capability_missing", "session", "terminal"),
  ALREADY_NEGOTIATED: E(4003, "negotiation:already_negotiated", "message", "correctable"),
  CAP_NOT_NEGOTIATED: E(5001, "capability:not_negotiated", "message", "correctable"),
  UNKNOWN_STATE: E(5002, "capability:unknown_state", "message", "correctable"),
  UNKNOWN_ATTENTION: E(5003, "capability:unknown_attention_target", "message", "correctable"),
  RATE_EXCEEDED: E(7001, "limit:rate_exceeded", "message", "retryable"),
  AUTH_FAILED: E(8001, "security:authentication_failed", "session", "terminal"),
  INTERNAL: E(9002, "internal:failure", "session", "terminal"),
} as const;

/** ABP-0008 Anexo A — as oito qualidades do núcleo. */
export interface EmotionQuality {
  name: string;
  valence: "positive" | "neutral" | "negative";
  activation: "low" | "mid" | "high";
}

export const EMOTIONS: Record<string, EmotionQuality> = {
  joy: { name: "joy", valence: "positive", activation: "high" },
  interest: { name: "interest", valence: "positive", activation: "mid" },
  serenity: { name: "serenity", valence: "positive", activation: "low" },
  surprise: { name: "surprise", valence: "neutral", activation: "high" },
  neutral: { name: "neutral", valence: "neutral", activation: "low" },
  concern: { name: "concern", valence: "negative", activation: "mid" },
  sadness: { name: "sadness", valence: "negative", activation: "low" },
  frustration: { name: "frustration", valence: "negative", activation: "high" },
  // Extensão do avatar Aria (declarada no Manifest — ABP-0006; mesmas regras do Anexo A):
  excitement: { name: "excitement", valence: "positive", activation: "high" },
  amusement: { name: "amusement", valence: "positive", activation: "mid" },
  pride: { name: "pride", valence: "positive", activation: "mid" },
  affection: { name: "affection", valence: "positive", activation: "low" },
  confusion: { name: "confusion", valence: "neutral", activation: "mid" },
  embarrassment: { name: "embarrassment", valence: "negative", activation: "mid" },
  boredom: { name: "boredom", valence: "negative", activation: "low" },
  fear: { name: "fear", valence: "negative", activation: "high" },
};

export const INTENSITIES = ["subtle", "moderate", "strong"] as const;
export type Intensity = (typeof INTENSITIES)[number];

/** Contradição por par de valência oposta (Anexo A, regra 2): prevalece a recência. */
export function contradicts(a: string, b: string): boolean {
  const qa = EMOTIONS[a];
  const qb = EMOTIONS[b];
  if (!qa || !qb) return false;
  return (
    (qa.valence === "positive" && qb.valence === "negative") ||
    (qa.valence === "negative" && qb.valence === "positive")
  );
}
