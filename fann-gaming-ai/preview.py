"""Restricted, same-origin Mega X test store. No local admin or password routes."""

import asyncio
import json
import os
import logging
from contextlib import asynccontextmanager, suppress
from pathlib import Path

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response, StreamingResponse
from starlette.concurrency import run_in_threadpool
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from websockets.asyncio.client import connect

from billing import Decision, DiamondOrder, SandboxBilling, SummaryTask, TopUp
from diamonds import player_id
from exchange import Order, TestWallet
from games import MEGA, METAL_MAX, guandan, metal_max, offline, online, seed, wyqxx
from games import foreal
from cultivation import Cultivation, JadeOrder, Progress

DIAMOND_SOCKET = Path(os.environ["FANN_DATA"]) / "guandan" / "credit.sock"


async def deliver_diamonds(row):
    if row["delivered"] is not None:
        return
    try:
        transport = httpx.AsyncHTTPTransport(uds=str(DIAMOND_SOCKET))
        async with httpx.AsyncClient(
            transport=transport, timeout=5, trust_env=False
        ) as client:
            result = await client.post(
                "http://localhost/credit",
                json=dict(
                    id=row["id"],
                    player=player_id(row["account"]),
                    points=row["points"],
                    diamonds=row["diamonds"],
                ),
            )
            result.raise_for_status()
            await run_in_threadpool(billing.confirm_diamonds, row, result.json())
        notify(row["account"])
    except (ValueError, httpx.HTTPError):
        logging.warning("Guandan delivery pending for %s", row["id"])


async def retry_diamonds():
    while True:
        await asyncio.sleep(5)
        try:
            rows = await run_in_threadpool(billing.pending_diamonds)
            await asyncio.gather(*(deliver_diamonds(row) for row in rows))
        except Exception:
            logging.exception("Guandan delivery sweep failed")


@asynccontextmanager
async def lifespan(app):
    worker = asyncio.create_task(retry_diamonds())
    try:
        yield
    finally:
        worker.cancel()
        with suppress(asyncio.CancelledError):
            await worker


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["180.184.177.162"])
wallet = TestWallet(Path(os.environ["FANN_DATA"]) / "credits.sqlite")
billing = SandboxBilling(wallet)
sects = Cultivation(billing, os.environ.get("FANN_WYQXX", Path(__file__).parent))
network = None
if os.environ.get("WY_HTML"):
    from wyqxx_gateway import Online

    network = Online(sects)
    sects.client = network.client
COOKIE = "phyntom_session"
# This preview runs one Uvicorn worker. Events contain no identity or balance.
# Every snapshot still requires a current session and an account match.
subscribers: dict[str, set[asyncio.Event]] = {}


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD") and (
        request.headers.get("origin") != MEGA or request.headers.get("x-fann") != "1"
    ):
        return Response(status_code=403)
    res = await call_next(request)
    if not (network and request.url.path.startswith(("/store-api/wyqxx/audio/","/store-api/wyqxx/fairy/")) and res.status_code in (200,206)):
        res.headers["Cache-Control"] = "private, no-store"
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["X-Frame-Options"] = "SAMEORIGIN"
    res.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
        "frame-src 'self' "
        + METAL_MAX
        + "; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"
    )
    if request.url.path == "/store-api/wyqxx/play":
        connect = "connect-src 'self'" + (" " + network.ws if network else "")
        media = "media-src 'self'; " if network else ""
        images = "img-src data: 'self'" if network else "img-src data:"
        res.headers["Content-Security-Policy"] = (
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
            f"{images}; font-src data:; {connect}; {media}frame-ancestors 'self'; "
            "base-uri 'none'; form-action 'none'"
        )
    return res


@app.get("/store-api/catalog")
def catalog(wyqxx_client: bool = False):
    # Guandan is visible in both storefronts; cultivation still requires test opt-in.
    tables = [guandan()]
    if wyqxx_client and sects.client.is_file() and (network or sects.rules.is_file()):
        game = wyqxx()
        if network:
            game.update(
                network=True, version="0.0.1689 · H5",
                desc="使用 Mega X 账号进入联网一区。角色进度由游戏服务器保存，1 个测试点可兑换 10 仙玉。",
                descEn="Join the shared server with Mega X. One test point grants 10 jade. Progress saves on the game server.",
            )
        tables.append(game)
    return dict(
        games=[metal_max(), foreal(), *tables, *seed], identity=True, metal=METAL_MAX, files={}
    )


app.get("/demo/{key}")(online)
app.get("/offline/{key}")(offline)


async def platform(request: Request, game=False):
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "请先登录 Mega X")
    # NodePort is on this host. Only this cookie reaches the identity service.
    try:
        async with httpx.AsyncClient(
            base_url="http://127.0.0.1:30801",
            trust_env=False,
            timeout=6,
            headers={
                "Origin": MEGA,
                "Host": "180.184.177.162",
                "X-Forwarded-Proto": "https",
            },
            cookies={COOKIE: token},
        ) as client:
            result = (
                await client.post("/v1/me/game-login", json={})
                if game
                else await client.get("/v1/me")
            )
            if result.status_code == 401:
                raise HTTPException(401, "请重新登录 Mega X")
            result.raise_for_status()
            return result.json()
    except (ValueError, httpx.HTTPError):
        raise HTTPException(503, "官网账号服务暂不可用") from None


async def account(request: Request):
    return (await platform(request))["user"]["id"]


if network:
    network.mount(app, account)


@app.get("/store-api/wallet/{game}")
def view(game: str, uid: str = Depends(account)):
    return wallet.view(uid, game)


@app.post("/store-api/exchange")
async def exchange(order: Order, uid: str = Depends(account)):
    result = await run_in_threadpool(wallet.exchange, uid, order)
    notify(uid)
    return result


def notify(uid):
    for changed in subscribers.get(uid, ()):
        changed.set()


@app.get("/store-api/billing")
def balance(uid: str = Depends(account)):
    return billing.view(uid)


@app.get("/store-api/wyqxx/play")
def wyqxx_client(uid: str = Depends(account)):
    if not sects.client.is_file():
        raise HTTPException(503, "试玩服务尚未就绪")
    return FileResponse(
        sects.client, media_type="text/html", headers={"Content-Encoding": "gzip"}
    )


@app.get("/store-api/wyqxx/state")
async def cultivation_state(uid: str = Depends(account)):
    if network:
        return await network.balance(uid)
    return await run_in_threadpool(sects.state, uid)


@app.post("/store-api/wyqxx/save")
def save_sect(update: Progress, uid: str = Depends(account)):
    if network:
        raise HTTPException(409, "联网版由游戏服务端自动存档")
    return sects.state(uid, update)


@app.get("/store-api/billing/wyqxx")
async def jade_balance(request_id: str | None = None, uid: str = Depends(account)):
    if network:
        return await network.balance(uid, request_id)
    return await run_in_threadpool(sects.jade, uid, request_id)


@app.post("/store-api/billing/wyqxx")
async def jade_exchange(order: JadeOrder, uid: str = Depends(account)):
    result = (
        await network.balance(uid, order.request_id, order)
        if network else await run_in_threadpool(sects.jade, uid, order.request_id, order)
    )
    notify(uid)
    return result


@app.get("/store-api/billing/guandan")
def diamond_status(request_id: str | None = None, uid: str = Depends(account)):
    return billing.diamond_status(uid, request_id)


@app.post("/store-api/billing/guandan")
async def diamond_order(order: DiamondOrder, uid: str = Depends(account)):
    if not DIAMOND_SOCKET.is_socket():
        raise HTTPException(503, "掼蛋服务暂不可用，请稍后再试")
    row = await run_in_threadpool(billing.reserve_diamonds, uid, order)
    notify(uid)
    await deliver_diamonds(row)
    return await run_in_threadpool(billing.diamond_status, uid, order.request_id)


@app.post("/store-api/billing/orders")
async def checkout(order: TopUp, uid: str = Depends(account)):
    result = await run_in_threadpool(billing.create, uid, order)
    notify(uid)
    return result


@app.post("/store-api/billing/orders/{oid}")
async def settle(oid: str, decision: Decision, uid: str = Depends(account)):
    result = await run_in_threadpool(billing.decide, uid, oid, decision)
    notify(uid)
    return result


@app.post("/store-api/billing/ai-native/summary")
async def summarize(task: SummaryTask, uid: str = Depends(account)):
    result = await run_in_threadpool(billing.run_ai, uid, task)
    notify(uid)
    return result


async def changes(uid):
    changed = asyncio.Event()
    watchers = subscribers.setdefault(uid, set())
    watchers.add(changed)
    try:
        # Reading a snapshot after subscribing also closes any reconnect gap.
        yield "data: refresh\n\n"
        while True:
            try:
                await asyncio.wait_for(changed.wait(), 12)
            except TimeoutError:
                yield ": heartbeat\n\n"
            else:
                changed.clear()
                yield "data: refresh\n\n"
    finally:
        watchers.discard(changed)
        if not watchers:
            subscribers.pop(uid, None)


@app.get("/store-api/watch/metal-max")
async def watch(uid: str = Depends(account)):
    return StreamingResponse(
        changes(uid),
        media_type="text/event-stream",
        headers={"X-Accel-Buffering": "no"},
    )


async def metal_roles(credentials):
    # Standard account login returns the roster. Never select a player or send
    # a currency command. Only the existing game server supplies IDs and names.
    uri = "controller.user.register"
    async with asyncio.timeout(12), connect(
        "ws://127.0.0.1:8000/ws", proxy=None, open_timeout=5, close_timeout=2
    ) as ws:
        await ws.send(
            json.dumps(
                dict(
                    uri=uri,
                    method="POST",
                    data={
                        "email": credentials["email"],
                        "crypto_pwd": credentials["password"],
                    },
                )
            )
        )
        async for raw in ws:
            msg = json.loads(raw)
            if msg.get("uri") != uri:
                continue
            if msg.get("code") != 200:
                raise HTTPException(
                    409, "游戏账号未匹配，请先从商店进入 Metal Max 并完成建角"
                )
            return [
                (str(r["uid"]), str(r["nickname"])) for r in msg["data"]["characters"]
            ]
    raise HTTPException(502, "游戏连接已关闭")


@app.post("/store-api/roles/metal-max")
async def sync(request: Request, uid: str = Depends(account)):
    credentials = await platform(request, game=True)
    try:
        roles = await metal_roles(credentials)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(502, "暂时无法同步角色，请稍后重试") from None
    wallet.roster(uid, "metal-max", roles)
    return wallet.view(uid, "metal-max")


app.mount("/", StaticFiles(directory=os.environ["FANN_SITE"], html=True))
