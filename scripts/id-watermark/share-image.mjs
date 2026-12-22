// 重做分享縮圖（也給 /tools 的卡片用）：node scripts/id-watermark/share-image.mjs
// 會寫出 public/images/id-watermark/share.png（1200×630）。改了示範證件或標題後跑一次。
// 需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

// art.ts 照 Next 的寫法不寫副檔名（import "./cat-art"），Node 直接跑時幫它補上 .ts
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("./") && !path.extname(spec) && ctx.parentURL?.includes("/app/id-watermark/")) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
});
const { heroSvg } = await import("../../app/id-watermark/art.ts");

const OUT = path.join(import.meta.dirname, "..", "..", "public", "images", "id-watermark");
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
<style>*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;background:#2A5CA8;color:#fff;font-family:"Noto Sans TC"}
h1{position:absolute;left:52px;top:74px;font-size:80px;line-height:1.24;font-weight:900;letter-spacing:1px}
p{position:absolute;left:56px;top:404px;font-size:35px;line-height:1.5;font-weight:700}
b{position:absolute;left:52px;top:530px;font-size:31px;background:#FFD66B;color:#1B1B19;border-radius:99px;padding:7px 28px}
.c{position:absolute;left:468px;top:84px;width:760px}.c text{font-family:"Noto Sans TC"!important}</style>
<div class="c">${heroSvg()}</div>
<h1>證件影本<br>寫上用途<br>再給</h1><p>填三格就鋪滿用途<br>手指一劃就塗黑</p><b>照片不會上傳</b></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iw-img-"));
try {
  const page = path.join(tmp, "share.html");
  const shot = path.join(tmp, "share.png");
  fs.writeFileSync(page, html);
  execFileSync(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run",
    "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=15000", `--screenshot=${shot}`, pathToFileURL(page).href], { stdio: "ignore" });
  fs.mkdirSync(OUT, { recursive: true });
  await sharp(shot).png({ palette: true, quality: 95, effort: 7 }).toFile(path.join(OUT, "share.png"));
  console.log(`做好 share.png（${Math.round(fs.statSync(path.join(OUT, "share.png")).size / 1024)} KB）`);
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
