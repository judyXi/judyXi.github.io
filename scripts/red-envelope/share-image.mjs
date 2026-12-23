// 重做分享縮圖：node scripts/red-envelope/share-image.mjs
// 寫出 public/images/red-envelope/share.png（1200×630），分享連結和 /tools 卡片共用。改了名稱或櫃台的畫法後要跑一次。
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
const { NOTE_COLOR, Teller } = await load("art.tsx");
const { TOOL_TITLE } = await load("money.ts");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const out = path.join(ROOT, "public", "images", "red-envelope");
const cat = `data:image/webp;base64,${fs.readFileSync(path.join(out, "cat-calm.webp")).toString("base64")}`;
const note = (n, cls = "") => `<i class="${cls}" style="background:${NOTE_COLOR[n].bg};color:${NOTE_COLOR[n].ink};border-color:${NOTE_COLOR[n].edge}">${n}</i>`;
const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700;900&display=block">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;position:relative;background:#F8D5C7;color:#3A1512;font-family:"Noto Sans TC";font-weight:700}
h1{position:absolute;left:60px;top:48px;font-size:124px;line-height:1.24;font-weight:900}
.desk{position:absolute;left:0;right:0;top:396px;bottom:0;background:#B02B23;border-top:20px solid #6E1B17;color:#FFF6E3;padding:26px 60px}
.desk p{font-size:50px;line-height:1.3}
.row{display:flex;align-items:center;gap:14px;margin-top:20px;font-size:46px;font-weight:900}
.row i{display:inline-grid;place-items:center;height:80px;padding:0 20px;border:5px solid;border-radius:10px;font-style:normal;font-size:46px;font-weight:900;line-height:1}
.no{position:relative}
.no::after{content:"";position:absolute;left:-14px;right:-14px;top:50%;height:11px;margin-top:-5px;border-radius:9px;background:#FFF6E3;transform:rotate(-20deg);box-shadow:0 0 0 4px #B02B23}
.row span{margin:0 8px;color:#F6C055}
svg{position:absolute;right:10px;top:68px;width:500px;overflow:visible} /* 圖的 y=236 是桌面，對到 396 */
</style>
<h1>${TOOL_TITLE.slice(0, 4)}<br>${TOOL_TITLE.slice(4)}</h1>
<div class="desk"><p>兩包各 600 元，這樣才包得出來</p><div class="row">${note(1000, "no")}<span>→</span>${[500, 500, 100, 100].map((n) => note(n)).join("")}</div></div>
${renderToStaticMarkup(createElement(Teller, { cat }))}</html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "red-envelope-img-"));
try {
  const file = path.join(tmp, "share.html");
  const raw = path.join(tmp, "share.png");
  fs.writeFileSync(file, html);
  execFileSync(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run",
    "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=15000", `--screenshot=${raw}`, pathToFileURL(file).href], { stdio: "ignore", timeout: 60000 });
  await sharp(raw).png({ palette: true, quality: 95, effort: 7 }).toFile(path.join(out, "share.png"));
  console.log("做好 share.png", fs.statSync(path.join(out, "share.png")).size, "bytes");
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
