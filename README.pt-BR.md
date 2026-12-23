# Avatar Behavior Protocol

[![CI](https://github.com/VirgilinoH/Avatar-Behavior-Protocol/actions/workflows/ci.yml/badge.svg)](https://github.com/VirgilinoH/Avatar-Behavior-Protocol/actions/workflows/ci.yml)
[![Licença: Apache-2.0](https://img.shields.io/badge/código-Apache--2.0-blue.svg)](LICENSE)
[![Especificação: CC BY 4.0](https://img.shields.io/badge/especificação-CC%20BY%204.0-lightgrey.svg)](spec/LICENSE)

**English:** [README.md](README.md)

O **Avatar Behavior Protocol** é um protocolo aberto de comunicação que permite a um sistema
de inteligência artificial dizer a um avatar digital *como ele deve se comportar*: o estado
(ouvindo, pensando, falando), as emoções, os gestos e expressões, e para onde vai a atenção.

![Pingo, Lia e Zeca recebem os mesmos intents: o Pingo recusa o gesto, o Zeca acena](docs/img/demo.gif)

> **Status: rascunho.** O protocolo e o runtime de referência funcionam e são cobertos por
> testes unitários e por uma suíte de conformidade. Partes do desenho ainda não foram
> validadas. Veja [O que não é testado](#o-que-não-é-testado) antes de construir sobre ele.

## O problema

Hoje cada avatar com IA é ligado à mão. O modelo de linguagem produz texto, e alguém escreve
um código de cola que transforma esse texto em animações para um motor, um modelo e um avatar
específicos. Trocar qualquer uma dessas peças obriga a reescrever a cola.

Os editores de código tiveram o mesmo problema antes do Language Server Protocol: cada editor
precisava de uma integração própria para cada ferramenta de linguagem. O LSP separou os dois
lados com um protocolo comum. O ABP busca fazer o mesmo entre a *inteligência* (LLMs,
orquestradores, agentes) e os *avatares* (2D, 3D, robôs, totens).

## A ideia

1. **A IA diz O QUE expressar.** Por exemplo: "emoção `joy` com intensidade `strong`", "fazer o
   gesto `wave`", "passar para `speaking`". Isso é escrito no vocabulário do protocolo, não em
   nomes de animação.
2. **Cada avatar decide COMO.** O dono do avatar mapeia `joy` para o que o seu motor faz: um
   sorriso em um sprite 2D, um blend shape em um modelo 3D, um padrão de LED em um totem.
3. **As articulações ficam fora do protocolo.** O ABP nunca menciona ossos, ângulos ou quadros.
   Isso mantém o protocolo pequeno e permite que avatares muito diferentes implementem o mesmo
   contrato.

Toda intenção enviada a um avatar recebe um desfecho observável: `accepted`, `adapted`,
`degraded`, `refused` ou `expired`. Nada é descartado em silêncio. Durante o handshake, o avatar
também declara quais capacidades suporta, e o cliente nunca envia uma intenção fora do conjunto
negociado.

```mermaid
flowchart LR
    AI["Inteligência<br/>(LLM, agente, orquestrador)<br/><i>decide O QUE expressar</i>"]
    RT["Runtime ABP<br/>descoberta, sessões,<br/>negociação de capacidades"]
    A1["Pingo<br/>tier 1: emoção"]
    A2["Lia<br/>tier 2: + expressão, atenção"]
    A3["Zeca<br/>tier 3: + gestos"]

    AI -- "intenções: emoção, gesto,<br/>expressão, estado, atenção" --> RT
    RT -- "intent.outcome, eventos" --> AI
    RT -- "intenções validadas" --> A1
    RT -- "intenções validadas" --> A2
    RT -- "intenções validadas" --> A3
```

Uma sessão é curta e explícita:

```mermaid
sequenceDiagram
    participant C as Cliente (lado da IA)
    participant R as Runtime ABP
    C->>R: GET /.well-known/abp/avatars (descoberta)
    C->>R: WebSocket /abp/avatarId, subprotocolo abp.v1
    C->>R: control/hello (versões do protocolo)
    R-->>C: identificador da sessão
    C->>R: control/negotiate (capacidades exigidas e desejadas)
    R-->>C: vigentSet (o que este avatar concede)
    C->>R: intent (estado, emoção, episódio, atenção)
    R-->>C: response + evento intent.outcome
    C->>R: control/bye
```

## Início rápido

Requer Node.js 22 ou superior. Rode estes três comandos na raiz do repositório:

```bash
npm --prefix typescript/abp-reference ci
npm --prefix typescript/abp-reference run build
npm --prefix typescript/abp-reference start
```

Depois abra **http://localhost:8787**. Você verá o playground: a mesma intenção é enviada ao
Pingo, à Lia e ao Zeca, e cada um reage de acordo com o que negociou.

Verificações opcionais:

```bash
npm --prefix typescript/abp-reference run test:unit      # testes unitários, sem sockets
pip install ./python websockets                          # SDK Python e suíte de conformidade
python conformance/run_conformance.py --url http://localhost:8787   # 11 verificações, com o runtime rodando
python examples/python-client/hello_abp.py               # um turno curto de conversa em Python
```

## Conectando uma IA via MCP

O adaptador `abp-mcp` expõe um avatar como ferramentas para qualquer host compatível com MCP.
Ele fala stdio e se conecta ao runtime indicado por `ABP_URL` (padrão
`ws://127.0.0.1:8787/abp/aria`). As ferramentas são geradas a partir do que o avatar negociou,
então a IA só vê o vocabulário que o avatar realmente suporta.

Com o Claude Code:

```bash
claude mcp add abp -e ABP_URL=ws://127.0.0.1:8787/abp/aria -- node /CAMINHO/ABSOLUTO/avatar-behavior-protocol/typescript/abp-reference/dist/adapters/mcp.js
```

Outros hosts MCP recebem uma entrada JSON como esta
([`examples/mcp/mcp-config.example.json`](examples/mcp/mcp-config.example.json)):

```json
{
  "mcpServers": {
    "abp": {
      "command": "node",
      "args": ["/CAMINHO/ABSOLUTO/avatar-behavior-protocol/typescript/abp-reference/dist/adapters/mcp.js"],
      "env": { "ABP_URL": "ws://127.0.0.1:8787/abp/aria" }
    }
  }
}
```

Troque o caminho pela localização absoluta do seu clone e inicie o runtime antes
(`npm --prefix typescript/abp-reference start`). Para a Aria, as ferramentas são
`abp_capabilities`, `abp_emotion`, `abp_gesture`, `abp_expression`, `abp_attention` e
`abp_state`. Para o Bit (`ws://127.0.0.1:8787/abp/bit`) são `abp_capabilities`, `abp_emotion` e
`abp_state`. O [`examples/mcp/list-tools.mjs`](examples/mcp/list-tools.mjs) inicia o adaptador e
chama as ferramentas, uma forma rápida de ver a lista.

## Tags inline: a integração mais simples

Se o seu LLM já transmite texto em stream, você pode pedir que ele escreva tags no meio do texto
e deixar o runtime transformá-las em intenções conforme chegam:

```text
Oi! <wave> Que bom te ver hoje <joy:strong> de verdade. Quer saber mais? <nod>
```

- `<joy:strong>` é uma emoção com intensidade (`subtle`, `moderate` ou `strong`).
- `<wave>` é um gesto do repertório do avatar. Expressões usam a mesma sintaxe.
- Tags quebradas entre pedaços do stream continuam funcionando. Texto que não é tag do vocabulário
  negociado passa como texto comum, sem ser adivinhado.

Veja [`examples/inline-tags/inline-tags.mjs`](examples/inline-tags/inline-tags.mjs).

## Adicionando um avatar

Um avatar é descrito por um **manifesto**: identidade, capacidades e seus parâmetros (qualidades
emocionais, repertórios de gestos e expressões), estados e limites. O runtime de referência
publica os manifestos em `/.well-known/abp/avatars/<avatarId>`.

Para adicionar um ao runtime de referência:

1. Escreva um manifesto. Use o helper `playgroundManifest(...)` em
   [`typescript/abp-reference/src/runtime/manifest.ts`](typescript/abp-reference/src/runtime/manifest.ts)
   como ponto de partida e declare apenas as capacidades que o avatar realmente implementa.
2. Registre-o em [`typescript/abp-reference/src/runtime/server.ts`](typescript/abp-reference/src/runtime/server.ts).
3. Dê uma renderização. O playground carrega cada avatar listado na constante `AVATARS` de
   [`playground.js`](typescript/abp-reference/public/playground.js) a partir de
   `typescript/abp-reference/public/avatars/<avatarId>/avatar.svg`, e converte as intenções em
   poses e mudanças ali. Seu avatar pode usar qualquer motor: o protocolo só exige que o runtime
   encaminhe as intenções aceitas para o seu código.
4. Rode a suíte de conformidade contra o runtime. Um avatar novo não pode quebrar as 11
   verificações.

Cada avatar decide como uma qualidade aparece. Um `joy` em um sprite pode ser um sorriso; em um
robô pode ser uma cor de luz. Nada no manifesto descreve ossos ou ângulos.

## Mapa do repositório

| Caminho | O que é |
|---|---|
| `spec/` | A especificação do protocolo (ABP-0001 a ABP-0019, anexos, extensões, JSON Schemas). **Em português.** |
| `typescript/abp-reference/` | Runtime de referência (servidor WebSocket e HTTP), peças do SDK, adaptador MCP, parser de tags inline e as demos no navegador. |
| `python/` | `abp-client`, o SDK Python do cliente de inteligência. |
| `conformance/` | `run_conformance.py`, a suíte de conformidade com 11 verificações. |
| `demo/` | `demo_client.py` (passo a passo do protocolo) e `director/` (transforma frases em intenções; adaptador Jev opcional). |
| `examples/` | Clientes pequenos e executáveis: WebSocket puro, Python, tags inline, MCP. |
| `docs/` | Casos de uso, comparação com outros protocolos e imagens. |
| `.github/` | Workflow de CI e modelos de issue e de pull request. |

## O que não é testado

Os limites, sem rodeios:

- **Nenhuma sala LiveKit real.** `src/adapters/datachannel.ts` é testado com um transporte em
  memória, não com uma implantação do LiveKit.
- **Nenhuma avaliação de um LLM real.** O parser de tags inline e o director são testados com
  streams roteirizados. Nada mede o quão bem um modelo escolhe emoções ou gestos.
- **Nenhuma sincronia labial em GPU.** O adaptador TalkingHead é testado como mapeamento; o caminho
  de renderização com um modelo real não faz parte da suíte automatizada.
- **Runtime único.** Não há cluster, persistência nem terminação TLS. A demo roda em `ws://`
  localmente, e a especificação exige `wss://` em produção.
- **Implementações independentes.** A especificação está em status de rascunho. Ela foi exercitada
  por um runtime de referência e um cliente Python, não por implementações independentes escritas
  só a partir do texto.

## Roteiro

Ideias, não compromissos:

- **Extensão de linguagem corporal.** Mais suporte a gestos e expressões, coordenação de corpo
  inteiro e um resumo organizado do estado corporal para a LLM. As articulações continuariam fora
  do núcleo do protocolo.
- **Adaptadores para harnesses.** Adaptadores prontos para harnesses de agentes comuns e hosts MCP.
- **Exportação de vídeo.** Usar as mesmas intenções para dirigir animação ou geração de vídeo
  offline.
- **Mais transportes e bindings** além de WebSocket, com a mesma suíte de conformidade.

Os usos pretendidos estão em [docs/use-cases.md](docs/use-cases.md).

## Contribuindo, e um pedido

Este é um projeto aberto e precisa de gente. Se ele for útil para você:

- **Dê uma estrela no repositório** para que outras pessoas o encontrem.
- **Abra uma issue** com o avatar que você quer construir, um caso de uso seu ou uma seção da
  especificação que não ficou clara. Perguntas também são bem-vindas.
- **Envie um pull request.** Leia antes o [CONTRIBUTING.md](CONTRIBUTING.md); ele explica as
  verificações a rodar e a regra de especificação primeiro.

Bons pontos de partida para a primeira contribuição: traduzir a especificação para o inglês,
escrever um cliente em outra linguagem, adicionar um manifesto para um avatar novo e melhorar uma
demo no navegador.

A especificação está escrita em português. Traduções para outros idiomas são muito bem-vindas;
abra uma issue para combinarmos.

## Repositório e licenças

- Código (`typescript/`, `python/`, `conformance/`, `demo/`, `examples/`): [Apache License 2.0](LICENSE).
- Especificação (`spec/`): [Creative Commons Attribution 4.0](spec/LICENSE).
- Bibliotecas de terceiros carregadas pelas demos no navegador a partir de uma CDN, e suas licenças:
  [NOTICE](NOTICE).

Problemas de segurança: veja [SECURITY.md](SECURITY.md). Padrões da comunidade:
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
