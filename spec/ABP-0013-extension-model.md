# ABP-0013 — Extension Model

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002 (P7), ABP-0003, ABP-0006, ABP-0007, ABP-0012
**Requerida por:** ABP-0015, ABP-0016

---

## 1. Resumo

Este documento define o modelo de Extensions do ABP: como terceiros adicionam funcionalidades — Capabilities, Intents, Events, estados, metadados — sem alterar o núcleo, sem quebrar interoperabilidade e sem fragmentar a semântica comum. O modelo equilibra dois interesses em tensão: a liberdade de inovar (empresas precisam diferenciar-se) e a integridade do comum (o núcleo não pode ser capturado). O instrumento desse equilíbrio é o trio **namespace + negociação + registro**.

---

## 2. Definição e alcance

Uma Extension (ABP-0003 §6.2) é um conjunto nomeado, versionado e publicado sob namespace próprio de adições ao protocolo. Uma Extension PODE introduzir: novas Capabilities e seus episódios; novos tipos de Intent e de Event; novos estados comportamentais (com regra de redução aos básicos — ABP-0006 §3.4); vocabulários modulatórios ricos (paletas emocionais, repertórios de atenção — ABP-0008 §5.1); metadados de Manifest; e referências de alinhamento com fluxos externos (ABP-0011 §6.2).

Uma Extension NÃO PODE, sob nenhuma forma (limites derivados de P7 e P9):

1. Redefinir, restringir ou alterar a semântica de qualquer elemento do núcleo ou de outra Extension;
2. Tornar-se requisito para a operação básica de uma Session (o mínimo universal da ABP-0007 §4 é inextensível para baixo);
3. Contornar Policies, o modelo de confiança ou qualquer garantia da ABP-0012 (ABP-0012 §8.3);
4. Introduzir semântica de execução mecânica, violando P4 — os princípios da ABP-0002 vinculam Extensions integralmente;
5. Atribuir significado a elementos fora de seu namespace.

---

## 3. Namespaces

1. Todo identificador introduzido por uma Extension DEVE ser qualificado pelo namespace da Extension. O núcleo ocupa o namespace reservado do protocolo; nenhum outro publicador PODE usá-lo.
2. Namespaces DEVEM ser globalmente atribuíveis ao seu publicador — a convenção concreta de formação (por exemplo, ancorada em identidade de domínio) será fixada quando da especificação operacional, mas a propriedade exigida é esta: dois publicadores independentes não podem colidir, e todo namespace aponta para um responsável identificável, vinculável ao modelo de identidade da ABP-0012 §2.2.
3. Colisão semântica é impossível por construção: o mesmo nome sob namespaces distintos são coisas distintas.

---

## 4. Extensions privadas e públicas

**Privadas.** Publicadas sob namespace do fornecedor, sem registro público. Uso legítimo: funcionalidades internas, integrações verticais, experimentação. Regras plenas de namespace, negociação e conformidade aos limites da Seção 2 aplicam-se; a única diferença é a ausência de registro. Uma Extension privada interopera apenas entre partes que a conheçam por acordo próprio.

**Públicas.** Registradas no registro de Extensions (Seção 6), com especificação publicada. Uso legítimo: funcionalidades que aspiram a interoperabilidade ampla. O registro confere descoberta, unicidade documentada e elegibilidade ao caminho de padronização (Seção 7).

A trajetória natural — e recomendada — é privada → pública → (eventualmente) núcleo: inove privadamente, publique quando maduro, padronize quando universal.

---

## 5. Negociação e ciclo de vida na Session

1. Toda Extension DEVE ser declarada no Manifest (ABP-0006 §3.7) e negociada explicitamente (ABP-0007 §6). Extension não negociada é inexistente na Session; mensagens que a referenciem são recusadas com Error de capacidade não negociada.
2. Extensions são versionadas segundo a ABP-0015, com as mesmas regras de compatibilidade das Capabilities (ABP-0007 §5).
3. Extensions PODEM declarar dependência de outras Extensions; a negociação DEVE resolver o fecho de dependências ou falhar a Extension dependente (nunca a Session, salvo se o Client a classificou como exigida).
4. A regra do desconhecido (P6; ABP-0009 §8; ABP-0011 §8) garante que artefatos de Extensions ignoradas atravessem implementações que não as conhecem sem causar dano.

---

## 6. Registro de Extensions

O registro público é a infraestrutura de descoberta e não-fragmentação do ecossistema (ABP-0001 §11). Propriedades exigidas:

1. **Conteúdo:** para cada Extension pública — namespace, versões, publicador identificado, especificação completa, estado (ativa, depreciada, retirada, promovida ao núcleo).
2. **Unicidade e permanência:** entradas registradas não são reatribuídas; versões publicadas são imutáveis; a retirada preserva o histórico (Manifests antigos continuam interpretáveis).
3. **Neutralidade:** o registro não julga mérito comercial; verifica conformidade formal (limites da Seção 2, unicidade de namespace, completude da especificação).
4. **Governança:** as regras operacionais do registro (processo de submissão, revisão, disputa) pertencem à governança do protocolo (ABP-0001 §10, fase 4) e serão objeto de documento próprio; esta RFC fixa as propriedades que qualquer governança DEVE preservar.

---

## 7. Relação com a evolução do núcleo

Extensions são o laboratório do protocolo: o mecanismo preferencial para propor o que um dia pode ser núcleo. A promoção de uma Extension pública ao núcleo segue o processo de revisão de RFCs e as regras da ABP-0015, e DEVE preservar compatibilidade: a forma sob namespace permanece válida durante o ciclo de depreciação, com equivalência declarada à forma promovida. Inversamente, o núcleo NUNCA absorve semântica de Extension sem processo — a existência de uma Extension popular não cria direito adquirido sobre o vocabulário comum.
