import React, { useEffect, useState } from "react";
import { locale, localizedHref } from "../i18n/runtime";
const t = (cn, en) => locale === "zh" ? cn : en;
const yuan = fen => (fen / 100).toFixed(2);
async function request(path, body) {
  const r = await fetch("/v1/game-commerce/topups" + path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(typeof data.detail === "string" ? data.detail : t("充值服务暂不可用", "Top-up service unavailable")), { status: r.status });
  return data;
}

export default function Recharge({ user, close }) {
  const key = "megax-checkout:" + user.id;
  const [config, setConfig] = useState(null), [quantity, setQuantity] = useState(""), [method, setMethod] = useState("");
  const [quote, setQuote] = useState(null), [order, setOrder] = useState(null), [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [pending, setPending] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key)) || null; } catch { return null; } });
  useEffect(() => {
    let live = true;
    request("/options").then(d => { if (live) { setConfig(d); setQuantity(String(d.options[0]?.quantity || "")); setMethod(d.methods[0]?.id || ""); } }).catch(e => live && setError(e.message));
    request("").then(d => live && setHistory(d.orders)).catch(e => live && setError(e.message));
    return () => { live = false; };
  }, []);
  async function check(id) {
    setBusy(true); setError("");
    try { const d = await request("/" + id); setOrder(d); if (d.state === "paid") { sessionStorage.removeItem(key); setPending(null); } }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function price(e) {
    e.preventDefault(); setBusy(true); setError(""); setOrder(null);
    try { setQuote(await request("/quote", { quantity: Number(quantity), method })); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function create() {
    const body = pending || { request_id: crypto.randomUUID().replaceAll("-", ""), quantity: quote.quantity, method: quote.method, price_fen: quote.price_fen, credit_cny: quote.credit_cny };
    sessionStorage.setItem(key, JSON.stringify(body)); setPending(body); setBusy(true); setError("");
    try {
      const d = await request("", body); setOrder(d); setQuote(null); setPending(null); sessionStorage.removeItem(key);
      const records = await request(""); setHistory(records.orders);
    } catch (e) {
      setError(e.message);
      if ([400, 409, 422].includes(e.status)) { sessionStorage.removeItem(key); setPending(null); setQuote(null); }
    } finally { setBusy(false); }
  }
  const stateName = state => ({ paid: t("充值成功", "Payment received"), pending: t("等待支付", "Awaiting payment"), starting: t("支付订单创建中", "Creating checkout"), unknown: t("支付订单状态待核实", "Checking checkout status") }[state] || state);
  return <div className="veil" onClick={close}><section className="panel recharge" role="dialog" aria-modal="true" aria-labelledby="rechargeTitle" onClick={e => e.stopPropagation()}>
    <button className="dismiss" onClick={close} aria-label={t("关闭", "Close")}>×</button>
    <h2 id="rechargeTitle">{t("充值 Mega X 钱包", "Top up Mega X wallet")}</h2>
    <p className="sub">{user.display_name} · {user.email}</p>
    {!config && !error && <p role="status">{t("正在读取支付方式…", "Loading payment methods…")}</p>}
    {config && !config.ready && <p role="status">{t("在线充值暂未开放，当前没有可用的支付渠道。", "Online top-up is not available. No payment channel is currently enabled.")}</p>}
    {config?.ready && !order && <form onSubmit={price}>
      <label>{t("钱包到账额度", "Wallet credit")}<select value={quantity} onChange={e => { setQuantity(e.target.value); setQuote(null); }} disabled={busy || !!pending}>
        {config.options.map(o => <option key={o.quantity} value={o.quantity}>¥{o.credit_cny}</option>)}</select></label>
      <label>{t("支付方式", "Payment method")}<select value={method} onChange={e => { setMethod(e.target.value); setQuote(null); }} disabled={busy || !!pending}>
        {config.methods.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      {!quote && !pending && <button className="cta" disabled={busy || !quantity || !method}>{t("核对支付金额", "Review payment")}</button>}
    </form>}
    {quote && !pending && <div className="checkoutReview"><p>{t("钱包到账", "Wallet credit")}: ¥{quote.credit_cny}<br/>{t("实际支付", "Payment")}: ¥{yuan(quote.price_fen)}</p>
      <button className="cta" disabled={busy} onClick={create}>{t("创建支付订单", "Create checkout")}</button></div>}
    {pending && <p>{t("上一笔请求结果尚未确认，请恢复原订单。", "Restore the previous checkout request.")}<button disabled={busy} onClick={create}>{t("恢复原订单", "Restore checkout")}</button></p>}
    {order && <section className="checkoutReview" role="status"><h3>{stateName(order.state)}</h3><p>{t("钱包到账", "Wallet credit")}: ¥{order.credit_cny} · {t("支付金额", "Payment")}: ¥{yuan(order.price_fen)}</p>
      {order.state === "pending" && order.checkout && <form action={order.checkout.url} method="POST" target="_blank" rel="noopener noreferrer">
        {Object.entries(order.checkout.fields).map(([name, value]) => <input type="hidden" key={name} name={name} value={String(value)}/>)}
        <button className="cta">{t("前往安全收银台支付", "Continue to secure checkout")}</button></form>}
      {order.state === "pending" && <><p className="sub">{t("付款后查询结果，确认到账后可兑换游戏币。", "Check the result after paying, then exchange your wallet balance for game currency.")}</p><button disabled={busy} onClick={() => check(order.id)}>{t("查询支付结果", "Check payment status")}</button></>}
      {order.state === "paid" && <a className="cta" href={localizedHref("/fann-gaming-ai/#exchange")}>{t("兑换游戏币", "Buy game currency")}</a>}
      <small>{t("订单号", "Order")}: {order.id}</small></section>}
    {error && <p role="alert">{error}</p>}
    <h3>{t("充值记录", "Top-up history")}</h3>
    {!history.length && <p className="sub">{t("暂无充值记录", "No top-ups yet")}</p>}
    <div className="rechargeHistory">{history.map(row => <button key={row.id} className="back" disabled={busy} onClick={() => check(row.id)}>¥{row.credit_cny} · {stateName(row.state)}</button>)}</div>
  </section></div>;
}
