"""
ABP Demo fim a fim — roteiriza o cenário de referência da ABP-0016 §3:
descoberta → negociação → turno de conversa → conflito → recusa → idempotência → encerramento.

Runtime: TypeScript (abp-reference-runtime). Client: este script (Python).
"""

import asyncio
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
if sys.stdout.encoding.lower() not in ("utf-8", "utf8"):  # console Windows (cp1252)
    sys.stdout.reconfigure(encoding="utf-8")
from abp.client import AbpSession, discover, fetch_manifest

BASE = os.environ.get("ABP_RUNTIME_URL", "http://localhost:8787")


def show(label: str, data):
    print(f"  {label}: {data}")


async def main():
    print("\n=== 1. DESCOBERTA (ABP-0018 §2 / ABP-0006 / ABP-0019) ===")
    listing = discover(BASE)
    by_id = {a["avatarId"]: a for a in listing["avatars"]}
    show("avatares descobertos", [f'{a["avatarId"]} ({a.get("profile", "-")})' for a in listing["avatars"]])
    avatar = by_id["aria"]
    manifest = fetch_manifest(BASE, avatar["avatarId"])
    show("avatar", f'{manifest["identity"]["name"]} ({manifest["identity"]["avatarId"]}, {manifest["identity"].get("profile")})')
    show("capabilities", [c["name"] for c in manifest["capabilities"]])
    show("estados", manifest["states"]["basic"])
    ws_url = avatar["bindings"][0]["url"]

    print("\n=== 2. ESTABELECIMENTO + NEGOCIAÇÃO (ABP-0005/0007) ===")
    s = AbpSession(ws_url)
    vigent = await s.open(required=["expression", "emotion"], desired=["gesture", "attention"])
    show("session", s.session_id)
    show("conjunto vigente", [c["name"] for c in vigent["capabilities"]])
    for ev in await s.drain_events():
        if ev["type"] == "session.initialized":
            show("session.initialized → estado inicial", ev["body"]["initialState"])

    print("\n=== 3. TURNO DE CONVERSA (ABP-0008) ===")
    for state in ("listening", "thinking", "speaking"):
        _, out = await s.set_state(state)
        show(f"intent state→{state}", out["outcome"])
    _, out = await s.set_emotion("joy", "moderate")
    show("intent emotion joy/moderate", out["outcome"])
    _, out = await s.attend("interlocutor")
    show("intent attention→interlocutor", out["outcome"])
    gid, out = await s.express("greeting")
    show("intent expression greeting", out["outcome"])

    print("\n=== 4. CONFLITO (ABP-0008 §8.3: 1 episódio por vez, recência/prioridade) ===")
    _, out = await s.gesture("wave", priority="urgent")
    show("intent gesture wave (urgent, durante greeting)", out["outcome"])
    for ev in await s.drain_events():
        if ev["type"] == "episode.ended" and ev["body"].get("end") == "interrupted":
            b = ev["body"]
            show("episode.ended", f'{b["name"]} INTERROMPIDO por {b.get("by")}')
        if ev["type"] == "episode.started":
            show("episode.started", ev["body"]["name"])

    print("\n=== 5. CONTRADIÇÃO MODULATÓRIA (Anexo A §2: prevalece a recência) ===")
    _, out = await s.set_emotion("frustration", "subtle")
    show("intent emotion frustration (contradiz joy)", out["outcome"])
    for ev in await s.drain_events():
        if ev["type"] == "modulation.emotion" and ev["body"].get("replaced"):
            show("modulation.emotion", f'ativa={[q["quality"] for q in ev["body"]["active"]]}, substituída={ev["body"]["replaced"]}')

    print("\n=== 6. RECUSAS OBSERVÁVEIS (ABP-0008 §3.2) ===")
    await s.set_state("listening")
    _, out = await s.gesture("wave")
    show("gesture em listening (inadmissível)", f'{out["outcome"]} [{out.get("refusalCategory")}] {out.get("detail")}')
    _, out = await s.set_emotion("melancholia")
    show("emotion fora do abp-core-8", f'{out["outcome"]} [{out.get("refusalCategory")}]')

    print("\n=== 7. IDEMPOTÊNCIA (ABP-0009 §7.3) ===")
    await asyncio.sleep(2.1)  # deixa o episódio urgente 'wave' concluir naturalmente
    await s.drain_events(timeout=0.1)
    _, out1 = await s.express("smile", idem="k-demo-42")
    _, out2 = await s.express("smile", idem="k-demo-42")
    show("1ª emissão (idem k-demo-42)", out1["outcome"])
    show("reapresentação (mesma chave)", f'{out2["outcome"]} ({out2.get("detail")})')

    print("\n=== 8. ENCERRAMENTO GRACIOSO (ABP-0005 §7) ===")
    await s.bye(reason="demo-complete")
    reason = s.terminated.result() if s.terminated.done() else "?"
    for ev in await s.drain_events(timeout=0.1):
        if ev["type"] == "state.changed" and ev["body"]["cause"] == "autonomy":
            show("retorno autônomo", f'{ev["body"]["from"]} → {ev["body"]["to"]}')
    show("session.terminated", reason)

    print("\n=== 9. INTEROPERABILIDADE MULTI-TIER: BIT (tier-1-minimal, ABP-0019) ===")
    bit_entry = by_id["bit"]
    bit_manifest = fetch_manifest(BASE, "bit")
    assert bit_manifest["identity"]["profile"] == "tier-1-minimal", bit_manifest["identity"]
    show("avatar", f'{bit_manifest["identity"]["name"]} ({bit_manifest["identity"]["profile"]})')

    b = AbpSession(bit_entry["bindings"][0]["url"])
    bit_vigent = await b.open(required=["emotion"], desired=["expression", "gesture", "attention"])
    granted_caps = [c["name"] for c in bit_vigent["capabilities"]]
    assert granted_caps == ["emotion"], f"expected ['emotion'], got {granted_caps}"
    bit_qualities = bit_vigent["capabilities"][0]["params"]["qualities"]
    assert len(bit_qualities) == 6, bit_qualities
    show("conjunto vigente (Bit)", f'{granted_caps} | qualities={bit_qualities}')

    await b.drain_events(timeout=0.1)
    _, out = await b.set_state("speaking")
    assert out["outcome"] == "accepted", out
    _, out = await b.set_emotion("joy", "moderate")
    assert out["outcome"] == "accepted", out
    show("emotion joy/moderate", out["outcome"])

    _, out = await b.gesture("wave")
    assert out["outcome"] == "refused" and out.get("refusalCategory") == "capability", out
    show("gesture wave no Bit", f'{out["outcome"]} [{out["refusalCategory"]}] {out.get("detail")}')

    _, out = await b.set_emotion("frustration", "moderate")
    assert out["outcome"] == "refused" and out.get("refusalCategory") == "capability", out
    show("emotion frustration no Bit (fora do Tier 1)", f'{out["outcome"]} [{out["refusalCategory"]}] {out.get("detail")}')

    await b.bye(reason="tier1-check-complete")
    auto_idle = [
        ev for ev in await b.drain_events(timeout=0.1)
        if ev["type"] == "state.changed" and ev["body"]["cause"] == "autonomy"
    ]
    assert auto_idle and auto_idle[0]["body"]["to"] == "idle", auto_idle
    show("retorno autônomo (Bit)", f'{auto_idle[0]["body"]["from"]} → {auto_idle[0]["body"]["to"]}')
    show("session.terminated (Bit)", b.terminated.result() if b.terminated.done() else "?")

    print("\n✔ Demo fim a fim concluída: Runtime TypeScript ↔ Client Python (Aria Tier 3 + Bit Tier 1), ABP 1.0\n")


asyncio.run(main())
