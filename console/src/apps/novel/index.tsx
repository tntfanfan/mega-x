import { useState } from "react";
import type { DeptAppProps } from "../registry";

export default function NovelApp({ appBase }: DeptAppProps) {
  const [entryVersion] = useState(() => Date.now().toString(36));
  const base = ((import.meta.env.VITE_API_BASE as string | undefined) ?? "").replace(/\/$/, "");
  return <div className="flex min-h-0 flex-1 flex-col"><div className="flex justify-end border-b border-border-solid px-4 py-2 text-xs"><a className="text-primary hover:underline" href="/novels/#view=creator">小说发布与阅读 →</a></div><iframe key={appBase} title="小说创作部" src={`${base}${appBase}/ui/index.html?entry=${entryVersion}`}
    className="h-full min-h-[70vh] w-full flex-1 border-0" /></div>;
}
