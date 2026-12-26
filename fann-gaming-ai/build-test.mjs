import { build } from "vite";
import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";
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
