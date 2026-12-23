# ABP-0005 — Session Lifecycle

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002, ABP-0003, ABP-0004
**Requerida por:** ABP-0006 a ABP-0016

---

## 1. Resumo

Este documento define o ciclo de vida completo de uma Session ABP: criação, inicialização, handshake, operação, encerramento, timeout, reconexão e recuperação de estado. Define também os **estados comportamentais básicos do Avatar** (idle, listening, thinking, speaking), que são o vocabulário mínimo de estado exigido de toda implementação.

Esta RFC distingue rigorosamente dois planos de estado, conforme a ABP-0003 §4.4:

- **Estados de Session** — fases da relação Client–Runtime (Seção 3);
- **Estados comportamentais do Avatar** — condições do Avatar durante a operação (Seção 4).

---

## 2. Propriedades gerais da Session

1. Toda Session DEVE possuir identidade única, atribuída pelo Runtime no estabelecimento e imutável durante toda a vida da Session, inclusive através de reconexões.
2. A Session é lógica: NÃO DEVE ser identificada com nenhuma conexão de transporte (ABP-0003 §5.7).
3. O Runtime é a autoridade sobre o estado da Session; toda transição DEVE ser reportada por Event (ABP-0011).
4. Cada Session vincula exatamente um Client a exatamente um Avatar. Múltiplas Sessions sobre o mesmo Avatar são permitidas e arbitradas pelo Runtime (ABP-0004 §7).
5. Uma Session opera sob exatamente uma versão negociada do protocolo e um conjunto negociado de Capabilities, ambos imutáveis durante a Session. Alterar qualquer um deles exige nova Session (ou renegociação explícita, se a versão do protocolo vier a defini-la; nesta versão, NÃO define).

---

## 3. Estados de Session

```
                 ┌────────────┐
   solicitação ─►│  CREATED   │
                 └─────┬──────┘
                       │ handshake iniciado
                 ┌─────▼──────┐    falha de versão/auth
                 │INITIALIZING│──────────────► TERMINATED
                 └─────┬──────┘
                       │ handshake + negociação concluídos
                 ┌─────▼──────┐
        ┌───────►│   ACTIVE   │◄──────────┐
        │        └─┬────────┬─┘           │
        │ recuperação│      │ perda de    │
        │           │      │ conexão      │
        │        ┌──▼──────▼──┐           │
        │        │ SUSPENDED  │───────────┘
        │        └─────┬──────┘  reconexão bem-sucedida
        │              │ timeout de suspensão
        │        ┌─────▼──────┐
        └────────│ TERMINATED │◄── encerramento explícito
                 └────────────┘     (de qualquer estado)
```

### 3.1 CREATED — criação

A Session nasce quando o Runtime aceita uma solicitação de estabelecimento de um Client. Pré-condições: o Client DEVE ter obtido o Manifest do Avatar alvo (descoberta — ABP-0006) e DEVE apresentar credenciais conforme o modelo de segurança (ABP-0012). O Runtime PODE recusar a criação por Policy, capacidade ou segurança, reportando Error (ABP-0014). Em CREATED, nenhuma mensagem de operação é válida.

### 3.2 INITIALIZING — inicialização e handshake

Fase em que se estabelece o contrato da Session, obrigatoriamente nesta ordem lógica:

1. **Identificação mútua:** as partes se autenticam conforme ABP-0012.
2. **Acordo de versão:** as partes determinam a versão do protocolo vigente conforme ABP-0015; incompatibilidade irrecuperável leva a TERMINATED com Error específico.
3. **Negociação de Capabilities e Extensions:** conforme ABP-0007; o resultado — o *conjunto vigente da Session* — é comunicado ao Client e congelado.
4. **Estado inicial:** o Runtime declara o estado comportamental inicial do Avatar (normalmente *idle*).

A conclusão da inicialização DEVE ser sinalizada por Event; só então a Session transiciona a ACTIVE. Intents recebidas durante INITIALIZING DEVEM ser recusadas com Error de estado inválido.

### 3.3 ACTIVE — operação

Único estado em que Intents são aceitas e Events comportamentais fluem. Durante ACTIVE: o Client emite Intents; o Runtime decide e reporta; o Avatar transita entre estados comportamentais (Seção 4); o Runtime PODE emitir Events autônomos a qualquer momento.

### 3.4 SUSPENDED — suspensão

A Session entra em SUSPENDED quando a comunicação se perde sem encerramento explícito (queda de conexão detectada pelo binding, silêncio além do limiar de vitalidade). Em SUSPENDED:

- O Runtime DEVE preservar a identidade e o contrato da Session (versão, Capabilities, Policies) durante a *janela de reconexão*, cujo valor é política do Runtime e DEVERIA constar do Manifest;
- O Runtime PODE colocar o Avatar em comportamento autônomo apropriado (por exemplo, retorno gracioso a *idle*);
- O Runtime PODE enfileirar ou descartar Events conforme sua política de retenção, mas DEVE informar ao Client, na reconexão, se houve perda (Seção 6).

### 3.5 TERMINATED — encerramento

Estado final e irreversível. Alcançável por: encerramento explícito de qualquer parte (que DEVERIA incluir motivo), falha de inicialização, expiração da janela de reconexão, violação de segurança ou decisão de Policy. Ao terminar, o Runtime DEVE emitir o Event de encerramento quando houver canal disponível, liberar recursos e invalidar a identidade da Session para reconexão. Mensagens dirigidas a uma Session terminada DEVEM resultar em Error de sessão inexistente.

---

## 4. Estados comportamentais do Avatar

### 4.1 Conjunto básico

Todo Avatar conformante DEVE suportar os quatro estados básicos, que constituem o vocabulário mínimo de presença conversacional:

**IDLE — disponível.** O Avatar está presente e desocupado. Estado inicial padrão e estado de retorno após conclusão de atividade. Em idle, o Runtime PODE exibir comportamento autônomo declarado (micro-movimentos, respiração, variação de atenção) sem gerar transições de estado.

**LISTENING — recebendo.** O Avatar sinaliza recepção ativa: o interlocutor tem a palavra. A entrada em listening tipicamente decorre de Intent do Client (que sabe quando o usuário fala) ou de mecanismo declarado do Runtime.

**THINKING — processando.** O Avatar sinaliza elaboração: recebeu algo e prepara resposta. É o estado que preenche, com honestidade comportamental, a latência da inteligência. A transição para thinking DEVERIA ser rápida o suficiente para cobrir a latência real percebida.

**SPEAKING — expressando.** O Avatar detém a palavra e produz expressão dirigida ao interlocutor. A sincronização entre speaking e o fluxo de mídia (voz) é responsabilidade do Runtime; o protocolo apenas marca o estado e seus Events de fronteira.

### 4.2 Regras

1. O Avatar está em exatamente um estado comportamental por vez (ABP-0003 §4.4; princípio P8).
2. Toda transição DEVE ser reportada por Event de mudança de estado, com estado anterior, novo estado e causa (Intent, autonomia, Policy ou sistema).
3. O grafo básico é completo — qualquer estado pode transicionar para qualquer outro — mas o Manifest PODE declarar restrições, e Avatares PODEM declarar estados adicionais (via Manifest) ou estendidos (via Extension), desde que os quatro básicos permaneçam suportados.
4. O Client solicita transições por Intent; o Runtime decide. Transições autônomas são permitidas dentro do que o Manifest declara e DEVEM ser igualmente reportadas.
5. Emotions persistem através de transições de estado e não são estados (ABP-0003 §5.3).

---

## 5. Timeout

O protocolo reconhece três limiares temporais, todos de autoridade do Runtime e DEVERIA constar do Manifest ou do resultado do handshake:

- **Timeout de inicialização:** tempo máximo em INITIALIZING antes de TERMINATED.
- **Limiar de vitalidade:** silêncio máximo em ACTIVE antes de considerar a comunicação perdida (ACTIVE → SUSPENDED). Bindings PODEM prover verificação de vitalidade própria (ABP-0010); o limiar lógico é do protocolo.
- **Janela de reconexão:** tempo máximo em SUSPENDED antes de TERMINATED.

O protocolo não fixa valores; fixa a existência, a semântica e a observabilidade (via Events e Errors) dos três limiares.

---

## 6. Reconexão e recuperação de estado

### 6.1 Reconexão

O Client reconecta apresentando a identidade da Session e as credenciais exigidas pela ABP-0012 (incluindo proteção contra sequestro de sessão). Se a Session está em SUSPENDED e as credenciais são válidas, o Runtime restaura ACTIVE e emite Event de retomada; caso contrário, responde Error apropriado (sessão inexistente, janela expirada, credencial inválida) e o Client DEVE estabelecer nova Session desde o início.

### 6.2 Recuperação de estado

Na retomada, o Runtime DEVE fornecer ao Client um **resumo de ressincronização** contendo, no mínimo: o estado comportamental corrente do Avatar; o desfecho das Intents que estavam pendentes na suspensão; e a indicação de continuidade ou perda de Events durante a suspensão (com o marcador de ordenação da ABP-0009 que permita ao Client detectar a lacuna). O contrato da Session (versão, Capabilities, Policies) não é renegociado na reconexão — permanece o congelado na inicialização.

### 6.3 Idempotência na fronteira da reconexão

Intents emitidas imediatamente antes da perda de comunicação podem ter desfecho desconhecido pelo Client. O mecanismo de idempotência da ABP-0009 DEVE permitir ao Client reapresentar tais Intents com segurança, recebendo o desfecho original em vez de causar duplicação.

---

## 7. Encerramento gracioso

O encerramento explícito DEVERIA seguir a forma graciosa: a parte que encerra sinaliza a intenção, o Runtime conclui ou cancela Actions em curso conforme suas Policies, leva o Avatar a um estado terminal digno (tipicamente idle ou uma despedida declarada como Capability) e então emite o Event final. O encerramento abrupto (falha, segurança) dispensa essas etapas, mas não dispensa — quando houver canal — o Event de encerramento com motivo.
