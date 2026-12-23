# ABP-0002 — Core Principles

**Status:** Draft
**Categoria:** Foundational — Normativa
**Requer:** ABP-0001
**Requerida por:** ABP-0003 a ABP-0016

---

## 1. Resumo

Este documento define os princípios imutáveis do Avatar Behavior Protocol. Toda RFC subsequente, toda extensão e toda implementação que se declare conformante devem respeitar integralmente os princípios aqui enunciados. Nenhuma versão futura do protocolo pode revogá-los; eles só podem ser refinados ou detalhados, nunca enfraquecidos.

Enquanto a ABP-0001 responde *por que o protocolo existe*, esta RFC responde *o que ele jamais pode deixar de ser*.

---

## 2. Linguagem normativa

As RFCs do ABP utilizam quatro níveis de obrigação, sempre grafados em maiúsculas quando empregados em sentido normativo:

- **DEVE (MUST):** requisito absoluto. Uma implementação que o viole não é conformante.
- **NÃO DEVE (MUST NOT):** proibição absoluta. Uma implementação que a viole não é conformante.
- **DEVERIA (SHOULD) / NÃO DEVERIA (SHOULD NOT):** recomendação forte. Pode ser ignorada apenas com razão justificada e compreensão plena das consequências.
- **PODE (MAY):** comportamento genuinamente opcional, cuja presença ou ausência não afeta a conformidade.

Texto sem esses marcadores é informativo. Em caso de conflito entre texto informativo e normativo, o normativo prevalece.

---

## 3. Sujeitos normativos

Os princípios se aplicam a quatro sujeitos, cujas definições formais constam em ABP-0003 e cujas fronteiras são detalhadas em ABP-0004. Para os fins desta RFC, basta a caracterização mínima:

- **Cliente de inteligência:** o sistema que emite intenções comportamentais (tipicamente uma LLM ou orquestrador).
- **Runtime:** o sistema que hospeda o avatar e interpreta o protocolo do lado receptor.
- **Avatar:** a entidade comportamental hospedada pelo runtime, descrita por um manifesto.
- **Especificação:** o conjunto de RFCs do ABP.

---

## 4. Princípios

### P1 — Independência de LLM

O protocolo NÃO DEVE conter nenhum elemento que pressuponha um fornecedor, arquitetura, modalidade ou técnica específica de inteligência. Qualquer sistema capaz de emitir mensagens conformantes — uma LLM de qualquer fornecedor, um orquestrador de regras, um roteiro pré-gravado ou um operador humano — DEVE ser um cliente de inteligência válido.

Consequências normativas: a especificação NÃO DEVE referenciar conceitos internos de LLMs (prompts, tokens, janelas de contexto) em suas mensagens; o runtime NÃO DEVE exigir conhecimento de qual inteligência o controla; a semântica de uma mensagem DEVE ser idêntica independentemente de quem a emitiu.

### P2 — Independência de motor gráfico

O protocolo NÃO DEVE conter nenhum elemento que pressuponha um motor gráfico, técnica de renderização, dimensionalidade (2D, 3D, volumétrica) ou plataforma de exibição. Um avatar em um motor de jogo, em um navegador, em um dispositivo de realidade estendida ou mesmo sem representação visual (por exemplo, apenas vocal) DEVE poder participar do protocolo.

Consequências normativas: nenhuma mensagem do protocolo PODE carregar dados específicos de renderização (geometria, materiais, curvas de animação, coordenadas de esqueleto); as capacidades declaradas no manifesto DEVEM ser descritas em termos comportamentais, nunca em termos gráficos.

### P3 — Independência de transporte

O protocolo DEVE ser definido de forma completa no plano lógico, sem dependência de qualquer meio de transporte. A ABP-0010 define *bindings* que mapeiam o modelo lógico a transportes concretos; a semântica das mensagens DEVE ser idêntica em todos os bindings.

Consequências normativas: nenhuma RFC do núcleo PODE atribuir significado semântico a características de um transporte específico; propriedades exigidas da comunicação (ordenação, entrega, bidirecionalidade) DEVEM ser expressas como requisitos abstratos que qualquer binding precisa satisfazer ou compensar.

### P4 — Comunicação baseada em comportamento

Toda comunicação do cliente de inteligência para o avatar DEVE ser expressa em termos de intenção comportamental semântica, e NÃO DEVE ser expressa em termos de execução mecânica. O protocolo comunica *o que expressar*; o runtime decide *como manifestar*.

Este é o princípio que dá nome ao protocolo. Consequências normativas: o vocabulário comportamental (ABP-0008) DEVE ser definido em nível de intenção, estado, emoção e atenção; o runtime DEVE ter liberdade total de interpretação dentro da semântica declarada; duas manifestações visualmente distintas da mesma intenção, em avatares distintos, DEVEM ser consideradas igualmente conformantes.

Corolário — soberania do avatar: o runtime PODE recusar, adaptar ou degradar qualquer intenção recebida, conforme suas capacidades e políticas declaradas, e DEVE sinalizar essa decisão pelos mecanismos do protocolo (ABP-0011, ABP-0014). Nenhuma mensagem PODE compelir um avatar a agir fora de seu manifesto.

### P5 — Separação entre protocolo e implementação

A especificação define contratos observáveis — mensagens, estados, eventos, garantias — e NÃO DEVE prescrever estruturas internas, algoritmos, linguagens ou arquiteturas de implementação. Qualquer implementação cujo comportamento externo seja indistinguível de uma implementação conformante DEVE ser considerada conformante.

Consequências normativas: as RFCs NÃO DEVEM conter código, formatos de serialização ou detalhes de implementação em seu corpo normativo; exemplos, quando existirem em RFCs futuras, DEVEM ser explicitamente marcados como informativos.

### P6 — Compatibilidade futura

O protocolo DEVE ser projetado para evoluir. Toda estrutura do protocolo DEVE tolerar a presença de elementos desconhecidos provenientes de versões futuras ou de extensões: um receptor que encontre um elemento que não reconhece DEVE ignorá-lo de forma segura ou sinalizar incompatibilidade pelos mecanismos do protocolo — e NÃO DEVE falhar de forma indefinida.

Consequências normativas: nenhuma RFC PODE definir estruturas fechadas que impeçam adição futura de elementos; o comportamento diante do desconhecido DEVE ser especificado para toda estrutura do protocolo.

### P7 — Extensibilidade

O protocolo DEVE oferecer um mecanismo padronizado de extensão (ABP-0013) que permita a terceiros adicionar funcionalidades sem alterar o núcleo e sem quebrar interoperabilidade. Extensões NÃO DEVEM redefinir, contradizer ou capturar a semântica do núcleo; NÃO DEVEM ser exigidas para a operação básica de uma sessão; e DEVEM ser negociadas explicitamente (ABP-0007) antes de qualquer uso.

### P8 — Determinismo

Dado o mesmo estado de sessão e a mesma sequência de mensagens, o comportamento *observável no plano do protocolo* — transições de estado, eventos emitidos, erros, respostas — DEVE ser determinístico e previsível.

Delimitação importante: o determinismo exigido é o do protocolo, não o da manifestação. A interpretação artística de uma intenção (a animação concreta, a variação expressiva) PODE ser não determinística; as transições de estado e as respostas do protocolo NÃO PODEM. Isso garante que clientes de inteligência possam raciocinar de forma confiável sobre o estado do avatar sem restringir a expressividade do runtime.

### P9 — Segurança

Segurança é propriedade do núcleo, não extensão. Toda sessão DEVE operar sob um modelo de confiança explícito (ABP-0012), no qual: as partes DEVEM poder ser autenticadas; as intenções recebidas DEVEM ser tratadas como entrada não confiável até validação; o runtime DEVE poder impor políticas que limitem quais comportamentos aceita, de quem e em que contexto; e o protocolo DEVE oferecer proteção contra reexecução indevida de mensagens.

Consequência normativa transversal: nenhuma RFC e nenhuma extensão PODE introduzir mecanismo que contorne as políticas do runtime ou o modelo de confiança da sessão.

### P10 — Versionamento

Toda mensagem, todo manifesto e toda extensão DEVEM declarar explicitamente a versão do protocolo (ou da extensão) a que se referem. A evolução do protocolo DEVE seguir a estratégia formal de versionamento definida em ABP-0015, com distinção inequívoca entre mudanças compatíveis e mudanças de ruptura. Implementações NÃO DEVEM inferir versão por heurística.

### P11 — Compatibilidade retroativa

Dentro de uma mesma versão maior do protocolo, versões novas NÃO DEVEM invalidar implementações conformantes de versões anteriores: mensagens válidas continuam válidas, semântica estabelecida não muda de significado, e elementos só podem ser removidos após ciclo formal de depreciação (ABP-0015). Mudanças de ruptura DEVEM ser reservadas a novas versões maiores e DEVEM ser acompanhadas de orientação de migração.

---

## 5. Hierarquia e resolução de conflitos

Os princípios não são ordenados por importância; todos vinculam igualmente. Contudo, para resolução de conflitos aparentes durante o design de RFCs e extensões, aplica-se a seguinte regra: **quando duas interpretações forem possíveis, prevalece a que preservar segurança (P9) e soberania do avatar (corolário de P4); em seguida, a que preservar interoperabilidade (P1–P3); por fim, a que preservar evolução (P6, P10, P11).**

Um conflito real entre princípios — situação em que nenhuma interpretação satisfaz a todos — DEVE ser tratado como defeito da especificação e resolvido por revisão de RFC, nunca por decisão unilateral de implementação.

---

## 6. Imutabilidade e emenda

Esta RFC é a única do conjunto com cláusula de imutabilidade: versões futuras do protocolo PODEM adicionar princípios e PODEM refinar a redação dos existentes para maior precisão, mas NÃO DEVEM remover princípios nem reduzir sua força normativa. Uma mudança que violasse esta cláusula constituiria, por definição, um protocolo distinto do ABP.

---

## 7. Relação com as demais RFCs

Cada RFC subsequente DEVE indicar, quando pertinente, quais princípios desta RFC fundamentam suas decisões de design. A ABP-0016 (Reference Architecture) DEVE incluir uma verificação de que a arquitetura consolidada respeita todos os princípios aqui definidos.
