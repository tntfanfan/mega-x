"""Public game catalog. No test wallet, simulated payments or test game mounts."""

import httpx
import os
from pathlib import Path
import secrets
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import Response
from starlette.middleware.trustedhost import TrustedHostMiddleware

from games import METAL_MAX, foreal, guandan, metal_max, offline, online, seed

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


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD"):
        bridge = request.url.path.startswith("/store-api/bridge/")
        if not bridge and not request.url.path.startswith("/store-api/admin/"):
            return Response(status_code=405)
        if not bridge and (request.headers.get("origin") != "https://180.184.177.162" or request.headers.get("x-fann") != "1"):
            return Response(status_code=403)
    response = await call_next(request)
    response.headers.update({
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; "
        "style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'self'",
    })
    return response


@app.get("/store-api/catalog")
def catalog():
    return dict(
        games=[metal_max(), foreal(), guandan(production=True), *seed],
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
