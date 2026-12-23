# ABP-0011 — Event Model

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0003, ABP-0005, ABP-0008, ABP-0009
**Requerida por:** ABP-0014, ABP-0016

---

## 1. Resumo

Este documento define o modelo de Events do ABP: o catálogo de eventos obrigatórios e opcionais, suas garantias de ordem, o modelo de sincronização com fenômenos externos ao protocolo e o padrão de assinatura. Events são o único canal pelo qual o Client observa a realidade da Session (ABP-0004 §4.3); a completude e a confiabilidade deste modelo determinam a qualidade de tudo que um Client pode fazer.

Events são Notificações no sentido da ABP-0009 §2: não exigem resposta, portam envelope completo (identidade, ordenação, correlação) e trafegam no fluxo ordenado Runtime → Client.

---

## 2. Anatomia do Event

Além do envelope (ABP-0009 §3), todo Event porta no corpo:

- **Tipo:** qual fato ocorreu, dentro do catálogo do núcleo ou de Extension negociada;
- **Correlação causal:** a identidade da Intent, Solicitação ou Event que o originou, quando houver — a cadeia causal é o instrumento primário de raciocínio do Client;
- **Causa-fonte:** qual fonte de comportamento produziu o fato — direção do Client, autonomia do Runtime ou imperativo do sistema (ABP-0008 §8.1);
- **Conteúdo específico do tipo:** definido pela RFC ou Extension que introduz o tipo.

---

## 3. Catálogo de Events obrigatórios

Todo Runtime conformante DEVE emitir os Events abaixo nas circunstâncias indicadas. O catálogo é o piso observacional do protocolo — o mínimo que qualquer Client pode pressupor (integra o mínimo universal da ABP-0007 §4).

**Ciclo de Session (ABP-0005):**
1. *Inicialização concluída* — encerra INITIALIZING; carrega o conjunto vigente da Session e o estado comportamental inicial.
2. *Session suspensa* — quando emissível (a suspensão pode coincidir com a perda do canal; a obrigação vale quando houver meio).
3. *Session retomada* — na reconexão; carrega o resumo de ressincronização (ABP-0005 §6.2).
4. *Session encerrada* — com motivo; último Event da Session, quando houver canal.

**Estado comportamental (ABP-0005 §4, ABP-0008 §4):**
5. *Transição de State* — estado anterior, novo estado, causa-fonte. Emitido para **toda** transição, sem exceção.

**Ciclo de Intent (ABP-0008 §3.2):**
6. *Desfecho de Intent* — exatamente um por Intent: aceita, adaptada, degradada, recusada (com causa) ou expirada. Nos casos de adaptação e degradação, DEVE indicar em que sentido a manifestação difere do solicitado (ABP-0007 §7).

**Ciclo de episódio (ABP-0008 §6.2):**
7. *Episódio iniciado* — com correlação à Intent de origem ou causa-fonte autônoma.
8. *Episódio terminado* — com modo de término: conclusão, cancelamento, interrupção (identificando o vencedor do conflito — ABP-0008 §8.3) ou falha.

**Falhas (ABP-0014):**
9. Errors espontâneos da Session trafegam como família própria (ABP-0009 §2), mas integram o mesmo fluxo ordenado e as mesmas garantias deste modelo.

---

## 4. Events opcionais

Emitidos conforme declaração no Manifest ou negociação, entre outros que RFCs e Extensions definam:

- **Mudança modulatória:** alterações efetivas de Emotion, atenção ou presença (ABP-0008 §§5, 7), incluindo decaimentos declarados e substituições por contradição (ABP-0008 §8.3.4);
- **Marcos intermediários de episódio:** pontos notáveis declarados pela Capability (ABP-0008 §6.2);
- **Telemetria comportamental:** sinais agregados que o Runtime deseje expor (carga, capacidade expressiva momentânea), sempre em nível semântico — nunca métricas de implementação (P5);
- **Events de Extension:** sob namespace, apenas se a Extension foi negociada (ABP-0007 §6).

Events opcionais NÃO DEVEM ser necessários para a correção do raciocínio do Client sobre o catálogo obrigatório: são enriquecimento, não fundação.

---

## 5. Ordem e garantias

1. Events fluem no fluxo ordenado Runtime → Client (ABP-0009 §7.1) e herdam suas garantias: processamento em ordem, detecção de lacuna, efeito de entrega confiável em ACTIVE.
2. **Coerência causal:** um Event NÃO DEVE ser emitido antes do Event de que causalmente depende (o desfecho da Intent precede o início do episódio que ela originou; o início precede o término).
3. **Coerência de estado:** a sequência de Events de transição DEVE formar cadeia íntegra — o estado anterior de cada transição é o novo estado da transição precedente. É a materialização observável do determinismo (P8).
4. **Suspensão:** Events gerados durante SUSPENDED seguem a política de retenção do Runtime; perda DEVE ser detectável pelo marcador de ordenação e declarada no resumo de ressincronização (ABP-0005 §6.2). Após perda declarada, o resumo restabelece a verdade corrente — o Client raciocina a partir dele, não da cadeia interrompida.

---

## 6. Sincronização com fenômenos externos

Manifestações concretas (voz, animação, mídia) ocorrem fora do protocolo, mas o Client frequentemente precisa alinhar seu comportamento a elas. O modelo de sincronização é declarativo e de fronteira:

1. Events de fronteira (transições, inícios e términos de episódio) DEVERIAM ser emitidos em proximidade temporal com o fenômeno que reportam; o protocolo não fixa limites de latência, mas o Manifest PODE declarar classes qualitativas de pontualidade.
2. Quando a Session coexiste com um fluxo de mídia externo (voz sintetizada, por exemplo), o binding ou Extension pertinente PODE definir **referências de alinhamento** — marcas que correlacionam Events a posições do fluxo externo — sem que o protocolo jamais transporte a mídia (ABP-0001 §6).
3. O protocolo NÃO oferece sincronização fina de execução (nível de quadro); oferecer isso violaria P4. A sincronização do ABP é a dos fatos comportamentais, não a dos músculos.

---

## 7. Assinatura e filtragem

Por padrão, o Client recebe todo o catálogo obrigatório — este NÃO é desligável, pois é a fundação do raciocínio da Session. Para Events opcionais, o modelo é de **assinatura declarada**: o Client manifesta na negociação (ou por Solicitação de controle durante ACTIVE, se a Capability correspondente for declarada) quais categorias opcionais deseja receber. O Runtime PODE limitar categorias por Policy. Filtragem é sempre por categoria declarada, nunca por inspeção de conteúdo — o Runtime não decide caso a caso o que o Client merece ver.

---

## 8. Regra do desconhecido

Aplicando P6: o Client que receba Event de tipo desconhecido DEVE ignorá-lo com segurança (registrando, se desejar) e prosseguir; a cadeia de coerência das Seções 5.2–5.3 aplica-se apenas aos tipos que ele compreende, e o catálogo obrigatório garante que ela nunca depende de tipos opcionais.
