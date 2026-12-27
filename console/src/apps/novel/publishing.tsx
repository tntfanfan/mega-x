import { ui as __ui } from "../../../../i18n/runtime";
import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, ExternalLink, FileCheck2, Image, LoaderCircle, RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import { errorMessage } from "../../../../novels/errors";

type Publication = { id: string; title: string; author: string; synopsis: string; genre: string; cover?: string; chapters: number; revision: number; published: boolean; tenant: string; world: string; source: string };
type Source = { id: string; title: string; completed: number; chapter_count: number };
type Assets = { status: "queued" | "generating" | "ready" | "failed"; revision: string; coverKind?: string; cover?: string; title?: string; synopsis?: string; genre?: string };
type Preview = { title: string; sourceRevision: string; assets: Assets; chapters: { number: number; title: string; text: string }[] };
const button = "inline-flex items-center justify-center gap-2 rounded-md border border-border-solid px-3 py-2 text-xs font-medium transition hover:bg-muted disabled:pointer-events-none disabled:opacity-40";
const input = "mt-2 w-full rounded-md border border-border-solid bg-background px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60";
const panel = "rounded-lg border border-border-solid bg-card p-5";

/** Company scope comes from the department shell, never from a reader URL. */
export default function Publishing({ tenant, companyName }: { tenant: string; companyName: string }) {
  const [publications, setPublications] = useState<Publication[]>([]);
  const [paymentsReady, setPaymentsReady] = useState(false);
  const [worlds, setWorlds] = useState<string[]>([]);
  const [world, setWorld] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [genre, setGenre] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"assets" | "chapters">("assets");
  const [confirmed, setConfirmed] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const current = publications.find(p => p.world === world && p.source === source);
  const locked = busy || loading || selecting;
  const query = new URLSearchParams({ tenant, world });

  useEffect(() => {
    let live = true;
    api.get<{ items: { world_id: string }[] }>(`/v1/novels/creator/worlds?tenant=${encodeURIComponent(tenant)}`)
      .then(d => { if (live) { const ids = d.items.map(x => x.world_id); setWorlds(ids); setWorld(w => w || ids[0] || ""); } })
      .catch(e => { if (live) { setError(errorMessage(e)); setLoading(false); } });
    return () => { live = false; };
  }, [tenant, refresh]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    Promise.all([
      api.get<{ publications: Publication[]; paymentsReady: boolean }>("/v1/novels/creator"),
      world ? api.get<{ items: Source[]; total: number }>(`/v1/novels/creator/books?${new URLSearchParams({ tenant, world, offset: String(offset) })}`) : Promise.resolve({ items: [], total: 0 }),
    ]).then(([catalog, list]) => {
      if (!live) return;
      setPublications(catalog.publications.filter(p => p.tenant === tenant));
      setPaymentsReady(catalog.paymentsReady); setSources(list.items); setTotal(list.total);
    }).catch(e => { if (live) setError(errorMessage(e)); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [tenant, world, offset, refresh]);

  useEffect(() => {
    let live = true;
    setPreview(null); setAssets(null); setConfirmed(false); setRemoving(false);
    if (!source) { setSelecting(false); return; }
    setSelecting(true); setError("");
    (async () => {
      // Load publication state with the manuscript so revisions and existing prices agree.
      const [d, catalog] = await Promise.all([
        api.get<Preview>(`/v1/novels/creator/preview/${source}?${new URLSearchParams({ tenant, world })}`),
        api.get<{ publications: Publication[] }>("/v1/novels/creator"),
      ]);
      const scoped = catalog.publications.filter(p => p.tenant === tenant);
      const existing = scoped.find(p => p.world === world && p.source === source);
      const costs: Record<string, string> = {};
      if (existing?.published) {
        const detail = await api.get<{ contents: { number: number; priceFen: number }[] }>(`/v1/novels/books/${existing.id}`);
        detail.contents.forEach(c => { costs[c.number] = (c.priceFen / 100).toFixed(2); });
      }
      d.chapters.forEach(c => { costs[c.number] ??= c.number === 1 ? "0.00" : "0.10"; });
      if (!live) return;
      setPublications(scoped); setPreview(d); setAssets(d.assets); setPrices(costs);
      setTitle(existing?.title || d.assets.title || d.title); setAuthor(existing?.author || `${companyName} 小说创作部`);
      setSynopsis(existing?.synopsis || d.assets.synopsis || ""); setGenre(existing?.genre || d.assets.genre || "奇幻");
    })().catch(e => { if (live) setError(errorMessage(e)); }).finally(() => { if (live) setSelecting(false); });
    return () => { live = false; };
  }, [tenant, world, source, refresh, companyName]);

  useEffect(() => {
    if (!source || !assets || !["queued", "generating"].includes(assets.status)) return;
    let live = true;
    let pending = false;
    const timer = window.setInterval(async () => {
      if (pending) return;
      pending = true;
      try {
        const d = await api.get<Preview>(`/v1/novels/creator/preview/${source}?${new URLSearchParams({ tenant, world })}`);
        if (!live) return;
        setAssets(d.assets);
        if (d.assets.status === "ready") {
          setTitle(d.assets.title || d.title); setSynopsis(d.assets.synopsis || ""); setGenre(d.assets.genre || "奇幻"); setConfirmed(false);
        }
      } catch (e) { if (live) setError(errorMessage(e)); } finally { pending = false; }
    }, 5000);
    return () => { live = false; clearInterval(timer); };
  }, [tenant, world, source, assets?.status]);

  function changeWorld(value: string) { setWorld(value); setOffset(0); setSource(""); setPreview(null); setNotice(""); setError(""); }
  function edit(setter: (v: string) => void, value: string) { setter(value); setConfirmed(false); }
  async function action(work: () => Promise<void>) {
    setBusy(true); setError(""); setNotice("");
    try { await work(); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }
  const validPrices = !!preview?.chapters.length && preview.chapters.every(c => /^(?:0|[1-9]\d{0,3})(?:\.\d{1,2})?$/.test(prices[c.number] || "") && Number(prices[c.number]) <= 1000);
  const canPublish = !locked && assets?.status === "ready" && confirmed && !!title.trim() && !!author.trim() && !!synopsis.trim() && !!genre.trim() && validPrices;
  async function publish() {
    if (!canPublish || !preview) return;
    await action(async () => {
      const result = await api.post<Publication>("/v1/novels/creator/publish", {
        tenant, world, source, sourceRevision: preview.sourceRevision, assetsRevision: assets?.revision,
        revision: current?.revision || 0, title, author, synopsis, genre,
        prices: Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, Math.round(Number(v) * 100)])),
      });
      setNotice(__ui("《{{v0}}》已发布，共 {{v1}} 章。", { v0: (result.title), v1: (result.chapters) })); setConfirmed(false); setRefresh(v => v + 1);
    });
  }

  return <section aria-label={__ui("小说出版工作台")} className="flex min-h-0 flex-1 flex-col bg-background text-foreground">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-solid px-5 py-4">
      <div className="flex items-center gap-3"><span className="rounded-lg border border-primary/20 bg-primary/10 p-2 text-primary"><FileCheck2 size={20}/></span><div><h2 className="text-sm font-semibold">{__ui("出版工作台")}</h2><p className="mt-1 text-xs text-muted-foreground">{__ui("{{v0}} · 审核定稿作品，管理对外发布", { v0: (companyName) })}</p></div></div>
      <div className="flex items-center gap-4 text-xs text-muted-foreground"><span>{__ui("{{v0}} 本已上架", { v0: (publications.filter(p => p.published).length) })}</span><button className={button} disabled={locked} onClick={() => { setConfirmed(false); setRefresh(v => v + 1); }}><RefreshCw size={13}/>{__ui("刷新作品")}</button></div>
    </header>
    {error && <div role="alert" className="mx-5 mt-3 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
    {notice && <div role="status" className="mx-5 mt-3 flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-4 py-3 text-sm"><CheckCircle2 size={16}/>{notice}</div>}
    <div className="flex min-h-0 flex-1 flex-col overflow-auto md:flex-row">
      <aside aria-label={__ui("待审作品")} className="shrink-0 border-b border-border-solid md:w-52 lg:w-64 md:overflow-y-auto md:border-b-0 md:border-r xl:w-72">
        <div className="p-4"><label className="text-xs text-muted-foreground">{__ui("作品世界")}<select aria-label={__ui("作品世界")} className={input} value={world} disabled={locked} onChange={e => changeWorld(e.target.value)}><option value="">{__ui("选择作品世界")}</option>{worlds.map(w => <option key={w} value={w}>{w}</option>)}</select></label><div className="mt-5 flex justify-between text-xs"><span className="font-medium">{__ui("作品列表")}</span><span className="text-muted-foreground">{__ui("{{v0}} 本", { v0: (total) })}</span></div></div>
        <div className="space-y-1 px-2 pb-3">{sources.map(s => {
          const pub = publications.find(p => p.world === world && p.source === s.id);
          return <button key={s.id} disabled={locked} aria-pressed={source === s.id} onClick={() => { setSource(s.id); setTab("assets"); setNotice(""); }} className={`w-full rounded-md border p-3 text-start transition disabled:opacity-60 ${source === s.id ? "border-primary/30 bg-primary/10" : "border-transparent hover:bg-muted"}`}><div className="flex items-start gap-2"><BookOpen size={15} className="mt-0.5 shrink-0 text-muted-foreground"/><span className="break-words text-sm font-medium">{pub?.title || s.title}</span></div><div className="mt-2 flex flex-wrap gap-2 ps-6 text-[11px] text-muted-foreground"><span>{__ui("{{v0}} / {{v1}} 章定稿", { v0: (s.completed), v1: (s.chapter_count) })}</span><span className={pub?.published ? "text-primary" : ""}>{pub?.published ? (s.completed > pub.chapters ? __ui("有新章节") : __ui("已上架")) : pub ? __ui("已下架") : __ui("待审核")}</span></div></button>;
        })}{!sources.length && <p className="px-3 py-6 text-xs leading-6 text-muted-foreground">{loading ? __ui("正在读取作品…") : world ? __ui("这个世界还没有小说作品。请先在创作工作台生成小说。") : __ui("选择一个作品世界，查看可审核的小说。")}</p>}</div>
        {total > 20 && <div className="flex items-center justify-between px-4 pb-4 text-xs"><button disabled={locked || !offset} className={button} onClick={() => { setSource(""); setOffset(v => v - 20); }}>{__ui("上一页")}</button><span>{Math.floor(offset / 20) + 1}</span><button disabled={locked || offset + 20 >= total} className={button} onClick={() => { setSource(""); setOffset(v => v + 20); }}>{__ui("下一页")}</button></div>}
      </aside>
      <div className="min-w-0 flex-1 md:overflow-y-auto">
        {!preview ? <div className="flex min-h-80 flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">{selecting ? <LoaderCircle size={30} className="animate-spin"/> : <FileCheck2 size={32} strokeWidth={1.3}/>}<h3 className="text-sm font-medium text-foreground">{selecting ? __ui("正在载入审核内容") : __ui("选择作品，开始出版审核")}</h3><p className="max-w-sm text-xs leading-6">{__ui("核对封面与简介，审阅定稿章节及价格。确认发布后，作品才会出现在读者书库。")}</p></div> : <div className="mx-auto max-w-5xl space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="mb-2 flex gap-2 text-[11px] text-muted-foreground"><span className="rounded border border-border-solid px-2 py-0.5">{current?.published ? __ui("已上架") : current ? __ui("已下架") : __ui("待审核")}</span><span className="py-0.5">{preview.chapters.length}{__ui(" 章已定稿")}{current ? __ui(" · 已发布 {{v0}} 章 · 新增 {{v1}} 章", { v0: (current.chapters), v1: (Math.max(0, preview.chapters.length - current.chapters)) }) : __ui(" · 首次发布")}</span></div><h3 className="text-lg font-semibold">{current?.title || preview.title}</h3></div>{current?.published && <a className={button} href={`/novels/#book=${current.id}&chapter=1`} target="_blank" rel="noreferrer">{__ui("查看阅读页")}<ExternalLink size={13}/></a>}</div>
          <div role="tablist" aria-label={__ui("审核内容")} className="flex gap-6 border-b border-border-solid">{([['assets', __ui("出版资料"), Image], ['chapters', __ui("章节审核与定价"), BookOpen]] as const).map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex items-center gap-2 border-b-2 pb-3 text-xs font-medium ${tab === id ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}><Icon size={14}/>{label}</button>)}</div>
          <fieldset disabled={locked} className="min-w-0 space-y-5">
            {tab === "assets" ? <div role="tabpanel" aria-label={__ui("出版资料")} className={panel}>
              <div className="flex flex-col gap-6 sm:flex-row"><div className="w-36 shrink-0"><div className="flex aspect-[2/3] items-center justify-center overflow-hidden rounded-md border border-border-solid bg-muted">{assets?.cover ? <img src={assets.cover} alt={__ui("正式出版封面")} className="h-full w-full object-cover"/> : <Image size={28} className="text-muted-foreground"/>}</div><p className="mt-2 text-center text-[11px] text-muted-foreground">{assets?.coverKind === "editorial" ? __ui("排版封面 · 待插画服务恢复") : assets?.cover ? __ui("正式出版封面") : __ui("封面准备中")}</p></div>
              <div className="min-w-0 flex-1 space-y-4"><div className="flex items-center gap-2 text-xs text-muted-foreground">{assets?.status === "ready" ? <CheckCircle2 size={14} className="text-primary"/> : <LoaderCircle size={14} className={assets?.status !== "failed" ? "animate-spin" : ""}/>}<span>{assets?.status === "ready" ? __ui("出版资料已就绪，请人工核对后上架") : assets?.status === "failed" ? __ui("出版资料生成失败，可重试") : __ui("正在生成封面与简介，完成后自动更新")}</span></div>
                <label className="block text-xs text-muted-foreground">{__ui("正式书名")}<input aria-label={__ui("正式书名")} className={input} value={title} maxLength={200} onChange={e => edit(setTitle, e.target.value)}/></label>
                {current && title !== current.title && <button className={button} disabled={!title.trim()} onClick={() => action(async () => { await api.post(`/v1/novels/creator/${current.id}/presentation`, { revision: current.revision, title, cover: current.cover }); setNotice(__ui("正式书名已更新。")); setRefresh(v => v + 1); })}>{__ui("保存书名展示")}</button>}
                <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs text-muted-foreground">{__ui("作者署名")}<input aria-label={__ui("作者署名")} className={input} value={author} maxLength={100} onChange={e => edit(setAuthor, e.target.value)}/></label><label className="text-xs text-muted-foreground">{__ui("作品分类")}<input aria-label={__ui("作品分类")} className={input} value={genre} maxLength={40} onChange={e => edit(setGenre, e.target.value)}/></label></div>
                {!current?.published && (assets?.status === "failed" || assets?.coverKind === "editorial") && <button className={button} onClick={() => action(async () => { setAssets(await api.post<Assets>("/v1/novels/creator/prepare", { tenant, world, source })); setConfirmed(false); })}><RefreshCw size={13}/>{assets?.status === "failed" ? __ui("重试出版资料生成") : __ui("重试插画封面")}</button>}
              </div></div>
              <label className="mt-6 block text-xs text-muted-foreground">{__ui("作品简介")}<textarea aria-label={__ui("作品简介")} className={`${input} resize-y leading-7`} rows={5} maxLength={2000} value={synopsis} onChange={e => edit(setSynopsis, e.target.value)}/></label><div className="mt-1 text-end text-[11px] text-muted-foreground">{synopsis.length} / 2000</div>
            </div> : <div role="tabpanel" aria-label={__ui("章节审核与定价")} className={panel}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h4 className="text-sm font-medium">{__ui("定稿章节")}</h4><p className="mt-1 text-xs text-muted-foreground">{__ui("展开审阅正文 · 价格单位为元，0 表示免费试读")}</p></div><button className={button} disabled={!preview.chapters.length} onClick={() => { setPrices(Object.fromEntries(preview.chapters.map(c => [c.number, "0.00"]))); setConfirmed(false); }}>{__ui("全部设为免费")}</button></div>
              {!paymentsReady && <p className="mb-4 rounded-md bg-muted p-3 text-xs leading-6 text-muted-foreground">{__ui("支付通道接入期间，付费章节保持锁定；免费试读章节可正常阅读。")}</p>}
              {!preview.chapters.length && <p className="py-8 text-center text-sm text-muted-foreground">{__ui("暂无定稿章节，请先在小说创作中完成章节审核。")}</p>}
              {preview.chapters.map(c => <div key={c.number} className="flex items-start gap-4 border-t border-border-solid py-4"><details className="min-w-0 flex-1"><summary className="cursor-pointer text-sm leading-9">{__ui("第 {{v0}} 章 · {{v1}}", { v0: (c.number), v1: (c.title) })}</summary><p className="mt-3 whitespace-pre-wrap break-words rounded-md bg-muted/50 p-4 text-sm leading-8">{c.text}</p></details><label className="flex w-28 shrink-0 items-center gap-2 text-xs text-muted-foreground">¥<input aria-label={__ui("第 {{v0}} 章价格", { v0: (c.number) })} className={`${input} !mt-0`} inputMode="decimal" value={prices[c.number] || ""} onChange={e => { setPrices(p => ({ ...p, [c.number]: e.target.value })); setConfirmed(false); }}/></label></div>)}
              {!!preview.chapters.length && !validPrices && <p role="alert" className="mt-3 text-xs text-destructive">{__ui("价格需为 0–1000 元，最多两位小数。")}</p>}
            </div>}
            <div className={panel}><div className="mb-4 flex items-center gap-2 text-sm font-medium"><FileCheck2 size={16} className="text-primary"/>{__ui("发布确认")}</div><label className="flex items-start gap-3 text-xs leading-6"><input type="checkbox" className="mt-1.5 accent-primary" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>{__ui("我已审核封面、书名、简介、正文和价格，确认有权向所有 Mega X 用户公开这些章节。")}</label><div className="mt-5 flex flex-wrap items-center justify-between gap-4"><p className="max-w-md text-xs leading-6 text-muted-foreground">{__ui("后续定稿章节需再次审核发布。已发布正文保留原版本，保护读者已购内容。")}</p><button className={`${button} border-primary bg-primary text-primary-foreground hover:bg-primary/90`} disabled={!canPublish || (!!current && title !== current.title)} onClick={publish}>{busy ? <LoaderCircle size={14} className="animate-spin"/> : <CheckCircle2 size={14}/>} {current?.published ? __ui("审核通过并更新上架") : __ui("审核通过并上架")}</button></div>{!!current && title !== current.title && <p className="mt-3 text-xs text-muted-foreground">{__ui("请先保存书名展示，再确认更新发布。")}</p>}</div>
          </fieldset>
          {current?.published && <div className="flex flex-wrap items-center justify-between gap-3 pb-4 text-xs text-muted-foreground">{removing ? <><span>{__ui("确认下架《{{v0}}》？读者将无法打开正文，购买记录保留。", { v0: (current.title) })}</span><div className="flex gap-2"><button className={button} disabled={locked} onClick={() => setRemoving(false)}>{__ui("取消")}</button><button className={`${button} text-destructive`} disabled={locked} onClick={() => action(async () => { await api.post(`/v1/novels/creator/${current.id}/unpublish`, { revision: current.revision }); setRemoving(false); setNotice(__ui("作品已下架，购买记录保留。")); setRefresh(v => v + 1); })}>{__ui("确认下架")}</button></div></> : <><span>{__ui("作品已对读者公开 · 发布版本 {{v0}}", { v0: (current.revision) })}</span><button disabled={locked} className="hover:text-destructive disabled:opacity-40" onClick={() => setRemoving(true)}>{__ui("下架作品")}</button></>}</div>}
        </div>}
      </div>
    </div>
  </section>;
}
