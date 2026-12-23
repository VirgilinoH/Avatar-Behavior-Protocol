# How ABP Compares to Existing Protocols & Platforms

The **Avatar Behavior Protocol (ABP)** occupies a specific, missing layer in the AI avatar stack: a **semantic, capability-negotiated wire protocol** between *intelligence* (what to express) and *avatar runtime* (how to manifest it).

ABP does **not** contain AI, does **not** render graphics, and does **not** stream audio or video.

---

## Comparison Matrix

| Technology | Layer | Format / Transport | Built-in AI? | Capability Negotiation? | Primary Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **ABP (this project)** | Semantic Avatar Behavior | JSON / WebSocket (`abp.v1`) | **No** | **Yes** (`vigentSet` + Tiers) | Contract between any intelligence and any avatar runtime |
| **MCP** (Model Context Protocol) | Tool & Context Access | JSON-RPC / stdio, HTTP | No | Partial (tool listing) | Lets LLMs call external tools & read resources |
| **AG-UI** | Agent ↔ App UI Events | JSON / SSE, WebSocket | No | Minimal | Streams general agent state, text, and UI events to frontends |
| **SAIBA / FML / BML** | Academic ECA Behavior | XML | No | No | Tripartite intent/behavior/realization markup for research virtual humans |
| **VRM / glTF** | 3D Asset Format | Binary `.vrm` / JSON | No | N/A (asset spec) | Standardizes 3D humanoid bones, meshes, and blendshapes |
| **VMC Protocol** | Low-Level Mocap Stream | OSC / UDP | No | No | Streams bone rotations and blendshape weights from trackers to renderers |
| **NVIDIA ACE / HeyGen / Tavus** | Vertical Digital Human Stack | gRPC / WebRTC / Proprietary | **Yes** | Proprietary | End-to-end photorealistic speech/video avatar pipelines |

---

## Key Architectural Distinctions

### 1. ABP vs. MCP (*"Why not just expose `set_emotion` as an MCP tool?"*)
MCP is a **request/response tool-calling protocol** designed for discrete actions (query a database, edit a file). Avatar behavior is fundamentally different:
- **Stateful & continuous:** an avatar is always in an exclusive behavioral state (`idle`, `listening`, `thinking`, `speaking`) and carries persistent emotional modulation across turns.
- **Concurrent & interruptible:** episodes (`wave`, `nod`) collide, have priorities (`background`, `normal`, `urgent`), and get interrupted mid-flight — requiring observable lifecycle events (`episode.started`, `episode.ended`), not just tool return values.
- **Autonomous runtime:** the avatar breathes, blinks, and falls back to `idle` on disconnect (`SUSPENDED`) without the LLM polling it.

MCP and ABP are **complementary**: an agent can use MCP to query a CRM and ABP to express the answer through an avatar.

### 2. ABP vs. AG-UI
AG-UI standardizes how an agent streams chat messages, tool progress, and generic frontend UI state. ABP can live alongside AG-UI as the dedicated **embodied behavior channel** so avatar runtimes (2D, Live2D, VRM, Unity, Godot) stay completely decoupled from chat/UI frameworks.

### 3. ABP vs. BML / SAIBA / EmotionML
BML and EmotionML pioneered engine-independent avatar behavior, and heavily inspired ABP's separation of intent and realization. However, they are XML-based academic specs without modern capability negotiation, idempotency, session recovery (`SUSPENDED`/`resume`), or WebSocket/JSON ergonomics.

### 4. ABP vs. VMC / VRM
VRM defines *what the 3D body looks like*; VMC streams *bone angles and blendshape weights*. ABP sits **above** them: the intelligence says `emotion: surprise` or `gesture: wave`, and a VRM/VMC runtime translates that intent into actual blendshapes and skeletal animations.

### 5. ABP vs. Video Avatar Platforms (HeyGen / Tavus / NVIDIA ACE)
Generative video and audio-to-face platforms burn real-time GPU per session to synthesize photorealistic video. ABP enables **client-side 2D/VRM/Rive avatars** that render directly in the user's browser or game engine with **zero server GPU cost**, making embodied assistants viable for low-cost SaaS, education, games, and embedded kiosks.
