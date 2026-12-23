# ABP-0010 — Transport Bindings

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002 (P3), ABP-0003, ABP-0005, ABP-0009
**Requerida por:** ABP-0012, ABP-0016

---

## 1. Resumo

Este documento define como o modelo lógico do ABP é carregado por meios de transporte concretos. Estabelece: (a) o contrato abstrato que todo binding DEVE satisfazer; (b) as considerações conceituais de mapeamento para os transportes previstos — HTTP, WebSocket, gRPC, Named Pipes e IPC local — e (c) as regras para bindings customizados. Em obediência ao princípio P3, nenhuma semântica do protocolo reside nesta camada: bindings carregam, não interpretam.

Esta RFC permanece no plano conceitual: as especificações operacionais completas de cada binding (endereçamento, enquadramento, detalhes de mecanismo) serão RFCs próprias e subordinadas ao contrato aqui definido.

---

## 2. O contrato abstrato de binding

Todo binding DEVE prover, ou compensar em sua especificação, as seguintes propriedades exigidas pelo modelo lógico:

1. **Bidirecionalidade lógica:** ambas as direções da Session devem fluir — nativamente ou por composição de canais.
2. **Efeito de entrega confiável e ordenada por direção** (ABP-0009 §7): nativo ou compensado (retransmissão, reordenação, detecção de lacuna).
3. **Integridade de mensagem:** fronteiras de mensagem preservadas; o binding define o enquadramento do modelo lógico sobre seu meio.
4. **Suporte à descoberta:** um mecanismo pelo qual o Client obtém o Manifest antes da Session (ABP-0006 §2.2).
5. **Suporte ao ciclo de vida:** meios de detectar perda de comunicação (alimentando o limiar de vitalidade — ABP-0005 §5) e de restabelecer canal para reconexão (ABP-0005 §6) preservando a identidade lógica da Session.
6. **Suporte à segurança:** compatibilidade com os requisitos de confidencialidade, autenticação e integridade da ABP-0012 — pelo próprio meio ou por camada adicional definida no binding.
7. **Neutralidade semântica:** o binding NÃO DEVE alterar, reordenar semanticamente, filtrar ou interpretar mensagens; NÃO DEVE expor às partes semântica própria do transporte como se fosse do protocolo.

Uma implementação de binding que satisfaça o contrato torna qualquer par Client–Runtime interoperável sobre aquele meio, sem alteração alguma nas camadas superiores.

---

## 3. Considerações por transporte

As subseções seguintes registram o mapeamento conceitual e os pontos de compensação de cada transporte previsto. São normativas quanto às obrigações de compensação; os detalhes de mecanismo pertencem às RFCs de binding específicas.

### 3.1 HTTP

Natureza: solicitação-resposta, unidirecional por iniciativa do cliente.
Mapeamento natural: descoberta de Manifest; fases de estabelecimento e negociação; Solicitações com Resposta síncrona.
Compensações obrigatórias: a direção Runtime → Client (Events) não existe nativamente — o binding DEVE definir um mecanismo de fluxo contínuo ou de busca com garantia de ordem e detecção de lacuna; a continuidade da Session sobre múltiplas trocas independentes DEVE ser mantida pela identidade lógica da Session, nunca por artefatos do transporte.
Adequação: cenários de baixa interatividade e integração simples; a latência do fluxo de Events tende a limitar a expressividade em tempo real.

### 3.2 WebSocket

Natureza: canal bidirecional persistente, ordenado e orientado a mensagens.
Mapeamento natural: praticamente direto — as duas direções da Session sobre um canal; enquadramento de mensagem nativo; queda do canal mapeia-se à suspensão (ABP-0005 §3.4).
Compensações: vitalidade lógica (o mecanismo do protocolo prevalece sobre o do transporte para fins de estado da Session); reconexão exige novo canal com reapresentação da identidade lógica.
Adequação: o binding de referência para interatividade em tempo real via web; DEVERIA ser o primeiro binding especificado operacionalmente.

### 3.3 gRPC

Natureza: fluxos bidirecionais multiplexados, tipados, com ordenação por fluxo.
Mapeamento natural: a Session como fluxo bidirecional; multiplexação nativa de múltiplas Sessions; metadados de canal a serviço do envelope.
Compensações: a tipagem do meio NÃO DEVE tornar-se acoplamento — o contrato de tipos do binding é derivado do modelo lógico, jamais o contrário; queda de fluxo mapeia-se à suspensão como no WebSocket.
Adequação: comunicação serviço-a-serviço de alta performance, orquestradores e infraestruturas internas.

### 3.4 Named Pipes

Natureza: canal local entre processos, mediado pelo sistema operacional, tipicamente confiável e ordenado.
Mapeamento natural: Session sobre canal duplex local; identidade do processo par como insumo de autenticação local (ABP-0012).
Compensações: enquadramento de mensagens sobre fluxo contínuo DEVE ser definido pelo binding; descoberta de Manifest exige convenção local de endereçamento.
Adequação: Runtime e Client coabitando a mesma máquina — por exemplo, motor gráfico e orquestrador locais.

### 3.5 IPC (mecanismos locais em geral)

Natureza: família heterogênea (memória compartilhada, filas locais, sockets de domínio).
Regra: cada mecanismo IPC concreto constitui um binding próprio que DEVE demonstrar o contrato da Seção 2 — nada é presumido pela mera localidade. A localidade PODE simplificar segurança (confiança do mesmo dispositivo) mas NÃO a dispensa: o modelo de confiança da ABP-0012 aplica-se integralmente.
Adequação: latência mínima em cenários embarcados e de alta frequência expressiva.

### 3.6 Transporte customizado

Qualquer meio pode carregar o ABP mediante binding que: (1) demonstre ponto a ponto o contrato da Seção 2, explicitando o que é nativo e o que é compensado; (2) especifique descoberta, enquadramento, vitalidade e reconexão; (3) declare seu tratamento de segurança perante a ABP-0012; (4) seja identificável por nome e versão para fins de documentação e conformidade. Bindings customizados NÃO alteram em nada as camadas superiores: uma implementação conformante sobre binding customizado é tão conformante quanto sobre binding previsto.

---

## 4. Regras transversais

1. **Equivalência semântica:** a mesma sequência lógica de mensagens DEVE produzir o mesmo comportamento de protocolo sob qualquer binding (P3, P8). Testes de conformidade DEVERIAM ser executáveis de forma independente de binding.
2. **Session atravessa bindings? Não nesta versão:** uma Session nasce e morre sob um único binding. Migração de Session entre bindings fica explicitamente fora desta versão do protocolo.
3. **Multiplexação:** um canal PODE carregar múltiplas Sessions se o binding definir separação inequívoca; Sessions multiplexadas permanecem integralmente independentes.
4. **Anúncio:** o Runtime DEVERIA anunciar, junto ao Manifest, os bindings pelos quais aceita Sessions.
