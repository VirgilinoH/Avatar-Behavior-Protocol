# ABP-0018 — WebSocket Binding

**Status:** Draft
**Categoria:** Operacional — Normativa
**Requer:** ABP-0005, ABP-0010, ABP-0012, ABP-0017
**Requerida por:** implementações de referência

---

## 1. Resumo

Especificação operacional do binding WebSocket, o binding de referência do ABP (ABP-0010 §3.2), sobre o wire format JSON (ABP-0017). Este documento satisfaz, ponto a ponto, o contrato abstrato da ABP-0010 §2.

---

## 2. Descoberta (contrato §2.4)

O Manifest de um Avatar é obtido por HTTPS GET no caminho well-known do Runtime:

```
https://<host>/.well-known/abp/avatars            → lista de avatares hospedados
https://<host>/.well-known/abp/avatars/<avatarId> → Manifest JSON (ABP-0017 §4)
```

Respostas DEVEM usar `Content-Type: application/abp+json`. O anúncio de bindings (ABP-0010 §4.4) integra o corpo da lista, incluindo a URL de conexão WebSocket de cada avatar.

## 3. Conexão e estabelecimento

1. O Client abre `wss://` (TLS obrigatório — cumpre confidencialidade/integridade de canal, ABP-0012 §5.1, regime "proteção por canal") na URL anunciada, solicitando o subprotocolo `abp.v1`. O Runtime DEVE recusar conexões sem o subprotocolo acordado.
2. **Uma conexão = uma Session** nesta versão (sem multiplexação — decisão de simplicidade permitida pela ABP-0010 §4.3).
3. Primeiro quadro do Client: `control/hello` (ABP-0017 §3.5) com identidade, credenciais e versões suportadas. O Runtime responde `hello` próprio (autenticação mútua — ABP-0012 §3.1) e a fase `negotiate`/`negotiated` segue (ABP-0007). O `negotiated` do Runtime carrega também o `resumeToken` da Session (Seção 6).
4. O Event `session.initialized` conclui o estabelecimento (ABP-0011 §3.1).

## 4. Enquadramento (contrato §2.3)

Um quadro de texto WebSocket = exatamente um documento JSON ABP-0017. Quadros binários NÃO DEVEM ser usados por este binding; fragmentação WebSocket é transparente (vale o quadro remontado). Tamanho máximo de mensagem: declarável pelo Runtime no `hello`; excesso → `limit:message_too_large`.

## 5. Ordem, entrega e vitalidade (contratos §2.2, §2.5)

1. O WebSocket provê ordem e confiabilidade por conexão; o marcador `seq` (ABP-0017 §2) permanece obrigatório — é ele que dá continuidade lógica **através de reconexões** e detecta perda na retomada (ABP-0005 §6.2).
2. Vitalidade: `control/ping`/`pong` lógicos em intervalo negociado no `hello`; o limiar de vitalidade da Session (ABP-0005 §5) é contado sobre eles. Pings do transporte PODEM coexistir, sem efeito sobre o estado lógico (ABP-0010 §3.2).
3. Fechamento do socket sem `bye` ⇒ Session → SUSPENDED (ABP-0005 §3.4). Fechamento após `bye` ⇒ TERMINATED gracioso.

## 6. Reconexão (contrato §2.5)

O Client abre novo socket na mesma URL e envia, como primeiro quadro, `control/resume` com `session`, `resumeToken` (credencial de titularidade — ABP-0012 §3.3; opaca, emitida no estabelecimento, com validade igual à janela de reconexão) e `lastSeqSeen`. Runtime válido responde `session.resumed` com o `resync` (ABP-0017 §3.3), reemitindo Events retidos com `seq` original ou declarando lacuna; inválido responde Error terminal (`session:not_found`, `session:resume_window_expired` ou `security:authentication_failed`) e fecha.

## 7. Segurança específica (contrato §2.6)

TLS 1.2+ obrigatório; o regime de proteção por canal do handshake (ABP-0012 §5.1) fica assim satisfeito, dispensando assinatura por mensagem no núcleo deste binding (Extensions PODEM adicioná-la). Frescor do estabelecimento (ABP-0012 §6.3): o `hello` porta um `nonce` que o Runtime vincula à Session. Origem cruzada em navegadores: o Runtime DEVERIA validar o cabeçalho `Origin` contra Policy.

## 8. Mapa de conformidade com a ABP-0010 §2

| Contrato | Satisfação |
|---|---|
| §2.1 Bidirecionalidade | nativa do WebSocket |
| §2.2 Entrega/ordem | nativa por conexão + `seq` através de conexões |
| §2.3 Enquadramento | 1 quadro texto = 1 mensagem (Seção 4) |
| §2.4 Descoberta | well-known HTTPS (Seção 2) |
| §2.5 Vitalidade/reconexão | ping/pong lógico + `resume` (Seções 5–6) |
| §2.6 Segurança | TLS + nonce + resumeToken (Seção 7) |
| §2.7 Neutralidade | o binding não inspeciona `body` |
