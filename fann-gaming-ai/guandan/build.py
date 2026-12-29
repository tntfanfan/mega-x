"""Package checked-out submodules without editing either source tree."""

import argparse
import os
from pathlib import Path
import hashlib
import re
import shutil
import tarfile

HERE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get("LGH_ROOT", HERE.parents[3]))
CLIENT = ROOT / "frontend/pixijs/guandan/public"
SERVER = ROOT / "backend/guandan-server"
PREFIX = "/store-test/guandan/"
OUTPUT = HERE.parents[1] / ".cache/guandan"
# Only root-relative URL literals. Leave sprite keys, SVG tags and API suffixes intact.
URL = re.compile(
    r"""(?<=["'(\x60])/(?=(?:api|media|skin|vendor|ws)/|[a-z-]+\.(?:mjs|css|html|svg)|[?])"""
)


def hosted(path, production=False):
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
            "本机测试账号", "Mega X 账号" if production else "Mega X 测试账号"
        )
        locked = "locked('diamonds','sky','','钻石充值')"
        if locked not in text or "case 'wallet':{" not in text:
            raise ValueError("Guandan wallet changed")
        if production:
            text = text.replace(locked, "button('megaxWallet','Mega X 钱包','sky')")
            text = text.replace("case 'wallet':{", """case 'megaxWallet':
      close()
      if(parent===window)window.open('/zh/account/?view=wallet','_blank','noopener')
      else parent.postMessage('guandan:wallet',location.origin)
      break
    case 'wallet':{""")
        else:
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
    prefix = "/games/guandan/" if production else PREFIX
    text = URL.sub(prefix, text)
    text = text.replace('href="/"', f'href="{prefix}"')
    for action in ("assign", "replace"):
        text = text.replace(f"location.{action}('/')", f"location.{action}('{prefix}')")
    text = text.replace("STORE_HOME", "/zh/fann-gaming-ai/" if production else "/store-test/zh/fann-gaming-ai/")
    for old, new in [
        ("本地牌桌", "掼蛋" if production else "掼蛋测试服"),
        ("本地服务", "游戏服务" if production else "测试服务"),
        ("本地记录", "游戏记录" if production else "测试记录"),
        ("本地好友房", "好友房"),
        ("没有接入线上账号或历史赛季数据", "使用当前游戏服战绩" if production else "仅使用测试服战绩"),
    ]:
        text = text.replace(old, new)
    return text


def build(out, production=False):
    out.mkdir(parents=True, exist_ok=True)
    app = out / "app"
    files = [
        (SERVER / "workspace/package.json", "package.json"),
        (SERVER / "config.json", "guandan-server/config.json"),
        (SERVER / "tools/local_mysql.py", "guandan-server/tools/local_mysql.py"),
        (HERE / "serve.py", "guandan-server/serve.py"),
        (HERE.parent / "diamonds.py", "guandan-server/diamonds.py"),
        (ROOT / "plugins/megax_admin.py", "guandan-server/megax_admin.py"),
        (ROOT / "plugins/megax_commerce.py", "guandan-server/megax_commerce.py"),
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
                dst.write_text(hosted(src, production), encoding="utf8", newline="\n")
            else:
                shutil.copyfile(src, dst)
            tar.add(dst, "app/" + key)
        tar.add(HERE / ("compose.production.yaml" if production else "compose.yaml"), "compose.yaml")
    print(
        "Guandan files",
        len(files),
        "sha256",
        hashlib.sha256((out / "guandan.tgz").read_bytes()).hexdigest(),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--production", action="store_true")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    build(args.out or (OUTPUT.with_name("guandan-production") if args.production else OUTPUT), args.production)
