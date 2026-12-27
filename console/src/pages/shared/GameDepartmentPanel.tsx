import { useState } from "react";
import DeptAppView from "./DeptAppView";
import { GameChatPanel } from "./GameChatPanel";

export function GameDepartmentPanel({ creative }: { creative: boolean }) {
  const [runtime, setRuntime] = useState(false);
  if (!creative) return <GameChatPanel />;
  return <div className="flex min-h-0 flex-1 flex-col">
    <nav aria-label="游戏工作区" className="flex gap-2 border-b border-border-solid bg-surface px-3 py-2">
      <button type="button" aria-pressed={!runtime} onClick={() => setRuntime(false)} className="rounded px-3 py-1 text-sm text-primary hover:bg-primary/10">游戏创作</button>
      <button type="button" aria-pressed={runtime} onClick={() => setRuntime(true)} className="rounded px-3 py-1 text-sm text-primary hover:bg-primary/10">运行游戏</button>
    </nav>
    {runtime ? <GameChatPanel /> : <DeptAppView deptId="dept-game" />}
  </div>;
}
