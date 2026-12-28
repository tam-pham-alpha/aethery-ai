import { build } from "esbuild";
import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
await build({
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
