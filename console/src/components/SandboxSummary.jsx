import React, { useRef, useState } from "react";
import { Sparkles } from "lucide-react";

export default function SandboxSummary({ t, wallet, send, busy }) {
  const [text, edit] = useState(
    t(
      "本周团队完成了游戏商店的移动端适配。游戏商店和 AI Native 现在共用一个测试钱包。下周将继续收集玩家反馈。",
      "The team completed the mobile layout this week. The game store and AI Native now share one test wallet. We will review user feedback next week.",
    ),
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
        <Sparkles size={20} /> {t("提取摘要", "Extract a summary")}
      </h2>
      <p>
        {t(
          "测试服务从原文提取一句摘要。成功后扣除测试点，不调用付费模型。",
          "The test service extracts a sentence locally. Only successful tasks use test points. No paid model is called.",
        )}
      </p>
      <label>
        {t("原文", "Source text")}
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
        {t("生成摘要", "Summarize")} · {cost} {t("测试点", "test pt")}
      </button>
      {wallet.points < cost && (
        <a href="#wallet">
          {t("余额不足，前往充值", "Insufficient balance. Add test points")}
        </a>
      )}
      {result && (
        <div role="status" className="mxOutput">
          <strong>
            {t("摘要", "Summary")} · −{cost} {t("测试点", "test pt")}
          </strong>
          <p>{result}</p>
        </div>
      )}
    </form>
  );
}
