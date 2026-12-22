// 重做 /just-a-drink 的分享縮圖：node scripts/just-a-drink-cover.mjs [輸出檔]
// 改了遊戲名稱、app/just-a-drink/Art.tsx 的插畫或貓的圖後要跑一次。需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import sharp from "sharp";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "app", "just-a-drink");
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, "public", "images", "just-a-drink", "share.png");

// 讓 Node 直接讀專案裡的 .ts / .tsx
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith(".") && ctx.parentURL?.startsWith("file:")) {
      const base = fileURLToPath(new URL(spec, ctx.parentURL));
      for (const ext of [".ts", ".tsx"]) {
        if (fs.existsSync(base + ext)) return { url: pathToFileURL(base + ext).href, shortCircuit: true };
      }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!/\.tsx?$/.test(url)) return next(url, ctx);
    const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});

const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { Cover } = await import(pathToFileURL(path.join(SRC, "cover", "Cover.tsx")).href);

const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

// 暫存的網頁讀不到網站上的圖，直接塞進去
const html = renderToStaticMarkup(createElement(Cover)).replace(/href="(\/images\/[^"]+\.webp)"/g, (_, src) =>
  `href="data:image/webp;base64,${fs.readFileSync(path.join(ROOT, "public", src)).toString("base64")}"`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "just-a-drink-"));
try {
  const page = path.join(tmp, "cover.html");
  const raw = path.join(tmp, "cover.png");
  fs.writeFileSync(page, `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@700;900&display=block">
<style>${fs.readFileSync(path.join(SRC, "cover", "cover.css"), "utf8")}</style>${html}</html>`);
  execFileSync(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run",
    "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=15000", `--screenshot=${raw}`, pathToFileURL(page).href], { stdio: "ignore", timeout: 60000 });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await sharp(raw).png({ palette: true, quality: 95, effort: 7 }).toFile(OUT);
  console.log(`做好了：${OUT}`);
} finally {
  // 暫存設定檔可能還被瀏覽器占著，刪不掉就留給系統清
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
