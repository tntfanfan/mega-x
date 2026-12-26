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
  const symbol = jade ? t("仙玉", "jade") : "♦";
  const delivery = data?.delivery;
  const points = /^[1-9][0-9]{0,3}$/.test(amount) ? Number(amount) : 0;
  const valid = data && points > 0 && points <= Math.min(data.points, 1000);
  const unit = t("测试点", "test pts");
  const gem = jade
    ? t("测试仙玉", "test jade")
    : t("测试钻石", "test diamonds");

  function accept(info) {
    if (info.account !== user.id || info.test !== true)
      throw Error(t("账号已变更，请刷新", "Account changed. Please reload."));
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
          {t("仅限测试服 · 不扣正式余额", "TEST SERVER · NO LIVE CHARGE")}
        </small>
        <h2>
          <Gem size={22} />{" "}
          {jade
            ? t("我要去修行 · 兑换仙玉", "Cultivation Journey · Jade")
            : t("掼蛋 · 兑换钻石", "Guandan · Diamonds")}
        </h2>
        <p className="walletNote">
          {t("到账账号", "Recipient")}　{user.display_name || user.email}
        </p>
        {data && (
          <div className="balance">
            <div>
              {t("可用测试点", "Test points")}
              <strong>{data.points}</strong>
            </div>
            <div>
              {t("每点可兑换", "Per point")}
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
              {t("核对订单", "Check order")}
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
                      ? t("已到账，当前仙玉余额 ", "Delivered. Jade balance ") +
                        data.jade
                      : delivery.delivered
                        ? t(
                            "已发至当前账号的掼蛋钱包。",
                            "Delivered to your Guandan wallet.",
                          )
                        : t(
                            "已扣测试点，等待游戏确认到账。无需重复提交。",
                            "Points debited. Waiting for game confirmation. No need to submit again.",
                          )}
                  </p>
                </div>
                <button className="primary" onClick={close}>
                  {t("完成", "Done")}
                </button>
              </div>
            ) : order ? (
              <div className="step">
                <div className="summary">
                  {t("请确认兑换", "Confirm exchange")}
                  <strong>
                    {order.points} {unit} → {order.points * rate} {gem}
                  </strong>
                </div>
                <button className="primary" disabled={busy} onClick={submit}>
                  {busy
                    ? t("正在兑换…", "Sending…")
                    : t("确认兑换", "Confirm exchange")}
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
                  {t("返回修改", "Edit")}
                </button>
              </div>
            ) : (
              <>
                <label htmlFor="diamond-points">
                  {t("兑换点数", "Points to spend")}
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
                    ? t("请输入 1 至 1000 的整数", "Enter 1–1,000 whole points")
                    : points > data.points
                      ? t("可用点数不足", "Insufficient points")
                      : t("核对兑换", "Review exchange")}
                </button>
                <div className="diamondLinks">
                  <a
                    className="link"
                    href={home + "#wallet"}
                    target="_blank"
                    rel="noopener"
                  >
                    {t("去钱包充值测试点", "Top up test points")}
                  </a>
                  <button className="link" onClick={refresh}>
                    {t("刷新余额", "Refresh balance")}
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
