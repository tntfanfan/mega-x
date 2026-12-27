import { ui as __ui } from "../../../../i18n/runtime.ts";
/**
 * 产出物按「环节」分栏：设定 → 剧本 → 资产 → 分镜 → 视频 → 成片，外加审查。
 * 环节只是看的角度，不是流程：哪一栏都能随时点开、随时让主创改。
 */

import { logicalOf, versionOf, type ProjectStatus, type StatusItem } from "./api";

export type StageId = "setting" | "story" | "assets" | "boards" | "clips" | "cut" | "review" | "references";
/** 工作区顶上的页签：总览 + 各环节。 */
export type TabId = "overview" | StageId;
export type Stage = { id: StageId; label: string; kinds: string[]; empty: string; suggest: string };

export const STAGES: Stage[] = [
  { id: "references", label: "参考素材", kinds: ["reference"], empty: "上传图片、视频、文字或 ZIP，保存在当前项目中。", suggest: "整理项目参考素材。" },
  { id: "setting", label: "设定", kinds: ["bible", "outline", "arc", "game-design"], empty: "还没有世界观和大纲。", suggest: "先帮我把这部剧的 bible 和总纲定下来。" },
  { id: "story", label: "剧本", kinds: ["novel", "script"], empty: "还没有剧本。", suggest: "写第 1 集剧本。" },
  { id: "assets", label: "资产", kinds: ["profile", "abilities", "concept"], empty: "还没有人物、地点、道具。", suggest: "把主要人物的设定整理出来，再给主角出概念图。" },
  { id: "boards", label: "分镜", kinds: ["storyboard", "shot-list"], empty: "还没有分镜。", suggest: "给第 1 集拆镜头、出分镜。" },
  { id: "clips", label: "视频", kinds: ["clip"], empty: "还没有视频片段。", suggest: "把第 1 集已定的分镜做成视频。" },
  { id: "cut", label: "成片", kinds: ["cut"], empty: "还没有成片。", suggest: "把第 1 集剪成片。" },
  { id: "review", label: "审查", kinds: ["review"], empty: "还没有审查意见。", suggest: "审一下现在的剧本，看看有没有前后矛盾。" },
];

export function stageOf(kind: string): StageId {
  return STAGES.find(s => s.kinds.includes(kind))?.id || "setting";
}

export const KIND_LABEL: Record<string, string> = {
  "game-design": __ui("游戏设计"), bible: "Bible", outline: __ui("总纲"), arc: __ui("分段大纲"), novel: __ui("正文"), script: __ui("剧本"), profile: __ui("设定"), abilities: __ui("能力"),
  concept: __ui("概念图"), storyboard: __ui("分镜"), "shot-list": __ui("镜头名单"), clip: __ui("视频"), cut: __ui("成片"), reference: __ui("参考"), review: __ui("审查"),
};
const ASSET: Record<string, string> = { character: __ui("人物"), location: __ui("地点"), prop: __ui("道具") };

/** 一栏里的小标题：第 N 集 / 人物 / 分段大纲…；同一小标题下的卡片排在一起。 */
export function sectionOf(item: StatusItem): string {
  const scope = item.scope || {};
  if (typeof scope.episode === "number") return __ui("第 {{v0}} 集", { v0: (scope.episode) });
  if (typeof scope.asset_kind === "string") return `${ASSET[scope.asset_kind] || scope.asset_kind} · ${scope.slug || ""}`;
  if (item.kind === "arc") return __ui("分段大纲");
  if (item.kind === "reference") return __ui("参考");
  return "";
}

/** 卡片上的短名：同一小标题下不用再重复「第 1 集」。 */
export function shortLabel(item: StatusItem): string {
  const scope = item.scope || {};
  const name = KIND_LABEL[item.kind] || item.kind;
  if (typeof scope.shot === "number") return __ui("镜头 {{v0}}", { v0: (scope.shot) });
  if (typeof scope.slug === "string") return item.kind === "concept" ? `${scope.variant ?? "base"} · ${LAYOUT_LABEL[String(item.metadata?.layout || scope.concept_key || "")] || scope.concept_key || __ui("原有设定图")}` : `${scope.slug} · ${name}`;
  if (typeof scope.episode === "number") return name;
  return item.label;
}

export type ItemState = "canonical" | "stale" | "draft" | "deprecated";

/** 一项产出物整体的状态：有定稿版就是定稿；定稿版的上游变了（它变成过期）就是过期。 */
export function itemState(item: StatusItem): ItemState {
  if (item.canonical) return "canonical";
  if (item.stale.length) return "stale";
  if (item.latest_status === "deprecated") return "deprecated";
  return "draft";
}

/** 定稿的不是最新一版：有新稿等你看。 */
export function hasNewer(item: StatusItem): boolean {
  return Boolean(item.canonical && item.latest !== item.canonical && item.latest_status !== "deprecated");
}

/** 这一项「在用」的那一版：定稿版，没有就是过期的旧定稿版，再没有就是最新稿。 */
export function itemRef(item: StatusItem): string {
  return item.canonical || item.stale[item.stale.length - 1] || item.latest;
}

export function stageItems(status: ProjectStatus | null, stage: StageId): StatusItem[] {
  return (status?.items || []).filter(i => stageOf(i.kind) === stage);
}

/** `ref` 的人话名字：「第 1 集 剧本 v2」，找不到就用文件名。 */
export function refLabel(status: ProjectStatus | null, ref: string): string {
  const logical = logicalOf(ref);
  const item = status?.items.find(i => i.logical === logical);
  const v = /@v(\d+)$/.exec(ref) || /\.v(\d{3,})\./.exec(ref);
  const version = v ? ` v${Number(v[1])}` : "";
  if (item) return `${item.label}${version}`;
  const slash = logical.lastIndexOf("/");
  return `${slash >= 0 ? logical.slice(slash + 1) : logical}${version}`;
}

export function shortVersion(ref: string): string {
  const v = versionOf(ref);
  const n = /^v0*(\d+)$/.exec(v);
  return n ? `v${n[1]}` : v;
}

const AUTHORS: Record<string, string> = {
  user: __ui("你"), main: __ui("主创"), lead: __ui("主创"),
  "concept-batch": __ui("概念图批量"), "storyboard-batch": __ui("分镜批量"), "video-batch": __ui("视频批量"),
  "story-reviewer": __ui("审稿"), "continuity-reviewer": __ui("一致性审查"), "reference-researcher": __ui("参考搜集"),
};

export function authorLabel(by?: string): string {
  if (!by) return "";
  return AUTHORS[by] || by;
}

/** 「刚刚 / 5 分钟前 / 今天 14:20 / 10-18 09:30 / 2025-12-01」 */
export function timeLabel(at?: string | null, now = Date.now()): string {
  if (!at) return "";
  const t = new Date(at);
  if (Number.isNaN(t.getTime())) return "";
  const diff = (now - t.getTime()) / 1000;
  if (diff < 60) return __ui("刚刚");
  if (diff < 3600) return __ui("{{v0}} 分钟前", { v0: (Math.floor(diff / 60)) });
  const pad = (n: number) => String(n).padStart(2, "0");
  const hm = `${pad(t.getHours())}:${pad(t.getMinutes())}`;
  const today = new Date(now);
  if (t.toDateString() === today.toDateString()) return __ui("今天 {{v0}}", { v0: (hm) });
  if (t.getFullYear() === today.getFullYear()) return `${pad(t.getMonth() + 1)}-${pad(t.getDate())} ${hm}`;
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

export const LAYOUT_LABEL: Record<string, string> = { "three-view": __ui("三视图"), "four-view": __ui("四视图"), "face-closeup": __ui("脸部特写"), "half-body": __ui("半身"), "full-body": __ui("全身"), expressions: __ui("表情组"), main: __ui("主视图"), panorama: __ui("全景"), turnaround: __ui("四向环视"), detail: __ui("局部细节"), single: __ui("单视图"), custom: __ui("自定义") };

export function projectStages(game = false): Stage[] {
  if (!game) return STAGES;
  return STAGES.filter(s => ["references", "setting", "assets", "review"].includes(s.id)).map(s => s.id === "setting"
    ? { ...s, label: __ui("世界与任务"), empty: __ui("还没有游戏世界、角色或任务设计。"), suggest: __ui("沿用已选知识，设计游戏世界、角色和任务，保存为 game-design 草稿。") }
    : s);
}
