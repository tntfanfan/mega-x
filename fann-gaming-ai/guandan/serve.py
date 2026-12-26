"""Private Mega X test entry. The original game entrypoint keeps local logins."""

import asyncio
from collections import defaultdict
import mimetypes
import re
import time

import orjson
from tornado import web
from tornado.httpclient import AsyncHTTPClient, HTTPClientError, HTTPRequest
from tornado.httpserver import HTTPServer
from tornado.ioloop import PeriodicCallback

from game_server import guandan_server as gd
from game_server.accounts import Session
from game_server.game_service import clone
from diamonds import DIAMONDS_PER_POINT, MAX_POINTS, player_id

HOST = "180.184.177.162"
ORIGIN = "https://" + HOST
COOKIE = "phyntom_session"
mimetypes.add_type("text/javascript", ".mjs")


class Portal:
    """Only the platform can issue an identity. Private player IDs are stable across sessions."""

    def __init__(self):
        self.sessions = {}
        self.sockets = defaultdict(set)

    async def lookup(self, token):
        try:
            res = await AsyncHTTPClient().fetch(
                HTTPRequest(
                    "http://127.0.0.1:30801/v1/me",
                    headers={
                        "Host": HOST,
                        "X-Forwarded-Proto": "https",
                        "Cookie": f"{COOKIE}={token}",
                    },
                    follow_redirects=False,
                    request_timeout=5,
                    connect_timeout=2,
                )
            )
            uid = orjson.loads(res.body)["user"]["id"]
            if not isinstance(uid, str) or not 0 < len(uid) <= 256:
                raise ValueError()
            return player_id(uid)
        except HTTPClientError as exc:
            if exc.code in (401, 403):
                return None
            raise web.HTTPError(503) from None
        except (ValueError, TypeError, KeyError, OSError):
            raise web.HTTPError(503) from None

    def session(self, token):
        current = self.sessions.get(token)
        return current if current and current.expires > time.monotonic() else None

    def revoke(self, token):
        self.sessions.pop(token, None)
        for ws in self.sockets.pop(token, ()):
            ws.close(4001, "session ended")

    async def verify(self, token, asset=False):
        if not token or not re.fullmatch(r"[a-zA-Z0-9._~+=/-]{1,512}", token):
            return None
        if asset and self.session(token):
            return self.session(token)
        player = await self.lookup(token)
        if not player:
            self.revoke(token)
            return None
        # The lobby uses HTML interpolation for this label. No email or raw display name.
        active = Session(player, "MX_" + player[:10], time.monotonic() + 75)
        self.sessions[token] = active
        return active

    async def sweep(self):
        for token in list(self.sessions):
            if not self.session(token):
                self.revoke(token)
            elif self.sockets.get(token):
                try:
                    await self.verify(token)
                except web.HTTPError:
                    self.revoke(token)


class Hosted:
    async def prepare(self):
        self.login = None
        self.game = self.settings["game"]
        self.auth = self.settings["accounts"]
        self.token = self.get_cookie(COOKIE)
        self.set_header("Cache-Control", "private, no-store")
        self.set_header("X-Content-Type-Options", "nosniff")
        self.set_header("X-Frame-Options", "SAMEORIGIN")
        self.set_header(
            "Content-Security-Policy",
            "default-src 'self'; connect-src 'self' wss://"
            + HOST
            + "; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
            "object-src 'none'; frame-ancestors 'self'; base-uri 'none'",
        )
        origin = self.request.headers.get("Origin")
        if self.request.host != HOST or (
            origin != ORIGIN
            and (
                origin
                or self.request.method != "GET"
                or isinstance(self, gd.RoomSocket)
            )
        ):
            raise web.HTTPError(403)
        path = self.request.path
        if path in ("/api/session", "/login.html", "/login.mjs"):
            raise web.HTTPError(404)
        self.seat = self.number("seat", 0, 3)
        asset = isinstance(self, gd.Public) and path not in (
            "/",
            "/index.html",
            "/ranbao.html",
        )
        self.login = await self.auth.verify(self.token, asset)
        if not self.login:
            if path in ("/", "/index.html", "/ranbao.html"):
                self.set_status(401)
                self.finish(
                    '<!doctype html><meta charset="utf-8"><script src="./return.js"></script>'
                )
                return
            raise web.HTTPError(401)
        self.uid = self.login.uid


class Public(Hosted, gd.Public):
    pass


class API(Hosted, gd.API):
    async def request_data(self, path, body):
        if path == "session":
            raise web.HTTPError(404)
        result = await super().request_data(path, body)
        # Keep saved nicknames intact. Only replace the standalone placeholder in the lobby.
        if (
            path in ("state", "action")
            and result.get("account", {}).get("name") == "本地玩家"
        ):
            result = dict(
                result,
                account=dict(result["account"], name="牌友" + self.uid[-4:].upper()),
            )
        return result


class Socket(Hosted, gd.RoomSocket):
    pass


class ReturnScript(web.RequestHandler):
    def get(self):
        self.set_header("Content-Type", "text/javascript")
        self.finish(
            "if(parent!==window)parent.postMessage('guandan:login',location.origin);"
            "else location.replace('/store-test/zh/fann-gaming-ai/#play/guandan')"
        )


class DiamondCredit(web.RequestHandler):
    """Private Unix socket only. The web application never registers this handler."""

    async def post(self):
        try:
            order = orjson.loads(self.request.body)
            uid, oid, n = order["player"], order["id"], order["points"]
            if (
                not re.fullmatch("[a-f0-9]{64}", uid)
                or not re.fullmatch("[a-f0-9]{32}", oid)
                or type(n) is not int
                or not 1 <= n <= MAX_POINTS
                or type(order["diamonds"]) is not int
                or order["diamonds"] != n * DIAMONDS_PER_POINT
            ):
                raise ValueError()
        except (KeyError, TypeError, ValueError):
            raise web.HTTPError(400) from None
        await self.credit(self.settings["game"], uid, oid, n)
        self.finish(dict(id=oid, player=uid, diamonds=n * DIAMONDS_PER_POINT))

    @staticmethod
    async def credit(game, uid, oid, points):
        event = "megax/" + oid
        amount = points * DIAMONDS_PER_POINT
        async with game.locks[uid]:
            old = await game.db.call(game.db.receipt, uid, event)
            if old:
                if old["delta"]["diamonds"] != amount:
                    raise web.HTTPError(409)
                return
            current = await game.load(uid)
            updated = clone(current)
            updated["rev"] += 1
            updated["account"]["diamonds"] += amount
            receipt = game.ledger(
                uid,
                updated,
                current["account"],
                "Mega X 测试点兑换",
                {"points": points},
                event,
            )
            await game.db.write([("u", uid, 0, updated), receipt])
            game.users[uid] = updated


def delivery_server(game, path):
    from tornado.netutil import bind_unix_socket

    server = HTTPServer(
        web.Application([(r"/credit", DiamondCredit)], game=game), max_body_size=1024
    )
    server.add_socket(bind_unix_socket(path, mode=0o600))
    return server


class Health(web.RequestHandler):
    def get(self):
        if self.settings["game"].db.failed:
            raise web.HTTPError(503)
        self.finish({"status": "ok", "version": gd.VERSION})


def application(game, accounts):
    return web.Application(
        [
            (r"/api/health", Health),
            (r"/return.js", ReturnScript),
            (r"/ws/([0-9]{6})", Socket),
            (r"/api/(.*)", API),
            (r"/(.*)", Public, {"path": str(gd.PUBLIC)}),
        ],
        game=game,
        accounts=accounts,
        websocket_max_message_size=4096,
        websocket_ping_interval=25,
        websocket_ping_timeout=20,
    )


async def run():
    game = gd.Game("guandan")
    accounts = Portal()
    server = HTTPServer(application(game, accounts), max_body_size=8192)
    credit = delivery_server(game, "/delivery/credit.sock")
    server.listen(7332, address="172.17.0.1")
    for fn, interval in [
        (accounts.sweep, 25000),
        (game.db.keepalive, 60000),
        (game.expire_cache, 60000),
        (game.matching.sweep, 3000),
    ]:
        PeriodicCallback(fn, interval).start()
    try:
        await asyncio.Event().wait()
    finally:
        credit.stop()
        server.stop()
        game.db.close()


if __name__ == "__main__":
    asyncio.run(run())
