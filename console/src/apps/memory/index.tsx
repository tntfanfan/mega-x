import { locale } from "../../../../i18n/runtime";
import { ui as __ui } from "../../../../i18n/runtime";
import type { DeptAppProps } from "../registry";

export default function MemoryApp({ appBase }: DeptAppProps) {
  const base = ((import.meta.env.VITE_API_BASE as string | undefined) ?? "").replace(/\/$/, "");
  return <iframe key={appBase} title={__ui("记忆与知识部")} src={`${base}${appBase}/ui/index.html?lang=${locale}`}
    className="h-full min-h-[70vh] w-full border-0" />;
}
