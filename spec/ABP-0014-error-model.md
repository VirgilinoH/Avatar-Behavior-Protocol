# ABP-0014 — Error Model

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0003, ABP-0005, ABP-0009, ABP-0012
**Requerida por:** ABP-0016

---

## 1. Resumo

Este documento padroniza os erros do ABP: sua estrutura lógica, taxonomia de categorias, modelo de códigos, severidade, semântica de recuperação e regras de compatibilidade. O objetivo é que toda falha seja **diagnóstica** (o receptor entende o que houve), **acionável** (sabe o que pode fazer a respeito) e **segura** (não ensina o ataque — ABP-0012 §9).

Errors são uma família de mensagem própria (ABP-0009 §2): vinculados a uma Solicitação (desfecho de falha) ou espontâneos (condição da Session), trafegando no fluxo ordenado com as garantias da ABP-0011 §5.

---

## 2. Estrutura lógica do Error

Todo Error porta, além do envelope:

- **Categoria** (Seção 3) — a natureza da falha;
- **Código** (Seção 4) — a condição específica, estável e documentada;
- **Severidade** (Seção 5) — o alcance do dano;
- **Recuperabilidade** (Seção 6) — a orientação de ação;
- **Correlação** — a Solicitação de origem, quando houver;
- **Descrição diagnóstica** — texto informativo para humanos, sem valor normativo; implementações NÃO DEVEM tomar decisões com base na descrição, apenas em categoria, código, severidade e recuperabilidade;
- **Detalhes estruturados** — elementos específicos do código (por exemplo, a enumeração de Capabilities exigidas ausentes — ABP-0007 §4), definidos pela RFC que define o código.

---

## 3. Categorias

A taxonomia do núcleo, exaustiva no primeiro nível (toda falha pertence a exatamente uma categoria):

1. **Protocolo** — a mensagem viola o modelo: malformação, família ou tipo desconhecido onde recusa é devida, envelope inválido, violação de ordenação (ABP-0009 §8).
2. **Versão** — incompatibilidade de versão de protocolo, Capability ou Extension (ABP-0005 §3.2.2; ABP-0007 §5).
3. **Sessão** — estado de Session inválido para a mensagem: sessão inexistente, terminada, janela de reconexão expirada, mensagem de operação fora de ACTIVE (ABP-0005).
4. **Negociação** — falha no estabelecimento do contrato: exigidas ausentes, dependência de Extension insatisfeita (ABP-0007 §4; ABP-0013 §5.3).
5. **Capacidade** — referência a funcionalidade fora do conjunto vigente: capability não negociada, estado não declarado, alvo de atenção inexistente (ABP-0007 §6).
6. **Política** — recusa por Policy: comportamento não permitido àquela identidade ou contexto (ABP-0012 §4).
7. **Limitação** — excesso sobre limites declarados: taxa, concorrência, custo (ABP-0012 §7).
8. **Segurança** — falha de autenticação, integridade, atribuição, frescor ou detecção de replay (ABP-0012); deliberadamente opaca em detalhes (Seção 7).
9. **Interna** — falha do receptor não atribuível ao emissor: incapacidade transitória ou defeito do Runtime/Client.

Nota de fronteira: a **recusa semântica de uma Intent** dentro do fluxo normal (Policy, conflito, estado incompatível) é primariamente um *desfecho* reportado por Event (ABP-0008 §3.2); as categorias 5–7 aplicam-se quando a mensagem sequer é admissível ao fluxo. A distinção preserva a separação entre desfecho formal e desfecho semântico (ABP-0009 §9).

---

## 4. Códigos

1. Cada categoria contém códigos — condições nomeadas, específicas, estáveis e documentadas na RFC que lhes dá origem. O catálogo numerado do núcleo será consolidado em anexo normativo quando da especificação operacional; esta RFC fixa as regras do sistema.
2. Códigos são imutáveis: uma vez publicados, seu significado nunca muda (Seção 8).
3. Extensions PODEM definir códigos apenas sob seu namespace e apenas dentro das categorias do núcleo — a taxonomia de primeiro nível é inextensível, garantindo que todo receptor saiba ao menos a natureza de qualquer falha.
4. Regra do desconhecido aplicada a erros: código desconhecido dentro de categoria conhecida → o receptor age pela categoria, severidade e recuperabilidade portadas pelo próprio Error. O Error é autossuficiente para a ação mínima correta.

---

## 5. Severidade

Três níveis, indicando o alcance do dano:

- **Mensagem** — apenas a mensagem correlacionada falhou; a Session permanece íntegra.
- **Sessão** — a Session está comprometida ou terminada (leva ou reporta TERMINATED — ABP-0005 §3.5).
- **Endpoint** — o Runtime (ou Client) está indisponível além desta Session; novas tentativas contra o mesmo endpoint tendem a falhar.

A severidade declara o raio da falha; a recuperabilidade, o que fazer dentro dele.

---

## 6. Recuperação

Toda condição de erro porta exatamente uma semântica de recuperação:

- **Repetível** — a mesma mensagem pode ser reapresentada (com nova identidade e, quando aplicável, mesma chave de idempotência — ABP-0009 §7.3), imediatamente ou após intervalo indicado. Típica de Limitação e Interna transitória.
- **Corrigível** — a reapresentação idêntica falhará; o emissor deve alterar algo (a mensagem, a negociação, a versão) antes de tentar de novo. Típica de Protocolo, Versão, Capacidade, Negociação.
- **Terminal no escopo** — não há ação do emissor que reverta a condição no escopo indicado pela severidade: encerrar/abandonar e, se fizer sentido, recomeçar do estágio anterior (nova Session, outro endpoint). Típica de Sessão, Política persistente e Segurança.

Regras: o receptor de um Error repetível com intervalo DEVERIA respeitá-lo (a reapresentação imediata insistente é tratável como excesso — categoria Limitação); um Error corrigível reapresentado sem alteração PODE ser respondido com o mesmo Error sem reprocessamento.

---

## 7. Erros e segurança

1. Errors NÃO DEVEM vazar informação que instrua ataque: a categoria Segurança reporta a falha sem detalhar qual verificação falhou (ABP-0012 §3.4); categorias de Política reportam a recusa sem expor a lógica interna da Policy (ABP-0006 §3.6).
2. Errors NÃO DEVEM expor estrutura interna do receptor (rastreamentos, componentes, versões de implementação) — diagnóstico interno pertence ao registro local, não à mensagem (P5).
3. A emissão de Errors é, ela própria, limitável: um Runtime sob ataque PODE reduzir a expressividade de seus Errors ao mínimo da estrutura obrigatória.

---

## 8. Compatibilidade do modelo de erros

O modelo de erros segue a ABP-0015 com regras próprias, pois erros são a interface de contingência — justamente a que não pode surpreender:

1. Códigos e categorias publicados são imutáveis em significado; correções de redação não alteram semântica.
2. Novas versões PODEM adicionar códigos (os receptores antigos agem pela categoria — Seção 4.4); NÃO PODEM adicionar categorias dentro da mesma versão maior.
3. Um código só é retirado por depreciação formal, e a condição que ele reportava DEVE passar a ser reportada por outro código documentado como sucessor.
4. A estrutura obrigatória do Error (Seção 2) só cresce de forma tolerante: receptores antigos DEVEM poder ignorar elementos novos (P6).
