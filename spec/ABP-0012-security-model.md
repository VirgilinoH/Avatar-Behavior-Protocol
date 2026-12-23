# ABP-0012 — Security Model

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002 (P9), ABP-0003, ABP-0005, ABP-0006, ABP-0009, ABP-0010
**Requerida por:** ABP-0013, ABP-0014, ABP-0016

---

## 1. Resumo

Este documento define o modelo de segurança do ABP: o modelo de confiança, autenticação, autorização, integridade e atribuição, proteção contra reexecução, limitação de comandos e isolamento. Segue a filosofia que o MCP consagrou para protocolos de agentes: **segurança como propriedade estrutural do protocolo, com o lado que executa (aqui, o Runtime) como fronteira soberana de defesa** — nunca como camada opcional por cima.

Esta RFC define exigências e mecanismos em nível conceitual; a criptografia concreta (algoritmos, formatos de credencial) pertence às RFCs de binding e de wire format, que DEVEM satisfazer o que aqui se exige.

---

## 2. Modelo de confiança

### 2.1 Premissas

1. **Nenhuma confiança presumida:** Client e Runtime são mutuamente não confiáveis até autenticação; toda mensagem é entrada hostil até validação. A localidade (mesmo dispositivo) PODE simplificar mecanismos, mas NÃO revoga premissas (ABP-0010 §3.5).
2. **O Runtime é a fronteira de defesa:** como intérprete soberano (ABP-0004 §6.2), o Runtime é o último e decisivo ponto de controle sobre o que um Avatar manifesta. Um Avatar jamais pode ser levado, por mensagem, a comportamento fora de seu Manifest e Policies (corolário de P4) — esta é simultaneamente uma regra comportamental e a garantia de segurança central do protocolo.
3. **O Client também se defende:** Events e Manifests são entrada não confiável para o Client, que DEVE validá-los contra o contrato congelado antes de raciocinar sobre eles.
4. **O transporte é desconfiado por padrão:** confidencialidade e integridade de canal são exigidas do binding (ABP-0010 §2.6) ou compensadas por proteção por mensagem (Seção 5).

### 2.2 Sujeitos e identidades

Três identidades participam do modelo: a do **Client** (quem dirige), a do **Runtime** (quem hospeda e responde pelo endpoint) e a do **publicador do Avatar** (quem responde pelo Manifest — ABP-0006 §3.1). As três são autenticáveis independentemente; a cadeia Manifest → Runtime → Session DEVE ser verificável pelo Client (o Manifest íntegro e atribuível da ABP-0006 §2.3).

---

## 3. Autenticação

1. Toda Session DEVE iniciar com autenticação mútua na fase de identificação do handshake (ABP-0005 §3.2.1). O mecanismo concreto é declarado pelo binding; o protocolo exige o resultado: cada parte associa à Session uma identidade verificada da outra.
2. O Runtime PODE aceitar Clients anônimos **como decisão explícita de Policy** (avatares públicos), caso em que a identidade registrada é "anônimo" — nunca uma identidade presumida.
3. A reconexão (ABP-0005 §6.1) DEVE exigir prova de titularidade da Session — credencial vinculada à Session emitida na inicialização — de força não inferior à autenticação original. A identidade da Session, sozinha, NÃO é credencial: conhecê-la não pode bastar para sequestrá-la.
4. Falha de autenticação leva a TERMINATED com Error de segurança, sem revelar qual elemento da credencial falhou.

---

## 4. Autorização

A autorização do ABP opera por camadas sucessivas de estreitamento, todas do lado do Runtime:

1. **Estabelecimento:** a Policy decide se aquela identidade pode abrir Session com aquele Avatar.
2. **Negociação:** a Policy decide quais Capabilities e Extensions são ofertadas àquela identidade (ABP-0007 §2) — Clients distintos podem receber ofertas distintas do mesmo Avatar.
3. **Operação:** cada Intent é avaliada contra as Policies vigentes; a recusa por Policy é um desfecho de primeira classe (ABP-0008 §3.2), observável e não contornável.

Princípio do menor privilégio: o Runtime DEVERIA ofertar a cada Client apenas o necessário ao seu propósito declarado, e o Client DEVERIA requerer apenas o que usará.

---

## 5. Integridade, atribuição e assinatura

1. Toda mensagem DEVE ser protegida contra adulteração e DEVE ser atribuível à identidade autenticada de seu emissor. A proteção PODE advir do canal (binding com confidencialidade e integridade) ou de prova por mensagem (assinatura lógica no envelope — ABP-0009 §3); ao menos uma DEVE estar presente, e o handshake DEVE tornar inequívoco qual regime vigora.
2. O Manifest DEVE portar prova de integridade e atribuição ao publicador, verificável fora de qualquer Session (ABP-0006 §2.3).
3. O contrato congelado da Session (versão + conjunto vigente) DEVE ser mutuamente auditável: nenhuma parte pode alegar contrato diverso (ABP-0007 §8) — o registro do handshake é material de auditoria.
4. Auditabilidade: identidades de mensagem, correlações e desfechos (ABP-0009 §4.3) DEVEM permitir a reconstrução post-hoc de quem solicitou o quê e o que foi decidido.

---

## 6. Proteção contra reexecução (replay)

1. O protocolo DEVE impedir que mensagens capturadas sejam reapresentadas com efeito: a combinação de identidade única de mensagem por Session (ABP-0009 §4.2), marcador de ordenação estritamente crescente (ABP-0009 §7.1) e vínculo das mensagens à Session autenticada torna a reapresentação detectável, e mensagens detectadas como repetidas DEVEM ser descartadas com registro.
2. A idempotência (ABP-0009 §7.3) é o mecanismo **legítimo** de reapresentação: distingue-se do replay hostil precisamente por ocorrer dentro da Session autenticada, com nova identidade de mensagem e chave declarada. As janelas de retenção de idempotência NÃO DEVEM enfraquecer a detecção de replay.
3. Mensagens de estabelecimento (anteriores à Session) DEVEM portar frescor próprio (elemento de unicidade temporal definido pelo binding), impedindo a reexecução de handshakes capturados.

---

## 7. Limitação de comandos e contenção

Instrumentos normativos de contenção do poder de um Client sobre um Avatar:

1. **Limitação por vocabulário:** só existe o que o Manifest declara e a negociação congela — a superfície de ataque semântica é, por construção, enumerável e mínima.
2. **Limitação de taxa:** o Runtime PODE impor limites de frequência (por Session, identidade ou globais), declaráveis como limitações (ABP-0006 §3.5); o excesso resulta em recusa ou Error de limitação, nunca em degradação silenciosa da Session.
3. **Limitação de concorrência e custo:** o Runtime PODE limitar Intents em voo e recusar composições cuja manifestação exceda sua capacidade, reportando pelo modelo de erros.
4. **Proteção do usuário final:** Policies PODEM (e DEVERIAM, em avatares expostos a público) restringir comportamentos manipuladores, enganosos ou inadequados ao contexto — o protocolo fornece o mecanismo (recusa observável); o conteúdo das políticas é responsabilidade de quem publica o Avatar.

---

## 8. Sandboxing e isolamento

1. **Isolamento entre Sessions:** Sessions são mutuamente invisíveis — nenhum Client PODE, pelo protocolo, observar ou inferir a existência, identidade ou conteúdo de outra Session, salvo Capability explícita de multiusuário declarada e negociada. Efeitos colaterais entre Sessions concorrentes sobre o mesmo Avatar são arbitrados pelo Runtime (ABP-0008 §8) sem vazar identidade entre elas.
2. **Isolamento do Runtime:** o intérprete de mensagens DEVERIA operar isolado dos subsistemas de execução, de modo que entrada maliciosa, no pior caso, produza recusa — nunca comprometimento do hospedeiro. Mensagens malformadas são rejeitadas na borda (ABP-0009 §8; ABP-0014).
3. **Isolamento de Extensions:** Extensions NÃO DEVEM obter, pelo protocolo, acesso além do que suas Capabilities negociadas declaram; uma Extension não negociada é inexistente (ABP-0007 §6) e, portanto, inatacável.

---

## 9. Postura diante de incidentes

Diante de violação detectada (falha de integridade, replay, escalada), o Runtime DEVE preferir o encerramento seguro da Session (TERMINATED com Error de segurança) à tentativa de continuidade; DEVERIA registrar o incidente com material de auditoria (Seção 5.4); e NÃO DEVE revelar, nos Errors, detalhes que instruam o ataque (ABP-0014). A segurança tem precedência máxima na hierarquia de princípios (ABP-0002 §5) — nenhuma consideração de experiência ou continuidade a sobrepõe.
