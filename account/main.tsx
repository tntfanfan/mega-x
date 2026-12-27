import React, { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BriefcaseBusiness, Check, ChevronRight,
  BookOpen, Copy, Eye, EyeOff, Film, Gamepad2, Globe2, LogOut, Mail, RefreshCw, WalletCards, X,
} from "lucide-react";
import { AuthProvider, useAuth } from "../console/src/lib/auth";
import { api, ApiError, type Me, type Wallet } from "../console/src/lib/api";
import { safeReturn } from "./links";
import "./account.css";

const zh = location.pathname.startsWith("/zh/");
const t = (cn: string, en: string) => zh ? cn : en;
const root = zh ? "/zh/" : "/";
const query = new URLSearchParams(location.search);
const view = query.get("view");
const next = safeReturn(query.get("next"));
const redirect = !!next && (view === "register" || view === "login");
const store = root + "fann-gaming-ai/";
const back = next.startsWith("/console/") ? root + "phyntom-x8/"
  : /#(play\/|exchange)/.test(next) ? next.split("#")[0] : next || root;
const consoleLink = "/console/?lang=" + t("zh", "en") + "#/business/";
const destination = next.startsWith("/console/") ? "Phyntom X8"
  : next.includes("/shorts/") ? t("短剧剧场", "Short Drama")
  : next.includes("/fann-gaming-ai/") ? t("游戏商店", "Game Store") : t("原页面", "previous page");

function Header({ signed }: { signed: boolean }) {
  const alt = (zh ? "/account/" : "/zh/account/") + location.search;
  return <header className="mast">
    <a className="brand" href={root}><img src="/assets/logo-nav.png" alt="" />MEGA X</a>
    <div className="tools">
      <a href={alt} lang={zh ? "en" : "zh"}><Globe2 size={16}/>{t("English","中文")}</a>
      {signed && next && <a className="return" href={next}><ArrowLeft size={16}/>{t("返回","Back")}</a>}
    </div>
  </header>;
}

function message(error: unknown, register: boolean) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 409) return t("该邮箱已注册，请直接登录。","This email is registered. Please sign in.");
  if (status === 401) return t("邮箱或密码不正确。","Incorrect email or password.");
  if (status === 429) return t("操作过于频繁，请稍后重试。","Too many attempts. Please try again later.");
  if (status === 403) return register
    ? t("暂时无法注册，请稍后重试或联系支持。","Registration is unavailable. Please contact support.")
    : t("登录请求未通过，请刷新后重试。","Please reload the page and sign in again.");
  if (status === 400 || status === 422) return t("请检查邮箱、昵称和密码格式。","Check your email, display name and password.");
  return t("服务暂时不可用，请稍后重试。","Service unavailable. Please try again later.");
}

function SignIn() {
  const { login, register } = useAuth();
  const [creating, setCreating] = useState(view === "register");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [visible, reveal] = useState(false);
  const [email, edit] = useState("");
  const title = creating ? t("注册 Mega X 账号", "Create a Mega X account") : t("登录 Mega X", "Sign in to Mega X");
  useEffect(() => { document.title = title; }, [title]);
  function switchTo(value: boolean) {
    if (value === creating || busy) return;
    setCreating(value);
    fail("");
    reveal(false);
    const url = new URL(location.href);
    if (view !== "wallet" && view !== "account") {
      url.searchParams.set("view", value ? "register" : "login");
      history.replaceState(null, "", url);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const values = new FormData(e.currentTarget);
    const password = String(values.get("password"));
    if (creating && Array.from(password).length < 10) {
      fail(t("密码需至少 10 个字符。", "Use at least 10 characters.")); return;
    }
    if (creating && password !== values.get("confirm")) {
      fail(t("两次输入的密码不一致。","Passwords do not match.")); return;
    }
    fail(""); wait(true);
    try {
      if (creating) await register(email.trim(), password, String(values.get("name") || "").trim());
      else await login(email.trim(), password);
    } catch (e) { fail(message(e, creating)); wait(false); }
  }
  return <main className="gate">
    <section className="signature" aria-label="Mega X">
      <div className="orbits" aria-hidden="true"><i/><i/><i/><img src="/assets/logo-loader.webp" alt=""/></div>
      <h2>{t("一个账号，畅享 Mega X","One account for Mega X")}</h2>
      <p>{t("使用同一账号进入 AI Native、游戏商店和短剧剧场，在钱包管理余额。","Access AI Native, games and short dramas, and manage your balance in one wallet.")}</p>
    </section>
    <section className="formBox">
      <div className="tabs">
        {[false, true].map(value => <button key={String(value)} aria-pressed={value === creating}
          disabled={busy} onClick={() => switchTo(value)}>{value ? t("注册","Register") : t("登录","Sign in")}</button>)}
      </div>
      <h1>{title}</h1>
      <p className="sub">{redirect ? t("完成后返回" + destination + "。", "Continue to " + destination + ".")
        : creating ? t("注册后可使用全站服务及 Mega X 钱包。","Access all Mega X services with one account.")
        : t("登录后即可查看账号与钱包。","Manage your account and wallet.")}</p>
      <form onSubmit={submit} key={String(creating)}>
        {creating && <label>{t("昵称（选填）","Display name (optional)")}<input name="name" maxLength={64} autoComplete="nickname"/></label>}
        <label>{t("邮箱","Email")}<input name="email" type="email" required maxLength={254} value={email} onChange={e => edit(e.target.value)} autoComplete="username" placeholder="name@example.com"/></label>
        <label>{t("密码","Password")}
          <span className="pass"><input name="password" type={visible ? "text" : "password"} required
            autoComplete={creating ? "new-password" : "current-password"}
            minLength={creating ? 10 : 1} placeholder={creating ? t("至少 10 个字符","At least 10 characters") : t("请输入密码","Your password")}/>
            <button type="button" aria-label={visible ? t("隐藏密码","Hide password") : t("显示密码","Show password")} onClick={() => reveal(!visible)}>{visible ? <EyeOff/> : <Eye/>}</button>
          </span>
        </label>
        {creating && <label>{t("确认密码","Confirm password")}<input name="confirm" type={visible ? "text" : "password"} required autoComplete="new-password"/></label>}
        {error && <p role="alert">{error}</p>}
        <button className="cta" type="submit" disabled={busy}>
          {busy ? t("处理中…","Please wait…") : creating ? t("注册并登录","Create account") : t("登录","Sign in")} <ArrowRight size={18}/>
        </button>
      </form>
      <a className="back" href={back}><ArrowLeft size={15}/>{t("返回","Back")}</a>
    </section>
  </main>;
}

function Recharge({ user, close }: { user: Me["user"]; close: () => void }) {
  const [amount, set] = useState("");
  const [copied, copy] = useState(false);
  const valid = /^\d{1,8}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0;
  const note = t("请协助为我的 Mega X 账号充值。","Please help me top up my Mega X account.") +
    "\n" + user.email + "\n" + user.id + "\nCNY " + amount;
  return <div className="veil" onClick={close}>
    <section className="panel recharge" role="dialog" aria-modal="true" aria-labelledby="rechargeTitle" onClick={e => e.stopPropagation()}>
      <button className="dismiss" onClick={close} aria-label={t("关闭","Close")}><X/></button>
      <h2 id="rechargeTitle">{t("联系管理员充值","Request a top-up")}</h2>
      <p className="sub">{t("目前由管理员处理充值。复制申请或打开邮件，发送后等待管理员确认。此页面不会扣款。","An administrator handles top-ups. Copy your request or send it by email. This page does not charge you.")}</p>
      <label>{t("充值金额（元）","Amount (CNY)")}<input autoFocus inputMode="decimal" value={amount} placeholder="0.00"
        onChange={e => { set(e.target.value); copy(false); }}/></label>
      <p className="sub">{t("收款账号","Account")}　{user.email}</p>
      <a className="cta" aria-disabled={!valid} href={valid ? "mailto:info@megaxholdings.com?subject=" +
        encodeURIComponent(t("Mega X 充值咨询","Mega X top-up request")) + "&body=" + encodeURIComponent(note) : undefined}><Mail size={17}/>{t("打开邮件","Open email")}</a>
      <button className="back" disabled={!valid} onClick={async () => {
        try { await navigator.clipboard.writeText(note); copy(true); } catch { window.prompt(t("复制申请","Copy request"), note); }
      }}>{copied ? <Check size={16}/> : <Copy size={16}/>}{copied ? t("已复制","Copied") : t("复制申请","Copy request")}</button>
      <p className="support">info@megaxholdings.com</p>
    </section>
  </div>;
}

function Dashboard({ user }: { user: Me["user"] }) {
  const { logout } = useAuth();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [version, refresh] = useState(0);
  const [charging, charge] = useState(false);
  const [leaving, leave] = useState(false);
  const [error, fail] = useState(false);
  const ready = wallet?.status === "ready" ? wallet : null;
  useEffect(() => {
    document.title = t("账号与钱包 · Mega X", "Account & Wallet · Mega X");
    let alive = true;
    const load = () => api.get<Wallet>("/v1/me/wallet").then(data => {
      if (alive) setWallet(data);
    }).catch((e) => {
      if (!alive) return;
      if (e instanceof ApiError && e.status === 401) location.reload();
      else setWallet({ status: "unavailable" });
    });
    void load();
    const focus = () => void load();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") charge(false); };
    window.addEventListener("focus", focus);
    window.addEventListener("keydown", esc);
    return () => {
      alive = false;
      window.removeEventListener("focus", focus);
      window.removeEventListener("keydown", esc);
    };
  }, [user.id, version]);
  async function exit() {
    leave(true);
    try { await logout(); location.replace(root); }
    catch { fail(true); leave(false); }
  }
  return <main className="hub">
    <div className="identity">
      <div className="avatar">{(user.display_name || user.email).slice(0,1).toUpperCase()}</div>
      <div><h1>{user.display_name || t("我的账号","My account")}</h1><p>{user.email}</p></div>
      <button className="back" disabled={leaving} onClick={exit}><LogOut size={16}/>{t("退出登录","Sign out")}</button>
    </div>
    {error && <p role="alert">{t("退出失败，请重试。","Unable to sign out. Please retry.")}</p>}
    <section className="funds panel">
      <div className="fundTitle"><WalletCards size={20}/> {t("Mega X 钱包","Mega X Wallet")}
        <button title={t("刷新余额","Refresh")} aria-label={t("刷新余额","Refresh")} onClick={() => { setWallet(null); refresh(n => n+1); }}><RefreshCw size={16}/></button>
      </div>
      <div className="line">
        <div>
          <span>{t("可用余额（元）","Available (CNY)")}</span>
          <div className="amount" aria-live="polite">{ready ? "¥" + ready.balance_cny : wallet ? "—" : "…"}</div>
        </div>
        <button className="cta" onClick={() => charge(true)}>{t("充值","Top up")} <ArrowUpRight size={17}/></button>
      </div>
      {ready ? <div className="foot">
        <span>{t("累计使用","Total used")}　¥{ready.used_cny}</span>
        <span>{t("1 元余额 = 1 点","¥1 = 1 point")}</span>
      </div> : wallet && <p role="status">{t("余额暂时不可用，请稍后刷新。","Balance unavailable. Refresh later.")}</p>}
    </section>
    <h2>{t("我的服务","My services")}</h2>
    <section className="products">
      <a className="panel" href={root + "novels/"}><BookOpen/><div><strong>{t("Mega X 小说", "Mega X Novels")}</strong><p>{t("阅读原创小说，收藏与续读你的下一章。", "Read original novels, save favorites and continue your next chapter.")}</p></div><ChevronRight/></a>
      <a className="panel" href={root + "novels/#view=creator"}><BookOpen/><div><strong>{t("小说创作者中心", "Novel Creator Studio")}</strong><p>{t("发布定稿章节，设置免费试读和章节价格。", "Publish approved chapters and set previews and chapter prices.")}</p></div><ChevronRight/></a>
      <a className="panel" href={root + "shorts/?view=creator"}><Film/><div><strong>{t("短剧创作者中心", "Short Drama Creator Studio")}</strong><p>{t("管理上架、每集定价与分账收益。", "Manage publication, episode prices and earnings.")}</p></div><ChevronRight/></a>
      <a className="panel" href={root + "shorts/"}><Film/><div><strong>{t("Mega X 短剧", "Mega X Short Drama")}</strong><p>{t("发现原创故事，继续你的追剧。", "Discover original stories and continue watching.")}</p></div><ChevronRight/></a>
      <a className="panel" href={consoleLink}><BriefcaseBusiness/><div><strong>AI Native · Phyntom X8</strong><p>{t("进入工作台，使用 Mega X 余额。","Open your workspace with Mega X billing.")}</p></div><ChevronRight/></a>
      <a className="panel" href={store + "#exchange"}><Gamepad2/><div><strong>{t("游戏商店 · 兑换游戏币","Game Store · Exchange")}</strong><p>{t("当前使用独立测试点，正式余额不变。","Test credits only. Your live balance stays unchanged.")}</p></div><ChevronRight/></a>
    </section>
    {charging && <Recharge user={user} close={() => charge(false)}/>}
  </main>;
}

function Account() {
  const { status, me, reload } = useAuth();
  const moving = status === "authenticated" && redirect;
  useEffect(() => { if (moving) location.replace(next); }, [moving]);
  return <>
    <Header signed={!!me}/>
    {moving || status === "loading" ? <div role="status" className="notice">{t("正在连接 Mega X…","Connecting to Mega X…")}</div>
      : status === "anonymous" ? <SignIn/>
      : me ? <Dashboard key={me.user.id} user={me.user}/>
      : <div className="notice"><p>{t("暂时无法读取账号。","Account unavailable.")}</p>
          <button className="back" onClick={() => void reload()}>{t("重试","Retry")}</button></div>}
  </>;
}
createRoot(document.getElementById("account")!).render(<AuthProvider><Account/></AuthProvider>);
