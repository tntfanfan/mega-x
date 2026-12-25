"""Offline QA identity, temporary SQLite ledgers, one real loopback WebSocket."""

import asyncio
from contextlib import suppress
import json
from pathlib import Path
import sqlite3
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from websockets.asyncio.server import serve

from backend.deai.logic.auction_contract import AuctionContractService
from backend.deai.logic.auction_house import IscMoneyPort
from backend.deai.model.dynamic.player_model import PlayerModel
from backend.deai.store_isc import StoreIsc
from plugins.db.durable_store import DurableStore
from plugins.mvc.base import Base, MVCDBType

import ports
from settle import exchange as settle_exchange
from test_settle import SettlementFixture

HERE = Path(__file__).resolve().parent
CLIENT = HERE.parents[2] / "phaser3/metal-max/js/test-support/TestSupportStoreIsc.mjs"
with patch.object(sys, "path", [str(HERE.parent), *sys.path]):
    from exchange import Order, TestWallet


class OnlineIscTests(SettlementFixture, unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        super().setUp()
        self.role = self.order["role"]
        self.account = self.order["user"]
        self.ref = ports.validate(self.order)
        self.assertIsNone(StoreIsc.configured())
        (self.path.parent / "allow.json").write_text(
            json.dumps({"user": self.account, "role": self.role}), encoding="utf8"
        )
        self.inbox = StoreIsc.configured()
        self.events = asyncio.Queue()
        self.online = False

        def send(uid, msg):
            self.assertEqual(uid, self.role)
            if self.online:
                self.events.put_nowait(msg)

        self.game = SimpleNamespace(
            get_nowtime=lambda: 0,
            online_uids=lambda: [self.role] if self.online else [],
            get_player_by_uid=lambda uid: (
                SimpleNamespace(model=self.model) if uid == self.role else None
            ),
            send=send,
            log=self.fail,
            config=self.store.game.config,
        )
        # Distinct settlement and GameThread connections, sharing only the test DB.
        self.reader = DurableStore(self.game, self.store.connect_factory, "sqlite")
        self.game.durable_store = self.reader
        self.model = PlayerModel(self.game, self.inbox.qid, MVCDBType.MEMORY)
        self.model.install_committed_cash(1000000, 0, self.role)
        self.online = True

    def notify(self):
        return ports.game("notify", self.order, self.proof, True, self.store)

    def test_reject_unpaid_wrong_role_or_missing_receipt(self):
        with self.assertRaises(ValueError):
            ports.game("notify", self.order, self.proof, False, self.store)
        with self.assertRaises(ValueError):
            self.notify()
        with self.assertRaises(ValueError):
            self.inbox.publish(self.ref, "Player-9999")
        with self.assertRaises(ValueError):
            self.inbox.publish(self.ref.replace("qa1", "../qa1"), self.role)
        self.inbox.publish(self.ref, self.role)
        with self.assertRaises(ValueError):
            self.inbox.drain(self.game, self.reader)
        self.assertTrue(self.events.empty())
        self.assertEqual(self.model.cash, 1000000)

    def test_rollback_cannot_notify(self):
        self.db.execute(
            "CREATE TRIGGER crash BEFORE INSERT ON storage_receipt BEGIN SELECT RAISE(ABORT,'failed'); END"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.grant()
        self.assertFalse(list(self.path.parent.glob("*.ready")))
        self.assertEqual(self.model.cash, 1000000)

    def test_failed_publication_can_recover_without_regranting(self):
        with patch.object(StoreIsc, "publish", side_effect=OSError):
            with self.assertRaises(OSError):
                self.grant()
        self.assertTrue(self.events.empty())
        self.assertEqual(self.model.cash, 1000000)
        self.assertEqual(self.notify()["cash"], 1000010)
        self.inbox.drain(self.game, self.reader)
        self.assertEqual(self.events.qsize(), 2)
        self.notify()
        self.inbox.drain(self.game, self.reader)
        self.assertEqual(self.events.qsize(), 2)
        self.assertEqual(self.model.cash, 1000010)
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM auction_cash_journal").fetchone()[0],
            1,
        )

    def test_marker_is_scoped_to_the_configured_role(self):
        self.grant()
        other = StoreIsc(self.path.parent, self.account, "Player-9999")
        other.drain(self.game, self.reader)
        self.assertTrue(self.events.empty())
        self.assertEqual(self.model.cash, 1000000)
        self.inbox.drain(self.game, self.reader)
        self.assertEqual(self.model.cash, 1000010)

    async def test_single_player_game_does_not_start_watcher(self):
        self.grant()
        self.game.config.online = False
        await asyncio.wait_for(self.inbox.watch(self.game), 1)
        self.assertTrue(self.events.empty())
        self.assertEqual(self.model.cash, 1000000)

    def test_committed_while_offline_updates_cache_quietly(self):
        self.grant()
        self.online = False
        self.game.get_player_by_uid = lambda uid: None
        with patch.object(
            Base, "model_cache", {f"Player_{self.inbox.qid}": self.model}
        ):
            self.inbox.drain(self.game, self.reader)
        self.assertTrue(self.events.empty())
        self.assertEqual(self.model.cash, 1000010)

    def test_late_delivery_after_normal_spend_reads_latest_cash(self):
        self.grant()
        with self.store.transaction() as tx:
            IscMoneyPort(self.store.game, self.store).apply(
                tx, {self.role: -17}, "purchase"
            )
            tx.flush()
        self.inbox.drain(self.game, self.reader)
        self.assertEqual(self.model.cash, 999993)
        self.assertEqual(self.events.get_nowait()["data"]["revenue"], 999993)
        self.assertEqual(self.events.get_nowait()["data"]["revenue"], 999993)
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM auction_cash_journal").fetchone()[0],
            2,
        )

    def test_conflicting_receipt_cannot_change_cache(self):
        self.grant()
        with self.db:
            self.db.execute("UPDATE auction_cash_journal SET owner='Player-9999'")
        with self.assertRaises(ValueError):
            self.inbox.drain(self.game, self.reader)
        self.assertTrue(self.events.empty())
        self.assertEqual(self.model.cash, 1000000)

    async def test_connected_exchange(self):
        wallet = TestWallet(self.path.parent / "test-points.sqlite")
        wallet.roster(
            self.account,
            "metal-max",
            [(self.role, self.order["name"]), ("Player-9999", "Other")],
        )
        order = Order(
            account=self.account,
            role=self.role,
            game="metal-max",
            points=1,
            request_id="local-acceptance-01",
        )
        self.assertEqual(wallet.view(self.account, order.game)["points"], 100)
        state = dict(ref=self.ref, state="new", proof=self.proof)

        def local_call(target, **args):
            # Only the website leg is substituted. Every game operation gets
            # the temporary SQLite store explicitly, including retries.
            if target == "game":
                self.assertEqual(self.store.dialect, "sqlite")
                return ports.game(store=self.store, **args)
            self.assertEqual(target, "website")
            self.assertEqual(args["order"], self.order)
            if args["action"] == "debit":
                self.assertEqual(state["state"], "new")
                paid = wallet.exchange(self.account, order)
                self.assertEqual(paid["points"], 99)
                self.assertEqual([r["coins"] for r in paid["roles"]], [10, 0])
                self.assertEqual(paid["orders"][0]["request_id"], order.request_id)
                state.update(state="paid")
            elif args["action"] == "complete":
                self.assertEqual(args["delivery"]["role"], order.role)
                self.assertEqual(args["delivery"]["ref"], self.ref)
                state.update(state="delivered")
            else:
                self.assertEqual(args["action"], "check")
            return dict(state)

        contracts = AuctionContractService.for_game(self.game)
        self.assertEqual(contracts.balance(self.role)["available"], self.model.cash)
        connections = 0
        result = asyncio.get_running_loop().create_future()

        async def session(ws):
            nonlocal connections
            connections += 1
            try:
                await ws.send(
                    json.dumps(
                        dict(
                            uri="fixture.open",
                            uid=self.role,
                            data=dict(cash=self.model.cash),
                        )
                    )
                )
                self.assertEqual(json.loads(await ws.recv()), {"ready": self.role})
                start = asyncio.get_running_loop().time()
                delivery = settle_exchange(self.order, execute=True, call=local_call)
                self.assertEqual(delivery["website"]["state"], "delivered")
                for uri in ("change_revenue", "store_isc_received"):
                    event = await asyncio.wait_for(self.events.get(), 2)
                    self.assertEqual(event["uri"], uri)
                    await ws.send(json.dumps(event))
                request = json.loads(await ws.recv())
                self.assertEqual(request["uid"], self.role)
                self.assertEqual(request["uri"], "controller.auction.house")
                self.assertEqual(request["method"], "GET")
                self.assertEqual(request["data"]["action"], "balance")
                balance = contracts.balance(self.role)
                await ws.send(
                    json.dumps(
                        dict(
                            code=200,
                            uid=self.role,
                            uri=request["uri"],
                            request_id=request["data"]["request_id"],
                            data=dict(action="balance", **balance),
                        )
                    )
                )
                await ws.wait_closed()
                result.set_result(
                    round((asyncio.get_running_loop().time() - start) * 1000)
                )
            except Exception as exc:
                result.set_exception(exc)
                await ws.close()

        watcher = asyncio.create_task(self.inbox.watch(self.game))
        try:
            async with serve(session, "127.0.0.1", 0) as server:
                port = server.sockets[0].getsockname()[1]
                proc = await asyncio.create_subprocess_exec(
                    "node",
                    str(CLIENT),
                    str(port),
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                try:
                    out, err = await asyncio.wait_for(proc.communicate(), 20)
                finally:
                    if proc.returncode is None:
                        proc.kill()
                        await proc.wait()
                if result.done():
                    result.result()
                self.assertEqual(proc.returncode, 0, err.decode("utf8", "replace"))
                elapsed = await asyncio.wait_for(result, 2)
        finally:
            watcher.cancel()
            with suppress(asyncio.CancelledError):
                await watcher
        receipt = json.loads(out)
        self.assertEqual(connections, 1)
        self.assertEqual(receipt["before"], 1000000)
        self.assertEqual(receipt["cash"], 1000010)
        self.assertEqual(receipt["market"], self.model.cash)
        settle_exchange(self.order, execute=True, call=local_call)
        self.assertEqual(wallet.view(self.account, order.game)["points"], 99)
        self.notify()
        self.inbox.drain(self.game, self.reader)
        self.assertTrue(self.events.empty())
        for table in ("storage_receipt", "auction_cash_journal"):
            self.assertEqual(
                self.db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], 1
            )
        print(
            f"FannQA01 | test points 100 -> 99 | 1 WebSocket | {elapsed} ms | {receipt['notice']}"
        )
