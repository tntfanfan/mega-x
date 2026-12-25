"""Test credits only. No connection or credentials for either live ledger."""

import sqlite3
import time
from contextlib import closing, contextmanager

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

RATES = {"metal-max": ("ISC", 10)}
SAMPLE = [("sample-01", "星野"), ("sample-02", "远航者")]


class Order(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    account: str = Field(min_length=1, max_length=256)
    game: str = Field(min_length=1, max_length=64)
    role: str = Field(min_length=1, max_length=80)
    points: int = Field(ge=1, le=100000)
    request_id: str = Field(pattern=r"^[a-z0-9-]{16,64}$")


class TestWallet:
    """One preview balance per identity. A credit belongs to one game and role."""

    def __init__(self, path):
        self.path = path
        with self.database() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS test_wallet(
                    account TEXT PRIMARY KEY, points INTEGER NOT NULL CHECK(points >= 0));
                CREATE TABLE IF NOT EXISTS test_revisions(
                    account TEXT PRIMARY KEY, revision INTEGER NOT NULL);
                CREATE TRIGGER IF NOT EXISTS test_wallet_changed AFTER UPDATE OF points ON test_wallet
                WHEN NEW.points != OLD.points BEGIN
                    INSERT INTO test_revisions VALUES(NEW.account,1)
                    ON CONFLICT(account) DO UPDATE SET revision=revision+1;
                END;
                CREATE TABLE IF NOT EXISTS test_roles(
                    account TEXT, game TEXT, role TEXT, name TEXT, active INTEGER DEFAULT 1,
                    coins INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account, game, role));
                CREATE TABLE IF NOT EXISTS test_orders(
                    account TEXT, request_id TEXT, game TEXT, role TEXT, name TEXT,
                    points INTEGER, currency TEXT, coins INTEGER, created REAL,
                    PRIMARY KEY(account, request_id));
            """)

    @contextmanager
    def database(self):
        with closing(sqlite3.connect(self.path, timeout=5)) as db, db:
            db.row_factory = sqlite3.Row
            yield db

    def roster(self, account, game, roles):
        if game not in RATES:
            raise HTTPException(404, "该游戏暂未开放兑换")
        with self.database() as db:
            db.execute(
                "UPDATE test_roles SET active=0 WHERE account=? AND game=?",
                (account, game),
            )
            db.executemany(
                """INSERT INTO test_roles(account,game,role,name) VALUES(?,?,?,?)
                ON CONFLICT(account,game,role) DO UPDATE SET active=1,name=excluded.name""",
                [(account, game, rid, name) for rid, name in roles],
            )

    def view(self, account, game):
        if game not in RATES:
            raise HTTPException(404, "该游戏暂未开放兑换")
        currency, rate = RATES[game]
        with self.database() as db:
            db.execute("INSERT OR IGNORE INTO test_wallet VALUES(?,100)", (account,))
            points, revision = db.execute(
                """SELECT points, COALESCE(revision,0) FROM test_wallet
                LEFT JOIN test_revisions USING(account) WHERE account=?""", (account,)
            ).fetchone()
            roles = db.execute(
                "SELECT role,name,coins FROM test_roles WHERE account=? AND game=? AND active=1 ORDER BY rowid",
                (account, game),
            ).fetchall()
            orders = db.execute(
                """SELECT request_id,name,role,points,coins,currency,created FROM test_orders
                WHERE account=? AND game=? ORDER BY rowid DESC LIMIT 10""",
                (account, game),
            ).fetchall()
        return dict(
            test=True,
            game=game,
            account=account,
            points=points,
            revision=revision,
            rate=rate,
            currency=currency,
            roles=[dict(r) for r in roles],
            orders=[dict(r) for r in orders],
        )

    def exchange(self, account, order: Order):
        if account != order.account:
            raise HTTPException(409, "登录账号已变更，请重新打开钱包")
        if order.game not in RATES:
            raise HTTPException(404, "该游戏暂未开放兑换")
        currency, rate = RATES[order.game]
        coins = order.points * rate
        target = (account, order.game, order.role)
        with self.database() as db:
            db.execute("BEGIN IMMEDIATE")
            old = db.execute(
                "SELECT game,role,points FROM test_orders WHERE account=? AND request_id=?",
                (account, order.request_id),
            ).fetchone()
            if old:
                if tuple(old) != (order.game, order.role, order.points):
                    raise HTTPException(409, "订单参数已变更")
            else:
                role = db.execute(
                    "SELECT name FROM test_roles WHERE account=? AND game=? AND role=? AND active=1",
                    target,
                ).fetchone()
                if not role:
                    raise HTTPException(403, "请重新选择本账号的角色")
                if (
                    db.execute(
                        "UPDATE test_wallet SET points=points-? WHERE account=? AND points>=?",
                        (order.points, account, order.points),
                    ).rowcount
                    != 1
                ):
                    raise HTTPException(409, "可用测试点不足")
                db.execute(
                    "UPDATE test_roles SET coins=coins+? WHERE account=? AND game=? AND role=?",
                    (coins, *target),
                )
                db.execute(
                    "INSERT INTO test_orders VALUES(?,?,?,?,?,?,?,?,?)",
                    (
                        account,
                        order.request_id,
                        order.game,
                        order.role,
                        role[0],
                        order.points,
                        currency,
                        coins,
                        time.time(),
                    ),
                )
        return self.view(account, order.game)
