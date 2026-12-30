"""Account-bound trial saves and non-transferable jade. Test SQLite only."""

import json
import time
from pathlib import Path
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from billing import JADE_PER_POINT, RequestKey


class JadeOrder(RequestKey):
    points: int = Field(ge=1, le=1000)


class Profile(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    hero: str = Field(pattern=r"^[一-龥A-Za-z0-9]{1,6}$")
    sect: str = Field(pattern=r"^[一-龥A-Za-z0-9]{1,6}$")
    face: Literal[600, 700]


class Progress(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    account: str = Field(min_length=1, max_length=256)
    revision: int = Field(ge=0)
    profile: Profile
    seconds: int = Field(ge=0, le=31536000)
    actions: list[list[int | str | None]] = Field(max_length=40)


class Cultivation:
    def __init__(self, billing, bundle):
        self.billing = billing
        self.directory = Path(bundle)
        self.client = self.directory / "wyqxx.html.gz"
        self.rules = self.directory / "wyqxx-rules.js"

    @staticmethod
    def credits(db, uid):
        return db.execute(
            "SELECT COALESCE(SUM(jade),0) FROM test_wyqxx_orders WHERE account=?",
            (uid,),
        ).fetchone()[0]

    @staticmethod
    def save_row(db, uid):
        return db.execute(
            "SELECT * FROM test_wyqxx_save WHERE account=?", (uid,)
        ).fetchone()

    def jade(self, uid, request_id=None, order=None, *, online=False):
        with self.billing.wallet.database() as db:
            now = self.billing.begin(db, uid, order.account if order else uid)
            select = """SELECT request_id,points,jade,created AS delivered
                        FROM test_wyqxx_orders WHERE account=? AND request_id=?"""
            receipt = db.execute(select, (uid, request_id)).fetchone()
            if order:
                if not self.client.is_file() or (not online and not self.rules.is_file()):
                    raise HTTPException(503, "试玩服务尚未就绪")
                if receipt:
                    if receipt["points"] != order.points:
                        raise HTTPException(409, "订单点数已变更")
                else:
                    if not db.execute(
                        "UPDATE test_wallet SET points=points-? WHERE account=? AND points>=?",
                        (order.points, uid, order.points),
                    ).rowcount:
                        raise HTTPException(409, "可用测试点不足")
                    db.execute(
                        "INSERT INTO test_wyqxx_orders(account,request_id,created,points,jade) VALUES(?,?,?,?,?)",
                        (
                            uid,
                            request_id,
                            now,
                            order.points,
                            order.points * JADE_PER_POINT,
                        ),
                    )
                    receipt = db.execute(select, (uid, request_id)).fetchone()
            save = self.save_row(db, uid)
            return dict(
                self.billing.snapshot(db, uid),
                jade=self.credits(db, uid) - (save["spent"] if save else 0),
                delivery=dict(receipt) if receipt else None,
            )

    def replay(self, game, credits):
        # Only the bundled game rules are executable. Saves enter QuickJS as
        # data arguments, with no filesystem, native helpers or network access.
        import quickjs

        ctx = quickjs.Context()
        ctx.set_memory_limit(16 * 1024 * 1024)
        ctx.set_time_limit(0.25)
        ctx.eval(self.rules.read_text(encoding="utf8"))
        try:
            balance = ctx.get("replay")(game, credits)
        except quickjs.JSException:
            raise HTTPException(422, "修行操作无效，请重新载入存档") from None
        # JS subtraction may produce a double even for whole jade amounts.
        if isinstance(balance, float) and balance.is_integer():
            balance = int(balance)
        if type(balance) is not int or not 0 <= balance <= credits:
            raise HTTPException(422, "仙玉余额异常")
        return credits - balance

    def state(self, uid, update=None):
        with self.billing.wallet.database() as db:
            if update:
                now = self.billing.begin(db, uid, update.account)
            else:
                db.execute("BEGIN")
            row = self.save_row(db, uid)
            credits = self.credits(db, uid)
            rev = row["revision"] if row else 0
            spent = row["spent"] if row else 0
            game = (
                json.loads(row["game"])
                if row
                else dict(profile=None, actions=[], seconds=0, version="home-1689-v1")
            )
            if update:
                payload = update.model_dump_json()
                # A lost success response must not replay a charged sweep.
                duplicate = row and row["last_update"] == payload
                if not duplicate:
                    profile = update.profile.model_dump()
                    if update.revision != rev or (row and profile != game["profile"]):
                        raise HTTPException(409, "另一窗口已更新存档，请重新载入")
                    start = row["created"] if row else now
                    if not game["seconds"] <= update.seconds <= now - start + 10:
                        raise HTTPException(422, "修行计时异常，请重新载入")
                    if len(game["actions"]) + len(update.actions) > 2000:
                        raise HTTPException(422, "试玩存档已达到 2000 次操作上限")
                    for action in update.actions:
                        if (
                            len(action) != 3
                            or type(action[0]) is not int
                            or action[0] < game["seconds"]
                            or not isinstance(action[1], str)
                            or not action[1].isascii()
                            or not action[1].isalpha()
                            or len(action[1]) > 16
                            or (
                                action[2] is not None
                                and (
                                    type(action[2]) is not int
                                    or not 0 <= action[2] <= 1000000
                                )
                            )
                        ):
                            raise HTTPException(422, "无效的修行记录")
                    game["profile"] = profile
                    game["actions"].extend(update.actions)
                    game["seconds"] = update.seconds
                    saved = json.dumps(game, ensure_ascii=False, separators=(",", ":"))
                    if update.actions or not row:
                        spent = self.replay(saved, credits)
                    rev += 1
                    db.execute(
                        """INSERT INTO test_wyqxx_save
                        (account,revision,game,spent,created,last_update)
                        VALUES(?,?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET
                        revision=excluded.revision,game=excluded.game,spent=excluded.spent,
                        last_update=excluded.last_update""",
                        (uid, rev, saved, spent, start, payload),
                    )
            actions = game.pop("actions")
            return dict(
                game,
                account=uid,
                revision=rev,
                credits=credits,
                jade=credits - spent,
                count=len(actions),
                **({} if update else {"actions": actions})
            )
