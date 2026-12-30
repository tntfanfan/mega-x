"""WYQXX session and content bridge for separate live and isolated shards."""

from hashlib import sha256
from pathlib import Path
from typing import Literal
import asyncio
import os
import re
import httpx
from fastapi import Depends, HTTPException, WebSocket, WebSocketDisconnect
from websockets.asyncio.client import connect
from websockets.exceptions import ConnectionClosed
from games import MEGA
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool
from starlette.responses import FileResponse


class ChannelOrder(BaseModel):
    model_config = ConfigDict(extra="forbid")
    intent: str = Field(pattern=r"^[a-f0-9]{40}$")


class PromoEvent(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    event: Literal["open", "play", "progress", "ended", "cancel"]
    placement: str = Field(pattern=r"^(daily:3501|gift:[A-Za-z]+:[0-9]{1,8})$", max_length=60)
    ticket: str | None = Field(default=None, pattern=r"^[a-f0-9]{40}$")
    ms: int = Field(default=0, ge=0, le=8640)


class SurveyAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    address: str = Field(min_length=1, max_length=80)
    answer: int = Field(ge=1, le=3)


class Pair(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str = Field(pattern="^[A-F0-9]{10}$")


class Online:
    def __init__(self, sects):
        self.sects = sects
        self.official = sects is None
        self.client = Path(os.environ["WY_HTML"])
        self.control = "http://127.0.0.1:" + str(int(os.environ["WY_CONTROL_PORT"]))
        self.upstream = "ws://127.0.0.1:" + str(int(os.environ["WY_GAME_PORT"])) + "/ws"
        self.relay = os.environ.get("WY_STORE_WSS") == "1"
        self.ws = ("wss://" + MEGA.removeprefix("https://") + "/store-test/store-api/wyqxx/ws"
                   if self.relay else self.upstream)
        if self.official:
            self.ws = "wss://" + MEGA.removeprefix("https://") + "/games/store-api/wyqxx/ws"
            self.relay = True
            self.key = Path(os.environ["WY_KEY_FILE"]).read_text().strip()
        else:
            self.key = os.environ["WY_CONTROL_KEY"]
        if len(self.key) < 32 or not self.client.is_file():
            raise RuntimeError("Build the local H5 client and configure the private server first")

    async def send(self, uid, path, **params):
        namespace = "megax/wyqxx/live/" if self.official else "megax/wyqxx/test/"
        account = sha256((namespace + str(uid)).encode()).hexdigest()
        async with httpx.AsyncClient(trust_env=False, timeout=8) as client:
            try:
                response = await client.post(
                    self.control + path, json=dict(account=account, **params),
                    headers={"Authorization": "Bearer " + self.key},
                )
                if path == "/commerce" and response.status_code in (400, 404, 409):
                    raise HTTPException(response.status_code, "角色或订单不匹配")
                if response.status_code == 409:
                    if path == "/quote":
                        raise HTTPException(409, "订单无效或已过期，请返回重新选择")
                    if path == "/promo":
                        raise HTTPException(409, "本次观看未完成或已失效，请重新观看")
                    if path == "/survey":
                        raise HTTPException(409, "问卷状态已变更，请刷新")
                    raise HTTPException(409, "配对码无效或已过期，请重新登录安卓客户端")
                response.raise_for_status()
                return response.json()
            except (httpx.HTTPError, ValueError):
                raise HTTPException(503, "联网服务暂不可用，请用原订单重试或再次进入游戏") from None

    async def balance(self, uid, request_id=None, order=None, session=False):
        # The legacy snapshot is frozen while the network client is enabled.
        # Its unspent entitlement supplies a cumulative watermark, never a
        # replacement for the authoritative in-game balance.
        if order:
            if order.account != uid:
                raise HTTPException(409, "请刷新当前账号")
            await self.balance(uid)
        receipt = await run_in_threadpool(self.sects.jade, uid, request_id, order, online=True)
        total = receipt["jade"]
        result = await self.send(uid, "/session" if session else "/sync", entitlement=total)
        if result["credited"] < total:
            raise HTTPException(503, "正在同步仙玉，请用原订单重试")
        if session:
            return dict(h=result["h"], openId=result["openId"], wsUrl=self.ws, audio=True,
                        fairy=(self.client.parent / "fairy").is_dir(),
                        sandboxChannels=result.get("sandboxChannels",False))
        receipt["jade"] = result["jade"]
        return receipt

    async def forward(self, socket, account):
        # Only the store proxy terminates TLS. Neither cookies nor arbitrary
        # URLs are forwarded to the game. It still authenticates User.enter.
        if socket.headers.get("origin") != MEGA or socket.query_params:
            return await socket.close(code=1008)
        try:
            uid = await account(socket)
        except HTTPException:
            return await socket.close(code=1008)

        async def check_identity():
            while True:
                await asyncio.sleep(30)
                if await account(socket) != uid:
                    return 1008

        async def outgoing(game):
            while True:
                message = await socket.receive()
                if message["type"] == "websocket.disconnect":
                    return 1000
                packet = message.get("bytes")
                if packet is None:
                    return 1003
                if len(packet) > 4 * 1024 * 1024:
                    return 1009
                await game.send(packet)

        async def incoming(game):
            async for packet in game:
                if not isinstance(packet, bytes):
                    return 1003
                await socket.send_bytes(packet)
            return 1000

        await socket.accept()
        try:
            async with connect(self.upstream, proxy=None, open_timeout=5, close_timeout=2,
                               compression=None, max_size=4 * 1024 * 1024) as game:
                tasks = [asyncio.create_task(run) for run in (incoming(game), outgoing(game), check_identity())]
                try:
                    done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                    code = next(iter(done)).result()
                finally:
                    for task in tasks:
                        task.cancel()
                    await asyncio.gather(*tasks, return_exceptions=True)
        except HTTPException:
            code = 1008
        except (WebSocketDisconnect, ConnectionClosed, OSError, TimeoutError):
            code = 1011
        if socket.client_state.name == "CONNECTED":
            await socket.close(code=code)

    def mount(self, app, account):
        if self.relay:
            @app.websocket("/store-api/wyqxx/ws")
            async def game_socket(socket: WebSocket):
                await self.forward(socket, account)

        if not self.official:
            from cultivation import JadeOrder
            from billing import JADE_PER_POINT

            @app.post("/store-api/wyqxx/quote")
            async def quote(body: ChannelOrder, uid=Depends(account)):
                sku = await self.send(uid, "/quote", intent=body.intent)
                snapshot = await self.balance(uid)
                return dict(**sku, jade=sku["points"] * JADE_PER_POINT, balance=snapshot["points"])

            @app.post("/store-api/wyqxx/checkout")
            async def checkout(body: ChannelOrder, uid=Depends(account)):
                request_id = "wy-mx-" + body.intent
                existing = await self.balance(uid, request_id)
                if existing["delivery"]:
                    return existing
                sku = await self.send(uid, "/quote", intent=body.intent)
                order = JadeOrder(request_id=request_id, account=uid, points=sku["points"])
                return await self.balance(uid, request_id, order)

            @app.post("/store-api/wyqxx/survey")
            async def survey(body: SurveyAnswer, uid=Depends(account)):
                return await self.send(uid, "/survey", address=body.address, answer=body.answer)

        @app.post("/store-api/wyqxx/promo")
        async def promo(body: PromoEvent, uid=Depends(account)):
            return await self.send(uid, "/promo", **body.model_dump())

        @app.get("/store-api/wyqxx/promo/{ticket}/{ext}")
        async def promo_media(ticket: str, ext: str, placement: str, uid=Depends(account)):
            if not re.fullmatch(r"[a-f0-9]{40}",ticket) or ext not in ("mp4","webm") or len(placement)>60:
                raise HTTPException(404)
            base=self.client.parent/"promo" if self.official else Path(__file__).resolve().parents[1]/"public/assets/phyntom-x8"
            path=base/("hero-x8."+ext)
            if not path.is_file():
                raise HTTPException(503, "暂时无法播放宣传片")
            await self.send(uid,"/promo",event="media",ticket=ticket,placement=placement)
            return FileResponse(path,media_type="video/"+ext,headers={"Cache-Control":"private, no-store"})

        @app.get("/store-api/wyqxx/fairy/{digest}")
        def fairy(digest: str, uid=Depends(account)):
            if not re.fullmatch(r"[0-9a-f]{64}",digest):
                raise HTTPException(404)
            path=self.client.parent/"fairy"/(digest+".json.gz")
            if not path.is_file():
                raise HTTPException(404)
            return FileResponse(path,media_type="application/json",headers={
                "Content-Encoding":"gzip", "Cache-Control":"private, max-age=31536000, immutable"})

        @app.get("/store-api/wyqxx/audio/{clip}")
        def audio(clip: str, uid=Depends(account)):
            if not re.fullmatch(r"[0-9a-f]{64}\.(ogg|m4a)",clip):
                raise HTTPException(404)
            path=self.client.parent / "audio" / clip
            if not path.is_file():
                raise HTTPException(404)
            return FileResponse(path,media_type="audio/ogg" if clip.endswith(".ogg") else "audio/mp4",
                                headers={"Cache-Control":"private, max-age=31536000, immutable"})

        # Android 5703 reads center/cdn_conf.service. Only expose a locally
        # provisioned Mega X image. Never redirect players to the old publisher.
        def service_image():
            path = os.environ.get("WY_SERVICE_PNG")
            return Path(path) if path and Path(path).is_file() else None

        @app.get("/store-api/wyqxx/center/cdn_conf")
        async def cdn_conf(uid=Depends(account)):
            return {"service": "center/service.png" if service_image() else ""}

        @app.get("/store-api/wyqxx/center/service.png")
        async def service_png(uid=Depends(account)):
            path = service_image()
            if not path:
                raise HTTPException(404, "暂未配置客服二维码")
            return FileResponse(path,media_type="image/png",headers={
                "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"})

        @app.post("/store-api/wyqxx/session")
        async def enter(uid=Depends(account)):
            if self.official:
                result = await self.send(uid, "/session")
                return dict(h=result["h"], openId=result["openId"], wsUrl=self.ws,
                            audio=True, fairy=True, sandboxChannels=False)
            return await self.balance(uid, session=True)

        @app.post("/store-api/wyqxx/pair")
        async def pair(body: Pair, uid=Depends(account)):
            return await self.send(uid, "/pair", code=body.code)
