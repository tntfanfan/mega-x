import React, { useEffect, useState } from "react";
import "./GameCredits.css";
const terminal = new Set(["delivered", "refunded", "rejected"]);
const money = fen => (fen / 100).toFixed(2);

export default function GameCommerce({ api, t, home, userId, admin = false, initialGame, onBack }) {
  const storageKey = `megax-commerce:${admin ? "admin" : "player"}:${userId}`;
  const [games, setGames] = useState([]), [game, setGame] = useState(""), [currency, setCurrency] = useState("");
  const [defaultReady, setReady] = useState(false), [wallet, setWallet] = useState(null);
  const [query, setQuery] = useState(""), [accounts, setAccounts] = useState([]), [account, setAccount] = useState(null);
  const [characters, setCharacters] = useState([]), [player, setPlayer] = useState(""), [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState(""), [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [review, setReview] = useState(false);
  const [receipt, setReceipt] = useState(null), [history, setHistory] = useState([]), [version, refresh] = useState(0);
  const [pending, setPending] = useState(() => { try { return JSON.parse(sessionStorage.getItem(storageKey)) || null; } catch { return null; } });
  const selected = games.find(g => g.id === game), role = characters.find(r => r.id === player), unit = selected?.currencies[currency];
  const ready = selected?.exchange_ready ?? defaultReady;
  const validAmount = /^\d+$/.test(amount) && Number(amount) >= 1 && Number(amount) <= (admin ? 1000000 : 1000);
  const valid = !!role && validAmount && (admin ? !!account && !!reason.trim() : ready);
  const count = Number(amount) * (admin ? 1 : unit?.per_yuan || 0);
  const walletUrl = home.replace(/fann-gaming-ai\/$/, "account/?view=wallet&recharge=1");
  function remember(value) { if (value) sessionStorage.setItem(storageKey, JSON.stringify(value)); else sessionStorage.removeItem(storageKey); setPending(value); }
  useEffect(() => {
    let live = true;
    api("commerce/catalog").then(d => {
      if (!live) return;
      setGames(d.games); setReady(d.exchange_ready);
      const first = d.games.find(g => g.id === initialGame) || d.games[0];
      setGame(first?.id || ""); setCurrency(Object.keys(first?.currencies || {})[0] || "");
    }).catch(e => live && setError(e.message));
    return () => { live = false; };
  }, []);
  useEffect(() => {
    let live = true;
    api("commerce/orders").then(d => live && setHistory(d.orders)).catch(e => live && setError(e.message));
    if (!admin) api("auth/wallet").then(d => live && setWallet(d)).catch(() => {});
    return () => { live = false; };
  }, [version]);
  useEffect(() => {
    let live = true;
    setCharacters([]); setPlayer(""); setReview(false);
    if (!game || (admin && !account)) return;
    setLoading(true);
    api(admin ? `commerce/admin/accounts/${account.id}/characters/${game}` : `commerce/characters/${game}`)
      .then(d => { if (live) { setCharacters(d.characters); setPlayer(d.characters[0]?.id || ""); } })
      .catch(e => live && setError(e.message)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [game, account, version]);
  useEffect(() => {
    if (!pending?.orderId || busy) return;
    let live = true;
    api(`commerce/orders/${pending.orderId}`).then(o => { if (live) { showOrder(o); if (terminal.has(o.state)) remember(null); } }).catch(e => live && setError(e.message));
    return () => { live = false; };
  }, [pending?.orderId, busy]);
  function showOrder(order) {
    setReceipt(order);
    setHistory(previous => previous.some(item => item.id === order.id)
      ? previous.map(item => item.id === order.id ? order : item)
      : [order, ...previous].slice(0, 50));
    refresh(v => v + 1);
  }
  async function search(e) {
    e.preventDefault(); setBusy(true); setError(""); setAccounts([]); setAccount(null);
    try { const d = await api("commerce/admin/accounts?q=" + encodeURIComponent(query.trim())); setAccounts(d.accounts); if (!d.accounts.length) setError(t("没有找到匹配账号", "No matching accounts")); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function submit(existing) {
    const command = existing || pending || { path: admin ? "commerce/admin/grants" : "commerce/orders", body: {
      request_id: crypto.randomUUID().replaceAll("-", ""), game, player, currency,
      ...(admin ? { account: account.id, amount: Number(amount), reason: reason.trim() } : { yuan: Number(amount) }) } };
    remember(command); setBusy(true); setError(""); setReview(false);
    try {
      const order = await api(command.orderId ? `commerce/orders/${command.orderId}/retry` : command.path, command.orderId ? {} : command.body);
      showOrder(order); remember(terminal.has(order.state) ? null : { ...command, orderId: order.id });
      if (terminal.has(order.state)) { setAmount(""); setReason(""); }
    } catch (e) { setError(e.message); if (!command.orderId && [400,404,409,422].includes(e.status)) remember(null); }
    finally { setBusy(false); }
  }
  const stateName = state => ({ delivered: t("已到账", "Delivered"), refunded: t("已退款", "Refunded"), rejected: t("未发放", "Rejected"), created: t("待付款", "Awaiting payment"), insufficient: t("余额不足", "Insufficient balance"), paid: t("等待到账确认", "Confirming delivery"), payment_pending: t("付款确认中", "Confirming payment"), refund_pending: t("退款确认中", "Confirming refund") }[state] || state);
  return <main className="wrap gameCredits">
    {onBack ? <button type="button" onClick={onBack}>← {t("返回游戏", "Back to game")}</button> :
      <a href={home}>← {t("返回商店", "Back to games")}</a>}
    <h1>{admin ? t("游戏币管理", "Game currency management") : t("兑换游戏币", "Buy game currency")}</h1>
    <p>{admin ? t("搜索账号，选择该账号的角色后发放游戏币。此操作不扣玩家钱包，操作原因会记录在订单中。", "Find an account and choose its character. Grants do not debit the player's wallet and are audited.") : t("选择自己的游戏角色，核对金额后使用 Mega X 钱包兑换。", "Choose your character and pay with your Mega X wallet.")}</p>
    {!admin && <p>{t("钱包余额", "Wallet balance")}: {wallet?.status === "ready" ? `¥${wallet.balance_cny}` : "—"}　<a href={walletUrl}>{t("充值钱包", "Top up wallet")}</a></p>}
    {!admin && !ready && <p role="status">{t("钱包兑换暂未开放。你可以查看角色和兑换比例，开放后再付款。", "Wallet purchases are not available yet. You can view your characters and exchange rates.")}</p>}
    {admin && <form className="accountSearch" onSubmit={search}>
      <label>{t("搜索账号", "Find account")}<input value={query} onChange={e => setQuery(e.target.value)} placeholder={t("输入邮箱或昵称", "Email or display name")} minLength={2} maxLength={128} required disabled={busy || !!pending}/></label>
      <button className="primary" disabled={busy || !!pending}>{t("搜索", "Search")}</button>
      <div className="accountResults">{accounts.map(a => <button key={a.id} type="button" aria-pressed={account?.id === a.id} disabled={busy || !!pending} onClick={() => { setAccount(a); setReview(false); setError(""); }}><strong>{a.display_name}</strong><span>{a.email}</span></button>)}</div>
    </form>}
    <form onSubmit={e => { e.preventDefault(); if (valid) setReview(true); }}>
      <fieldset disabled={busy || !!pending}>
        {admin && account && <p>{t("已选账号", "Selected account")}: {account.display_name} · {account.email}</p>}
        <label>{t("游戏", "Game")}<select value={game} onChange={e => { setGame(e.target.value); setCurrency(Object.keys(games.find(g => g.id === e.target.value).currencies)[0]); }}>{games.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label>{t("角色 / 存档", "Character / save")}<select aria-label={t("角色 / 存档", "Character / save")} required value={player} disabled={loading || !characters.length} onChange={e => { setPlayer(e.target.value); setReview(false); }}>
          {!characters.length && <option value="">{loading ? t("正在读取角色…", "Loading characters…") : t("暂无可选角色", "No characters available")}</option>}
          {characters.map(r => <option key={r.id} value={r.id}>{r.name} · {r.detail}</option>)}</select></label>
        {game && (!admin || account) && !loading && !characters.length && <p>{t("这个账号还没有该游戏的角色或存档，请先进入游戏创建。", "Enter this game first to create a character or save.")}</p>}
        <label>{t("币种", "Currency")}<select value={currency} onChange={e => { setCurrency(e.target.value); setReview(false); }}>{Object.entries(selected?.currencies || {}).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}</select></label>
        {role && <p>{t("当前游戏币", "Current balance")}: {role.balances?.[currency] ?? "—"} {unit?.name}</p>}
        {!admin && unit && <p>¥1 = {game === "wyqxx" && t("1 点 = ", "1 point = ")}{unit.per_yuan} {unit.name}</p>}
        <label>{admin ? t("发放数量", "Grant amount") : t("使用钱包金额（元）", "Wallet amount (CNY)")}<input required type="number" min="1" max={admin ? "1000000" : "1000"} step="1" value={amount} onChange={e => { setAmount(e.target.value); setReview(false); }}/></label>
        {admin && <label>{t("操作原因", "Reason")}<input required value={reason} onChange={e => { setReason(e.target.value); setReview(false); }} maxLength={200}/></label>}
        {!admin && validAmount && <p>{t("预计到账", "You receive")}: {count} {unit?.name}</p>}
      </fieldset>
      {!pending && !review && <button className="primary" disabled={busy || !valid}>{t("核对订单", "Review order")}</button>}
      {review && <section className="orderReview" aria-label={t("确认订单", "Confirm order")}>
        <h2>{t("确认订单", "Confirm order")}</h2><p>{account?.display_name} {account?.email}<br/>{selected?.name} · {role?.name}<br/>+{count} {unit?.name}</p>
        <p>{admin ? t("玩家钱包不扣款", "No wallet debit") : `${t("将扣除钱包余额", "Wallet charge")}: ¥${money(Number(amount) * 100)}`}</p>
        <button type="button" className="primary" disabled={busy} onClick={() => submit()}>{admin ? t("确认发放", "Confirm grant") : t("确认扣款并兑换", "Pay and exchange")}</button>
        <button type="button" className="secondary" onClick={() => setReview(false)}>{t("返回修改", "Edit")}</button>
      </section>}
      {pending && <p>{t("有一笔订单正在确认，重试不会重复扣款或发币。", "An order is pending. Retrying uses the same payment and delivery identifiers.")}<button type="button" className="primary" disabled={busy} onClick={() => submit()}>{t("重试原订单", "Retry order")}</button></p>}
    </form>
    {error && <p role="alert">{error}</p>}
    {receipt && <section role="status"><strong>{stateName(receipt.state)}</strong><p>{receipt.recipient.name} · {receipt.amount} {games.find(g => g.id === receipt.game)?.currencies[receipt.currency]?.name || receipt.currency}<br/>{receipt.message}<br/>{t("订单号", "Order")}: {receipt.id}</p></section>}
    <h2>{t("我的订单", "My orders")}</h2><div className="commerceHistory">{!history.length && <p>{t("暂无订单", "No orders yet")}</p>}
      {history.map(o => <article key={o.id}><strong>{o.recipient.name} · {o.amount} {games.find(g => g.id === o.game)?.currencies[o.currency]?.name || o.currency}</strong><span>{stateName(o.state)} · {o.kind === "grant" ? t("管理员发放", "Admin grant") : `¥${money(o.price_fen)}`}</span><small>{o.created_at} · {o.id}</small>
        {!terminal.has(o.state) && <button disabled={busy || (!!pending && pending.orderId !== o.id)} onClick={() => submit({ orderId: o.id })}>{t("查询并重试", "Check and retry")}</button>}</article>)}
    </div>
  </main>;
}
