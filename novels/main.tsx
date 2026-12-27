import "../i18n/layout.css";
import { LanguageMenu } from "../i18n/LanguageMenu";
import { locale, localizedHref } from "../i18n/runtime";
import { ui as __ui } from "../i18n/runtime";
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BookOpen, Bookmark, ChevronLeft, ChevronRight, Search, Wallet, X, ArrowUpRight, Library } from 'lucide-react';
import { AuthProvider, useAuth } from '../console/src/lib/auth';
import { api, ApiError, type Wallet as WalletData } from '../console/src/lib/api';
import { accountHref } from '../account/links';
import { errorMessage } from './errors';
import { Creator } from './studio';
import './novels.css';

export type Book = { id: string; title: string; cover?: string; author: string; genre: string; synopsis: string; chapters: number; words: number; complete: boolean; published: boolean; revision: number; saved?: boolean; lastChapter?: number };
type Chapter = { id: string; number: number; title: string; priceFen: number; quote: string };
type Detail = Book & { contents: Chapter[]; paymentsReady: boolean };
type Access = { unlocked: boolean; pending: boolean; text: string | null; priceFen: number; quote: string; title: string; number: number };
const money = (fen: number) => `¥${(fen / 100).toFixed(2)}`;
function route() { return new URLSearchParams(location.hash.slice(1)); }
export function openBook(id: string, chapter = 1) { location.hash = new URLSearchParams({ book: id, chapter: String(chapter) }).toString(); }

function App() {
  const auth = useAuth();
  const [selection, setSelection] = useState(route);
  const [books, setBooks] = useState<Book[]>([]);
  const [shelf, setShelf] = useState<Book[]>([]);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('全部');
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [access, setAccess] = useState<Access | null>(null);
  const [reading, setReading] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [font, setFont] = useState(20);
  const [paper, setPaper] = useState(true);
  const bookId = selection.get('book') || '';
  const chapter = Math.max(1, Math.min(20, Number(selection.get('chapter')) || 1));
  const studio = selection.get('view') === 'creator';
  const user = auth.me?.user.id || '';
  useEffect(() => { const change = () => { setSelection(route()); setError(''); setConfirm(false); window.scrollTo({top:0,behavior:'instant'}); }; window.addEventListener('hashchange', change); return () => window.removeEventListener('hashchange', change); }, []);
  useEffect(() => { let alive = true; setLoading(true); api.get<Book[]>('/v1/novels/catalog').then(x => { if (alive) setBooks(x); }).catch(e => { if (alive) setError(errorMessage(e)); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [refresh]);
  useEffect(() => {
    let alive = true; setShelf([]); setWallet(null); if (!user) return;
    const load = () => {
      api.get<Book[]>('/v1/novels/library').then(x => { if (alive) setShelf(x); }).catch(e => { if (alive) setError(errorMessage(e)); });
      api.get<WalletData>('/v1/me/wallet').then(x => { if (alive) setWallet(x); }).catch(() => { if (alive) setWallet({ status: 'unavailable' }); });
    };
    load(); window.addEventListener('focus', load); return () => { alive = false; window.removeEventListener('focus', load); };
  }, [user, refresh]);
  useEffect(() => {
    let alive = true; setDetail(null); setAccess(null); setReading(false);
    if (!bookId || !user) return;
    setReading(true);
    (async () => {
      const d = await api.get<Detail>(`/v1/novels/books/${encodeURIComponent(bookId)}`);
      const a = await api.get<Access>(`/v1/novels/chapters/${encodeURIComponent(bookId)}-${chapter}`);
      if (!alive) return;
      setDetail(d); setAccess(a);
      if (a.unlocked) { await api.post(`/v1/novels/library/${bookId}`, { chapter }); if (alive) setShelf(await api.get<Book[]>('/v1/novels/library')); }
    })().catch(e => { if (alive) setError(errorMessage(e)); }).finally(() => { if (alive) setReading(false); });
    return () => { alive = false; };
  }, [bookId, chapter, user, refresh]);
  async function save(book: Book) {
    if (!user) { location.href = accountHref(locale, 'login'); return; }
    setBusy(true);
    try { await api.post(`/v1/novels/library/${book.id}`, { saved: !shelf.find(b => b.id === book.id)?.saved }); setShelf(await api.get<Book[]>('/v1/novels/library')); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }
  async function purchase() {
    if (!access || !detail) return;
    setBusy(true); setError('');
    try { await api.post(`/v1/novels/chapters/${bookId}-${chapter}/unlock`, { quote: access.quote }); setConfirm(false); setRefresh(x => x+1); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }
  const visible = (tab === 'all' ? books : shelf.filter(b => tab === 'shelf' ? b.saved : b.lastChapter)).filter(b => (genre === '全部' || b.genre === genre) && `${b.title} ${b.author} ${b.synopsis}`.includes(query.trim()));
  const featured = books[featuredIndex % Math.max(books.length, 1)];
  function browse(next: string) { location.hash = ''; setTab(next); requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('book-list')?.scrollIntoView({behavior:'smooth'}))); }
  return <div className="novels-app">
    <header className="site-head"><a className="brand" href={localizedHref("/zh/")} aria-label={__ui("Mega X 首页")}><span className="novel-mark"><BookOpen size={21}/></span><strong>MEGA<span>X</span></strong><i/>{__ui("小说")}</a><nav aria-label={__ui("小说导航")}><a href="#" aria-current={!studio && !bookId && tab === 'all' ? 'page' : undefined} onClick={()=>{setTab('all');window.scrollTo({top:0,behavior:'instant'});}}>{__ui("发现故事")}</a><button aria-current={!studio && !bookId && tab === 'shelf' ? 'page' : undefined} onClick={() => browse('shelf')}>{__ui("我的书架")}</button><a href="#view=creator">{__ui("创作者中心")}</a><a href={localizedHref("/console/")}>{__ui("工作台 ")}<ArrowUpRight size={13}/></a></nav><div className="account"><a className="balance" href={accountHref(locale, user ? 'wallet' : 'login')}><Wallet size={16}/>{wallet?.status === 'ready' ? `¥${wallet.balance_cny}` : __ui("钱包 / 充值")}</a><a href={accountHref(locale, user ? 'account' : 'login')}>{auth.loading ? __ui("连接账号…") : auth.me?.user.display_name || (user ? __ui("我的账号") : __ui("登录 / 注册"))}</a></div><LanguageMenu/></header>
    {error && <div className="notice" role="alert">{error}<button aria-label={__ui("关闭提示")} onClick={() => setError('')}><X size={16}/></button></div>}
    {studio ? (user ? <Creator onError={setError} onPublished={() => setRefresh(x => x+1)}/> : <Gate loading={auth.loading}/>) : bookId ? (!user ? <Gate loading={auth.loading}/> : <main className="reader-layout">
      <aside className="contents"><a href="#" className="back"><ChevronLeft size={16}/>{__ui("返回书库")}</a>{detail?.cover && <img className="reader-cover" src={detail.cover} alt={__ui("{{v0}} 封面", { v0: (detail.title) })}/>}<p className="eyebrow">{__ui("正在阅读")}</p><h2>{detail?.title || __ui("加载作品…")}</h2><p>{detail?.author}</p><button className="secondary" disabled={!detail || busy} onClick={() => detail && save(detail)}><Bookmark size={15}/>{shelf.find(b => b.id === bookId)?.saved ? __ui("已加入书架") : __ui("加入书架")}</button><h3>{__ui("全部章节 ")}<small>{detail?.contents.length || 0}</small></h3><nav aria-label={__ui("章节目录")}>{detail?.contents.map(c => <button className={chapter === c.number ? 'selected' : ''} key={c.id} onClick={() => openBook(bookId, c.number)}><span>{__ui("第{{v0}}章 · {{v1}}", { v0: (c.number), v1: (c.title) })}</span><small>{c.priceFen ? money(c.priceFen) : __ui("免费")}</small></button>)}</nav></aside>
      <section className={`reading-area ${paper ? 'paper' : ''}`} aria-label={__ui("小说正文")}><div className="reader-tools"><button aria-label={__ui("缩小字号")} disabled={font <= 16} onClick={() => setFont(x => x-2)}>A−</button><span>{font}</span><button aria-label={__ui("放大字号")} disabled={font >= 28} onClick={() => setFont(x => x+2)}>A＋</button><button onClick={() => setPaper(x => !x)}>{paper ? __ui("深色阅读") : __ui("纸色阅读")}</button></div>
        {reading ? <div className="empty">{__ui("正在载入章节…")}</div> : access ? <><p className="chapter-label">{__ui("第 {{v0}} 章", {v0: chapter})}</p><h1>{access.title}</h1>{access.unlocked ? <><article dir="auto" style={{fontSize: font}}>{access.text?.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</article><div className="chapter-pager"><button disabled={chapter === 1} onClick={() => openBook(bookId, chapter-1)}><ChevronLeft size={16}/>{__ui("上一章")}</button><span>{chapter} / {detail?.contents.length}</span><button disabled={chapter >= (detail?.contents.length || 0)} onClick={() => openBook(bookId, chapter+1)}>{__ui("下一章")}<ChevronRight size={16}/></button></div></> : <div className="paywall"><BookOpen size={34}/><h2>{__ui("好故事，继续读下去")}</h2><p>{__ui("解锁第 {{v0}} 章，购买后可重复阅读。", { v0: (chapter) })}</p><strong>{money(access.priceFen)}</strong><button className="primary" onClick={() => setConfirm(true)}>{access.pending ? __ui("查看待确认订单") : __ui("解锁本章")}</button><a href={accountHref(locale, 'wallet')}>{__ui("余额不足？前往充值 ")}<ArrowUpRight size={14}/></a>{!detail?.paymentsReady && <small>{__ui("支付通道接入中，暂不产生扣款。")}</small>}</div>}</> : <div className="empty">{error ? __ui("暂时无法打开这本书。") : __ui("正在载入…")}<a href="#">{__ui("返回书库")}</a></div>}
      </section></main>) : <main className="library-page">
      <section className="story-hero" aria-label={__ui("编辑精选")}><img className="story-scenery" src="/novel-covers/reading-world-r39.png" alt="" fetchPriority="high"/><div className="story-shade"/><div className="story-intro"><p className="eyebrow"><span className="live-dot"/> MEGA X ORIGINALS <i/>{__ui(" 原创小说书城")}</p><p className="story-kicker">{__ui("编辑精选 · ")}{featured?.genre || __ui("想象无界")}</p><h1>{featured?.title || __ui("每一页，都是新世界。")}</h1><p className="story-description">{featured?.synopsis || __ui("让文字带你越过现实的边界，进入另一个值得停留的世界。")}</p>{featured&&<p className="story-facts"><span>{featured.author}</span><i/>{featured.complete?__ui("已完结"):__ui("连载中")}{__ui(" · 共 ")}{featured.chapters}{__ui(" 章")}</p>}<div className="story-actions">{featured&&<button className="primary" onClick={()=>openBook(featured.id)}><BookOpen size={17}/>{__ui("开始阅读")}</button>}<button className="secondary" onClick={()=>document.getElementById('book-list')?.scrollIntoView({behavior:'smooth'})}>{__ui("探索书库 ")}<ArrowUpRight size={16}/></button></div><p className="story-footnote">{__ui("一个 Mega X 账号 · 收藏你的世界，继续你的故事")}</p></div>{featured?.cover&&<button className="spotlight-cover" onClick={()=>openBook(featured.id)} aria-label={__ui("阅读 {{v0}}", { v0: (featured.title) })}><img src={featured.cover} alt={__ui("{{v0}} 封面", { v0: (featured.title) })}/><span>{__ui("本期精选 ")}<ArrowUpRight size={13}/></span></button>}<div className="story-switcher"><span className="edition-label">{__ui("本期书单 ")}<b>{String(featuredIndex%Math.max(books.length,1)+1).padStart(2,'0')}</b> / {String(books.length).padStart(2,'0')}</span><div className="edition-tabs">{books.map((b,i)=><button key={b.id} aria-label={__ui("推荐 {{v0}}", { v0: (b.title) })} aria-pressed={featured?.id===b.id} onClick={()=>setFeaturedIndex(i)}><span>{String(i+1).padStart(2,'0')}</span>{b.title}</button>)}</div><div className="edition-arrows"><button aria-label={__ui("上一部推荐")} disabled={books.length<2} onClick={()=>setFeaturedIndex(i=>(i-1+books.length)%books.length)}><ChevronLeft size={17}/></button><button aria-label={__ui("下一部推荐")} disabled={books.length<2} onClick={()=>setFeaturedIndex(i=>(i+1)%books.length)}><ChevronRight size={17}/></button></div></div></section>
      <div className="reading-ribbon"><div><BookOpen size={20}/><span><strong>{__ui("好故事，值得慢慢读")}</strong><small>{__ui("在文字里，遇见另一个世界")}</small></span></div><button onClick={()=>browse('shelf')}><Bookmark size={18}/><span>{__ui("我的书架")}<small>{__ui("收藏你喜欢的作品")}</small></span><ChevronRight size={14}/></button><button onClick={()=>browse('history')}><Library size={18}/><span>{__ui("继续阅读")}<small>{__ui("接着上次的故事")}</small></span><ChevronRight size={14}/></button><a href="#view=creator"><ArrowUpRight size={18}/><span>{__ui("创作者中心")}<small>{__ui("让你的故事被看见")}</small></span></a></div>
      <section id="book-list"><div className="section-heading"><div><p className="eyebrow">{__ui("发现下一个世界")}</p><h2>{tab === 'all' ? __ui("下一本，入迷之作") : tab === 'shelf' ? __ui("我的书架") : __ui("继续阅读")}</h2></div><label className="search"><Search size={17}/><input aria-label={__ui("搜索小说")} placeholder={__ui("搜索书名、作者、故事")} value={query} onChange={e => setQuery(e.target.value)}/></label></div><div className="filters"><div className="tabs" role="tablist">{[['all',__ui("全部作品")],['shelf',__ui("我的书架")],['history',__ui("最近阅读")]].map(([key,label]) => <button role="tab" aria-selected={tab===key} key={key} onClick={() => setTab(key)}>{label}</button>)}</div><select aria-label={__ui("小说分类")} value={genre} onChange={e => setGenre(e.target.value)}><option>{__ui("全部")}</option>{[...new Set(books.map(b=>b.genre))].map(g => <option key={g}>{g === "全部" ? __ui("全部") : g}</option>)}</select></div>
        {loading ? <div className="empty">{__ui("正在整理书库…")}</div> : tab !== 'all' && !user ? <Gate loading={auth.loading}/> : !visible.length ? <div className="empty"><Library size={30}/><h3>{query ? __ui("没有找到匹配的故事") : tab === 'all' ? __ui("好故事，正在路上") : __ui("这里将保存你的阅读旅程")}</h3><p>{tab === 'all' ? __ui("创作者发布定稿章节后，作品就会出现在这里。") : __ui("打开一本书，或将喜欢的作品加入书架。")}</p>{tab === 'all' && <a href="#view=creator">{__ui("前往创作者中心 →")}</a>}</div> : <div className="book-grid">{visible.map((b,i) => <article className="book-card" key={b.id}><span className="book-number">{String(i+1).padStart(2,'0')}</span><button className={`mini-cover tone-${i%3} ${b.cover ? "illustrated" : ""}`} onClick={() => openBook(b.id, b.lastChapter || 1)} disabled={!b.published}>{b.cover ? <img src={b.cover} alt={__ui("{{v0}} 封面", { v0: (b.title) })} loading="lazy"/> : <><span>{b.genre}</span><h3>{b.title}</h3><small>MEGA X · ORIGINAL</small></>}</button><div className="book-info"><p className="tag">{b.genre} · {b.complete ? __ui("已完结") : __ui("连载中")} · {b.chapters}{__ui(" 章")}</p><button className="book-title" onClick={() => openBook(b.id,b.lastChapter||1)} disabled={!b.published}>{b.title}</button><p>{__ui("{{v0}} 著", { v0: (b.author) })}</p><p className="synopsis">{b.synopsis}</p><div className="card-actions"><button onClick={() => openBook(b.id,b.lastChapter||1)} disabled={!b.published}>{!b.published ? __ui("已下架") : b.lastChapter ? __ui("继续第 {{v0}} 章", { v0: (b.lastChapter) }) : __ui("开始阅读")} <ArrowUpRight size={14}/></button><button aria-label={__ui("收藏 {{v0}}", { v0: (b.title) })} disabled={busy || !b.published} onClick={() => save(b)}><Bookmark size={17} fill={shelf.find(x=>x.id===b.id)?.saved ? 'currentColor' : 'none'}/></button></div></div></article>)}</div>}
      </section><section className="creator-banner"><BookOpen size={30}/><div><h2>{__ui("让你的世界，被更多人读到。")}</h2><p>{__ui("将小说创作部的定稿章节发布到 Mega X 小说。")}</p></div><a href="#view=creator" className="secondary">{__ui("发布作品 ")}<ArrowUpRight size={16}/></a></section>
    </main>}
    <footer>MEGA X <span>{__ui("想象，值得被阅读。")}</span><a href={accountHref(locale,'account')}>{__ui("统一账号")}</a><a href={accountHref(locale,'wallet')}>{__ui("钱包与充值")}</a></footer>
    {confirm && access && <div className="modal-shade"><section role="dialog" aria-modal="true" aria-labelledby="buy-title" className="purchase-dialog"><button className="close" aria-label={__ui("关闭购买确认")} disabled={busy} onClick={()=>setConfirm(false)}><X/></button><p className="eyebrow">MEGA X WALLET</p><h2 id="buy-title">{__ui("确认解锁本章")}</h2><p>{__ui("{{v0}} · 第 {{v1}} 章", { v0: (detail?.title), v1: (chapter) })}</p><h3>{access.title}</h3><dl><dt>{__ui("章节价格")}</dt><dd>{money(access.priceFen)}</dd><dt>{__ui("Mega X 余额")}</dt><dd>{wallet?.status==='ready' ? `¥${wallet.balance_cny}` : __ui("暂不可用")}</dd></dl><p className="payment-note">{detail?.paymentsReady ? __ui("使用当前 Mega X 账号余额支付。已购章节重复阅读不再收费。") : __ui("支付通道接入中。本次不会扣款，也不会解锁付费正文。")}</p>{error && <p role="alert">{error}</p>}<button className="primary" disabled={busy || !detail?.paymentsReady} onClick={purchase}>{busy ? __ui("确认支付结果…") : detail?.paymentsReady ? __ui("确认支付 {{v0}}", { v0: (money(access.priceFen)) }) : __ui("支付通道接入中")}</button><a href={accountHref(locale,'wallet')}>{__ui("前往 Mega X 充值中心 →")}</a></section></div>}
  </div>;
}
function Gate({loading}: {loading: boolean}) { return <div className="empty"><BookOpen size={32}/><h2>{loading ? __ui("正在连接 Mega X 账号…") : __ui("用 Mega X 账号继续阅读")}</h2><p>{__ui("书架、购买权益与阅读记录跟随你的账号。")}</p>{!loading && <a className="primary" href={accountHref(locale,'login')}>{__ui("登录 / 注册")}</a>}</div>; }
createRoot(document.getElementById('root')!).render(<AuthProvider><App/></AuthProvider>);

document.title = __ui("小说 · Mega X");
