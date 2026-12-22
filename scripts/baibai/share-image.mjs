// 重做分享縮圖 public/images/baibai/share.png（1200×630）。改了除夕的內容或換貓才要跑：
// node scripts/baibai/share-image.mjs（用這台電腦的 Edge 或 Chrome 拍，路徑可用 BROWSER_PATH 指定）
import "./ts.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";

const { Art, boxOf } = await import("../../app/baibai/art.tsx");
const { dayOf, weekday } = await import("../../app/baibai/days.ts");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const IMAGES = path.join(ROOT, "public", "images", "baibai");
const EXE = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => p && fs.existsSync(p));
const cat = `data:image/webp;base64,${fs.readFileSync(path.join(IMAGES, "cat-awake.webp")).toString("base64")}`;
const eve = dayOf("eve");
const [, m, d] = eve.date.split("-").map(Number);
const put = (kind, n = 1, k = 1.5) => `<i style="width:${boxOf(kind, n).w * k}px">${renderToStaticMarkup(h(Art, { kind, n }))}</i>`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baibai-"));
fs.writeFileSync(path.join(dir, "a.html"), `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@800&family=Noto+Serif+TC:wght@700&family=Noto+Sans+TC:wght@500;700&display=block">
<style>
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#FBF4E6;overflow:hidden;position:relative;color:#2D3A31;font:500 30px/1.4 'Noto Sans TC',sans-serif}
.l{position:absolute;left:60px;top:44px;width:500px}
h1{margin:0;font:700 74px/1.2 'Noto Serif TC',serif;white-space:nowrap}
.d{display:flex;align-items:center;gap:34px;margin-top:152px;position:relative}
.day{width:230px;text-align:center;background:#A8342A;color:#fff;border:4px solid #7C231B;border-radius:8px 8px 20px 20px;box-shadow:0 0 0 6px #E2A93E,0 14px 26px rgba(124,35,27,.3);overflow:hidden}
.day b{display:block;background:#7C231B;color:#FFEFC9;font:700 38px/1.6 'Noto Serif TC',serif}
.day span{display:block;font:800 88px/1.15 'Playfair Display',serif;font-variant-numeric:lining-nums}
.day small{display:block;padding-bottom:10px;font-size:25px}
.n{font:700 62px/1.35 'Noto Serif TC',serif;color:#A8342A;white-space:nowrap}
p{margin:30px 0 0;font-size:31px;line-height:1.5;white-space:nowrap}
.cat{position:absolute;left:12px;bottom:100%;width:206px;transform:translateY(24%);z-index:2}
.t{position:absolute;left:606px;right:44px;top:46px;height:528px;padding:38px 36px;background:#A8342A;border-radius:26px 26px 8px 8px;box-shadow:0 16px 30px rgba(70,30,10,.32)}
.t:before{content:"";position:absolute;inset:12px 12px 26px;border:3px solid #E2A93E;border-radius:17px}
.t:after{content:"";position:absolute;left:0;right:0;bottom:-7px;height:22px;background:radial-gradient(circle at 16px 5px,#E2A93E 12px,transparent 13px) 0 0/32px 22px repeat-x}
.r{position:relative;display:flex;justify-content:space-around;align-items:flex-end;margin-bottom:21px}.r i{display:block}.r svg{display:block;width:100%;height:auto}
.r.e{justify-content:space-between}
</style>
<div class="l"><h1>過年拜拜小抄</h1><div class="d"><img class="cat" src="${cat}"><div class="day"><b>${eve.name}</b><span>${m}/${d}</span><small>星期${weekday(eve.date)}</small></div><div class="n">要準備<br>${eve.tables.filter((t) => !t.optional).length} 桌</div></div>
<p>擺什麼、各幾份，買到一樣勾一樣</p></div>
<div class="t"><div class="r e">${put("orange", 1, 1.6)}${put("spring", 1, 1.6)}${put("fa", 1, 1.6)}${put("orange", 1, 1.6)}</div><div class="r">${put("cup", 3, 1.5)}</div><div class="r">${put("meat3", 1, 1.6)}</div><div class="r">${put("nian", 1, 1.5)}${put("fruit", 3, 1.6)}</div></div></div>`);
const shot = path.join(dir, "a.png");
execFileSync(EXE, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(dir, "u")}`, "--hide-scrollbars", "--window-size=1200,630", "--virtual-time-budget=8000", `--screenshot=${shot}`, pathToFileURL(path.join(dir, "a.html")).href], { stdio: "ignore" });
await sharp(shot).resize(1200, 630).png({ palette: true, quality: 92 }).toFile(path.join(IMAGES, "share.png"));
console.log("做好了：public/images/baibai/share.png", fs.statSync(path.join(IMAGES, "share.png")).size, "bytes");
