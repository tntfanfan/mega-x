"""Run inside the Guandan test container with python - < check.py.
Only the identity lookup is stubbed. TCP is bound to a random loopback port.
"""

import asyncio
import secrets
import json
import sys
from unittest.mock import AsyncMock

from tornado.httpclient import AsyncHTTPClient, HTTPRequest
from tornado.httpserver import HTTPServer
from tornado.netutil import bind_sockets
from tornado.websocket import websocket_connect

from game_server.guandan_rules import choices
from serve import Portal, application, gd, HOST, ORIGIN


async def check():
    scope = "test_" + secrets.token_hex(6)
    game = gd.Game(scope)
    tokens = ("pilot", "other", "third", "fourth")
    accounts = Portal()
    accounts.lookup = AsyncMock(
        side_effect=lambda key: (gd.identity("qa:" + key) if key in tokens else None)
    )
    sockets = bind_sockets(0, "127.0.0.1")
    base = "127.0.0.1:" + str(sockets[0].getsockname()[1])
    http = HTTPServer(application(game, accounts))
    http.add_sockets(sockets)
    client = AsyncHTTPClient()

    def headers(token="pilot"):
        return {
            "Origin": ORIGIN,
            "Host": HOST,
            "Cookie": "phyntom_session=" + token,
            "Content-Type": "application/json",
        }

    async def call(path, body=None, token="pilot", origin=ORIGIN):
        return await client.fetch(
            "http://" + base + path,
            method="GET" if body is None else "POST",
            body=None if body is None else json.dumps(body),
            headers=dict(headers(token), Origin=origin),
            raise_error=False,
        )

    try:
        assert (await call("/api/state", token="unknown")).code == 401
        assert (await call("/api/session", {})).code == 404
        assert (await call("/api/action", {}, origin="https://other.test")).code == 403
        assert b"/store-test/guandan/app.mjs" in (await call("/")).body
        assert (await call("/skin/layouts.json")).code == 200

        async def api(i, path, body=None):
            r = await call("/api/" + path, body, tokens[i])
            assert r.code == 200, (r.code, r.body[:200])
            return json.loads(r.body)

        async def read(ws):
            msg = json.loads(await asyncio.wait_for(ws.read_message(), 5))
            assert msg["kind"] != "error", msg
            return msg

        async def connect(i):
            return await websocket_connect(
                HTTPRequest(
                    "ws://" + base + f"/ws/{code}?seat={i}", headers=headers(tokens[i])
                )
            )

        seats = range(4)
        states = await asyncio.gather(*(api(i, "state") for i in seats))
        if "--fixture" in sys.argv:
            print(json.dumps(states[0]))
        assert len({p["displayId"] for p in states}) == 4
        assert len({p["loginName"] for p in states}) == 4
        assert (await api(0, "state"))["displayId"] == states[0]["displayId"]
        r = await api(0, "rooms", dict(seats=4, room=dict(mode=6, manual=True)))
        code = r["code"]
        rev = 0
        for seat in (1, 2, 3):
            for action in ("join", "ready"):
                r = await api(
                    seat, f"rooms/{code}?seat={seat}", dict(action=action, rev=rev)
                )
                rev = r["rev"]
        wrong = await api(1, f"rooms/{code}?seat=0")
        assert wrong["occupied"] and "hand" not in wrong
        peers = list(await asyncio.gather(*(connect(i) for i in seats)))

        async def all_read():
            return await asyncio.gather(*(read(ws) for ws in peers))

        assert all(m["kind"] == "state" for m in await all_read())
        peers[0].write_message(json.dumps(dict(action="start", rev=rev, id=1)))
        opened = await all_read()
        assert (await read(peers[0]))["kind"] == "ack"
        assert len(set(game.room(code)["users"])) == 4
        for seat, packet in enumerate(opened):
            state = packet["state"]
            assert state["seat"] == seat and state["friend"]["mine"] == [seat]
            assert "hands" not in state and len(state["hand"]) == 27
        # Drive all four real WebSocket clients through settlement.
        count = 0
        while game.room(code)["phase"] == "playing":
            room = game.room(code)
            s = room["game"]
            seat = s["turn"]
            options = choices(s["hands"][seat], s["level"], s["top"])
            move = options[0] if options else {}
            count += 1
            assert count < 500
            peers[seat].write_message(
                json.dumps(
                    dict(
                        action="play",
                        rev=room["rev"],
                        id=count + 1,
                        cards=move.get("cards", []),
                        key=move.get("key"),
                    )
                )
            )
            events = await all_read()
            assert all(
                event["kind"] in ("move", "settled") and event["rev"] == room["rev"] + 1
                for event in events
            )
            assert (await read(peers[seat]))["kind"] == "ack"
            if count == 5:
                peers[2].close()
                peers[2] = await connect(2)
                recovered = (await read(peers[2]))["state"]
                assert recovered["seat"] == 2 and recovered["rev"] == room["rev"] + 1
        assert all(m["kind"] == "settled" for m in events)
        records = await asyncio.gather(*(api(i, "records") for i in seats))
        assert all(
            len(rows) == 1 and rows[0]["seat"] == i for i, rows in enumerate(records)
        )
        print(
            f"PASS: four identities, 4x27 private hands, reconnect, {count} turns, settlement, four record owners",
            file=sys.stderr,
        )
        await asyncio.gather(
            *(api(i, "matching", dict(action="join", mode=3, tier=0)) for i in seats)
        )
        matches = await asyncio.gather(*(api(i, "matching") for i in seats))
        assert {x["status"] for x in matches} == {"playing"}
        assert len({x["code"] for x in matches}) == 1
        assert {x["seat"] for x in matches} == set(seats)
        accounts.lookup = AsyncMock(return_value=None)
        await accounts.sweep()
        for ws in peers:
            assert await asyncio.wait_for(ws.read_message(), 4) is None
            assert ws.close_code == 4001
        print(
            "PASS: four-player matchmaking, one room, four distinct seats and session revocation",
            file=sys.stderr,
        )
    finally:
        http.stop()
        for handle in game.timers.values():
            handle.cancel()
        game.db.close()
        with gd.local_mysql.connect() as db, db.cursor() as cur:
            gd.local_mysql.clear_test_data(cur, scope)
            db.commit()


asyncio.run(check())
