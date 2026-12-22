// 重做「過年刮刮樂戒賭模擬器」的分享縮圖：node scripts/scratch-card-images.mjs
// 會寫出 public/images/scratch-card/share.png（1200×630，/tools 卡片也用這張）。
// 改了標題、票名或 $2,000 的獎項表之後要跑一次。需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { load } from "./scratch-card-ts.mjs";

const { FAKE, TITLE } = await load("copy");
const { money } = await load("ledger");
const { oddsOf, ticketOf } = await load("tickets");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "app", "scratch-card");
const IMG = path.join(ROOT, "public", "images", "scratch-card");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const url = (...p) => pathToFileURL(path.join(...p)).href;
const t = ticketOf("p2000");
// 照官方獎項表算的長期平均，不是抽樣
const lose = Math.round(t.pack * (t.price - oddsOf(t).back));

const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700&display=block">
<style>
@font-face{font-family:sc;src:url("${url(APP, "fonts", "display.woff2")}");font-weight:900}
${fs.readFileSync(path.join(APP, "scratch.css"), "utf8")}
html{font-size:16px}*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;font-family:"Noto Sans TC"}
.sc-root{--sc-display:sc;--font-body:"Noto Sans TC"}
.sc-table{width:1200px;height:630px;padding:0;position:relative}
.sc-table h1{position:absolute;left:54px;top:88px;font:900 96px/1.22 sc;color:#FFF3DC;white-space:pre}
.hook{position:absolute;left:58px;top:362px;font:700 38px/1.5 "Noto Sans TC"}
.hook b{display:block;font:900 84px/1.15 sc;color:#FFC64B}
.fake{position:absolute;left:58px;bottom:40px;background:#33271F;border-radius:99px;padding:8px 26px;font:700 28px/1.5 "Noto Sans TC"}
.sc-stage{position:absolute;left:606px;top:44px;width:548px;--cat:262px;padding-top:174px}
.sc-ticket{padding:18px 20px 14px}.sc-ticket-top{padding:44px 6px 12px}
.sc-ticket-name{font-size:50px}.sc-ticket-price{font-size:36px;padding:12px 20px 10px}
.sc-panel{height:214px}.sc-big{font-size:74px}.sc-said{justify-content:flex-start;padding:22px 26px}
.sc-panel canvas,.air{position:absolute;inset:0;width:100%;height:100%}
.air{inset:auto;left:560px;top:0;width:640px;height:630px;z-index:5}
.sc-ticket-foot{display:none}
</style>
<div class="sc-root"><div class="sc-table">
<h1>${TITLE.slice(0, 5)}\n${TITLE.slice(5)}</h1>
<p class="hook">${money(t.price)} 的刮一整本，平均<b>輸 ${money(lose)}</b></p>
<p class="fake">${FAKE}</p>
<div class="sc-stage"><span class="sc-cat"><img src="${url(IMG, "peek-doubt.webp")}"></span>
<div class="sc-ticket is-p2000"><div class="sc-ticket-top"><span class="sc-ticket-name">${t.name}</span><span class="sc-ticket-price">${money(t.price)}</span></div>
<div class="sc-panel"><div class="sc-said"><p class="sc-big">中 $1,000</p></div><canvas id="coat"></canvas></div></div></div>
<canvas class="air" id="air" width="640" height="630"></canvas>
</div></div>
<script>
let s=7;const R=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff};
const el=document.getElementById("coat"),w=el.width=el.clientWidth,h=el.height=el.clientHeight,c=el.getContext("2d");
const g=c.createLinearGradient(0,0,w,h);[["#C3C7CF",0],["#E9EBEF",.22],["#BFC3CC",.42],["#D9DCE2",.6],["#B4B9C3",.8],["#DDE0E6",1]].forEach(([k,a])=>g.addColorStop(a,k));
c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle="rgba(112,118,132,.24)";
for(let j=0,y=16;y<h+50;j++,y+=40)for(let x=j%2?0:25;x<w+50;x+=50){c.beginPath();c.ellipse(x,y+4,7.5,6.2,0,0,7);for(const[a,b]of[[-9,-3],[-3.3,-8.4],[3.3,-8.4],[9,-3]]){c.moveTo(x+a+2.8,y+b);c.ellipse(x+a,y+b,2.8,3.6,0,0,7)}c.fill()}
c.globalCompositeOperation="destination-out";c.lineCap="round";c.lineWidth=66;
const path=[[14,22],[w-70,14],[24,62],[w-34,58],[18,104],[w-96,100],[60,128],[w-210,136]];
for(let i=1;i<path.length;i++){const[a,b]=path[i-1],[x,y]=path[i];c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.stroke();for(let k=0;k<90;k++){const u=R(),q=R()*6.28;c.beginPath();c.arc(a+(x-a)*u+Math.cos(q)*34,b+(y-b)*u+Math.sin(q)*34,2+R()*6,0,7);c.fill()}}
const d=document.getElementById("air").getContext("2d");
for(let i=0;i<120;i++){const x=70+R()*540,y=430+R()*R()*190;d.save();d.translate(x,y);d.rotate(R()*6);d.fillStyle=["#C3C7CF","#EDEFF2","#9BA1AE","#FFFFFF"][i%4];const z=5+R()*9;d.fillRect(-z/2,-z/2,z,z*.7);d.restore()}
</script></html>`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scratch-card-"));
try {
  fs.writeFileSync(path.join(dir, "share.html"), html);
  execFileSync(exe, ["--headless=new", "--mute-audio", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", `--user-data-dir=${path.join(dir, "p")}`,
    "--window-size=1200,630", "--virtual-time-budget=8000", `--screenshot=${path.join(dir, "share.png")}`, url(dir, "share.html")], { stdio: "ignore", timeout: 60_000 });
  const out = path.join(IMG, "share.png");
  await sharp(path.join(dir, "share.png")).resize(1200, 630, { fit: "cover", position: "top" }).png({ palette: true, quality: 92, effort: 9 }).toFile(out);
  console.log(`share.png ${(fs.statSync(out).size / 1024).toFixed(0)} KB，平均輸 ${money(lose)}`);
} finally {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
