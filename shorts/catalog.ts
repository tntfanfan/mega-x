export type Episode = { id: string; number: number; title: string; priceFen: number; quote: string };
export type Show = {
  id: string; title: string; tagline: string; synopsis: string; genre: string;
  tags: string[]; poster: string; accent: string; episodes: Episode[];
  updatedAt: string; complete: boolean; sample?: boolean;
};
export type Library = { saved: string[]; progress: Record<string, { episode: number; seconds: number; at: number }> };
export const emptyLibrary = (): Library => ({ saved: [], progress: {} });
export function mediaUrl(value: unknown): string {
  if (typeof value !== "string" || !value || /[\\\u0000-\u001f]/.test(value)) return "";
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try { return new URL(value).protocol === "https:" ? value : ""; } catch { return ""; }
}
export function parseCatalog(value: unknown): Show[] {
  if (!value || typeof value !== "object" || !Array.isArray((value as any).shows)) throw new Error("片单格式不正确");
  const ids = new Set<string>();
  return (value as { shows: Show[] }).shows.map(show => {
    if (!show || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(show.id) || ids.has(show.id) ||
      ![show.title, show.tagline, show.synopsis, show.genre, show.updatedAt].every(s => typeof s === "string") ||
      !Array.isArray(show.tags) || !show.tags.every(s => typeof s === "string") || !Array.isArray(show.episodes) ||
      typeof show.complete !== "boolean" || !mediaUrl(show.poster)) throw new Error("片单内容不完整");
    ids.add(show.id);
    const numbers = new Set<number>();
    for (const episode of show.episodes) {
      if (!episode || !Number.isInteger(episode.number) || episode.number < 1 || numbers.has(episode.number) ||
        typeof episode.title !== "string" || !/^[a-z0-9-]{1,80}$/.test(episode.id) ||
        !Number.isSafeInteger(episode.priceFen) || episode.priceFen < 0 || !/^[0-9a-f]{64}$/.test(episode.quote)) throw new Error("剧集地址或编号不正确");
      numbers.add(episode.number);
    }
    return { ...show, accent: /^#[0-9a-f]{6}$/i.test(show.accent) ? show.accent : "#ff663e",
      episodes: [...show.episodes].sort((a, b) => a.number - b.number) };
  });
}
export function readLibrary(key: string): Library {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "null");
    if (!data || !Array.isArray(data.saved) || !data.progress || typeof data.progress !== "object") return emptyLibrary();
    const progress = Object.fromEntries(Object.entries(data.progress).filter(([, p]: [string, any]) =>
      p && Number.isInteger(p.episode) && p.episode > 0 && Number.isFinite(p.seconds) && p.seconds >= 0 && Number.isFinite(p.at)));
    return { saved: data.saved.filter((id: unknown) => typeof id === "string"), progress } as Library;
  } catch { return emptyLibrary(); }
}
export const sampleShows: Show[] = [
  ["fog-harbor", "雾港来信", "所有秘密，都会在天亮前靠岸。", "悬疑", "一封寄自十年前的信，让她重返雾中的港口。失踪的父亲、沉默的邻居，以及每晚准时响起的汽笛，指向同一个名字。", "#78b4b4", ["民国悬疑", "双线叙事"]],
  ["last-train", "末班车，等你", "错过的那一站，原来是相遇。", "都市", "在城市最后一班地铁上，两个从不说晚安的人开始交换故事。每次终点到站，他们离彼此的秘密就更近一步。", "#bc8a76", ["都市治愈", "双向奔赴"]],
  ["moon-letter", "月落长安", "一纸旧约，半生山河。", "古装", "她带着一封不能拆开的诏书走进长安，却在城门关闭前，遇见了本该消失在史书里的那个人。", "#c2a878", ["古装传奇", "宿命相逢"]],
  ["tomorrow", "重启星期一", "再来一次，这次由我决定。", "奇幻", "当星期一第七次到来，她决定不再赶那班早高峰。一个小小的选择，却改变了所有人的明天。", "#9695d1", ["时间循环", "成长逆袭"]],
  ["summer", "夏天的第九页", "有些心事，只写给夏天。", "甜宠", "毕业前的最后一个夏天，一本被放错书包的日记，让两个以为不会再见的人，重新认识了彼此。", "#93b590", ["青春校园", "清甜日常"]],
  ["night-watch", "凌晨两点半", "城市睡了，真相才刚醒。", "悬疑", "夜班接线员接到一通来自自己的电话，对方只有一句话：不要打开办公室的门。窗外的城市，突然停电了。", "#9ba4ba", ["都市悬疑", "限时追踪"]],
].map(([id, title, tagline, genre, synopsis, accent, tags]) => ({ id, title, tagline, genre, synopsis, accent, tags,
  poster: `/assets/shorts/${id}.svg`, episodes: [], updatedAt: "", complete: false, sample: true })) as Show[];
