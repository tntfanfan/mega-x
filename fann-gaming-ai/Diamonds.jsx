import { ui as __ui } from "../i18n/runtime";
import React, { useEffect, useRef, useState } from "react";
import { Gem } from "lucide-react";

// Shared by the game runner and its store detail page.
export default function Diamonds({
  user,
  t,
  api,
  home,
  close,
  onPaid,
  jade = false,
}) {
  const game = jade ? "wyqxx" : "guandan";
  const key = game + ":order:" + user.id;
  const [data, set] = useState(null);
  const [amount, enter] = useState("1");
  const [order, review] = useState(null);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const sending = useRef(false);
  const version = useRef(0);
  const paid = useRef(null);
  const endpoint = "billing/" + game;
  const rate = jade ? data?.jade_rate : data?.diamond_rate;
  const symbol = jade ? __ui("仙玉") : "♦";
  const delivery = data?.delivery;
  const points = /^[1-9][0-9]{0,3}$/.test(amount) ? Number(amount) : 0;
  const valid = data && points > 0 && points <= Math.min(data.points, 1000);
  const unit = __ui("测试点");
  const gem = jade
    ? __ui("测试仙玉")
    : __ui("测试钻石");

  function accept(info) {
    if (info.account !== user.id || info.test !== true)
      throw Error(__ui("账号已变更，请刷新"));
    const d = info.delivery;
    if (d) {
      review(null);
      if (d.delivered) {
        sessionStorage.removeItem(key);
        if (paid.current !== d.request_id) {
          paid.current = d.request_id;
          onPaid?.();
        }
      } else sessionStorage.setItem(key, d.request_id);
    }
    set(info);
  }
  async function refresh() {
    if (sending.current) return;
    const seq = ++version.current;
    try {
      const id = sessionStorage.getItem(key);
      const result = await api(
        endpoint + (id ? "?request_id=" + encodeURIComponent(id) : ""),
      );
      if (seq === version.current) {
        accept(result);
        fail("");
      }
    } catch (e) {
      if (seq === version.current) fail(e.message);
    }
  }
  useEffect(() => {
    refresh();
    return () => {
      version.current++;
    };
  }, []);
  useEffect(() => {
    if (delivery || order) return;
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [delivery, order]);
  useEffect(() => {
    if (!delivery || delivery.delivered) return;
    const timer = setInterval(refresh, 2200);
    return () => clearInterval(timer);
  }, [delivery?.request_id, delivery?.delivered]);

  async function submit() {
    if (sending.current || !order) return;
    version.current++;
    sending.current = true;
    wait(true);
    fail("");
    try {
      sessionStorage.setItem(key, order.request_id);
      const result = await api(endpoint, order);
      accept(result);
    } catch (e) {
      fail(e.message);
    } finally {
      sending.current = false;
      wait(false);
    }
  }

  return (
    <div className="wallet diamondWallet">
      <div className="diamondInfo">
        <small className="badge">
          {__ui("仅限测试服 · 不扣正式余额")}
        </small>
        <h2>
          <Gem size={22} />{" "}
          {jade
            ? __ui("我要去修行 · 兑换仙玉")
            : __ui("掼蛋 · 兑换钻石")}
        </h2>
        <p className="walletNote">
          {__ui("到账账号")}　{user.display_name || user.email}
        </p>
        {data && (
          <div className="balance">
            <div>
              {__ui("可用测试点")}
              <strong>{data.points}</strong>
            </div>
            <div>
              {__ui("每点可兑换")}
              <strong>
                {rate} {symbol}
              </strong>
            </div>
          </div>
        )}
      </div>
      <div className="diamondAction">
        {error && (
          <div role="alert">
            {error}{" "}
            <button className="link" onClick={refresh}>
              {__ui("核对订单")}
            </button>
          </div>
        )}
        {data && (
          <>
            {delivery ? (
              <div className="step" role="status">
                <div className="receipt">
                  <strong>
                    {delivery.delivered ? "+" : ""}
                    {jade ? delivery.jade : delivery.diamonds} {gem}
                  </strong>
                  <p>
                    {jade
                      ? __ui("已到账，当前仙玉余额 ") +
                        data.jade
                      : delivery.delivered
                        ? __ui("已发至当前账号的掼蛋钱包。")
                        : __ui("已扣测试点，等待游戏确认到账。无需重复提交。")}
                  </p>
                </div>
                <button className="primary" onClick={close}>
                  {__ui("完成")}
                </button>
              </div>
            ) : order ? (
              <div className="step">
                <div className="summary">
                  {__ui("请确认兑换")}
                  <strong>
                    {order.points} {unit} → {order.points * rate} {gem}
                  </strong>
                </div>
                <button className="primary" disabled={busy} onClick={submit}>
                  {busy
                    ? __ui("正在兑换…")
                    : __ui("确认兑换")}
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    review(null);
                    fail("");
                    sessionStorage.removeItem(key);
                    refresh();
                  }}
                >
                  {__ui("返回修改")}
                </button>
              </div>
            ) : (
              <>
                <label htmlFor="diamond-points">
                  {__ui("兑换点数")}
                </label>
                <div className="amount">
                  <input
                    id="diamond-points"
                    value={amount}
                    inputMode="numeric"
                    maxLength={4}
                    onChange={(e) => enter(e.target.value)}
                  />
                  <b>
                    → {points * rate} {symbol}
                  </b>
                </div>
                <button
                  className="primary"
                  disabled={!valid}
                  onClick={() =>
                    review({
                      account: user.id,
                      points,
                      request_id: crypto.randomUUID(),
                    })
                  }
                >
                  {!points || points > 1000
                    ? __ui("请输入 1 至 1000 的整数")
                    : points > data.points
                      ? __ui("可用点数不足")
                      : __ui("核对兑换")}
                </button>
                <div className="diamondLinks">
                  <a
                    className="link"
                    href={home + "#wallet"}
                    target="_blank"
                    rel="noopener"
                  >
                    {__ui("去钱包充值测试点")}
                  </a>
                  <button className="link" onClick={refresh}>
                    {__ui("刷新余额")}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
