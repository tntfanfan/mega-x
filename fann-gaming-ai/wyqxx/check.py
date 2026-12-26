"""Exercise the hosted trial with temporary identities and a private SQLite DB."""

import concurrent.futures
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from games import MEGA


def verify():
    with tempfile.TemporaryDirectory() as tmp:
        os.environ["FANN_DATA"] = tmp
        os.environ.setdefault("FANN_SITE", tmp)
        import preview as app

        headers = {"Origin": MEGA, "X-Fann": "1"}
        client = TestClient(app.app, base_url=MEGA, headers=headers)
        get = client.get
        url = "/store-api/wyqxx/"
        wallet = "/store-api/billing"
        jade = wallet + "/wyqxx"
        order = dict(account="a", request_id="j" * 16, points=1)
        profile = dict(hero="小修士", sect="云岚宗", face=600)
        save = dict(account="a", profile=profile, revision=0, actions=[], seconds=0)

        def post(path, body, code=200):
            r = client.post(path, json=body)
            assert r.status_code == code, (path, r.status_code, r.text[:128])
            return r.json()

        assert (
            get(url + "play").status_code == 401
            and get(url + "state").status_code == 401
        )
        assert get(jade).status_code == 401
        post(jade, order, 401)
        post(url + "save", save, 401)
        assert (
            client.post(
                jade, json=order, headers={"Origin": "https://example.invalid"}
            ).status_code
            == 403
        )
        for query, expected in [
            ("", False),
            ("?guandan_client=1", False),
            ("?guandan_client=1&wyqxx_client=1", True),
        ]:
            ids = [g["id"] for g in get("/store-api/catalog" + query).json()["games"]]
            assert ("wyqxx" in ids) == expected
        identity = AsyncMock(return_value={"user": {"id": "a"}})
        with patch.object(app, "platform", identity):
            r = get(url + "play")
            assert r.status_code == 200 and b"wyqxx:jade" in r.content
            assert get(url + "state").json()["jade"] == 0
            post(jade, dict(order, account="b"), 409)
            post(jade, dict(order, jade=999), 422)
            for bad in (True, 0, -1, 1001, 1.5):
                post(jade, dict(order, points=bad), 422)
            post(jade, dict(order, points=101), 409)
            top = post(
                wallet + "/orders",
                dict(account="a", request_id="t" * 16, yuan=1, channel="alipay"),
            )
            assert (
                post(
                    wallet + "/orders/" + top["order_id"],
                    dict(account="a", action="simulate"),
                )["points"]
                == 101
            )
            with concurrent.futures.ThreadPoolExecutor(4) as pool:
                results = list(pool.map(lambda _: post(jade, order), range(4)))
            assert all(
                x["jade"] == 10 and x["points"] == 100 and x["delivery"]["jade"] == 10
                for x in results
            )
            post(jade, dict(order, points=2), 409)
            view = get(wallet).json()
            assert [
                (o["points"], o["target"])
                for o in view["history"]
                if o["kind"] == "wyqxx"
            ] == [(-1, 10)]
            assert (
                get(jade + "?request_id=" + order["request_id"]).json()["delivery"][
                    "jade"
                ]
                == 10
            )
            assert post(url + "save", save)["jade"] == 10
            post(url + "save", dict(save, profile=dict(profile, hero="乙")), 409)
            post(url + "save", dict(save, revision=1, jade=999), 422)
            post(url + "save", dict(save, revision=1, actions=[[0, "sweep", 0]]), 422)
            post(url + "save", dict(save, revision=1, actions=[[0, "sweep", -1]]), 422)
            post(url + "save", dict(save, revision=1, actions=[[0, "bogus", 0]]), 422)
            post(url + "save", dict(save, revision=1, seconds=777), 422)
            post(url + "save", dict(save, revision=1, account="b"), 409)
            actions = [
                [0, "cultivate", None],
                [0, "resolve", 0],
                [0, "cultivate", None],
                [0, "resolve", 0],
                [0, "tower", 1],
                [0, "sweep", 0],
                [0, "sweep", 1],
            ]
            sweep = dict(save, revision=1, actions=actions)
            for _ in range(2):
                updated = post(url + "save", sweep)
                assert (updated["jade"], updated["count"], updated["revision"]) == (
                    9,
                    len(actions),
                    2,
                )
            assert get(url + "state").json()["actions"] == actions
            assert post(jade, order)["jade"] == 9
            identity.return_value = {"user": {"id": "b"}}
            assert (
                get(url + "state").json()["profile"] is None
                and get(jade).json()["jade"] == 0
            )
            post(jade, order, 409)
            assert post(jade, dict(order, account="b", points=2))["jade"] == 20
            identity.return_value = {"user": {"id": "a"}}
            assert get(url + "state").json()["jade"] == 9
            assert get(wallet).json()["points"] == 100
        print("PASS guest, cross-account, save validation, test-only catalog")
        print(
            "PASS simulated 1 yuan, 101 -> 100 points, 0 -> 10 jade (4 concurrent requests)"
        )
        print(
            "PASS new sect, recruit, tower, free + paid sweep, retry and restore, 9 jade"
        )


if __name__ == "__main__":
    verify()
