// Build only the game storefront. Other website pages remain independent releases.
import { build } from "vite";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const outDir = process.env.FANN_BUILD_OUT || "node_modules/.fann-production";
await build({
  configFile: false,
  base: "/",
  build: {
    outDir, emptyOutDir: true, copyPublicDir: false,
    assetsDir: "_fann", assetsInlineLimit: 0,
    rollupOptions: { input: "fann-gaming-ai/index.html" },
  },
});
const entry = outDir + "/fann-gaming-ai/index.html";
const page = await readFile(entry, "utf8");
for (const [lang, title] of [["en", "Games"], ["zh", "游戏"], ["ar", "الألعاب"]]) {
  const dir = outDir + (lang === "en" ? "" : "/" + lang) + "/fann-gaming-ai";
  await mkdir(dir, { recursive: true });
  await writeFile(dir + "/index.html", page.replace('lang="zh-CN"', `lang="${lang}"`)
    .replace("{{t:seo.games.title}}", title + " | Mega X"));
}
