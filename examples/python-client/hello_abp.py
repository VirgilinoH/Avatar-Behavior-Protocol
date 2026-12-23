"""Minimal Python Intelligence Client using the reference SDK in python/abp.

Install the SDK first (from the repository root):

    pip install ./python

Then, with the runtime running (npm start in typescript/abp-reference):

    python examples/python-client/hello_abp.py                # Aria (tier 3)
    python examples/python-client/hello_abp.py --avatar bit   # Bit (tier 1, no gestures)

The script discovers the avatars, negotiates capabilities and sends a short
conversation turn. Each call prints the outcome the runtime reported for it.
"""

import argparse
import asyncio
import sys
from pathlib import Path

# Make `abp` importable straight from the repository, without installing it.
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "python"))

from abp.client import AbpSession, discover  # noqa: E402


async def main(base_url: str, avatar_id: str) -> None:
    listing = discover(base_url)
    avatars = {a["avatarId"]: a for a in listing["avatars"]}
    if avatar_id not in avatars:
        raise SystemExit(f"avatar '{avatar_id}' not offered; available: {', '.join(avatars)}")
    ws_url = avatars[avatar_id]["bindings"][0]["url"]

    session = AbpSession(ws_url)
    vigent = await session.open(required=["emotion"], desired=["expression", "gesture", "attention"])
    granted = [c["name"] for c in vigent["capabilities"]]
    print(f"connected to {avatar_id}; capabilities granted: {granted}")

    await session.set_state("speaking")
    _, outcome = await session.set_emotion("joy", intensity="strong")
    print("emotion joy/strong ->", outcome["outcome"])

    if "expression" in granted:
        _, outcome = await session.express("smile")
        print("expression smile ->", outcome["outcome"])
    if "gesture" in granted:
        _, outcome = await session.gesture("wave")
        print("gesture wave ->", outcome["outcome"])

    await session.set_state("idle")
    await session.bye("example-done")
    print("session closed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--url", default="http://localhost:8787", help="runtime base URL")
    parser.add_argument("--avatar", default="aria", help="avatarId from discovery")
    args = parser.parse_args()
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
    asyncio.run(main(args.url, args.avatar))
