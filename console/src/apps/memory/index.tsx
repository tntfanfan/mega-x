import type { DeptAppProps } from "../registry";

export default function MemoryApp({ appBase }: DeptAppProps) {
  const base = ((import.meta.env.VITE_API_BASE as string | undefined) ?? "").replace(/\/$/, "");
  return <iframe key={appBase} title="记忆与知识部" src={`${base}${appBase}/ui/index.html`}
    className="h-full min-h-[70vh] w-full border-0" />;
}
