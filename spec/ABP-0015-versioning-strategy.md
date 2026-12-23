# ABP-0015 — Versioning Strategy

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002 (P6, P10, P11), ABP-0005, ABP-0006, ABP-0007, ABP-0013, ABP-0014
**Requerida por:** ABP-0016

---

## 1. Resumo

Este documento define como o ABP evolui sem quebrar o ecossistema: o esquema de versionamento, a definição precisa de compatibilidade e de mudança de ruptura, o ciclo formal de depreciação e o modelo de migração. Aplica-se a **quatro objetos versionáveis**: o protocolo (o conjunto de RFCs normativas), as Capabilities do núcleo, as Extensions e os Manifests. Todos seguem o mesmo esquema; diferem apenas no responsável pela publicação.

---

## 2. Esquema de versionamento

1. Todo objeto versionável adota **versionamento semântico em três componentes** — maior, menor, correção — com a semântica clássica:
   - **Maior:** incrementa quando há mudança de ruptura (Seção 4);
   - **Menor:** incrementa quando há adição compatível (novas mensagens, códigos, Capabilities, estados opcionais, seções de Manifest);
   - **Correção:** incrementa quando há esclarecimento ou correção sem alteração de semântica observável.
2. Versões publicadas são imutáveis (coerente com ABP-0013 §6.2 e ABP-0014 §8.1).
3. Estágios pré-estáveis (rascunhos, candidatas) PODEM existir sob marcação explícita e NÃO carregam nenhuma das garantias deste documento — nada anterior à primeira versão estável é compromisso.
4. Nenhuma implementação PODE inferir versão por heurística (P10): a versão é sempre declarada — no Manifest (suportadas), no handshake (negociada) e em toda mensagem (a negociada — ABP-0009 §5).

---

## 3. Compatibilidade

### 3.1 Definição

Uma versão B é **retrocompatível** com uma versão A (A < B, mesma maior) quando toda implementação conformante a A permanece correta operando contra uma implementação de B: mensagens válidas em A continuam válidas e com o mesmo significado; toda sequência observável prometida por A continua ocorrendo; elementos novos de B são ignoráveis por A com segurança (P6).

### 3.2 Regras dentro da mesma versão maior

Permitido (menor): adicionar tipos de mensagem, Events opcionais, códigos de erro, Capabilities, estados adicionais, seções tolerantes de Manifest e envelope; ampliar conjuntos de valores onde a regra do desconhecido se aplica.

Proibido (exigiria maior): remover ou renomear qualquer elemento; alterar semântica estabelecida; tornar obrigatório o que era opcional; estreitar o mínimo universal (ABP-0007 §4); enfraquecer garantia de ordenação, entrega, desfecho ou segurança; adicionar categorias de erro (ABP-0014 §8.2).

### 3.3 Negociação entre versões

No handshake, prevalece a **mais alta versão mutuamente suportada dentro de uma mesma maior** (regra já aplicada a Capabilities — ABP-0007 §5). Entre maiores distintas não há compatibilidade presumida: um par que só compartilhe maiores diferentes DEVE falhar o estabelecimento com Error de versão — falha honesta em vez de interoperabilidade fingida. Implementações DEVERIAM, durante períodos de transição do ecossistema, suportar simultaneamente a maior corrente e a anterior.

---

## 4. Mudanças de ruptura

1. Mudança de ruptura é toda alteração que viole a definição da Seção 3.1. Só PODE ocorrer em nova versão maior.
2. Toda ruptura DEVE ser: **justificada** (registrada com a razão pela qual o resultado é inalcançável de forma compatível), **enumerada** (lista exaustiva das incompatibilidades) e **acompanhada** de guia de migração (Seção 6).
3. Rupturas DEVERIAM ser raras e agrupadas: acumular necessidades e romper uma vez é preferível a romper frequentemente. A vitalidade do ecossistema (ABP-0001 §11) depende mais da estabilidade do que da velocidade.
4. Os princípios da ABP-0002 não são rompíveis por versão alguma (cláusula de imutabilidade — ABP-0002 §6): uma "ruptura" que os violasse não seria uma nova versão do ABP, e sim outro protocolo.

---

## 5. Depreciação

Ciclo formal de três estágios pelo qual todo elemento DEVE passar antes de remoção:

1. **Depreciado:** o elemento permanece plenamente funcional, mas está marcado — na especificação e, quando aplicável, no Manifest — com a versão em que foi depreciado, o sucessor recomendado e, quando conhecida, a maior em que será removido. Implementações novas NÃO DEVERIAM usá-lo; implementações existentes não precisam de mudança alguma.
2. **Janela de convivência:** o elemento depreciado e seu sucessor coexistem funcionais por, no mínimo, uma versão menor completa — nunca menos que o tempo razoável de um ciclo de atualização do ecossistema. Runtimes PODEM sinalizar o uso de elementos depreciados por Event opcional de aviso, sem jamais recusá-los por depreciação.
3. **Removido:** somente em versão maior subsequente. A partir dela, o uso do elemento produz o Error de versão/capacidade apropriado; a documentação da versão anterior permanece publicada e os Manifests históricos permanecem interpretáveis.

Depreciação aplica-se igualmente a códigos de erro (com regra de sucessão própria — ABP-0014 §8.3), Capabilities, estados, Events e Extensions (ABP-0013 §6.1).

---

## 6. Migração

Toda transição de versão maior DEVE ser acompanhada de um **guia de migração** publicado junto com a nova versão, contendo: a enumeração das rupturas (Seção 4.2) com o mapeamento elemento antigo → elemento novo; as mudanças de comportamento observável que exigem adaptação de raciocínio do Client; e a estratégia de convivência recomendada para operadores de ambos os lados.

Regras de convivência durante migrações:

1. Cada Session opera sob exatamente uma versão, congelada no handshake (ABP-0005 §2.5) — não existem Sessions de versão mista, e a migração de uma Session em curso não existe nesta versão do protocolo.
2. Runtimes e Clients multiversão (Seção 3.3) migram o tráfego naturalmente: Sessions novas nascem na versão nova; Sessions antigas terminam na antiga.
3. Manifests DEVERIAM declarar todas as maiores suportadas durante a transição, permitindo ao ecossistema medir a adoção e planejar o fim da convivência.

---

## 7. Governança da mudança

Toda alteração normativa — adição menor, ruptura maior, depreciação, promoção de Extension ao núcleo (ABP-0013 §7) — ocorre por revisão de RFC sob o processo de governança do protocolo (ABP-0001 §10), nunca por prática de implementação. Comportamento amplamente implementado mas não especificado não é norma: ou é proposto e incorporado por RFC, ou permanece extraprotocolar. Esta regra protege o que o versionamento existe para proteger — que a especificação, e somente ela, seja a fonte da verdade.
