import { ui as __ui } from "../i18n/runtime";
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
      throw Error(__ui("账号已变更，请重新进入游戏"));
    }
    const target = data.roles.find((r) => r.role === role);
    if (!target) throw Error(__ui("未找到当前角色，请重新同步"));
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
            throw Error(__ui("请返回商店同步角色后重试"));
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
        {state.coins.toLocaleString()} {__ui("测试 ISC")}
      </span>}
      <button className="testOpen" aria-expanded={opened} onClick={() => open(!opened)}>
        <WalletCards size={17} />{__ui("测试兑换")}
      </button>
      {opened && <div className="testFlyout" role="dialog" aria-label={__ui("测试兑换")}>
        <div className="testHead">
          <strong>{__ui("测试钱包")}</strong>
          <button aria-label={__ui("关闭")} onClick={() => open(false)}><X size={18} /></button>
        </div>
        {!role ? <p>{__ui("请先在游戏中选择角色并进入世界。")}</p>
        : !state ? !error && <p>{__ui("正在同步角色…")}</p> :
          <>
            <div className="testLine"><span>{state.name}</span><strong>{state.coins.toLocaleString()} {__ui("测试 ISC")}</strong></div>
            <div className="testLine"><span>{__ui("可用测试点")}</span><strong>{state.points}</strong></div>
            <p>{__ui("只使用隔离账本，官网余额和正式游戏币不会变动。")}</p>
            <button className="testConfirm" disabled={busy || !state.points} onClick={redeem}>
              {busy ? __ui("正在兑换…") : !state.points ? __ui("测试点已用完") :
                t(`用 1 测试点兑换 ${state.rate} ISC`, `1 test point → ${state.rate} ISC`)}
            </button>
          </>}
        {error && <p role="alert">{error} <button onClick={() => retry(version + 1)}>{__ui("重新同步")}</button></p>}
      </div>}
    </div>
  );
}
