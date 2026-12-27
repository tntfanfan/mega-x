import { useState } from "react";
import type { DeptAppProps } from "../registry";

export default function NovelApp({ appBase }: DeptAppProps) {
  const [entryVersion] = useState(() => Date.now().toString(36));
  const base = ((import.meta.env.VITE_API_BASE as string | undefined) ?? "").replace(/\/$/, "");
  return <iframe key={appBase} title="小说创作部" src={`${base}${appBase}/ui/index.html?entry=${entryVersion}`}
    className="h-full min-h-[70vh] w-full border-0" />;
}
