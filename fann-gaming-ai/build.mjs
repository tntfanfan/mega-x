import { build } from "vite";
await build({
  plugins: [
    {
      name: "local-store",
      enforce: "post",
      config(c) {
        delete c.build.rollupOptions.input.console;
      },
    },
  ],
  build: {
    outDir: "node_modules/.fann-preview",
    assetsDir: "_fann",
    copyPublicDir: false,
  },
});
import { readFile, writeFile, readdir } from "node:fs/promises";
const zh = "node_modules/.fann-preview/zh";
for (const path of await readdir(zh, { recursive: true })) {
  if (!path.endsWith(".html")) continue;
  const dest = zh + "/" + path;
  await writeFile(
    dest,
    (await readFile(dest, "utf8")).replaceAll(
      'href="/zh/_fann/',
      'href="/_fann/',
    ),
  );
}
