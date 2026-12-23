# ABP-0016 — Reference Architecture

**Status:** Draft
**Categoria:** Consolidação — Normativa por referência
**Requer:** ABP-0001 a ABP-0015
**Requerida por:** —

---

## 1. Resumo

Este documento consolida as quinze RFCs anteriores em uma arquitetura de referência: a visão integrada que uma equipe precisa para planejar e construir um Runtime ou um Intelligence Client conformes. Ele não introduz normas novas — toda exigência aqui referida tem sua fonte em outra RFC, sempre citada. Contém: o diagrama completo, o cenário de referência fim a fim (walkthrough conceitual, conforme a decisão de escopo desta fase: narrativa, não código), o mapa de responsabilidades por componente, boas práticas e padrões recomendados, e a verificação final contra os princípios.

---

## 2. Diagrama consolidado

```
                        ECOSSISTEMA (ABP-0001 §11, ABP-0013 §6)
        Registro de Extensions · Guias de migração · Suíte de conformidade
                                     │ informa
┌────────────────────────────────────▼───────────────────────────────────────┐
│                              UMA SESSION (ABP-0005)                        │
│                                                                            │
│  INTELLIGENCE CLIENT                              RUNTIME                  │
│  ┌──────────────────────┐                 ┌─────────────────────────────┐  │
│  │ Camada cognitiva     │                 │ Endpoint de protocolo       │  │
│  │ (extraprotocolar)    │                 │  · validação de borda       │  │
│  │        │             │                 │    (0009 §8, 0014)          │  │
│  │        ▼             │                 │  · autenticação (0012 §3)   │  │
│  │ Emissor de Intents   │                 │        │                    │  │
│  │ (0008 §3)            │    Intents      │        ▼                    │  │
│  │        │             │ ══════════════► │ Decisor comportamental      │  │
│  │        ▼             │                 │  · Policies (0012 §4)       │  │
│  │ Visão derivada       │                 │  · governo (0008 §8)        │  │
│  │ da Session           │ ◄══════════════ │  · desfechos (0008 §3.2)    │  │
│  │ (0004 §5)            │  Events/Errors  │        │                    │  │
│  │        ▲             │  (0011, 0014)   │        ▼                    │  │
│  │        │             │                 │ Estado autoritativo         │  │
│  │ Correlação causal    │                 │  States·Emotion·episódios   │  │
│  │ (0011 §2)            │                 │  (0005 §4, 0008)            │  │
│  └──────────────────────┘                 │        │                    │  │
│                                           │        ▼                    │  │
│     contrato congelado (0007 §8)          │ Intérprete de manifestação  │  │
│     versão negociada (0015 §3.3)          │ (extraprotocolar: motor,    │  │
│                                           │  animação, síntese)         │  │
│                                           └─────────────────────────────┘  │
│                                             Manifest do Avatar (0006)      │
└────────────────────────────────────────────────────────────────────────────┘
                                     │ carregada por
                    ┌────────────────▼────────────────┐
                    │  BINDING DE TRANSPORTE (0010)   │
                    │  contrato abstrato §2 satisfeito │
                    └─────────────────────────────────┘
        Segurança (0012) e Versionamento (0015): transversais a tudo
```

---

## 3. Cenário de referência (walkthrough conceitual)

Narrativa fim a fim de uma interação típica — um usuário conversa com um avatar de atendimento na web — com cada passo ancorado em sua RFC. Este cenário é informativo; a norma está nas fontes citadas.

**Descoberta.** O Client obtém o Manifest do avatar pelo mecanismo de descoberta do binding WebSocket (0010 §3.2), verifica sua integridade e atribuição ao publicador (0006 §2.3; 0012 §5.2) e constata: quatro estados básicos mais um estado adicional "demonstrating" com redução declarada para "speaking" (0006 §3.4); Capabilities de Expressions e Gestures; uma Extension pública de paleta emocional rica (0013 §4); janela de reconexão publicada (0006 §3.6).

**Estabelecimento e negociação.** O Client solicita a Session; as partes se autenticam mutuamente (0012 §3.1); acordam a mais alta versão comum do protocolo (0015 §3.3). O Client classifica Expressions como exigidas e a paleta emocional como desejada (0007 §4). O Runtime, aplicando Policy àquela identidade, oferta tudo exceto um subconjunto de Gestures (0012 §4.2). O conjunto vigente é congelado e comunicado (0007 §8); o Event de inicialização concluída informa estado inicial *idle* (0011 §3.1). A Session entra em ACTIVE (0005 §3.3).

**Operação — turno de conversa.** O usuário fala (captura extraprotocolar — 0001 §6). O Client emite Intent de transição para *listening* com prioridade normal (0008 §3.1); recebe a Resposta formal de recepção (0009 §2) e, em seguida, o Event de desfecho *aceita* e o Event de transição idle → listening com causa "direção do Client" (0011 §3.5–3.6). Ao fim da fala do usuário, o Client emite Intent para *thinking* — cobrindo com honestidade comportamental a latência da sua camada cognitiva (0005 §4.1) — e, pronto para responder, compõe: transição para *speaking*, ajuste modulatório de Emotion (qualidade da paleta estendida, negociada — 0013 §5.1) e uma Expression de acolhimento com janela de validade curta (0008 §9).

**Um conflito.** No meio da resposta, o Client emite um Gesture ilustrativo; o Runtime detecta que ele não é componível com a Expression sustentada em curso (0008 §8.3.1), aplica precedência — mesma prioridade, decide a ordem de chegada (0008 §8.1.4) — e reporta: Gesture *degradada* para uma forma reduzida componível, com a indicação do tratamento aplicado (0007 §7; 0011 §3.6). O Client sabe exatamente o que o usuário está vendo.

**Uma queda.** A conexão cai. O binding detecta; a Session vai a SUSPENDED (0005 §3.4); o Runtime leva o avatar graciosamente a *idle* por autonomia declarada, enfileirando os Events conforme sua política de retenção. O Client reconecta dentro da janela, apresentando a credencial de titularidade da Session (0012 §3.3); recebe o Event de retomada com o resumo de ressincronização — estado corrente, desfecho da Intent que estava em voo, continuidade de Events confirmada pelo marcador de ordenação (0005 §6.2; 0009 §7.1). A Intent de desfecho desconhecido é reapresentada com a mesma chave de idempotência; o Runtime devolve o desfecho original, sem duplicação (0009 §7.3).

**Encerramento.** A conversa termina. O Client solicita encerramento gracioso; o Runtime conclui o episódio em curso, manifesta a despedida declarada como Capability, emite o Event final com motivo e a Session vai a TERMINATED (0005 §7). O material de auditoria — identidades, correlações, contrato congelado — permite reconstruir tudo o que foi pedido e decidido (0012 §5.4).

---

## 4. Mapa de componentes e responsabilidades

Consolidação do que cada componente de uma implementação precisa cobrir, com as fontes normativas:

**Runtime — componentes lógicos mínimos.** Endpoint com validação de borda (0009 §8; 0014); autenticador e verificador de integridade (0012 §§3, 5); negociador (0007); registro de Sessions com estados e limiares (0005); decisor comportamental — Policies, governo, desfechos (0008 §§3, 8; 0012 §4); estado autoritativo das quatro camadas comportamentais (0008 §2); emissor de Events com fluxo ordenado e coerência causal (0011 §5); gerador de Errors autossuficientes (0014 §4.4); publicador de Manifest (0006); intérprete de manifestação (extraprotocolar, isolado — 0012 §8.2).

**Client — componentes lógicos mínimos.** Descoberta e verificação de Manifest (0006; 0012 §5.2); negociador com classificação exigido/desejado (0007 §4); emissor de Intents com envelope completo, prioridade e janelas (0008 §3; 0009 §3); visão derivada reconstruída exclusivamente de Manifest + Events (0004 §5), com correlação causal (0011 §2) e detecção de lacuna (0009 §7.1); reapresentação idempotente (0009 §7.3); tratamento de Errors por categoria/severidade/recuperabilidade (0014 §§5–6); tolerância ao desconhecido em tudo (P6; 0009 §8; 0011 §8).

---

## 5. Boas práticas e padrões recomendados

Recomendações destiladas das RFCs (nível DEVERIA, salvo onde a fonte já obriga):

1. **Comece pelo mínimo universal** (0007 §4) e cresça por Capabilities: um Runtime com só os quatro estados e desfechos corretos já é um cidadão pleno do ecossistema.
2. **WebSocket primeiro** (0010 §3.2) para interatividade; HTTP para integrações simples; locais (pipes/IPC) quando Client e Runtime coabitam.
3. **Falhe rápido na negociação, degrade tarde na operação** (0007 §§4, 7): exigidas ausentes derrubam o estabelecimento; ausências operacionais degradam com sinalização honesta — degradar > falhar > fingir.
4. **Trate o Event de desfecho como a única verdade sobre uma Intent** (0008 §3.2; 0009 §9): o Client que assume manifestação a partir da Resposta formal está raciocinando errado por construção.
5. **Projete a autonomia como preenchimento, nunca como disputa** (0008 §8.1.3): idle vivo, decaimentos declarados, retorno gracioso — tudo declarado no Manifest e reportado com causa-fonte.
6. **Menor privilégio dos dois lados** (0012 §4): oferte por identidade; requeira só o que usará.
7. **Extensions: privada → pública → núcleo** (0013 §4): inove no seu namespace, registre quando maduro, proponha ao núcleo quando universal.
8. **Multiversão nas transições** (0015 §3.3): suporte a maior corrente e a anterior; deixe as Sessions antigas morrerem na versão antiga.
9. **Auditabilidade desde o primeiro dia** (0012 §5.4): correlações e contratos congelados custam pouco na origem e valem tudo no incidente.
10. **Teste a conformidade independentemente do binding** (0010 §4.1): a mesma bateria lógica sob cada transporte suportado.

---

## 6. Verificação final contra os princípios (ABP-0002)

- **P1/P2/P3 (independências):** nenhuma RFC referencia interno de LLM, motor ou transporte; bindings satisfazem contrato abstrato (0010 §2); o walkthrough funciona idêntico com qualquer inteligência e qualquer manifestação. ✔
- **P4 (comportamento, não execução):** todo o vocabulário é semântico (0008); a soberania do avatar atravessa negociação, Policies e desfechos. ✔
- **P5 (protocolo ≠ implementação):** componentes internos são extraprotocolares (0004 §3.2); nenhuma RFC contém código ou serialização. ✔
- **P6/P7 (futuro e extensão):** regra do desconhecido em mensagens, Events e erros (0009 §8; 0011 §8; 0014 §4.4); Extensions por namespace+negociação+registro (0013). ✔
- **P8 (determinismo do protocolo):** estado discreto exclusivo, cadeia íntegra de transições, desfechos únicos (0005 §4; 0011 §5.3; 0008 §3.2). ✔
- **P9 (segurança no núcleo):** confiança zero, autenticação obrigatória, replay protection, contenção, isolamento (0012); precedência máxima na hierarquia (0002 §5). ✔
- **P10/P11 (versão e retrocompatibilidade):** versão declarada em tudo, negociada e congelada; semver com depreciação formal e migração guiada (0015). ✔

---

## 7. O que vem depois desta fase

Com as dezesseis RFCs conceituais estabelecidas, os próximos artefatos — fora do escopo desta fase e sinalizados ao longo do conjunto — são: a RFC de *wire format* (serialização do modelo lógico — 0009 §1); as RFCs operacionais de binding, começando por WebSocket (0010 §3.2); a tabela normativa do vocabulário emocional mínimo (0008 §5.1); o catálogo numerado de códigos de erro (0014 §4.1); a convenção operacional de namespaces e o registro de Extensions (0013 §§3, 6); a suíte de conformidade (0001 §10, fase 3); e as implementações de referência (0001 §10, fase 2).
