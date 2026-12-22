// 重做免費工具總頁的圖：node scripts/tools-images.mjs
// 會寫出 public/images/tools/ai-brief.png（派工單卡片的圖）和 share.png（分享縮圖）。
// 改了工具名稱、頭像或派工單的五格名稱後要跑一次。需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMG = path.join(ROOT, "public", "images");
const OUT = path.join(IMG, "tools");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const src = (...p) => pathToFileURL(path.join(IMG, ...p)).href;
const page = (css, body) => `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700&family=Noto+Serif+TC:wght@700&display=block">
<style>*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;color:#2D3A31;
font-family:"Noto Sans TC";font-weight:500}.serif{font-family:"Noto Serif TC";font-weight:700}${css}</style>${body}</html>`;

const rows = [
  ["目標", "整理成一頁月度摘要"],
  ["脈絡", "月底回顧，自己看"],
  ["驗收標準", "每本書最多 3 句"],
  ["紅線", "不准刪原本的筆記"],
  ["回報格式", "做完附檔案位置"],
];
const brief = page(
  `body{background:#C5CEBF}
  .say{position:absolute;left:52px;top:96px;background:#fff;border-radius:36px 36px 36px 8px;padding:30px 36px;font-size:50px;line-height:1.4;font-weight:700}
  svg{position:absolute;left:180px;top:352px}
  .sheet{position:absolute;left:470px;top:44px;width:682px;height:542px;background:#FFFEF9;border-radius:28px;padding:26px 40px;box-shadow:0 18px 40px -14px rgba(45,58,49,.45)}
  h1{font-size:46px;line-height:1.3;padding-bottom:14px;border-bottom:4px solid #2D3A31}
  .r{display:flex;align-items:center;height:80px;border-bottom:2px solid #E4DFD4;font-size:36px;white-space:nowrap}
  .r:last-child{border:0}.r b{width:190px;color:#8F4531;font-weight:700}`,
  `<p class="say">幫我整理<br>一下筆記</p>
  <svg width="220" height="170" viewBox="0 0 220 170" fill="none" stroke="#2D3A31" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12c0 78 50 112 170 112"/><path d="M152 84l42 40-42 40"/></svg>
  <div class="sheet"><h1 class="serif">交辦單</h1>${rows.map(([a, b]) => `<p class="r"><b>${a}</b>${b}</p>`).join("")}</div>`,
);
const share = page(
  `body{background:#F9F8F4}
  .me{position:absolute;left:72px;top:64px;width:190px;height:190px;border-radius:50%}
  h1{position:absolute;left:72px;top:282px;font-size:104px;line-height:1.3}
  .sub{position:absolute;left:76px;top:432px;font-size:38px;line-height:1.55}
  .by{position:absolute;left:300px;top:134px;font-family:"Noto Serif TC";font-size:34px;color:#5C6B55}
  .c{position:absolute;left:620px;width:508px;height:267px;border-radius:24px;box-shadow:0 14px 34px -12px rgba(45,58,49,.45)}`,
  `<img class="me" src="${src("blog-avatar-cat.webp")}"><p class="by">Judy&#39;s Blog</p>
  <h1 class="serif">免費工具</h1><p class="sub">不用登入<br>打開就能用</p>
  <img class="c" style="top:34px" src="${src("ai-oops", "share.png")}"><img class="c" style="top:329px" src="BRIEF">`,
);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tools-img-"));
fs.mkdirSync(OUT, { recursive: true });
async function shoot(name, html) {
  const file = path.join(tmp, `${name}.html`);
  const raw = path.join(tmp, `${name}.png`);
  fs.writeFileSync(file, html);
  execFileSync(exe, ["--headless=new", "--mute-audio", "--allow-file-access-from-files", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run",
    "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=15000", `--screenshot=${raw}`, pathToFileURL(file).href], { stdio: "ignore" });
  await sharp(raw).png({ palette: true, quality: 95, effort: 7 }).toFile(path.join(OUT, `${name}.png`));
  console.log(`做好 ${name}.png`);
}
try {
  await shoot("ai-brief", brief);
  await shoot("share", share.replace("BRIEF", src("tools", "ai-brief.png")));
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
