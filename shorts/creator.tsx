import { LanguageMenu } from "../i18n/LanguageMenu";
import { locale, localizedHref } from "../i18n/runtime";
import { ui as __ui } from "../i18n/runtime";
import React, { useEffect, useState } from "react";
import { useAuth } from "../console/src/lib/auth";
import { api, ApiError } from "../console/src/lib/api";
import { accountHref } from "../account/links";
import "./creator.css";

type Project = { id: string; title: string; tenant: string; project: string; revision: string; published: boolean; requestedPublished: boolean;
  platformBlocked?: boolean; platformNote?: string;
  creatorBps: number; genre: string; synopsis: string; tagline: string; poster: string; posters: string[]; tags: string[]; complete: boolean;
  episodes: { number: number; priceFen: number | null }[]; error?: string };
type Earnings = { earnedUnits: number; platformUnits: number; grossFen: number; orderCount: number; hasMore: boolean;
  orders: { id: string; episodeId: string; showTitle?: string; episodeTitle?: string; priceFen: number; creatorBps: number; creatorUnits: number; platformUnits: number; createdAt: string }[] };
const points = (units: number, divisor = 1000000) => (units / divisor).toLocaleString(locale, { maximumFractionDigits: 6 });
function errorText(error: unknown) {
  const code = error instanceof ApiError ? (error.body as { detail?: unknown })?.detail : "";
  const messages: Record<string, string> = { project_changed: __ui("作品已更新，请刷新后重新编辑。"), sync_busy: __ui("作品正在同步，请稍后再试。"),
    platform_blocked: __ui("作品已被平台下架，请联系平台处理后再上架。"),
    project_not_found: __ui("作品不存在或你没有管理权限。"), publication_invalid: __ui("无法上架：请检查封面、简介、连续集数、逐集价格，以及网剧部成片和依赖是否均已定稿。") };
  return typeof code === "string" && messages[code] || "操作失败，请刷新后重试。";
}

export function Creator() {
  const auth = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, select] = useState<string | null>(null);
  const [tab, setTab] = useState<"works" | "earnings">("works");
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [offset, setOffset] = useState(0);
  const [reload, refresh] = useState(0);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let alive = true;
    if (!auth.me) return;
    setLoading(true); setError("");
    Promise.all([api.get<{ projects: Project[]; paymentsReady: boolean }>("/v1/shorts/creator/projects"),
      api.get<Earnings>(`/v1/shorts/earnings?offset=${offset}&limit=50`)])
      .then(([data, money]) => { if (alive) { setProjects(data.projects); setReady(data.paymentsReady); setEarnings(money); } })
      .catch(e => { if (alive) setError(errorText(e)); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [auth.me?.user.id, reload, offset]);
  const project = projects.find(p => p.id === selected);
  return <div className="creator-shell">
    <header className="creator-header"><a href={localizedHref("/zh/shorts/")}>MEGA X <span>{__ui("短剧")}</span></a><nav>{auth.me?.roles.includes("admin") && <a href="?view=admin">{__ui("平台管理")}</a>}<a href={localizedHref("/zh/shorts/")}>{__ui("观众剧场")}</a><a href={accountHref(locale)}>{__ui("账号与钱包")}</a></nav><LanguageMenu/></header>
    <main className="creator-main"><div className="creator-intro"><div><span className="creator-kicker">{__ui("创作者中心")}</span><h1>{__ui("把作品带到观众面前。")}</h1><p>{__ui("管理网剧部作品的发行、定价与分账收益。")}</p></div><a className="creator-secondary" href={localizedHref("/console/?lang=zh#/business/")}>{__ui("进入网剧工作台 ↗")}</a></div>
      {auth.status === "loading" ? <p role="status">{__ui("正在连接 Mega X…")}</p> : !auth.me ? <section className="creator-panel"><h2>{__ui("登录创作者账号")}</h2><p>{__ui("使用现有 Mega X 账号，管理你所属公司的网剧部作品。")}</p><a className="creator-primary" href={accountHref(locale, "login")}>{__ui("登录 / 注册")}</a></section> : <>
        <div className="creator-tabs"><button aria-pressed={tab === "works"} onClick={() => setTab("works")}>{__ui("作品发行")}</button><button aria-pressed={tab === "earnings"} onClick={() => setTab("earnings")}>{__ui("分账收益")}</button><button className="creator-refresh" disabled={loading} onClick={() => refresh(n => n + 1)}>{__ui("刷新")}</button></div>
        {error && <p className="creator-error" role="alert">{error}</p>}
        {notice && <p className="creator-success" role="status">{notice}</p>}
        {loading ? <p role="status">{__ui("正在读取作品与收益…")}</p> : tab === "works" ? <>
          {!ready && <p className="creator-note">{__ui("收费观看尚未开通。可以保存逐集定价，免费集可正常播放；付费集需等待平台钱包消费接口就绪。")}</p>}
          <div className="creator-layout"><aside className="creator-list"><h2>{__ui("我的作品 ")}<small>{projects.length}</small></h2>{projects.length ? projects.map(p => <button key={p.id} aria-pressed={selected === p.id} onClick={() => select(p.id)}><strong>{p.title}</strong><span>{p.error ? __ui("数据待检查") : __ui("{{v0}} 集成片 · {{v1}}", { v0: (p.episodes.length), v1: (p.published ? __ui("已上架") : __ui("未上架")) })}</span></button>) : <p>{__ui("暂无网剧部项目。请先在工作台制作作品。")}</p>}</aside>
            <section className="creator-panel">{project ? project.error ? <p role="alert">{project.error}</p> : <PublicationForm key={project.id + project.revision} project={project} updated={p => { setProjects(items => items.map(item => item.id === p.id ? p : item)); setNotice(p.published ? __ui("已保存并上架，观众端会自动更新。") : __ui("已保存，作品未上架；历史分账记录保留。")); }}/> : <div className="creator-empty"><h2>{__ui("选择一部作品")}</h2><p>{__ui("定稿的成片会出现在这里。填写发行信息和每集价格后，即可上架到观众剧场。")}</p></div>}</section></div>
        </> : earnings && <><div className="creator-metrics"><div><span>{__ui("累计分账收益")}</span><strong>{points(earnings.earnedUnits)} <small>{__ui("点")}</small></strong></div><div><span>{__ui("成功解锁订单")}</span><strong>{earnings.orderCount} <small>{__ui("笔")}</small></strong></div><div><span>{__ui("作品消费总额")}</span><strong>{points(earnings.grossFen, 100)} <small>{__ui("点")}</small></strong></div><div><span>{__ui("平台分成")}</span><strong>{points(earnings.platformUnits)} <small>{__ui("点")}</small></strong></div></div>
          <section className="creator-panel"><h2>{__ui("分账明细")}</h2><p className="creator-note">{__ui("仅统计已成功扣款的订单。每笔订单沿用购买时的分成比例；免费播放不会产生收益。这是收益记录，不代表已提现。")}</p>{earnings.orders.length ? <div className="creator-table"><table><thead><tr><th>{__ui("作品 / 剧集")}</th><th>{__ui("时间")}</th><th>{__ui("消费点数")}</th><th>{__ui("创作者比例")}</th><th>{__ui("我的收益")}</th><th>{__ui("平台分成")}</th></tr></thead><tbody>{earnings.orders.map(order => <tr key={order.id}><td>{order.showTitle || __ui("作品")}<small>{order.episodeTitle || order.episodeId}</small></td><td>{new Date(order.createdAt).toLocaleString(locale)}</td><td>{points(order.priceFen, 100)}</td><td>{order.creatorBps / 100}%</td><td>{points(order.creatorUnits)}</td><td>{points(order.platformUnits)}</td></tr>)}</tbody></table></div> : <div className="creator-empty"><h3>{__ui("还没有分账记录")}</h3><p>{__ui("付费集成功解锁后，收益会记录在这里。")}</p></div>}
          <div className="creator-actions"><button className="creator-secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>{__ui("上一页")}</button><span>{__ui("第 ")}{offset / 50 + 1}{__ui(" 页")}</span><button className="creator-secondary" disabled={!earnings.hasMore} onClick={() => setOffset(offset + 50)}>{__ui("下一页")}</button></div></section></>}
      </>}
    </main></div>;
}

function PublicationForm({ project: p, updated }: { project: Project; updated: (p: Project) => void }) {
  const [genre, setGenre] = useState(p.genre);
  const [tagline, setTagline] = useState(p.tagline);
  const [synopsis, setSynopsis] = useState(p.synopsis);
  const [poster, setPoster] = useState(p.poster || p.posters[0] || "");
  const [tags, setTags] = useState(p.tags.join("，"));
  const [complete, setComplete] = useState(p.complete);
  const [prices, setPrices] = useState<Record<number, string>>(Object.fromEntries(p.episodes.map(e => [e.number, e.priceFen === null ? "" : (e.priceFen / 100).toFixed(2)])));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function save(event: React.FormEvent, published: boolean) {
    event.preventDefault(); setMessage(""); setFailed(false);
    const amounts: Record<string, number> = {};
    for (const episode of p.episodes) {
      const value = prices[episode.number]?.trim() || "";
      if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > 10000) { setFailed(true); setMessage(__ui("第 {{v0}} 集请输入 0–10000 点，最多两位小数；0 表示免费。", { v0: (episode.number) })); return; }
      amounts[String(episode.number)] = Math.round(Number(value) * 100);
    }
    setBusy(true);
    try {
      const result = await api.post<Project>(`/v1/shorts/creator/projects/${p.id}/publication`, { revision: p.revision, published, genre: genre.trim(), tagline: tagline.trim(), synopsis: synopsis.trim(), poster, tags: tags.split(/[,，]/).map(t => t.trim()).filter(Boolean), complete, prices_fen: amounts });
      updated(result); setMessage(published ? __ui("已上架，观众端会自动更新。") : __ui("发行信息已保存，作品仍未上架。"));
    } catch (e) { setFailed(true); setMessage(errorText(e)); } finally { setBusy(false); }
  }
  async function unpublish() {
    setBusy(true); setMessage(""); setFailed(false);
    try { updated(await api.post<Project>(`/v1/shorts/creator/projects/${p.id}/unpublish`, { revision: p.revision })); setMessage(__ui("已下架，已购和历史分账记录保留。")); }
    catch (e) { setFailed(true); setMessage(errorText(e)); } finally { setBusy(false); }
  }
  return <form onSubmit={event => void save(event, true)}><div className="creator-form-heading"><div><span className="creator-kicker">{p.published ? __ui("已上架") : __ui("未上架")}</span><h2>{p.title}</h2></div><span>{__ui("创作者 ")}{p.creatorBps / 100}{__ui("% · 平台 ")}{(10000 - p.creatorBps) / 100}%</span></div>
    {p.platformBlocked && <p role="alert" className="creator-error">{__ui("平台已下架：")}{p.platformNote || __ui("请联系平台处理。")}</p>}
    {!p.platformBlocked && !p.published && p.requestedPublished && <p role="alert" className="creator-note">{__ui("该作品未通过最新同步校验，请检查网剧部成片定稿状态后重新上架。")}</p>}
    {!p.episodes.length && <p className="creator-note">{__ui("尚无定稿成片。请先在网剧部完成剪辑并定稿。")}</p>}
    <fieldset disabled={busy}><div className="creator-fields"><label>{__ui("题材")}<input required maxLength={40} value={genre} onChange={e => setGenre(e.target.value)}/></label><label>{__ui("一句话介绍")}<input required maxLength={120} value={tagline} onChange={e => setTagline(e.target.value)}/></label></div>
      <label>{__ui("作品简介")}<textarea required maxLength={2000} rows={4} value={synopsis} onChange={e => setSynopsis(e.target.value)}/></label><label>{__ui("标签（逗号分隔，最多 10 个）")}<input value={tags} onChange={e => setTags(e.target.value)}/></label>
      <div className="creator-cover"><label>{__ui("封面")}<select required value={poster} onChange={e => setPoster(e.target.value)}><option value="">{__ui("请选择已生成的图片")}</option>{p.posters.map(path => <option key={path} value={path}>{path}</option>)}</select></label>{poster && <img alt={__ui("作品封面预览")} src={`/v1/shorts/creator/projects/${p.id}/poster?file=${encodeURIComponent(poster)}`}/>}</div>
      <label className="creator-check"><input type="checkbox" checked={complete} onChange={e => setComplete(e.target.checked)}/>{__ui(" 全剧已完结")}</label>
      <h3>{__ui("每集定价")}</h3><p className="creator-note">{__ui("单位为 Mega X 点数。0 点为免费；同一账号购买后，重复观看不再扣点。修改价格只影响新的购买。")}</p>
      <div className="creator-prices">{p.episodes.map(e => <label key={e.number}>{__ui("第 ")}{e.number}{__ui(" 集")}<input aria-label={__ui("第 {{v0}} 集价格", { v0: (e.number) })} inputMode="decimal" required value={prices[e.number]} onChange={event => setPrices({ ...prices, [e.number]: event.target.value })}/><small>{__ui("点")}</small></label>)}</div>
      <div className="creator-actions"><button className="creator-primary" type="submit" disabled={!p.episodes.length || !poster || p.platformBlocked}>{busy ? __ui("正在保存…") : p.published ? __ui("保存并更新上架") : __ui("上架作品")}</button>{!p.published && <button className="creator-secondary" type="button" onClick={e => void save(e, false)}>{__ui("保存发行信息")}</button>}{p.published && <button className="creator-secondary" type="button" onClick={() => void unpublish()}>{__ui("下架作品")}</button>}<a href={`/zh/shorts/#show=${p.id}`}>{__ui("查看观众端 ↗")}</a></div>
    </fieldset>{message && <p role={failed ? "alert" : "status"} className={failed ? "creator-error" : "creator-success"}>{message}</p>}
  </form>;
}
