import { ui as __ui } from "../../../i18n/runtime";
import React, { useRef, useState } from "react";
import { Sparkles } from "lucide-react";

export default function SandboxSummary({ t, wallet, send, busy }) {
  const [text, edit] = useState(
    __ui("本周团队完成了游戏商店的移动端适配。游戏商店和 AI Native 现在共用一个测试钱包。下周将继续收集玩家反馈。"),
  );
  const [result, show] = useState("");
  const attempt = useRef(null);
  const cost = wallet.ai_cost;
  async function run(event) {
    event.preventDefault();
    if (busy || !text.trim() || wallet.points < cost) return;
    attempt.current ??= crypto.randomUUID();
    const response = await send("ai-native/summary", {
      request_id: attempt.current,
      text,
    });
    if (response) {
      attempt.current = null;
      show(response.summary);
    }
  }
  return (
    <form className="mxTask" onSubmit={run}>
      <h2>
        <Sparkles size={20} /> {__ui("提取摘要")}
      </h2>
      <p>
        {__ui("测试服务从原文提取一句摘要。成功后扣除测试点，不调用付费模型。")}
      </p>
      <label>
        {__ui("原文")}
        <textarea
          maxLength={700}
          value={text}
          disabled={busy}
          onChange={(e) => {
            edit(e.target.value);
            show("");
            attempt.current = null;
          }}
          required
        />
      </label>
      <button
        className="mxPay"
        disabled={busy || !text.trim() || wallet.points < cost}
      >
        {__ui("生成摘要")} · {cost} {__ui("测试点")}
      </button>
      {wallet.points < cost && (
        <a href="#wallet">
          {__ui("余额不足，前往充值")}
        </a>
      )}
      {result && (
        <div role="status" className="mxOutput">
          <strong>
            {__ui("摘要")} · −{cost} {__ui("测试点")}
          </strong>
          <p>{result}</p>
        </div>
      )}
    </form>
  );
}
