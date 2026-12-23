# Use cases

These are **intended uses**: situations the protocol was designed to fit. They are not
deployments, and nothing in this repository is known to run in production for any of them.
Each entry says which capability tier (ABP-0019) it would need, so you can judge how much of
the protocol an avatar has to implement.

Tiers, from spec ABP-0019:

| Tier | Adds to the previous one | Example in the playground |
|---|---|---|
| `tier-1-minimal` | emotion and the basic states (`idle`, `listening`, `thinking`, `speaking`) | Pingo |
| `tier-2-expressive` | expressions (facial episodes) and attention | Lia |
| `tier-3-gestural` | gestures (only in `speaking`, see ABP-0008) | Zeca |
| `tier-4-full` | spatial 3D, defined in the spatial extension | not implemented in the reference runtime |

In every flow below the language model (or another reasoning component) decides **what** to
express and sends intents. The avatar decides **how** to show it.

## 1. Voice agent with a face

A customer-support or assistant agent speaks through a speech pipeline and shows a face on a
screen. The face reacts to the agent's words, not to the audio waveform.

```
user speaks -> speech-to-text -> LLM streams the reply with inline tags
  "<interest> Posso ajudar com isso. <nod>"
-> ABP client sends: state=speaking, emotion=interest, gesture=nod
-> avatar renders the face; each intent gets an intent.outcome
```

- **Tier:** `tier-2-expressive` is enough for a face. Add `tier-3-gestural` for a head or bust
  that nods and points.
- **Why ABP:** the same agent can drive a different face next month without changing the LLM
  prompt, only the avatar's manifest.

## 2. Kiosk or totem attendant

A touch-screen totem in a shop, a bank branch or a public office shows an attendant that greets
people, points at the screen and explains options. It runs on a small PC or a tablet.

```
visitor approaches (sensor) -> reflex event sets state=listening
visitor asks a question -> LLM answers with <greeting> / <point>
-> totem avatar points at the on-screen menu; idle state returns after silence
```

- **Tier:** `tier-3-gestural` when the attendant has arms or a hand to point; `tier-1-minimal`
  for a simple mascot that only reacts emotionally.
- **Note:** the totem must work when the network is down. The protocol does not solve offline
  operation; a local fallback is the integrator's job.

## 3. Social robot

A desk or home robot with a display for a face and simple arms. It reacts to the people around
it and plays short episodes (wave, nod, surprise) during conversation.

```
speech starts -> state=listening; speech ends -> state=thinking
LLM reply -> emotion and gestures chosen from the negotiated vocabulary only
robot maps "concern" to a tilt of its head and "joy" to a colour on its display
```

- **Tier:** `tier-3-gestural`. The robot can refuse a gesture it cannot perform; the protocol
  reports that as an outcome instead of failing silently.

## 4. Game NPC

A non-player character in a 2D or 3D game. The dialogue system (an LLM or a script) chooses
what the NPC feels and does, and the game engine decides how that looks.

```
player talks to the NPC -> dialogue system streams a line with <surprise:strong> <point>
-> NPC avatar plays its surprise animation and points toward the quest marker
```

- **Tier:** `tier-2-expressive` for a face-only NPC; `tier-3-gestural` for a full character with
  gestures.
- **Note:** the engine owns the animation timing. ABP tells it *what* to play and in which state.

## 5. Tutor or teaching assistant

A tutor avatar for lessons or exercises. It changes expression when a student is confused or
bored, and uses attention to point at the board or at the student.

```
student answers wrong -> tutor sends emotion=concern (moderate), attention=diffuse
student answers right -> tutor sends emotion=joy (strong), gesture=nod
```

- **Tier:** `tier-2-expressive` covers expression and attention. Gestures need `tier-3-gestural`.
- **Why it matters:** the tutor's emotional tone can be logged as ABP events and reviewed later,
  which is harder when the behaviour is hidden in animation code.

## 6. Small device with limited hardware

A low-power device, such as a microcontroller board with a small OLED screen, a LED ring or a
speaker. It cannot render a face or run a 3D engine.

```
device gateway runs an ABP client; the device advertises a tier-1-minimal manifest
LLM sends emotion=joy (subtle) -> gateway maps it to a warm LED colour
```

- **Tier:** `tier-1-minimal`. The emotional vocabulary is small, and the device declares only
  what it can do. A client that asks for more gets a clear answer from the negotiation (ABP-0007),
  not a guess.

## What is not covered yet

- Audio, lip sync and speech are outside the protocol. A voice pipeline sits next to ABP.
- Tier 4 (spatial 3D) is defined in the spec but has no reference implementation.
- Safety and content policy for what an avatar says are the responsibility of the intelligence
  side, not of the protocol.
