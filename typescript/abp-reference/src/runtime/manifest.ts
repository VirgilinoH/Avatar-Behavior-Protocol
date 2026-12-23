/**
 * ABP Reference — runtime/manifest.ts
 * Manifests multi-avatar de referência (ABP-0006, ABP-0019, serialização ABP-0017 §4).
 */

export interface CapabilityDecl {
  name: string;
  version: string;
  availability: string;
  params: Record<string, unknown>;
}

export interface AvatarManifest {
  identity: {
    avatarId: string;
    name: string;
    profile?: string;
    description: string;
    publisher: string;
  };
  version: {
    manifestVersion: string;
    protocolVersions: string[];
  };
  capabilities: CapabilityDecl[];
  states: {
    basic: string[];
    additional: unknown[];
    episodeAdmissibility: Record<string, string[]>;
  };
  limitations: {
    maxConcurrentSessions: number;
    maxIntentsPerSecond: number;
    maxInFlightEpisodes: number;
  };
  policies: {
    refusalSignaling: string;
    reconnectWindowMs: number;
    livenessThresholdMs: number;
  };
  extensions: unknown[];
  metadata: Record<string, unknown>;
  integrity: Record<string, unknown>;
}

export const ARIA_MANIFEST: AvatarManifest = {
  identity: {
    avatarId: "aria",
    name: "Aria",
    profile: "tier-3-gestural",
    description: "Reference Tier 3 gestural avatar for the ABP demo",
    publisher: "abp-reference-project",
  },
  version: {
    manifestVersion: "1.0.0",
    protocolVersions: ["1.0"],
  },
  capabilities: [
    { name: "expression", version: "1.0", availability: "always", params: { repertoire: ["greeting", "smile", "surprise"] } },
    { name: "gesture", version: "1.0", availability: "conditional", params: { repertoire: ["wave", "point", "nod"] } },
    {
      name: "emotion",
      version: "1.0",
      availability: "always",
      params: {
        vocabulary: "abp-core-8+aria-ext-8",
        qualities: [
          "joy", "interest", "serenity", "surprise", "neutral", "concern", "sadness", "frustration",
          "excitement", "amusement", "pride", "affection", "confusion", "embarrassment", "boredom", "fear",
        ],
      },
    },
    { name: "attention", version: "1.0", availability: "always", params: { targets: ["interlocutor", "diffuse"] } },
    { name: "farewell", version: "1.0", availability: "always", params: {} },
  ],
  states: {
    basic: ["idle", "listening", "thinking", "speaking"],
    additional: [],
    // ABP-0008 §4.1 — admissibilidade de episódios por estado:
    episodeAdmissibility: { gesture: ["speaking"], expression: ["idle", "listening", "thinking", "speaking"] },
  },
  limitations: {
    maxConcurrentSessions: 8,
    maxIntentsPerSecond: 10,
    maxInFlightEpisodes: 1, // o runtime de referência não compõe episódios (ABP-0008 §8.3.1)
  },
  policies: {
    refusalSignaling: "intent.outcome with refusalCategory",
    reconnectWindowMs: 30000,
    livenessThresholdMs: 15000,
  },
  extensions: [],
  metadata: { license: "Apache-2.0", languages: ["pt-BR", "en"] },
  integrity: { scheme: "demo-unsigned", note: "reference demo only; see ABP-0012 §5.2" },
};

export const BIT_MANIFEST: AvatarManifest = {
  identity: {
    avatarId: "bit",
    name: "Bit",
    profile: "tier-1-minimal",
    description: "Minimal Tier 1 mascot avatar (eyes + mouth visor)",
    publisher: "abp-reference-project",
  },
  version: {
    manifestVersion: "1.0.0",
    protocolVersions: ["1.0"],
  },
  capabilities: [
    {
      name: "emotion",
      version: "1.0",
      availability: "always",
      params: {
        vocabulary: "abp-tier1-6",
        qualities: ["neutral", "joy", "surprise", "concern", "sadness", "confusion"],
      },
    },
  ],
  states: {
    basic: ["idle", "listening", "thinking", "speaking"],
    additional: [],
    episodeAdmissibility: {},
  },
  limitations: {
    maxConcurrentSessions: 8,
    maxIntentsPerSecond: 10,
    maxInFlightEpisodes: 0,
  },
  policies: {
    refusalSignaling: "intent.outcome with refusalCategory",
    reconnectWindowMs: 30000,
    livenessThresholdMs: 15000,
  },
  extensions: [],
  metadata: { license: "Apache-2.0", languages: ["pt-BR", "en"] },
  integrity: { scheme: "demo-unsigned", note: "reference demo only; see ABP-0012 §5.2" },
};

export const AVATARS: Record<string, AvatarManifest> = {
  aria: ARIA_MANIFEST,
  bit: BIT_MANIFEST,
};

// Mantidos para compatibilidade com importações existentes:
export const AVATAR_ID = "aria";
export const MANIFEST = ARIA_MANIFEST;

// ---- Avatares do playground (public/playground.html): um por faixa do ABP-0019 ----
function playgroundManifest(
  avatarId: string,
  name: string,
  profile: string,
  description: string,
  capabilities: CapabilityDecl[],
): AvatarManifest {
  const admissibility: Record<string, string[]> = {};
  if (capabilities.some((c) => c.name === "expression")) admissibility.expression = [...BIT_MANIFEST.states.basic];
  if (capabilities.some((c) => c.name === "gesture")) admissibility.gesture = ["speaking"];
  return {
    ...BIT_MANIFEST,
    identity: { avatarId, name, profile, description, publisher: "abp-reference-project" },
    capabilities,
    states: { basic: [...BIT_MANIFEST.states.basic], additional: [], episodeAdmissibility: admissibility },
    limitations: { ...BIT_MANIFEST.limitations, maxInFlightEpisodes: admissibility.expression ? 1 : 0 },
  };
}

const cap = (name: string, params: Record<string, unknown>, availability = "always"): CapabilityDecl => ({
  name,
  version: "1.0",
  availability,
  params,
});
const CORE_8 = ["neutral", "joy", "interest", "serenity", "surprise", "concern", "sadness", "frustration"];
// ABP-0006 §3.3.1 — descrições da intenção comunicativa (quando usar), não da animação.
const EXPRESSION_DESCRIPTIONS = {
  greeting: "Cumprimento facial de chegada. Para receber alguém ou abrir a conversa.",
  smile: "Sorriso aberto e acolhedor. Para mostrar simpatia ou concordância leve.",
  surprise: "Olhos e sobrancelhas arregalados. Para reagir a algo inesperado.",
  wink: "Piscadela de cumplicidade. Para sinalizar brincadeira compartilhada ou confirmar algo em tom leve.",
};
const GESTURE_DESCRIPTIONS = {
  wave: "Aceno de mão. Para cumprimentar à distância ou se despedir informalmente.",
  point: "Apontar com o braço. Para direcionar a atenção do interlocutor a algo na tela ou no ambiente.",
  nod: "Aceno afirmativo com a cabeça. Para concordar ou confirmar que entendeu.",
  tilt: "Inclinação curiosa da cabeça. Para demonstrar interesse ou pedir que o interlocutor continue.",
  shrug: "Encolher de ombros. Para expressar que não sabe, indiferença ou falta de resposta.",
};
const PLAYGROUND_FACE = [
  cap("emotion", { vocabulary: "abp-core-8", qualities: CORE_8 }),
  cap("expression", {
    repertoire: ["greeting", "smile", "surprise", "wink"],
    descriptions: EXPRESSION_DESCRIPTIONS,
  }),
  cap("attention", { targets: ["interlocutor", "diffuse", "screen", "notes"] }),
];

export const PINGO_MANIFEST = playgroundManifest("pingo", "Pingo", "tier-1-minimal", "Blob mascot: states and emotion only", [
  cap("emotion", { vocabulary: "abp-tier1-5", qualities: ["neutral", "joy", "surprise", "concern", "sadness"] }),
]);
export const LIA_MANIFEST = playgroundManifest("lia", "Lia", "tier-2-expressive", "Head-and-shoulders character with expressions and gaze", PLAYGROUND_FACE);
export const ZECA_MANIFEST = playgroundManifest("zeca", "Zeca", "tier-3-gestural", "Half-body character with articulated arms", [
  ...PLAYGROUND_FACE,
  cap("gesture", { repertoire: ["wave", "point", "nod", "tilt", "shrug"], descriptions: GESTURE_DESCRIPTIONS }, "conditional"),
]);
