"""Mega X sandbox. Only the test store imports this module. No payment network."""

import hashlib
import hmac
import json
import re
import secrets
import time
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from diamonds import DIAMONDS_PER_POINT, MAX_POINTS, player_id

JADE_PER_POINT = 10


class RequestKey(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", str_strip_whitespace=True)
    account: str = Field(min_length=1, max_length=256)
    request_id: str = Field(pattern=r"^[a-z0-9-]{16,64}$")


class TopUp(RequestKey):
    channel: Literal["wechat", "alipay"]
    yuan: int = Field(ge=1, le=1000)


class Decision(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    account: str = Field(min_length=1, max_length=256)
    action: Literal["simulate", "cancel"]


class SummaryTask(RequestKey):
    text: str = Field(min_length=1, max_length=700)


class DiamondOrder(RequestKey):
    points: int = Field(ge=1, le=MAX_POINTS)


class SandboxCashier:
    """Emulate channel notifications in-process. No public callback or client-set amount."""

    def __init__(self):
        self.keys = {name: secrets.token_bytes(32) for name in ("wechat", "alipay")}

    def notice(self, row):
        channel = row["channel"]
        body = json.dumps(
            dict(
                id=row["id"],
                channel=channel,
                fen=row["yuan"] * 100,
                txn=f"sim-{channel}-{row['id']}",
                status="paid",
                currency="CNY",
            ),
            sort_keys=True,
        ).encode()
        return body, hmac.digest(self.keys[channel], body, "sha256")

    def verify(self, row, body, signature):
        expected = hmac.digest(self.keys[row["channel"]], body, "sha256")
        if not hmac.compare_digest(signature, expected):
            raise HTTPException(400, "测试回执无效")
        msg = json.loads(body)
        if (
            msg["id"] != row["id"]
            or msg["channel"] != row["channel"]
            or msg["status"] != "paid"
            or msg["currency"] != "CNY"
            or msg["fen"] != row["yuan"] * 100
            or not msg["txn"]
        ):
            raise HTTPException(409, "测试回执与订单不符")
        return msg["txn"]


class SandboxBilling:
    AI_COST = 1
    LIFETIME = 900

    def __init__(self, wallet):
        self.wallet = wallet
        self.cashier = SandboxCashier()
        with wallet.database() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS test_topups (
                    id TEXT PRIMARY KEY, account TEXT NOT NULL, request_id TEXT NOT NULL,
                    channel TEXT NOT NULL CHECK(channel IN ('wechat','alipay')),
                    yuan INTEGER NOT NULL CHECK(yuan BETWEEN 1 AND 1000),
                    state TEXT NOT NULL CHECK(state IN ('pending','paid','cancelled','expired')),
                    created REAL NOT NULL, expires REAL NOT NULL, updated REAL NOT NULL,
                    txn TEXT UNIQUE, UNIQUE(account, request_id));
                CREATE UNIQUE INDEX IF NOT EXISTS one_checkout ON test_topups(account)
                    WHERE state='pending';
                CREATE TABLE IF NOT EXISTS test_ai_usage (
                    account TEXT, request_id TEXT, digest TEXT NOT NULL,
                    points INTEGER NOT NULL CHECK(points>0), created REAL NOT NULL,
                    PRIMARY KEY(account,request_id));
                CREATE TABLE IF NOT EXISTS test_guandan (
                    id TEXT PRIMARY KEY, account TEXT NOT NULL, request_id TEXT NOT NULL,
                    points INTEGER NOT NULL CHECK(points>0), diamonds INTEGER NOT NULL CHECK(diamonds>0),
                    created REAL NOT NULL, checked REAL NOT NULL DEFAULT 0,
                    delivered REAL, UNIQUE(account,request_id));
                CREATE UNIQUE INDEX IF NOT EXISTS one_delivery ON test_guandan(account)
                    WHERE delivered IS NULL;
                CREATE TABLE IF NOT EXISTS test_wyqxx_orders (
                    account TEXT NOT NULL, request_id TEXT NOT NULL, created REAL NOT NULL,
                    points INTEGER NOT NULL CHECK(points>0), jade INTEGER NOT NULL CHECK(jade>0),
                    PRIMARY KEY(account,request_id));
                CREATE TABLE IF NOT EXISTS test_wyqxx_save (
                    account TEXT PRIMARY KEY, revision INTEGER NOT NULL, game TEXT NOT NULL,
                    spent INTEGER NOT NULL CHECK(spent>=0), created REAL NOT NULL,
                    last_update TEXT NOT NULL);
            """)

    @staticmethod
    def begin(db, uid, account):
        if account != uid:
            raise HTTPException(409, "账号已变更，请刷新")
        db.execute("BEGIN IMMEDIATE")
        now = time.time()
        db.execute("INSERT OR IGNORE INTO test_wallet VALUES(?,100)", (uid,))
        db.execute(
            """UPDATE test_topups SET state='expired',updated=expires
            WHERE account=? AND state='pending' AND expires<=?""",
            (uid, now),
        )
        return now

    @classmethod
    def snapshot(cls, db, uid):
        points = db.execute(
            "SELECT points FROM test_wallet WHERE account=?", (uid,)
        ).fetchone()[0]
        rows = db.execute(
            """
            SELECT channel AS kind,id,yuan AS points,state,updated AS stamp,expires,'' AS target
            FROM test_topups WHERE account=?
            UNION ALL SELECT 'ai',request_id,-points,'paid',created,NULL,'' FROM test_ai_usage WHERE account=?
            UNION ALL SELECT game,request_id,-points,'paid',created,NULL,name FROM test_orders WHERE account=?
            UNION ALL SELECT 'guandan',id,-points,
                CASE WHEN delivered IS NULL THEN 'delivering' ELSE 'paid' END,
                created,NULL,diamonds FROM test_guandan WHERE account=?
            UNION ALL SELECT 'wyqxx',request_id,-points,'paid',created,NULL,jade
                FROM test_wyqxx_orders WHERE account=?
            ORDER BY stamp DESC, id LIMIT 25
        """,
            (uid, uid, uid, uid, uid),
        ).fetchall()
        pending = db.execute(
            """SELECT id,channel AS kind,yuan AS points,expires FROM test_topups
            WHERE account=? AND state='pending'""",
            (uid,),
        ).fetchone()
        return dict(
            test=True,
            account=uid,
            points=points,
            ai_cost=cls.AI_COST,
            diamond_rate=DIAMONDS_PER_POINT,
            jade_rate=JADE_PER_POINT,
            pending=dict(pending) if pending else None,
            history=[dict(r) for r in rows],
        )

    def reserve_diamonds(self, uid, order):
        """Persist the debit and the delivery request in one SQLite transaction."""
        with self.wallet.database() as db:
            now = self.begin(db, uid, order.account)
            old = db.execute(
                "SELECT * FROM test_guandan WHERE account=? AND request_id=?",
                (uid, order.request_id),
            ).fetchone()
            if old:
                if old["points"] != order.points:
                    raise HTTPException(409, "订单点数已变更")
                return dict(old)
            if db.execute(
                "SELECT 1 FROM test_guandan WHERE account=? AND delivered IS NULL",
                (uid,),
            ).fetchone():
                raise HTTPException(409, "上一笔钻石仍在到账中，请稍后查看")
            if not db.execute(
                "UPDATE test_wallet SET points=points-? WHERE account=? AND points>=?",
                (order.points, uid, order.points),
            ).rowcount:
                raise HTTPException(409, "可用测试点不足")
            oid = secrets.token_hex(16)
            db.execute(
                """INSERT INTO test_guandan(id,account,request_id,points,diamonds,created)
                        VALUES(?,?,?,?,?,?)""",
                (
                    oid,
                    uid,
                    order.request_id,
                    order.points,
                    order.points * DIAMONDS_PER_POINT,
                    now,
                ),
            )
            return dict(
                db.execute("SELECT * FROM test_guandan WHERE id=?", (oid,)).fetchone()
            )

    def pending_diamonds(self):
        with self.wallet.database() as db:
            rows = db.execute("""SELECT * FROM test_guandan WHERE delivered IS NULL
                ORDER BY checked,created LIMIT 12""").fetchall()
            db.executemany(
                "UPDATE test_guandan SET checked=? WHERE id=?",
                [(time.time(), r["id"]) for r in rows],
            )
            return [dict(r) for r in rows]

    def confirm_diamonds(self, row, receipt):
        if receipt != dict(
            id=row["id"], player=player_id(row["account"]), diamonds=row["diamonds"]
        ):
            raise ValueError("Guandan receipt mismatch")
        with self.wallet.database() as db:
            db.execute(
                """UPDATE test_guandan SET delivered=?
                    WHERE id=? AND account=? AND diamonds=? AND delivered IS NULL""",
                (time.time(), row["id"], row["account"], row["diamonds"]),
            )

    def diamond_status(self, uid, request_id=None):
        with self.wallet.database() as db:
            self.begin(db, uid, uid)
            sql = "SELECT request_id,points,diamonds,delivered FROM test_guandan WHERE account=?"
            row = (
                db.execute(sql + " AND request_id=?", (uid, request_id))
                if request_id
                else db.execute(sql + " AND delivered IS NULL", (uid,))
            ).fetchone()
            return dict(self.snapshot(db, uid), delivery=dict(row) if row else None)

    def view(self, uid):
        with self.wallet.database() as db:
            self.begin(db, uid, uid)
            return self.snapshot(db, uid)

    def create(self, uid, order):
        with self.wallet.database() as db:
            now = self.begin(db, uid, order.account)
            old = db.execute(
                "SELECT * FROM test_topups WHERE account=? AND request_id=?",
                (uid, order.request_id),
            ).fetchone()
            if old:
                if (old["channel"], old["yuan"]) != (order.channel, order.yuan):
                    raise HTTPException(409, "订单参数已变更")
                oid = old["id"]
            else:
                if db.execute(
                    "SELECT 1 FROM test_topups WHERE account=? AND state='pending'",
                    (uid,),
                ).fetchone():
                    raise HTTPException(409, "请先完成或取消当前订单")
                oid = secrets.token_hex(16)
                db.execute(
                    """INSERT INTO test_topups(id,account,request_id,channel,yuan,state,created,expires,updated)
                    VALUES(?,?,?,?,?,'pending',?,?,?)""",
                    (
                        oid,
                        uid,
                        order.request_id,
                        order.channel,
                        order.yuan,
                        now,
                        now + self.LIFETIME,
                        now,
                    ),
                )
            return dict(self.snapshot(db, uid), order_id=oid)

    def decide(self, uid, oid, decision):
        with self.wallet.database() as db:
            now = self.begin(db, uid, decision.account)
            row = db.execute(
                "SELECT * FROM test_topups WHERE account=? AND id=?", (uid, oid)
            ).fetchone()
            if not row:
                raise HTTPException(404, "找不到测试订单")
            state = row["state"]
            if state == "pending":
                txn = None
                state = "cancelled"
                if decision.action == "simulate":
                    txn = self.cashier.verify(row, *self.cashier.notice(row))
                    db.execute(
                        "UPDATE test_wallet SET points=points+? WHERE account=?",
                        (row["yuan"], uid),
                    )
                    state = "paid"
                db.execute(
                    "UPDATE test_topups SET state=?,updated=?,txn=? WHERE id=?",
                    (state, now, txn, oid),
                )
            return dict(
                self.snapshot(db, uid),
                order_id=oid,
                state=state,
                credited=row["yuan"] if state == "paid" else 0,
            )

    @staticmethod
    def summarize(text):
        # A local extractive task keeps the test independent of paid model services.
        sentences = [
            s.strip() for s in re.split(r"(?<=[。！？.!?])|\n", text) if s.strip()
        ]
        if not sentences:
            raise HTTPException(422, "请输入要提取摘要的内容")
        terms = [
            set(re.findall(r"[a-z0-9]+|[\u4e00-\u9fff]", s.lower())) for s in sentences
        ]
        freq = {}
        for words in terms:
            for word in words:
                freq[word] = freq.get(word, 0) + 1
        scores = [
            sum(freq[w] for w in words) / max(1, len(words)) ** 0.5 for words in terms
        ]
        best = max(range(len(sentences)), key=scores.__getitem__)
        return sentences[best]

    def run_ai(self, uid, task):
        digest = hashlib.sha256(task.text.encode()).hexdigest()
        result = self.summarize(task.text)
        with self.wallet.database() as db:
            now = self.begin(db, uid, task.account)
            old = db.execute(
                "SELECT digest FROM test_ai_usage WHERE account=? AND request_id=?",
                (uid, task.request_id),
            ).fetchone()
            if old:
                if old[0] != digest:
                    raise HTTPException(409, "任务内容已变更")
            else:
                if not db.execute(
                    "UPDATE test_wallet SET points=points-? WHERE account=? AND points>=?",
                    (self.AI_COST, uid, self.AI_COST),
                ).rowcount:
                    raise HTTPException(409, "可用测试点不足")
                db.execute(
                    "INSERT INTO test_ai_usage VALUES(?,?,?,?,?)",
                    (uid, task.request_id, digest, self.AI_COST, now),
                )
            return dict(self.snapshot(db, uid), summary=result)
