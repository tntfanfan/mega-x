"""The first-party catalog and offline packages shared by both previews."""

import io
import json
import zipfile
from pathlib import Path

from fastapi import HTTPException
from fastapi.responses import HTMLResponse, Response

ROOT = Path(__file__).resolve().parent
seed = json.loads((ROOT / "catalog.json").read_bytes())
demos = {g["id"] for g in seed}
MEGA = "https://180.184.177.162"
METAL_MAX = MEGA + ":8443"


def guandan(local=False):
    return dict(
        id="guandan", name="掼蛋", en="Guandan",
        genre="棋牌 · 多人对战", genreEn="Cards · Multiplayer",
        desc="四人两副牌，与对家配合争上游。邀请好友组桌，或先来一局人机练习。",
        descEn="Team up across the table in a four-player, two-deck card game. Play with friends or practice against bots.",
        cover="guandan",
        web=MEGA + "/store-test/zh/fann-gaming-ai/#play/guandan" if local else "/store-test/guandan/",
        external=local, mobile=True, published=True, version="0.7.0",
    )


def metal_max(url=METAL_MAX):
    return dict(
        id="metal-max",
        name="Metal Max",
        en="Metal Max",
        genre="科幻 · 角色扮演",
        genreEn="Sci-fi · RPG",
        desc="从地表城市到遥远星系，驾驶战车与星舰，探索你的世界。",
        descEn="Explore cities and distant star systems by tank and starship.",
        cover="/assets/metal-nebula.png",
        web=url,
        version="Live",
        published=True,
        mobile=True,
    )


def demo(key, lang):
    if key not in demos:
        raise HTTPException(404)
    return (
        (ROOT / "arcade.html")
        .read_text("utf8")
        .replace("__GAME__", key)
        .replace("__LANG__", "en" if lang == "en" else "zh")
    )


def online(key: str, lang: str = "zh"):
    return HTMLResponse(demo(key, lang))


def offline(key: str, lang: str = "zh"):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("index.html", demo(key, lang))
    return Response(
        buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="FannX-{key}.zip"'},
    )
