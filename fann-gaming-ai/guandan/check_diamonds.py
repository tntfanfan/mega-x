"""Run as a separate process with the staged store on PYTHONPATH and TTIGD_MYSQL_CONFIG set.
Temporary store and random test namespace only. Never sends orders to the running game.
"""

import asyncio
import json
import os
import secrets
import tempfile
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx
from tornado.httpserver import HTTPServer
from tornado.netutil import bind_sockets
from diamonds import player_id
from serve import gd, Portal, delivery_server, application, HOST, ORIGIN


async def verify():
    with tempfile.TemporaryDirectory() as tmp:
        os.environ.update(FANN_DATA=tmp, FANN_SITE=tmp)
        import preview

        scope = "test_" + secrets.token_hex(8)
        game = gd.Game(scope)
        account = "qa-" + secrets.token_hex(8)
        preview.app.dependency_overrides[preview.account] = lambda: account
        portal = Portal()
        portal.lookup = AsyncMock(
            side_effect=lambda key: player_id(account if key == "pilot" else "other")
        )
        socks = bind_sockets(0, "127.0.0.1")
        base = "http://127.0.0.1:" + str(socks[0].getsockname()[1])
        server = HTTPServer(application(game, portal))
        server.add_sockets(socks)
        preview.DIAMOND_SOCKET.parent.mkdir()
        private = delivery_server(game, str(preview.DIAMOND_SOCKET))
        try:
            async with httpx.AsyncClient(
                base_url=base, headers={"Host": HOST}
            ) as game_client, httpx.AsyncClient(
                base_url=ORIGIN,
                transport=httpx.ASGITransport(app=preview.app),
                headers={"Origin": ORIGIN, "X-Fann": "1"},
            ) as store:

                async def state(token="pilot"):
                    r = await game_client.get(
                        "/api/state", headers={"Cookie": "phyntom_session=" + token}
                    )
                    r.raise_for_status()
                    return r.json()

                async def post(path, body):
                    r = await store.post("/store-api/billing/" + path, json=body)
                    r.raise_for_status()
                    return r.json()

                start = await state()
                other = await state("second")
                initial = start["account"]["diamonds"]
                opened = await post(
                    "orders",
                    dict(
                        account=account, channel="wechat", yuan=1, request_id="w" * 16
                    ),
                )
                paid = await post(
                    "orders/" + opened["order_id"],
                    dict(account=account, action="simulate"),
                )
                assert paid["points"] == 101
                req = dict(account=account, request_id="a" * 16, points=1)
                replies = await asyncio.gather(
                    *(post("guandan", req) for _ in range(4))
                )
                assert all(
                    r["points"] == 100
                    and r["delivery"]["delivered"]
                    and r["delivery"]["diamonds"] == 100
                    for r in replies
                )
                updated = await state()
                assert (
                    updated["account"]["diamonds"] == initial + 100
                    and updated["rev"] == start["rev"] + 1
                )
                assert updated["account"]["eggs"] == start["account"]["eggs"]
                assert (await state("second"))["account"] == other["account"]
                print(
                    "PASS: 1 simulated yuan, 101 -> 100 points,",
                    initial,
                    "->",
                    initial + 100,
                    "diamonds, 4 concurrent attempts",
                )
                # Simulate losing the acknowledgement after MySQL commit.
                with patch.object(
                    preview.billing,
                    "confirm_diamonds",
                    side_effect=ValueError("lost reply"),
                ):
                    waiting = await post(
                        "guandan", dict(req, request_id="b" * 16, points=2)
                    )
                assert not waiting["delivery"]["delivered"] and waiting["points"] == 98
                pending = preview.billing.pending_diamonds()
                assert len(pending) == 1
                await preview.deliver_diamonds(pending[0])
                assert not preview.billing.pending_diamonds()
                uid = player_id(account)
                game.users.pop(uid)
                assert (await state())["account"]["diamonds"] == initial + 300
                assert (await game.db.call(game.db.wallet, uid))[
                    "diamonds"
                ] == initial + 300
                records = await game.db.call(game.db.rows, "l", uid)
                assert (
                    len([r for r in records if r[2]["event"].startswith("megax/")]) == 2
                )
                assert (await game_client.post("/credit", json={})).status_code in (
                    401,
                    403,
                    405,
                )
                print(
                    "PASS: lost receipt retry, persisted diamonds, ledger and account isolation"
                )
        finally:
            server.stop()
            private.stop()
            game.db.close()
            with gd.local_mysql.connect() as db, db.cursor() as cur:
                gd.local_mysql.clear_test_data(cur, scope)
                db.commit()


asyncio.run(verify())
