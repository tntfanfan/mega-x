"""Payment and shared balance invariants, always in temporary SQLite databases."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
import tempfile
import unittest
import sqlite3

from fastapi import HTTPException
from pydantic import ValidationError
from billing import SandboxBilling, Decision, SummaryTask, TopUp
from exchange import TestWallet, Order


class BillingTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "credits.sqlite"
        self.wallet = TestWallet(self.path)
        self.wallet.roster("a", "metal-max", [("p", "Pilot")])
        self.bill = SandboxBilling(self.wallet)
        self.order = TopUp(account="a", request_id="a" * 16, channel="wechat", yuan=10)
        self.game = Order(
            account="a", game="metal-max", role="p", points=1, request_id="g" * 16
        )
        self.ai = SummaryTask(
            account="a",
            request_id="t" * 16,
            text="测试钱包。测试钱包可在游戏和 AI Native 通用。",
        )
        self.pay = Decision(account="a", action="simulate")

    def create(self):
        return self.bill.create("a", self.order)["order_id"]

    def test_both_channels_and_both_consumers(self):
        self.assertEqual(self.wallet.view("a", "metal-max")["points"], 100)
        oid = self.create()
        self.assertEqual(self.bill.view("a")["points"], 100)
        self.assertEqual(self.create(), oid)
        self.bill = SandboxBilling(TestWallet(self.path))
        self.assertEqual(self.bill.view("a")["pending"]["id"], oid)
        self.assertEqual(self.bill.decide("a", oid, self.pay)["points"], 110)
        self.order = self.order.model_copy(
            update=dict(channel="alipay", yuan=1, request_id="b" * 16)
        )
        self.assertEqual(self.bill.decide("a", self.create(), self.pay)["points"], 111)
        self.assertEqual(self.bill.run_ai("a", self.ai)["points"], 110)
        self.assertTrue(self.bill.run_ai("a", self.ai)["summary"])
        state = self.wallet.exchange("a", self.game)
        self.assertEqual(
            (state["points"], state["roles"][0]["coins"], state["revision"]),
            (109, 10, 4),
        )
        view = self.bill.view("a")
        self.assertEqual(view["points"], 109)
        self.assertCountEqual(
            [o["kind"] for o in view["history"]],
            ["wechat", "alipay", "ai", "metal-max"],
        )
        self.assertEqual(self.bill.view("b")["history"], [])

    def test_double_pay_and_racing_consumers(self):
        oid = self.create()
        with ThreadPoolExecutor(8) as pool:
            states = list(
                pool.map(
                    lambda n: self.bill.decide("a", oid, self.pay)["points"], range(16)
                )
            )
        self.assertEqual(states, [110] * 16)
        self.wallet.exchange(
            "a", self.game.model_copy(update={"points": 109, "request_id": "d" * 16})
        )

        def spend(n):
            try:
                if n % 2:
                    self.bill.run_ai("a", self.ai)
                else:
                    self.wallet.exchange("a", self.game)
                return 200
            except HTTPException as exc:
                return exc.status_code

        with ThreadPoolExecutor(8) as pool:
            states = list(pool.map(spend, range(16)))
        self.assertEqual(states.count(200), 8)
        self.assertEqual(states.count(409), 8)
        self.assertEqual(self.bill.view("a")["points"], 0)

    def test_cancel_and_expiry(self):
        oid = self.create()
        self.bill.decide("a", oid, Decision(account="a", action="cancel"))
        self.assertEqual(self.bill.decide("a", oid, self.pay)["state"], "cancelled")
        self.order = self.order.model_copy(update={"request_id": "y" * 16})
        with patch("billing.time.time", return_value=2000):
            oid = self.create()
        with patch("billing.time.time", return_value=2900):
            self.assertEqual(self.bill.decide("a", oid, self.pay)["state"], "expired")
        self.assertEqual(self.bill.view("a")["points"], 100)

    def test_wrong_account_invalid_input_and_reused_keys(self):
        for change in [
            {"yuan": 0},
            {"yuan": True},
            {"yuan": 1.5},
            {"yuan": 1001},
            {"channel": "cash"},
            {"points": 123},
        ]:
            with self.assertRaises(ValidationError):
                TopUp(**{**self.order.model_dump(), **change})
        oid = self.create()
        with self.assertRaises(HTTPException):
            self.bill.decide("b", oid, self.pay)
        with self.assertRaises(HTTPException):
            self.bill.decide("b", oid, Decision(account="b", action="simulate"))
        with self.assertRaises(HTTPException):
            self.bill.create("a", self.order.model_copy(update={"yuan": 9}))
        with self.assertRaises(HTTPException):
            self.bill.create(
                "a", self.order.model_copy(update={"request_id": "y" * 16})
            )
        with self.assertRaises(HTTPException):
            self.bill.run_ai("b", self.ai)
        self.bill.run_ai("a", self.ai)
        with self.assertRaises(HTTPException):
            self.bill.run_ai("a", self.ai.model_copy(update={"text": "changed"}))
        self.assertEqual(self.bill.view("a")["points"], 99)

    def test_reject_bad_receipts_and_rollback(self):
        oid = self.create()
        cashier = self.bill.cashier
        with patch.object(cashier, "notice", return_value=(b"{}", b"bad")):
            with self.assertRaises(HTTPException):
                self.bill.decide("a", oid, self.pay)
        wrong = cashier.notice(dict(id=oid, channel="wechat", yuan=1))
        with patch.object(cashier, "notice", return_value=wrong):
            with self.assertRaises(HTTPException):
                self.bill.decide("a", oid, self.pay)
        with self.wallet.database() as db:
            db.execute("""CREATE TRIGGER failure BEFORE UPDATE ON test_topups
                    BEGIN SELECT RAISE(ABORT,'failure'); END""")
        with self.assertRaises(sqlite3.IntegrityError):
            self.bill.decide("a", oid, self.pay)
        state = self.bill.view("a")
        self.assertEqual((state["points"], state["pending"]["id"]), (100, oid))
