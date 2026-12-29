import React, { useEffect, useState } from "react";
import "./GameCredits.css";

export default function GameCredits({ api, t, home, userId }) {
  const storageKey = "megax-admin-credit:" + userId;
  const [games, setGames] = useState([]), [game, setGame] = useState(""),
    [currency, setCurrency] = useState(""), [player, setPlayer] = useState(""),
    [amount, setAmount] = useState(""), [reason, setReason] = useState(""),
    [pending, setPending] = useState(() => { try { return JSON.parse(sessionStorage.getItem(storageKey)) || null; } catch { return null; } }), [busy, setBusy] = useState(false),
    [error, setError] = useState(""), [receipt, setReceipt] = useState(null);
  useEffect(() => { api("admin/games").then(d => {
    setGames(d.games); setGame(d.games[0]?.id || ""); setCurrency(Object.keys(d.games[0]?.currencies || {})[0] || "");
  }).catch(e => setError(e.message)); }, []);
  useEffect(() => { if (pending) sessionStorage.setItem(storageKey, JSON.stringify(pending)); else sessionStorage.removeItem(storageKey); }, [pending]);
  const selected = games.find(g => g.id === game);
  async function submit(e) {
    e.preventDefault();
    const command = pending || { game, body: { request_id: crypto.randomUUID().replaceAll("-", ""),
      player: player.trim(), currency, amount: Number(amount), reason: reason.trim() } };
    setPending(command); setBusy(true); setError(""); setReceipt(null);
    try {
      const result = await api("admin/credits/" + command.game, command.body);
      setReceipt(result); setPending(null); setAmount(""); setReason("");
    } catch (e) { setError(e.message); if ([400,404,409,422].includes(e.status)) setPending(null); }
    finally { setBusy(false); }
  }
  return <main className="wrap gameCredits">
    <a href={home}>← {t("返回商店", "Back to games")}</a>
    <h1>{t("游戏币管理", "Game currency")}</h1>
    <p>{t("管理员直接充值游戏币。每笔操作记录操作者、玩家、金额和原因，不扣除用户钱包余额。", "Administrator grants are audited and do not debit the user's wallet.")}</p>
    <form className="adminForm" onSubmit={submit}>
      <fieldset disabled={busy || !!pending} style={{display:"grid",gap:16,border:0,padding:0}}>
        <label>{t("游戏", "Game")} <select value={game} onChange={e => {setGame(e.target.value);setCurrency(Object.keys(games.find(g=>g.id===e.target.value).currencies)[0]);setPlayer("");}}>
          {games.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label>{t("币种", "Currency")} <select value={currency} onChange={e=>setCurrency(e.target.value)}>
          {Object.entries(selected?.currencies || {}).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        <label>{t("目标玩家", "Recipient")} <input required value={player} onChange={e=>setPlayer(e.target.value)} placeholder={selected?.target} maxLength={80}/></label>
        <label>{t("数量", "Amount")} <input required type="number" min="1" max="1000000" step="1" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <label>{t("操作原因", "Reason")} <input required value={reason} onChange={e=>setReason(e.target.value)} maxLength={200}/></label>
      </fieldset>
      {pending && <p>{t("订单号", "Order")}: {pending.body.request_id}</p>}
      <button className="primary" disabled={busy || !selected} type="submit">{busy ? t("正在处理…", "Processing…") : pending ? t("使用原订单重试", "Retry this order") : t("确认充值", "Confirm grant")}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {receipt && <p role="status">{t("充值成功", "Credit delivered")} · {receipt.player} · +{receipt.amount} {receipt.currency} · {t("余额", "Balance")}: {receipt.balance} · {receipt.request_id}</p>}
  </main>;
}
