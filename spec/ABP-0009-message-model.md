# ABP-0009 — Message Model

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002, ABP-0003, ABP-0004, ABP-0005, ABP-0008
**Requerida por:** ABP-0010, ABP-0011, ABP-0012, ABP-0014, ABP-0016

---

## 1. Resumo

Este documento define o **modelo lógico** das mensagens do ABP: seus tipos, sua estrutura conceitual, identidade, versionamento, temporalidade, garantias de ordem, idempotência e o padrão de correlação entre solicitações, respostas e erros. Conforme o princípio P5 e o escopo desta fase, **nenhum formato de serialização é definido aqui**; a materialização concreta das mensagens será objeto de RFC futura de *wire format*, e cada binding (ABP-0010) declara como carrega o modelo lógico.

---

## 2. Taxonomia de mensagens

Toda comunicação do ABP pertence a exatamente uma de cinco famílias:

| Família | Direção | Correlação | Exemplos |
|---|---|---|---|
| **Solicitação** (Request) | qualquer | exige exatamente uma Resposta ou Erro | estabelecimento de Session, negociação, Intent |
| **Resposta** (Response) | inversa à da Solicitação | vincula-se a exatamente uma Solicitação | resultado do handshake, desfecho síncrono |
| **Erro** (Error) | inversa à da Solicitação, ou espontânea | vincula-se a uma Solicitação, ou reporta falha da Session | ABP-0014 |
| **Notificação** (Event) | tipicamente Runtime → Client | não exige resposta | ABP-0011 |
| **Controle** | qualquer | conforme subtipo | vitalidade lógica, encerramento, retomada |

Regras: (1) toda Solicitação DEVE receber exatamente uma Resposta ou um Erro — o padrão de desfecho obrigatório (ABP-0004 §4.2) é a instância comportamental desta regra; (2) Notificações NÃO DEVEM ser respondidas; (3) mensagens de família desconhecida DEVEM ser tratadas conforme a regra do desconhecido (Seção 8).

Nota de projeto: o desfecho de uma Intent é tipicamente **assíncrono** — a Resposta imediata confirma a recepção e a validade formal; o desfecho semântico (aceita/adaptada/degradada/recusada/expirada) chega por Event. Isso desacopla o ritmo do Client do ritmo da manifestação.

---

## 3. Estrutura lógica

Toda mensagem compõe-se de duas partes conceituais:

**Envelope** — propriedades universais, idênticas para todas as famílias:

- identidade da mensagem (Seção 4);
- identidade da Session a que pertence (exceto nas mensagens de estabelecimento, que a precedem);
- família e tipo da mensagem;
- versão (Seção 5);
- marca temporal (Seção 6);
- marcador de ordenação (Seção 7);
- correlação (identidade da Solicitação de origem, quando aplicável);
- chave de idempotência (quando aplicável — Seção 7.3);
- credenciais e provas de integridade exigidas pela ABP-0012.

**Corpo** — o conteúdo específico do tipo: a semântica da Intent (ABP-0008 §3.1), o conteúdo do Event (ABP-0011), a estrutura do Error (ABP-0014), os termos da negociação (ABP-0007). O envelope é definido por esta RFC; os corpos, pelas RFCs de cada domínio.

---

## 4. Identidade

1. Toda mensagem DEVE portar identificador único no escopo da Session, atribuído pelo emissor.
2. Identificadores NÃO DEVEM ser reutilizados dentro da mesma Session, inclusive através de reconexões.
3. A identidade serve a três funções: correlação (Resposta ↔ Solicitação; Event ↔ Intent de origem), auditoria (ABP-0012) e detecção de duplicação (Seção 7.3).
4. Identificadores são opacos: nenhum significado PODE ser inferido de sua forma.

---

## 5. Versionamento da mensagem

Toda mensagem declara a versão do protocolo sob a qual foi construída, que DEVE ser a versão negociada da Session (ABP-0005 §2.5). Mensagem com versão diversa da negociada DEVE ser recusada com Error de versão. Corpos introduzidos por Extensions declaram adicionalmente a versão da Extension (ABP-0013). A regra de tolerância a elementos desconhecidos dentro de estruturas conhecidas segue o princípio P6 e a Seção 8.

---

## 6. Temporalidade

1. Toda mensagem porta a marca temporal de sua emissão, segundo o relógio do emissor.
2. O protocolo NÃO pressupõe relógios sincronizados. Consequência normativa: marcas temporais servem a diagnóstico, auditoria e semântica declarativa (janelas de validade — ABP-0008 §9), mas NÃO DEVEM ser usadas como mecanismo de ordenação (para isso, Seção 7).
3. Janelas de validade de Intents são avaliadas pelo Runtime em relação ao momento de recepção e ao seu próprio relógio, com tolerância declarável; a decisão resultante é observável como qualquer desfecho.

---

## 7. Ordem, entrega e idempotência

### 7.1 Modelo de ordenação

Cada direção da Session constitui um **fluxo ordenado lógico**: o emissor atribui a cada mensagem um marcador de ordenação estritamente crescente. Garantias exigidas:

1. O receptor DEVE processar mensagens de um fluxo na ordem dos marcadores.
2. Lacunas detectadas (marcador saltado) DEVEM ser tratadas conforme o binding: transportes ordenados e confiáveis tornam a lacuna impossível por construção; transportes sem essas garantias DEVEM compensar (reordenação, retransmissão) ou sinalizar perda — em particular na ressincronização pós-reconexão (ABP-0005 §6.2), em que o marcador é o instrumento de detecção de perda de Events.
3. A ordenação é por direção; o protocolo NÃO define ordem total entre os dois sentidos. A causalidade entre sentidos é expressa por correlação, não por ordem.

### 7.2 Entrega

O modelo lógico exige das combinações binding+implementação o efeito líquido de **entrega confiável dentro da Session ativa**: mensagem emitida em ACTIVE ou é entregue e processada uma vez na ordem devida, ou sua perda é detectável e sinalizada. Como cada transporte alcança esse efeito é assunto da ABP-0010.

### 7.3 Idempotência

Solicitações cujo reprocessamento produziria efeito duplicado (notadamente Intents) DEVEM portar chave de idempotência. Regras:

1. O receptor que reconheça uma chave já processada NÃO DEVE reprocessar; DEVE devolver o desfecho original.
2. A janela de retenção de chaves é política do Runtime, mas DEVE cobrir no mínimo a janela de reconexão da Session (ABP-0005 §5), viabilizando a reapresentação segura pós-reconexão (ABP-0005 §6.3).
3. Chave de idempotência e identidade de mensagem são distintas: a reapresentação usa nova identidade com a mesma chave.

---

## 8. Comportamento diante do desconhecido

Aplicação do princípio P6 ao plano das mensagens:

- **Tipo desconhecido dentro de família conhecida:** recusar com Error de tipo não suportado (Solicitações) ou ignorar com registro (Notificações).
- **Elemento desconhecido dentro de estrutura conhecida:** ignorar o elemento, processar o restante.
- **Família desconhecida:** recusar com Error de família não suportada.
- Em nenhum caso a implementação PODE falhar de forma indefinida ou encerrar a Session por mero desconhecimento, salvo se a integridade (ABP-0012) estiver comprometida.

---

## 9. Respostas e erros

O padrão de correlação é uniforme: Resposta e Error portam a identidade da Solicitação de origem; o emissor da Solicitação DEVE poder aguardar seu desfecho formal sem bloquear o fluxo (múltiplas Solicitações em voo são permitidas, cada qual com seu desfecho). Errors espontâneos — não vinculados a Solicitação, reportando condição da Session — são permitidos ao Runtime e seguem integralmente a ABP-0014. A distinção entre *desfecho formal* (esta RFC) e *desfecho semântico* de Intents (ABP-0008 §3.2, via Event) é intencional e DEVE ser preservada pelas implementações.
