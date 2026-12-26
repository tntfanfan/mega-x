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
import LiveIsc from "./LiveIsc.jsx";
import Diamonds from "./Diamonds.jsx";
import { accountHref, watchSession } from "../account/links";
import "./store.css";

const prefix = import.meta.env.BASE_URL.replace(/\/$/, "");
const testSite = import.meta.env.BASE_URL === "/store-test/";
const SandboxWallet = testSite ? React.lazy(() => import("../account/SandboxWallet.jsx")) : null;
const megaOrigin = "https://180.184.177.162";
const metalOrigin = megaOrigin + ":8443";
const hosted = location.origin === megaOrigin;
// The published storefront and the test entry share the existing catalog,
// isolated test ledger and login-enabled game entry on this host.
const storeApi = hosted ? "/store-test" : prefix;
const path = location.pathname.slice(prefix.length);
const admin = path.startsWith("/fann-admin");
const english = path.startsWith("/zh/")
  ? false
  : path.startsWith("/fann-gaming-ai/")
    ? true
    : false;
const t = (zh, en) => (english ? en : zh);
const root = t("/zh/", "/"),
  home = prefix + root + "fann-gaming-ai/";
const phone =
  (matchMedia("(pointer:coarse)").matches && innerWidth < 1100) ||
  /Android|iPhone|iPad/i.test(navigator.userAgent);
const local = ["127.0.0.1", "localhost"].includes(location.hostname);
const accountUrl = (view, next) => accountHref(english ? "en" : "zh", view, next);
const label = (g) => (english && g.en) || g.name,
  genre = (g) => (english && g.genreEn) || g.genre,
  desc = (g) => (english && g.descEn) || g.desc;
const isDemo = (g) => g.web?.startsWith("/demo/");
const playable = (g) => g.web && (!phone || g.mobile);
const views = {
  store: t("发现", "Discover"),
  browse: t("全部游戏", "Browse"),
  web: t("在线畅玩", "Play online"),
  pc: t("PC 游戏", "PC games"),
  mobile: t("手机游戏", "Mobile"),
  library: t("我的收藏", "Favorites"),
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
    platform || storeApi + "/store-api/" + url,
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
        ? t("邮箱或密码不正确", "Invalid email or password")
        : t("请重新登录", "Please sign in again"),
    );
  if (!r.ok)
    throw Error(
      typeof result?.detail === "string"
        ? result.detail
        : t("操作失败，请检查输入或服务状态", "Check the form or service"),
    );
  return result;
}
const log = (g, a) =>
  !hosted && api("event/" + g.id + "/" + a, {}).catch(() => {});
function Art({ g }) {
  if (g.id === "wyqxx")
    return <div className="art wyArt">
      <img alt="" draggable="false" src={g.cover}/>
      <img alt="" draggable="false" className="wyTitle" src="/store-test/assets/wyqxx-title.png"/>
    </div>;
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
              "/store-test/" +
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
          {t("开始游戏", "Start game")}
          <ExternalLink size={15} />
        </>
      ) : ["metal-max", "guandan", "wyqxx"].includes(g.id) ? (
        t("开始游戏", "Start game")
      ) : (
        t("立即游玩", "Play now")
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
  return <div className="empty">{t("正在前往 Mega X 登录…", "Opening Mega X sign-in…")}</div>;
}

function SignIn(props) {
  if (hosted) return <GoToAccount next={props.next ? home + "#exchange" : undefined} />;
  return <LocalSignIn {...props} />;
}

function LocalSignIn({ user, setUser, identity, close, next, playing }) {
  const [register, set] = useState(false),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  async function submit(action, body = {}) {
    wait(true);
    error("");
    try {
      await api("auth/" + action, body);
      const me = await api("auth/me");
      setUser(me.user);
      if (me.user && next) next();
      else close();
    } catch (e) {
      error(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal close={close}>
      <small>
        {identity
          ? "MEGA X  /  " + t("统一账号", "Account")
          : t("仅本地测试", "Local preview")}
      </small>
      <h2>
        {user
          ? user.display_name || user.email
          : playing
            ? t("登录后进入 Metal Max", "Sign in to play Metal Max")
            : register
              ? t("创建测试账号", "Create a test profile")
              : identity
                ? t("登录 Mega X", "Sign in to Mega X")
                : t("体验游戏钱包", "Try the wallet")}
      </h2>
      <p>
        {identity
          ? t(
              "官网、AI Native 和游戏商店共用同一账号。",
              "One account for Mega X, AI Native and Games.",
            )
          : t(
              "本机使用测试余额和示例角色。请勿输入官网密码。",
              "Sample credits and pilots. Never enter a live password here.",
            )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(
            user ? "logout" : register ? "register" : "login",
            Object.fromEntries(new FormData(e.currentTarget)),
          );
        }}
      >
        {!user && (
          <>
            {!identity && (
              <button
                className="primary"
                type="button"
                disabled={busy}
                onClick={() => submit("trial")}
              >
                {t("用 100 测试点体验", "Try with 100 test points")}
              </button>
            )}
            <input
              name="email"
              type="email"
              autoComplete={identity ? "username" : "off"}
              required
              placeholder={
                identity
                  ? t("官网邮箱", "Mega X email")
                  : t("本地测试邮箱", "Test email")
              }
            />
            <input
              name="password"
              type="password"
              minLength={identity ? 1 : 8}
              required
              autoComplete={identity ? "current-password" : "off"}
              placeholder={
                identity
                  ? t("官网密码", "Mega X password")
                  : t("测试密码（至少 8 位）", "Test password (8+ characters)")
              }
            />
          </>
        )}
        <button
          className={identity || user ? "primary" : "secondary"}
          disabled={busy}
        >
          {busy
            ? t("请稍候…", "Please wait…")
            : user
              ? t("退出账号", "Sign out")
              : register
                ? t("注册测试账号", "Create test account")
                : identity
                  ? t("登录 Mega X", "Sign in to Mega X")
                  : t("登录本地账号", "Local sign in")}
        </button>
        {!identity && !user && (
          <button type="button" onClick={() => set(!register)}>
            {register
              ? t("已有测试账号", "Have a test profile?")
              : t("注册测试账号", "Create test profile")}
          </button>
        )}
        {err && (
          <small className="problem" role="alert">
            {err}
          </small>
        )}
      </form>
    </Modal>
  );
}

function Wallet({ user, game, identity, close }) {
  const [info, setInfo] = useState(null),
    [ai, setAi] = useState(null),
    [selected, pick] = useState(""),
    [amount, enter] = useState("1"),
    [order, review] = useState(null),
    [sent, receipt] = useState(null),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [sync, showSync] = useState(false);
  const role = info?.roles.find((r) => r.role === selected);
  const points = /^[1-9][0-9]{0,5}$/.test(amount) ? Number(amount) : 0;
  const valid = role && points > 0 && points <= info.points;
  const key = "pending-" + game.id + "-" + user.id;
  function update(d) {
    if (d.account !== user.id)
      throw Error(
        t("账号已变更，请刷新页面", "Account changed. Reload the page."),
      );
    setInfo(d);
  }
  useEffect(() => {
    let live = true;
    api("wallet/" + game.id)
      .then((d) => {
        if (!live) return;
        update(d);
        const old = JSON.parse(sessionStorage.getItem(key) || "null");
        if (old) {
          const done = d.orders.find((o) => o.request_id === old.request_id);
          if (done) {
            receipt(done);
            sessionStorage.removeItem(key);
          } else if (d.roles.some((r) => r.role === old.role)) {
            pick(old.role);
            enter(String(old.points));
            review(old);
          }
        }
      })
      .catch((e) => {
        if (live) error(e.message);
      });
    if (testSite) {
      let stream;
      const refresh = () => api("wallet/" + game.id).then(d => {
        if (live && d.account === user.id)
          setInfo(old => old && old.revision > d.revision ? old : d);
      }).catch(e => { if (live) error(e.message); });
      if (window.EventSource) {
        stream = new EventSource(storeApi + "/store-api/watch/metal-max");
        stream.onmessage = refresh;
      }
      window.addEventListener("focus", refresh);
      return () => {
        live = false;
        stream?.close();
        window.removeEventListener("focus", refresh);
      };
    }
    if (identity)
      api("auth/wallet")
        .then((d) => {
          if (live) setAi(d);
        })
        .catch(() => setAi({ status: "unavailable" }));
    return () => {
      live = false;
    };
  }, []);
  async function syncNow() {
    wait(true);
    error("");
    try {
      const d = await api("roles/" + game.id, {});
      update(d);
      pick("");
      showSync(false);
      if (!d.roles.length)
        error(
          t(
            "还没有角色。请先在游戏中创建角色，再回来同步。",
            "Create a pilot in the game, then sync again.",
          ),
        );
    } catch (e) {
      error(e.message);
    } finally {
      wait(false);
    }
  }
  async function send() {
    wait(true);
    error("");
    try {
      sessionStorage.setItem(key, JSON.stringify(order));
      const d = await api("exchange", order);
      update(d);
      receipt({
        name: role.name,
        role: role.role,
        points: order.points,
        coins: order.points * d.rate,
      });
      review(null);
      sessionStorage.removeItem(key);
    } catch (e) {
      error(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal close={busy ? () => {} : close}>
      <div className="wallet">
        <small className="badge">{t("测试钱包", "TEST WALLET")}</small>
        <h2>{t("兑换游戏币", "Convert points")}</h2>
        <p className="walletNote">
          {t(
            "仅用于兑换测试。不会扣除官网余额或发放正式游戏币。",
            "Preview only. No live charges or in-game payouts.",
          )}
        </p>
        {info && (
          <>
            <div className="balance">
              <div>
                {t("可用测试点", "Test points")}
                <strong>{info.points}</strong>
              </div>
              <div>
                {testSite ? t("AI Native 通用余额", "Shared with AI Native") : identity
                  ? t("Mega X 余额 · 只读", "Mega X balance · read only")
                  : t("模拟余额", "Test balance")}
                <strong>
                  {testSite || !identity
                    ? "¥" + info.points
                    : ai?.status === "ready"
                      ? "¥" + ai.balance_cny
                      : ai
                        ? t("暂不可用", "Unavailable")
                        : "…"}
                </strong>
              </div>
            </div>
            {testSite ? <a href="#wallet" className="mxWallet">
              {t("测试充值与账单", "Test top-ups & activity")} <ExternalLink size={15} />
            </a> : hosted && <a href={accountUrl("wallet")} className="mxWallet">
              {t("前往 Mega X 钱包", "Open Mega X Wallet")} <ExternalLink size={15} />
            </a>}
            <div className="walletLine">
              <b>{label(game)}</b>
              <span>
                {t("1 元 = 1 点", "¥1 = 1 pt")} = {info.rate} {info.currency}
              </span>
            </div>
            {sent ? (
              <div className="receipt" role="status">
                <strong>
                  +{sent.coins} {info.currency}
                </strong>
                <p>
                  {sent.name} · {t("测试兑换完成", "Test credit received")}
                </p>
                <button
                  className="secondary"
                  onClick={() => {
                    receipt(null);
                    enter("1");
                    pick("");
                  }}
                >
                  {t("继续兑换", "New exchange")}
                </button>
              </div>
            ) : sync ? (
              <div className="step">
                <p>
                  {t(
                    "将通过 Mega X 登录游戏，读取你的角色列表。首次使用会自动建立游戏档案。请先退出其他正在运行的 Metal Max 窗口。",
                    "This signs in to Metal Max to read your pilots and may create your game profile. Close other Metal Max windows first.",
                  )}
                </p>
                <button className="primary" disabled={busy} onClick={syncNow}>
                  {busy
                    ? t("同步中…", "Syncing…")
                    : t("确认同步角色", "Confirm sync")}
                </button>
                <button disabled={busy} onClick={() => showSync(false)}>
                  {t("取消", "Cancel")}
                </button>
              </div>
            ) : order ? (
              <div className="step">
                <b>{t("请确认收款角色", "Confirm the recipient")}</b>
                <div className="summary">
                  {role.name} · {role.role}
                  <strong>
                    {order.points} {t("测试点", "test points")} →{" "}
                    {order.points * info.rate} {info.currency}
                  </strong>
                </div>
                <button className="primary" disabled={busy} onClick={send}>
                  {busy
                    ? t("处理中…", "Processing…")
                    : t("确认测试兑换", "Confirm test exchange")}
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    review(null);
                    sessionStorage.removeItem(key);
                    error("");
                  }}
                >
                  {t("返回修改", "Edit")}
                </button>
              </div>
            ) : (
              <>
                <div className="walletLine">
                  <b>{t("收款角色", "Recipient")}</b>
                  {identity && (
                    <button
                      className="link"
                      onClick={() => {
                        showSync(true);
                        error("");
                      }}
                    >
                      <RotateCw size={14} />
                      {t("同步角色", "Sync pilots")}
                    </button>
                  )}
                </div>
                {info.roles.length === 0 ? (
                  <div className="step">
                    <p>
                      {t(
                        "已有角色可直接同步。新玩家请先进入游戏创建角色，退出游戏后再同步。",
                        "Sync existing pilots, or create one in game, exit, then sync.",
                      )}
                    </p>
                    <a
                      href={"#play/" + game.id}
                      onClick={close}
                      className="primary"
                    >
                      {t("进入游戏", "Open game")}
                    </a>
                  </div>
                ) : (
                  <>
                    <div className="roleList">
                      {info.roles.map((r) => (
                        <button
                          key={r.role}
                          aria-pressed={r.role === selected}
                          onClick={() => pick(r.role)}
                        >
                          <span>
                            {r.name}
                            <small>{r.role}</small>
                          </span>
                          <span>
                            {r.coins} {info.currency}
                          </span>
                        </button>
                      ))}
                    </div>
                    <label htmlFor="points">{t("兑换点数", "Points")}</label>
                    <div className="amount">
                      <input
                        id="points"
                        value={amount}
                        inputMode="numeric"
                        maxLength={6}
                        onChange={(e) => enter(e.target.value)}
                      />{" "}
                      <button onClick={() => enter(String(info.points))}>
                        {t("全部", "Max")}
                      </button>
                      <span>→</span>{" "}
                      <b>
                        {points * info.rate} {info.currency}
                      </b>
                    </div>
                    <button
                      className="primary"
                      disabled={!valid}
                      onClick={() => {
                        error("");
                        review({
                          account: user.id,
                          game: game.id,
                          role: selected,
                          points,
                          request_id: crypto.randomUUID(),
                        });
                      }}
                    >
                      {!role
                        ? t("请选择收款角色", "Select a pilot")
                        : !points
                          ? t("请输入正整数", "Enter whole points")
                          : points > info.points
                            ? t("测试点不足", "Insufficient points")
                            : t("核对兑换", "Review exchange")}
                    </button>
                  </>
                )}
              </>
            )}
            {info.orders.length > 0 && (
              <details>
                <summary>{t("最近兑换记录", "Recent exchanges")}</summary>
                {info.orders.map((o) => (
                  <div className="walletLine record" key={o.request_id}>
                    <span>
                      {o.name}
                      <small>
                        {new Date(o.created * 1000).toLocaleString()}
                      </small>
                    </span>
                    <b>
                      −{o.points} {t("点", "pt")} · +{o.coins} {o.currency}
                    </b>
                  </div>
                ))}
              </details>
            )}
          </>
        )}
        {err && (
          <p role="alert" className="problem">
            {err}
          </p>
        )}
      </div>
    </Modal>
  );
}
function Downloads({ g, files, close }) {
  const links = [
    [
      "pc",
      g.pc?.startsWith("/offline/")
        ? t("PC 离线版 · ZIP", "PC offline · ZIP")
        : t("PC 客户端", "Desktop"),
    ],
    ["android", "Android · APK"],
    ["ios", "App Store"],
  ].filter(([k]) => g[k]);
  if (isDemo(g) && g.mobile)
    links.push(["web", t("离线网页版 · HTML", "Offline web · HTML")]);
  if (phone) links.sort(([a], [b]) => Number(a === "pc") - Number(b === "pc"));
  return (
    <Modal close={close}>
      <small>
        {label(g)}　 v{g.version}
      </small>
      <h2>{t("选择下载版本", "Choose a version")}</h2>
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
          {t(
            "PC 解压后打开 index.html。单文件版可在支持本地 HTML 的浏览器中运行。",
            "Open index.html from the ZIP, or use the single HTML file in a compatible browser.",
          )}
        </p>
      )}
      {!links.length && <p>{t("此游戏仅支持在线游玩", "Online only")}</p>}
    </Modal>
  );
}
function Runner({ g, user }) {
  const frame = useRef(),
    [reload, set] = useState(0),
    [err, fail] = useState("");
  const linked = hosted && g.id === "metal-max" && g.web === metalOrigin;
  const table = hosted && g.id === "guandan" && g.web === "/store-test/guandan/";
  const sect = testSite && g.id === "wyqxx" && g.web === "/store-test/store-api/wyqxx/play";
  const [loading, setLoading] = useState(sect);
  const [diamonds, showDiamonds] = useState(false);
  const sandbox = linked && storeApi === "/store-test";
  const [role, setRole] = useState("");
  const rosterReady = useRef(false);
  const src = isDemo(g)
    ? storeApi + g.web + "?lang=" + t("zh", "en")
    : linked
      ? metalOrigin +
        (sandbox ? "/store-test.html" : "/") +
        (sandbox ? "?embed=megax&testIsc=1" : "?embed=megax")
      : g.web;
  useEffect(() => {
    log(g, "play");
    let live = true,
      sent = false;
    const target = frame.current;
    rosterReady.current = false;
    // Legacy pilots may share their ID with the game account. Establish the
    // first roster before the game binds its socket, never over that pilot.
    const roster = sandbox && api("wallet/metal-max")
      .then((data) => {
        if (!live || data.account !== user.id) return false;
        if (data.roles.length) return true;
        return api("roles/metal-max", {}).then((d) => d.account === user.id);
      })
      .catch(() => false);
    const ready = async (e) => {
      if (!live || e.source !== target.contentWindow) return;
      if (sect && e.origin === location.origin) {
        if (e.data === "wyqxx:jade") showDiamonds(true);
        if (e.data === "wyqxx:exit") location.hash = "game/wyqxx";
        if (e.data === "wyqxx:ready") {sent=true;setLoading(false);}
        if (e.data === "wyqxx:stopped") {sent=true;setLoading(false); fail(t("存档或账号已变化，请重新载入。","Your save or account changed. Please reload."));}
        return;
      }
      if (table && e.origin === location.origin) {
        if (e.data === "guandan:diamonds") showDiamonds(true);
        if (e.data === "guandan:exit") location.hash = "game/guandan";
        if (e.data === "guandan:login") {
          api("auth/me").then(({user}) => {
            if (!live) return;
            if (!user) location.replace(accountUrl("login"));
            else fail(t("掼蛋账号暂时无法连接，请重试。","Unable to connect to Guandan. Please retry."));
          }).catch(() => { if (live) fail(t("账号服务暂不可用","Sign-in unavailable")); });
        }
        return;
      }
      if (sandbox && sent && e.origin === metalOrigin && e.data?.type === "fann:active-role") {
        setRole(/^Player-[1-9]\d*$/.test(e.data.role) ? e.data.role : "");
        return;
      }
      if (
        isDemo(g) &&
        e.origin === location.origin &&
        e.data?.type === "fann:ready" &&
        user
      ) {
        target.contentWindow.postMessage(
          {
            type: "fann:player",
            name: user.display_name || user.email.split("@")[0],
          },
          location.origin,
        );
        return;
      }
      if (
        !linked ||
        sent ||
        e.origin !== metalOrigin ||
        e.data?.type !== "lgh-game:ready"
      )
        return;
      sent = true;
      clearTimeout(timeout);
      try {
        if (sandbox) {
          const synced = await roster;
          if (!live) return;
          rosterReady.current = synced;
        }
        const d = await api("auth/game-login", {});
        if (!d.password || !d.email || d.email !== user.email)
          throw Error(
            t("账号已切换，请刷新页面", "Account changed, please reload."),
          );
        if (live)
          target.contentWindow.postMessage(
            { type: "lgh-game:login", email: d.email, password: d.password },
            metalOrigin,
          );
      } catch (e) {
        if (live) fail(e.message);
      }
    };
    const timeout =
      (linked || sect) &&
      setTimeout(() => {
        if (!sent)
          fail(t("游戏加载超时，请重试", "The game timed out. Please retry."));
      }, 60000);
    window.addEventListener("message", ready);
    target.src = src;
    return () => {
      live = false;
      clearTimeout(timeout);
      window.removeEventListener("message", ready);
    };
  }, [reload, src, user]);
  return (
    <div className={sandbox ? "runner testRunner" : sect ? "runner sectRunner" : "runner"}>
      <header>
        <a href={"#game/" + g.id} onClick={e=>{
          if (sect && !loading && !err) {
            e.preventDefault();
            frame.current.contentWindow.postMessage("wyqxx:leave",location.origin);
          }
        }}>
          <ArrowLeft />
          {t("返回", "Back")}
        </a>
        <b>{label(g)}</b>
        {sect && <button className="walletLink" onClick={()=>showDiamonds(true)}>
          <WalletCards size={17}/>{t("兑换仙玉","Jade")}
        </button>}
        {table && <button className="walletLink" onClick={()=>showDiamonds(true)}>
          <WalletCards size={17}/>{t("兑换钻石","Diamonds")}
        </button>}
        {sandbox ? (
          <LiveIsc key={reload + "-" + role} {...{ user, role, frame, api, t }} prefix={storeApi}
            rosterReady={rosterReady.current}
            lang={english ? "en" : "zh"} origin={metalOrigin} />
        ) : user && <small>{user.display_name || user.email.split("@")[0]}</small>}
        <button
          title={t("重新开始", "Restart")}
          onClick={() => {
            fail("");
            setRole("");
            if (sect) setLoading(true);
            set(reload + 1);
          }}
        >
          <RotateCw />
        </button>
        {!linked && (
          <a
            href={isDemo(g) ? src : g.web}
            title={t("独立窗口", "Open tab")}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink />
          </a>
        )}
        <button
          title={t("全屏", "Fullscreen")}
          onClick={() => document.fullscreenElement
            ? document.exitFullscreen?.()
            : (sandbox || table || sect ? frame.current.parentElement : frame.current).requestFullscreen?.()}
        >
          <Maximize />
        </button>
      </header>
      {sect && loading && !err && <div className="sectLoading" role="status">{t("正在载入宗门…","Loading your sect…")}</div>}
      {(table || sect) && diamonds && <Modal close={()=>showDiamonds(false)}>
        <Diamonds {...{user,t,api,home}} jade={sect} close={()=>showDiamonds(false)}
          onPaid={()=>frame.current?.contentWindow?.postMessage(sect?"wyqxx:refresh":"guandan:refresh",location.origin)}/>
      </Modal>}
      {err && (
        <div className="empty" role="alert">
          {err}
          <button onClick={() => location.reload()}>
            {t("重试", "Retry")}
          </button>
        </div>
      )}
      <iframe
        onLoad={e=>{
          if (!sect || !e.currentTarget.getAttribute("src")) return;
          const doc=e.currentTarget.contentDocument;
          if (doc?.URL!=="about:blank" && !doc?.getElementById("world")){
            fail(t("暂时无法进入宗门，请检查登录状态后重试。","Unable to load. Check your session and retry."));
          }
        }}
        hidden={!!err}
        ref={frame}
        key={reload}
        title={label(g)}
        sandbox={
          isDemo(g)
            ? undefined
            : "allow-scripts allow-same-origin allow-pointer-lock allow-forms"
        }
        allowFullScreen
      />
    </div>
  );
}
function Store({ data }) {
  const [route, nav] = useState(location.hash.slice(1) || "store"),
    [idx, setIdx] = useState(0),
    [query, search] = useState(""),
    [modal, open] = useState(null),
    [user, setUser] = useState(undefined),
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
      .then((d) => { if (active) setUser(d.user); })
      .catch(() => { if (active) setUser(null); });
    refreshUser();
    const unwatch = hosted && watchSession(() => {
      // Tear down an old game session before switching the website identity.
      open(null);
      setUser(undefined);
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
    if ((v !== "exchange" && !(testSite && ["diamonds","jade"].includes(v))) || user === undefined) return;
    if (user) {
      const target = v==="jade" ? "game/wyqxx" : v==="diamonds" ? "game/guandan" : "";
      history.replaceState(null, "", target ? home+"#"+target : home);
      nav(target || "store");
      open(target ? v : "wallet");
    }
  }, [v, user]);
  if (hosted && v === "exchange" && user === null) return <GoToAccount />;
  if (testSite && ["diamonds","jade"].includes(v) && user === null) return <GoToAccount />;
  if (testSite && (v === "wallet" || v === "ai-native")) {
    if (user === null) return <GoToAccount />;
    const loading = <div className="empty">{t("正在连接钱包…", "Loading wallet…")}</div>;
    if (!user) return loading;
    return <React.Suspense fallback={loading}>
      <SandboxWallet key={user.id} {...{ user, api, t, english, home }} page={v} />
    </React.Suspense>;
  }
  if (v === "play" && g && playable(g) && !g.external) {
    if (user === undefined)
      return <div className="empty">{t("正在连接…", "Connecting…")}</div>;
    if (hosted && ["metal-max","guandan","wyqxx"].includes(g.id) && !user)
      return <GoToAccount />;
    if (g.id === "metal-max" && !user)
      return (
        <SignIn
          user={user}
          setUser={setUser}
          identity={data.identity}
          playing
          next={() => {}}
          close={() => (location.hash = "game/metal-max")}
        />
      );
    return <Runner key={g.id} {...{ g, user }} />;
  }
  const exchangeGame = games.find((i) => i.id === "metal-max");
  function wallet() {
    if (hosted && !user) location.assign(accountUrl("login", home + "#exchange"));
    else open(user ? "wallet" : "walletLogin");
  }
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
        aria-label={t("收藏", "Favorite")}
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
        {testSite && i.id === "wyqxx" && (
          <a className="secondary coinAction" href="#jade">
            <WalletCards size={18}/>{t("兑换仙玉","Jade")}
          </a>
        )}
        {testSite && i.id === "guandan" && (
          <a className="secondary coinAction" href="#diamonds">
            <WalletCards size={18}/>{t("兑换钻石","Diamonds")}
          </a>
        )}
        {i.id === "metal-max" && (
          <button className="secondary coinAction" onClick={wallet}>
            <WalletCards size={18} />
            {t("兑换测试 ISC", "Test ISC exchange")}
          </button>
        )}
        {!!(i.pc || i.android || i.ios) && (
          <button
            className={playable(i) ? "secondary" : "primary"}
            onClick={() => open(i)}
          >
            <Download size={18} />
            {t("下载游戏", "Download")}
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
          {isDemo(i) && <em>{t("试玩版", "Demo")}</em>}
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
                i.external ? t("开始游戏", "Start game") : t("立即游玩", "Play")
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
              placeholder={t("搜索游戏", "Search games")}
              onChange={(e) => {
                search(e.target.value);
                select("");
              }}
            />
          </label>
          {exchangeGame && (
            <button
              className="walletLink"
              aria-label={testSite ? t("测试钱包与充值", "Test wallet and top-ups") : t("Mega X 钱包", "Mega X Wallet")}
              onClick={testSite ? () => location.assign("#wallet") : hosted ? () => location.assign(accountUrl("wallet")) : wallet}
            >
              <WalletCards size={19} />
              <span>{testSite ? t("测试充值", "Top up") : t("钱包", "Wallet")}</span>
            </button>
          )}
          <button
            aria-label={user ? user.email : t("登录或注册 Mega X", "Sign in or register")}
            title={user ? t("账号与钱包", "Account & Wallet") : t("登录 / 注册", "Sign in / Register")}
            className="profile"
            onClick={() => hosted
              ? location.assign(accountUrl(user ? "account" : "login")) : open("account")}
          >
            <UserRound size={18} />
            {user ? (user.display_name || user.email.split("@")[0]).slice(0, 9)
              : hosted ? t("登录 / 注册", "Sign in") : t("登录", "Sign in")}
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
                {t("编辑精选", "EDITOR’S PICK")}
              </div>
              <h1>
                <a href={"#game/" + current.id}>{label(current)}</a>
              </h1>
              <div className="meta">
                {genre(current)} <Platforms g={current} />
              </div>
              <p>{desc(current)}</p>
              {actions(current)}
              {current.id === "metal-max" && (
                <small className="entryNote">
                  {t(
                    hosted
                      ? "Mega X 账号直登 · 兑换使用测试点"
                      : "前往官网测试区登录 · 本地可体验兑换",
                    hosted
                      ? "Mega X sign-in · Test credits only"
                      : "Sign in on Mega X · Test the wallet locally",
                  )}
                </small>
              )}
            </div>
            <div className="pager">
              <button
                aria-label="Previous"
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
                aria-label="Next"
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
              {t("返回商店", "Store")}
            </a>
            <section className="detail">
              <div className="poster">
                <Art g={g} />
              </div>
              <div>
                <small>
                  {isDemo(g) || g.id==="wyqxx"
                    ? (g.id==="wyqxx" ? "FannX Games · " : "FannX Arcade · ") + t("试玩版", "Demo")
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
                {!playable(g) && g.web && (
                  <p>{t("请使用电脑浏览器游玩", "Desktop browser required")}</p>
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
              <h2>{t("游戏信息", "Game information")}</h2>
              <p>
                {isDemo(g)
                  ? t(
                      "本地街机试玩，封面为概念美术。支持触摸和鼠标操作，进入后可查看玩法。",
                      "Arcade demo with concept cover art. Touch and mouse controls. Instructions inside.",
                    )
                  : g.id === "wyqxx"
                    ? t("竖屏网页试玩，每个 Mega X 账号可建一个宗门，自动保存修行进度。1 个测试点兑换 10 仙玉，通关锁妖塔后可用于扫荡。仅限测试服。","Portrait web trial in Chinese. One sect and cloud save per Mega X account. Exchange 1 test point for 10 jade to sweep cleared tower floors.")
                  : g.id === "guandan"
                    ? t(
                        "使用 Mega X 账号直登，手机建议横屏。1 个测试点兑换 100 颗测试钻石，不扣正式余额。",
                        "Sign in with Mega X. Landscape recommended. Exchange 1 test point for 100 test diamonds. No live charges.",
                      )
                  : g.id === "metal-max"
                    ? t(
                        "使用 Mega X 官网账号进入游戏，首次进入后创建角色。手机建议横屏游玩。",
                        "Use your Mega X account and create a pilot on first launch. Landscape works best on mobile.",
                      )
                    : desc(g)}
              </p>
              <p>
                {[
                  g.web &&
                    (g.mobile
                      ? t("网页 · 电脑与手机", "Web · Desktop and mobile")
                      : t("网页 · 电脑", "Desktop web")),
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
                  ? t("即点即玩", "Instant play")
                  : query
                    ? t("搜索结果", "Search results")
                    : views[v] || "Games"}
              </h2>
              {front ? (
                <a href="#web">
                  {t("查看全部", "View all")}
                  <ChevronRight size={17} />
                </a>
              ) : (
                <small>
                  {list.length} {t("款游戏", "games")}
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
                    {k || t("全部", "All")}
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
                  ? t(
                      "点游戏旁的爱心，将它加入收藏。",
                      "Tap a heart to save a game.",
                    )
                  : t("没有匹配的游戏", "No games found")}
                <a href="#store" onClick={() => search("")}>
                  {t("去发现", "Discover")}
                </a>
              </div>
            )}
            {front && (
              <>
                <div className="sectionTitle">
                  <h2>
                    <LayoutGrid />
                    {t("全部游戏", "All games")}
                  </h2>
                  <a href="#browse">
                    {t("浏览游戏库", "Browse")}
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
        <a href={root}>↖ Mega X</a>
        <span>© FannX Games</span>
        <a
          href={
            prefix +
            (english ? "/zh/" : "/") +
            "fann-gaming-ai/" +
            location.hash
          }
        >
          <Globe2 size={16} />
          {t("English", "中文")}
        </a>
        {local && (
          <a href="/fann-admin/">
            <Settings2 size={16} />
            {t("运营后台", "Admin")}
          </a>
        )}
      </footer>
      {(modal === "diamonds" || modal === "jade") && user ? (
        <Modal close={()=>open(null)}>
          <Diamonds {...{user,t,api,home}} jade={modal==="jade"} close={()=>open(null)}/>
        </Modal>
      ) : modal === "wallet" && user ? (
        <Wallet
          game={exchangeGame}
          user={user}
          identity={data.identity}
          close={() => open(null)}
        />
      ) : modal === "account" || modal === "walletLogin" ? (
        <SignIn
          {...{ user, setUser, identity: data.identity }}
          next={modal === "walletLogin" ? () => open("wallet") : null}
          close={() => open(null)}
        />
      ) : (
        modal && (
          <Downloads files={data.files} g={modal} close={() => open(null)} />
        )
      )}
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
    id: "游戏 ID",
    version: "版本号",
    name: "中文名称",
    en: "英文名称",
    genre: "标签 · 用空格和中点分隔",
    genreEn: "英文标签",
    desc: "游戏介绍",
    descEn: "英文介绍",
    cover: "封面",
    shot1: "游戏截图 1",
    shot2: "游戏截图 2",
    video: "宣传视频",
    web: "页游地址",
    pc: "PC 安装包",
    android: "Android 安装包",
    ios: "App Store 链接",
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
        <ArrowLeft />
        返回商店
      </a>
      <div className="sectionTitle">
        <h2>游戏发行管理</h2>
        <button
          className="primary"
          onClick={() =>
            set({ version: "1.0.0", mobile: true, published: false })
          }
        >
          <Plus size={18} />
          新增游戏
        </button>
      </div>
      <p>
        仅限本机预览　 · 　{data.games.filter((g) => g.published).length}{" "}
        款已上架　 · 　{totals[0]} 次详情浏览　 · 　{totals[1]} 次启动　 · 　
        {totals[2]} 次下载点击
      </p>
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
                {g.published ? "已上架" : "未上架"} · v{g.version}
              </small>
            </div>
            <small>
              浏览 {s.view || 0}　启动 {s.play || 0}　下载点击 {s.download || 0}
            </small>
            <button
              disabled={busy}
              onClick={() => {
                show("");
                set({ ...g, existing: true });
              }}
            >
              编辑
            </button>
            <button
              disabled={busy}
              onClick={() => save({ ...g, published: !g.published })}
            >
              {g.published ? "下架" : "上架"}
            </button>
            <button
              disabled={busy || !s.versions}
              onClick={() =>
                confirm("恢复上一次保存的内容和上架状态？") &&
                submit(async () => {
                  await api("revert/" + g.id, {});
                  await reload();
                })
              }
            >
              回退
            </button>
          </div>
        );
      })}
      {draft && (
        <Modal close={() => !busy && set(null)}>
          <h2>{draft.existing ? "编辑游戏" : "新增游戏"}</h2>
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
                      ? "小写字母、数字或短横线"
                      : types[k]
                        ? "HTTPS 地址或上传文件"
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
                />
                支持手机页游
              </label>
              　
              <label>
                <input
                  type="checkbox"
                  checked={draft.published}
                  onChange={(e) =>
                    set({ ...draft, published: e.target.checked })
                  }
                />
                上架
              </label>
            </div>
            <strong>{error}</strong>
            <button disabled={busy} className="primary">
              {busy ? "处理中…" : "保存"}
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
    set(await api("catalog" + (admin ? "?admin=true" : testSite ? "?guandan_client=1&wyqxx_client=1" : "")));
  }
  useEffect(() => {
    reload().catch(() => fail(true));
  }, []);
  if (err)
    return (
      <div className="empty">
        {t("商店暂时无法连接", "Store unavailable")}
        <button onClick={() => location.reload()}>{t("重试", "Retry")}</button>
      </div>
    );
  return !data ? null : admin ? (
    <Admin {...{ data, reload }} />
  ) : (
    <Store data={data} />
  );
}
createRoot(document.querySelector("#root")).render(<App />);
