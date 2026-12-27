import "../i18n/layout.css";
import { locale, localizedHref } from "../i18n/runtime";
import { LanguageMenu } from "../i18n/LanguageMenu";
import { ui as __ui } from "../i18n/runtime";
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

const zh = locale === "zh";
const t = (cn: string, en: string) => zh ? cn : en;
const root = localizedHref("/");
const query = new URLSearchParams(location.search);
const view = query.get("view");
const next = safeReturn(query.get("next"));
const redirect = !!next && (view === "register" || view === "login");
const store = root + "fann-gaming-ai/";
const back = next.startsWith("/console/") ? root + "phyntom-x8/"
  : /#(play\/|exchange)/.test(next) ? next.split("#")[0] : next || root;
const consoleLink = "/console/?lang=" + locale + "#/business/";
const destination = next.startsWith("/console/") ? "Phyntom X8"
  : next.includes("/shorts/") ? __ui("短剧剧场")
  : next.includes("/fann-gaming-ai/") ? __ui("游戏商店") : __ui("原页面");

function Header({ signed }: { signed: boolean }) {
  const alt = (zh ? "/account/" : "/zh/account/") + location.search;
  return <header className="mast">
    <a className="brand" href={root}><img src="/assets/logo-nav.png" alt="" />MEGA X</a>
    <div className="tools">
      <LanguageMenu/>
      {signed && next && <a className="return" href={next}><ArrowLeft size={16}/>{__ui("返回")}</a>}
    </div>
  </header>;
}

function message(error: unknown, register: boolean) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 409) return __ui("该邮箱已注册，请直接登录。");
  if (status === 401) return __ui("邮箱或密码不正确。");
  if (status === 429) return __ui("操作过于频繁，请稍后重试。");
  if (status === 403) return register
    ? __ui("暂时无法注册，请稍后重试或联系支持。")
    : __ui("登录请求未通过，请刷新后重试。");
  if (status === 400 || status === 422) return __ui("请检查邮箱、昵称和密码格式。");
  return __ui("服务暂时不可用，请稍后重试。");
}

function SignIn() {
  const { login, register } = useAuth();
  const [creating, setCreating] = useState(view === "register");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [visible, reveal] = useState(false);
  const [email, edit] = useState("");
  const title = creating ? __ui("注册 Mega X 账号") : __ui("登录 Mega X");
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
      fail(__ui("密码需至少 10 个字符。")); return;
    }
    if (creating && password !== values.get("confirm")) {
      fail(__ui("两次输入的密码不一致。")); return;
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
      <h2>{__ui("一个账号，畅享 Mega X")}</h2>
      <p>{__ui("使用同一账号进入 AI Native、游戏商店和短剧剧场，在钱包管理余额。")}</p>
    </section>
    <section className="formBox">
      <div className="tabs">
        {[false, true].map(value => <button key={String(value)} aria-pressed={value === creating}
          disabled={busy} onClick={() => switchTo(value)}>{value ? __ui("注册") : __ui("登录")}</button>)}
      </div>
      <h1>{title}</h1>
      <p className="sub">{redirect ? t("完成后返回" + destination + "。", "Continue to " + destination + ".")
        : creating ? __ui("注册后可使用全站服务及 Mega X 钱包。")
        : __ui("登录后即可查看账号与钱包。")}</p>
      <form onSubmit={submit} key={String(creating)}>
        {creating && <label>{__ui("昵称（选填）")}<input name="name" maxLength={64} autoComplete="nickname"/></label>}
        <label>{__ui("邮箱")}<input name="email" type="email" required maxLength={254} value={email} onChange={e => edit(e.target.value)} autoComplete="username" placeholder="name@example.com"/></label>
        <label>{__ui("密码")}
          <span className="pass"><input name="password" type={visible ? "text" : "password"} required
            autoComplete={creating ? "new-password" : "current-password"}
            minLength={creating ? 10 : 1} placeholder={creating ? __ui("至少 10 个字符") : __ui("请输入密码")}/>
            <button type="button" aria-label={visible ? __ui("隐藏密码") : __ui("显示密码")} onClick={() => reveal(!visible)}>{visible ? <EyeOff/> : <Eye/>}</button>
          </span>
        </label>
        {creating && <label>{__ui("确认密码")}<input name="confirm" type={visible ? "text" : "password"} required autoComplete="new-password"/></label>}
        {error && <p role="alert">{error}</p>}
        <button className="cta" type="submit" disabled={busy}>
          {busy ? __ui("处理中…") : creating ? __ui("注册并登录") : __ui("登录")} <ArrowRight size={18}/>
        </button>
      </form>
      <a className="back" href={back}><ArrowLeft size={15}/>{__ui("返回")}</a>
    </section>
  </main>;
}

function Recharge({ user, close }: { user: Me["user"]; close: () => void }) {
  const [amount, set] = useState("");
  const [copied, copy] = useState(false);
  const valid = /^\d{1,8}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0;
  const note = __ui("请协助为我的 Mega X 账号充值。") +
    "\n" + user.email + "\n" + user.id + "\nCNY " + amount;
  return <div className="veil" onClick={close}>
    <section className="panel recharge" role="dialog" aria-modal="true" aria-labelledby="rechargeTitle" onClick={e => e.stopPropagation()}>
      <button className="dismiss" onClick={close} aria-label={__ui("关闭")}><X/></button>
      <h2 id="rechargeTitle">{__ui("联系管理员充值")}</h2>
      <p className="sub">{__ui("目前由管理员处理充值。复制申请或打开邮件，发送后等待管理员确认。此页面不会扣款。")}</p>
      <label>{__ui("充值金额（元）")}<input autoFocus inputMode="decimal" value={amount} placeholder="0.00"
        onChange={e => { set(e.target.value); copy(false); }}/></label>
      <p className="sub">{__ui("收款账号")}　{user.email}</p>
      <a className="cta" aria-disabled={!valid} href={valid ? "mailto:info@megaxholdings.com?subject=" +
        encodeURIComponent(__ui("Mega X 充值咨询")) + "&body=" + encodeURIComponent(note) : undefined}><Mail size={17}/>{__ui("打开邮件")}</a>
      <button className="back" disabled={!valid} onClick={async () => {
        try { await navigator.clipboard.writeText(note); copy(true); } catch { window.prompt(__ui("复制申请"), note); }
      }}>{copied ? <Check size={16}/> : <Copy size={16}/>}{copied ? __ui("已复制") : __ui("复制申请")}</button>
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
    document.title = __ui("账号与钱包 · Mega X");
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
      <div><h1>{user.display_name || __ui("我的账号")}</h1><p>{user.email}</p></div>
      <button className="back" disabled={leaving} onClick={exit}><LogOut size={16}/>{__ui("退出登录")}</button>
    </div>
    {error && <p role="alert">{__ui("退出失败，请重试。")}</p>}
    <section className="funds panel">
      <div className="fundTitle"><WalletCards size={20}/> {__ui("Mega X 钱包")}
        <button title={__ui("刷新余额")} aria-label={__ui("刷新余额")} onClick={() => { setWallet(null); refresh(n => n+1); }}><RefreshCw size={16}/></button>
      </div>
      <div className="line">
        <div>
          <span>{__ui("可用余额（元）")}</span>
          <div className="amount" aria-live="polite">{ready ? "¥" + ready.balance_cny : wallet ? "—" : "…"}</div>
        </div>
        <button className="cta" onClick={() => charge(true)}>{__ui("充值")} <ArrowUpRight size={17}/></button>
      </div>
      {ready ? <div className="foot">
        <span>{__ui("累计使用")}　¥{ready.used_cny}</span>
        <span>{__ui("1 元余额 = 1 点")}</span>
      </div> : wallet && <p role="status">{__ui("余额暂时不可用，请稍后刷新。")}</p>}
    </section>
    <h2>{__ui("我的服务")}</h2>
    <section className="products">
      <a className="panel" href={root + "novels/"}><BookOpen/><div><strong>{__ui("Mega X 小说")}</strong><p>{__ui("阅读原创小说，收藏与续读你的下一章。")}</p></div><ChevronRight/></a>
      <a className="panel" href={root + "novels/#view=creator"}><BookOpen/><div><strong>{__ui("小说创作者中心")}</strong><p>{__ui("发布定稿章节，设置免费试读和章节价格。")}</p></div><ChevronRight/></a>
      <a className="panel" href={root + "shorts/?view=creator"}><Film/><div><strong>{__ui("短剧创作者中心")}</strong><p>{__ui("管理上架、每集定价与分账收益。")}</p></div><ChevronRight/></a>
      <a className="panel" href={root + "shorts/"}><Film/><div><strong>{__ui("Mega X 短剧")}</strong><p>{__ui("发现原创故事，继续你的追剧。")}</p></div><ChevronRight/></a>
      <a className="panel" href={consoleLink}><BriefcaseBusiness/><div><strong>AI Native · Phyntom X8</strong><p>{__ui("进入工作台，使用 Mega X 余额。")}</p></div><ChevronRight/></a>
      <a className="panel" href={store + "#exchange"}><Gamepad2/><div><strong>{__ui("游戏商店 · 兑换游戏币")}</strong><p>{__ui("当前使用独立测试点，正式余额不变。")}</p></div><ChevronRight/></a>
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
    {moving || status === "loading" ? <div role="status" className="notice">{__ui("正在连接 Mega X…")}</div>
      : status === "anonymous" ? <SignIn/>
      : me ? <Dashboard key={me.user.id} user={me.user}/>
      : <div className="notice"><p>{__ui("暂时无法读取账号。")}</p>
          <button className="back" onClick={() => void reload()}>{__ui("重试")}</button></div>}
  </>;
}
createRoot(document.getElementById("account")!).render(<AuthProvider><Account/></AuthProvider>);
