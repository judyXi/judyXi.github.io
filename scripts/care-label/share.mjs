// 重做分享縮圖：node scripts/care-label/share.mjs
// 會寫出 public/images/care-label/share.png，分享連結和 /tools 卡片共用。需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ROOT, load } from "./ts.mjs";

const OUT = path.join(ROOT, "public", "images", "care-label");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const { Symbol } = await load("Symbol.tsx");
const { Drum, Mark } = await load("Drum.tsx");
const svg = (C, props) => renderToStaticMarkup(createElement(C, props));
const cat = `data:image/webp;base64,${fs.readFileSync(path.join(OUT, "cat-asleep.webp")).toString("base64")}`;

// 只放一枚水盆當例子，不把五個圖案排成一排，避免看起來像別人的商標
const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700;900&display=block">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;position:relative;background:#CBE6E3;color:#1D3336;font-family:"Noto Sans TC";font-weight:700;--font-body:"Noto Sans TC"}
h1{position:absolute;left:60px;top:26px;font-size:112px;line-height:1.2;font-weight:900}
.ask{position:absolute;left:64px;top:164px;font-size:46px;line-height:1.3}
.tag{position:absolute;left:60px;top:262px;width:352px;height:400px;border-radius:18px;background:#fff;padding:52px 0 0;text-align:center;transform:rotate(-3deg);box-shadow:0 10px 0 #A9CAC7}
.tag:before{content:"";position:absolute;left:28px;right:28px;top:20px;height:8px;border-radius:9px;background:repeating-linear-gradient(90deg,#F0725C 0 32px,transparent 32px 48px)}
.tag svg{width:270px;height:281px}
.washer{position:absolute;left:470px;top:262px;width:672px;height:420px;border-radius:50px;background:#F7FAF9;padding:20px;box-shadow:0 10px 0 #A9CAC7}
.face{position:relative;height:400px;border-radius:36px;background:#0D6B53;color:#fff;padding:38px 0 0 42px}
.face p{font-size:44px;line-height:1.45}
.face .big{display:flex;align-items:center;gap:14px;font-size:62px;line-height:1.3;font-weight:900;white-space:nowrap;margin-bottom:14px}
.big svg{width:58px;height:58px}
.drum{position:absolute;right:30px;top:120px;width:226px}
.drum svg{display:block;width:100%}
.cat{position:absolute;left:868px;top:22px;width:238px}
</style>
<h1>洗標翻譯</h1>
<p class="ask">這件能不能丟洗衣機？</p>
<div class="tag">${svg(Symbol, { art: { base: "tub", mark: "30", bars: 1 } })}</div>
<div class="washer"><div class="face"><p class="big">${svg(Mark, { level: "can" })}可以丟洗衣機</p><p>最高 30 度</p><p>溫和洗程</p><div class="drum">${svg(Drum, { level: "can", cycle: 1 })}</div></div></div>
<img class="cat" src="${cat}" alt=""></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "care-label-img-"));
try {
  const file = path.join(tmp, "share.html");
  const raw = path.join(tmp, "share.png");
  fs.writeFileSync(file, html);
  execFileSync(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run",
    "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=15000", `--screenshot=${raw}`, pathToFileURL(file).href], { stdio: "ignore" });
  await sharp(raw).png({ palette: true, quality: 95, effort: 7 }).toFile(path.join(OUT, "share.png"));
  console.log("做好 share.png");
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
