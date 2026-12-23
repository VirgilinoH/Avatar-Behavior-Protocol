# ABP-0017 — Wire Format: JSON

**Status:** Draft
**Categoria:** Operacional — Normativa
**Requer:** ABP-0009, ABP-0012, ABP-0014, ABP-0015
**Requerida por:** ABP-0018, implementações de referência

---

## 1. Resumo

Este documento define a serialização JSON do modelo lógico de mensagens (ABP-0009). É o primeiro *wire format* do ABP; outros (por exemplo, binário) poderão ser definidos por RFCs futuras sob as mesmas regras de mapeamento. Um binding declara qual wire format utiliza (ABP-0010 §2.3); a ABP-0018 (WebSocket) utiliza este.

Regras gerais: codificação UTF-8; uma mensagem = um documento JSON (objeto raiz); nomes de campo em `lowerCamelCase`; campos desconhecidos DEVEM ser ignorados (P6; ABP-0009 §8); campos ausentes opcionais equivalem a não declarados — `null` NÃO DEVE ser usado como valor.

---

## 2. Envelope

Todo documento raiz materializa o envelope da ABP-0009 §3:

| Campo | Tipo | Obrigatório | Fonte lógica |
|---|---|---|---|
| `abp` | string (versão negociada, ex. `"1.0"`) | sim | ABP-0009 §5 |
| `id` | string (identidade da mensagem) | sim | ABP-0009 §4 |
| `session` | string | sim, exceto estabelecimento | ABP-0009 §3 |
| `family` | string: `request` \| `response` \| `error` \| `event` \| `control` | sim | ABP-0009 §2 |
| `type` | string (tipo dentro da família; namespaced se de Extension) | sim | ABP-0009 §3 |
| `seq` | inteiro ≥ 1, estritamente crescente por direção | sim | ABP-0009 §7.1 |
| `ts` | string RFC 3339 com offset | sim | ABP-0009 §6 |
| `correl` | string (id da Solicitação de origem) | quando aplicável | ABP-0009 §3 |
| `idem` | string (chave de idempotência) | quando aplicável | ABP-0009 §7.3 |
| `auth` | objeto (material de segurança conforme regime do handshake) | conforme ABP-0012 §5.1 | ABP-0012 |
| `body` | objeto (corpo específico do tipo) | conforme o tipo | RFCs de domínio |

Tipos de Extension são qualificados como `"<namespace>:<tipo>"`; tipos do núcleo não portam namespace.

---

## 3. Corpos do núcleo (formas canônicas)

As formas abaixo materializam os corpos definidos nas RFCs de domínio. Exemplos são informativos; os campos e sua semântica são normativos.

### 3.1 Intent (`family: "request"`, `type: "intent"`)

```json
{
  "abp": "1.0",
  "id": "m-0142",
  "session": "s-9af31",
  "family": "request",
  "type": "intent",
  "seq": 142,
  "ts": "2026-07-07T14:03:22.412-03:00",
  "idem": "k-77c1",
  "body": {
    "target": "episode",
    "episode": { "kind": "expression", "name": "greeting", "qualifiers": { "warmth": "strong" } },
    "priority": "normal",
    "validityMs": 4000
  }
}
```

`body.target` ∈ `state` | `episode` | `modulation` | `composite` (ABP-0008 §3.1). Para `state`: `{ "state": "listening" }`. Para `modulation`: `{ "emotion": [{ "quality": "serenity", "intensity": "moderate" }] }` e/ou `{ "attention": { "target": "interlocutor" } }` e/ou `{ "presence": "full" }`. Para `composite`: `parts` como lista ordenada dos anteriores. `priority` ∈ `background` | `normal` | `urgent` (ABP-0008 §8.2).

### 3.2 Response (`family: "response"`)

Corpo mínimo `{ "accepted": true }` — recepção e validade formal (ABP-0009 §2, nota); o desfecho semântico segue por Event.

### 3.3 Events (`family: "event"`)

Todo Event porta `body.cause` ∈ `client` | `autonomy` | `system` (ABP-0011 §2). Tipos obrigatórios (ABP-0011 §3) e formas:

- `session.initialized` — `{ "vigentSet": {...}, "initialState": "idle" }`
- `session.suspended` / `session.resumed` (com `resync`: estado corrente, desfechos pendentes, `lastSeq` de cada direção) / `session.terminated` (`reason`)
- `state.changed` — `{ "from": "idle", "to": "listening", "cause": "client" }`
- `intent.outcome` — `{ "intent": "m-0142", "outcome": "degraded", "delta": "reduced-form", "cause": "client" }`; `outcome` ∈ `accepted` | `adapted` | `degraded` | `refused` | `expired`; `refused` porta `refusalCategory`.
- `episode.started` / `episode.ended` — `{ "episode": "e-0009", "intent": "m-0142", "end": "interrupted", "by": "e-0011" }`; `end` ∈ `completed` | `cancelled` | `interrupted` | `failed`.

### 3.4 Error (`family: "error"`)

```json
{
  "family": "error",
  "type": "error",
  "correl": "m-0142",
  "body": {
    "category": "limit",
    "code": 7001,
    "codeName": "limit:rate_exceeded",
    "severity": "message",
    "recovery": "retryable",
    "retryAfterMs": 1200,
    "detail": "Intent rate limit for this session"
  }
}
```

Campos conforme ABP-0014 §2; catálogo na ABP-0014 Anexo A. `severity` ∈ `message` | `session` | `endpoint`; `recovery` ∈ `retryable` | `correctable` | `terminal`.

### 3.5 Controle (`family: "control"`)

Tipos do núcleo: `hello` (abertura: identidade, versões suportadas, credenciais), `negotiate` / `negotiated` (ABP-0007; `required[]`, `desired[]` → `vigentSet`), `resume` (retomada: `session`, `resumeToken`, `lastSeqSeen`), `bye` (encerramento gracioso, `reason`), `ping` / `pong` (vitalidade lógica).

---

## 4. Manifest em JSON

O Manifest (ABP-0006) serializa-se como documento JSON com as oito seções (§3.1–3.8) como objetos de topo: `identity`, `version` (incluindo `protocolVersions[]`), `capabilities[]`, `states`, `limitations`, `policies`, `extensions[]`, `metadata`, mais `integrity` (prova de atribuição — ABP-0012 §5.2, mecanismo declarado pelo binding). Cada capability: `{ "name", "version", "availability", "params" }`.

---

## 5. Conformidade

Uma implementação conformante a este wire format DEVE: emitir apenas documentos que satisfaçam a Seção 2; ignorar campos desconhecidos; recusar com `protocol:malformed_message` documentos que violem tipos ou obrigatoriedades; e nunca atribuir semântica à ordem de campos ou a espaços em branco.
