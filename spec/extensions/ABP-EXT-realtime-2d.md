# ABP-EXT-realtime-2d — Extensões de Tempo Real 2D/VRM (`ext:abp.speech-sync@1.0` e `ext:abp.continuous@1.0`)

**Status:** Draft
**Categoria:** Extension — Normativa
**Namespaces:** `ext:abp.speech-sync@1.0` (`abp.speech-sync`, `1.0`) · `ext:abp.continuous@1.0` (`abp.continuous`, `1.0`)
**Requer:** ABP-0001 (§6), ABP-0002 (P2, P4, P5, P6, P7), ABP-0006, ABP-0007, ABP-0008 (Anexo A), ABP-0011 (§6.2), ABP-0013, ABP-0017
**Requerida por:** Runtimes 2D de alta cadência (Puppet, Canvas, Rive, Live2D) e avatares 3D VRM com sincronização labial e modulação contínua

---

## 1. Resumo

Este documento especifica duas Extensions públicas complementares projetadas para avatares reativos a **60 fps** — tanto *rigs* 2D articulados (Puppet em camadas PNG/SVG, Canvas, Rive, Live2D) quanto avatares 3D VRM:

1. **`ext:abp.speech-sync@1.0`**: canal declarativo de alinhamento labial (*lip-sync*) por visemas fonéticos (`aa`, `ih`, `ou`, `ee`, `oh`, `sil`), energia vocal normalizada (`0..1`) e deslocamento temporal (`tOffsetMs`), sem jamais transportar mídia ou áudio bruto pelo protocolo (ABP-0001 §6, ABP-0011 §6.2).
2. **`ext:abp.continuous@1.0`**: canal de modulação afetiva e direcional contínua em espaço dimensional — valência (`-1..1`), ativação/arousal (`0..1`) e olhar 2D normalizado (`gaze.x`, `gaze.y` em `-1..1`) — permitindo fluidez contínua entre quadros de renderização com degradação determinística para o vocabulário do núcleo (`abp-core-8`, ABP-0008 Anexo A).

Ambas as Extensions são independentes e negociáveis separadamente (ou em conjunto) conforme a ABP-0013 §5.

---

## 2. Alinhamento com os Princípios do ABP

1. **Separação de mídia (ABP-0001 §6, ABP-0011 §6.2):** `ext:abp.speech-sync@1.0` transporta exclusivamente **marcas simbólicas de alinhamento** (visema, energia, deslocamento temporal). Fluxos PCM, Opus, MP3 ou WebRTC pertencem a canais externos ao ABP.
2. **Independência de motor gráfico e rig (P2, P4, P5):**
   - Os visemas são abstrações fonético-articulatórias; a extensão **NÃO** referencia nomes de arquivos de *sprites*, coordenadas de textura, índices de *blendshape* VRM ou parâmetros internos de máquinas de estado Rive/Live2D.
   - Os valores de `gaze` (`x`, `y`) são direções semânticas normalizadas no espaço do olhar, **NÃO** coordenadas em pixels de tela nem ângulos mecânicos de articulação.
   - A frequência de renderização (ex.: 60 fps via `requestAnimationFrame`, física de molas/amortecimento ou interpolação *blend*) pertence inteiramente à implementação do Runtime (P5). O protocolo não impõe taxa fixa de quadros nem constantes de rigidez.

---

## 3. Declaração no Manifest e Negociação

Um Avatar que suporte uma ou ambas as Extensions DEVE declará-las no Manifest (ABP-0006 §3.7, ABP-0017 §4):

```json
{
  "extensions": [
    {
      "namespace": "abp.speech-sync",
      "version": "1.0",
      "uri": "ext:abp.speech-sync@1.0",
      "introduces": {
        "events": ["abp.speech-sync:viseme"]
      }
    },
    {
      "namespace": "abp.continuous",
      "version": "1.0",
      "uri": "ext:abp.continuous@1.0",
      "introduces": {
        "requests": ["abp.continuous:modulate"],
        "events": ["abp.continuous:changed"]
      }
    }
  ],
  "capabilities": [
    {
      "name": "ext:abp.speech-sync",
      "version": "1.0",
      "availability": "conditional",
      "params": {
        "visemes": ["aa", "ih", "ou", "ee", "oh", "sil"],
        "supportsEnergy": true,
        "maxCueRateHz": 60
      }
    },
    {
      "name": "ext:abp.continuous",
      "version": "1.0",
      "availability": "always",
      "params": {
        "axes": ["valence", "arousal"],
        "supportsGaze2D": true,
        "maxUpdateRateHz": 60
      }
    }
  ]
}
```

*(Exemplo informativo; os campos normativos são definidos nas Seções 4 e 5.)*

Regras de negociação (ABP-0007 §6, ABP-0013 §5):

1. Cada Extension DEVE ser negociada explicitamente no handshake.
2. Mensagens de uma Extension não presente no `vigentSet` DEVEM ser recusadas com `capability:not_negotiated` (`5001`).
3. Para controle de fluxo em alta cadência (até 60 Hz), o Runtime PODE declarar `maxCueRateHz` / `maxUpdateRateHz` no Manifest e aplicar `limit:rate_exceeded` (`7001`, ABP-0014 Anexo A) ou coalescência declarada em Policy quando excedido.

---

## 4. Extensão `ext:abp.speech-sync@1.0` (`SpeechSyncEvent`)

### 4.1 Propósito e Fluxo

`ext:abp.speech-sync@1.0` define o formato canônico **`SpeechSyncEvent`** (`spec/schema/abp-v1-extensions.schema.json#/$defs/SpeechSyncEvent`) para eventos e pistas de sincronização de fala alinhados a um fluxo de áudio ou síntese vocal (TTS) externo.

O `SpeechSyncEvent` pode ser empregado:
- No fluxo **Runtime → Client** como Event (`family: "event"`, `type: "abp.speech-sync:viseme"`), observável durante `speaking` quando o próprio Runtime ou seu sintetizador conduz o áudio;
- No fluxo **Client → Runtime** como pista declarativa de alinhamento (`family: "request"` ou notificação de alinhamento `type: "abp.speech-sync:viseme"`), quando o Client orquestra a síntese vocal externa e fornece a linha do tempo de visemas ao Runtime.

### 4.2 Campos Normativos de `SpeechSyncEvent`

| Campo | Tipo | Obrigatório | Restrições | Semântica |
|---|---|---|---|---|
| `viseme` | string | sim | ∈ `{"aa", "ih", "ou", "ee", "oh", "sil"}` | Categoria articulatória do visema no instante referido. |
| `energy` | number | sim | `[0, 1]` | Energia acústica/envelope vocal normalizada (`0` = silêncio/repouso, `1` = pico vocal). |
| `tOffsetMs` | number | sim | finito | Deslocamento temporal em milissegundos relativo à âncora da fala (`utteranceId` / início do fluxo de mídia externo). |
| `utteranceId` | string | não | `minLength: 1` | Identificador lógico da fala ou segmento TTS para correlação com áudio externo (ABP-0011 §6.2). |
| `durationMs` | number | não | `>= 0` | Duração estimada de sustentação do visema em milissegundos, quando conhecida por tabela de fonemas. |
| `cause` | string | não | ∈ `{"client", "autonomy", "system"}` | Obrigatório quando emitido como Event do Runtime (ABP-0011 §2). |

### 4.3 Vocabulário de Visemas e Mapeamento entre Runtimes

Os seis visemas canônicos cobrem o núcleo fonético interoperável entre avatares 2D reduzidos e VRM 3D:

| Visema | Articulação semântica | Mapeamento típico 2D (ex.: Puppet PNG/Rive/Live2D) | Mapeamento típico 3D (VRM) |
|---|---|---|---|
| `aa` | Boca aberta ampla (vogais abertas: /a/, /ɑ/) | forma aberta (`mouth-a`) modulada por `energy` | expressão `aa` |
| `ih` | Abertura média-estreita estirada (/i/, /ɪ/) | forma estirada (`mouth-ei`) | expressão `ih` |
| `ou` | Lábios arredondados projetados (/u/, /ʊ/, /w/) | forma circular fechada (`mouth-ou`) | expressão `ou` |
| `ee` | Abertura média-frontal (/e/, /ɛ/) | forma entreaberta (`mouth-ei` / intermediária) | expressão `ee` |
| `oh` | Lábios arredondados abertos (/o/, /ɔ/) | forma oval aberta (`mouth-ou` + abertura por `energy`) | expressão `oh` |
| `sil` | Repouso / fechamento bilabial / pausa silenciosa | boca neutra/fechada (`mouth-neutral`) | peso zero nos visemas vocálicos |

Regras normativas:

1. `sil` com `energy > 0` PODE ser interpretado pelo Runtime como murmúrio nasal/fechado ou suavizado para repouso; `energy = 0` indica ausência completa de atividade vocal.
2. Quando o Avatar estiver fora do estado `speaking`, o Runtime DEVERIA ignorar ou atenuar pistas de `SpeechSyncEvent` (ou recusar com `capability:episode_not_admissible_in_state`, `5004`, conforme Policy declarada), preservando a coerência estrutural da ABP-0008 §4.
3. Campos desconhecidos DEVEM ser ignorados com segurança (P6).

---

## 5. Extensão `ext:abp.continuous@1.0` (`ContinuousModulation`)

### 5.1 Propósito e Fluxo

`ext:abp.continuous@1.0` permite que Clients e Runtimes ajustem a camada modulatória (ABP-0008 §§5, 7) com granularidade contínua — ideal para rastreamento interativo de olhar a 60 fps e transições afetivas suaves em *rigs* 2D com física de molas ou em modelos 3D VRM.

No *wire format* JSON (ABP-0017 §2), a intenção contínua trafega em `family: "request"`, `type: "abp.continuous:modulate"`, com `body` conforme **`ContinuousModulation`** (`spec/schema/abp-v1-extensions.schema.json#/$defs/ContinuousModulation`). Alterações efetivas ou autônomas PODEM ser reportadas pelo Runtime via Event `abp.continuous:changed`.

### 5.2 Campos Normativos de `ContinuousModulation`

Todo objeto `ContinuousModulation` DEVE conter ao menos um dentre `valence`, `arousal` ou `gaze`:

| Campo | Tipo | Obrigatório | Restrições | Semântica |
|---|---|---|---|---|
| `valence` | number | não | `[-1, 1]` | Valência afetiva contínua: `-1.0` (muito negativa), `0.0` (neutra), `+1.0` (muito positiva). |
| `arousal` | number | não | `[0, 1]` | Ativação/excitação afetiva contínua: `0.0` (repouso calmo), `1.0` (alta ativação/energia). |
| `gaze` | objeto `{ x, y }` | não | `x ∈ [-1, 1]`, `y ∈ [-1, 1]` | Direção normalizada do olhar 2D no plano comunicativo do Avatar: `x` (`-1` esquerda do avatar/campo, `0` centro, `+1` direita); `y` (`-1` abaixo, `0` horizonte/olhos, `+1` acima). |
| `priority` | string | não | ∈ `{"background", "normal", "urgent"}` | Prioridade conforme ABP-0008 §8.2 (padrão `"normal"`). |
| `validityMs` | number | não | `>= 0` | Janela de validade declarativa (ABP-0008 §9). |

### 5.3 Regra de Redução para o Núcleo (`abp-core-8`, ABP-0008 §5.1)

Cumprindo a obrigação normativa da ABP-0008 §5.1 e Anexo A, todo ponto `(valence, arousal)` possui redução definida para exatamente uma qualidade e intensidade do vocabulário emocional do núcleo:

| Região de `valence` | Região de `arousal` | Qualidade `abp-core-8` | Intensidade sugerida |
|---|---|---|---|
| `valence >= 0.25` | `arousal >= 0.65` | `joy` | proporcional à distância de `(0, 0)` |
| `valence >= 0.25` | `0.30 <= arousal < 0.65` | `interest` | `subtle` / `moderate` / `strong` |
| `valence >= 0.25` | `arousal < 0.30` | `serenity` | proporcional a `valence` |
| `-0.25 < valence < 0.25` | `arousal >= 0.65` | `surprise` | proporcional a `arousal` |
| `-0.25 < valence < 0.25` | `arousal < 0.65` | `neutral` | `subtle` (ou `moderate` se `arousal >= 0.35`) |
| `valence <= -0.25` | `0.30 <= arousal < 0.65` | `concern` | proporcional a `\|valence\|` |
| `valence <= -0.25` | `arousal < 0.30` | `sadness` | proporcional a `\|valence\|` |
| `valence <= -0.25` | `arousal >= 0.65` | `frustration` | proporcional à magnitude conjunta |

### 5.4 Semântica de Cadência, Interpolação e Conflitos

1. **Coexistência com o núcleo (ABP-0008 §8.3.4):** uma Intent `emotion` discreta do núcleo e uma `ContinuousModulation` atuam sobre a mesma camada modulatória; prevalece a determinação mais recente. O Runtime PODE projetar qualidades `abp-core-8` para `(valence, arousal)` internamente para manter continuidade visual sem saltos.
2. **Suavização autônoma:** mesmo que atualizações cheguem a 10 Hz, 30 Hz ou 60 Hz com *jitter* de rede, o Runtime DEVERIA interpolar continuamente (por exemplo, por amortecimento de mola em *rigs* 2D ou *slerp*/expressão em VRM) entre os alvos recebidos.
3. **Atualizações parciais:** o envio apenas de `{ "gaze": { "x": 0.35, "y": 0.1 } }` preserva os valores vigentes de `valence` e `arousal` até alteração explícita ou decaimento declarado.
4. **Semântica de desfecho em alta frequência:** quando o Client envia `abp.continuous:modulate` em regime contínuo, o Runtime DEVE responder conformemente à negociação (emissão de `intent.outcome` por Intent ou regime coalescido explicitamente declarado na negociação da Extension, nunca descartando recusas por Policy ou capacidade em silêncio).
5. **Fronteira de Session (ABP-0008 §9):** ao encerramento da Session, `valence`, `arousal` e `gaze` retornam ao repouso (`valence: 0`, `arousal: 0`, `gaze: { x: 0, y: 0 }`) conforme Policies do Runtime.

---

## 6. Exemplos *(Informativo)*

### 6.1 `SpeechSyncEvent` (`ext:abp.speech-sync@1.0`)

```json
{
  "abp": "1.0",
  "id": "e-0812",
  "session": "s-9af31",
  "family": "event",
  "type": "abp.speech-sync:viseme",
  "seq": 812,
  "ts": "2026-12-17T16:31:10.048-03:00",
  "body": {
    "viseme": "aa",
    "energy": 0.78,
    "tOffsetMs": 140,
    "utteranceId": "utt-004",
    "durationMs": 85,
    "cause": "client"
  }
}
```

### 6.2 `ContinuousModulation` (`ext:abp.continuous@1.0`)

```json
{
  "abp": "1.0",
  "id": "m-0813",
  "session": "s-9af31",
  "family": "request",
  "type": "abp.continuous:modulate",
  "seq": 813,
  "ts": "2026-12-17T16:31:10.064-03:00",
  "body": {
    "valence": 0.62,
    "arousal": 0.48,
    "gaze": {
      "x": 0.18,
      "y": 0.05
    },
    "priority": "normal"
  }
}
```
