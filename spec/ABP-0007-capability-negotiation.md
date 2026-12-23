# ABP-0007 — Capability Negotiation

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002, ABP-0003, ABP-0005, ABP-0006
**Requerida por:** ABP-0008, ABP-0009, ABP-0011, ABP-0013, ABP-0016

---

## 1. Resumo

Este documento define como Intelligence Client e Runtime determinam, no estabelecimento de cada Session, o conjunto exato de funcionalidades sob o qual a Session opera: a Capability Negotiation. A negociação transforma o cardápio declarado no Manifest (ABP-0006) em contrato vigente e congelado (ABP-0005 §2.5), garantindo que nenhuma das partes jamais opere sobre suposições (princípio da ABP-0001 §9: "capacidades declaradas, nunca presumidas").

---

## 2. Modelo conceitual

A negociação é uma interseção qualificada entre três conjuntos:

```
   OFERTA                REQUISITO/DESEJO           CONJUNTO VIGENTE
   (Runtime/Manifest)    (Client)                   (Session)

   Capabilities     ∩    exigidas (required)   =    exigidas presentes → prossegue
   declaradas            desejadas (desired)        exigidas ausentes  → falha
   + Extensions          + Extensions               desejadas presentes → incluídas
                                                    desejadas ausentes  → degradação
```

Papéis: o Runtime **oferece** (nunca mais do que o Manifest declara — ABP-0006 §2.4); o Client **requer e deseja**; o Runtime **decide e congela**, podendo ainda restringir a oferta por Policy para aquele Client específico. O resultado — o *conjunto vigente da Session* — é comunicado integralmente ao Client antes da entrada em ACTIVE.

---

## 3. Descoberta de capacidades

A descoberta ocorre em dois momentos, com papéis distintos:

1. **Pré-sessão (via Manifest):** o Client examina o Manifest para decidir *se* e *como* estabelecer a Session. É informativa e não vinculante.
2. **No handshake (via negociação):** a descoberta vinculante. O que o Runtime oferece aqui — já filtrado por Policies, disponibilidade e identidade do Client — é a única base válida para o conjunto vigente.

Consequência normativa: o Client NÃO DEVE tratar o Manifest como promessa operacional; DEVE tratar o resultado da negociação como tal.

---

## 4. Requisitos obrigatórios e opcionais

Na solicitação de negociação, o Client classifica cada funcionalidade pretendida:

- **Exigida (required):** sem ela, a Session não tem propósito para o Client. Se qualquer exigida estiver indisponível, a negociação DEVE falhar com Error que enumere as ausências, e a Session vai a TERMINATED — falha rápida e diagnóstica, em vez de operação degradada surda.
- **Desejada (desired):** enriquece, mas não condiciona. Ausências são simplesmente refletidas no conjunto vigente, sem falha.

Simetricamente, o núcleo do protocolo define o **mínimo universal** que todo Runtime conformante DEVE ofertar incondicionalmente: os quatro estados básicos (ABP-0005 §4.1), o ciclo de Intents com desfecho observável (ABP-0004 §4) e os Events obrigatórios (ABP-0011). O mínimo universal não é negociável — é o piso que torna qualquer par Client–Avatar minimamente interoperável.

---

## 5. Compatibilidade e versões

Cada Capability é negociada com sua versão (ABP-0006 §3.3). As regras de compatibilidade entre versões de Capability seguem a estratégia geral da ABP-0015: dentro da mesma versão maior, a oferta de versão superior satisfaz requisito de versão inferior; entre versões maiores distintas, não há compatibilidade presumida. Quando Client e Runtime suportam múltiplas versões em comum, DEVE prevalecer a mais alta mutuamente suportada.

---

## 6. Extensions na negociação

Extensions (ABP-0013) são negociadas pelo mesmo mecanismo, com três regras adicionais: (1) toda Extension é opcional por natureza — um Client PODE classificá-la como exigida para *seus* propósitos, mas o protocolo nunca a exige; (2) Extensions não negociadas são inexistentes na Session — mensagens que as referenciem DEVEM ser recusadas com Error de capacidade não negociada; (3) a negociação de uma Extension inclui a negociação de sua versão, sob as mesmas regras da Seção 5.

---

## 7. Fallback e degradação graciosa

Degradação graciosa (ABP-0003 §7) é o comportamento normativo diante de ausências não críticas, e opera em três níveis:

**Nível de negociação.** Ausência de funcionalidade desejada → o Client adapta seu plano ao conjunto vigente. É a degradação preferencial: explícita, antecipada, sem surpresas em operação.

**Nível de Intent.** Mesmo dentro do conjunto vigente, uma Intent específica pode exceder o que o Avatar consegue manifestar plenamente naquele momento. O Runtime PODE **adaptar** (manifestar de forma equivalente) ou **degradar** (manifestar versão reduzida), e DEVE sinalizar no Event de desfecho qual tratamento aplicou — o Client tem direito de saber que não obteve a manifestação plena.

**Nível de estado.** Estados adicionais declarados reduzem-se aos básicos para quem não os compreende, conforme a regra de degradação do próprio Manifest (ABP-0006 §3.4).

Regra transversal: degradar é sempre preferível a falhar, e falhar é sempre preferível a fingir. Um Runtime NÃO DEVE reportar como plenamente manifestada uma Intent que degradou.

---

## 8. Propriedades do resultado

O conjunto vigente da Session DEVE ser: **explícito** (comunicado por inteiro ao Client, sem elementos implícitos), **congelado** (imutável até o fim da Session — ABP-0005 §2.5), **simétrico em conhecimento** (ambas as partes possuem a mesma visão do que foi acordado) e **auditável** (referenciável pelos mecanismos de segurança da ABP-0012, de modo que nenhuma parte possa alegar contrato diverso do congelado).
