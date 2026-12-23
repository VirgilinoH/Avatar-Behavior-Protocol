# Avatar Behavior Protocol

[![CI](https://github.com/VirgilinoH/Avatar-Behavior-Protocol/actions/workflows/ci.yml/badge.svg)](https://github.com/VirgilinoH/Avatar-Behavior-Protocol/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/code-Apache--2.0-blue.svg)](LICENSE)
[![Spec: CC BY 4.0](https://img.shields.io/badge/spec-CC%20BY%204.0-lightgrey.svg)](spec/LICENSE)

**Português:** [README.pt-BR.md](README.pt-BR.md)

The **Avatar Behavior Protocol** is an open wire protocol that lets an AI system tell a
digital avatar *how it should behave*: its state (listening, thinking, speaking), its
emotions, its gestures and expressions, and where its attention goes.

![Pingo, Lia and Zeca receive the same intents: Pingo refuses the gesture, Zeca waves](docs/img/demo.gif)

> **Status: draft.** The protocol and the reference runtime work and are covered by unit
> tests and a conformance suite. Parts of the design are not validated yet. See
> [What is not tested](#what-is-not-tested) before building on it.

## The problem

Today every AI avatar is wired by hand. The language model produces text, and someone
writes glue code that maps the text to animations for one specific engine, one specific
model and one specific avatar. Changing any of those pieces means rewriting the glue.

Editors had the same problem before the Language Server Protocol: each editor needed its
own integration for each language tool. LSP separated the two sides with a common
protocol. ABP aims to do the same between *intelligence* (LLMs, orchestrators, agents) and
*avatars* (2D, 3D, robots, kiosks).

## The idea

1. **The AI says WHAT to express.** For example: "emotion `joy` at `strong` intensity", "play
   the gesture `wave`", "switch to `speaking`". This is written in the protocol's own
   vocabulary, not in animation names.
2. **Each avatar decides HOW.** The avatar owner maps `joy` to whatever their engine does:
   a smile in a 2D sprite, a blend shape on a 3D model, a LED pattern on a kiosk.
3. **Joints stay out of the protocol.** ABP never mentions bones, angles or frames. That
   keeps the protocol small and lets very different avatars implement the same contract.

Every intent sent to an avatar gets an observable outcome: `accepted`, `adapted`,
`degraded`, `refused` or `expired`. Nothing is dropped silently. The avatar also declares,
during a handshake, which capabilities it supports, and the client never sends an intent
outside the negotiated set.

```mermaid
flowchart LR
    AI["Intelligence<br/>(LLM, agent, orchestrator)<br/><i>decides WHAT to express</i>"]
    RT["ABP runtime<br/>discovery, sessions,<br/>capability negotiation"]
    A1["Pingo<br/>tier 1: emotion"]
    A2["Lia<br/>tier 2: + expression, attention"]
    A3["Zeca<br/>tier 3: + gestures"]

    AI -- "intents: emotion, gesture,<br/>expression, state, attention" --> RT
    RT -- "intent.outcome, events" --> AI
    RT -- "validated intents" --> A1
    RT -- "validated intents" --> A2
    RT -- "validated intents" --> A3
```

A session is short and explicit:

```mermaid
sequenceDiagram
    participant C as Client (AI side)
    participant R as ABP runtime
    C->>R: GET /.well-known/abp/avatars (discovery)
    C->>R: WebSocket /abp/avatarId, subprotocol abp.v1
    C->>R: control/hello (protocol versions)
    R-->>C: session id
    C->>R: control/negotiate (required, desired capabilities)
    R-->>C: vigentSet (what this avatar grants)
    C->>R: intent (state, emotion, episode, attention)
    R-->>C: response + event intent.outcome
    C->>R: control/bye
```

## Quickstart

Requires Node.js 22 or newer. Run these three commands from the repository root:

```bash
npm --prefix typescript/abp-reference ci
npm --prefix typescript/abp-reference run build
npm --prefix typescript/abp-reference start
```

Then open **http://localhost:8787**. You get the playground: the same intent is sent to
Pingo, Lia and Zeca, and each one reacts according to what it negotiated.

Optional checks:

```bash
npm --prefix typescript/abp-reference run test:unit      # unit tests, no sockets
pip install ./python websockets                          # Python SDK and conformance suite
python conformance/run_conformance.py --url http://localhost:8787   # 11 checks, needs the runtime running
python examples/python-client/hello_abp.py               # a short Python conversation turn
```

## Connecting an AI through MCP

The `abp-mcp` adapter exposes one avatar as tools for any MCP-capable host. It speaks
stdio and connects to a runtime given by `ABP_URL` (default `ws://127.0.0.1:8787/abp/aria`).
The tools are generated from what the avatar negotiated, so an AI only sees the
vocabulary the avatar actually supports.

With Claude Code:

```bash
claude mcp add abp -e ABP_URL=ws://127.0.0.1:8787/abp/aria -- node /ABSOLUTE/PATH/TO/avatar-behavior-protocol/typescript/abp-reference/dist/adapters/mcp.js
```

Any other MCP host takes a JSON entry like this one
([`examples/mcp/mcp-config.example.json`](examples/mcp/mcp-config.example.json)):

```json
{
  "mcpServers": {
    "abp": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/avatar-behavior-protocol/typescript/abp-reference/dist/adapters/mcp.js"],
      "env": { "ABP_URL": "ws://127.0.0.1:8787/abp/aria" }
    }
  }
}
```

Replace the path with the absolute location of your clone, and start the runtime first
(`npm --prefix typescript/abp-reference start`). For Aria the tools are `abp_capabilities`,
`abp_emotion`, `abp_gesture`, `abp_expression`, `abp_attention` and `abp_state`. For Bit
(`ws://127.0.0.1:8787/abp/bit`) they are `abp_capabilities`, `abp_emotion` and `abp_state`.
[`examples/mcp/list-tools.mjs`](examples/mcp/list-tools.mjs) runs the adapter and calls it,
which is a quick way to see the tool list.

## Inline tags: the simplest integration

If your LLM already streams text, you can ask it to write tags inline and let the runtime
turn them into intents as they arrive:

```text
Oi! <wave> Que bom te ver hoje <joy:strong> de verdade. Quer saber mais? <nod>
```

- `<joy:strong>` is an emotion with an intensity (`subtle`, `moderate` or `strong`).
- `<wave>` is a gesture from the avatar's repertoire. Expressions use the same syntax.
- Tags split across stream chunks still work. Text that is not a tag of the negotiated
  vocabulary is passed through as plain text, so nothing is guessed.

See [`examples/inline-tags/inline-tags.mjs`](examples/inline-tags/inline-tags.mjs).

## Adding an avatar

An avatar is described by a **manifest**: its identity, its capabilities and their
parameters (emotion qualities, gesture and expression repertoires), its states and its
limits. The reference runtime serves manifests from `/.well-known/abp/avatars/<avatarId>`.

To add one to the reference runtime:

1. Write a manifest. Use the `playgroundManifest(...)` helper in
   [`typescript/abp-reference/src/runtime/manifest.ts`](typescript/abp-reference/src/runtime/manifest.ts)
   as a starting point, and declare only the capabilities your avatar really implements.
2. Register it in [`typescript/abp-reference/src/runtime/server.ts`](typescript/abp-reference/src/runtime/server.ts).
3. Give it a rendering. The playground loads each avatar listed in the `AVATARS` constant of
   [`playground.js`](typescript/abp-reference/public/playground.js) from
   `typescript/abp-reference/public/avatars/<avatarId>/avatar.svg`, and maps intents to
   poses and changes there. Your avatar can use any engine: the protocol only needs the
   runtime to forward accepted intents to your code.
4. Run the conformance suite against the runtime. A new avatar must not break the 11 checks.

Each avatar decides how a quality looks. A `joy` on a sprite can be a smile; on a robot it
can be a light colour. Nothing in the manifest describes bones or angles.

## Repository map

| Path | What it is |
|---|---|
| `spec/` | The protocol specification (ABP-0001 to ABP-0019, annexes, extensions, JSON Schemas). **In Portuguese.** |
| `typescript/abp-reference/` | Reference runtime (WebSocket and HTTP server), SDK pieces, MCP adapter, inline-tag parser and the browser demos. |
| `python/` | `abp-client`, the Python Intelligence Client SDK. |
| `conformance/` | `run_conformance.py`, the 11-check conformance suite. |
| `demo/` | `demo_client.py` (protocol walkthrough) and `director/` (maps sentences to intents; optional Jev adapter). |
| `examples/` | Small runnable clients: plain WebSocket, Python, inline tags, MCP. |
| `docs/` | Use cases, a comparison with other protocols and images. |
| `.github/` | CI workflow, issue and pull request templates. |

## What is not tested

Being honest about the gaps:

- **No real LiveKit room.** `src/adapters/datachannel.ts` is tested against an in-memory
  transport, not against a LiveKit deployment.
- **No evaluation of a real LLM.** The inline parser and the director are tested with
  scripted streams. Nothing measures how well a model chooses emotions or gestures.
- **No lip sync on a GPU.** The TalkingHead adapter is tested as a mapping; the rendering
  path with a real model is not part of the automated suite.
- **Single runtime.** There is no clustering, persistence or TLS termination. The demo runs
  on `ws://` locally, and the spec requires `wss://` in production.
- **Independent implementations.** The specification is in Draft status. It has been
  exercised by one reference runtime and one Python client, not by independent
  implementations written from the text alone.

## Roadmap

Ideas, not commitments:

- **Body-language extension.** Stronger support for gestures and expressions, full-body
  coordination, and an organised summary of body state for the LLM. Joints would still stay
  out of the core protocol.
- **Harness adapters.** Ready-made adapters for common agent harnesses and MCP hosts.
- **Video export.** Use the same intents to drive offline animation or video generation.
- **More transports and bindings** beyond WebSocket, with the same conformance suite.

Intended uses are in [docs/use-cases.md](docs/use-cases.md).

## Contributing, and a small ask

This is an open project and it needs people. If it is useful to you:

- **Star the repository** so others can find it.
- **Open an issue** with the avatar you want to build, a use case you have, or a spec
  section that is unclear. Questions are welcome too.
- **Send a pull request.** Read [CONTRIBUTING.md](CONTRIBUTING.md) first; it covers the
  checks to run and the spec-first rule.

Good starting points for a first contribution: translating the specification to English,
writing a client in another language, adding a manifest for a new avatar, and improving a
browser demo.

The specification is written in Portuguese. Translations to other languages are very
welcome; open an issue to coordinate.

## Repository and licenses

- Code (`typescript/`, `python/`, `conformance/`, `demo/`, `examples/`): [Apache License 2.0](LICENSE).
- Specification (`spec/`): [Creative Commons Attribution 4.0](spec/LICENSE).
- Third-party libraries loaded by the browser demos from a CDN, and their licenses: [NOTICE](NOTICE).

Security issues: see [SECURITY.md](SECURITY.md). Community standards: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
