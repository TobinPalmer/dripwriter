import { mkdir, rm, copyFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(rootDir, "dist");
const scriptsDir = join(distDir, "scripts");
const staticDir = join(rootDir, "static");

async function copyStaticFiles() {
  await mkdir(distDir, { recursive: true });
  await copyFile(join(staticDir, "manifest.json"), join(distDir, "manifest.json"));
  await copyFile(join(staticDir, "popup.html"), join(distDir, "popup.html"));
  await copyFile(join(staticDir, "popup.css"), join(distDir, "popup.css"));
}

await rm(distDir, { recursive: true, force: true });
await mkdir(scriptsDir, { recursive: true });

await build({
  entryPoints: {
    popup: join(rootDir, "src", "popup.ts"),
    content: join(rootDir, "src", "content.ts")
  },
  bundle: true,
  format: "iife",
  outdir: scriptsDir,
  platform: "browser",
  target: ["chrome120", "firefox121"],
  sourcemap: true,
  logLevel: "info"
});

await copyStaticFiles();
