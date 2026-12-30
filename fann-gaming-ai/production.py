"""Public game catalog. No test wallet, simulated payments or test game mounts."""

import httpx
import re
import json
import os
from pathlib import Path
import secrets
from fastapi import FastAPI, Request, HTTPException, Depends
from fastapi.responses import FileResponse
from fastapi.responses import Response
from starlette.middleware.trustedhost import TrustedHostMiddleware

from games import MEGA, METAL_MAX, foreal, guandan, metal_max, offline, online, seed, wyqxx

GAMES = {
    "metal-max": dict(name="Metal Max", currencies={"ISC": "ISC"}, target="Player-10001",
                      endpoint="http://127.0.0.1:8000/api/store/admin-credit"),
    "guandan": dict(name="掼蛋", currencies={"diamonds": "钻石", "eggs": "金蛋"}, target="Mega X 用户 ID",
                    endpoint="http://172.17.0.1:7336/api/admin-credit"),
    "foreal": dict(name="Foreal", currencies={"coins": "岛币"}, target="小岛 ID",
                   endpoint="http://172.17.0.1:7334/v1/admin-credit"),
}

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["180.184.177.162"])


async def game_account(request: Request):
    cookie = request.cookies.get("phyntom_session")
    if not cookie:
        raise HTTPException(401, "请登录 Mega X")
    try:
        async with httpx.AsyncClient(timeout=6, trust_env=False) as client:
            response = await client.get("http://127.0.0.1:30801/v1/me", headers={
                "Host": "180.184.177.162", "Origin": MEGA, "X-Forwarded-Proto": "https",
                "Cookie": "phyntom_session=" + cookie,
            })
        if response.status_code in (401,403):
            raise HTTPException(401, "请重新登录")
        response.raise_for_status()
        uid = response.json()["user"]["id"]
        if not isinstance(uid,str) or not re.fullmatch(r"user-[a-f0-9]{24}",uid):
            raise ValueError()
        return uid
    except (KeyError, TypeError, ValueError, httpx.HTTPError):
        raise HTTPException(503, "账号服务暂不可用") from None


network = None
if os.environ.get("WY_HTML"):
    from wyqxx_gateway import Online
    network = Online(None)
    network.mount(app, game_account)

    @app.get("/store-api/wyqxx/play")
    async def play(uid: str = Depends(game_account)):
        return FileResponse(network.client, media_type="text/html", headers={"Content-Encoding":"gzip"})

    @app.get("/store-api/wyqxx/cover")
    def cover():
        return FileResponse(network.client.parent/"wyqxx-login.png",media_type="image/png")


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD"):
        bridge = request.url.path.startswith("/store-api/bridge/")
        game = network and request.url.path.startswith("/store-api/wyqxx/")
        if not bridge and not game and not request.url.path.startswith("/store-api/admin/"):
            return Response(status_code=405)
        if not bridge and (request.headers.get("origin") != MEGA or request.headers.get("x-fann") != "1"):
            return Response(status_code=403)
    response = await call_next(request)
    response.headers.update({
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; "
        "style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'self'",
    })
    if network and request.url.path.startswith("/store-api/wyqxx/"):
        if request.url.path == "/store-api/wyqxx/play":
            response.headers["Content-Security-Policy"] = (
                "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
                "img-src data: 'self'; font-src data:; connect-src 'self' " + network.ws +
                "; media-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'")
        elif response.status_code in (200,206) and request.url.path.startswith(
                ("/store-api/wyqxx/fairy/","/store-api/wyqxx/audio/")):
            response.headers["Cache-Control"] = "private, max-age=31536000, immutable"
    return response


@app.get("/store-api/catalog")
def catalog():
    games = [metal_max(), foreal(), guandan(production=True)]
    if network:
        game = wyqxx()
        game.update(network=True, version="0.0.1689 · H5", cover="/games/store-api/wyqxx/cover",
                    web="/games/store-api/wyqxx/play",
                    desc="使用 Mega X 账号进入联网一区，开宗立派，招募弟子。官网 1 点可兑换 10 仙玉或 1 代币。",
                    descEn="Build a sect with your Mega X account. One point buys 10 jade or 1 token.")
        games.append(game)
    return dict(
        games=[*games, *seed],
        identity=True, metal=METAL_MAX, files={}, environment="production",
    )


@app.get("/store-api/health")
def health():
    return {"status": "ok", "environment": "production"}


app.get("/demo/{key}")(online)
app.get("/offline/{key}")(offline)


@app.post("/store-api/bridge/{game}")
async def game_bridge(game: str, request: Request):
    token_path = os.environ.get("MEGAX_COMMERCE_TOKEN_FILE", "")
    token = Path(token_path).read_text().strip() if token_path else ""
    supplied = request.headers.get("authorization", "").removeprefix("Bearer ")
    if len(token) < 32 or not secrets.compare_digest(token.encode(), supplied.encode()):
        raise HTTPException(401)
    if network and game == "wyqxx":
        raw = await request.body()
        if len(raw)>4096:
            raise HTTPException(413)
        try:
            body = json.loads(raw)
            uid, actor, action = body["identity"]["id"], body["actor"], body["action"]
            if not all(re.fullmatch(r"user-[a-f0-9]{24}", x) for x in (uid, actor)):
                raise ValueError()
            if action not in ("purchase", "grant", "characters") or (action=="purchase" and actor!=uid):
                raise ValueError()
        except (KeyError, ValueError, TypeError):
            raise HTTPException(400, "游戏订单无效") from None
        return await network.send(uid,"/commerce",actor=actor,action=action,credit=body.get("credit"))
    endpoint = {"metal-max": "http://127.0.0.1:8000/api/store/commerce",
                "guandan": "http://172.17.0.1:7336/api/commerce",
                "foreal": "http://172.17.0.1:7334/v1/commerce"}.get(game)
    if not endpoint:
        raise HTTPException(404)
    raw = await request.body()
    if len(raw) > 4096:
        raise HTTPException(413)
    try:
        async with httpx.AsyncClient(timeout=22, trust_env=False) as client:
            result = await client.post(endpoint, content=raw, headers={
                "Authorization": "Bearer " + token, "Content-Type": "application/json"})
        return Response(result.content, status_code=result.status_code, media_type="application/json")
    except httpx.HTTPError:
        raise HTTPException(503, "Game outcome pending") from None


async def administrator(request):
    cookie = request.cookies.get("phyntom_session")
    if not cookie:
        raise HTTPException(401, "请先登录")
    headers = {"Cookie": "phyntom_session=" + cookie, "Host": "180.184.177.162",
               "Origin": "https://180.184.177.162", "X-Forwarded-Proto": "https"}
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=6) as client:
            response = await client.get("http://127.0.0.1:30801/v1/me", headers=headers)
            if response.status_code in (401, 403):
                raise HTTPException(401, "请重新登录")
            response.raise_for_status()
            if "admin" not in response.json().get("roles", []):
                raise HTTPException(403, "仅管理员可操作")
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "账号服务暂不可用") from None
    return headers


@app.get("/store-api/admin/games")
async def admin_games(request: Request):
    await administrator(request)
    return {"games": [dict(id=key, **{k: v for k, v in game.items() if k != "endpoint"}) for key, game in GAMES.items()]}


@app.post("/store-api/admin/credits/{game}")
async def admin_credit(game: str, request: Request):
    headers = await administrator(request)
    if game not in GAMES:
        raise HTTPException(404, "游戏尚未接入")
    raw = await request.body()
    if len(raw) > 4096:
        raise HTTPException(413)
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=25) as client:
            result = await client.post(GAMES[game]["endpoint"], content=raw,
                                       headers={**headers, "Content-Type": "application/json"})
            if result.status_code != 200:
                raise HTTPException(result.status_code, "充值未完成，请核对权限、玩家、金额及原订单号")
            return result.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "结果暂未确认，请使用原订单号重试") from None
