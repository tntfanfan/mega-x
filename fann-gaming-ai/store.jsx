import "../i18n/layout.css";
import { locale, localizedHref } from "../i18n/runtime";
import { LanguageMenu } from "../i18n/LanguageMenu";
import { ui as __ui } from "../i18n/runtime";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  WalletCards,
  Search,
  UserRound,
  Globe2,
  Monitor,
  Smartphone,
  Play,
  Download,
  ChevronLeft,
  ChevronRight,
  Heart,
  ArrowLeft,
  Maximize,
  RotateCw,
  X,
  Settings2,
  Gamepad2,
  Zap,
  LayoutGrid,
  ExternalLink,
  Menu,
  Plus,
  Star,
} from "lucide-react";
import orbit from "./art/orbit.png";
import atlas from "./art/atlas.png";
import guandanArt from "./art/guandan.svg";
import GameCredits from "./GameCredits.jsx";
import GameCommerce from "./GameCommerce.jsx";
import Diamonds from "./Diamonds.jsx";
import { accountHref, watchSession } from "../account/links";
import "./store.css";

const prefix = import.meta.env.BASE_URL.replace(/\/$/, "");
const megaOrigin = "https://180.184.177.162";
const metalOrigin = megaOrigin + ":8443";
const hosted = location.origin === megaOrigin;
const storeApi = hosted ? "/games" : prefix;
const localPreview = import.meta.env.BASE_URL === "/store-test/" &&
  ["127.0.0.1", "localhost"].includes(location.hostname);
const path = location.pathname.slice(prefix.length);
const admin = path.startsWith("/fann-admin");
const english = locale === "en";
const t = (zh, en) => locale === "zh" ? zh : locale === "en" ? en : __ui(zh);
const root = localizedHref("/"),
  home = prefix + root + "fann-gaming-ai/";
const phone =
  (matchMedia("(pointer:coarse)").matches && innerWidth < 1100) ||
  /Android|iPhone|iPad/i.test(navigator.userAgent);
const local = ["127.0.0.1", "localhost"].includes(location.hostname);
const accountUrl = (view, next) => accountHref(locale, view, next);
const label = (g) => (english && g.en) || g.name,
  genre = (g) => (english && g.genreEn) || (locale === "ar" ? __ui(g.genre) : g.genre),
  desc = (g) => (english && g.descEn) || (locale === "ar" ? __ui(g.desc) : g.desc);
const isDemo = (g) => g.web?.startsWith("/demo/");
const playable = (g) => g.web && (!phone || g.mobile);
const views = {
  store: __ui("发现"),
  browse: __ui("全部游戏"),
  web: __ui("在线畅玩"),
  pc: __ui("PC 游戏"),
  mobile: __ui("手机游戏"),
  library: __ui("我的收藏"),
};
const match = (g, v) =>
  ({
    web: playable(g),
    pc: g.pc,
    mobile: g.android || g.ios || (g.mobile && g.web),
  })[v];
async function api(url, data) {
  const form = data instanceof FormData;
  const platform =
    hosted &&
    {
      "auth/login": "/v1/auth/login",
      "auth/logout": "/v1/auth/logout",
      "auth/me": "/v1/me",
      "auth/game-login": "/v1/me/game-login",
      "auth/wallet": "/v1/me/wallet",
    }[url];
  const r = await fetch(
    platform || (hosted && url.startsWith("commerce/") ? "/v1/game-commerce/" + url.slice(9) : storeApi + "/store-api/" + url),
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: form
            ? { "X-Fann": "1" }
            : { "Content-Type": "application/json", "X-Fann": "1" },
          body: form ? data : JSON.stringify(data),
        },
  );
  const result = await r.json().catch(() => null);
  if (r.status === 401 && url === "auth/me") return { user: null };
  if (r.status === 401)
    throw Error(
      url === "auth/login"
        ? __ui("邮箱或密码不正确")
        : __ui("请重新登录"),
    );
  if (!r.ok)
    throw Object.assign(Error(
      typeof result?.detail === "string"
        ? result.detail
        : __ui("操作失败，请检查输入或服务状态"),
    ), { status: r.status });
  return result;
}
const log = (g, a) =>
  !hosted && api("event/" + g.id + "/" + a, {}).catch(() => {});
function Art({ g }) {
  if (g.id === "guandan")
    return <div className="art gdArt"><img alt="" draggable="false" src={guandanArt}/></div>;
  if (g.cover === "/assets/metal-nebula.png")
    return <div className="art galaxy" />;
  const sheet = /^[0-3]$/.test(g.cover);
  return (
    <div className="art">
      <img
        alt=""
        draggable="false"
        style={
          sheet
            ? {
                width: "201%",
                height: "201%",
                left: +g.cover % 2 ? "-101%" : "0",
                top: +g.cover > 1 ? "-101%" : "0",
              }
            : {}
        }
        src={sheet ? atlas : g.cover === "orbit" ? orbit : g.cover}
      />
    </div>
  );
}
function Logo() {
  return (
    <a className="logo" href={home} aria-label="FannX Games">
      <svg width="39" height="36" viewBox="0 0 40 36" fill="currentColor">
        <path d="M0 4h38l-6 8H12l-3 4h19l-6 8H10l-6 8H0l5-14L0 4Z" />
      </svg>
      <b>
        Fann<span>X</span>
      </b>
    </a>
  );
}
function Platforms({ g }) {
  return (
    <span className="platforms">
      {g.web && <Globe2 />}
      {g.pc && <Monitor />}
      {match(g, "mobile") && <Smartphone />}
    </span>
  );
}
// The hosted game disallows localhost ancestors. Use a user-initiated
// navigation so the game keeps its own origin, session and WebSocket.
function launch(g) {
  return g.external
    ? {
        href:
          ["metal-max", "guandan"].includes(g.id) && local
            ? megaOrigin +
              "/" +
              root.slice(1) +
              "fann-gaming-ai/#play/" + g.id
            : g.web,
        target: "_blank",
        rel: "noopener noreferrer",
        onClick: () => log(g, "play"),
      }
    : { href: "#play/" + g.id };
}
function PlayLink({ g }) {
  return playable(g) ? (
    <a className="primary" {...launch(g)}>
      <Play size={17} fill="currentColor" />
      {g.external ? (
        <>
          {__ui("开始游戏")}
          <ExternalLink size={15} />
        </>
      ) : ["metal-max", "guandan", "wyqxx"].includes(g.id) ? (
        __ui("开始游戏")
      ) : (
        __ui("立即游玩")
      )}
    </a>
  ) : null;
}
function Modal({ close, children }) {
  return (
    <div className="shade" onClick={close}>
      <div
        className="modal"
        role="dialog"
        aria-modal
        onClick={(e) => e.stopPropagation()}
      >
        <button className="close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </div>
  );
}
function GoToAccount({ next }) {
  useEffect(() => { location.replace(accountUrl("login", next)); }, [next]);
  return <div className="empty">{__ui("正在前往 Mega X 登录…")}</div>;
}

function Downloads({ g, files, close }) {
  const links = [
    [
      "pc",
      g.pc?.startsWith("/offline/")
        ? "PC 离线版 · ZIP"
        : "PC 客户端",
    ],
    ["android", "Android · APK"],
    ["ios", "App Store"],
  ].filter(([k]) => g[k]);
  if (isDemo(g) && g.mobile)
    links.push(["web", "离线网页版 · HTML"]);
  if (phone) links.sort(([a], [b]) => Number(a === "pc") - Number(b === "pc"));
  return (
    <Modal close={close}>
      <small>
        {label(g)}　 v{g.version}
      </small>
      <h2>{__ui("选择下载版本")}</h2>
      {links.map(([k, n]) => (
        <a
          className="release"
          href={
            (g[k].startsWith("/") ? storeApi : "") +
            g[k] +
            (k === "web" || g[k].startsWith("/offline/")
              ? "?lang=" + t("zh", "en")
              : "")
          }
          key={k}
          download={k === "web" ? "FannX-" + g.id + ".html" : undefined}
          onClick={() => log(g, "download")}
          target={g[k].startsWith("https:") ? "_blank" : undefined}
          rel="noopener"
        >
          {k === "pc" ? <Monitor /> : <Smartphone />}
          {n}{" "}
          {files[g[k]] && (
            <small>{(files[g[k]].size / 1048576).toFixed(2)} MB</small>
          )}
          {k === "ios" ? <ExternalLink /> : <Download />}
        </a>
      ))}
      {g.pc?.startsWith("/offline/") && (
        <p>
          {__ui("PC 解压后打开 index.html。单文件版可在支持本地 HTML 的浏览器中运行。")}
        </p>
      )}
      {!links.length && <p>{__ui("此游戏仅支持在线游玩")}</p>}
    </Modal>
  );
}
function Runner({ g, user }) {
  const frame = useRef(), [reload, set] = useState(0), [err, fail] = useState("");
  const linked = hosted && g.id === "metal-max" && g.web === metalOrigin;
  const [buying, setBuying] = useState(false);
  const previewJade = localPreview && g.id === "wyqxx" && g.web === "/store-test/store-api/wyqxx/play";
  const cultivation = previewJade || (hosted && g.id === "wyqxx" && g.web === "/games/store-api/wyqxx/play");
  const table = hosted && g.id === "guandan" && g.web === "/games/guandan/";
  const src = isDemo(g) ? storeApi + g.web + "?lang=" + t("zh", "en")
    : linked ? metalOrigin + "/?embed=megax" : g.web;
  useEffect(() => {
    log(g, "play");
    let live = true, sent = false;
    const target = frame.current;
    const ready = async e => {
      if (e.source !== target.contentWindow) return;
      if (cultivation && e.origin === location.origin) {
        if (e.data === "wyqxx:exit") location.hash = "game/wyqxx";
        if (e.data === "wyqxx:jade") {
          if (document.fullscreenElement) await document.exitFullscreen();
          setBuying(true);
        }
        return;
      }
      if (table && e.origin === location.origin) {
        if (e.data === "guandan:exit") location.hash = "game/guandan";
        if (e.data === "guandan:wallet") location.assign(accountUrl("wallet"));
        if (e.data === "guandan:login") location.replace(accountUrl("login"));
        return;
      }
      if (isDemo(g) && e.origin === location.origin && e.data?.type === "fann:ready" && user) {
        target.contentWindow.postMessage({ type: "fann:player", name: user.display_name || user.email.split("@")[0] }, location.origin);
        return;
      }
      if (!linked || sent || e.origin !== metalOrigin || e.data?.type !== "lgh-game:ready") return;
      sent = true;
      clearTimeout(timeout);
      try {
        const d = await api("auth/game-login", {});
        if (!d.password || !d.email || d.email !== user.email) throw Error(__ui("账号已切换，请刷新页面"));
        if (live) target.contentWindow.postMessage({ type: "lgh-game:login", email: d.email, password: d.password }, metalOrigin);
      } catch (e) { if (live) fail(e.message); }
    };
    const timeout = linked && setTimeout(() => { if (!sent) fail(__ui("游戏加载超时，请重试")); }, 60000);
    window.addEventListener("message", ready);
    target.src = src;
    return () => { live = false; clearTimeout(timeout); window.removeEventListener("message", ready); };
  }, [reload, src, user]);
  return <div className="runner">
    <header>
      <a href={"#game/" + g.id}><ArrowLeft />{__ui("返回")}</a><b>{label(g)}</b>
      {user && <small>{user.display_name || user.email.split("@")[0]}</small>}
      {cultivation && <button onClick={() => setBuying(true)}>{t("兑换", "Exchange")}</button>}
      <button title={__ui("重新开始")} onClick={() => { fail(""); set(reload + 1); }}><RotateCw /></button>
      {!linked && <a href={src} title={__ui("独立窗口")} target="_blank" rel="noopener noreferrer"><ExternalLink /></a>}
      <button title={__ui("全屏")} onClick={() => document.fullscreenElement ? document.exitFullscreen?.() : frame.current.requestFullscreen?.()}><Maximize /></button>
    </header>
    {err && <div className="empty" role="alert">{err}<button onClick={() => location.reload()}>{__ui("重试")}</button></div>}
    {cultivation && buying && user && <Modal close={() => setBuying(false)}>
      {previewJade
        ? <Diamonds {...{api, t, home, user}} jade close={() => setBuying(false)} />
        : <GameCommerce {...{api, t, home}} userId={user.id} initialGame="wyqxx" onBack={() => setBuying(false)} />}
    </Modal>}
    <iframe hidden={!!err} ref={frame} key={reload} title={label(g)} sandbox={isDemo(g) ? undefined : "allow-scripts allow-same-origin allow-pointer-lock allow-forms"} allowFullScreen />
  </div>;
}
function Store({ data }) {
  const [route, nav] = useState(location.hash.slice(1) || "store"),
    [idx, setIdx] = useState(0),
    [query, search] = useState(""),
    [modal, open] = useState(null),
    [user, setUser] = useState(undefined),
    [roles, setRoles] = useState([]),
    [menu, toggle] = useState(false),
    [filter, select] = useState("");
  const [v, id] = route.split("/"),
    games = data.games,
    g = games.find((i) => i.id === id),
    current = games[idx];
  const [rev, refresh] = useState(0),
    key = "fann-fav-" + (user?.email || "guest"),
    fav = JSON.parse(localStorage.getItem(key) || "[]");
  function heart(i) {
    localStorage.setItem(
      key,
      JSON.stringify(
        fav.includes(i.id) ? fav.filter((a) => a !== i.id) : [...fav, i.id],
      ),
    );
    refresh(rev + 1);
  }
  useEffect(() => {
    let active = true;
    const refreshUser = () => api("auth/me")
      .then((d) => { if (active) { setUser(d.user); setRoles(d.roles || []); } })
      .catch(() => { if (active) setUser(null); });
    refreshUser();
    const unwatch = hosted && watchSession(() => {
      // Tear down an old game session before switching the website identity.
      open(null);
      setUser(undefined);
      setRoles([]);
      refreshUser();
    });
    const change = () => {
      nav(location.hash.slice(1) || "store");
      open(null);
      toggle(false);
      search("");
      select("");
      scrollTo(0, 0);
    };
    const escape = (e) => {
      if (e.key === "Escape") {
        open(null);
        toggle(false);
      }
    };
    window.addEventListener("hashchange", change);
    window.addEventListener("keydown", escape);
    return () => {
      active = false;
      if (unwatch) unwatch();
      window.removeEventListener("hashchange", change);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  useEffect(() => {
    if (g && v === "game") log(g, "view");
    document.title = (g ? label(g) : views[v] || "Store") + " · FannX Games";
  }, [route]);
  useEffect(() => {
    if (["wallet", "jade", "ai-native"].includes(v)) location.replace(accountUrl("wallet"));
  }, [v]);
  if (v === "admin-credits") {
    if (user === undefined) return <div className="empty">{__ui("正在连接…")}</div>;
    if (!user) return <GoToAccount />;
    if (!roles.includes("admin")) return <div className="empty">{t("仅管理员可操作", "Administrators only")}<a href={home}>{__ui("返回商店")}</a></div>;
    return <GameCredits key={user.id} {...{api, t, home}} userId={user.id} />;
  }
  if (["exchange", "diamonds"].includes(v)) {
    if (user === undefined) return <div className="empty">{__ui("正在连接…")}</div>;
    if (!user) return <GoToAccount />;
    return <GameCommerce key={user.id} {...{api, t, home}} userId={user.id} initialGame={v === "diamonds" ? "guandan" : g?.id}/>;
  }
  if (v === "play" && g && playable(g) && !g.external) {
    if (user === undefined)
      return <div className="empty">{__ui("正在连接…")}</div>;
    if (hosted && ["metal-max","guandan","wyqxx"].includes(g.id) && !user)
      return <GoToAccount />;
    return <Runner key={g.id} {...{ g, user }} />;
  }
  const exchangeGame = games.find((i) => i.id === "metal-max");
  const front = !query && v === "store",
    detail = !query && (v === "game" || v === "play") && g;
  const filtered = games.filter((i) =>
    query
      ? [i.name, i.en, i.genre, i.genreEn]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      : v === "library"
        ? fav.includes(i.id)
        : v === "browse" || front || match(i, v),
  );
  const tags = [
    ...new Set(filtered.flatMap((i) => genre(i)?.split(" · ") || [])),
  ];
  const list = filtered.filter(
    (i) => !filter || genre(i).split(" · ").includes(filter),
  );

  function save(i) {
    return (
      <button
        aria-label={__ui("收藏")}
        className={"save " + (fav.includes(i.id) ? "liked" : "")}
        onClick={() => heart(i)}
      >
        <Heart size={19} fill={fav.includes(i.id) ? "currentColor" : "none"} />
      </button>
    );
  }
  function actions(i) {
    return (
      <div className="actions">
        <PlayLink g={i} />
        {!!(i.pc || i.android || i.ios) && (
          <button
            className={playable(i) ? "secondary" : "primary"}
            onClick={() => open(i)}
          >
            <Download size={18} />
            {__ui("下载游戏")}
          </button>
        )}
        {save(i)}
      </div>
    );
  }
  function card(i) {
    return (
      <article key={i.id}>
        <a className="cover" href={"#game/" + i.id}>
          <Art g={i} />
          {isDemo(i) && <em>{__ui("试玩版")}</em>}
        </a>
        <div className="caption">
          <div>
            <a className="name" href={"#game/" + i.id}>
              {label(i)}
            </a>
            <small>{genre(i)}</small>
          </div>
          {playable(i) ? (
            <a
              title={
                i.external ? __ui("开始游戏") : __ui("立即游玩")
              }
              className="quick"
              {...launch(i)}
            >
              <Play size={16} fill="currentColor" />
            </a>
          ) : (
            <button className="quick" onClick={() => open(i)}>
              <Download size={17} />
            </button>
          )}
        </div>
      </article>
    );
  }
  const deck = games.slice(0, 5);
  return (
    <>
      <header className="top">
        <div className="wrap bar">
          <Logo />
          <nav className={menu ? "expanded" : ""}>
            {Object.entries(views).map(([k, n]) => (
              <a
                key={k}
                href={"#" + k}
                className={!query && v === k ? "active" : ""}
                onClick={() => {
                  toggle(false);
                  search("");
                }}
              >
                {n}
              </a>
            ))}
          </nav>
          <label className="search">
            <Search size={18} />
            <input
              type="search"
              value={query}
              placeholder={__ui("搜索游戏")}
              onChange={(e) => {
                search(e.target.value);
                select("");
              }}
            />
          </label>
          <a className="walletLink" href="#exchange">{t("兑换游戏币", "Buy currency")}</a>
          {roles.includes("admin") && <a className="walletLink" href="#admin-credits">{t("游戏币管理", "Game currency")}</a>}
          {exchangeGame && (
            <button
              className="walletLink"
              aria-label={__ui("Mega X 钱包")}
              onClick={() => location.assign(accountUrl("wallet"))}
            >
              <WalletCards size={19} />
              <span>{__ui("钱包")}</span>
            </button>
          )}
          <button
            aria-label={user ? user.email : __ui("登录或注册 Mega X")}
            title={user ? __ui("账号与钱包") : __ui("登录 / 注册")}
            className="profile"
            onClick={() => location.assign(accountUrl(user ? "account" : "login"))}
          >
            <UserRound size={18} />
            {user ? (user.display_name || user.email.split("@")[0]).slice(0, 9)
              : hosted ? __ui("登录 / 注册") : __ui("登录")}
          </button>
          <button
            className="hamb"
            onClick={() => toggle(!menu)}
            aria-label="Menu"
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main className="wrap">
        {front && current && (
          <section className="hero" key={idx}>
            <Art g={current} />
            <div className="intro">
              <div className="pick">
                <Star size={15} fill="currentColor" />
                {__ui("编辑精选")}
              </div>
              <h1>
                <a href={"#game/" + current.id}>{label(current)}</a>
              </h1>
              <div className="meta">
                {genre(current)} <Platforms g={current} />
              </div>
              <p>{desc(current)}</p>
              {actions(current)}
            </div>
            <div className="pager">
              <button
                aria-label={__ui("上一项")}
                onClick={() => setIdx((idx + deck.length - 1) % deck.length)}
              >
                <ChevronLeft />
              </button>
              {deck.map((i, j) => (
                <button
                  key={i.id}
                  className={idx === j ? "chosen" : ""}
                  onClick={() => setIdx(j)}
                  aria-label={label(i)}
                >
                  <Art g={i} />
                </button>
              ))}
              <button
                aria-label={__ui("下一项")}
                onClick={() => setIdx((idx + 1) % deck.length)}
              >
                <ChevronRight />
              </button>
            </div>
          </section>
        )}
        {detail ? (
          <>
            <a href="#store" className="back">
              <ArrowLeft />
              {__ui("返回商店")}
            </a>
            <section className="detail">
              <div className="poster">
                <Art g={g} />
              </div>
              <div>
                <small>
                  {isDemo(g) || (g.id==="wyqxx" && !g.network)
                    ? (g.id==="wyqxx" ? "FannX Games · " : "FannX Arcade · ") + __ui("试玩版")
                    : "FannX Games"}
                  {" · "}{g.id === "metal-max" ? "Live" : "v" + g.version}
                </small>
                <h1>{label(g)}</h1>
                <div className="meta">
                  {genre(g)}
                  <Platforms g={g} />
                </div>
                <p>{desc(g)}</p>
                {actions(g)}
                {hosted && g.id==="wyqxx" && g.network &&
                  <a className="walletLink" href="#exchange/wyqxx">{t("兑换仙玉或代币", "Exchange jade or tokens")}</a>}
                {!playable(g) && g.web && (
                  <p>{__ui("请使用电脑浏览器游玩")}</p>
                )}
              </div>
            </section>
            {(g.shot1 || g.shot2 || g.video) && (
              <section className="media">
                {g.video && <video src={g.video} controls preload="metadata" />}
                {[g.shot1, g.shot2].filter(Boolean).map((src, i) => (
                  <a
                    key={i}
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <img src={src} alt={label(g)} />
                  </a>
                ))}
              </section>
            )}
            <section className="details">
              <h2>{__ui("游戏信息")}</h2>
              <p>
                {isDemo(g)
                  ? __ui("本地街机试玩，封面为概念美术。支持触摸和鼠标操作，进入后可查看玩法。")
                  : g.id === "wyqxx" && g.network
                    ? t(g.desc, g.descEn)
                  : g.id === "wyqxx"
                    ? __ui("竖屏网页试玩，每个 Mega X 账号可建一个宗门，自动保存修行进度。")
                  : g.id === "guandan"
                    ? __ui("使用 Mega X 账号直登，手机建议横屏。")
                  : g.id === "metal-max"
                    ? __ui("使用 Mega X 官网账号进入游戏，首次进入后创建角色。手机建议横屏游玩。")
                    : desc(g)}
              </p>
              <p>
                {[
                  g.web &&
                    (g.mobile
                      ? __ui("网页 · 电脑与手机")
                      : __ui("网页 · 电脑")),
                  g.pc && "PC",
                  g.android && "Android",
                  g.ios && "iOS",
                ]
                  .filter(Boolean)
                  .join("　/　")}
              </p>
            </section>
          </>
        ) : (
          <>
            <div className="sectionTitle">
              <h2>
                {front ? <Zap fill="currentColor" /> : <Gamepad2 />}
                {front
                  ? __ui("即点即玩")
                  : query
                    ? __ui("搜索结果")
                    : views[v] || "Games"}
              </h2>
              {front ? (
                <a href="#web">
                  {__ui("查看全部")}
                  <ChevronRight size={17} />
                </a>
              ) : (
                <small>
                  {list.length} {__ui("款游戏")}
                </small>
              )}
            </div>
            {!front && (
              <div className="filters">
                {["", ...tags].map((k) => (
                  <button
                    key={k}
                    className={k === filter ? "selected" : ""}
                    onClick={() => select(k)}
                  >
                    {k || __ui("全部")}
                  </button>
                ))}
              </div>
            )}
            <div className="grid">
              {(front
                ? games
                    .filter(playable)
                    .filter((i) => i.id !== games[0]?.id)
                    .slice(0, 4)
                : list
              ).map(card)}
            </div>
            {!front && !list.length && (
              <div className="empty">
                {v === "library" && !query
                  ? __ui("点游戏旁的爱心，将它加入收藏。")
                  : __ui("没有匹配的游戏")}
                <a href="#store" onClick={() => search("")}>
                  {__ui("去发现")}
                </a>
              </div>
            )}
            {front && (
              <>
                <div className="sectionTitle">
                  <h2>
                    <LayoutGrid />
                    {__ui("全部游戏")}
                  </h2>
                  <a href="#browse">
                    {__ui("浏览游戏库")}
                    <ChevronRight size={17} />
                  </a>
                </div>
                <div className="rows">
                  {games.map((i) => (
                    <div key={i.id}>
                      <a href={"#game/" + i.id}>
                        <div className="mini">
                          <Art g={i} />
                        </div>
                        <div>
                          {label(i)}
                          <small>{genre(i)}</small>
                        </div>
                      </a>
                      <Platforms g={i} />
                      {actions(i)}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </main>
      <footer className="wrap">
        <a href="#exchange">{t("兑换游戏币", "Buy game currency")}</a>
        <a href={root}>↖ Mega X</a>
        <span>© FannX Games</span>
        <LanguageMenu/>
        {roles.includes("admin") && <a href="#admin-credits">{t("游戏币管理", "Game currency")}</a>}
        {local && (
          <a href="/fann-admin/">
            <Settings2 size={16} />
            {__ui("运营后台")}
          </a>
        )}
      </footer>
      {modal && <Downloads files={data.files} g={modal} close={() => open(null)} />}
    </>
  );
}

function Admin({ data, reload }) {
  const [draft, set] = useState(null),
    [error, show] = useState(""),
    [busy, lock] = useState(false);
  async function submit(fn) {
    lock(true);
    show("");
    try {
      await fn();
    } catch (e) {
      show(e.message);
    } finally {
      lock(false);
    }
  }
  const save = (g) =>
    submit(async () => {
      await api("save", g);
      await reload();
      set(null);
    });
  const fields = {
    id: __ui("游戏 ID"),
    version: __ui("版本号"),
    name: __ui("中文名称"),
    en: __ui("英文名称"),
    genre: __ui("标签 · 用空格和中点分隔"),
    genreEn: __ui("英文标签"),
    desc: __ui("游戏介绍"),
    descEn: __ui("英文介绍"),
    cover: __ui("封面"),
    shot1: __ui("游戏截图 1"),
    shot2: __ui("游戏截图 2"),
    video: __ui("宣传视频"),
    web: __ui("页游地址"),
    pc: __ui("PC 安装包"),
    android: __ui("Android 安装包"),
    ios: __ui("App Store 链接"),
  };
  const types = {
    cover: ".jpg,.png,.webp,.avif",
    shot1: ".jpg,.png,.webp,.avif",
    shot2: ".jpg,.png,.webp,.avif",
    video: ".mp4,.webm",
    pc: ".zip,.exe,.msi,.dmg",
    android: ".apk",
  };
  const totals = ["view", "play", "download"].map((k) =>
    Object.values(data.stats).reduce((sum, s) => sum + (s[k] || 0), 0),
  );
  return (
    <main className="wrap manage">
      <a className="back" href="/zh/fann-gaming-ai/">
        <ArrowLeft />{__ui("返回商店")}</a>
      <div className="sectionTitle">
        <h2>{__ui("游戏发行管理")}</h2>
        <button
          className="primary"
          onClick={() =>
            set({ version: "1.0.0", mobile: true, published: false })
          }
        >
          <Plus size={18} />{__ui("新增游戏")}</button>
      </div>
      <p>{__ui("仅限本机预览　 · 　")}{data.games.filter((g) => g.published).length}{" "}{__ui("款已上架　 · 　")}{totals[0]}{__ui(" 次详情浏览　 · 　")}{totals[1]}{__ui(" 次启动　 · 　")}{totals[2]}{__ui(" 次下载点击")}</p>
      {!draft && <p>{error}</p>}
      {data.games.map((g) => {
        let s = data.stats[g.id] || {};
        return (
          <div className="manageRow" key={g.id}>
            <div className="mini">
              <Art g={g} />
            </div>
            <div>
              <b>{g.name}</b>
              <small>
                {g.published ? __ui("已上架") : __ui("未上架")} · v{g.version}
              </small>
            </div>
            <small>{__ui("浏览 ")}{s.view || 0}{__ui("　启动 ")}{s.play || 0}{__ui("　下载点击 ")}{s.download || 0}
            </small>
            <button
              disabled={busy}
              onClick={() => {
                show("");
                set({ ...g, existing: true });
              }}
            >{__ui("编辑")}</button>
            <button
              disabled={busy}
              onClick={() => save({ ...g, published: !g.published })}
            >
              {g.published ? __ui("下架") : __ui("上架")}
            </button>
            <button
              disabled={busy || !s.versions}
              onClick={() =>
                confirm(__ui("恢复上一次保存的内容和上架状态？")) &&
                submit(async () => {
                  await api("revert/" + g.id, {});
                  await reload();
                })
              }
            >{__ui("回退")}</button>
          </div>
        );
      })}
      {draft && (
        <Modal close={() => !busy && set(null)}>
          <h2>{draft.existing ? __ui("编辑游戏") : __ui("新增游戏")}</h2>
          <form
            className="editor"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.existing && data.games.some((g) => g.id === draft.id))
                return show("游戏 ID 已存在");
              save(draft);
            }}
          >
            {Object.entries(fields).map(([k, title]) => (
              <label key={k}>
                {title}
                <input
                  value={draft[k] || ""}
                  required={["id", "version", "name", "cover"].includes(k)}
                  disabled={
                    busy ||
                    (k === "id" && draft.existing) ||
                    (k === "web" && draft.id === "metal-max")
                  }
                  pattern={k === "id" ? "[a-z0-9][a-z0-9\\-]*" : undefined}
                  placeholder={
                    k === "id"
                      ? __ui("小写字母、数字或短横线")
                      : types[k]
                        ? __ui("HTTPS 地址或上传文件")
                        : ""
                  }
                  onChange={(e) => set({ ...draft, [k]: e.target.value })}
                />
                {types[k] && (
                  <input
                    disabled={busy}
                    type="file"
                    accept={types[k]}
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file)
                        submit(async () => {
                          const d = new FormData();
                          d.append("file", file);
                          const url = await api("upload", d);
                          set({ ...draft, [k]: url });
                        });
                    }}
                  />
                )}
                {data.files[draft[k]] && (
                  <small>SHA-256 {data.files[draft[k]].sha256}</small>
                )}
              </label>
            ))}
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={draft.mobile}
                  onChange={(e) => set({ ...draft, mobile: e.target.checked })}
                />{__ui("支持手机页游")}</label>
              　
              <label>
                <input
                  type="checkbox"
                  checked={draft.published}
                  onChange={(e) =>
                    set({ ...draft, published: e.target.checked })
                  }
                />{__ui("上架")}</label>
            </div>
            <strong>{error}</strong>
            <button disabled={busy} className="primary">
              {busy ? __ui("处理中…") : __ui("保存")}
            </button>
          </form>
        </Modal>
      )}
    </main>
  );
}
function App() {
  const [data, set] = useState(null),
    [err, fail] = useState(false);
  async function reload() {
    set(await api("catalog" + (admin ? "?admin=true" : localPreview ? "?wyqxx_client=1" : "")));
  }
  useEffect(() => {
    reload().catch(() => fail(true));
  }, []);
  if (err)
    return (
      <div className="empty">
        {__ui("商店暂时无法连接")}
        <button onClick={() => location.reload()}>{__ui("重试")}</button>
      </div>
    );
  return !data ? null : admin ? (
    <Admin {...{ data, reload }} />
  ) : (
    <Store data={data} />
  );
}
createRoot(document.querySelector("#root")).render(<App />);
