"""Package checked-out submodules without editing either source tree."""

from pathlib import Path
import hashlib
import re
import shutil
import tarfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
CLIENT = ROOT / "frontend/phaser3/guandan/public"
SERVER = ROOT / "backend/guandan-server"
PREFIX = "/store-test/guandan/"
OUTPUT = HERE.parents[1] / ".cache/guandan"
# Only root-relative URL literals. Leave sprite keys, SVG tags and API suffixes intact.
URL = re.compile(
    r"""(?<=["'(\x60])/(?=(?:api|media|skin|vendor|ws)/|[a-z-]+\.(?:mjs|css|html|svg)|[?])"""
)


def hosted(path):
    text = path.read_text("utf8")
    if path.name == "lobby.mjs":
        old = "await ctx.api('session',{action:'logout'});location.replace('/')"
        if old not in text:
            raise ValueError("Client exit handler changed")
        text = text.replace(
            old,
            "if(parent===window)location.replace('STORE_HOME');else parent.postMessage('guandan:exit',location.origin)",
        )
        text = text.replace("退出登录", "返回商店").replace(
            "本机测试账号", "Mega X 测试账号"
        )
        locked = "locked('diamonds','sky','','钻石充值')"
        if locked not in text or "case 'wallet':{" not in text:
            raise ValueError("Guandan wallet changed")
        text = text.replace(
            locked, "button('megaxDiamonds','Mega X 点数兑换钻石','sky')"
        )
        text = text.replace(
            "case 'wallet':{",
            """case 'megaxDiamonds':
      close()
      if(parent===window)window.open('/store-test/zh/fann-gaming-ai/#diamonds','_blank','noopener')
      else parent.postMessage('guandan:diamonds',location.origin)
      break
    case 'wallet':{""",
        )
    if path.name == "app.mjs":
        text += """
// Do not trust a client-supplied amount. Fetch the authoritative game snapshot.
window.addEventListener('message',event=>{
  if(event.source===parent&&event.origin===location.origin&&event.data==='guandan:refresh')sync()
})
"""
    text = URL.sub(PREFIX, text)
    text = text.replace('href="/"', f'href="{PREFIX}"')
    for action in ("assign", "replace"):
        text = text.replace(f"location.{action}('/')", f"location.{action}('{PREFIX}')")
    text = text.replace("STORE_HOME", "/store-test/zh/fann-gaming-ai/")
    for old, new in [
        ("本地牌桌", "掼蛋测试服"),
        ("本地服务", "测试服务"),
        ("本地记录", "测试记录"),
        ("本地好友房", "好友房"),
        ("没有接入线上账号或历史赛季数据", "仅使用测试服战绩"),
    ]:
        text = text.replace(old, new)
    return text


def build(out):
    out.mkdir(parents=True, exist_ok=True)
    app = out / "app"
    files = [
        (SERVER / "workspace/package.json", "package.json"),
        (SERVER / "config.json", "guandan-server/config.json"),
        (SERVER / "tools/local_mysql.py", "guandan-server/tools/local_mysql.py"),
        (HERE / "serve.py", "guandan-server/serve.py"),
        (HERE.parent / "diamonds.py", "guandan-server/diamonds.py"),
    ]
    for group, glob in [("game_server", "*.py"), ("data", "*.json")]:
        files.extend(
            (src, "guandan-server/" + src.relative_to(SERVER).as_posix())
            for src in (SERVER / group).glob(glob)
        )
    files.extend(
        (src, "guandan/public/" + src.relative_to(CLIENT).as_posix())
        for src in CLIENT.rglob("*")
        if src.is_file() and src.name not in ("login.mjs", "login.html", "login.css")
    )
    if (
        not (CLIENT / "index.html").is_file()
        or not (CLIENT / "skin/layouts.json").is_file()
    ):
        raise ValueError(f"Initialize {CLIENT.parent.relative_to(ROOT).as_posix()} first")
    with tarfile.open(out / "guandan.tgz", "w:gz", compresslevel=2) as tar:
        for src, key in files:
            dst = app / key
            dst.parent.mkdir(exist_ok=True, parents=True)
            if src.parent == CLIENT and src.suffix in (".mjs", ".html", ".css"):
                dst.write_text(hosted(src), encoding="utf8", newline="\n")
            else:
                shutil.copyfile(src, dst)
            tar.add(dst, "app/" + key)
        tar.add(HERE / "compose.yaml", "compose.yaml")
    print(
        "Guandan files",
        len(files),
        "sha256",
        hashlib.sha256((out / "guandan.tgz").read_bytes()).hexdigest(),
    )


if __name__ == "__main__":
    build(OUTPUT)
