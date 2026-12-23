# ABP-0019 — Capability Profiles (Tiers)

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0006, ABP-0007, ABP-0008
**Requerida por:** Implementações multi-avatar e suítes de conformidade

---

## 1. Resumo

Este documento define os **Perfis de Complexidade (Capability Profiles / Tiers)** do Avatar Behavior Protocol: conjuntos nominais e graduais de capacidades que classificam a expressividade de um Avatar — desde mascotes mínimos de olhos e boca até avatares espaciais 3D completos.

Perfis servem como atalho de catálogo, alinhamento de expectativa e critério de conformidade por faixa, **sem substituir nem alterar a negociação de capacidades (ABP-0007)**.

---

## 2. Motivação

Um protocolo que exigisse de todo avatar o suporte completo a gestos, atenção, expressões e corpo inteiro criaria uma barreira alta demais para mascotes simples, assistentes embarcados e protótipos leves. Ao mesmo tempo, um catálogo totalmente livre sem faixas definidas dificulta que Clients planejem degradação previsível e que implementadores meçam conformidade.

Os quatro perfis abaixo organizam essa progressão em degraus incrementais: cada tier herda as garantias do anterior.

---

## 3. Perfis Normativos

### 3.1 `tier-1-minimal` (Mascote / Mínimo)

Voltado a mascotes 2D simples, visores modulares (olhos + boca) e indicadores leves.

- **Estados obrigatórios:** os quatro estados básicos (`idle`, `listening`, `thinking`, `speaking` — ABP-0005 §4.1).
- **Capabilities exigidas:** `emotion` com ao menos 4 qualidades declaradas pertencentes ao vocabulário do núcleo (`abp-core-8`, ABP-0008 Anexo A) ou seu subconjunto mínimo recomendado (`neutral`, `joy`, `surprise`, `concern`).
- **Capabilities opcionais:** `expression`, `gesture` e `attention` NÃO são exigidas.

### 3.2 `tier-2-expressive` (Expressivo / Rosto Completo)

Voltado a bustos 2D/3D focados em diálogo e atendimento empático.

- **Herda:** tudo de `tier-1-minimal`.
- **Capabilities exigidas:**
  - `emotion` cobrindo integralmente as 8 qualidades de `abp-core-8` (ABP-0008 Anexo A);
  - `expression` (episódios faciais com repertório declarado no Manifest);
  - `attention` (ao menos os alvos `interlocutor` e `diffuse`).

### 3.3 `tier-3-gestural` (Gestual / Busto com Braços e Mãos)

Voltado a personagens 2D/Live2D ou 3D de meio corpo com linguagem corporal ativa.

- **Herda:** tudo de `tier-2-expressive`.
- **Capabilities exigidas:**
  - `gesture` (episódios gestuais com repertório declarado no Manifest e admissibilidade por estado definida em `states.episodeAdmissibility`).
- **Capabilities opcionais:** extensões emocionais declaradas no Manifest (ex.: `abp-core-8+aria-ext-8`) e composição/multi-beat durante `speaking`.

### 3.4 `tier-4-full` (Completo / Espacial 3D)

Voltado a avatares de corpo inteiro, runtimes VRM/Unity/Unreal e sincronização fina com áudio ou ambiente espacial.

- **Herda:** tudo de `tier-3-gestural`.
- **Capabilities adicionais:** capacidades de corpo inteiro, posicionamento espacial, controle de olhar contínuo ou sincronização de fala/lip-sync via **Extensions** formais registradas segundo a ABP-0013.

---

## 4. Declaração no Avatar Manifest

Um Avatar PODE declarar seu perfil no objeto `identity` do Manifest (ABP-0006 §3.1) por meio do campo opcional `profile`:

```json
{
  "identity": {
    "avatarId": "bit",
    "name": "Bit",
    "profile": "tier-1-minimal",
    "publisher": "abp-reference-project"
  }
}
```

Regras normativas:

1. **Leitura parcial segura (ABP-0006 §2.5):** Clients que desconheçam `identity.profile` DEVEM ignorá-lo sem erro.
2. **Consistência declarativa:** um Avatar que declare `profile` DEVE listar no Manifest todas as Capabilities e estados exigidos por aquele perfil.
3. **Soberania do `vigentSet`:** `profile` é um atalho informativo e de conformidade. A **verdade operacional** de uma Session continua sendo exclusivamente o `vigentSet` congelado no handshake (`control/negotiated`, ABP-0007). Um Client NUNCA DEVE presumir uma Capability apenas pelo nome do perfil sem lê-la no Manifest e negociá-la.

---

## 5. Degradação Graciosa entre Perfis

Uma mesma Intelligence Client DEVE operar com avatares de perfis distintos sem alterações em sua lógica central:

1. Ao negociar com `required: ["emotion"]` e `desired: ["expression", "gesture", "attention"]`, um Avatar `tier-3-gestural` concede todas as Capabilities desejadas, enquanto um Avatar `tier-1-minimal` concede apenas `emotion` (e seu subconjunto de qualidades).
2. O Client adapta seu planejamento (por exemplo, o vocabulário permitido no prompt ou na camada de decisão) ao `vigentSet` resultante.
3. Caso o Client ainda emita um Intent de Capability não concedida ou qualidade emocional não declarada pelo Avatar, o Runtime DEVE recusar observavelmente com `intent.outcome` (`outcome: "refused"`, `refusalCategory: "capability"` — ABP-0008 §3.2), jamais descartando em silêncio.
