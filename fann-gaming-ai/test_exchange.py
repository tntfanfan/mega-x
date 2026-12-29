"""Run with python fann-gaming-ai/test_exchange.py after build-test.mjs."""

import asyncio
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
from exchange import Order, TestWallet
from games import MEGA


class TestExchange(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        os.environ.update(
            FANN_DATA=cls.tmp.name,
            FANN_SITE=str(
                Path(__file__).resolve().parent.parent / "node_modules/.fann-test"
            ),
        )
        import preview

        cls.app = preview
        cls.client = TestClient(
            preview.app, base_url=MEGA, headers={"Origin": MEGA, "X-Fann": "1"}
        )

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        cls.tmp.cleanup()

    def setUp(self):
        self.order = dict(
            account="test1",
            game="metal-max",
            role="Player-55",
            points=3,
            request_id="a" * 16,
        )

    def test_public_surface(self):
        c = self.client
        self.assertEqual(c.get("/zh/fann-gaming-ai/").status_code, 200)
        self.assertTrue(c.get("/store-api/catalog").json()["identity"])
        current = c.get("/store-api/catalog?guandan_client=1").json()["games"]
        self.assertEqual([g["id"] for g in current[:3]], ["metal-max","foreal","guandan"])
        self.assertEqual(current[1]["web"], "/foreal/")
        self.assertEqual(current[2]["web"], "/store-test/guandan/")
        public = [g["id"] for g in c.get("/store-api/catalog").json()["games"]]
        self.assertEqual(public[:3], ["metal-max", "foreal", "guandan"])
        self.assertEqual(public.count("guandan"), 1)
        self.assertEqual(public, [g["id"] for g in current])
        legacy = c.get("/store-api/catalog?guandan_client=0").json()["games"]
        self.assertEqual(public, [g["id"] for g in legacy])
        self.assertNotIn("wyqxx", public)
        self.assertNotIn("wyqxx", [g["id"] for g in current])
        self.assertEqual(c.get("/offline/guandan").status_code, 404)
        for p in ["auth/login", "save", "upload", "auth/trial", "revert/orbit"]:
            self.assertIn(c.post("/store-api/" + p).status_code, (404, 405))
        self.assertEqual(c.get("/fann-admin/").status_code, 404)
        self.assertEqual(c.get("/store-api/wallet/metal-max").status_code, 401)
        self.assertEqual(c.get("/store-api/watch/metal-max").status_code, 401)
        self.assertEqual(
            c.post("/store-api/exchange", json=self.order).status_code, 401
        )
        self.assertEqual(c.post("/store-api/roles/metal-max").status_code, 401)
        self.assertEqual(
            c.post(
                "/store-api/exchange",
                json=self.order,
                headers={"origin": "https://external.test"},
            ).status_code,
            403,
        )
        self.assertEqual(c.get("/demo/orbit").status_code, 200)
        self.assertEqual(c.get("/offline/orbit").status_code, 200)
        self.assertEqual(c.get("/demo/metal-max").status_code, 404)

    def test_checkout_requires_session_origin_and_order_ownership(self):
        c = self.client
        base = "/store-api/billing"
        payload = dict(account="checkout", request_id="x" * 16, channel="wechat", yuan=5)
        self.assertEqual(c.get(base).status_code, 401)
        self.assertEqual(c.post(base + "/orders", json=payload).status_code, 401)
        self.assertEqual(c.post(base + "/orders/other", json=dict(account="checkout", action="simulate")).status_code, 401)
        with patch.object(self.app, "platform", AsyncMock(return_value=dict(user=dict(id="checkout")))):
            for headers in ({"origin": "https://external.test"}, {"x-fann": ""}):
                self.assertEqual(c.post(base + "/orders", json=payload, headers=headers).status_code, 403)
            opened = c.post(base + "/orders", json=payload).json()
            self.assertEqual(opened["points"], 100)
            url = base + "/orders/" + opened["order_id"]
            decision = dict(account="checkout", action="simulate")
            self.assertEqual(c.post(url, json=dict(decision, yuan=1000)).status_code, 422)
            self.assertEqual(c.post(url, json=decision).json()["points"], 105)
            job = dict(account="checkout", request_id="a" * 16, text="A test.")
            self.assertEqual(c.post(base + "/ai-native/summary", json=job).json()["points"], 104)
            self.assertEqual(c.get("/store-api/wallet/metal-max").json()["points"], 104)

    def test_receipts_only_wake_their_own_account_after_commit(self):
        async def scenario():
            a, b = "watcher-a", "watcher-b"
            self.app.wallet.roster(a, "metal-max", [("Player-55", "Ada")])
            self.app.wallet.view(a, "metal-max")
            channels = [self.app.changes(uid) for uid in (a, a, b)]
            try:
                for stream in channels:
                    self.assertEqual(await anext(stream), "data: refresh\n\n")
                with self.assertRaises(HTTPException):
                    await self.app.exchange(
                        Order(**dict(self.order, account=a, role="wrong")), a
                    )
                self.assertFalse(any(e.is_set() for e in self.app.subscribers[a]))
                await self.app.exchange(Order(**dict(self.order, account=a)), a)
                for stream in channels[:2]:
                    self.assertEqual(
                        await asyncio.wait_for(anext(stream), 1), "data: refresh\n\n"
                    )
                self.assertEqual(
                    self.app.wallet.view(a, "metal-max")["roles"][0]["coins"], 30
                )
                self.assertFalse(any(e.is_set() for e in self.app.subscribers[b]))
            finally:
                for stream in channels:
                    await stream.aclose()
            self.assertFalse(self.app.subscribers)

        asyncio.run(scenario())

    def test_authenticated_role_exchange(self):
        c = self.client
        with patch.object(
            self.app, "platform", AsyncMock(return_value=dict(user=dict(id="test1")))
        ), patch.object(
            self.app,
            "metal_roles",
            AsyncMock(return_value=[("Player-55", "Ada"), ("Player-77", "Kai")]),
        ):
            get = lambda: c.get("/store-api/wallet/metal-max").json()
            pay = lambda **fields: c.post(
                "/store-api/exchange", json={**self.order, **fields}
            )
            self.assertEqual(get()["roles"], [])
            self.assertEqual(pay().status_code, 403)
            self.assertEqual(c.post("/store-api/roles/metal-max").status_code, 200)
            for value in [0, -1, 1.5, True, "2", 100001]:
                self.assertEqual(pay(points=value).status_code, 422)
            self.assertEqual(pay(coins=300).status_code, 422)
            self.assertEqual(pay(account="test2").status_code, 409)
            self.assertEqual(pay(role="other").status_code, 403)
            self.assertEqual(pay(points=101).status_code, 409)
            self.assertEqual(pay(game="orbit").status_code, 404)
            self.assertEqual(get()["points"], 100)
            self.assertEqual(pay().status_code, 200)
            self.assertEqual(pay().status_code, 200)
            self.assertEqual(pay(role="Player-77").status_code, 409)
            self.assertEqual(
                pay(role="Player-77", points=1, request_id="b" * 16).status_code, 200
            )
            result = get()
            self.assertEqual(result["points"], 96)
            self.assertEqual([r["coins"] for r in result["roles"]], [30, 10])
            self.assertEqual(len(result["orders"]), 2)
            self.app.wallet.roster("test1", "metal-max", [("Player-77", "Kai")])
            self.assertEqual(pay(request_id="d" * 16).status_code, 403)
            self.assertEqual(self.app.wallet.view("other", "metal-max")["orders"], [])

    def test_racing_orders_and_duplicate_delivery(self):
        book = TestWallet(Path(self.tmp.name) / "race.db")
        book.roster("test1", "metal-max", [("Player-55", "Ada")])
        book.view("test1", "metal-max")

        def attempt(n):
            try:
                book.exchange(
                    "test1",
                    Order(
                        **{**self.order, "points": 60, "request_id": str(n % 2) * 16}
                    ),
                )
                return 200
            except HTTPException as e:
                return e.status_code

        with ThreadPoolExecutor(8) as pool:
            result = list(pool.map(attempt, range(16)))
        self.assertEqual(result.count(200), 8)
        self.assertEqual(result.count(409), 8)
        state = book.view("test1", "metal-max")
        self.assertEqual(
            (state["points"], state["roles"][0]["coins"], len(state["orders"])),
            (40, 600, 1),
        )

    def test_credit_failure_rolls_back_debit(self):
        book = TestWallet(Path(self.tmp.name) / "rollback.db")
        book.roster("test1", "metal-max", [("Player-55", "Ada")])
        original = book.view("test1", "metal-max")
        with book.database() as db:
            db.execute(
                """CREATE TRIGGER fail_credit BEFORE UPDATE OF coins ON test_roles
                       BEGIN SELECT RAISE(ABORT, 'simulated failure'); END"""
            )
        with self.assertRaises(sqlite3.IntegrityError):
            book.exchange("test1", Order(**self.order))
        self.assertEqual(original, book.view("test1", "metal-max"))

    def test_game_protocol(self):
        ws = AsyncMock()
        ws.__aenter__.return_value = ws
        ws.__aiter__.return_value = [
            json.dumps({"uri": "heartbeat"}),
            json.dumps(
                {
                    "uri": "controller.user.register",
                    "code": 200,
                    "data": {"characters": [{"uid": "Player-1", "nickname": "Joy"}]},
                }
            ),
        ]
        with patch.object(self.app, "connect", return_value=ws):
            roles = asyncio.run(
                self.app.metal_roles(
                    {"email": "test@example.test", "password": "derived-only"}
                )
            )
        self.assertEqual(roles, [("Player-1", "Joy")])
        ws.send.assert_awaited_once()
        self.assertEqual(
            json.loads(ws.send.await_args.args[0])["data"],
            {"email": "test@example.test", "crypto_pwd": "derived-only"},
        )


if __name__ == "__main__":
    unittest.main()
