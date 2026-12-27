import { ui as __ui } from "../i18n/runtime";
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
    <span className="mxChannel ali">{__ui("支")}</span>
  );
}

function TopUp({ wallet, t, send, busy, names }) {
  const [amount, enter] = useState("10");
  const [channel, choose] = useState("wechat");
  const [receipt, show] = useState(null);
  const attempt = useRef(null);
  const ready = /^(?:[1-9][0-9]{0,2}|1000)$/.test(amount);
  const order = wallet.pending;
  const pt = __ui("测试点");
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
        <h2>{__ui("模拟收银台")}</h2>
        <div className="mxMethod">
          <PaymentIcon kind={order.kind} />
          {names[order.kind]}
        </div>
        <strong>¥{order.points}.00</strong>
        <p>
          {__ui("确认后到账")} {order.points} {pt}
        </p>
        <div className="mxOrder">
          <span>{__ui("订单号")}</span>
          <code>{order.id}</code>
        </div>
        <div className="mxOrder">
          <span>{__ui("有效期至")}</span>
          {new Date(order.expires * 1000).toLocaleTimeString()}
        </div>
        <button
          className="mxPay"
          disabled={busy}
          onClick={() => decide("simulate")}
        >
          {__ui("确认模拟付款")} · ¥{order.points}
        </button>
        <button
          className="mxCancel"
          disabled={busy}
          onClick={() => decide("cancel")}
        >
          {__ui("取消订单")}
        </button>
      </div>
    );
  if (receipt?.state === "paid")
    return (
      <div className="mxConfirm" role="status">
        <CheckCircle2 className="mxSuccess" size={42} />
        <h2>{__ui("模拟充值成功")}</h2>
        <strong>
          +{receipt.credited} {pt}
        </strong>
        <p>
          {__ui("AI Native 和游戏商店都可以使用这笔余额。")}
        </p>
        <button className="mxPay" onClick={() => show(null)}>
          {__ui("继续充值")}
        </button>
      </div>
    );
  return (
    <form onSubmit={create} className="mxAdd">
      <h2>{__ui("自助充值")}</h2>
      {receipt && (
        <p role="status">
          {receipt.state === "cancelled"
            ? __ui("已取消，余额未变。")
            : __ui("订单已过期，请重新下单。")}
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
          aria-label={__ui("充值金额")}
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
            : __ui("1 至 1000 整数")}
        </span>
      </label>
      <h3>{__ui("选择模拟支付方式")}</h3>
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
        {__ui("前往模拟收银台")}
        {ready && " · ¥" + amount}
      </button>
    </form>
  );
}

function Activity({ wallet, t, names, english }) {
  const state = {
    pending: __ui("待付款"),
    delivering: __ui("钻石到账中"),
    cancelled: __ui("已取消"),
    expired: __ui("已过期"),
  };
  return (
    <section className="mxBox mxActivity">
      <h2>
        <History size={20} />
        {__ui("最近明细")}
      </h2>
      {!wallet.history.length && (
        <p>
          {__ui("充值和消费记录将显示在这里。")}
        </p>
      )}
      {wallet.history.map((row) => (
        <details key={row.kind + row.id}>
          <summary>
            <span>
              {names[row.kind] || row.kind}
              {row.target && " · " + row.target + (row.kind === "guandan" ? " ♦" : row.kind === "wyqxx" ? __ui(" 仙玉") : "")}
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
  const title = isAI ? "AI Native" : __ui("Mega X 钱包");
  const names = {
    wechat: __ui("微信支付"),
    alipay: __ui("支付宝"),
    ai: __ui("AI Native · 摘要"),
    "metal-max": "Metal Max",
    guandan: __ui("掼蛋"),
    wyqxx: __ui("我要去修行"),
  };
  function accept(data) {
    if (data?.test !== true || data.account !== user.id) {
      update(null);
      throw Error(__ui("账号已变更，请刷新"));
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
    document.title = title + __ui(" · 测试环境");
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
        e.message + " " + __ui("请刷新核对明细。"),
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
          {__ui("游戏商店")}
        </a>
        <span>{user.display_name || user.email}</span>
      </header>
      <main>
        <div className="mxTitle">
          <h1>{title}</h1>
          <span>{__ui("测试环境")}</span>
        </div>
        <p>
          {__ui("仅模拟支付，无需扫码。不会扣款或改变正式余额。")}
        </p>
        {error && (
          <div className="mxAlert" role="alert">
            {error} <button onClick={refresh}>{__ui("刷新")}</button>
          </div>
        )}
        {!wallet && !error && <p>{__ui("正在连接钱包…")}</p>}
        {wallet && (
          <>
            <div className="mxCols">
              <div>
                <section className="mxBox mxAvailable">
                  <h2>
                    <WalletCards size={20} />
                    {__ui("通用测试余额")}
                    <button
                      disabled={busy}
                      aria-label={__ui("刷新余额")}
                      onClick={refresh}
                    >
                      <RefreshCw size={16} />
                    </button>
                  </h2>
                  <div>
                    <strong data-testid="points">{wallet.points}</strong>{" "}
                    {__ui("测试点")}
                  </div>
                  <p>
                    {__ui("1 元 = 1 测试点")}
                  </p>
                </section>
                <section className="mxBox mxServices">
                  <a href={isAI ? "#wallet" : "#ai-native"}>
                    {isAI ? <WalletCards /> : <Sparkles />}
                    <span>
                      {isAI ? __ui("钱包充值") : "AI Native"}
                      <small>
                        {isAI
                          ? __ui("微信支付 · 支付宝")
                          : __ui("提取摘要") +
                            " · " +
                            wallet.ai_cost +
                            " " +
                            __ui("点 / 次")}
                      </small>
                    </span>
                    <ChevronRight />
                  </a>
                  <a href="#exchange">
                    <Gamepad2 />
                    <span>
                      {__ui("游戏商店")}
                      <small>
                        {__ui("Metal Max · 1 点兑换 10 测试 ISC")}
                      </small>
                    </span>
                    <ChevronRight />
                  </a>
                  <a href="#diamonds">
                    <Gamepad2/>
                    <span>{__ui("掼蛋 · 兑换钻石")}
                      <small>{__ui("1 点兑换 ")}{wallet.diamond_rate}{__ui(" 颗测试钻石")}</small>
                    </span>
                    <ChevronRight/>
                  </a>
                  {wallet.jade_rate && <a href="#jade">
                    <Gamepad2/>
                    <span>{__ui("我要去修行 · 兑换仙玉")}
                      <small>{__ui("1 点兑换 ")}{wallet.jade_rate}{__ui(" 测试仙玉")}</small>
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
