# ABP-0004 — Architecture Overview

**Status:** Draft
**Categoria:** Foundational — Normativa
**Requer:** ABP-0001, ABP-0002, ABP-0003
**Requerida por:** ABP-0005 a ABP-0016

---

## 1. Resumo

Este documento define a arquitetura conceitual do Avatar Behavior Protocol: seus componentes, o fluxo completo de uma interação, as responsabilidades de cada parte e — de forma crítica — as quatro fronteiras que delimitam o que pertence ao protocolo, ao Runtime, ao Avatar e ao Intelligence Client. Todos os termos empregados seguem a ABP-0003.

---

## 2. Visão geral

A arquitetura do ABP é uma arquitetura de dois papéis e um contrato:

```
┌──────────────────────────┐                    ┌──────────────────────────────┐
│    INTELLIGENCE CLIENT   │                    │           RUNTIME            │
│                          │                    │                              │
│  ┌────────────────────┐  │   Intents ───►     │  ┌────────┐    ┌──────────┐  │
│  │ Inteligência       │  │ ═══════ ABP ══════ │  │Protocol│    │ Avatar   │  │
│  │ (LLM, orquestrador,│  │     ◄─── Events    │  │Endpoint│───►│ (Manifest│  │
│  │  regras, humano)   │  │      Session       │  │Policies│    │  States  │  │
│  └────────────────────┘  │                    │  │Estado  │    │  Caps)   │  │
│  [Adapter, se preciso]   │                    │  └────────┘    └──────────┘  │
└──────────────────────────┘                    │  [Motor gráfico, animação,   │
                                                │   síntese — fora do ABP]     │
                                                └──────────────────────────────┘
                    ▲
                    │
         Binding de transporte (ABP-0010)
         — carrega, não interpreta —
```

O contrato (a Session e suas mensagens) é a única superfície compartilhada. Tudo à esquerda da fronteira é opaco para o Runtime; tudo à direita é opaco para o Client. O transporte, abaixo, carrega mensagens sem lhes atribuir significado.

---

## 3. Componentes

### 3.1 Componentes de papel (visíveis ao protocolo)

**Intelligence Client.** Origina Intents e demais mensagens Client → Runtime; consome Events; mantém sua própria representação do estado da Session a partir do Manifest e dos Events recebidos. O Client NÃO DEVE presumir nada sobre o Avatar que não tenha sido declarado ou negociado.

**Runtime.** Expõe o *endpoint* de protocolo; publica Manifests; conduz o handshake e a negociação; valida e decide sobre Intents (aceitar, adaptar, degradar, recusar) segundo Capabilities e Policies; mantém o estado autoritativo da Session e dos Avatares; emite Events; reporta Errors. O estado mantido pelo Runtime é a fonte de verdade; a visão do Client é sempre derivada.

**Avatar.** Entidade comportamental descrita pelo Manifest. No plano do protocolo, o Avatar não é um componente executável: é o sujeito sobre o qual o Runtime fala e age. Um Runtime PODE hospedar múltiplos Avatares; cada Session vincula-se a exatamente um Avatar.

**Session.** Componente lógico que encapsula a relação: identidade, versão negociada, Capabilities vigentes, Policies aplicáveis, estado corrente e histórico de mensagens no que for exigido pelas garantias do protocolo (ordenação, idempotência — ABP-0009).

### 3.2 Componentes internos (invisíveis ao protocolo)

São detalhes de implementação (princípio P5), listados apenas para orientar implementadores:

- **Adapters** (ABP-0003 §6.1), em qualquer dos lados;
- **Intérprete comportamental** do Runtime: o mecanismo que converte Intents aceitas em manifestação concreta;
- **Subsistemas de mídia**: motor gráfico, animação, síntese de voz, captura — todos fora do protocolo;
- **Camada cognitiva** do Client: prompts, memória, planejamento.

Nenhuma mensagem do ABP PODE referenciar esses componentes.

---

## 4. Fluxo completo

O fluxo canônico de uma interação, do nascimento ao fim de uma Session (detalhado na ABP-0005):

```
CLIENT                                    RUNTIME / AVATAR
  │                                             │
  │ 1. Descoberta ─ obtém Manifest ───────────► │
  │ ◄───────────── Manifest ─────────────────── │
  │                                             │
  │ 2. Estabelecimento ─ solicita Session ────► │
  │ ◄──── Handshake: identidade, versão ─────── │
  │                                             │
  │ 3. Negociação de Capabilities (ABP-0007) ─► │
  │ ◄──── Conjunto vigente da Session ────────  │
  │                                             │
  │ 4. Operação (ciclo):                        │
  │      Intent ─────────────────────────────►  │ valida (Policies,
  │                                             │ Capabilities), decide
  │ ◄──── Event: decisão sobre a Intent ──────  │
  │ ◄──── Events: Actions, States ────────────  │ manifesta (fora do ABP)
  │                                             │
  │ 5. Encerramento (ou timeout/reconexão) ───► │
  │ ◄──── Event: fim da Session ──────────────  │
```

Propriedades normativas do fluxo:

1. Nenhuma Intent PODE ser emitida antes da conclusão da negociação (fase 3).
2. Toda Intent recebe desfecho observável — aceitação, adaptação, degradação ou recusa — reportado por Event ou Error. Intents NÃO DEVEM ser silenciosamente descartadas.
3. O Client conhece a realidade da Session exclusivamente por Manifest + Events (nunca por inspeção do Runtime).
4. O Runtime PODE emitir Events não solicitados (comportamento autônomo, mudanças de State, degradações) a qualquer momento durante a fase de operação.

---

## 5. Responsabilidades

| Responsabilidade | Client | Runtime | Especificação |
|---|---|---|---|
| Decidir o que expressar (semântica) | ● | | |
| Decidir como manifestar (execução) | | ● | |
| Publicar e honrar o Manifest | | ● | |
| Validar Intents contra Capabilities/Policies | | ● | |
| Manter estado autoritativo da Session | | ● | |
| Manter visão derivada do estado | ● | | |
| Emitir Events com as garantias da ABP-0011 | | ● | |
| Respeitar o conjunto negociado | ● | ● | |
| Definir vocabulário e semântica | | | ● |
| Definir garantias e conformidade | | | ● |

---

## 6. As quatro fronteiras

### 6.1 Limites do protocolo

O protocolo termina onde termina a semântica comportamental observável. Pertencem ao protocolo: o vocabulário (ABP-0003, ABP-0008), os modelos de mensagem, evento, erro, sessão, manifesto, negociação, segurança, extensão e versionamento, e as exigências abstratas sobre transportes. **Não pertencem** ao protocolo: serialização concreta, execução, renderização, mídia, cognição e quaisquer estruturas internas das partes.

### 6.2 Limites do Runtime

O Runtime começa no endpoint de protocolo e termina na manifestação. Dentro dele: interpretação de Intents, aplicação de Policies, gestão de estado, todo o aparato de execução. O Runtime NÃO DEVE: expor semântica interna via protocolo, exigir conhecimento de sua implementação, ou depender da natureza do Client. O Runtime é o único componente com autoridade para transicionar States e criar Actions.

### 6.3 Limites do Avatar

O Avatar é definido integralmente por seu Manifest: identidade, Capabilities, States suportados, limitações e Policies. Nada fora do Manifest (e das Extensions negociadas) é atribuível ao Avatar no plano do protocolo. O ativo gráfico, a voz, o estilo visual — tudo isso dá corpo ao Avatar, mas está fora de sua definição protocolar.

### 6.4 Limites do Intelligence Client (LLM)

O Client termina na emissão de mensagens conformantes e no consumo de Events. Como a inteligência decide o que emitir — raciocínio, prompting, memória, personalidade — é integralmente extraprotocolar. Consequência prática: a "personalidade" de um agente pertence ao Client; a "expressividade" pertence ao Runtime; o ABP transporta a intenção entre as duas.

---

## 7. Topologias

A arquitetura admite composições, todas redutíveis ao modelo de dois papéis:

- **Um-para-um** (canônica): um Client, uma Session, um Avatar.
- **Um Client, múltiplos Avatares:** múltiplas Sessions independentes; o protocolo não define coordenação entre elas (possível objeto de Extension).
- **Múltiplos Clients, um Avatar:** múltiplas Sessions sobre o mesmo Avatar; a arbitragem de conflitos entre Sessions é responsabilidade do Runtime via Policies e do modelo de prioridades da ABP-0008.
- **Cadeias e intermediários:** um componente PODE atuar simultaneamente como Runtime para um lado e Client para outro (por exemplo, um orquestrador intermediário). Cada elo da cadeia é uma Session independente e completa; o protocolo não define semântica fim-a-fim através de intermediários.

---

## 8. Diagrama de camadas

```
┌───────────────────────────────────────────────┐
│  SEMÂNTICA COMPORTAMENTAL (ABP-0008)          │  o que se comunica
├───────────────────────────────────────────────┤
│  SESSÃO E NEGOCIAÇÃO (ABP-0005/6/7)           │  em que contexto
├───────────────────────────────────────────────┤
│  MENSAGENS, EVENTOS, ERROS (ABP-0009/11/14)   │  com que estrutura lógica
├───────────────────────────────────────────────┤
│  SEGURANÇA (ABP-0012) — transversal           │  sob que confiança
├───────────────────────────────────────────────┤
│  BINDINGS DE TRANSPORTE (ABP-0010)            │  por que meio
└───────────────────────────────────────────────┘
   Extensões (ABP-0013) e Versionamento (ABP-0015)
   atravessam todas as camadas.
```

---

## 9. Verificação contra os princípios

A arquitetura satisfaz a ABP-0002 por construção: P1–P3 pelas fronteiras das Seções 6.2–6.4 e pela camada de bindings; P4 pelo fluxo (Intents semânticas, decisão soberana, desfecho observável); P5 pela distinção entre componentes de papel e internos; P6–P7 pela presença estrutural de negociação e extensões; P8 pela autoridade única do Runtime sobre States; P9 pela transversalidade da camada de segurança; P10–P11 pela negociação de versão no handshake.
