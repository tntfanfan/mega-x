import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Gamepad2,
  History,
  MessagesSquare,
  RefreshCw,
  Sparkles,
  WalletCards,
} from "lucide-react";
import SandboxSummary from "../console/src/components/SandboxSummary.jsx";
import "./sandbox.css";

function PaymentIcon({ kind }) {
  return kind === "wechat" ? (
    <span className="mxChannel wx">
      <MessagesSquare size={20} />
    </span>
  ) : (
    <span className="mxChannel ali">支</span>
  );
}

function TopUp({ wallet, t, send, busy, names }) {
  const [amount, enter] = useState("10");
  const [channel, choose] = useState("wechat");
  const [receipt, show] = useState(null);
  const attempt = useRef(null);
  const ready = /^(?:[1-9][0-9]{0,2}|1000)$/.test(amount);
  const order = wallet.pending;
  const pt = t("测试点", "test pts");
  async function create(e) {
    e.preventDefault();
    if (busy || !ready) return;
    attempt.current ??= crypto.randomUUID();
    show(null);
    const data = await send("orders", {
      request_id: attempt.current,
      channel,
      yuan: Number(amount),
    });
    if (data) attempt.current = null;
  }
  async function decide(action) {
    const data = await send("orders/" + order.id, { action });
    if (data) {
      attempt.current = null;
      show(data);
    }
  }
  if (order)
    return (
      <div className="mxConfirm">
        <h2>{t("模拟收银台", "Test checkout")}</h2>
        <div className="mxMethod">
          <PaymentIcon kind={order.kind} />
          {names[order.kind]}
        </div>
        <strong>¥{order.points}.00</strong>
        <p>
          {t("确认后到账", "Receive")} {order.points} {pt}
        </p>
        <div className="mxOrder">
          <span>{t("订单号", "Order")}</span>
          <code>{order.id}</code>
        </div>
        <div className="mxOrder">
          <span>{t("有效期至", "Expires")}</span>
          {new Date(order.expires * 1000).toLocaleTimeString()}
        </div>
        <button
          className="mxPay"
          disabled={busy}
          onClick={() => decide("simulate")}
        >
          {t("确认模拟付款", "Simulate payment")} · ¥{order.points}
        </button>
        <button
          className="mxCancel"
          disabled={busy}
          onClick={() => decide("cancel")}
        >
          {t("取消订单", "Cancel order")}
        </button>
      </div>
    );
  if (receipt?.state === "paid")
    return (
      <div className="mxConfirm" role="status">
        <CheckCircle2 className="mxSuccess" size={42} />
        <h2>{t("模拟充值成功", "Test top-up complete")}</h2>
        <strong>
          +{receipt.credited} {pt}
        </strong>
        <p>
          {t(
            "AI Native 和游戏商店都可以使用这笔余额。",
            "Use these points in AI Native and the game store.",
          )}
        </p>
        <button className="mxPay" onClick={() => show(null)}>
          {t("继续充值", "Add more points")}
        </button>
      </div>
    );
  return (
    <form onSubmit={create} className="mxAdd">
      <h2>{t("自助充值", "Add test funds")}</h2>
      {receipt && (
        <p role="status">
          {receipt.state === "cancelled"
            ? t("已取消，余额未变。", "Order cancelled. No changes.")
            : t("订单已过期，请重新下单。", "Order expired. Try again.")}
        </p>
      )}
      <div className="mxAmounts">
        {[1, 10, 50, 100].map((n) => (
          <button
            disabled={busy}
            key={n}
            type="button"
            aria-pressed={amount === String(n)}
            onClick={() => {
              enter(String(n));
              attempt.current = null;
            }}
          >
            ¥{n}
          </button>
        ))}
      </div>
      <label className="mxInput">
        <span>¥</span>
        <input
          inputMode="numeric"
          aria-label={t("充值金额", "Top-up amount")}
          autoComplete="off"
          maxLength={4}
          disabled={busy}
          value={amount}
          onChange={(e) => {
            enter(e.target.value);
            attempt.current = null;
          }}
        />
        <span>
          {ready
            ? "+" + amount + " " + pt
            : t("1 至 1000 整数", "1–1,000 whole")}
        </span>
      </label>
      <h3>{t("选择模拟支付方式", "Choose a simulated method")}</h3>
      <div className="mxWays">
        {["wechat", "alipay"].map((k) => (
          <button
            type="button"
            key={k}
            disabled={busy}
            aria-pressed={channel === k}
            onClick={() => {
              choose(k);
              attempt.current = null;
            }}
          >
            <PaymentIcon kind={k} />
            {names[k]}
            {channel === k && <Check size={16} />}
          </button>
        ))}
      </div>
      <button className="mxPay" disabled={busy || !ready}>
        {t("前往模拟收银台", "Test checkout")}
        {ready && " · ¥" + amount}
      </button>
    </form>
  );
}

function Activity({ wallet, t, names, english }) {
  const state = {
    pending: t("待付款", "Pending"),
    delivering: t("钻石到账中","Delivering diamonds"),
    cancelled: t("已取消", "Cancelled"),
    expired: t("已过期", "Expired"),
  };
  return (
    <section className="mxBox mxActivity">
      <h2>
        <History size={20} />
        {t("最近明细", "Recent activity")}
      </h2>
      {!wallet.history.length && (
        <p>
          {t(
            "充值和消费记录将显示在这里。",
            "Top-ups and usage will appear here.",
          )}
        </p>
      )}
      {wallet.history.map((row) => (
        <details key={row.kind + row.id}>
          <summary>
            <span>
              {names[row.kind] || row.kind}
              {row.target && " · " + row.target + (row.kind === "guandan" ? " ♦" : row.kind === "wyqxx" ? t(" 仙玉"," jade") : "")}
              <small>
                {new Date(row.stamp * 1000).toLocaleString(
                  english ? "en-GB" : "zh-CN",
                  {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  },
                )}
              </small>
            </span>
            {row.state === "paid" ? (
              <b className={row.points > 0 ? "in" : ""}>
                {row.points > 0 ? "+" : ""}
                {row.points}
              </b>
            ) : (
              <small>
                {state[row.state]} · {row.state==="delivering" ? row.points : "¥"+row.points}
              </small>
            )}
            <ChevronRight size={15} />
          </summary>
          <code>{row.id}</code>
        </details>
      ))}
    </section>
  );
}

export default function SandboxWallet({ user, api, t, english, home, page }) {
  const [wallet, update] = useState(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const seq = useRef(0),
    posting = useRef(false);
  const isAI = page === "ai-native";
  const title = isAI ? "AI Native" : t("Mega X 钱包", "Mega X Wallet");
  const names = {
    wechat: t("微信支付", "WeChat Pay"),
    alipay: t("支付宝", "Alipay"),
    ai: t("AI Native · 摘要", "AI Native · Summary"),
    "metal-max": "Metal Max",
    guandan: t("掼蛋","Guandan"),
    wyqxx: t("我要去修行","Cultivation Journey"),
  };
  function accept(data) {
    if (data?.test !== true || data.account !== user.id) {
      update(null);
      throw Error(t("账号已变更，请刷新", "Account changed. Reload the page."));
    }
    update(data);
  }
  const refresh = useCallback(async () => {
    if (posting.current) return;
    const n = ++seq.current;
    try {
      const data = await api("billing");
      if (n === seq.current) {
        accept(data);
        fail("");
      }
    } catch (e) {
      if (n === seq.current) fail(e.message);
    }
  }, [user.id]);
  useEffect(() => {
    document.title = title + t(" · 测试环境", " · Sandbox");
  }, [title]);
  useEffect(() => {
    let stream;
    if (window.EventSource) {
      stream = new EventSource("/store-test/store-api/watch/metal-max");
      stream.onmessage = refresh;
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      seq.current++;
      stream?.close();
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  useEffect(() => {
    if (!wallet?.pending) return;
    const timer = setTimeout(
      refresh,
      Math.max(1000, wallet.pending.expires * 1000 - Date.now() + 500),
    );
    return () => clearTimeout(timer);
  }, [wallet?.pending, refresh]);
  async function send(path, payload) {
    if (posting.current) return;
    posting.current = true;
    seq.current++;
    wait(true);
    fail("");
    try {
      const data = await api("billing/" + path, {
        ...payload,
        account: user.id,
      });
      accept(data);
      return data;
    } catch (e) {
      fail(
        e.message + " " + t("请刷新核对明细。", "Refresh to check activity."),
      );
    } finally {
      posting.current = false;
      wait(false);
    }
  }
  return (
    <div className="mxTest">
      <header>
        <a href={home}>
          <ArrowLeft size={17} />
          {t("游戏商店", "Game store")}
        </a>
        <span>{user.display_name || user.email}</span>
      </header>
      <main>
        <div className="mxTitle">
          <h1>{title}</h1>
          <span>{t("测试环境", "SANDBOX")}</span>
        </div>
        <p>
          {t(
            "仅模拟支付，无需扫码。不会扣款或改变正式余额。",
            "Simulated payments only. No real charges or changes to your live balance.",
          )}
        </p>
        {error && (
          <div className="mxAlert" role="alert">
            {error} <button onClick={refresh}>{t("刷新", "Refresh")}</button>
          </div>
        )}
        {!wallet && !error && <p>{t("正在连接钱包…", "Loading wallet…")}</p>}
        {wallet && (
          <>
            <div className="mxCols">
              <div>
                <section className="mxBox mxAvailable">
                  <h2>
                    <WalletCards size={20} />
                    {t("通用测试余额", "Shared test balance")}
                    <button
                      disabled={busy}
                      aria-label={t("刷新余额", "Refresh balance")}
                      onClick={refresh}
                    >
                      <RefreshCw size={16} />
                    </button>
                  </h2>
                  <div>
                    <strong data-testid="points">{wallet.points}</strong>{" "}
                    {t("测试点", "test pts")}
                  </div>
                  <p>
                    {t(
                      "1 元 = 1 测试点",
                      "¥1 = 1 test point",
                    )}
                  </p>
                </section>
                <section className="mxBox mxServices">
                  <a href={isAI ? "#wallet" : "#ai-native"}>
                    {isAI ? <WalletCards /> : <Sparkles />}
                    <span>
                      {isAI ? t("钱包充值", "Add funds") : "AI Native"}
                      <small>
                        {isAI
                          ? t("微信支付 · 支付宝", "WeChat Pay · Alipay")
                          : t("提取摘要", "Extract a summary") +
                            " · " +
                            wallet.ai_cost +
                            " " +
                            t("点 / 次", "pt / run")}
                      </small>
                    </span>
                    <ChevronRight />
                  </a>
                  <a href="#exchange">
                    <Gamepad2 />
                    <span>
                      {t("游戏商店", "Game store")}
                      <small>
                        {t(
                          "Metal Max · 1 点兑换 10 测试 ISC",
                          "Metal Max · 10 test ISC per point",
                        )}
                      </small>
                    </span>
                    <ChevronRight />
                  </a>
                  <a href="#diamonds">
                    <Gamepad2/>
                    <span>{t("掼蛋 · 兑换钻石","Guandan · Diamonds")}
                      <small>{t("1 点兑换 ","Per point · ")}{wallet.diamond_rate}{t(" 颗测试钻石"," test diamonds")}</small>
                    </span>
                    <ChevronRight/>
                  </a>
                  {wallet.jade_rate && <a href="#jade">
                    <Gamepad2/>
                    <span>{t("我要去修行 · 兑换仙玉","Cultivation Journey · Jade")}
                      <small>{t("1 点兑换 ","Per point · ")}{wallet.jade_rate}{t(" 测试仙玉"," test jade")}</small>
                    </span>
                    <ChevronRight/>
                  </a>}
                </section>
              </div>
              <section className="mxBox mxAction" aria-busy={busy}>
                {isAI ? (
                  <SandboxSummary {...{ t, wallet, send, busy }} />
                ) : (
                  <TopUp {...{ t, wallet, send, busy, names }} />
                )}
              </section>
            </div>
            <Activity {...{ wallet, t, names, english }} />
          </>
        )}
      </main>
    </div>
  );
}
