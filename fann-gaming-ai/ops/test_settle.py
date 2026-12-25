"""Use python -m unittest discover -s frontend/mega-x/fann-gaming-ai/ops from lgh."""

import json
from pathlib import Path
from types import SimpleNamespace
import sqlite3
import tempfile
import unittest
from unittest.mock import Mock, patch

from backend.deai.store_isc import StoreIsc

from plugins.db.durable_store import DurableStore
from backend.deai.logic.auction_house import IscMoneyPort
import ports
from settle import exchange


class SettlementFixture:
    def setUp(self):
        self.order = dict(
            user="user-" + "a" * 24,
            email="fann-test-00000000@example.test",
            wallet=1,
            account=10001,
            role="Player-10002",
            name="FannQA01",
        )
        self.before = dict(
            amount=500000, quota=5000000, used=0, requests=0, cny="10.00"
        )
        self.after = dict(self.before, quota=4500000, cny="9.00")
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "game.sqlite"
        self.enterContext(patch.object(StoreIsc, "DIRECTORY", self.path.parent))

        def connect():
            c = sqlite3.connect(self.path)
            c.row_factory = sqlite3.Row
            return c

        self.db = connect()
        self.addCleanup(self.db.close)
        self.db.executescript("""
        CREATE TABLE user001(id INTEGER PRIMARY KEY,user TEXT,pwd TEXT);
        CREATE TABLE character_index(account_id INTEGER PRIMARY KEY,char_ids TEXT);
        CREATE TABLE player(id INTEGER PRIMARY KEY,nick_name TEXT,cash INTEGER);
        CREATE TABLE storage_receipt(id TEXT PRIMARY KEY, created_at INTEGER);
        INSERT INTO user001 VALUES (10001,'fanntest00000000@example.test','game-derived');
        INSERT INTO character_index VALUES(10001,'[10002]');
        INSERT INTO player VALUES(10002,'FannQA01',1000000);
        """)
        self.store = DurableStore(
            SimpleNamespace(
                config=SimpleNamespace(online=True, db_account_per_table=2000000)
            ),
            connect,
            "sqlite",
        )
        IscMoneyPort(self.store.game, self.store).setup()
        self.proof = ports.binding("game-derived", self.order)
        self.client = Mock()
        self.saves = []

    def debit(self, read=None):
        return ports.debit(
            self.client,
            self.order,
            self.before,
            self.saves[-1] if self.saves else None,
            self.saves.append,
            read or (lambda: self.after),
        )

    def grant(self):
        return ports.game("grant", self.order, self.proof, True, self.store)


class SettlementTests(SettlementFixture, unittest.TestCase):
    def test_debit_once(self):
        self.assertEqual(self.debit(), self.debit())
        self.client.admin.assert_called_once_with(
            "POST",
            "/api/user/manage",
            dict(id=1, action="add_quota", mode="subtract", value=500000),
        )
        self.assertEqual([i["state"] for i in self.saves], ["submitting", "paid"])

    def test_timeout_does_not_retry(self):
        self.client.admin.side_effect = TimeoutError
        with self.assertRaises(TimeoutError):
            self.debit()
        with self.assertRaises(ValueError):
            self.debit()
        self.assertEqual(self.client.admin.call_count, 1)

    def test_balance_gates(self):
        with self.assertRaises(ValueError):
            self.debit(lambda: self.before)
        with self.assertRaises(ValueError):
            self.debit()
        self.assertEqual(self.saves[-1]["state"], "submitting")
        self.saves.clear()
        self.before["quota"] = 1
        with self.assertRaises(ValueError):
            self.debit()
        self.assertEqual(self.client.admin.call_count, 1)

    def test_grant_retry_returns_same_receipt(self):
        a = self.grant()
        self.assertEqual(a["cash"], 1000010)
        self.assertEqual(self.grant(), a)
        self.assertEqual(
            self.db.execute("select count(*) from auction_cash_journal").fetchone()[0],
            1,
        )
        self.assertEqual(
            self.db.execute("select count(*) from storage_receipt").fetchone()[0], 1
        )

    def test_ownership_and_payment_required(self):
        with self.assertRaises(ValueError):
            ports.game("grant", self.order, self.proof, False, self.store)
        with self.assertRaises(ValueError):
            ports.game("grant", self.order, "wrong", True, self.store)
        with self.db:
            self.db.execute("UPDATE character_index SET char_ids='[]'")
        with self.assertRaises(ValueError):
            self.grant()
        self.assertEqual(
            self.db.execute("select cash from player").fetchone()[0], 1000000
        )

    def test_game_rollback(self):
        self.db.execute(
            "CREATE TRIGGER crash BEFORE INSERT ON storage_receipt BEGIN SELECT RAISE(ABORT,'failed'); END"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.grant()
        self.assertEqual(
            self.db.execute("select cash from player").fetchone()[0], 1000000
        )
        self.assertEqual(
            self.db.execute("select count(*) from auction_cash_journal").fetchone()[0],
            0,
        )

    def test_recover_after_grant_response_lost(self):
        state = {"state": "new", "proof": self.proof, "ref": ports.validate(self.order)}

        def call(target, **args):
            if target == "game":
                result = ports.game(store=self.store, **args)
                if args["action"] == "grant":
                    raise TimeoutError
                return result
            if args["action"] == "debit":
                state["state"] = self.debit()["state"]
            if args["action"] == "complete":
                state["state"] = "delivered"
            return dict(state)

        self.assertEqual(exchange(self.order, False, call)["website"]["state"], "new")
        with self.assertRaises(TimeoutError):
            exchange(self.order, True, call)
        result = exchange(self.order, True, call)
        self.assertEqual(result["website"]["state"], "delivered")
        self.assertNotIn("proof", json.dumps(result))
        self.assertEqual(self.client.admin.call_count, 1)
        self.assertEqual(result["game"]["cash"], 1000010)
        self.assertEqual(exchange(self.order, True, call), result)
