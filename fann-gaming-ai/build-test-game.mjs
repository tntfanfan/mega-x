// Build the isolated game entry from the matching release's store-test.html.
// Only these two outputs belong under the game origin. Never replace index.html.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

const input = process.argv[2];
if (!input || basename(input) !== "store-test.html") {
  throw new Error("Expected the login-enabled store-test.html as input");
}
const out = resolve("node_modules/.fann-test-game");
const source = await readFile(input, "utf8");
const bridge = await readFile(new URL("test-isc-bridge.js", import.meta.url));
const hash = createHash("sha256").update(bridge).digest("hex").slice(0, 12);
const file = "fann-isc-" + hash + ".js";
if (source.split("</body>").length !== 2 || resolve(input) === resolve(out, "store-test.html"))
  throw new Error("Unexpected game template");
const clean = source.replace(/^  <script type="module" src="\.\/assets\/fann-isc-[a-f0-9]{12}\.js"><\/script>\r?\n/gm, "");
if (clean.includes("fann-isc-")) throw new Error("Unexpected test bridge");
const result = clean.replace(
  "</body>",
  `  <script type="module" src="./assets/${file}"></script>\n</body>`,
);
await mkdir(out + "/assets", { recursive: true });
await writeFile(out + "/assets/" + file, bridge);
await writeFile(out + "/store-test.html", result);
console.log(file);
