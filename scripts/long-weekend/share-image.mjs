// 重做分享縮圖：node scripts/long-weekend/share-image.mjs → public/images/long-weekend/share.png（1200×630）
// 改了頁面標題或貓的圖要跑一次。需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { calendar as C, plan as P } from "./ts.mjs";

const IMG = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "public", "images", "long-weekend");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

// 縮圖上的答案直接用頁面的算法算，不會跟頁面兜不起來
const [b] = P.makePlan("long", 5, C.day(C.CHECKED_ON)).breaks;
const cells = C.range(b.start, b.end)
  .map((d) => {
    const leave = b.leaves.includes(d);
    return `<span class="${leave ? "leave" : C.holidayName(d) ? "off" : ""}"><small>${leave ? "請" : C.weekChar(d)}</small>${C.dateOf(d)}</span>`;
  })
  .join("");
const src = (f) => pathToFileURL(path.join(IMG, f)).href;
const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700&display=block">
<style>*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;background:#F6D9BE;color:#2B2118;font-family:"Noto Sans TC";font-weight:700}
h1{position:absolute;left:56px;top:52px;font-size:102px;line-height:1.25;white-space:nowrap}em{font-style:normal;color:#A93A18}
.cat{position:absolute;left:56px;right:56px;top:232px;height:186px;display:flex}.cat img{height:100%}.cat i{flex:1;margin:0 -1px;background:url(${src("cat-body.webp")}) 0 0/100% 100%}
.days{position:absolute;left:56px;right:56px;top:418px;height:104px;display:grid;grid-template-columns:repeat(${P.lengthOf(b)},1fr);gap:4px}
.days span{display:grid;place-content:center;justify-items:center;background:#FFF6E6;font-size:34px;line-height:1.15}.days small{font-size:24px;font-weight:500}
.days .leave{background:#A93A18;color:#fff}.days .off{background:#2F6B4F;color:#fff}
p{position:absolute;left:56px;top:544px;font-size:36px}</style>
<h1>2027 請 <em>5</em> 天，躺 <em>${P.lengthOf(b)}</em> 天</h1>
<div class="cat"><img src="${src("cat-head.webp")}"><i></i><img src="${src("cat-tail.webp")}"></div>
<div class="days">${cells}</div><p>還有高鐵、台鐵連假車票哪天開賣</p></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "long-weekend-"));
const file = path.join(tmp, "share.html");
const shot = path.join(tmp, "share.png");
fs.writeFileSync(file, html);
execFileSync(exe, ["--headless=new", "--mute-audio", "--disable-gpu", "--hide-scrollbars", "--window-size=1200,630", `--user-data-dir=${path.join(tmp, "p")}`, "--virtual-time-budget=9000", `--screenshot=${shot}`, pathToFileURL(file).href], { stdio: "ignore", timeout: 60_000 });
await sharp(shot).resize(1200, 630).png({ palette: true, quality: 92 }).toFile(path.join(IMG, "share.png"));
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log("share.png", fs.statSync(path.join(IMG, "share.png")).size);
