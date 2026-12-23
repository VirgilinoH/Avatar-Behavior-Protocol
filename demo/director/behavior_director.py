"""
ABP Ecosystem Adapter (OUTSIDE ABP) — Plug-and-Play Behavior Director.

Conecta qualquer chatbot/LLM que produz apenas TEXTO PURO a um avatar ABP,
usando uma camada classificadora "System 1" (ex.: Jev / classificador calibrado
ou heurística local) para decidir emoções, intensidade e gestos estritamente
dentro do `vigentSet` negociado (ABP-0007 / ABP-0019).

Uso:
  python demo/director/behavior_director.py --avatar aria
  python demo/director/behavior_director.py --avatar bit
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import AsyncIterator, Protocol

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "python"))
if sys.stdout.encoding and sys.stdout.encoding.lower() not in ("utf-8", "utf8"):
    sys.stdout.reconfigure(encoding="utf-8")

from abp.client import AbpSession, discover


@dataclass
class BehaviorCue:
    emotion: str
    intensity: str = "moderate"
    expression: str | None = None
    gesture: str | None = None


class DirectorBackend(Protocol):
    def classify(self, text: str, caps: dict) -> BehaviorCue:
        ...


class RuleDirector:
    """Classificador determinístico PT-BR / EN sem dependências externas."""

    _RULES: list[tuple[tuple[str, ...], str, str, str | None, str | None]] = [
        (("oi", "olá", "ola", "hello", "hi", "bom dia", "boa tarde", "boa noite"),
         "joy", "moderate", "greeting", "wave"),
        (("morreu", "sinto muito", "lamento", "perdi", "triste", "sorry", "sad", "loss"),
         "sadness", "moderate", None, None),
        (("preocup", "cuidado", "atenção", "risco", "worry", "concern", "careful"),
         "concern", "moderate", None, None),
        (("uau", "nossa", "incrível", "sério", "wow", "amazing", "really", "!"),
         "surprise", "strong", "surprise", None),
        (("explic", "funciona", "porque", "passo", "protocolo", "abp", "how", "because"),
         "interest", "moderate", None, "point"),
        (("haha", "kkk", "engraçado", "divertido", "funny", "laugh"),
         "amusement", "strong", "smile", None),
        (("confus", "dúvida", "não entendi", "unsure", "confused"),
         "confusion", "moderate", None, None),
        (("parabéns", "ótimo", "feliz", "sucesso", "great", "happy", "congrats"),
         "joy", "strong", "smile", "nod"),
    ]

    def classify(self, text: str, caps: dict) -> BehaviorCue:
        low = text.lower()
        emotions: list[str] = caps.get("emotions", ["neutral"])
        expressions: list[str] = caps.get("expressions", [])
        gestures: list[str] = caps.get("gestures", [])

        chosen_emo, intensity, expr, gest = "neutral", "subtle", None, None
        for keywords, emo, inten, cand_expr, cand_gest in self._RULES:
            if any(k in low for k in keywords):
                chosen_emo, intensity, expr, gest = emo, inten, cand_expr, cand_gest
                break

        # Graceful degradation against the avatar's negotiated vigentSet:
        if chosen_emo not in emotions:
            fallback = {"amusement": "joy", "interest": "joy", "sadness": "concern"}.get(chosen_emo, "neutral")
            chosen_emo = fallback if fallback in emotions else emotions[0]
        if expr not in expressions:
            expr = None
        if gest not in gestures:
            gest = None
        return BehaviorCue(emotion=chosen_emo, intensity=intensity, expression=expr, gesture=gest)


class JevDirector:
    """
    Adaptador HTTP para o modelo discriminativo Jev (TypeSafe AI):
    - Choice: escolhe emoção dentro de `caps['emotions']`
    - Score: estima intensidade (0..1 -> subtle/moderate/strong)
    - Noul: decide se dispara gesto episódico agora
    Faz fallback transparente para RuleDirector se JEV_API_KEY não estiver definida.
    """

    def __init__(self, api_key: str | None = None, api_url: str | None = None):
        self.api_key = api_key or os.environ.get("JEV_API_KEY")
        self.api_url = api_url or os.environ.get("JEV_API_URL", "https://api.typesafe.ai/v1/jev")
        self.fallback = RuleDirector()

    def classify(self, text: str, caps: dict) -> BehaviorCue:
        if not self.api_key:
            return self.fallback.classify(text, caps)

        payload = {
            "state": {"utterance": text},
            "questions": [
                {"id": "emotion", "type": "choice", "choices": caps["emotions"]},
                {"id": "intensity_score", "type": "score", "min": 0.0, "max": 1.0},
                {"id": "trigger_gesture", "type": "noul", "prompt": "Should the avatar perform a gesture now?"},
            ],
        }
        try:
            req = urllib.request.Request(
                self.api_url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {self.api_key}"},
            )
            with urllib.request.urlopen(req, timeout=3) as resp:
                res = json.loads(resp.read())
            emo = res.get("emotion", "neutral")
            if emo not in caps["emotions"]:
                emo = caps["emotions"][0]
            score = float(res.get("intensity_score", 0.5))
            intensity = "subtle" if score < 0.35 else ("strong" if score > 0.72 else "moderate")
            gest = None
            if res.get("trigger_gesture") and caps.get("gestures"):
                gest = caps["gestures"][0]
            return BehaviorCue(emotion=emo, intensity=intensity, expression=None, gesture=gest)
        except Exception:
            return self.fallback.classify(text, caps)


class AbpBehaviorDirector:
    """Dirige qualquer avatar ABP a partir de texto puro ou chunks em streaming."""

    def __init__(self, runtime_url: str, avatar_id: str = "aria", backend: DirectorBackend | None = None):
        self.runtime_url = runtime_url.rstrip("/")
        self.avatar_id = avatar_id
        self.backend = backend or JevDirector()
        self.session: AbpSession | None = None
        self.caps: dict = {}
        self.profile: str = "unknown"

    async def connect(self) -> dict:
        listing = discover(self.runtime_url)
        avatars = {a["avatarId"]: a for a in listing["avatars"]}
        if self.avatar_id not in avatars:
            raise RuntimeError(f"Avatar '{self.avatar_id}' not found (available: {list(avatars.keys())})")
        entry = avatars[self.avatar_id]
        self.profile = entry.get("profile", "default")
        self.session = AbpSession(entry["bindings"][0]["url"])
        vigent = await self.session.open(required=["emotion"], desired=["expression", "gesture", "attention"])
        by_name = {c["name"]: c.get("params", {}) for c in vigent["capabilities"]}
        self.caps = {
            "emotions": by_name.get("emotion", {}).get("qualities", ["neutral"]),
            "expressions": by_name.get("expression", {}).get("repertoire", []),
            "gestures": by_name.get("gesture", {}).get("repertoire", []),
        }
        await self.session.drain_events(timeout=0.1)
        if "attention" in by_name:
            await self.session.attend("interlocutor")
        return self.caps

    async def direct_utterance(self, text: str, speak_delay: float = 0.6) -> list[dict]:
        """Analisa frases de um texto pronto e emite os Intents ABP correspondentes."""
        assert self.session is not None
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
        if not sentences:
            return []

        outcomes = []
        await self.session.set_state("listening")
        await self.session.set_state("thinking")
        await self.session.set_state("speaking")

        for sent in sentences:
            cue = self.backend.classify(sent, self.caps)
            _, emo_out = await self.session.set_emotion(cue.emotion, cue.intensity)
            outcomes.append({"sentence": sent, "cue": cue, "emotion_outcome": emo_out["outcome"]})
            if cue.expression:
                await self.session.express(cue.expression)
            if cue.gesture:
                await self.session.gesture(cue.gesture)
            await asyncio.sleep(speak_delay)

        await self.session.drain_events(timeout=0.05)
        await self.session.set_state("idle")
        return outcomes

    async def direct_stream(self, chunks: AsyncIterator[str], speak_delay: float = 0.3) -> list[dict]:
        """Consome texto em streaming (ex.: SSE de uma LLM) e dirige o avatar frase a frase."""
        assert self.session is not None
        await self.session.set_state("thinking")
        buf = ""
        outcomes = []
        speaking = False

        async for chunk in chunks:
            buf += chunk
            while True:
                m = re.search(r"[.!?]\s+", buf)
                if not m:
                    break
                sent = buf[:m.end()].strip()
                buf = buf[m.end():]
                if not speaking:
                    await self.session.set_state("speaking")
                    speaking = True
                cue = self.backend.classify(sent, self.caps)
                _, emo_out = await self.session.set_emotion(cue.emotion, cue.intensity)
                outcomes.append({"sentence": sent, "cue": cue, "emotion_outcome": emo_out["outcome"]})
                if cue.gesture:
                    await self.session.gesture(cue.gesture)
                await asyncio.sleep(speak_delay)

        if buf.strip():
            if not speaking:
                await self.session.set_state("speaking")
            cue = self.backend.classify(buf.strip(), self.caps)
            _, emo_out = await self.session.set_emotion(cue.emotion, cue.intensity)
            outcomes.append({"sentence": buf.strip(), "cue": cue, "emotion_outcome": emo_out["outcome"]})

        await self.session.set_state("idle")
        return outcomes

    async def close(self):
        if self.session:
            await self.session.bye("director-done")


async def run_demo(runtime_url: str, avatar_id: str, delay: float):
    director = AbpBehaviorDirector(runtime_url, avatar_id=avatar_id)
    caps = await director.connect()
    print(f"[director] connected to '{avatar_id}' ({director.profile}) | caps={caps}")

    samples = [
        "Oi! Que bom falar com você hoje.",
        "Nossa, eu sinto muito mesmo pela sua perda.",
        "Uau! Isso é uma novidade incrível.",
        "Vou te explicar passo a passo como o protocolo ABP funciona.",
    ]
    for msg in samples:
        res = await director.direct_utterance(msg, speak_delay=delay)
        for item in res:
            c = item["cue"]
            print(
                f"  text={item['sentence']!r} -> emotion={c.emotion}/{c.intensity} "
                f"expr={c.expression} gest={c.gesture} [{item['emotion_outcome']}]"
            )
    await director.close()
    print("[director] closed gracefully.")


def main():
    parser = argparse.ArgumentParser(description="Plug-and-Play ABP Behavior Director")
    parser.add_argument("--url", default=os.environ.get("ABP_RUNTIME_URL", "http://localhost:8787"))
    parser.add_argument("--avatar", default=os.environ.get("ABP_AVATAR_ID", "aria"))
    parser.add_argument("--delay", type=float, default=0.15)
    args = parser.parse_args()
    asyncio.run(run_demo(args.url, args.avatar, args.delay))


if __name__ == "__main__":
    main()
