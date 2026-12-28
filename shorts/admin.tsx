import { LanguageMenu } from "../i18n/LanguageMenu";
import { locale, localizedHref } from "../i18n/runtime";
import { ui as __ui } from "../i18n/runtime";
import React, { useEffect, useState } from "react";
import { useAuth } from "../console/src/lib/auth";
import { api, ApiError } from "../console/src/lib/api";
import { accountHref } from "../account/links";
import "./creator.css";
import "./admin.css";

type Rule = { creatorBps: number | null; blocked: boolean; revision: number; note: string };
type Release = { id: string; title: string; creator: string; creatorName: string; published: boolean; creatorBps: number; control: Rule; episodes: { number: number; priceFen: number }[] };
type Order = { id: string; creator: string; creatorName: string; buyer: string; showTitle: string; episodeTitle: string; priceFen: number; creatorBps: number; creatorUnits: number; platformUnits: number; state: string; receipt: string | null; createdAt: string };
type Summary = { orders: number; grossFen: number; creatorUnits: number; platformUnits: number; pending: number };
type Revenue = { creator: string; orders: number; grossFen: number; creatorUnits: number; platformUnits: number };
type Audit = { id: string; actor: string; target: string; action: string; before: Rule; after: Rule; note: string; createdAt: string };
type Page = { items: (Release | Order | Revenue | Audit)[]; count: number; hasMore: boolean; summary?: Summary };
type Tab = "releases" | "orders" | "revenue" | "audit";
const pts = (v: number, divisor = 1000000) => (v / divisor).toLocaleString(locale, { maximumFractionDigits: 6 });
function message(e: unknown) {
  const key = e instanceof ApiError ? (e.body as { detail?: unknown })?.detail : "";
  const messages: Record<string, string> = { "admin required": __ui("当前账号没有平台管理员权限。"), control_changed: __ui("规则已被其他管理员修改，请刷新后重新编辑。"), sync_busy: __ui("作品正在同步，请稍后再试。"), reason_required: __ui("请填写本次操作原因。"), invalid_date_range: __ui("开始日期不能晚于结束日期。"), release_not_found: __ui("作品不存在，请刷新列表。") };
  return typeof key === "string" && messages[key] || "请求失败，请检查输入或稍后刷新。";
}
function percentage(text: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim()) || Number(text) > 100) throw new Error(__ui("比例应为 0–100%，最多两位小数。"));
  return Math.round(Number(text) * 100);
}

export function PlatformAdmin() {
  const auth = useAuth();
  const allowed = !!auth.me?.roles.includes("admin");
  const [tab, setTab] = useState<Tab>("releases");
  const [config, setConfig] = useState<Rule | null>(null);
  const [creators, setCreators] = useState<{ id: string; name: string }[]>([]);
  const [page, setPage] = useState<Page | null>(null);
  const [selected, select] = useState<Release | null>(null);
  const [query, setQuery] = useState("");
  const [creator, setCreator] = useState("");
  const [show, setShow] = useState("");
  const [status, setStatus] = useState("all");
  const [state, setState] = useState("all");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [filters, setFilters] = useState("");
  const [offset, setOffset] = useState(0);
  const [reload, bump] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!allowed) return;
    let alive = true; setLoading(true); setError("");
    Promise.all([api.get<Rule>("/v1/shorts/admin/config"), api.get<{ items: { id: string; name: string }[] }>("/v1/shorts/admin/creators"),
      api.get<Page>(`/v1/shorts/admin/${tab}?offset=${offset}&limit=30&${filters}`)])
      .then(([rules, people, result]) => { if (alive) { setConfig(rules); setCreators(people.items); setPage(result); } })
      .catch(e => { if (alive) { setError(message(e)); setPage(null); } }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [allowed, auth.me?.user.id, tab, filters, offset, reload]);
  function changeTab(next: Tab) { setTab(next); setOffset(0); setFilters(""); setQuery(""); setCreator(""); setShow(""); setStatus("all"); setState("all"); setSince(""); setUntil(""); select(null); setPage(null); setNotice(""); }
  function search(event: React.FormEvent) {
    event.preventDefault(); const p = new URLSearchParams();
    if (creator) p.set("creator", creator);
    if (tab === "releases") { p.set("q", query); p.set("status", status); }
    else { if (show) p.set("show", show); if (since) p.set("since", since); if (until) p.set("until", until); if (tab === "orders") { p.set("q", query); p.set("state", state); } }
    select(null); setOffset(0); setFilters(p.toString()); bump(n => n + 1);
  }
  function saved(text: string) { select(null); setNotice(text); bump(n => n + 1); }
  const creatorName = (id: string) => creators.find(c => c.id === id)?.name || id;
  return <div className="creator-shell admin-shell"><header className="creator-header"><a href={localizedHref("/zh/shorts/")}>MEGA X <span>{__ui("平台管理")}</span></a><nav><a href={localizedHref("/console/?lang=zh#/admin/")}>{__ui("管理后台")}</a><a href="?view=creator">{__ui("创作者中心")}</a><a href={accountHref(locale)}>{__ui("账号")}</a></nav><LanguageMenu/></header>
    <main className="creator-main"><div className="creator-intro"><div><span className="creator-kicker">{__ui("平台运营")}</span><h1>{__ui("短剧管理与分账")}</h1><p>{__ui("管理全平台作品，追踪每笔订单与收益。")}</p></div><span className="admin-badge">{__ui("管理员专属")}</span></div>
      {auth.status === "loading" ? <p role="status">{__ui("正在验证权限…")}</p> : !auth.me ? <a className="creator-primary" href={accountHref(locale, "login")}>{__ui("登录管理员账号")}</a> : !allowed ? <section className="creator-panel"><h2>{__ui("需要平台管理员权限")}</h2><p>{__ui("当前账号不能查看其他创作者的作品、订单或收益。")}</p><a href="?view=creator">{__ui("返回自己的创作者中心 ↗")}</a></section> : <>
        <div className="creator-tabs">{([["releases", __ui("作品管理")], ["orders", __ui("订单查询")], ["revenue", __ui("收益统计")], ["audit", __ui("操作记录")]] as [Tab, string][]).map(([key, label]) => <button key={key} aria-pressed={tab === key} onClick={() => changeTab(key)}>{label}</button>)}<button className="creator-refresh" disabled={loading} onClick={() => { select(null); bump(n => n + 1); }}>{__ui("刷新")}</button></div>
        {notice && <p className="creator-success" role="status">{notice}</p>}{error && <p className="creator-error" role="alert">{error}</p>}
        {tab === "releases" && config && <DefaultRule key={config.revision} rule={config} saved={saved}/>}
        {tab !== "audit" && <form className="admin-filters" onSubmit={search}><label>{__ui("创作者")}<select value={creator} onChange={e => setCreator(e.target.value)}><option value="">{__ui("所有创作者")}</option>{creators.map(c => <option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}</select></label>
          {tab === "releases" ? <><label>{__ui("作品搜索")}<input placeholder={__ui("作品名称、ID 或创作者名称")} value={query} onChange={e => setQuery(e.target.value)}/></label><label>{__ui("上架状态")}<select value={status} onChange={e => setStatus(e.target.value)}><option value="all">{__ui("全部")}</option><option value="published">{__ui("已上架")}</option><option value="unpublished">{__ui("未上架")}</option><option value="blocked">{__ui("平台下架")}</option></select></label></> : <><label>{__ui("作品 ID")}<input value={show} onChange={e => setShow(e.target.value)} placeholder={__ui("留空查看所有作品")}/></label><label>{__ui("开始日期（UTC）")}<input type="date" value={since} onChange={e => setSince(e.target.value)}/></label><label>{__ui("结束日期（UTC）")}<input type="date" value={until} onChange={e => setUntil(e.target.value)}/></label>{tab === "orders" && <><label>{__ui("订单状态")}<select value={state} onChange={e => setState(e.target.value)}><option value="all">{__ui("全部")}</option><option value="paid">{__ui("已支付")}</option><option value="pending">{__ui("待确认")}</option></select></label><label>{__ui("订单 / 买家 ID")}<input value={query} onChange={e => setQuery(e.target.value)}/></label></>}</>}
          <button className="creator-secondary" disabled={loading}>{__ui("查询")}</button></form>}
        {loading ? <p role="status">{__ui("正在读取平台数据…")}</p> : page && <>
          {tab === "revenue" && page.summary && <><div className="creator-metrics"><div><span>{__ui("成功订单")}</span><strong>{page.summary.orders} <small>{__ui("笔")}</small></strong></div><div><span>{__ui("成功消费总额")}</span><strong>{pts(page.summary.grossFen, 100)} <small>{__ui("点")}</small></strong></div><div><span>{__ui("创作者分账")}</span><strong>{pts(page.summary.creatorUnits)} <small>{__ui("点")}</small></strong></div><div><span>{__ui("平台收益")}</span><strong>{pts(page.summary.platformUnits)} <small>{__ui("点")}</small></strong></div></div><p className="creator-note">{__ui("当前筛选范围内待确认订单 {{v0}} 笔，不计入收益。收益按成功订单的历史比例计算，不代表已提现或已打款。", { v0: (page.summary.pending) })}</p></>}
          <section className="creator-panel"><div className="admin-section-heading"><h2>{tab === "releases" ? __ui("全平台作品") : tab === "orders" ? __ui("订单明细") : tab === "revenue" ? __ui("创作者收益汇总") : __ui("管理员操作日志")}</h2><span>{__ui("{{v0}} 条", { v0: (page.count) })}</span></div>
            {!page.items.length ? <div className="creator-empty"><h3>{__ui("暂无记录")}</h3><p>{tab === "orders" || tab === "revenue" ? __ui("目前没有符合条件的交易数据。") : __ui("当前筛选范围内没有记录。")}</p></div> : <div className="creator-table"><table>
              {tab === "releases" && <><thead><tr><th>{__ui("作品")}</th><th>{__ui("创作者")}</th><th>{__ui("状态")}</th><th>{__ui("逐集价格")}</th><th>{__ui("分成比例")}</th><th>{__ui("管理")}</th></tr></thead><tbody>{(page.items as Release[]).map(r => <tr key={r.id}><td>{r.title}<small>{r.id}</small></td><td>{r.creatorName}<small>{r.creator}</small></td><td>{r.control.blocked ? __ui("平台下架") : r.published ? __ui("已上架") : __ui("未上架")}</td><td>{r.episodes.map(e => __ui("第{{v0}}集 {{v1}}点", {v0:e.number,v1:pts(e.priceFen,100)})).join(" / ")}</td><td>{__ui("创作者 ")}{r.creatorBps / 100}%<small>{__ui("平台 ")}{(10000 - r.creatorBps) / 100}%</small></td><td><button className="creator-secondary" onClick={() => select(r)}>{__ui("管理作品")}</button></td></tr>)}</tbody></>}
              {tab === "orders" && <><thead><tr><th>{__ui("订单 / 时间")}</th><th>{__ui("作品")}</th><th>{__ui("创作者 / 买家")}</th><th>{__ui("状态")}</th><th>{__ui("消费")}</th><th>{__ui("创作者收益")}</th><th>{__ui("平台收益")}</th></tr></thead><tbody>{(page.items as Order[]).map(o => <tr key={o.id}><td className="admin-id">{o.id}<small>{new Date(o.createdAt).toLocaleString(locale)}</small>{o.receipt && <small>{__ui("收据 {{v0}}", { v0: (o.receipt) })}</small>}</td><td>{o.showTitle}<small>{o.episodeTitle}</small></td><td>{o.creatorName}<small>{__ui("买家 {{v0}}", { v0: (o.buyer) })}</small></td><td>{o.state === "paid" ? __ui("已支付") : __ui("待确认")}</td><td>{pts(o.priceFen, 100)}{__ui(" 点")}</td><td>{pts(o.creatorUnits)}{__ui(" 点")}<small>{o.creatorBps / 100}{__ui("%（下单时）")}</small></td><td>{pts(o.platformUnits)}{__ui(" 点")}</td></tr>)}</tbody></>}
              {tab === "revenue" && <><thead><tr><th>{__ui("创作者")}</th><th>{__ui("成功订单")}</th><th>{__ui("消费总额")}</th><th>{__ui("创作者收益")}</th><th>{__ui("平台收益")}</th></tr></thead><tbody>{(page.items as Revenue[]).map(r => <tr key={r.creator}><td>{creatorName(r.creator)}<small>{r.creator}</small></td><td>{r.orders}</td><td>{pts(r.grossFen, 100)}{__ui(" 点")}</td><td>{pts(r.creatorUnits)}{__ui(" 点")}</td><td>{pts(r.platformUnits)}{__ui(" 点")}</td></tr>)}</tbody></>}
              {tab === "audit" && <><thead><tr><th>{__ui("时间 / 操作人")}</th><th>{__ui("目标")}</th><th>{__ui("修改前 → 修改后")}</th><th>{__ui("操作原因")}</th></tr></thead><tbody>{(page.items as Audit[]).map(a => <tr key={a.id}><td>{new Date(a.createdAt).toLocaleString(locale)}<small>{a.actor}</small></td><td>{a.target === "default" ? __ui("平台默认分成") : a.target}</td><td>{a.before.creatorBps === null ? __ui("继承") : `${a.before.creatorBps / 100}%`} → {a.after.creatorBps === null ? __ui("继承") : `${a.after.creatorBps / 100}%`}<small>{a.before.blocked ? __ui("平台下架") : __ui("正常")} → {a.after.blocked ? __ui("平台下架") : __ui("正常")}</small></td><td className="admin-note-cell">{a.note}</td></tr>)}</tbody></>}
            </table></div>}
            <div className="creator-actions"><button className="creator-secondary" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 30))}>{__ui("上一页")}</button><span>{__ui("第 {{v0}} 页", {v0:offset / 30 + 1})}</span><button className="creator-secondary" disabled={!page.hasMore} onClick={() => setOffset(offset + 30)}>{__ui("下一页")}</button></div>
          </section>
          {tab === "releases" && selected && <ReleaseRule key={selected.id + selected.control.revision} release={selected} saved={saved} close={() => select(null)}/>}
        </>}
      </>}
    </main></div>;
}

function DefaultRule({ rule, saved }: { rule: Rule; saved: (s: string) => void }) {
  const [value, setValue] = useState(String((rule.creatorBps ?? 8000) / 100));
  const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function save(e: React.FormEvent) { e.preventDefault(); setError(""); let bps: number; try { bps = percentage(value); } catch (e) { setError((e as Error).message); return; } setBusy(true);
    try { await api.post("/v1/shorts/admin/config", { revision: rule.revision, creatorBps: bps, note: note.trim() }); saved(__ui("平台默认分成已保存。历史订单不变。")); }
    catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  return <form className="creator-panel admin-default" onSubmit={save}><div><h2>{__ui("平台默认分成")}</h2><p>{__ui("只影响未设置独立规则作品的新订单。历史订单及待确认订单保留原比例。")}</p></div><label>{__ui("创作者比例（%）")}<input required inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} disabled={busy}/></label><label>{__ui("操作原因")}<input required maxLength={1000} value={note} onChange={e => setNote(e.target.value)} disabled={busy}/></label><button className="creator-primary" disabled={busy}>{__ui("保存默认比例")}</button>{error && <p className="creator-error" role="alert">{error}</p>}</form>;
}

function ReleaseRule({ release, saved, close }: { release: Release; saved: (s: string) => void; close: () => void }) {
  const [inherit, setInherit] = useState(release.control.creatorBps === null);
  const [value, setValue] = useState(String((release.control.creatorBps ?? release.creatorBps) / 100));
  const [blocked, setBlocked] = useState(release.control.blocked);
  const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function save(e: React.FormEvent) { e.preventDefault(); setError(""); let bps: number | null = null; try { if (!inherit) bps = percentage(value); } catch (e) { setError((e as Error).message); return; } setBusy(true);
    try { await api.post(`/v1/shorts/admin/releases/${release.id}/control`, { revision: release.control.revision, creatorBps: bps, blocked, note: note.trim() }); saved(blocked ? __ui("作品已被平台下架，创作者和自动同步均无法重新上架。") : __ui("作品规则已保存。解除下架后，符合创作者上架条件的成片会自动恢复。")); }
    catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  return <form className="creator-panel admin-control" onSubmit={save}><div className="admin-section-heading"><h2>{__ui("管理：{{v0}}", { v0: (release.title) })}</h2><button className="creator-secondary" type="button" onClick={close}>{__ui("关闭编辑")}</button></div><p>{release.creatorName} · {release.id}</p><fieldset disabled={busy}><label className="creator-check"><input type="checkbox" checked={blocked} onChange={e => setBlocked(e.target.checked)}/>{__ui(" 平台下架")}</label><p className="creator-note">{__ui("平台下架会立即停止公开展示和播放。解除后仍需创作者已上架且成片有效，才会自动恢复；历史订单保留。")}</p><label className="creator-check"><input type="checkbox" checked={inherit} onChange={e => setInherit(e.target.checked)}/>{__ui(" 使用平台默认分成")}</label>{!inherit && <label>{__ui("此作品创作者比例（%）")}<input required inputMode="decimal" value={value} onChange={e => setValue(e.target.value)}/></label>}<label>{__ui("操作原因（将记录日志；平台下架时创作者可见）")}<textarea required maxLength={1000} value={note} onChange={e => setNote(e.target.value)} rows={2}/></label><button className="creator-primary">{__ui("保存作品规则")}</button></fieldset>{error && <p className="creator-error" role="alert">{error}</p>}</form>;
}
