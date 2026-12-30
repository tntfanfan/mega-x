import { build } from "vite";
import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
const outDir = "node_modules/.fann-test";
await build({
  configFile: false,
  base: "/store-test/",
  build: {
    outDir,
    emptyOutDir: true,
    copyPublicDir: false,
    // The test host only permits same-origin images, including small covers.
    assetsInlineLimit: 0,
    rollupOptions: { input: "fann-gaming-ai/index.html" },
  },
});
await mkdir(outDir + "/zh/fann-gaming-ai", { recursive: true });
// The authenticated game and replay rules stay outside the public site.
const wyRoot = "../../third_party/output/wyqxx/h5/.cache";
const wy = existsSync(wyRoot + "/online/wyqxx-login.png") ? wyRoot + "/online" : wyRoot + "/build";
if (existsSync(wy + "/wyqxx-login.png") && existsSync(wy + "/wyqxx-title.png")) {
  for (const art of ["wyqxx-login.png","wyqxx-title.png"]) {
    await copyFile(wy + "/" + art, outDir + "/assets/" + art);
  }
}
const entry = outDir + "/fann-gaming-ai/index.html";
const page = (await readFile(entry, "utf8")).replace(
  "<head>",
  '<head><meta name="robots" content="noindex,nofollow">',
);
await writeFile(outDir + "/zh/fann-gaming-ai/index.html", page);
await writeFile(
  entry,
  page.replace('lang="zh-CN"', 'lang="en"').replace("游戏商店", "Game Store"),
);
await copyFile(
  "public/assets/metal-nebula.png",
  outDir + "/assets/metal-nebula.png",
);
