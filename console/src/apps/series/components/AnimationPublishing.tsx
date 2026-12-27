import { locale, ui as __ui } from "../../../../../i18n/runtime";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Clapperboard, ExternalLink, RefreshCw, Wallet } from "lucide-react";
import { api, ApiError } from "../../../lib/api";

type Project = { id: string; title: string; tenant: string; department: string; project: string; revision: string;
  published: boolean; requestedPublished: boolean; platformBlocked?: boolean; platformNote?: string;
  creatorBps: number; genre: string; synopsis: string; tagline: string; poster: string; posters: string[];
  tags: string[]; complete: boolean; episodes: { number: number; priceFen: number | null }[]; error?: string };
type Earnings = { earnedUnits: number; platformUnits: number; grossFen: number; orderCount: number; hasMore: boolean;
  orders: { id: string; showTitle?: string; episodeTitle?: string; priceFen: number; creatorBps: number; creatorUnits: number; platformUnits: number; createdAt: string }[] };
const button = "inline-flex items-center justify-center gap-2 rounded-md border border-border-solid px-3 py-2 text-xs transition hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40";
const primary = `${button} border-primary bg-primary text-bg hover:bg-primary/90`;
const field = "mt-2 w-full rounded-md border border-border-solid bg-bg px-3 py-2 text-sm text-heading outline-none focus:border-primary";
const box = "rounded-lg border border-border-solid bg-surface/50 p-5";
const points = (value: number, divisor = 1000000) => (value / divisor).toLocaleString(locale, { maximumFractionDigits: 6 });
function message(error: unknown) {
  const code = error instanceof ApiError ? (error.body as { detail?: string })?.detail : "";
  return ({ project_changed: __ui("作品已更新，请刷新后重新审核。"), sync_busy: __ui("作品正在同步，请稍后重试。"),
    platform_blocked: __ui("作品已被平台下架，请联系平台处理。"), project_not_found: __ui("当前公司没有这部动画的管理权限。"),
    publication_invalid: __ui("上架未通过：请检查封面、简介、连续集数、定价，以及动画成片和依赖的定稿状态。") } as Record<string, string>)[code || ""] || __ui("操作未完成，请稍后重试。");
}

export function AnimationPublishing({ tenant, companyName, projectId }: { tenant: string; companyName: string; projectId: string }) {
  const query = new URLSearchParams({ tenant, department: "dept-cinematic" }).toString();
  const [tab, setTab] = useState<"works" | "earnings">("works");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, setSelected] = useState("");
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true; setLoading(true); setError("");
    Promise.all([
      api.get<{ projects: Project[]; paymentsReady: boolean }>(`/v1/shorts/creator/projects?${query}`),
      api.get<Earnings>(`/v1/shorts/earnings?${query}&offset=${offset}&limit=50`),
    ]).then(([data, money]) => {
      if (!live) return;
      setProjects(data.projects); setReady(data.paymentsReady); setEarnings(money);
      setSelected(id => data.projects.some(p => p.id === id) ? id : data.projects.find(p => p.project === projectId)?.id || data.projects[0]?.id || "");
    }).catch(e => { if (live) setError(message(e)); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [query, projectId, reload, offset]);
  const project = projects.find(p => p.id === selected);
  return <section aria-label={__ui("动画发行与收益工作台")} className="flex min-h-0 flex-1 flex-col bg-bg text-body">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-solid p-5"><div className="flex items-center gap-3"><span className="rounded-lg border border-primary/20 bg-primary/10 p-2 text-primary"><Clapperboard size={20}/></span><div><h2 className="text-sm font-semibold text-heading">{__ui("动画发行与收益")}</h2><p className="mt-1 text-xs text-muted">{__ui("{{v0}} · 动画部 · 定稿审核、上架与分账管理", { v0: (companyName) })}</p></div></div><button className={button} disabled={busy || loading} onClick={() => setReload(n => n + 1)}><RefreshCw size={13}/>{__ui("刷新")}</button></header>
    <div role="tablist" aria-label={__ui("动画发行管理")} className="flex gap-6 border-b border-border-solid px-5">{([['works', __ui("作品发行"), Clapperboard], ['earnings', __ui("分账收益"), Wallet]] as const).map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={tab === id} disabled={busy} onClick={() => setTab(id)} className={`flex items-center gap-2 border-b-2 py-3 text-xs ${tab === id ? "border-primary text-primary" : "border-transparent text-muted"}`}><Icon size={14}/>{label}</button>)}</div>
    {error && <p role="alert" className="m-5 rounded-md border border-fusion/30 bg-fusion/10 p-3 text-sm text-fusion">{error}</p>}
    {notice && <p role="status" className="mx-5 mt-4 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm">{notice}</p>}
    {loading ? <p role="status" className="p-6 text-sm text-muted">{__ui("正在读取本公司动画作品与收益…")}</p> : <><div className="flex min-h-0 flex-1 flex-col overflow-auto md:flex-row" style={{ display: tab === "works" ? undefined : "none" }}>
      <aside aria-label={__ui("动画作品")} className="shrink-0 border-b border-border-solid p-3 md:w-52 md:overflow-y-auto md:border-b-0 md:border-r xl:w-64"><div className="mb-4 flex justify-between px-2 text-xs text-muted"><span>{__ui("动画作品")}</span><span>{__ui("{{v0}} 部", { v0: (projects.length) })}</span></div>{projects.map(p => <button key={p.id} disabled={busy} aria-pressed={p.id === selected} onClick={() => { setSelected(p.id); setNotice(""); }} className={`mb-1 w-full rounded-md border p-3 text-start text-sm ${p.id === selected ? "border-primary/30 bg-primary/10 text-heading" : "border-transparent hover:bg-surface-2"}`}><span className="block break-words font-medium">{p.title}</span><span className="mt-2 block text-[11px] text-muted">{p.error ? __ui("数据待检查") : __ui("{{v0}} 集定稿成片 · {{v1}}", { v0: (p.episodes.length), v1: (p.published ? __ui("已上架") : __ui("未上架")) })}</span></button>)}{!projects.length && <p className="p-2 text-xs leading-6 text-muted">{__ui("还没有动画项目。先在动画创作中创建作品，定稿后回到这里发行。")}</p>}</aside>
      <div className="min-w-0 flex-1 overflow-y-auto p-5"><div className="mx-auto max-w-4xl space-y-5">{!ready && <p className="rounded-md border border-border-solid bg-surface p-3 text-xs leading-6 text-muted">{__ui("支付通道接入期间，付费集保持锁定；免费集可正常播放。可以先保存发行资料和定价。")}</p>}{project ? project.error ? <p role="alert">{project.error}</p> : <PublicationForm key={project.id + project.revision} project={project} query={query} onBusy={setBusy} updated={p => { setProjects(items => items.map(item => item.id === p.id ? p : item)); setNotice(p.published ? __ui("动画已上架，观众端将展示最新发行内容。") : __ui("发行信息已保存，作品未上架。")); }}/> : <p className="py-12 text-center text-sm text-muted">{__ui("选择动画作品，开始发行审核。")}</p>}</div></div>
    </div>{earnings && <div className="min-h-0 flex-1 space-y-5 overflow-auto p-5" style={{ display: tab === "earnings" ? undefined : "none" }}><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[["累计分账收益", points(earnings.earnedUnits) + " " + __ui("点")], ["成功解锁订单", earnings.orderCount + " " + __ui("笔")], ["作品消费总额", points(earnings.grossFen, 100) + " " + __ui("点")], ["平台分成", points(earnings.platformUnits) + " " + __ui("点")]].map(([label, value]) => <div key={label} className={box}><p className="text-xs text-muted">{__ui(String(label))}</p><strong className="mt-3 block text-xl text-heading">{value}</strong></div>)}</div><div className={box}><h3 className="text-sm font-medium text-heading">{__ui("动画分账明细")}</h3><p className="my-3 text-xs leading-6 text-muted">{__ui("仅统计本公司动画部已成功扣款的订单。免费播放不产生收益，历史订单沿用购买时的分成比例。收益记录不代表已提现。")}</p>{earnings.orders.length ? <div className="overflow-x-auto"><table className="w-full text-start text-xs"><thead><tr>{["作品 / 集数", "时间", "消费点数", "创作者比例", "分账收益", "平台分成"].map(h => <th key={h} className="whitespace-nowrap border-b border-border-solid p-2 text-muted">{__ui(h)}</th>)}</tr></thead><tbody>{earnings.orders.map(o => <tr key={o.id}><td className="p-2">{o.showTitle}<span className="block text-muted">{o.episodeTitle}</span></td><td className="p-2">{new Date(o.createdAt).toLocaleString(locale)}</td><td className="p-2">{points(o.priceFen, 100)}</td><td className="p-2">{o.creatorBps / 100}%</td><td className="p-2">{points(o.creatorUnits)}</td><td className="p-2">{points(o.platformUnits)}</td></tr>)}</tbody></table></div> : <p className="py-10 text-center text-sm text-muted">{__ui("暂无动画分账记录")}</p>}<div className="mt-4 flex items-center justify-between"><button className={button} disabled={!offset} onClick={() => setOffset(n => n - 50)}>{__ui("上一页")}</button><span className="text-xs text-muted">{__ui("第 {{v0}} 页", {v0: offset / 50 + 1})}</span><button className={button} disabled={!earnings.hasMore} onClick={() => setOffset(n => n + 50)}>{__ui("下一页")}</button></div></div></div>}</>}
  </section>;
}

function PublicationForm({ project: p, query, updated, onBusy }: { project: Project; query: string; updated: (p: Project) => void; onBusy: (v: boolean) => void }) {
  const [genre, setGenre] = useState(p.genre);
  const [tagline, setTagline] = useState(p.tagline);
  const [synopsis, setSynopsis] = useState(p.synopsis);
  const [poster, setPoster] = useState(p.poster || p.posters[0] || "");
  const [tags, setTags] = useState(p.tags.join("，"));
  const [complete, setComplete] = useState(p.complete);
  const [prices, setPrices] = useState<Record<number, string>>(Object.fromEntries(p.episodes.map(e => [e.number, e.priceFen === null ? "0.00" : (e.priceFen / 100).toFixed(2)])));
  const [confirmed, setConfirmed] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const validPrices = p.episodes.every(e => /^(?:0|[1-9]\d{0,4})(?:\.\d{1,2})?$/.test(prices[e.number] || "") && Number(prices[e.number]) <= 10000);
  async function save(event: FormEvent, published: boolean) {
    event.preventDefault(); setError("");
    if (!validPrices) { setError(__ui("价格须为 0–10000 点，最多两位小数。")); return; }
    if (published && !confirmed) return;
    setBusy(true); onBusy(true);
    try { updated(await api.post<Project>(`/v1/shorts/creator/projects/${p.id}/publication?${query}`, {
      revision: p.revision, published, genre: genre.trim(), tagline: tagline.trim(), synopsis: synopsis.trim(), poster,
      tags: tags.split(/[,，]/).map(t => t.trim()).filter(Boolean), complete,
      prices_fen: Object.fromEntries(p.episodes.map(e => [e.number, Math.round(Number(prices[e.number]) * 100)])),
    })); setConfirmed(false); } catch (e) { setError(message(e)); } finally { setBusy(false); onBusy(false); }
  }
  async function unpublish() {
    setBusy(true); onBusy(true); setError("");
    try { updated(await api.post<Project>(`/v1/shorts/creator/projects/${p.id}/unpublish?${query}`, { revision: p.revision })); }
    catch (e) { setError(message(e)); } finally { setBusy(false); onBusy(false); }
  }
  return <form onSubmit={event => void save(event, true)} className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="mb-2 text-xs text-primary">{p.published ? __ui("已上架") : __ui("待发行")} · {p.episodes.length}{__ui(" 集定稿成片")}</p><h3 className="text-lg font-semibold text-heading">{p.title}</h3></div>{p.published && <a className={button} href={`/zh/shorts/#show=${p.id}`} target="_blank" rel="noreferrer">{__ui("查看观众端")}<ExternalLink size={13}/></a>}</div>
    {error && <p role="alert" className="text-sm text-fusion">{error}</p>}
    {p.platformBlocked && <p role="alert" className="text-sm text-fusion">{__ui("平台已下架：")}{p.platformNote || __ui("请联系平台处理。")}</p>}
    {!p.episodes.length && <p className="rounded-md border border-border-solid p-3 text-xs leading-6 text-muted">{__ui("尚无定稿动画成片。可先保存发行资料，完成动画剪辑并定稿后再审核上架。")}</p>}
    {!p.published && p.requestedPublished && <p className="text-xs text-fusion">{__ui("作品未通过最新同步校验，请检查动画成片与依赖的定稿状态。")}</p>}
    <fieldset disabled={busy} className="space-y-5">
      <div className={`${box} space-y-4`} onChange={() => setConfirmed(false)}><h4 className="text-sm font-medium text-heading">{__ui("发行资料")}</h4><div className="grid gap-4 lg:grid-cols-2"><label className="text-xs text-muted">{__ui("题材")}<input aria-label={__ui("动画题材")} className={field} maxLength={40} value={genre} onChange={e => setGenre(e.target.value)}/></label><label className="text-xs text-muted">{__ui("一句话介绍")}<input aria-label={__ui("动画一句话介绍")} className={field} maxLength={120} value={tagline} onChange={e => setTagline(e.target.value)}/></label></div><label className="block text-xs text-muted">{__ui("作品简介")}<textarea aria-label={__ui("动画作品简介")} className={`${field} leading-7`} rows={4} maxLength={2000} value={synopsis} onChange={e => setSynopsis(e.target.value)}/></label><label className="block text-xs text-muted">{__ui("标签（逗号分隔，最多 10 个）")}<input aria-label={__ui("动画标签")} className={field} value={tags} onChange={e => setTags(e.target.value)}/></label><label className="block text-xs text-muted">{__ui("正式封面")}<select aria-label={__ui("动画正式封面")} className={field} value={poster} onChange={e => setPoster(e.target.value)}><option value="">{__ui("选择本作品已生成的图片")}</option>{p.posters.map(path => <option key={path} value={path}>{path}</option>)}</select></label>{poster && <img alt={__ui("动画封面预览")} className="max-h-64 max-w-full rounded-md border border-border-solid" src={`/v1/shorts/creator/projects/${p.id}/poster?${query}&file=${encodeURIComponent(poster)}`}/>}<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={complete} onChange={e => setComplete(e.target.checked)}/>{__ui("动画已完结")}</label></div>
      <div className={box} onChange={() => setConfirmed(false)}><h4 className="text-sm font-medium text-heading">{__ui("逐集定价")}</h4><p className="my-3 text-xs leading-6 text-muted">{__ui("使用 Mega X 账号和点数。0 点为免费，同一账号已购内容重复观看不再扣点。修改定价只影响新订单。")}</p>{p.episodes.map(e => <label key={e.number} className="flex items-center justify-between gap-4 border-t border-border-solid py-3 text-sm">{__ui("第 ")}{e.number}{__ui(" 集")}<div className="flex w-32 items-center gap-2"><input aria-label={__ui("动画第 {{v0}} 集价格", { v0: (e.number) })} className={`${field} !mt-0`} inputMode="decimal" value={prices[e.number]} onChange={event => setPrices(v => ({ ...v, [e.number]: event.target.value }))}/><span className="text-xs text-muted">{__ui("点")}</span></div></label>)}{!p.episodes.length && <p className="text-xs text-muted">{__ui("定稿成片将在这里列出。")}</p>}{!validPrices && <p role="alert" className="text-xs text-fusion">{__ui("价格须为 0–10000 点，最多两位小数。")}</p>}</div>
      <div className={box}><h4 className="text-sm font-medium text-heading">{__ui("审核与上架")}</h4><p className="my-3 text-xs text-muted">{__ui("创作者分成 ")}{p.creatorBps / 100}{__ui("% · 平台分成 ")}{(10000 - p.creatorBps) / 100}%</p><label className="flex items-start gap-3 text-xs leading-6"><input type="checkbox" className="mt-1.5" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>{__ui("我已审核动画成片、封面、简介与价格，确认有权向 Mega X 用户公开发行。")}</label><div className="mt-5 flex flex-wrap gap-3"><button type="submit" className={primary} disabled={!confirmed || !p.episodes.length || !poster || !genre.trim() || !tagline.trim() || !synopsis.trim() || !validPrices || p.platformBlocked}><CheckCircle2 size={14}/>{p.published ? __ui("审核通过并更新上架") : __ui("审核通过并上架")}</button>{!p.published && <button type="button" className={button} onClick={e => void save(e, false)}>{__ui("保存发行草稿")}</button>}{p.published && <button type="button" className={button} onClick={() => setRemoving(true)}>{__ui("下架作品")}</button>}</div>{removing && <div className="mt-4 space-y-3 border-t border-border-solid pt-4 text-xs"><p>{__ui("确认下架此动画？历史购买和分账记录保留。")}</p><div className="flex gap-3"><button type="button" className={button} onClick={() => setRemoving(false)}>{__ui("取消")}</button><button type="button" className={`${button} text-fusion`} onClick={unpublish}>{__ui("确认下架")}</button></div></div>}</div>
    </fieldset>
  </form>;
}
