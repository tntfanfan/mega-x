// Build the game storefront and its account entry. Other pages remain independent.
import { build } from "vite";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const outDir = process.env.FANN_BUILD_OUT || "node_modules/.fann-production";
await build({
  configFile: false,
  // This deployment uses the CN edge. Do not inherit legacy Amplify API origins.
  envDir: false,
  define: {
    "import.meta.env.VITE_API_BASE": JSON.stringify(""),
    "import.meta.env.VITE_USE_MOCK": JSON.stringify("false"),
  },
  base: "/",
  build: {
    outDir, emptyOutDir: true, copyPublicDir: false,
    assetsDir: "_fann", assetsInlineLimit: 0,
    rollupOptions: { input: ["fann-gaming-ai/index.html", "account/index.html"] },
  },
});
for (const section of ["fann-gaming-ai", "account"]) {
  const entry = outDir + "/" + section + "/index.html";
  const page = await readFile(entry, "utf8");
  for (const [lang, title] of [["en", "Games"], ["zh", "游戏"], ["ar", "الألعاب"]]) {
    const dir = outDir + (lang === "en" ? "" : "/" + lang) + "/" + section;
    await mkdir(dir, { recursive: true });
    await writeFile(dir + "/index.html", page.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
      .replace("{{t:seo.games.title}}", title + " | Mega X"));
  }
}
