// 重做分享縮圖：node scripts/meter-split/share-image.mjs
// 寫出 public/images/meter-split/share.png（1200×630），分享連結和 /tools 卡片共用。改了名稱或房子的畫法後要跑一次。
// 需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { ROOT, load } from "./load.mjs";

const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { House } = await load("art.tsx");
const { TOOL_TITLE } = await load("split.ts");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700;900&display=block">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;position:relative;background:#16323A;color:#FFF3D6;font-family:"Noto Sans TC";font-weight:700}
h1{position:absolute;left:56px;top:26px;font-size:92px;line-height:1.2;font-weight:900}
h1 span{color:#FFD166}
svg{position:absolute;left:40px;top:252px;width:1120px;overflow:visible}
.ask{position:absolute;right:56px;top:42px;padding:16px 30px 20px;background:#C9F2C0;color:#1D2B2F;border-radius:30px 30px 8px 30px;font-size:40px;line-height:1.35;text-align:center}
.ask b{font-size:52px;font-weight:900;font-variant-numeric:tabular-nums;white-space:nowrap}
.ask i{font-style:normal;color:#B8432A}
</style>
<h1>${TOOL_TITLE.slice(0, 4)}<br><span>${TOOL_TITLE.slice(4)}</span></h1>
<p class="ask">1,000 元三個人分<br><b><i>334</i>・333・333</b></p>
${renderToStaticMarkup(createElement(House))}</html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "meter-split-img-"));
try {
  const file = path.join(tmp, "share.html");
  const raw = path.join(tmp, "share.png");
  fs.writeFileSync(file, html);
  execFileSync(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run",
    "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=15000", `--screenshot=${raw}`, pathToFileURL(file).href], { stdio: "ignore", timeout: 60000 });
  const out = path.join(ROOT, "public", "images", "meter-split");
  fs.mkdirSync(out, { recursive: true });
  await sharp(raw).png({ palette: true, quality: 95, effort: 7 }).toFile(path.join(out, "share.png"));
  console.log("做好 share.png");
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
