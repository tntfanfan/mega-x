"""Loopback-only FannX preview. Run from mega-x with npm run fann:local."""

from contextlib import closing, contextmanager
import hashlib
import json
import os
import secrets
import sqlite3
from pathlib import Path
from urllib.parse import urlparse

from exchange import Order, TestWallet, SAMPLE
from games import seed, demos, online, offline, guandan, metal_max, METAL_MAX
import uvicorn
from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent
SITE = ROOT.parent / "node_modules/.fann-preview"
DATA = Path(os.getenv("FANN_DATA", ROOT.parent / ".cache/fann"))
DATA.mkdir(parents=True, exist_ok=True)
wallet = TestWallet(DATA / "credits.sqlite")
METAL = os.getenv("FANN_METAL_URL", METAL_MAX).rstrip("/")
app = FastAPI(docs_url=None, redoc_url=None)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)


@contextmanager
def connect():
    with closing(sqlite3.connect(DATA / "store.sqlite")) as db, db:
        yield db


with connect() as db:
    db.executescript("""
    CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY, body TEXT);
    CREATE TABLE IF NOT EXISTS history(id TEXT, body TEXT);
    CREATE TABLE IF NOT EXISTS events(id TEXT, action TEXT, ts TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS files(name TEXT PRIMARY KEY, size INTEGER, digest TEXT);
    CREATE TABLE IF NOT EXISTS accounts(email TEXT PRIMARY KEY, salt BLOB, digest BLOB);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, email TEXT, created INTEGER DEFAULT (unixepoch()));
    """)
    for g in seed:
        db.execute("INSERT OR IGNORE INTO games VALUES(?,?)", (g["id"], json.dumps(g)))
    if METAL:
        g = metal_max(METAL)
        db.execute("INSERT OR IGNORE INTO games VALUES(?,?)", (g["id"], json.dumps(g)))


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD") and (
        request.headers.get("origin") != str(request.base_url).rstrip("/")
        or request.headers.get("x-fann") != "1"
    ):
        return Response(status_code=403)
    res = await call_next(request)
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["X-Frame-Options"] = "SAMEORIGIN"
    res.headers["Cache-Control"] = "no-store"
    return res


class Game(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,60}$")
    name: str = Field(min_length=1, max_length=80)
    en: str = ""
    genre: str = ""
    genreEn: str = ""
    desc: str = ""
    descEn: str = ""
    shot1: str = ""
    shot2: str = ""
    video: str = ""
    cover: str
    version: str = Field(min_length=1, max_length=48)
    published: bool = False
    mobile: bool = True
    web: str = ""
    pc: str = ""
    android: str = ""
    ios: str = ""


def validate(g):
    if g.id == "guandan":
        raise HTTPException(409, "掼蛋使用独立游戏服务")
    if not g.name.strip() or not any([g.web, g.pc, g.android, g.ios]):
        raise HTTPException(422, "请填写名称和至少一个发行地址")
    for key in ["web", "pc", "android", "ios", "cover", "shot1", "shot2", "video"]:
        v = getattr(g, key)
        if not v or (key == "cover" and v in ["0", "1", "2", "3", "orbit"]):
            continue
        if key == "web" and v == METAL and g.id == "metal-max":
            continue
        if "\\" in v or any(c.isspace() for c in v):
            raise HTTPException(422, key)
        u = urlparse(v)
        if (
            u.scheme == "https"
            and u.hostname
            and (key != "ios" or u.hostname == "apps.apple.com")
        ):
            continue
        if key == "web" and v == "/demo/" + g.id and g.id in demos:
            continue
        if key == "pc" and v == "/offline/" + g.id and g.id in demos:
            continue
        if key == "cover" and v.startswith("/assets/") and ".." not in v:
            continue
        if (
            v.startswith("/files/")
            and Path(v).name == v[7:]
            and (DATA / v[7:]).is_file()
        ):
            if Path(v).suffix in {
                "video": [".mp4", ".webm"],
                "cover": [".png", ".jpg", ".webp", ".avif"],
                "pc": [".zip", ".exe", ".msi", ".dmg"],
                "android": [".apk"],
            }.get("cover" if key.startswith("shot") else key, []):
                continue
        raise HTTPException(422, "请使用 HTTPS 地址或上传对应文件 · " + key)


@app.get("/store-api/catalog")
def catalog(admin: bool = False):
    with connect() as db:
        games = [
            json.loads(x[0])
            for x in db.execute("SELECT body FROM games ORDER BY rowid")
        ]
        # The configured launch URL belongs to this preview, not the saved metadata.
        for game in games:
            if game["id"] == "metal-max":
                game["web"] = METAL
                game["external"] = True
        games.sort(key=lambda game: game["id"] != "metal-max")
        if not admin and not any(g["id"] == "guandan" for g in games):
            games.insert(1 if METAL else 0,guandan(local=True))
        files = {
            "/files/" + n: dict(size=s, sha256=h)
            for n, s, h in db.execute("SELECT * FROM files")
        }
        stats = {}
        if admin:
            for k, a, n in db.execute(
                "SELECT id,action,count(*) FROM events GROUP BY id,action"
            ):
                stats.setdefault(k, {})[a] = n
            for k, n in db.execute("SELECT id,count(*) FROM history GROUP BY id"):
                stats.setdefault(k, {})["versions"] = n
    return dict(
        games=[
            g
            for g in games
            if (g["published"] or admin) and (METAL or g["id"] != "metal-max")
        ],
        stats=stats,
        files=files,
        identity=False,
        metal=METAL,
    )


@app.post("/store-api/save")
def save(g: Game):
    validate(g)
    with connect() as db:
        db.execute("INSERT INTO history SELECT * FROM games WHERE id=?", (g.id,))
        db.execute(
            "INSERT INTO games VALUES(?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
            (g.id, g.model_dump_json()),
        )
    return True


@app.post("/store-api/revert/{key}")
def revert(key: str):
    with connect() as db:
        row = db.execute(
            "SELECT rowid,body FROM history WHERE id=? ORDER BY rowid DESC LIMIT 1",
            (key,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "无历史版本")
        db.execute("UPDATE games SET body=? WHERE id=?", (row[1], key))
        db.execute("DELETE FROM history WHERE rowid=?", (row[0],))
    return True


@app.post("/store-api/upload")
def upload(file: UploadFile):
    suffix = Path(file.filename).suffix.lower()
    if suffix not in [
        ".mp4",
        ".webm",
        ".png",
        ".jpg",
        ".webp",
        ".avif",
        ".zip",
        ".apk",
        ".exe",
        ".msi",
        ".dmg",
    ]:
        raise HTTPException(422, "不支持的文件格式")
    h = hashlib.sha256()
    tmp = DATA / (secrets.token_hex(16) + ".part")
    try:
        with tmp.open("wb") as f:
            while chunk := file.file.read(1024 * 1024):
                if f.tell() + len(chunk) > 2**31:
                    raise HTTPException(413, "文件超过 2 GB")
                f.write(chunk)
                h.update(chunk)
            size = f.tell()
        if not size:
            raise HTTPException(422, "空文件")
        name = h.hexdigest() + suffix
        tmp.replace(DATA / name)
        with connect() as db:
            db.execute(
                "INSERT OR IGNORE INTO files VALUES(?,?,?)", (name, size, h.hexdigest())
            )
        return "/files/" + name
    finally:
        tmp.unlink(missing_ok=True)


@app.get("/files/{name}")
def file(name: str):
    with connect() as db:
        if not db.execute("SELECT 1 FROM files WHERE name=?", (name,)).fetchone():
            raise HTTPException(404)
    return FileResponse(
        DATA / name,
        filename=(
            name
            if Path(name).suffix in [".zip", ".exe", ".apk", ".dmg", ".msi"]
            else None
        ),
    )


def published(key):
    with connect() as db:
        row = db.execute("SELECT body FROM games WHERE id=?", (key,)).fetchone()
    if not row or not json.loads(row[0])["published"]:
        raise HTTPException(404)
    return json.loads(row[0])


@app.post("/store-api/event/{key}/{action}")
def record(key: str, action: str):
    published(key)
    if action not in ("view", "play", "download"):
        raise HTTPException(422)
    with connect() as db:
        db.execute("INSERT INTO events(id,action) VALUES(?,?)", (key, action))
    return True


@app.get("/demo/{key}")
def play_demo(key: str, lang: str = "zh"):
    published(key)
    return online(key, lang)


@app.get("/offline/{key}")
def download_demo(key: str, lang: str = "zh"):
    published(key)
    return offline(key, lang)


def local_account(request):
    with connect() as db:
        row = db.execute(
            "SELECT email FROM sessions WHERE token=? AND created>unixepoch()-604800",
            (request.cookies.get("fann_local", ""),),
        ).fetchone()
    return row[0] if row else None


@app.get("/store-api/wallet/{game}")
def balance(game: str, request: Request):
    email = local_account(request)
    if not email:
        raise HTTPException(401, "请先登录")
    published(game)
    wallet.roster(email, game, SAMPLE)
    return wallet.view(email, game)


@app.post("/store-api/exchange")
def exchange(order: Order, request: Request):
    email = local_account(request)
    if not email:
        raise HTTPException(401, "请先登录")
    published(order.game)
    return wallet.exchange(email, order)


@app.api_route("/store-api/auth/{action}", methods=["GET", "POST"])
async def auth(action: str, request: Request):
    if action not in ("me", "login", "logout", "register", "trial") or (
        action == "me"
    ) != (request.method == "GET"):
        raise HTTPException(405)
    token = request.cookies.get("fann_local", "")
    payload = await request.json() if action in ("login", "register") else {}
    with connect() as db:
        if action == "me":
            email = local_account(request)
            return {"user": {"email": email, "id": email} if email else None}
        res = Response("{}", media_type="application/json")
        if action == "logout":
            db.execute("DELETE FROM sessions WHERE token=?", (token,))
            res.delete_cookie("fann_local")
            return res
        if action == "trial":
            email = "试玩-" + secrets.token_hex(3) + "@local.test"
        else:
            email = payload["email"].strip().lower()
            pw = payload["password"].encode()
            if "@" not in email or len(pw) < 8:
                raise HTTPException(422, "邮箱或密码格式不正确")
            row = db.execute(
                "SELECT salt,digest FROM accounts WHERE email=?", (email,)
            ).fetchone()
            salt = row[0] if row else secrets.token_bytes(16)
            digest = hashlib.scrypt(pw, salt=salt, n=16384, r=8, p=1)
            if action == "register" and not row:
                db.execute("INSERT INTO accounts VALUES(?,?,?)", (email, salt, digest))
            elif (
                action != "login"
                or not row
                or not secrets.compare_digest(row[1], digest)
            ):
                raise HTTPException(409, "账号已存在或登录信息错误")
        token = secrets.token_urlsafe(32)
        db.execute(
            "DELETE FROM sessions WHERE token=?",
            (request.cookies.get("fann_local", ""),),
        )
        db.execute("INSERT INTO sessions(token,email) VALUES(?,?)", (token, email))
        res.set_cookie(
            "fann_local", token, httponly=True, samesite="strict", max_age=604800
        )
        return res


@app.get("/fann-admin/")
def admin():
    return FileResponse(SITE / "fann-gaming-ai/index.html")


app.mount("/js", StaticFiles(directory=ROOT.parent / "public/js"))
app.mount("/assets", StaticFiles(directory=ROOT.parent / "public/assets"))
app.mount("/", StaticFiles(directory=SITE, html=True))
if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=5196)
