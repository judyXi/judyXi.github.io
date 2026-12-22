// 重做分享縮圖：node scripts/life-exam-images.mjs
// 寫出 public/images/life-exam/share.png（1200×630，也是免費工具總頁那張卡片的圖）。
// 改了標題、貓或第一題之後要跑一次。需要 Edge 或 Chrome，並連得上 Google Fonts。
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { CAT_BOX, INK, catShapes, pawShapes, stampMask } from "../app/life-exam/art.ts";
import { CAT_ART } from "../app/life-exam/cat-art.ts";
import { EXAM_TITLE } from "../app/life-exam/exam.ts";
import { launch } from "./life-exam-browser.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "images", "life-exam", "share.png");
const svg = (list) => list.map((s) => `<path d="${s.d}" fill="${s.fill ?? "none"}"${s.line ? ` stroke="${s.line}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"` : ""}/>`).join("");
const top = 128; // 紙的上緣
const wide = 186; // 新貓頭上耳朵較高，210 會切到耳尖
const box = CAT_ART ?? CAT_BOX;
const place = `position:absolute;right:112px;top:${top - (box.edge * wide) / box.w}px;width:${wide}px`;
const cat = CAT_ART
  ? `<img style="${place}" src="data:image/${path.extname(CAT_ART.calm).slice(1)};base64,${fs.readFileSync(path.join(OUT, "..", "..", "..", CAT_ART.calm)).toString("base64")}">`
  : `<svg style="${place}" viewBox="0 0 ${CAT_BOX.w} ${CAT_BOX.h}">${svg([...catShapes("calm"), ...pawShapes])}</svg>`;
const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&family=Iansui&display=block">
<style>*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;color:${INK.navy};font-family:"LXGW WenKai TC";font-weight:700;background-color:${INK.desk};
background-image:linear-gradient(${INK.grid} 3px,transparent 3px),linear-gradient(90deg,${INK.grid} 3px,transparent 3px),linear-gradient(#4a7a60 2px,transparent 2px),linear-gradient(90deg,#4a7a60 2px,transparent 2px);background-size:240px 240px,240px 240px,48px 48px,48px 48px}
.p{position:absolute;left:60px;top:128px;width:1080px;height:560px;background:${INK.paper};box-shadow:0 20px 50px rgba(16,36,26,.5)}
h1{position:absolute;left:108px;top:150px;font-size:76px;line-height:1.3;letter-spacing:.02em}
hr{position:absolute;left:108px;top:262px;width:984px;border:0;border-bottom:10px double ${INK.navy}}
.q{position:absolute;left:108px;top:292px;font-size:58px;line-height:1.4}
.b{position:absolute;top:478px;width:128px;height:128px;border:5px solid ${INK.navy};background:#fff;display:grid;place-items:center;font:400 84px/1 "Iansui"}
.s{position:absolute;right:104px;top:360px;padding:8px 40px 14px;text-align:center;color:${INK.red};border:12px double;outline:5px solid;outline-offset:6px;transform:rotate(-8deg);mix-blend-mode:multiply;-webkit-mask:${stampMask} center/100% 100%;-webkit-mask-clip:no-clip}
.s b{display:block;font-size:112px;line-height:1.1}.s span{font-size:42px;line-height:1.2}</style>
<div class="p"></div>${cat}
<h1>${EXAM_TITLE}</h1><hr><p class="q">在捷運上喝一小口白開水，<br>也會被罰？</p>
<div class="b" style="left:108px">○</div><div class="b" style="left:260px">✗</div>
<div class="s"><b>罰？</b><span>開給誰</span></div></html>`;

const b = await launch();
const p = await b.open({ width: 1200, height: 630, scale: 1, touch: false });
await p.go(`data:text/html;base64,${Buffer.from(html).toString("base64")}`);
await p.until("document.fonts.ready.then(() => [...document.fonts].filter((f) => f.status === 'loaded').length >= 3)", 20000);
const tmp = `${OUT}.tmp`;
await p.shot(tmp);
await b.close();
await sharp(fs.readFileSync(tmp)).png({ palette: true, quality: 92, effort: 9 }).toFile(OUT);
fs.rmSync(tmp);
console.log(`寫好 ${OUT}，${Math.round(fs.statSync(OUT).size / 1024)} KB`);
