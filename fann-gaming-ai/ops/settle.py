"""Server operator entrypoint for one approved, offline QA exchange only."""

import argparse
import json
from pathlib import Path
import sqlite3
import subprocess
import sys

from ports import require, validate

HERE = Path(__file__).resolve().parent
PY = "/workspace/LGH2/.container/"
API = [
    "kubectl",
    "-n",
    "phyntom-platform",
    "exec",
    "-i",
    "deploy/api",
    "--",
    PY + "api-venv/bin/python",
    "-",
]
GAME = [
    "docker",
    "exec",
    "-i",
    "-w",
    "/workspace/LGH2/lgh",
    "lgh-game-rel-deai",
    PY + "game-venv/bin/python",
    "-",
]


def invoke(target, **params):
    # Pass only data on stdin. No credential or proof in argv, files or console.
    entry = {"website": API, "game": GAME}[target]
    code = (HERE / "ports.py").read_text(encoding="utf8")
    code += (
        "\ntry:\n print('RESULT '+json.dumps("
        + target
        + "(**json.loads("
        + repr(json.dumps(params))
        + "))))"
    )
    code += "\nexcept Exception as e:\n print('ERROR '+(str(e) if type(e) is ValueError else type(e).__name__))\n"
    p = subprocess.run(entry, input=code, text=True, capture_output=True, timeout=60)
    for line in reversed(p.stdout.splitlines()):
        if line.startswith("RESULT ") and p.returncode == 0:
            return json.loads(line[7:])
        if line.startswith("ERROR "):
            raise RuntimeError(target + ": " + line[6:120])
    raise RuntimeError(target + " service unavailable")


def exchange(order, execute=False, call=invoke):
    ref = validate(order)

    def wallet(action, **extra):
        result = call("website", order=order, action=action, **extra)
        require(result["ref"] == ref, "receipt mismatch")
        return result

    state = wallet("check")

    def metal(action):
        return call(
            "game",
            order=order,
            action=action,
            proof=state["proof"],
            paid=state["state"] in ("paid", "delivered"),
        )

    role = metal("check")
    if execute:
        if state["state"] == "new":
            require(not role["receipt"], "unexpected prior game grant")
            state = wallet("debit")
        require(
            state["state"] in ("paid", "delivered"), "payment pending reconciliation"
        )
        if not role["receipt"]:
            require(state["state"] == "paid", "missing game receipt")
            metal("grant")
            role = metal("check")
        elif state["state"] == "paid":
            # Reconcile a lost notification without repeating either transfer.
            metal("notify")
        require(role["receipt"], "game grant pending reconciliation")
        if state["state"] == "paid":
            state = wallet("complete", delivery=role["receipt"])
    state.pop("proof")
    return {"website": state, "game": role}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--settle-one-yuan",
        action="store_true",
        help="Real one-time debit and grant. Default read only.",
    )
    args = parser.parse_args()
    order = json.loads((HERE / "approved.json").read_text(encoding="utf8"))
    validate(order)
    with sqlite3.connect(
        "file:/srv/fann-test/data/credits.sqlite?mode=ro", uri=True
    ) as db:
        match = db.execute(
            """SELECT 1 FROM test_roles WHERE account=? AND game='metal-max'
                           AND role=? AND name=? AND active=1""",
            (order["user"], order["role"], order["name"]),
        ).fetchone()
    require(match, "synced selection missing")
    if args.settle_one_yuan:
        # This adapter only handles offline test deliveries. No stale active player cache.
        conns = subprocess.check_output(
            ["ss", "-Hnt", "state", "established", "sport", "=", ":8000"], text=True
        )
        require(not conns.strip(), "wait for offline delivery")
    print(json.dumps(exchange(order, args.settle_one_yuan), indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(
            str(e) if isinstance(e, (ValueError, RuntimeError)) else type(e).__name__,
            file=sys.stderr,
        )
        sys.exit(1)
