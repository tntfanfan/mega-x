"""Internal adapters for the single CNY 1 Metal Max acceptance order.

Run in the existing platform API and game environments via settle.py. No HTTP
routes, password storage, production model changes or new database schema.
"""

import asyncio
import hashlib
import hmac
import json
import re
from decimal import Decimal
from types import SimpleNamespace


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(order):
    require(
        set(order) == {"user", "email", "wallet", "account", "role", "name"},
        "invalid order",
    )
    require(re.fullmatch(r"user-[a-f0-9]{24}", order["user"]), "invalid user")
    require(
        re.fullmatch(r"fann-test-[a-f0-9]{8}@example\.test", order["email"]),
        "QA accounts only",
    )
    require(type(order["wallet"]) is int and order["wallet"] > 0, "invalid wallet")
    require(
        type(order["account"]) is int and order["account"] >= 10001,
        "invalid game account",
    )
    require(re.fullmatch(r"Player-[1-9][0-9]{0,17}", order["role"]), "invalid role")
    require(order["name"] == "FannQA01", "unapproved character")
    return "megax:isc:qa1:" + order["user"]


def binding(password, order):
    # The same derived credential must already belong to the game account.
    # Only an order-bound proof crosses processes, never the game password.
    encoded = json.dumps(order, sort_keys=True, separators=(",", ":")).encode()
    return hmac.digest(password.encode(), encoded, "sha256").hex()


def debit(client, order, snapshot, saved, save, read):
    """Persist intent first. Ambiguous network outcomes may NEVER issue a second debit."""
    if saved:
        require(saved["order"] == order, "payment target changed")
        require(
            saved["state"] in ("paid", "delivered"), "payment requires reconciliation"
        )
        return saved
    require(
        snapshot["amount"] > 0 and snapshot["quota"] >= snapshot["amount"],
        "insufficient balance",
    )
    require(
        snapshot["cny"] == "10.00"
        and snapshot["used"] == 0
        and snapshot["requests"] == 0,
        "test balance changed",
    )
    intent = dict(order=order, state="submitting", before=snapshot)
    save(intent)
    client.admin(
        "POST",
        "/api/user/manage",
        {
            "id": order["wallet"],
            "action": "add_quota",
            "mode": "subtract",
            "value": snapshot["amount"],
        },
    )
    after = read()
    require(
        after["quota"] == snapshot["quota"] - snapshot["amount"]
        and after["cny"] == "9.00"
        and after["used"] == 0
        and after["requests"] == 0,
        "debit not confirmed",
    )
    paid = dict(intent, state="paid", after=after)
    save(paid)
    return paid


def website(action, order, delivery=None):
    from platform.billing import newapi_account as billing
    from platform.identity import game_login, service
    from platform.common.settings import settings
    from platform.tenant.store import atomic_write_json, read_json
    from platform.recruiter.review.flock import file_lock

    ref = validate(order)
    uid = order["user"]
    require(action in ("check", "debit", "complete"), "unknown action")
    user = asyncio.run(service.get_user(uid))
    require(
        user and user.email == order["email"] and user.display_name == "FannX QA",
        "QA identity mismatch",
    )
    directory = billing.account_path(uid).parent
    path = directory / "metal-max-qa1.json"
    with file_lock(directory / ".lock"):
        mapping = billing.load(uid)
        require(
            mapping
            and mapping["user_id"] == uid
            and mapping["newapi_user_id"] == order["wallet"]
            and mapping["remark_email"] == user.email
            and mapping["gift_status"] == "done",
            "wallet mismatch",
        )
        saved = read_json(path)
        if path.exists():
            require(saved and saved["order"] == order, "order conflict")

        def save(data):
            atomic_write_json(path, data, mode=0o600)

        with billing.NewApiClient(
            settings.newapi_base_url,
            billing.admin_token(),
            timeout=float(settings.newapi_timeout),
        ) as client:
            rate = billing.usd_cny_rate(client)
            amount = billing.cny_to_quota(Decimal("1.00"), rate)
            require(billing.quota_to_cny(amount, rate) == "1.00", "conversion changed")

            def read():
                row = client.admin("GET", f"/api/user/{order['wallet']}")
                require(
                    row["id"] == order["wallet"]
                    and row["username"] == mapping["newapi_username"]
                    and row["status"] == 1
                    and row["remark"] == f"x8:{uid} {user.email}",
                    "ledger mismatch",
                )
                return dict(
                    quota=int(row["quota"]),
                    used=int(row["used_quota"]),
                    amount=amount,
                    requests=int(row["request_count"]),
                    cny=billing.quota_to_cny(row["quota"], rate),
                )

            now = read()
            if action == "debit":
                saved = debit(client, order, now, saved, save, read)
                billing.invalidate_balance(uid)
                now = read()
            if action == "complete":
                require(
                    saved and saved["state"] in ("paid", "delivered"), "no paid order"
                )
                require(
                    delivery
                    and delivery["ref"] == ref
                    and delivery["role"] == order["role"]
                    and delivery["after"] - delivery["before"] == 10,
                    "invalid game receipt",
                )
                if saved["state"] == "paid":
                    saved = dict(saved, state="delivered", delivery=delivery)
                    save(saved)
                else:
                    require(saved["delivery"] == delivery, "receipt mismatch")
            state = saved["state"] if saved else "new"
            return dict(
                ref=ref,
                state=state,
                wallet=now,
                before=saved and saved.get("before"),
                after=saved and saved.get("after"),
                proof=binding(game_login.derive_password(uid), order),
            )


def game(action, order, proof, paid=False, store=None):
    from backend.deai.logic.auction_house import IscMoneyPort
    from plugins.db.durable_store import DurableStore

    ref = validate(order)
    require(action in ("check", "grant", "notify"), "unknown game action")
    require(action == "check" or paid is True, "payment missing")
    if store is None:
        from backend.deai.model.config_model import ServiceConfig

        store = DurableStore(
            SimpleNamespace(config=ServiceConfig("backend/deai/service.json"))
        )
    cfg = store.game.config
    require(cfg.online, "unexpected game database")
    account = order["account"]
    role = order["role"]
    cid = int(role.removeprefix("Player-"))
    user_table = store.table_for_key(
        "account", f"user{(account-10001)//cfg.db_account_per_table+1:03}"
    )
    roster = store.table_for_key("account", "character_index")
    player = store.table_for_key("game", "player")
    money = IscMoneyPort(store.game, store)

    def notify():
        from backend.deai.store_isc import StoreIsc

        inbox = StoreIsc.configured()
        if inbox:
            inbox.publish(ref, role)

    with store.transaction() as tx:
        # Same lock order on check and delivery. Roster changes cannot race the grant.
        user = tx.one(
            f"SELECT user,pwd FROM {user_table} WHERE id=%s" + tx.for_update, (account,)
        )
        require(
            user
            and user["user"] == order["email"].replace("-", "")
            and hmac.compare_digest(binding(user["pwd"], order), proof),
            "game identity mismatch",
        )
        index = tx.one(
            f"SELECT char_ids FROM {roster} WHERE account_id=%s" + tx.for_update,
            (account,),
        )
        require(
            index and cid in json.loads(index["char_ids"]), "role not owned by account"
        )
        row = tx.one(
            f"SELECT nick_name,cash FROM {player} WHERE id=%s" + tx.for_update, (cid,)
        )
        require(row and row["nick_name"] == order["name"], "character mismatch")
        before = int(row["cash"])
        prior = tx.all(
            "SELECT owner,delta,currency_id,balance_before,balance_after FROM auction_cash_journal WHERE trigger_uid=%s",
            (ref,),
        )
        if prior:
            entry = prior[0]
            require(
                len(prior) == 1
                and entry["owner"] == role
                and entry["currency_id"] == "ISC"
                and entry["delta"] == 10
                and entry["balance_after"] == entry["balance_before"] + 10,
                "inconsistent game journal",
            )
            if action == "notify":
                notify()
            return dict(
                cash=before,
                receipt=dict(
                    ref=ref,
                    role=role,
                    before=entry["balance_before"],
                    after=entry["balance_after"],
                ),
            )
        require(action != "notify", "missing game receipt")
        require(before == 1000000, "unexpected test character balance")
        if action == "grant":
            # The existing durable transaction writes the player, cash journal
            # and unique receipt together. A failed commit is reconciled by readback.
            tx.token = hashlib.sha256(ref.encode()).hexdigest()[:32]
            result = money.apply(tx, {role: 10}, ref)
            require(result[role] == before + 10, "unexpected amount")
            tx.after_commit(notify)
            require(tx.flush() is True, "game commit not confirmed")
            return dict(
                cash=result[role],
                receipt=dict(ref=ref, role=role, before=before, after=result[role]),
            )
        return dict(cash=before, receipt=None)
