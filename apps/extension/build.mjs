import { build } from "esbuild";
import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const hosted =
  process.env.AETHERY_SERVER_URL?.trim() ?? "https://aethery.megapunk.io";
if (
  hosted &&
  (!hosted.startsWith("https://") ||
    new URL(hosted).origin !== hosted.replace(/\/$/, ""))
)
  throw Error("Use a canonical HTTPS origin for AETHERY_SERVER_URL");
await build({
  define: { __AETHERY_SERVER__: JSON.stringify(hosted) },
  absWorkingDir: process.cwd(),
  entryPoints: {
    background: "entrypoints/background.ts",
    popup: "entrypoints/popup/main.ts",
  },
  bundle: true,
  target: "chrome115",
  outdir: "dist",
  format: "iife",
  logLevel: "info",
});
await copyFile("manifest.json", "dist/manifest.json");
await copyFile("entrypoints/popup/index.html", "dist/popup.html");
await copyFile("entrypoints/popup/style.css", "dist/style.css");
for (const n of [16, 32, 48, 128])
  await copyFile("icon" + n + ".png", "dist/icon" + n + ".png");
