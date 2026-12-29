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

def foreal():
    """Published Godot game; deliberately separate from local arcade demos."""
    return dict(
    id="foreal", name="Foreal · 小岛一起生活", en="Foreal · Island Life",
    genre="生活模拟 · 朋友养成", genreEn="Life sim · Friendship",
    desc="制作分身、喂食送礼、许愿找伴，在小岛一起生活。使用 Mega X 账号保存进度。",
    descEn="Create island residents, share meals, make wishes and build friendships. Progress follows your Mega X account.",
    cover="/foreal/cover.webp", web="/foreal/", external=True, mobile=True, published=True, version="0.1.0 · Godot Web",
    )


def wyqxx():
    return dict(
        id="wyqxx", name="我要去修行", en="Cultivation Journey",
        genre="修仙 · 宗门养成", genreEn="Cultivation · RPG",
        desc="从仙历元年开宗立派，收徒、炼丹、闯锁妖塔。竖屏网页试玩，进度跟随 Mega X 账号。",
        descEn="Found a sect, train disciples and climb the Demon Tower. Portrait web trial in Chinese, with Mega X cloud saves.",
        cover="/store-test/assets/wyqxx-login.png", web="/store-test/store-api/wyqxx/play",
        mobile=True, published=True, version="0.0.1689 · Web",
    )


def guandan(local=False, *, production=False):
    return dict(
        id="guandan", name="掼蛋", en="Guandan",
        genre="棋牌 · 多人对战", genreEn="Cards · Multiplayer",
        desc="四人两副牌，与对家配合争上游。邀请好友组桌，或先来一局人机练习。",
        descEn="Team up across the table in a four-player, two-deck card game. Play with friends or practice against bots.",
        cover="guandan",
        web=MEGA + "/store-test/zh/fann-gaming-ai/#play/guandan" if local else ("/games/guandan/" if production else "/store-test/guandan/"),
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
