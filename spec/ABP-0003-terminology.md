# ABP-0003 — Terminology

**Status:** Draft
**Categoria:** Foundational — Normativa
**Requer:** ABP-0001, ABP-0002
**Requerida por:** ABP-0004 a ABP-0016

---

## 1. Resumo

Este documento estabelece o vocabulário oficial do Avatar Behavior Protocol. Todo termo aqui definido possui significado único e vinculante em todas as RFCs, extensões e materiais de conformidade do ABP. Quando um termo definido nesta RFC aparece em qualquer documento do conjunto, ele DEVE ser interpretado exatamente conforme a definição aqui registrada.

Os termos canônicos do protocolo são grafados em inglês (por exemplo, *Intent*, *Manifest*), garantindo neutralidade linguística nas implementações e na comunicação internacional; as definições e explicações são apresentadas em português. Traduções DEVEM preservar os termos canônicos em inglês.

---

## 2. Convenções desta RFC

Cada termo é apresentado em quatro partes: **definição formal** (normativa), **elaboração** (informativa), **relações** (com quais outros termos se conecta e como) e, quando aplicável, **o que o termo não é** (delimitação negativa, normativa). A Seção 5 consolida as distinções entre conceitos frequentemente confundidos.

---

## 3. Termos fundamentais

### 3.1 Avatar

**Definição formal.** Entidade comportamental endereçável pelo protocolo, dotada de identidade, de um conjunto declarado de Capabilities e de um Manifest, capaz de manter State e de manifestar Intents recebidas de um Intelligence Client.

**Elaboração.** O Avatar é o sujeito do protocolo — aquilo que se comporta. O ABP não pressupõe nada sobre sua natureza: pode ser um personagem 3D fotorrealista, uma figura 2D, uma presença puramente vocal ou qualquer outra forma de corporificação. O que torna algo um Avatar, para o protocolo, é exclusivamente sua participação no contrato comportamental.

**Relações.** É hospedado por um Runtime; é descrito por um Manifest; expõe Capabilities; mantém States; manifesta Intents por meio de Actions, Expressions e outros elementos do Behavior Model.

**O que não é.** O Avatar não é o ativo gráfico (o modelo, a malha, o rig). O mesmo ativo gráfico pode dar corpo a Avatares distintos, e o mesmo Avatar pode existir sobre ativos gráficos distintos.

### 3.2 Runtime

**Definição formal.** Sistema que hospeda um ou mais Avatares, implementa o lado receptor do protocolo, interpreta Intents em manifestações concretas, mantém o State das Sessions, aplica Policies e emite Events.

**Elaboração.** O Runtime é o intérprete soberano do protocolo. Ele detém autoridade final sobre como (e se) uma Intent será manifestada, dentro dos limites declarados no Manifest e nas Policies. Toda a mecânica de execução — animação, síntese, renderização — vive dentro do Runtime e fora do protocolo.

**Relações.** Hospeda Avatares; participa de Sessions; publica o Manifest de seus Avatares; negocia Capabilities; aplica Policies; emite Events; reporta Errors.

**O que não é.** O Runtime não é o motor gráfico, embora possa conter um. O motor gráfico é um detalhe de implementação invisível ao protocolo (princípio P2).

### 3.3 Intelligence Client

**Definição formal.** Sistema que emite Intents e demais mensagens do protocolo dirigidas a um Avatar, e que consome os Events produzidos pela Session.

**Elaboração.** Tipicamente uma LLM ou um orquestrador que a envolve, mas, por força do princípio P1, qualquer emissor conformante é um Intelligence Client válido: sistemas de regras, roteiros, operadores humanos ou composições desses. Nas RFCs, a forma abreviada *Client* PODE ser usada quando não houver ambiguidade.

**Relações.** Inicia e participa de Sessions; emite Intents; consome Events; negocia Capabilities; está sujeito às Policies do Runtime.

**O que não é.** O Intelligence Client não é a LLM em si; é o papel de protocolo que ela (ou qualquer outro sistema) desempenha ao emitir mensagens conformantes.

### 3.4 Session

**Definição formal.** Relação estabelecida, com identidade própria e ciclo de vida definido (ABP-0005), entre um Intelligence Client e um Avatar hospedado em um Runtime, dentro da qual mensagens são trocadas sob um contrato negociado de versão, Capabilities e Policies.

**Elaboração.** A Session é a unidade de contexto do protocolo: tudo — estados, negociações, permissões, eventos — existe dentro de uma Session. Ela é uma entidade lógica, distinta de qualquer conexão de transporte: uma Session PODE sobreviver à queda e ao restabelecimento de conexões (reconexão e recuperação de estado, ABP-0005).

**Relações.** Vincula um Intelligence Client a um Avatar via Runtime; é regida pelo resultado da Capability Negotiation; contém States; produz Events; termina segundo o ciclo de vida definido.

**O que não é.** A Session não é a conexão de rede. A conexão pertence ao binding de transporte (ABP-0010); a Session pertence ao modelo lógico.

### 3.5 Manifest

**Definição formal.** Declaração estruturada, publicada pelo Runtime em nome de um Avatar, que descreve sua identidade, versão, Capabilities, States suportados, limitações, Policies aplicáveis, Extensions disponíveis e metadados (ABP-0006).

**Elaboração.** O Manifest é a fonte de verdade sobre o que um Avatar sabe fazer. Ele materializa o princípio "capacidades declaradas, nunca presumidas": nenhum Client deve assumir nada sobre um Avatar que não conste de seu Manifest ou do resultado da negociação.

**Relações.** Descreve um Avatar; é publicado pelo Runtime; alimenta a Capability Negotiation; referencia Capabilities, States, Policies e Extensions.

### 3.6 Capability

**Definição formal.** Unidade nomeada e versionada de funcionalidade comportamental que um Avatar declara suportar, passível de negociação entre Client e Runtime (ABP-0007).

**Elaboração.** Capabilities são o mecanismo de granularidade do protocolo: em vez de um "tudo ou nada", cada Avatar expõe um conjunto de funcionalidades, e cada Session opera sobre a interseção negociada entre o que o Avatar oferece e o que o Client requer ou deseja. Capabilities podem ser do núcleo (definidas nas RFCs) ou de Extensions.

**Relações.** É declarada no Manifest; é objeto da Capability Negotiation; condiciona quais Intents e Events são válidos na Session; pode ser introduzida por uma Extension.

**O que não é.** Capability não é permissão. Uma Capability existente pode estar bloqueada por Policy para um Client específico; a distinção é tratada na Seção 5.6.

---

## 4. Termos do modelo comportamental

Os termos desta seção são definidos aqui em nível de vocabulário; sua semântica operacional completa é objeto da ABP-0008.

### 4.1 Behavior

**Definição formal.** Termo coletivo para toda conduta observável de um Avatar descritível pelo protocolo, abrangendo States, Actions, Expressions, Emotions, atenção e presença, bem como as regras que os regem.

**Elaboração.** *Behavior* é o conceito guarda-chuva que dá nome ao protocolo. Não é uma mensagem nem uma estrutura concreta: é o domínio semântico sobre o qual o protocolo opera. O Behavior Model (ABP-0008) é a organização formal desse domínio.

**Relações.** É comunicado por meio de Intents; manifesta-se em States, Actions, Expressions e Emotions; é limitado por Capabilities e Policies.

### 4.2 Intent

**Definição formal.** Mensagem semântica emitida por um Intelligence Client solicitando que o Avatar adote um comportamento, expressa em termos de propósito comunicativo e nunca de mecânica de execução.

**Elaboração.** A Intent é o átomo comunicativo do protocolo no sentido Client → Avatar. "Cumprimente calorosamente", "demonstre que está refletindo", "dirija atenção ao interlocutor" são Intents; "levante o braço direito 40 graus" não é, e nunca será, uma mensagem válida do ABP (princípio P4). A Intent expressa desejo; sua realização depende de Capabilities, Policies e da interpretação soberana do Runtime.

**Relações.** É emitida pelo Client; é avaliada contra Capabilities e Policies; quando aceita, dá origem a Actions e/ou transições de State; seu desfecho é reportado por Events.

**O que não é.** Intent não é comando. O protocolo não possui comandos imperativos de execução; possui solicitações semânticas que o Runtime interpreta. Também não é a Action resultante — ver Seção 5.1.

### 4.3 Action

**Definição formal.** Unidade de comportamento efetivamente realizada pelo Avatar, com início, duração e término observáveis no plano do protocolo, resultante da interpretação de uma ou mais Intents pelo Runtime.

**Elaboração.** Se a Intent é o desejo, a Action é o fato. Uma Intent pode gerar zero Actions (recusada por Policy), uma Action, ou uma composição de Actions; o Runtime também PODE produzir Actions autônomas (comportamento idle, por exemplo) sem Intent correspondente, dentro do que seu Manifest declara. A Action é descrita no plano do protocolo — identidade, vínculo com a Intent de origem, ciclo temporal — nunca no plano mecânico.

**Relações.** Deriva de Intents (ou da autonomia declarada do Runtime); seu ciclo de vida é reportado por Events; ocorre no contexto de um State e pode disparar transições de State.

### 4.4 State

**Definição formal.** Condição nomeada, discreta e persistente na qual um Avatar ou uma Session se encontra em dado momento, dentro de um conjunto de estados suportados declarado no Manifest, com transições regidas pelo protocolo.

**Elaboração.** O protocolo reconhece estados em dois planos: estados de Session (fases do ciclo de vida — ABP-0005) e estados comportamentais do Avatar (por exemplo, *idle*, *listening*, *thinking*, *speaking* — ABP-0005 e ABP-0008). Estados são discretos e mutuamente exclusivos dentro de cada plano; é a propriedade que permite ao Client raciocinar de forma determinística sobre o Avatar (princípio P8).

**Relações.** É declarado no Manifest; suas transições geram Events; condiciona quais Intents são apropriadas; distingue-se de Emotion — ver Seção 5.3.

### 4.5 Emotion

**Definição formal.** Qualidade afetiva contínua e persistente atribuída ao Avatar, que modula a manifestação de seus comportamentos sem constituir, por si, um comportamento.

**Elaboração.** A Emotion é um modificador transversal: um mesmo State (*speaking*) e uma mesma Action (saudação) manifestam-se diferentemente sob emoções distintas. Diferentemente do State, a Emotion não é necessariamente discreta nem exclusiva — o modelo emocional preciso (dimensões, intensidade, composição) é definido na ABP-0008.

**Relações.** Modula Actions e Expressions; pode ser objeto de Intents ("adote um tom sereno"); persiste através de transições de State; distingue-se de Expression — ver Seção 5.2.

### 4.6 Expression

**Definição formal.** Manifestação comportamental momentânea e comunicativa do Avatar — tipicamente, mas não exclusivamente, facial ou corporal — que exterioriza um significado pontual.

**Elaboração.** A Expression é o evento expressivo visível: um sorriso, um franzir de sobrancelhas, um aceno de compreensão. É pontual e transitória, em contraste com a persistência da Emotion. O protocolo trata Expressions em nível semântico ("expressão de surpresa"), jamais em nível de músculos, blend shapes ou quadros.

**Relações.** Pode ser solicitada por Intent ou produzida pelo Runtime como manifestação de uma Emotion; é uma forma de Action especializada no plano expressivo (a taxonomia exata é fixada na ABP-0008).

### 4.7 Event

**Definição formal.** Notificação emitida pela Session — tipicamente pelo Runtime — informando a ocorrência de um fato relevante do protocolo: transições de State, ciclo de vida de Actions, decisões sobre Intents, erros e demais ocorrências definidas na ABP-0011.

**Elaboração.** Events são o sentido Avatar → Client da comunicação. Eles fecham o ciclo do protocolo: o Client emite Intents e observa a realidade exclusivamente através de Events. Tudo o que o Client sabe sobre o Avatar durante uma Session, ele sabe por Events (e pelo Manifest).

**Relações.** Reportam States, Actions, Intents e Errors; sua ordem e garantias são definidas na ABP-0011; trafegam sob as mesmas regras de versionamento e segurança das demais mensagens.

### 4.8 Policy

**Definição formal.** Regra declarativa, imposta pelo Runtime (ou pelo Avatar via Manifest), que restringe, condiciona ou prioriza a aceitação e a manifestação de comportamentos dentro de uma Session.

**Elaboração.** Policies são o instrumento da soberania do avatar (corolário de P4) e da segurança (P9): limites de conteúdo comportamental, restrições por identidade do Client, limites de frequência, regras de prioridade em conflitos. Uma Policy nunca é contornável por mensagem do protocolo; sua violação resulta em recusa reportada por Event ou Error.

**Relações.** É referenciada no Manifest; é aplicada pelo Runtime sobre Intents; suas recusas são visíveis via Events e Errors; integra o modelo de segurança (ABP-0012).

---

## 5. Distinções normativas entre conceitos semelhantes

As distinções desta seção são normativas: implementações e RFCs NÃO DEVEM usar um termo no sentido do outro.

### 5.1 Intent × Action

A Intent é a solicitação semântica; a Action é a realização. A Intent pertence ao Client; a Action pertence ao Avatar/Runtime. Entre uma e outra existe a mediação soberana do Runtime: aceitação, adaptação, degradação ou recusa. A relação é de zero-para-muitos: uma Intent pode não gerar Action alguma ou gerar várias; uma Action pode existir sem Intent (autonomia declarada).

### 5.2 Emotion × Expression

A Emotion é persistente, contínua e interna: um pano de fundo afetivo que modula tudo. A Expression é pontual, transitória e externa: um evento comunicativo observável. Uma Emotion de contentamento pode durar toda a Session; um sorriso (Expression) dura instantes. Expressions podem manifestar Emotions, mas também podem ser puramente comunicativas, sem alteração do fundo emocional.

### 5.3 State × Emotion

Ambos persistem, mas o State é discreto, exclusivo e estrutural (o Avatar está em exatamente um State comportamental por vez, e o protocolo raciocina deterministicamente sobre ele — P8), enquanto a Emotion é contínua, graduável e modulatória (não determina *o que* o Avatar faz, mas *como* faz). *Thinking* é um State; *serenidade* é uma Emotion; um Avatar pode estar em *thinking* sereno ou em *thinking* ansioso.

### 5.4 Behavior × Action

Behavior é o domínio; Action é um elemento do domínio. "O comportamento do Avatar" refere-se ao todo observável regido pelo protocolo; "uma Action" é uma unidade concreta e delimitada dentro desse todo. RFCs NÃO DEVEM usar *behavior* para designar uma unidade executável específica.

### 5.5 Runtime × Adapter

O Runtime é o papel completo de hospedeiro e intérprete do protocolo. O Adapter (definido na Seção 6.1) é um componente de fronteira que traduz entre o protocolo e um sistema que não o fala nativamente. Todo Adapter participa de um Runtime ou de um Client, mas nem todo Runtime precisa de Adapters — uma implementação nativa não os possui.

### 5.6 Capability × Policy × Extension

Três conceitos que respondem a perguntas diferentes: a **Capability** responde *o que o Avatar sabe fazer*; a **Policy** responde *o que o Avatar permite fazer, a quem e quando*; a **Extension** responde *de onde vem uma funcionalidade que não pertence ao núcleo*. Uma Extension pode introduzir novas Capabilities; uma Policy pode restringir Capabilities existentes; nenhuma das três substitui as outras.

### 5.7 Session × conexão de transporte

A Session é lógica e persistente; a conexão é física e efêmera. Uma Session pode atravessar múltiplas conexões (reconexão); uma conexão pode, conforme o binding, multiplexar múltiplas Sessions. Toda garantia do protocolo é definida no plano da Session.

---

## 6. Termos de infraestrutura e evolução

### 6.1 Adapter

**Definição formal.** Componente que traduz, em uma ou ambas as direções, entre o modelo de mensagens do ABP e a interface nativa de um sistema que não implementa o protocolo diretamente.

**Elaboração.** Adapters são o caminho pragmático de adoção: um motor gráfico existente ganha um Adapter e passa a operar como parte de um Runtime; uma LLM ganha um Adapter e passa a operar como Intelligence Client. O Adapter é invisível ao protocolo — a parte remota enxerga apenas um participante conformante.

**Relações.** Compõe Runtimes ou Clients; é detalhe de implementação (P5); não aparece em mensagens do protocolo.

### 6.2 Extension

**Definição formal.** Conjunto nomeado, versionado e registrado sob namespace próprio de funcionalidades adicionais ao núcleo do protocolo — novas Capabilities, Intents, Events ou metadados — regido pelas regras da ABP-0013.

**Elaboração.** Extensions permitem inovação sem fragmentação: fornecedores adicionam funcionalidades sob seu namespace, negociadas explicitamente por Session, sem tocar na semântica do núcleo (P7). Extensions podem ser privadas (uso restrito) ou públicas (registradas para interoperabilidade ampla).

**Relações.** Declarada no Manifest; negociada na Capability Negotiation; sujeita a todos os princípios da ABP-0002; regida pela ABP-0013.

---

## 7. Termos auxiliares

Definições breves de termos usados transversalmente nas RFCs, com semântica fixada aqui:

- **Message:** unidade lógica de comunicação do protocolo, em qualquer direção; seu modelo é definido na ABP-0009. Intents e Events são espécies de Message.
- **Handshake:** fase inicial da Session em que identidade, versão e Capabilities são estabelecidas (ABP-0005, ABP-0007).
- **Capability Negotiation:** processo pelo qual Client e Runtime determinam o conjunto de Capabilities, versões e Extensions vigentes na Session (ABP-0007).
- **Error:** resultado estruturado que reporta falha ou recusa, conforme o modelo da ABP-0014.
- **Conformance (Conformidade):** propriedade de uma implementação cujo comportamento observável satisfaz integralmente as exigências normativas das RFCs aplicáveis à sua versão declarada.
- **Binding:** especificação de como o modelo lógico do protocolo é carregado por um transporte concreto (ABP-0010).
- **Degradação graciosa:** comportamento pelo qual uma parte, diante de funcionalidade não suportada pela outra, opera com o subconjunto comum em vez de falhar (ABP-0007).

---

## 8. Glossário oficial (referência rápida)

Tabela informativa de consulta; em caso de divergência, prevalecem as definições formais das Seções 3 a 7.

| Termo | Síntese |
|---|---|
| Avatar | Entidade comportamental endereçável, descrita por um Manifest |
| Runtime | Hospedeiro e intérprete soberano do Avatar |
| Intelligence Client | Emissor de Intents; consumidor de Events |
| Session | Contexto lógico e persistente da relação Client–Avatar |
| Manifest | Declaração das características e capacidades de um Avatar |
| Capability | Funcionalidade nomeada, versionada e negociável |
| Behavior | Domínio coletivo da conduta observável do Avatar |
| Intent | Solicitação semântica de comportamento (Client → Avatar) |
| Action | Comportamento efetivamente realizado, com ciclo de vida |
| State | Condição discreta e exclusiva do Avatar ou da Session |
| Emotion | Fundo afetivo contínuo que modula manifestações |
| Expression | Manifestação expressiva pontual e comunicativa |
| Event | Notificação de fato do protocolo (Avatar → Client) |
| Policy | Regra que restringe ou condiciona comportamentos |
| Adapter | Tradutor entre o protocolo e sistemas não nativos |
| Extension | Funcionalidade adicional sob namespace, fora do núcleo |
| Message | Unidade lógica de comunicação, em qualquer direção |
| Error | Resultado estruturado de falha ou recusa |
| Binding | Mapeamento do modelo lógico a um transporte |
| Handshake | Fase de estabelecimento da Session |

---

## 9. Regras de uso do vocabulário

1. RFCs e extensões DEVEM empregar os termos canônicos com o significado aqui fixado e NÃO DEVEM introduzir sinônimos para conceitos já definidos.
2. Novos termos introduzidos por RFCs futuras DEVEM ser propostos como emenda a esta RFC ou definidos formalmente na RFC que os introduz, com referência cruzada aqui.
3. Extensions PODEM definir termos próprios apenas sob seu namespace e NÃO DEVEM redefinir termos desta RFC (princípio P7).
