"""
ABP Automated Conformance Suite (ABP-0001 §10 Fase 3).

Valida um runtime ABP compatível com a v1.0 diretamente sobre HTTP/WebSocket,
verificando RFC por RFC e reportando PASS/FAIL com código de saída 0 ou 1.

Uso:
  python conformance/run_conformance.py
  python conformance/run_conformance.py --url http://localhost:8787
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_PATH = ROOT / "spec" / "schema" / "abp-v1.schema.json"
sys.path.insert(0, str(ROOT / "python"))
if sys.stdout.encoding and sys.stdout.encoding.lower() not in ("utf-8", "utf8"):
    sys.stdout.reconfigure(encoding="utf-8")

import websockets

from abp.client import AbpSession, PROTOCOL_VERSION, discover, fetch_manifest


def _load_schema() -> dict:
    return json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))


def _validate_against_def(instance, def_name: str, root_schema: dict, path: str = "$"):
    """Validate instance against a $defs entry in abp-v1.schema.json (zero-dep fallback + jsonschema if present)."""
    try:
        import jsonschema  # type: ignore

        sub = {
            "$schema": root_schema["$schema"],
            "$defs": root_schema["$defs"],
            "$ref": f"#/$defs/{def_name}",
        }
        jsonschema.validate(instance=instance, schema=sub)
        return
    except ImportError:
        pass

    defs = root_schema["$defs"]
    _check_node(instance, defs[def_name], defs, path)


def _check_node(val, schema: dict, defs: dict, path: str):
    if "$ref" in schema:
        ref_name = schema["$ref"].split("/")[-1]
        _check_node(val, defs[ref_name], defs, path)
        return
    t = schema.get("type")
    if t == "object":
        assert isinstance(val, dict), f"{path}: expected object, got {type(val).__name__}"
        for req in schema.get("required", []):
            assert req in val, f"{path}: missing required '{req}'"
            assert val[req] is not None, f"{path}.{req}: null not allowed (ABP-0017)"
        for k, sub in schema.get("properties", {}).items():
            if k in val:
                _check_node(val[k], sub, defs, f"{path}.{k}")
    elif t == "array":
        assert isinstance(val, list), f"{path}: expected array, got {type(val).__name__}"
        if "minItems" in schema:
            assert len(val) >= schema["minItems"], f"{path}: len {len(val)} < minItems {schema['minItems']}"
        item_schema = schema.get("items")
        if item_schema:
            for idx, item in enumerate(val):
                _check_node(item, item_schema, defs, f"{path}[{idx}]")
    elif t == "string":
        assert isinstance(val, str), f"{path}: expected string, got {type(val).__name__}"
        if "minLength" in schema:
            assert len(val) >= schema["minLength"], f"{path}: string empty"
        if schema.get("format") == "date-time":
            datetime.fromisoformat(val.replace("Z", "+00:00"))
    elif t == "integer":
        assert isinstance(val, int) and not isinstance(val, bool), f"{path}: expected integer"
        if "minimum" in schema:
            assert val >= schema["minimum"], f"{path}: {val} < minimum {schema['minimum']}"
    elif t == "number":
        assert isinstance(val, (int, float)) and not isinstance(val, bool), f"{path}: expected number"
    if "enum" in schema:
        assert val in schema["enum"], f"{path}: {val!r} not in {schema['enum']}"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _env(family: str, typ: str, seq: int, body: dict) -> str:
    return json.dumps({
        "abp": PROTOCOL_VERSION,
        "id": f"c-{uuid.uuid4().hex[:8]}",
        "family": family,
        "type": typ,
        "seq": seq,
        "ts": _now(),
        "body": body,
    })


async def test_discovery_and_manifests(base: str):
    listing = discover(base)
    assert isinstance(listing.get("avatars"), list) and len(listing["avatars"]) >= 2, listing
    by_id = {a["avatarId"]: a for a in listing["avatars"]}
    assert "aria" in by_id and "bit" in by_id, list(by_id.keys())
    for aid in ("aria", "bit"):
        m = fetch_manifest(base, aid)
        for sec in ("identity", "version", "capabilities", "states"):
            assert sec in m, f"{aid} missing {sec}"
        assert set(["idle", "listening", "thinking", "speaking"]).issubset(set(m["states"]["basic"]))
    return f"avatars={list(by_id.keys())}"


async def test_handshake_version_mismatch(base: str):
    aria = {a["avatarId"]: a for a in discover(base)["avatars"]}["aria"]
    ws_url = aria["bindings"][0]["url"]
    async with websockets.connect(ws_url, subprotocols=["abp.v1"]) as ws:
        await ws.send(_env("control", "hello", 1, {
            "client": "conformance/1.0",
            "protocolVersions": ["99.0"],
            "nonce": uuid.uuid4().hex,
        }))
        resp = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        assert resp["family"] == "error", resp
        assert resp["body"]["code"] == 2001, resp["body"]
        assert resp["body"]["codeName"] == "version:unsupported_protocol_version", resp["body"]
    return "code=2001"


async def test_negotiation_required_missing(base: str):
    bit = {a["avatarId"]: a for a in discover(base)["avatars"]}["bit"]
    ws_url = bit["bindings"][0]["url"]
    async with websockets.connect(ws_url, subprotocols=["abp.v1"]) as ws:
        await ws.send(_env("control", "hello", 1, {
            "client": "conformance/1.0",
            "protocolVersions": [PROTOCOL_VERSION],
            "nonce": uuid.uuid4().hex,
        }))
        hello = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        assert hello["family"] == "control" and hello["type"] == "hello", hello

        await ws.send(_env("control", "negotiate", 2, {
            "required": ["emotion", "nonexistent_cap"],
            "desired": [],
        }))
        resp = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        assert resp["family"] == "error", resp
        assert resp["body"]["code"] == 4001, resp["body"]
        assert "nonexistent_cap" in resp["body"].get("missing", []), resp["body"]
    return "code=4001, missing=['nonexistent_cap']"


async def test_basic_states_and_unknown_state(base: str):
    aria = {a["avatarId"]: a for a in discover(base)["avatars"]}["aria"]
    s = AbpSession(aria["bindings"][0]["url"])
    await s.open(required=["emotion"], desired=["expression", "gesture", "attention"])
    await s.drain_events(timeout=0.1)
    for st in ("listening", "thinking", "speaking", "idle"):
        _, out = await s.set_state(st)
        assert out["outcome"] == "accepted", (st, out)
    _, out = await s.set_state("levitating")
    assert out["outcome"] == "refused" and out.get("refusalCategory") == "capability", out
    await s.bye("conformance")
    return "4 basic states accepted, unknown refused"


async def test_emotion_modulation_contradiction(base: str):
    aria = {a["avatarId"]: a for a in discover(base)["avatars"]}["aria"]
    s = AbpSession(aria["bindings"][0]["url"])
    await s.open(required=["emotion"], desired=[])
    await s.drain_events(timeout=0.1)
    _, out = await s.set_emotion("joy", "moderate")
    assert out["outcome"] == "accepted", out
    _, out = await s.set_emotion("frustration", "subtle")
    assert out["outcome"] == "accepted", out
    evs = await s.drain_events(timeout=0.2)
    mod_evs = [e for e in evs if e["type"] == "modulation.emotion" and e["body"].get("replaced") == "joy"]
    assert mod_evs, f"expected joy replaced by frustration, got {evs}"
    await s.bye("conformance")
    return "frustration replaced joy"


async def test_episode_conflict_and_admissibility(base: str):
    aria = {a["avatarId"]: a for a in discover(base)["avatars"]}["aria"]
    s = AbpSession(aria["bindings"][0]["url"])
    await s.open(required=["expression", "gesture"], desired=[])
    await s.drain_events(timeout=0.1)

    await s.set_state("listening")
    _, out = await s.gesture("wave")
    assert out["outcome"] == "refused" and out.get("refusalCategory") == "state", out

    await s.set_state("speaking")
    _, out = await s.express("greeting", priority="normal")
    assert out["outcome"] == "accepted", out
    _, out = await s.gesture("wave", priority="urgent")
    assert out["outcome"] == "accepted", out
    evs = await s.drain_events(timeout=0.2)
    interrupted = [e for e in evs if e["type"] == "episode.ended" and e["body"].get("end") == "interrupted"]
    assert interrupted, f"expected interrupted episode.ended, got {evs}"
    await s.bye("conformance")
    return "state admissibility + urgent interruption verified"


async def test_idempotency_replay(base: str):
    aria = {a["avatarId"]: a for a in discover(base)["avatars"]}["aria"]
    s = AbpSession(aria["bindings"][0]["url"])
    await s.open(required=["expression"], desired=[])
    await s.drain_events(timeout=0.1)
    idem_key = f"conf-{uuid.uuid4().hex[:8]}"
    _, out1 = await s.express("smile", idem=idem_key)
    _, out2 = await s.express("smile", idem=idem_key)
    assert out1["outcome"] == "accepted", out1
    assert out2["outcome"] == "accepted" and out2.get("detail") == "idempotent-replay", out2
    await s.bye("conformance")
    return "idempotent-replay returned"


async def test_suspended_and_resume(base: str):
    aria = {a["avatarId"]: a for a in discover(base)["avatars"]}["aria"]
    ws_url = aria["bindings"][0]["url"]

    # 1. Start active session, emit an idempotent intent, then drop socket abruptly (no bye!)
    s = AbpSession(ws_url)
    await s.open(required=["emotion", "expression"], desired=["gesture"])
    await s.drain_events(timeout=0.1)
    idem_key = f"resume-idem-{uuid.uuid4().hex[:8]}"
    _, out1 = await s.set_emotion("joy", "moderate", idem=idem_key)
    assert out1["outcome"] == "accepted", out1
    saved_id = s.session_id
    saved_token = s.resume_token
    assert saved_id and saved_token

    await s.ws.close()
    await asyncio.sleep(0.15)  # allow runtime close handler to transition ACTIVE -> SUSPENDED

    # 2. Resume using a fresh AbpSession instance
    r = AbpSession(ws_url)
    resumed = await r.resume(saved_id, saved_token)
    assert resumed["sessionId"] == saved_id, resumed
    assert resumed["resync"]["state"] == "idle", resumed  # autonomous winddown on suspend
    evs = await r.drain_events(timeout=0.2)
    assert any(e["type"] == "session.resumed" for e in evs), evs

    # 3. Verify idempotency survived across SUSPENDED -> RESUMED
    _, out2 = await r.set_emotion("joy", "moderate", idem=idem_key)
    assert out2["outcome"] == "accepted" and out2.get("detail") == "idempotent-replay", out2
    await r.bye("resume-verified")

    # 4. Verify invalid resumeToken returns 3001 session:not_found
    async with websockets.connect(ws_url, subprotocols=["abp.v1"]) as bad_ws:
        await bad_ws.send(_env("control", "resume", 1, {
            "sessionId": "s-nonexistent",
            "resumeToken": "deadbeef",
        }))
        err = json.loads(await asyncio.wait_for(bad_ws.recv(), timeout=5))
        assert err["family"] == "error" and err["body"]["code"] == 3001, err
    return f"resumed {saved_id}, idempotency preserved, invalid token -> 3001"


async def test_graceful_bye(base: str):
    aria = {a["avatarId"]: a for a in discover(base)["avatars"]}["aria"]
    s = AbpSession(aria["bindings"][0]["url"])
    await s.open(required=["emotion"], desired=[])
    await s.drain_events(timeout=0.1)
    await s.set_state("speaking")
    await s.bye("graceful-check")
    evs = await s.drain_events(timeout=0.2)
    auto_idle = [e for e in evs if e["type"] == "state.changed" and e["body"].get("cause") == "autonomy" and e["body"].get("to") == "idle"]
    assert auto_idle, f"expected autonomous return to idle, got {evs}"
    assert s.terminated.done() and s.terminated.result() == "graceful-check"
    return "speaking -> idle (autonomy) + session.terminated"


async def test_multitier_bit(base: str):
    bit = {a["avatarId"]: a for a in discover(base)["avatars"]}["bit"]
    m = fetch_manifest(base, "bit")
    assert m["identity"].get("profile") == "tier-1-minimal", m["identity"]
    s = AbpSession(bit["bindings"][0]["url"])
    vigent = await s.open(required=["emotion"], desired=["expression", "gesture", "attention"])
    caps = [c["name"] for c in vigent["capabilities"]]
    assert caps == ["emotion"], caps
    await s.drain_events(timeout=0.1)

    _, ok = await s.set_emotion("joy", "moderate")
    assert ok["outcome"] == "accepted", ok
    _, ref_gest = await s.gesture("wave")
    assert ref_gest["outcome"] == "refused" and ref_gest.get("refusalCategory") == "capability", ref_gest
    _, ref_emo = await s.set_emotion("frustration", "moderate")
    assert ref_emo["outcome"] == "refused" and ref_emo.get("refusalCategory") == "capability", ref_emo
    await s.bye("tier1-conformance")
    return "tier-1-minimal negotiated ['emotion'], refused out-of-tier caps"


async def test_wire_schema_validation(base: str):
    schema = _load_schema()
    listing = discover(base)
    _validate_against_def(listing, "DiscoveryListing", schema, "$.discovery")
    for aid in ("aria", "bit"):
        m = fetch_manifest(base, aid)
        _validate_against_def(m, "AvatarManifest", schema, f"$.manifest.{aid}")

    aria = {a["avatarId"]: a for a in listing["avatars"]}["aria"]
    ws_url = aria["bindings"][0]["url"]
    async with websockets.connect(ws_url, subprotocols=["abp.v1"]) as ws:
        await ws.send(_env("control", "hello", 1, {
            "client": "schema-check/1.0",
            "protocolVersions": [PROTOCOL_VERSION],
            "nonce": uuid.uuid4().hex,
        }))
        hello = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        _validate_against_def(hello, "Envelope", schema, "$.hello")

        await ws.send(_env("control", "negotiate", 2, {"required": ["emotion"], "desired": ["gesture"]}))
        neg = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        _validate_against_def(neg, "Envelope", schema, "$.negotiated")
        init_ev = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        _validate_against_def(init_ev, "Envelope", schema, "$.session.initialized")

        # Valid intent -> ack + intent.outcome
        await ws.send(_env("request", "intent", 3, {"target": "state", "state": "speaking"}))
        seen_outcome = False
        for _ in range(4):
            msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
            _validate_against_def(msg, "Envelope", schema, f"$.{msg['family']}.{msg['type']}")
            if msg["family"] == "event" and msg["type"] == "intent.outcome":
                _validate_against_def(msg["body"], "IntentOutcomeBody", schema, "$.intent.outcome.body")
                seen_outcome = True
                break
        assert seen_outcome, "did not observe intent.outcome"

        # Invalid family/type -> ErrorBody check
        await ws.send(_env("control", "unknown_op", 4, {}))
        err = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        _validate_against_def(err, "Envelope", schema, "$.error")
        _validate_against_def(err["body"], "ErrorBody", schema, "$.error.body")

    return "Discovery, Manifests, Envelopes, IntentOutcomeBody, ErrorBody validated against abp-v1.schema.json"


TESTS = [
    ("ABP-0018/0006 Discovery & Manifests", test_discovery_and_manifests),
    ("ABP-0005/0015 Version Mismatch (2001)", test_handshake_version_mismatch),
    ("ABP-0007 Required Capability Missing (4001)", test_negotiation_required_missing),
    ("ABP-0008 Basic States & Unknown State Refusal", test_basic_states_and_unknown_state),
    ("ABP-0008-A Emotion Valence Contradiction", test_emotion_modulation_contradiction),
    ("ABP-0008 Episode Conflict & State Admissibility", test_episode_conflict_and_admissibility),
    ("ABP-0009 Idempotency Replay", test_idempotency_replay),
    ("ABP-0005 SUSPENDED + control/resume (3001 check)", test_suspended_and_resume),
    ("ABP-0005 Graceful Termination", test_graceful_bye),
    ("ABP-0019 Multi-Tier Interop (Bit Tier 1)", test_multitier_bit),
    ("ABP-0017/0006 Wire-Schema Validation", test_wire_schema_validation),
]


async def run_all(base: str) -> int:
    print(f"Running ABP v1.0 Conformance Suite against {base}\n")
    passed = 0
    for name, fn in TESTS:
        try:
            detail = await fn(base)
            print(f"  [PASS] {name} — {detail}")
            passed += 1
        except Exception as exc:
            print(f"  [FAIL] {name} — {type(exc).__name__}: {exc}")
    print(f"\nSummary: {passed}/{len(TESTS)} passed")
    return 0 if passed == len(TESTS) else 1


def main():
    parser = argparse.ArgumentParser(description="ABP v1.0 Conformance Suite")
    parser.add_argument("--url", default=os.environ.get("ABP_RUNTIME_URL", "http://localhost:8787"))
    args = parser.parse_args()
    raise SystemExit(asyncio.run(run_all(args.url.rstrip("/"))))


if __name__ == "__main__":
    main()
