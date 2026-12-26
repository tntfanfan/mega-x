"""Build the hosted web trial from the checked-out wyqxx materials, read-only."""

from pathlib import Path
import gzip
import importlib.util
import json
import shutil
import sys
import tempfile

HERE = Path(__file__).resolve().parent
BASE = HERE.parents[1]
ORIGIN = HERE.parents[3] / "third_party/output/wyqxx"
SOURCE = ORIGIN / "tools/home"
OUT = BASE / ".cache/wyqxx/build"


def replace(text, start, end, replacement):
    if text.count(start) != 1:
        raise ValueError(f"Check upstream marker {start}")
    i = text.index(start)
    j = text.index(end, i + len(start)) if end else i + len(start)
    return text[:i] + replacement + text[j:]


def hosted(src):
    def adapt(name, changes):
        p = src / name
        text = p.read_text(encoding="utf8")
        for change in changes:
            text = replace(text, *change)
        p.write_text(text, encoding="utf8", newline="\n")

    # Give both the browser and the server the same starting balance on replay.
    adapt(
        "model.js",
        [
            ("function restore(text){", None, "function restore(text,credits=0){"),
            (
                "s=fresh(obj.profile);actions=[]",
                None,
                "s=fresh(obj.profile);s.gems=credits;actions=[]",
            ),
        ],
    )
    adapt(
        "index.html",
        [
            ("font-src data:;", None, "font-src data:; connect-src 'self';"),
            ("宗门 · 离线演示</title>", None, "宗门 · Mega X 网页试玩</title>"),
            ('<input id="restore"', '<div id="wait"', ""),
            (
                "<aside>",
                "</aside>",
                """<aside><strong>我要去修行</strong>
<p>网页试玩 · Mega X 测试服</p><p>开宗立派后，点底部「修炼」推进仙历。在「历练」进入锁妖塔，通关后可用仙玉扫荡。</p>
<p>本账号自动存档，点击仙玉可用测试点兑换。</p><button id="sideHelp" hidden>玩法与存档</button>""",
            ),
            (
                "</style>",
                None,
                """#sync{position:absolute;z-index:3;top:max(1.4%,env(safe-area-inset-top));left:50%;transform:translateX(-50%);border:0;border-radius:20px;background:#172f2ada;color:#faf5d8;font:clamp(11px,3.1cqw,15px)/1.5 sans-serif;padding:3px 12px;pointer-events:none;white-space:nowrap}
#sync[data-error]{background:#843628;pointer-events:auto}#wait{z-index:5}aside{max-width:240px}</style>""",
            ),
            (
                '<div id="controls"',
                None,
                '<button id="sync" hidden aria-live="polite" type="button"></button><div id="controls"',
            ),
        ],
    )
    adapt(
        "intro.js",
        [
            ("离线演示　·　0.0.1689", None, "Mega X　·　网页试玩"),
            (
                "   const links=node('div','links',null,box)",
                " }\n function form",
                "   node('div','caption','当前账号自动存档 · 仅使用测试点',box)\n",
            ),
            ("人物设定　·　离线简化", None, "人物设定　·　初入仙途"),
            (
                "新档从仙历 1 年、10 体力、0 灵石试算。每秒产出沿用截图，原版初始值未知。",
                None,
                "开宗后将自动保存进度。每个 Mega X 账号可拥有一个宗门。",
            ),
        ],
    )
    bridge = (HERE / "cloud.js").read_text(encoding="utf8")
    adapt(
        "ui.js",
        [
            (" function title(){", " function actor(", bridge + "\n"),
            (
                " function ask(title,fn){",
                " function guide(){",
                """ function help(){
   show('help','宗门云存档')
   para(sim.state.profile.sect+' · 仙历 '+sim.state.year+' 年')
   para('修炼和消费后自动同步。请在保存成功后再切换设备，避免同时在多个窗口修炼。')
   note('网页试玩采用简化玩法，仅使用测试点。仙玉可用于锁妖塔扫荡。')
   button('继续修行',close);button('新档指引',guide);button('修行记录',historyPanel)
   button('兑换仙玉',openWallet);button('保存并返回商店',leave)
 }
""",
            ),
            (
                "以上为离线试算路线。可在齿轮设置自动修炼。离开前记得导出进度。",
                None,
                "可在齿轮设置自动修炼。每次操作后自动保存。",
            ),
            (" function evidence(){", " function historyPanel(){", ""),
            (" function download(){", " function settings(){", ""),
            (
                "   note('以下工具与竖屏主页进度独立",
                " }\n function add(",
                "   button('兑换仙玉',openWallet)\n",
            ),
            ("()=>simple('gems','仙玉'", "\n add('stone'", "openWallet)"),
            ("离线演示说明与存档", None, "修行说明与云存档"),
            ("宗门 · 离线演示", None, "宗门 · 网页试玩"),
            (
                "sim.apply(op,arg);refresh()",
                None,
                "sim.apply(op,arg);refresh();syncSoon()",
            ),
            (
                "const r=sim.automatic();refresh()",
                None,
                "const r=sim.automatic();refresh();syncSoon()",
            ),
            (
                "act('cultivate');born=seconds",
                None,
                "act('cultivate');born=seconds;resumeEvent()\n }\n function resumeEvent(){\n   const s=sim.state",
            ),
            (
                "ready=true;last=performance.now();title();el('wait').hidden=true",
                None,
                "ready=true;last=performance.now();await boot();el('wait').hidden=true",
            ),
        ],
    )


def build():
    OUT.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        home = root / "tools/home"
        home.mkdir(parents=True)
        for pattern in ("*.js", "*.css", "index.html", "entry.py", "build.py"):
            for f in SOURCE.glob(pattern):
                shutil.copyfile(f, home / f.name)
        hosted(home)
        # The supplied generator writes the recipe index and the HTML next to its
        # sources. Run that part on a disposable copy and only read the art.
        sys.path.insert(0, str(home))
        spec = importlib.util.spec_from_file_location("wy_home", home / "build.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        module.out = ORIGIN / "wyqxx"
        module.res = module.out / "unity/assets/game/res/res"
        target = root / "归档/网页演示/启动离线版.html"
        target.parent.mkdir(parents=True)
        module.build()
        (OUT / "wyqxx.html.gz").write_bytes(
            gzip.compress(target.read_bytes(), compresslevel=5, mtime=0)
        )
        rules = "\n;\n".join(
            (home / n).read_text(encoding="utf8") for n in ["halls.js", "model.js"]
        )
        formulas = (home / "recipes.json").read_text(encoding="utf8")
        rules += "\n;const formulas=" + formulas + """;
function replay(snapshot, credits) {
  const game=homeSimulation(formulas)
  game.restore(snapshot,credits)
  return game.state.gems
}
"""
        (OUT / "wyqxx-rules.js").write_text(rules, encoding="utf8", newline="\n")
        images = json.loads((home / "sources.json").read_text(encoding="utf8"))[
            "images"
        ]
        for name in ["login", "title"]:
            shutil.copyfile(
                module.out / images[name]["file"], OUT / ("wyqxx-" + name + ".png")
            )


if __name__ == "__main__":
    build()
