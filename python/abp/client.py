"""
ABP Reference — python/abp/client.py
Intelligence Client de referência: descoberta (ABP-0018 §2), handshake e
negociação (ABP-0005/0007), emissão de Intents (ABP-0008 §3) e consumo de
Events (ABP-0011), sobre o wire format JSON (ABP-0017).
"""

from __future__ import annotations

import asyncio
import itertools
import json
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Any, AsyncIterator, Optional

import websockets

PROTOCOL_VERSION = "1.0"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def discover(base_url: str) -> dict:
    """Descoberta well-known (ABP-0018 §2). Retorna a lista de avatares."""
    with urllib.request.urlopen(f"{base_url}/.well-known/abp/avatars") as r:
        return json.loads(r.read())


def fetch_manifest(base_url: str, avatar_id: str) -> dict:
    with urllib.request.urlopen(f"{base_url}/.well-known/abp/avatars/{avatar_id}") as r:
        return json.loads(r.read())


class AbpSession:
    """Uma Session ABP sobre WebSocket (uma conexão = uma Session, ABP-0018 §3.2)."""

    def __init__(self, ws_url: str):
        self.ws_url = ws_url
        self.ws: Optional[websockets.ClientConnection] = None
        self.session_id: Optional[str] = None
        self.resume_token: Optional[str] = None
        self.vigent_set: Optional[dict] = None
        self._seq = itertools.count(1)
        self._last_in_seq = 0
        self._pending: dict[str, asyncio.Future] = {}      # correl -> response/negotiated
        self._outcomes: dict[str, asyncio.Future] = {}     # intentId -> intent.outcome
        self._events: asyncio.Queue[dict] = asyncio.Queue()
        self._reader: Optional[asyncio.Task] = None
        self.terminated = asyncio.get_event_loop().create_future()

    # ---- envelope (ABP-0017 §2) ----
    def _envelope(self, family: str, type_: str, body: dict | None = None, idem: str | None = None) -> dict:
        msg: dict[str, Any] = {
            "abp": PROTOCOL_VERSION,
            "id": f"m-{uuid.uuid4().hex[:8]}",
            "family": family,
            "type": type_,
            "seq": next(self._seq),
            "ts": _now(),
        }
        if self.session_id:
            msg["session"] = self.session_id
        if body is not None:
            msg["body"] = body
        if idem:
            msg["idem"] = idem
        return msg

    async def _send(self, msg: dict) -> str:
        await self.ws.send(json.dumps(msg))
        return msg["id"]

    async def _request(self, msg: dict) -> dict:
        fut = asyncio.get_event_loop().create_future()
        self._pending[msg["id"]] = fut
        await self._send(msg)
        return await asyncio.wait_for(fut, timeout=5)

    # ---- ciclo de vida (ABP-0005) ----
    async def open(self, required: list[str], desired: list[str]) -> dict:
        self.ws = await websockets.connect(self.ws_url, subprotocols=["abp.v1"])  # ABP-0018 §3.1
        self._reader = asyncio.create_task(self._read_loop())

        hello = await self._request(self._envelope("control", "hello", {
            "client": "abp-reference-client-py/0.1",
            "protocolVersions": [PROTOCOL_VERSION],
            "nonce": uuid.uuid4().hex,  # frescor (ABP-0012 §6.3)
        }))
        if hello.get("family") == "error":
            raise RuntimeError(f"ABP hello error: {hello['body']}")
        self.session_id = hello.get("session")

        negotiated = await self._request(self._envelope("control", "negotiate", {
            "required": required, "desired": desired,  # ABP-0007 §4
        }))
        if negotiated.get("family") == "error":
            raise RuntimeError(f"ABP negotiate error: {negotiated['body']}")
        self.vigent_set = negotiated["body"]["vigentSet"]
        self.resume_token = negotiated["body"].get("resumeToken")
        return self.vigent_set

    async def resume(self, session_id: str, resume_token: str) -> dict:
        """Reconecta a uma Session SUSPENDED via control/resume (ABP-0005 §6)."""
        self.ws = await websockets.connect(self.ws_url, subprotocols=["abp.v1"])
        self._seq = itertools.count(1)
        self._last_in_seq = 0
        self._pending.clear()
        self._outcomes.clear()
        self.terminated = asyncio.get_event_loop().create_future()
        self._reader = asyncio.create_task(self._read_loop())

        resumed = await self._request(self._envelope("control", "resume", {
            "sessionId": session_id,
            "resumeToken": resume_token,
        }))
        if resumed.get("family") == "error":
            raise RuntimeError(f"ABP resume error: {resumed['body']}")
        body = resumed["body"]
        self.session_id = body["sessionId"]
        self.vigent_set = body["vigentSet"]
        self.resume_token = body.get("resumeToken", resume_token)
        return body

    async def _read_loop(self):
        try:
            async for raw in self.ws:
                msg = json.loads(raw)
                # detecção de lacuna por seq (ABP-0009 §7.1)
                seq = msg.get("seq", 0)
                if seq != self._last_in_seq + 1:
                    print(f"  [client] WARNING: seq gap ({self._last_in_seq} -> {seq})")
                self._last_in_seq = seq

                correl = msg.get("correl")
                fam, typ = msg.get("family"), msg.get("type")
                if correl and correl in self._pending and fam in ("response", "control", "error"):
                    self._pending.pop(correl).set_result(msg)
                if fam == "event":
                    body = msg.get("body", {})
                    if typ == "intent.outcome" and body.get("intent") in self._outcomes:
                        self._outcomes.pop(body["intent"]).set_result(body)
                    if typ == "session.terminated" and not self.terminated.done():
                        self.terminated.set_result(body.get("reason"))
                    await self._events.put(msg)
                elif fam == "error" and not correl:
                    await self._events.put(msg)
        except websockets.ConnectionClosed:
            pass

    # ---- Intents (ABP-0008 §3; helpers do vocabulário do núcleo) ----
    async def intent(self, body: dict, idem: str | None = None) -> tuple[str, dict]:
        msg = self._envelope("request", "intent", body, idem=idem)
        outcome_fut = asyncio.get_event_loop().create_future()
        self._outcomes[msg["id"]] = outcome_fut
        await self._request(msg)                       # desfecho formal (Response)
        outcome = await asyncio.wait_for(outcome_fut, timeout=5)  # desfecho semântico (Event)
        return msg["id"], outcome

    async def set_state(self, state: str, **kw):
        return await self.intent({"target": "state", "state": state}, **kw)

    async def express(self, name: str, priority: str = "normal", **kw):
        return await self.intent({"target": "episode", "episode": {"kind": "expression", "name": name}, "priority": priority}, **kw)

    async def gesture(self, name: str, priority: str = "normal", **kw):
        return await self.intent({"target": "episode", "episode": {"kind": "gesture", "name": name}, "priority": priority}, **kw)

    async def set_emotion(self, quality: str, intensity: str = "moderate", **kw):
        return await self.intent({"target": "modulation", "emotion": [{"quality": quality, "intensity": intensity}]}, **kw)

    async def attend(self, target: str, **kw):
        return await self.intent({"target": "modulation", "attention": {"target": target}}, **kw)

    async def events(self) -> AsyncIterator[dict]:
        while True:
            yield await self._events.get()

    async def drain_events(self, timeout: float = 0.3) -> list[dict]:
        out = []
        try:
            while True:
                out.append(await asyncio.wait_for(self._events.get(), timeout=timeout))
        except asyncio.TimeoutError:
            return out

    async def bye(self, reason: str = "done"):
        await self._request(self._envelope("control", "bye", {"reason": reason}))
        try:
            await asyncio.wait_for(asyncio.shield(self.terminated), timeout=3)
        except asyncio.TimeoutError:
            pass
        await self.ws.close()
