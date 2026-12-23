# Anexos Normativos

## ABP-0008 — Anexo A: Vocabulário Emocional Mínimo

**Status:** Draft · Normativo · Cumpre ABP-0008 §5.1

Qualidades do núcleo, posicionadas nos eixos exigidos (valência × ativação). Intensidade: escala ordinal `subtle` | `moderate` | `strong`. Todo Runtime conformante DEVE aceitar as oito qualidades; a fidelidade da manifestação segue as regras normais de adaptação/degradação (ABP-0007 §7).

| Qualidade (canônica) | Valência | Ativação | Semântica declarada |
|---|---|---|---|
| `joy` | positiva | alta | contentamento expansivo, celebração |
| `interest` | positiva | média | engajamento curioso, atenção calorosa |
| `serenity` | positiva | baixa | calma positiva, acolhimento tranquilo |
| `surprise` | neutra | alta | reação a inesperado, sem juízo |
| `neutral` | neutra | baixa | repouso afetivo; valor de decaimento padrão |
| `concern` | negativa | média | preocupação empática, apreensão contida |
| `sadness` | negativa | baixa | pesar contido, gravidade |
| `frustration` | negativa | alta | contrariedade ativa, urgência negativa |

Regras: (1) `neutral` é o valor de repouso padrão para decaimento declarado (ABP-0008 §9), salvo declaração diversa no Manifest; (2) composições contraditórias — par com mesma dimensão dominante e valência oposta (`joy`+`frustration`, `serenity`+`sadness`) — resolvem-se pela recência (ABP-0008 §8.3.4); demais pares PODEM coexistir; (3) Extensions de paleta rica DEVEM declarar a redução de cada qualidade própria para exatamente uma qualidade deste anexo (ABP-0008 §5.1).

---

## ABP-0014 — Anexo A: Catálogo de Códigos de Erro do Núcleo

**Status:** Draft · Normativo · Cumpre ABP-0014 §4.1

Faixas numéricas por categoria (milhar = categoria, na ordem da ABP-0014 §3). Nome simbólico: `categoria:condição` (ABP-0017 §3.4 transporta ambos). Severidade e recuperação indicadas são as padrão; a mensagem concreta pode agravar severidade, nunca abrandar recuperação.

| Código | Nome simbólico | Sev. | Recuperação |
|---|---|---|---|
| **1xxx Protocolo** | | | |
| 1001 | `protocol:malformed_message` | message | correctable |
| 1002 | `protocol:unknown_family` | message | correctable |
| 1003 | `protocol:unknown_type` | message | correctable |
| 1004 | `protocol:invalid_envelope` | message | correctable |
| 1005 | `protocol:sequence_violation` | session | terminal |
| **2xxx Versão** | | | |
| 2001 | `version:unsupported_protocol_version` | session | terminal |
| 2002 | `version:message_version_mismatch` | message | correctable |
| 2003 | `version:unsupported_capability_version` | message | correctable |
| **3xxx Sessão** | | | |
| 3001 | `session:not_found` | session | terminal |
| 3002 | `session:terminated` | session | terminal |
| 3003 | `session:not_active` | message | correctable |
| 3004 | `session:resume_window_expired` | session | terminal |
| 3005 | `session:init_timeout` | session | terminal |
| **4xxx Negociação** | | | |
| 4001 | `negotiation:required_capability_missing` (detalhe: `missing[]`) | session | terminal |
| 4002 | `negotiation:extension_dependency_unresolved` | message | correctable |
| 4003 | `negotiation:already_negotiated` | message | correctable |
| **5xxx Capacidade** | | | |
| 5001 | `capability:not_negotiated` | message | correctable |
| 5002 | `capability:unknown_state` | message | correctable |
| 5003 | `capability:unknown_attention_target` | message | correctable |
| 5004 | `capability:episode_not_admissible_in_state` | message | correctable |
| **6xxx Política** | | | |
| 6001 | `policy:behavior_denied` | message | terminal (no escopo da Intent) |
| 6002 | `policy:client_not_authorized` | session | terminal |
| **7xxx Limitação** | | | |
| 7001 | `limit:rate_exceeded` (detalhe: `retryAfterMs`) | message | retryable |
| 7002 | `limit:concurrency_exceeded` | message | retryable |
| 7003 | `limit:message_too_large` | message | correctable |
| **8xxx Segurança** (detalhes deliberadamente opacos — ABP-0014 §7.1) | | | |
| 8001 | `security:authentication_failed` | session | terminal |
| 8002 | `security:integrity_violation` | session | terminal |
| 8003 | `security:replay_detected` | session | terminal |
| **9xxx Interna** | | | |
| 9001 | `internal:transient` (detalhe: `retryAfterMs` opcional) | message | retryable |
| 9002 | `internal:failure` | session | terminal |

Regras de evolução conforme ABP-0014 §8: códigos imutáveis; adições apenas dentro das faixas; remoção só por depreciação com sucessor declarado.
