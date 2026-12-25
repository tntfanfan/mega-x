"""Check the selected QA character using its own normal logged-in game session."""

import json
import subprocess
from pathlib import Path

from ports import require, validate
from settle import API, GAME

# The short-lived pipes are private to the two workers. No credentials in argv,
# command output, source files or diagnostics.
IDENTITY = """
import json,sys,asyncio
from platform.billing import newapi_account as billing
from platform.identity import game_login,service
from platform.tenant.store import read_json
order=json.load(sys.stdin)
uid=order["user"]
paid=read_json(billing.account_path(uid).parent/"metal-max-qa1.json")
user=asyncio.run(service.get_user(uid))
if user.email!=order["email"] or paid["order"]!=order or paid["state"]!="delivered":
    sys.exit(1)
print(json.dumps([order,game_login.credentials(uid,user.email)]))
"""

VERIFY = """
import sys, json, asyncio
from websockets.asyncio.client import connect
order,cred=json.load(sys.stdin)
async def main():
    async with asyncio.timeout(20), connect("ws://127.0.0.1:8000/ws", proxy=None, max_size=16777216) as ws:
        async def send(uri,uid,data):
            await ws.send(json.dumps(dict(uri=uri,method="POST",uid=uid,data=data)))
            async for raw in ws:
                msg=json.loads(raw)
                if msg.get("uri")==uri:
                    if msg.get("code")!=200:
                        raise RuntimeError(uri)
                    return msg["data"]
            raise RuntimeError(uri)
        account=await send("controller.user.register",None,dict(email=cred["email"],crypto_pwd=cred["password"]))
        uid=order["role"]
        if account["uid"]!="Player-"+str(order["account"]) or not any(
          ch["uid"]==uid and ch["nickname"]==order["name"] for ch in account["characters"]):
            raise RuntimeError("character mismatch")
        scene=await send("controller.player.character_select",account["uid"],dict(uid=uid))
        wallet=await send("controller.auction.house",uid,dict(action="balance"))
        print(json.dumps(dict(role=uid,available=wallet["available"],reserved=wallet["reserved"],
                revision=wallet["revision"],currency=wallet["currency_id"],
                login_cash=scene.get("player",{}).get("cash",scene.get("cash")))))
asyncio.run(main())
"""


def main():
    order = json.loads(
        Path(__file__).with_name("approved.json").read_text(encoding="utf8")
    )
    validate(order)
    auth = subprocess.run(
        [*API[:-1], "-c", IDENTITY],
        input=json.dumps(order),
        text=True,
        capture_output=True,
        timeout=25,
    )
    require(auth.returncode == 0, "unable to confirm QA account")
    check = subprocess.run(
        [*GAME[:-1], "-c", VERIFY],
        input=auth.stdout,
        text=True,
        capture_output=True,
        timeout=30,
    )
    require(check.returncode == 0, "game session unavailable")
    receipt = json.loads(check.stdout.strip().splitlines()[-1])
    require(
        receipt["role"] == order["role"] and receipt["currency"] == "ISC",
        "unexpected game response",
    )
    print(json.dumps(receipt))
    require(receipt["available"] == 1000010, "unexpected wallet balance")
    require(receipt["login_cash"] == receipt["available"], "stale login balance")


if __name__ == "__main__":
    main()
