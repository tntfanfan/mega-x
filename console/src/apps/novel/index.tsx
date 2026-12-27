import { locale } from "../../../../i18n/runtime";
import { localizedHref } from "../../../../i18n/runtime";
import { ui as __ui } from "../../../../i18n/runtime";
import { useState } from "react";
import Publishing from "./publishing";
import type { DeptAppProps } from "../registry";

export default function NovelApp({ appBase, tenant }: DeptAppProps) {
  const [publishing, setPublishing] = useState(false);
  const [opened, setOpened] = useState(false);
  const [entryVersion] = useState(() => Date.now().toString(36));
  const base = ((import.meta.env.VITE_API_BASE as string | undefined) ?? "").replace(/\/$/, "");
  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex items-center gap-4 border-b border-border-solid px-4 py-2 text-sm">
      <button className={!publishing ? "text-primary" : "text-muted-foreground"} onClick={() => setPublishing(false)}>{__ui("小说创作")}</button>
      <button className={publishing ? "text-primary" : "text-muted-foreground"} onClick={() => { setOpened(true); setPublishing(true); }}>{__ui("出版审核与上架")}</button>
      <a className="ms-auto text-primary hover:underline" href={localizedHref("/novels/")} target="_blank" rel="noreferrer">{__ui("读者书库 →")}</a>
    </div>
    {opened && <div className="min-h-0 flex-1 flex-col" style={{ display: publishing ? "flex" : "none" }}>
      <Publishing key={tenant.id} tenant={tenant.id} companyName={tenant.name}/>
    </div>}
    <iframe key={appBase} title={__ui("小说创作部")} src={`${base}${appBase}/ui/index.html?lang=${locale}&entry=${entryVersion}`}
      style={{ display: publishing ? "none" : undefined }} className="h-full min-h-[70vh] w-full flex-1 border-0"/>
  </div>;
}
