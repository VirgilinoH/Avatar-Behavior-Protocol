# ABP-0001 — Vision and Goals

**Status:** Draft
**Categoria:** Foundational
**Requer:** Nenhuma
**Requerida por:** ABP-0002 a ABP-0016

---

## 1. Resumo

Este documento estabelece a visão do Avatar Behavior Protocol (ABP): um protocolo aberto, neutro e extensível para comunicação de comportamento entre sistemas de inteligência (tipicamente LLMs e orquestradores) e avatares digitais, independentemente do motor gráfico, do modelo de linguagem ou do meio de transporte utilizado. O ABP não descreve como um avatar é renderizado; descreve **o que um avatar deve expressar** e **em que estado ele se encontra**, deixando toda decisão de execução para o runtime que o hospeda.

---

## 2. Motivação

Avatares digitais — assistentes corporificados, personagens de atendimento, NPCs conversacionais, apresentadores virtuais, companheiros de aprendizagem — estão se tornando a interface natural entre humanos e sistemas de IA. No entanto, cada solução existente hoje acopla três camadas que deveriam ser independentes:

1. **A inteligência** (a LLM ou o sistema que decide o que dizer e como se comportar);
2. **A representação** (o modelo 3D/2D, o motor gráfico, o sistema de animação);
3. **O canal** (o transporte e o formato pelos quais essas camadas conversam).

O resultado é um ecossistema fragmentado: cada fornecedor de avatar define sua própria API proprietária; cada integração com uma LLM é um projeto sob medida; trocar de motor gráfico significa reescrever a camada comportamental; e não existe vocabulário comum para conceitos universais como "falar", "ouvir", "pensar", "expressar surpresa" ou "dirigir atenção".

A história recente demonstra que problemas dessa natureza se resolvem com protocolos, não com plataformas. O HTTP separou conteúdo de rede. O LSP (Language Server Protocol) separou editores de analisadores de linguagem. O MCP (Model Context Protocol) separou LLMs de ferramentas e fontes de contexto. O ABP propõe a mesma separação para o domínio de avatares: **um contrato comportamental comum que qualquer inteligência possa falar e qualquer avatar possa entender.**

---

## 3. Missão do protocolo

Permitir que qualquer sistema de inteligência controle o comportamento de qualquer avatar compatível, por meio de um vocabulário comportamental padronizado, sem que nenhuma das partes precise conhecer os detalhes internos da outra.

A missão se decompõe em três compromissos permanentes:

- **Interoperabilidade:** uma inteligência escrita uma vez deve funcionar com qualquer avatar compatível; um avatar construído uma vez deve funcionar com qualquer inteligência compatível.
- **Neutralidade:** o protocolo não privilegia nenhum fornecedor de LLM, nenhum motor gráfico e nenhum transporte.
- **Longevidade:** o protocolo deve evoluir por décadas sem quebrar implementações existentes, por meio de versionamento disciplinado e negociação de capacidades.

---

## 4. Casos de uso

Os cenários a seguir ilustram o espaço de problemas que o ABP pretende cobrir. Eles orientam decisões de design nas RFCs subsequentes, mas não constituem uma lista fechada.

**Atendimento e serviços.** Um avatar de atendimento ao cliente, hospedado em um site ou totem, é controlado por uma LLM de qualquer fornecedor. A empresa pode trocar a LLM sem alterar o avatar, ou trocar o avatar sem alterar a inteligência.

**Educação e treinamento.** Um tutor virtual expressa estados pedagógicos — atenção, encorajamento, correção, pausa reflexiva — de forma que o mesmo conteúdo comportamental funcione tanto em um avatar 3D realista quanto em um personagem 2D estilizado.

**Jogos e mundos virtuais.** NPCs conversacionais recebem intenções comportamentais de um orquestrador de IA. O estúdio implementa o runtime uma única vez e passa a aceitar qualquer inteligência compatível com o protocolo.

**Apresentadores e transmissões.** Um avatar apresentador (streaming, eventos virtuais, comunicação corporativa) é dirigido em tempo real por um sistema que combina roteiro, LLM e operação humana, todos falando o mesmo vocabulário comportamental.

**Acessibilidade e comunicação.** Avatares que traduzem interações em expressão corporificada — incluindo língua de sinais, quando suportada pelo avatar como capacidade declarada — recebem intenções semânticas e as manifestam segundo suas próprias possibilidades.

**Telepresença assistida por IA.** Representações digitais de pessoas ou marcas mantêm presença contínua em ambientes virtuais, alternando entre estados de escuta, fala e espera de forma padronizada.

Em todos os casos, o padrão é o mesmo: a inteligência decide **o que expressar**; o avatar decide **como manifestar**; o ABP é o contrato entre os dois.

---

## 5. Escopo

O ABP define, e apenas define:

- O **modelo comportamental**: o vocabulário de intenções, estados, emoções, expressões, gestos e atenção que uma inteligência pode comunicar a um avatar (ABP-0008).
- O **modelo de sessão**: como uma relação entre inteligência e avatar nasce, evolui, se recupera e termina (ABP-0005).
- O **modelo de capacidades**: como um avatar declara o que sabe fazer e como as partes negociam um subconjunto comum (ABP-0006, ABP-0007).
- O **modelo de mensagens e eventos**: a estrutura lógica da comunicação em ambas as direções (ABP-0009, ABP-0011).
- Os **modelos transversais**: segurança, erros, extensões e versionamento (ABP-0012 a ABP-0015).
- As **exigências sobre transportes**: quais propriedades um meio de transporte deve oferecer para carregar o ABP (ABP-0010).

## 6. Não objetivos

Tão importante quanto o que o ABP resolve é o que ele deliberadamente **não** tenta resolver. Estão fora do escopo, de forma permanente ou até que RFCs futuras digam o contrário:

**Renderização e representação visual.** O ABP não define formatos de malha, rigs, blend shapes, esqueletos, materiais ou qualquer aspecto gráfico. Esse é o território de padrões como glTF/VRM e dos motores gráficos.

**Síntese e transporte de mídia.** O ABP não é um protocolo de streaming de áudio ou vídeo, nem define como voz é sintetizada. Ele pode referenciar e sincronizar-se com fluxos de mídia, mas não os carrega.

**Cognição e geração de conteúdo.** O ABP não define como a inteligência decide o que fazer. Prompting, raciocínio, memória e personalidade da LLM são responsabilidade da camada de inteligência.

**Animação de baixo nível.** O ABP comunica intenção comportamental ("cumprimente calorosamente"), não curvas de animação, quadros-chave ou coordenadas de ossos. A tradução de intenção em movimento é responsabilidade exclusiva do runtime.

**Identidade visual e autoria de avatares.** O protocolo não define como avatares são criados, distribuídos ou licenciados como ativos.

**Interface com o usuário final.** Captura de câmera, microfone, entrada de texto e demais interações humanas com o sistema estão fora do protocolo; o ABP começa quando existe uma intenção comportamental a comunicar.

Esses não objetivos protegem o princípio central do protocolo: **comunicar comportamento, não implementação** (formalizado em ABP-0002).

---

## 7. Público-alvo

O ABP é escrito para quatro audiências, com necessidades distintas:

- **Implementadores de runtime** — estúdios e empresas que constroem os ambientes onde avatares vivem (motores gráficos, players web, aplicações nativas) e precisam de uma especificação precisa do lado receptor do protocolo.
- **Desenvolvedores de inteligência** — equipes que integram LLMs e orquestradores e precisam saber exatamente que vocabulário comportamental podem emitir e o que esperar de volta.
- **Criadores de avatares** — autores de personagens que precisam declarar, via manifesto, as capacidades comportamentais de suas criações.
- **Arquitetos e decisores técnicos** — profissionais que avaliam a adoção do protocolo e precisam compreender seus limites, garantias e trajetória de evolução.

As RFCs foundational (0001–0004) servem a todas as audiências; as demais se dirigem primariamente a implementadores.

---

## 8. Benefícios em relação às soluções atuais

Comparado ao estado atual — APIs proprietárias, integrações ponto a ponto e acoplamento entre inteligência e representação — o ABP oferece:

**Desacoplamento comercial.** Fornecedores de avatares, de LLMs e de runtimes competem dentro de um mercado comum, em vez de aprisionar clientes em pilhas verticais.

**Redução do custo de integração de N×M para N+M.** Hoje, conectar N inteligências a M avatares exige N×M integrações. Com um protocolo comum, cada parte implementa o ABP uma única vez.

**Portabilidade de comportamento.** Um comportamento descrito em termos do ABP é um ativo reutilizável: a mesma direção comportamental funciona em avatares diferentes, com fidelidades diferentes, degradando graciosamente conforme as capacidades de cada um.

**Vocabulário comum para a indústria.** Termos hoje ambíguos (estado, expressão, intenção, gesto) ganham definição formal (ABP-0003), permitindo contratos, documentação e ferramentas interoperáveis.

**Segurança tratada como fundação.** Em vez de cada integração improvisar autenticação e limites de comando, o protocolo define um modelo de confiança comum (ABP-0012).

**Evolução sem ruptura.** Negociação de capacidades e versionamento disciplinado permitem que o ecossistema avance sem obrigar todos os participantes a atualizar simultaneamente.

---

## 9. Filosofia do protocolo

Cinco convicções orientam todas as decisões de design do ABP. Elas são detalhadas e tornadas normativas em ABP-0002; aqui, apresentam-se como filosofia.

**Comportamento é semântica, não execução.** O protocolo fala a língua da intenção ("demonstre atenção", "expresse hesitação"), nunca a língua da mecânica ("rotacione o osso X em 12 graus"). Um mesmo enunciado comportamental deve ser interpretável por avatares radicalmente diferentes.

**O avatar é soberano sobre sua manifestação.** A inteligência propõe; o runtime dispõe. Nenhuma mensagem do protocolo pode forçar um avatar a fazer algo fora de suas capacidades declaradas ou de suas políticas.

**Capacidades declaradas, nunca presumidas.** Nenhuma parte assume o que a outra suporta. Tudo que é opcional é negociado; tudo que é obrigatório é mínimo.

**A especificação precede a implementação.** O protocolo é definido em termos lógicos e conceituais antes de qualquer formato de serialização ou binding concreto, garantindo que decisões de longo prazo não sejam contaminadas por conveniências de curto prazo.

**Simplicidade no núcleo, riqueza nas extensões.** O núcleo do protocolo deve ser pequeno o suficiente para ser implementado por uma equipe pequena em tempo razoável. Toda sofisticação adicional vive no modelo de extensões (ABP-0013).

---

## 10. Estratégia de adoção

A adoção de um protocolo é um problema de coordenação, e o ABP o enfrenta em fases:

**Fase 1 — Especificação e arquitetura de referência.** Publicação das RFCs 0001–0016, culminando na arquitetura de referência (ABP-0016), que permite a qualquer equipe avaliar e planejar uma implementação sem ambiguidade.

**Fase 2 — Implementações de referência.** Desenvolvimento de ao menos um runtime de referência e um cliente de inteligência de referência, ambos abertos, que sirvam de prova de conformidade e material de estudo. (As implementações são artefatos separados das RFCs e não fazem parte da especificação.)

**Fase 3 — Suíte de conformidade.** Definição de critérios objetivos de conformidade, permitindo que implementações independentes se declarem compatíveis com uma versão do protocolo de forma verificável.

**Fase 4 — Ecossistema.** Registro público de extensões, catálogo de implementações compatíveis e processo aberto de evolução das RFCs, com governança que preserve a neutralidade do protocolo.

A estratégia privilegia profundidade antes de amplitude: é preferível um núcleo pequeno, estável e bem implementado a um protocolo extenso e fragmentado desde o início.

---

## 11. Visão comercial e de ecossistema

O ABP é um protocolo aberto e não é, em si, um produto. Seu valor comercial emerge do ecossistema que ele viabiliza:

- **Fornecedores de avatares** passam a vender ativos comportamentais compatíveis com qualquer runtime, ampliando seu mercado endereçável.
- **Fornecedores de runtime** competem em fidelidade, desempenho e plataforma, sem precisar convencer cada cliente a adotar uma API proprietária.
- **Fornecedores de inteligência** oferecem personalidades e orquestradores comportamentais como produtos portáveis.
- **Integradores e empresas** ganham liberdade de composição: escolhem a melhor inteligência, o melhor avatar e o melhor runtime de forma independente, com custo de troca reduzido.
- **Ferramentas e serviços** — editores de comportamento, analisadores de sessão, marketplaces de extensões, serviços de certificação de conformidade — encontram no protocolo um substrato comum sobre o qual construir.

A saúde do ecossistema depende de duas garantias que o protocolo assume como compromissos: o núcleo permanece aberto e neutro, e nenhuma extensão privada pode capturar ou fragmentar a semântica do núcleo (mecanismo formalizado em ABP-0013).

---

## 12. Relação com as demais RFCs

Este documento é intencionalmente não normativo em detalhes técnicos: ele define o *porquê* do protocolo. O *o quê* imutável é definido em ABP-0002 (Core Principles); o vocabulário em ABP-0003 (Terminology); e a estrutura em ABP-0004 (Architecture Overview). Em caso de aparente conflito entre esta RFC e qualquer RFC normativa subsequente, a RFC normativa prevalece — mas qualquer conflito real deve ser tratado como defeito de especificação e corrigido.

---

## 13. Critérios de sucesso

O ABP terá cumprido sua missão quando:

1. Existirem ao menos duas implementações independentes de runtime e duas de cliente de inteligência, interoperando sem integração sob medida.
2. Um avatar puder ser movido entre dois runtimes distintos preservando seu comportamento essencial, com degradação apenas nas capacidades não suportadas.
3. Uma versão nova do protocolo puder ser publicada sem quebrar nenhuma implementação conformante da versão anterior.
4. O vocabulário do ABP for usado pela indústria mesmo fora de implementações formais do protocolo — sinal de que ele resolveu o problema de linguagem comum.
