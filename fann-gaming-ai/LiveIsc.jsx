import React, { useEffect, useRef, useState } from "react";
import { WalletCards, X } from "lucide-react";

// This component only knows the test wallet. The game supplies the selected
// character ID, while the authenticated store verifies ownership and amounts.
export default function LiveIsc({ user, role, frame, origin, api, t, prefix, lang, rosterReady }) {
  const [state, update] = useState(null);
  const [opened, open] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [version, retry] = useState(0);
  const last = useRef(null);
  const live = useRef(false);
  const submitting = useRef(false);
  const key = "fann-test-isc-" + user.id + "-" + role;

  function accept(data) {
    if (!live.current) return;
    if (!data.test || data.game !== "metal-max" || data.account !== user.id) {
      update(null);
      throw Error(t("账号已变更，请重新进入游戏", "Account changed. Reopen the game."));
    }
    const target = data.roles.find((r) => r.role === role);
    if (!target) throw Error(t("未找到当前角色，请重新同步", "Sync your pilot again."));
    // A top-up can raise the point balance. Ignore delayed snapshots by revision.
    if (last.current && (data.revision < last.current.revision ||
        target.coins < last.current.coins)) return;
    const next = { ...target, points: data.points, rate: data.rate, revision: data.revision };
    last.current = next;
    update(next);
    const pending = sessionStorage.getItem(key);
    if (pending && data.orders.some((o) => o.request_id === pending)) {
      sessionStorage.removeItem(key);
    }
    frame.current?.contentWindow?.postMessage(
      { type: "fann:test-isc", role, coins: target.coins, lang }, origin,
    );
    fail("");
  }

  useEffect(() => {
    live.current = true;
    if (!role) return () => { live.current = false; };
    let active = true, stream;
    const read = async (initial) => {
      try {
        let data = await api("wallet/metal-max");
        if (!active) return;
        if (initial && data.account === user.id && !data.roles.some(r => r.role === role)) {
          if (!rosterReady)
            throw Error(t("请返回商店同步角色后重试", "Sync pilots in the store and try again."));
          // A new pilot can be created after the pre-login roster was fetched.
          data = await api("roles/metal-max", {});
        }
        if (active) accept(data);
      } catch (e) {
        if (active) fail(e.message);
      }
    };
    const refresh = () => read(false);
    read(true).then(() => {
      if (!active) return;
      if (window.EventSource) {
        stream = new EventSource(prefix + "/store-api/watch/metal-max");
        stream.onmessage = refresh;
      }
      window.addEventListener("focus", refresh);
    });
    return () => {
      active = live.current = false;
      stream?.close();
      window.removeEventListener("focus", refresh);
    };
  }, [role, version]);

  async function redeem() {
    if (!state || !state.points || submitting.current) return;
    submitting.current = true;
    wait(true);
    fail("");
    try {
      const id = sessionStorage.getItem(key) || crypto.randomUUID();
      sessionStorage.setItem(key, id);
      const data = await api("exchange", {
        account: user.id, game: "metal-max", role, points: 1, request_id: id,
      });
      if (!live.current) return;
      accept(data);
      sessionStorage.removeItem(key);
      open(false);
    } catch (e) {
      if (live.current) fail(e.message);
    } finally {
      submitting.current = false;
      if (live.current) wait(false);
    }
  }

  return (
    <div className="testIsc">
      {state && <span className="testAmount" aria-live="polite">
        <span>{state.name}</span>
        {state.coins.toLocaleString()} {t("测试 ISC", "test ISC")}
      </span>}
      <button className="testOpen" aria-expanded={opened} onClick={() => open(!opened)}>
        <WalletCards size={17} />{t("测试兑换", "Test exchange")}
      </button>
      {opened && <div className="testFlyout" role="dialog" aria-label={t("测试兑换", "Test exchange")}>
        <div className="testHead">
          <strong>{t("测试钱包", "Test wallet")}</strong>
          <button aria-label={t("关闭", "Close")} onClick={() => open(false)}><X size={18} /></button>
        </div>
        {!role ? <p>{t("请先在游戏中选择角色并进入世界。", "Select a pilot and enter the game first.")}</p>
        : !state ? !error && <p>{t("正在同步角色…", "Syncing pilot…")}</p> :
          <>
            <div className="testLine"><span>{state.name}</span><strong>{state.coins.toLocaleString()} {t("测试 ISC", "test ISC")}</strong></div>
            <div className="testLine"><span>{t("可用测试点", "Test points")}</span><strong>{state.points}</strong></div>
            <p>{t("只使用隔离账本，官网余额和正式游戏币不会变动。", "Only test credits are used. Your live balances stay unchanged.")}</p>
            <button className="testConfirm" disabled={busy || !state.points} onClick={redeem}>
              {busy ? t("正在兑换…", "Sending…") : !state.points ? t("测试点已用完", "No test points left") :
                t(`用 1 测试点兑换 ${state.rate} ISC`, `1 test point → ${state.rate} ISC`)}
            </button>
          </>}
        {error && <p role="alert">{error} <button onClick={() => retry(version + 1)}>{t("重新同步", "Retry")}</button></p>}
      </div>}
    </div>
  );
}
