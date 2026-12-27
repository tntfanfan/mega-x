import "../i18n/layout.css";
import { LanguageMenu } from "../i18n/LanguageMenu";
import { locale, localizedHref } from "../i18n/runtime";
import { ui as __ui } from "../i18n/runtime";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, Bookmark, Check, ChevronLeft, ChevronRight, Clapperboard, Clock3, Compass, Film, Heart, Play, Search, Sparkles, Wallet, X } from "lucide-react";
import { AuthProvider, useAuth } from "../console/src/lib/auth";
import { api, ApiError, type Wallet as WalletData } from "../console/src/lib/api";
import { accountHref } from "../account/links";
import { emptyLibrary, parseCatalog, readLibrary, sampleShows, type Library, type Show, type Episode } from "./catalog";
import "./shorts.css";
import { Creator } from "./creator";
import { PlatformAdmin } from "./admin";

document.title = __ui("Mega X 短剧 · 好故事，不必等");

type Tab = "home" | "discover" | "saved" | "history";
const navigation: { id: Tab; label: string; icon: typeof Film }[] = [
  { id: "home", label: "推荐", icon: Compass }, { id: "discover", label: "剧场", icon: Film },
  { id: "saved", label: "我的追剧", icon: Heart }, { id: "history", label: "最近观看", icon: Clock3 },
];
function useSelection() {
  const get = () => new URLSearchParams(location.hash.slice(1)).get("show");
  const [id, setId] = useState(get);
  useEffect(() => { const onHash = () => setId(get()); window.addEventListener("hashchange", onHash); return () => window.removeEventListener("hashchange", onHash); }, []);
  return [id, (id: string | null) => { location.hash = id ? new URLSearchParams({ show: id }).toString() : ""; }] as const;
}
function App() {
  const auth = useAuth();
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [catalog, setCatalog] = useState<Show[]>([]);
  const [loadState, setLoadState] = useState("loading");
  const [reloadCatalog, bumpCatalog] = useState(0);
  const [tab, setTab] = useState<Tab>("home");
  const [genre, setGenre] = useState("全部");
  const [query, setQuery] = useState("");
  const [featured, setFeatured] = useState(0);
  const [selectedId, select] = useSelection();
  const [libraryState, setLibraryState] = useState<{ key: string; data: Library }>({ key: "", data: emptyLibrary() });
  const [notice, setNotice] = useState("");
  const key = auth.me ? `megax.shorts.library.${auth.me.user.id}` : "";
  const library = libraryState.key === key ? libraryState.data : emptyLibrary();
  useEffect(() => {
    let alive = true;
    let loading = false;
    let loaded = false;
    setLoadState("loading");
    const load = async () => {
      if (loading || document.visibilityState === "hidden") return;
      loading = true;
      try {
        const value = await api.get("/v1/shorts/catalog");
        if (alive) { setCatalog(parseCatalog(value)); setLoadState("ready"); loaded = true; }
      } catch { if (alive && !loaded) setLoadState("error"); }
      finally { loading = false; }
    };
    void load();
    const timer = window.setInterval(load, 15000);
    document.addEventListener("visibilitychange", load);
    return () => { alive = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, [reloadCatalog]);
  useEffect(() => {
    const read = () => setLibraryState({ key, data: key ? readLibrary(key) : emptyLibrary() });
    read();
    const listener = (e: StorageEvent) => { if (e.key === key) read(); };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, [key]);
  useEffect(() => {
    let alive = true;
    setWallet(null);
    if (!auth.me) return;
    const load = () => api.get<WalletData>("/v1/me/wallet").then(v => { if (alive) setWallet(v); }).catch(() => { if (alive) setWallet({ status: "unavailable" }); });
    void load(); window.addEventListener("focus", load); window.addEventListener("shorts-purchased", load);
    return () => { alive = false; window.removeEventListener("focus", load); window.removeEventListener("shorts-purchased", load); };
  }, [auth.me?.user.id]);
  useEffect(() => { if (notice) { const timer = setTimeout(() => setNotice(""), 3500); return () => clearTimeout(timer); } }, [notice]);
  function persist(data: Library) {
    if (!key) return;
    setLibraryState({ key, data });
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { setNotice(__ui("浏览器无法保存记录，关闭页面后可能丢失。")); }
  }
  function save(show: Show) {
    if (!auth.me) { location.href = accountHref(locale, "login"); return; }
    const saved = library.saved.includes(show.id);
    persist({ ...library, saved: saved ? library.saved.filter(id => id !== show.id) : [...library.saved, show.id] });
    setNotice(saved ? __ui("已取消追剧") : __ui("已加入我的追剧，记录保存在当前浏览器"));
  }
  const samples = import.meta.env.DEV && new URLSearchParams(location.search).get("preview") === "1" && loadState === "ready" && !catalog.length;
  const shows = samples ? sampleShows : catalog;
  const hero = shows[featured % Math.max(shows.length, 1)];
  const selected = shows.find(s => s.id === selectedId);
  const genres = ["全部", ...new Set(shows.map(s => s.genre))];
  const visible = shows.filter(s => (genre === "全部" || s.genre === genre) &&
    `${s.title} ${s.genre} ${s.tags.join(" ")} ${s.synopsis}`.toLowerCase().includes(query.trim().toLowerCase()) &&
    (tab !== "saved" || library.saved.includes(s.id)) && (tab !== "history" || !!library.progress[s.id]));
  if (tab === "history") visible.sort((a, b) => library.progress[b.id].at - library.progress[a.id].at);
  function navigate(id: Tab) { setTab(id); setGenre("全部"); setQuery(""); window.scrollTo({ top: 0, behavior: "smooth" }); }
  const loginLink = accountHref(locale, "login");
  return <div className="shorts-app">
    <a className="skip" href="#main">{__ui("跳至内容")}</a>
    <header className="topbar">
      <a className="shorts-brand" href={localizedHref("/shorts/")} aria-label={__ui("Mega X 短剧首页")}><span className="brand-mark"><Play fill="currentColor" size={20}/></span><strong>MEGA<span> X</span></strong><i/>{__ui("短剧")}</a>
      <nav className="desktop-nav" aria-label={__ui("主导航")}>{navigation.slice(0, 3).map(n => <button key={n.id} className={tab === n.id ? "active" : ""} onClick={() => navigate(n.id)}>{__ui(n.label)}</button>)}<a href="?view=creator">{__ui("创作者中心")}</a></nav>
      <label className="search"><Search size={18}/><input aria-label={__ui("搜索短剧")} placeholder={__ui("搜索剧名、题材、心动故事")} value={query} onChange={e => { setQuery(e.target.value); if (tab !== "home" && tab !== "discover") setTab("discover"); }}/>{query && <button aria-label={__ui("清空搜索")} onClick={() => setQuery("")}><X size={15}/></button>}</label>
      <a className="wallet-link" href={accountHref(locale, "wallet")}><Wallet size={18}/><span>{wallet?.status === "ready" ? `¥${wallet.balance_cny}` : __ui("钱包")}</span><small>{__ui("充值")}</small></a>
      {auth.status === "loading" ? <span className="account-status">{__ui("连接中")}</span> : auth.me ? <a className="avatar" title={auth.me.user.display_name || auth.me.user.email} href={accountHref(locale, "account")}>{(auth.me.user.display_name || auth.me.user.email).slice(0, 1).toUpperCase()}</a>
        : auth.status === "anonymous" ? <a className="login" href={loginLink}>{__ui("登录")}</a> : <button className="login" onClick={() => void auth.reload()}>{__ui("重连账号")}</button>}
    <LanguageMenu/></header>
    <aside className="sidebar"><div className="side-label">{__ui("发现好故事")}</div>{navigation.map(n => <button key={n.id} className={tab === n.id ? "selected" : ""} onClick={() => navigate(n.id)}><n.icon size={20}/>{__ui(n.label)}{n.id === "saved" && library.saved.length > 0 && <small>{library.saved.length}</small>}</button>)}
      <div className="side-bottom"><Clapperboard size={22}/><strong>{__ui("每个故事，都有光")}</strong><p>{__ui("Mega X 原创短剧")}</p><a href={localizedHref("/console/#/business/")}>{__ui("进入创作工作台 ")}<ArrowRight size={14}/></a><a href={localizedHref("/")}>{__ui("返回 Mega X ")}<ArrowRight size={14}/></a></div>
    </aside>
    <main id="main" className="main">
      {loadState === "loading" && <div className="state" role="status"><Clapperboard/><h2>{__ui("好故事，正在路上")}</h2><p>{__ui("正在加载片单…")}</p></div>}
      {loadState === "error" && <div className="state" role="alert"><Film/><h2>{__ui("暂时无法加载片单")}</h2><p>{__ui("请稍后重试，你的追剧记录不会受到影响。")}</p><button className="primary" onClick={() => bumpCatalog(n => n + 1)}>{__ui("重新加载")}</button></div>}
      {loadState === "ready" && <>
        {tab === "home" && !query && genre === "全部" && hero && <section className="hero" style={{ "--accent": hero.accent, backgroundImage: `url("${hero.poster}")` } as React.CSSProperties}>
          <div className="hero-shade"/><div className="hero-content"><span className="eyebrow"><span/> MEGA X ORIGINALS <i/>{__ui(" 原创故事剧场")}</span><div className="hero-kicker">{hero.genre} · {hero.tags[0]}</div><h1>{hero.title}</h1><p className="tagline">{hero.tagline}</p><p className="hero-description">{hero.synopsis}</p><div className="hero-meta">{hero.sample ? __ui("概念片单 · 敬请期待") : __ui("{{v0}} 集{{v1}}", { v0: (hero.episodes.length), v1: (hero.complete ? __ui("全") : __ui("已上线")) })}<span>·</span>{hero.tags.at(-1)}</div><div className="hero-actions"><button className="primary" onClick={() => select(hero.id)}><Play size={18} fill="currentColor"/>{hero.episodes.length ? __ui("立即观看") : __ui("了解故事")}</button><button className="secondary" onClick={() => save(hero)}>{library.saved.includes(hero.id) ? <Check size={18}/> : <Bookmark size={18}/>}{__ui("追剧")}</button></div></div>
          <div className="hero-controls"><span><b>{String(featured % shows.length + 1).padStart(2, "0")}</b> / {String(shows.length).padStart(2, "0")}</span><button aria-label={__ui("上一部推荐")} onClick={() => setFeatured(n => (n - 1 + shows.length) % shows.length)}><ChevronLeft/></button><button aria-label={__ui("下一部推荐")} onClick={() => setFeatured(n => (n + 1) % shows.length)}><ChevronRight/></button></div>
          <div className="hero-tabs">{shows.slice(0, 6).map((s, i) => <button key={s.id} aria-label={__ui("推荐 {{v0}}", { v0: (s.title) })} aria-pressed={hero.id === s.id} onClick={() => setFeatured(i)}><span/>{s.title}</button>)}</div>
        </section>}
        {samples && <div className="sample-note"><Sparkles size={15}/><span>{__ui("原创剧场筹备中 · 当前为概念片单，正式成片上线后即可观看。")}</span></div>}
        <div className="category-bar" aria-label={__ui("短剧分类")}>{genres.map(g => <button aria-pressed={genre === g} className={genre === g ? "active" : ""} key={g} onClick={() => setGenre(g)}>{g === "全部" ? __ui("全部题材") : g}</button>)}<span className="catalog-label">{__ui("好故事，不必等。")}</span></div>
        <div className="section-title"><div><span className="eyebrow">{tab === "saved" ? "MY COLLECTION" : tab === "history" ? "CONTINUE WATCHING" : "YOUR NEXT STORY"}</span><h2>{query ? __ui("搜索「{{v0}}」", { v0: (query) }) : tab === "saved" ? __ui("我的追剧") : tab === "history" ? __ui("最近观看") : genre !== "全部" ? __ui("{{v0}}剧场", { v0: (genre) }) : tab === "discover" ? __ui("发现你的下一部好剧") : __ui("现在，入戏")}<span>{__ui("{{v0}} 部", { v0: (visible.length) })}</span></h2></div>{tab === "home" && <button className="text-button" onClick={() => navigate("discover")}>{__ui("探索全部 ")}<ArrowRight size={17}/></button>}</div>
        {(tab === "saved" || tab === "history") && <p className="library-note">{auth.me ? __ui("记录按 Mega X 账号区分，保存在当前浏览器。") : __ui("登录 Mega X 后，在这里留下你的故事足迹。")}</p>}
        {visible.length ? <div className="poster-grid">{visible.map((show, i) => <article className="show-card" key={show.id}><button className="poster-button" onClick={() => select(show.id)} aria-label={__ui("查看{{v0}}", { v0: (show.title) })}><img src={show.poster} alt={__ui("{{v0}}海报", { v0: (show.title) })} loading="lazy"/><span className="poster-badge">{show.sample ? __ui("概念片单") : show.complete ? __ui("已完结") : __ui("连载中")}</span><span className="poster-play"><Play fill="currentColor"/></span><span className="poster-bottom">{show.episodes.length ? __ui("共 {{v0}} 集", { v0: (show.episodes.length) }) : __ui("敬请期待")}<span>{String(i + 1).padStart(2, "0")}</span></span></button><div className="card-heading"><button onClick={() => select(show.id)}>{show.title}</button><button className={library.saved.includes(show.id) ? "is-saved" : ""} aria-label={`${library.saved.includes(show.id) ? __ui("取消追剧") : __ui("追剧")}${show.title}`} aria-pressed={library.saved.includes(show.id)} onClick={() => save(show)}><Bookmark size={18}/></button></div><p>{show.tagline}</p><div className="tags"><span>{show.genre}</span><span>{show.tags.at(-1)}</span></div>{tab === "history" && <small className="resume-label">{__ui("看到第 {{v0}} 集 · 点击继续", { v0: (library.progress[show.id].episode) })}</small>}</article>)}</div>
          : <div className="state"><Search/><h3>{tab === "saved" ? __ui("你的下一部心头好，等你发现") : tab === "history" ? __ui("还没有观看记录") : !shows.length ? __ui("真实成片尚未上架") : __ui("暂时没有找到这部剧")}</h3><p>{!shows.length ? __ui("剧场只展示已上架成片，请稍后再来。") : query ? __ui("试试其他剧名或题材。") : __ui("去剧场逛逛，把喜欢的故事加入追剧。")}</p>{!auth.me && (tab === "saved" || tab === "history") ? <a className="primary" href={loginLink}>{__ui("登录 Mega X")}</a> : <button className="secondary" onClick={() => navigate("discover")}>{__ui("去发现好剧")}</button>}</div>}
        {tab === "home" && !query && <section className="editorial"><div><span className="eyebrow">{__ui("短剧集，大故事。")}</span><h2>{__ui("把一点空闲，")}<br/>{__ui("留给一个好故事。")}</h2><p>{__ui("从第一眼心动，到最后一秒反转。")}<br/>{__ui("在 Mega X，遇见故事的更多可能。")}</p><button className="text-button" onClick={() => { setGenre("悬疑"); setTab("discover"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{__ui("探索悬疑剧场 ")}<ArrowRight size={18}/></button></div><div className="editorial-art" aria-hidden="true"><span>{__ui("故事")}<br/>{__ui("未完待续")}</span><i>{__ui("未完待续")}</i></div></section>}
      </>}
      <footer className="shorts-footer"><a href={localizedHref("/")}>MEGA X</a><p>{__ui("短一点，也可以很入戏。")}</p><div><a href={accountHref(locale, "account")}>{__ui("账号中心")}</a><a href={accountHref(locale, "wallet")}>{__ui("钱包与充值")}</a><a href={localizedHref("/zh/contact/")}>{__ui("联系我们")}</a></div><small>© {new Date().getFullYear()}{__ui(" Mega X · 原创短剧")}</small></footer>
    </main>
    {selected && <Viewer key={selected.id} show={selected} saved={library.saved.includes(selected.id)} progress={library.progress[selected.id]} onSave={() => save(selected)} onClose={() => select(null)} onProgress={(episode, seconds) => persist({ ...library, progress: { ...library.progress, [selected.id]: { episode, seconds, at: Date.now() } } })}/>}
    {selectedId && !selected && loadState === "ready" && <div className="missing-show" role="status">{__ui("这部剧尚未上线或已下架。")}<button onClick={() => select(null)}>{__ui("返回剧场")}</button></div>}
    {notice && <div className="toast" role="status"><Check size={17}/>{notice}</div>}
    <nav className="mobile-nav" aria-label={__ui("移动导航")}>{navigation.map(n => <button key={n.id} aria-current={tab === n.id ? "page" : undefined} onClick={() => navigate(n.id)}><n.icon size={20}/><span>{__ui(n.label)}</span></button>)}</nav>
  </div>;
}

function Viewer({ show, saved, progress, onSave, onClose, onProgress }: { show: Show; saved: boolean; progress?: Library["progress"][string]; onSave: () => void; onClose: () => void; onProgress: (episode: number, seconds: number) => void }) {
  const auth = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [episode, setEpisode] = useState(show.episodes.find(e => e.number === progress?.episode) || show.episodes[0]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const lastSave = useRef(0);
  useEffect(() => { const el = dialog.current!; el.showModal(); const old = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = old; }; }, []);
  const remember = () => { if (episode && video.current && Number.isFinite(video.current.currentTime)) onProgress(episode.number, video.current.currentTime); };
  return <dialog className="viewer" ref={dialog} onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }} aria-labelledby="show-title"><div className="viewer-inner"><button className="viewer-close" autoFocus aria-label={__ui("关闭剧集详情")} onClick={onClose}><X/></button><div className="screen">
      {episode ? <EpisodeGate key={`${auth.me?.user.id || "guest"}-${episode.id}`} episode={episode}><video key={`${episode.number}-${retry}`} ref={video} controls playsInline preload="metadata" poster={show.poster} src={`/v1/shorts/episodes/${episode.id}/media`} onError={() => setError(true)} onPause={remember} onLoadedMetadata={() => { if (video.current && progress?.episode === episode.number && Number.isFinite(video.current.duration)) video.current.currentTime = Math.min(progress.seconds, Math.max(0, video.current.duration - 1)); }} onTimeUpdate={() => { if (Date.now() - lastSave.current > 5000) { lastSave.current = Date.now(); remember(); } }} onEnded={() => { remember(); const next = show.episodes.find(e => e.number === episode.number + 1); if (next) { setEpisode(next); setError(false); } }}/>{error && <div className="play-error" role="alert">{__ui("视频暂时无法播放，请检查网络后重试。")}<button className="secondary" onClick={() => { setError(false); setRetry(n => n + 1); }}>{__ui("重试")}</button></div>}</EpisodeGate>
        : <div className="coming-soon" style={{ backgroundImage: `linear-gradient(0deg,#111114 0%,transparent 100%),url("${show.poster}")` }}><Clapperboard size={38}/><h2>{__ui("好故事，值得期待")}</h2><p>{show.sample ? __ui("这是概念片单展示，尚无可播放的成片。") : __ui("这部剧暂时没有上线的剧集。")}</p><button className="primary" onClick={onSave}>{saved ? __ui("已加入追剧") : __ui("加入追剧")}</button></div>}
    </div><div className="show-detail"><span className="eyebrow">MEGA X ORIGINALS</span><h2 id="show-title">{show.title}</h2><p className="detail-tagline">{show.tagline}</p><div className="tags">{[show.genre, ...show.tags].map((t, i) => <span key={i}>{t}</span>)}</div><p className="synopsis">{show.synopsis}</p><button className="secondary" onClick={onSave}>{saved ? <Check size={17}/> : <Bookmark size={17}/>} {saved ? __ui("已追剧") : __ui("加入追剧")}</button><div className="episode-heading"><h3>{__ui("选集")}</h3><span>{show.episodes.length ? __ui("{{v0}} 集 · {{v1}}", { v0: (show.episodes.length), v1: (show.complete ? __ui("已完结") : __ui("连载中")) }) : __ui("待上线")}</span></div><div className="episode-grid">{show.episodes.map(e => <button className={e.number === episode?.number ? "active" : ""} key={e.number} title={e.title} aria-label={__ui("播放第 {{v0}} 集 {{v1}}", { v0: (e.number), v1: (e.title) })} aria-pressed={e.number === episode?.number} onClick={() => { remember(); setEpisode(e); setError(false); }}>{e.number}</button>)}</div>{episode && <p className="library-note">{__ui("第 {{v0}} 集 · {{v1}}", { v0: (episode.number), v1: (episode.title) })}</p>}<div className="detail-account"><Wallet size={18}/><div><strong>{__ui("一个 Mega X 账号，畅享全站")}</strong><a href={accountHref(locale, "wallet")}>{__ui("前往现有钱包与充值中心 ")}<ArrowRight size={14}/></a></div></div></div></div></dialog>;
}

type Access = { unlocked: boolean; priceFen: number; quote: string; pending: boolean };
function EpisodeGate({ episode, children }: { episode: Episode; children: React.ReactNode }) {
  const auth = useAuth();
  const [access, setAccess] = useState<Access | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    if (auth.me) api.get<Access>(`/v1/shorts/episodes/${episode.id}/access`)
      .then(v => { if (alive) { setAccess(v); setMessage(""); } })
      .catch(() => { if (alive) setMessage(__ui("暂时无法确认观看权限，请重试。")); });
    return () => { alive = false; };
  }, [episode.id, auth.me?.user.id, reload]);
  async function buy() {
    if (!access || busy) return;
    setBusy(true); setMessage("");
    try {
      await api.post(`/v1/shorts/episodes/${episode.id}/unlock`, { quote: access.quote });
      setAccess(await api.get<Access>(`/v1/shorts/episodes/${episode.id}/access`));
      window.dispatchEvent(new Event("shorts-purchased"));
    } catch (e) {
      const code = e instanceof ApiError ? (e.body as { detail?: string })?.detail : "";
      const messages: Record<string, string> = {
        insufficient_balance: __ui("点数不足，请先前往 Mega X 钱包充值。"),
        wallet_debit_not_configured: __ui("付费观看尚未开通，请稍后再试。"),
        wallet_outcome_pending: __ui("扣点结果正在确认。重新确认将使用原订单，不会重复扣点。"),
        price_changed: __ui("本集价格已调整，请刷新价格后确认。"),
        creator_purchase_forbidden: __ui("请在创作工作台预览自己的作品。"),
        episode_unavailable: __ui("本集已下架，暂时无法购买。"),
      };
      setMessage(messages[code || ""] || __ui("暂时无法完成解锁，请重新确认订单状态。"));
      if (code === "price_changed") setReload(n => n + 1);
    } finally { setBusy(false); }
  }
  if (auth.me && access?.unlocked) return <>{children}</>;
  return <div className="coming-soon"><Wallet size={38}/><h2>{__ui("第 {{v0}} 集", { v0: (episode.number) })}</h2>
    {!auth.me ? <><p>{__ui("使用 Mega X 账号登录后观看，已解锁剧集可重复观看。")}</p><a className="primary" href={accountHref(locale, "login")}>{__ui("登录 Mega X")}</a></>
      : <><p>{access ? __ui("{{v0}} 点解锁本集 · 重复观看不扣点", { v0: ((access.priceFen / 100).toFixed(2)) }) : __ui("正在确认观看权限…")}</p>
      {access && <button className="primary" disabled={busy} onClick={() => void buy()}>{busy ? __ui("确认中…") : access.pending ? __ui("确认原订单") : __ui("支付 {{v0}} 点并解锁", { v0: ((access.priceFen / 100).toFixed(2)) })}</button>}
      <a className="secondary" href={accountHref(locale, "wallet")}>{__ui("前往钱包充值")}</a></>}
    {message && <><p role="alert">{message}</p><button className="secondary" onClick={() => setReload(n => n + 1)}>{__ui("刷新状态")}</button></>}
  </div>;
}

const view = new URLSearchParams(location.search).get("view");
createRoot(document.getElementById("shorts")!).render(<AuthProvider>{view === "admin" ? <PlatformAdmin/> : view === "creator" ? <Creator/> : <App/>}</AuthProvider>);
