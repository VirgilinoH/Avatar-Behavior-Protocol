# ABP-0008 — Behavior Model

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002, ABP-0003, ABP-0005, ABP-0006, ABP-0007
**Requerida por:** ABP-0009, ABP-0011, ABP-0016

---

## 1. Resumo

Este documento define o modelo comportamental do Avatar Behavior Protocol: a organização formal do domínio *Behavior* (ABP-0003 §4.1) em seus elementos — Intents, States, Emotions, Expressions, gestos, atenção e presença — e as regras que os regem: prioridades, conflitos, persistência e duração. É o coração semântico do protocolo: todas as demais RFCs existem para transportar, proteger e evoluir o que aqui se define.

Princípio regente (P4): tudo neste modelo é **semântica de intenção**, nunca mecânica de execução.

---

## 2. Arquitetura do modelo

O comportamento de um Avatar, no plano do protocolo, é descrito por três camadas simultâneas e uma camada de governo:

```
┌─────────────────────────────────────────────────────┐
│ CAMADA DE GOVERNO                                   │
│ Policies · Prioridades · Resolução de conflitos     │
├─────────────────────────────────────────────────────┤
│ CAMADA MODULATÓRIA (contínua, persistente)          │
│ Emotion · Atenção · Presença                        │
├─────────────────────────────────────────────────────┤
│ CAMADA ESTRUTURAL (discreta, exclusiva)             │
│ State comportamental (idle/listening/thinking/      │
│ speaking + adicionais declarados)                   │
├─────────────────────────────────────────────────────┤
│ CAMADA EPISÓDICA (pontual, com ciclo de vida)       │
│ Actions: Expressions · Gestures · atos declarados   │
└─────────────────────────────────────────────────────┘
```

- A **camada estrutural** responde: *em que condição o Avatar está?* — um valor por vez, determinístico (P8).
- A **camada episódica** responde: *o que o Avatar está fazendo agora?* — episódios com início, duração e fim.
- A **camada modulatória** responde: *como tudo isso se colore?* — fundos contínuos que atravessam estados e episódios.
- A **camada de governo** responde: *o que prevalece quando há disputa?*

Uma Intent pode dirigir-se a qualquer camada (mudar estado, executar episódio, ajustar modulação) ou compor várias.

---

## 3. Intents

### 3.1 Anatomia semântica

Toda Intent carrega, no plano lógico (estrutura de mensagem na ABP-0009):

- **Alvo comportamental:** o que se solicita — uma transição de State, um episódio (Expression, Gesture, ato), um ajuste modulatório (Emotion, atenção, presença), ou uma composição.
- **Qualificação semântica:** parâmetros de significado, não de execução — intensidade pretendida, tom, destinatário da atenção. "Cumprimente **calorosamente** o **interlocutor à esquerda**" qualifica; "por 12 quadros" executaria, e é inválido.
- **Restrições temporais declarativas:** urgência, duração pretendida, janela de validade (Seção 9).
- **Relação com outras Intents:** sequenciamento ou substituição (Seção 8).

### 3.2 Desfechos

Toda Intent recebe exatamente um desfecho, reportado por Event (ABP-0011): **aceita** (será manifestada como solicitada), **adaptada** (manifestada de forma equivalente), **degradada** (manifestada de forma reduzida — ABP-0007 §7), **recusada** (com causa: Policy, capacidade, estado incompatível, conflito) ou **expirada** (janela de validade vencida antes da decisão ou execução). Silêncio não é desfecho (ABP-0004 §4.2).

---

## 4. States

O modelo estrutural é o da ABP-0005 §4: quatro estados básicos obrigatórios, estados adicionais declaráveis com regra de redução aos básicos, exclusividade e transições reportadas. Esta RFC acrescenta as regras de interação entre camadas:

1. O State condiciona a admissibilidade de episódios: o Manifest PODE declarar que certas Actions só são admissíveis em certos States (por exemplo, gesticulação plena apenas em *speaking*).
2. Episódios NÃO transicionam States por si; transições decorrem de Intents dirigidas à camada estrutural, de autonomia declarada ou de imperativos do sistema — sempre reportadas.
3. A modulação nunca é bloqueada por State: Emotion, atenção e presença são ajustáveis em qualquer estado.

---

## 5. Emotions

### 5.1 Modelo

O núcleo do protocolo adota deliberadamente um modelo emocional **mínimo e agnóstico**, evitando impor qualquer teoria psicológica específica:

- A Emotion vigente é descrita por uma ou mais **qualidades nomeadas com intensidade graduável** (por exemplo: serenidade em intensidade alta; interesse em intensidade média).
- O vocabulário de qualidades do núcleo é pequeno e universal — o conjunto exato DEVE ser fixado em tabela normativa anexa a esta RFC antes de sua promoção de Draft, contemplando ao menos os eixos de valência (positiva/negativa) e ativação (calma/excitação).
- Vocabulários emocionais ricos (modelos dimensionais completos, paletas proprietárias) pertencem a Extensions, com regra de redução ao vocabulário do núcleo.

### 5.2 Regras

1. A Emotion é persistente: vigora até ser alterada por Intent, por decaimento declarado (Seção 9) ou por autonomia declarada do Runtime.
2. A Emotion modula, não executa: alterá-la não gera episódio nem transição — apenas muda como o Runtime manifesta tudo o mais. O Runtime PODE, contudo, refletir a mudança em Expressions autônomas, reportadas como tais.
3. Composição: múltiplas qualidades PODEM coexistir; contradições semânticas entre elas são resolvidas pela camada de governo (Seção 8).

---

## 6. Camada episódica: Expressions, Gestures e atos

### 6.1 Taxonomia

Resolvendo a questão deixada em aberto na ABP-0003 §4.6: **Expressions e Gestures são espécies de Action** — episódios com ciclo de vida completo — distinguidas pelo plano expressivo:

- **Expression:** episódio expressivo de plano facial/afetivo — sorriso, surpresa, franzir reflexivo. Prioriza comunicação de significado afetivo pontual.
- **Gesture:** episódio expressivo de plano corporal/dêitico — aceno, apontar, encolher de ombros, inclinação. Prioriza comunicação espacial, enfática ou ilustrativa.
- **Ato declarado:** qualquer outro episódio que o Avatar declare como Capability (deslocar-se a um ponto de interesse declarado, manipular um objeto declarado, executar uma rotina cênica nomeada).

A distinção entre Expression e Gesture é semântica e serve à clareza do vocabulário; ambas seguem regras idênticas de ciclo de vida, prioridade e conflito. Avatares sem o plano correspondente (um avatar apenas vocal não tem Gestures) simplesmente não declaram as Capabilities respectivas.

### 6.2 Ciclo de vida do episódio

Todo episódio observável tem: **criação** (vinculada à Intent de origem ou à autonomia), **início**, **execução** e **término** — por conclusão natural, por cancelamento (Intent substitutiva ou encerramento), por interrupção (conflito vencido por outro episódio) ou por falha. Início e término DEVEM ser reportados por Events; marcos intermediários que cada tipo de episódio ofereça são declarados como parte da Capability.

---

## 7. Atenção e presença

Dois modulares contínuos com semântica própria:

**Atenção.** Para onde o Avatar dirige seu foco comunicativo: o interlocutor, um ponto de interesse declarado, nada em particular (atenção difusa). O protocolo trata alvos de atenção como **referências semânticas declaradas** — o Manifest ou a Session estabelecem o repertório de alvos nomeáveis (interlocutor, pontos de interesse do ambiente do Runtime); coordenadas espaciais cruas NÃO são vocabulário do núcleo (P4). A atenção persiste até redirecionada.

**Presença.** O grau de engajamento do Avatar com a interação como um todo: plenamente presente, parcialmente disponível, ausente-mas-corporificado. Distingue-se do State: um Avatar em *idle* pode estar intensamente presente (aguardando, atento) ou apenas nominalmente presente. A presença permite ao Client comunicar, e ao Runtime manifestar, a diferença entre "esperando você" e "aqui, mas ocupado".

---

## 8. Camada de governo: Policies, prioridades e conflitos

### 8.1 Fontes de comportamento e precedência

Em qualquer instante, três fontes podem propor comportamento: **Intents do Client**, **autonomia declarada do Runtime** e **imperativos do sistema** (segurança, encerramento, recuperação). A precedência normativa é:

1. **Imperativos do sistema** prevalecem sobre tudo (P9);
2. **Policies** filtram qualquer proposta de qualquer fonte;
3. Entre propostas admitidas, **Intents do Client prevalecem sobre autonomia** — a autonomia preenche o vazio, não disputa com a direção;
4. Entre Intents concorrentes, decide a **prioridade declarada** e, em empate, a ordem de chegada (ABP-0009).

### 8.2 Prioridade

Toda Intent PODE declarar prioridade em uma escala ordinal pequena definida pelo núcleo (ao menos três níveis: fundo, normal, urgente). A prioridade influencia: ordem de decisão em concorrência, direito de interrupção (um episódio urgente PODE interromper um normal; nunca o contrário) e tratamento em contenção de recursos do Runtime.

### 8.3 Conflitos

Conflito é a situação em que duas propostas admitidas não podem ser simultaneamente manifestadas. Regras:

1. **Detecção pertence ao Runtime**, que conhece suas possibilidades de composição (talvez sorrir e acenar sejam componíveis; talvez não).
2. **Composição antes de exclusão:** se o Runtime pode manifestar ambas com fidelidade, DEVE preferir compor.
3. **Exclusão por precedência:** aplicando §8.1 e §8.2; o episódio preterido é interrompido ou recusado, com Event que identifique o vencedor como causa.
4. **Contradição modulatória** (qualidades emocionais incompatíveis solicitadas): prevalece a mais recente; a anterior é reportada como substituída.
5. Conflitos NÃO DEVEM ser resolvidos silenciosamente: toda resolução é observável.

---

## 9. Persistência e duração

O modelo temporal do comportamento distingue quatro regimes:

- **Persistente até substituição:** States, Emotions, atenção, presença. Vigoram indefinidamente até nova determinação. O Manifest PODE declarar **decaimento** — retorno gradual e autônomo a um valor de repouso (por exemplo, emoção que serena com o tempo) — que, existindo, é comportamento declarado e observável.
- **Episódico autolimitado:** Expressions, Gestures e atos com duração natural própria, declarada na Capability em termos qualitativos (breve, sustentado) ou solicitada na Intent em termos declarativos.
- **Sustentado por solicitação:** episódios que a Intent pede que se mantenham até ordem em contrário (sustentar um sorriso, manter um aceno de escuta), sujeitos aos limites declarados pela Capability.
- **Janela de validade:** toda Intent PODE declarar o prazo além do qual sua manifestação perde sentido comunicativo; vencido o prazo, o desfecho é *expirada* (Seção 3.2) — expressar surpresa dez segundos tarde demais é pior do que não expressá-la.

Regra de fronteira de Session: ao término da Session, todo comportamento dirigido pelo Client cessa ou decai conforme as Policies do Runtime; nada dirigido persiste além da Session que o dirigiu.

---

## 10. Conformidade mínima do modelo

Para se declarar conformante a esta RFC, uma implementação DEVE suportar: os quatro States básicos com transições observáveis; Intents com os cinco desfechos da Seção 3.2; ao menos o vocabulário emocional mínimo do núcleo; atenção com alvo "interlocutor" e "difusa"; a precedência da Seção 8.1; e os regimes temporais da Seção 9. Todo o restante — estados adicionais, paletas emocionais, repertório de episódios, alvos de atenção — é território de declaração (Manifest) e negociação (ABP-0007).
