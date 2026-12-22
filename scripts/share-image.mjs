// 重做全站的分享圖 public/images/share.png（1200×630，貼首頁到 LINE、Threads 時出現的那張）。
// 平常不用跑；換頭像或改那句話的時候才跑：node scripts/share-image.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const IMAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "images");
const EXE = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find((p) => p && fs.existsSync(p));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "share-"));
const face = `data:image/webp;base64,${fs.readFileSync(path.join(IMAGES, "blog-avatar-cat.webp")).toString("base64")}`;

fs.writeFileSync(path.join(dir, "a.html"), `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Noto+Serif+TC:wght@700&family=Noto+Sans+TC:wght@500&display=block">
<style>
body{margin:0;width:1200px;height:630px;background:#F9F8F4;display:flex;align-items:center;gap:56px;padding:0 72px;box-sizing:border-box;color:#2D3A31;overflow:hidden}
img{width:420px;height:420px;border-radius:50%;flex:none;box-shadow:0 14px 44px rgba(45,58,49,.18)}
h1{margin:0 0 26px;font:700 78px/1.15 'Playfair Display','Noto Serif TC',serif;white-space:nowrap}
p{margin:0;font:700 46px/1.62 'Noto Serif TC',serif;white-space:nowrap}
b{color:#9E4F39}
small{display:block;margin-top:26px;font:500 30px/1.5 'Noto Sans TC',sans-serif;color:#5C6B55}
</style><img src="${face}"><div><h1>Judy's Blog</h1><p>一個人帶<b>一群 AI</b> 做事，<br>邊做邊記</p><small>免費小工具・AI 實測・讀書筆記</small></div>`);
const shot = path.join(dir, "a.png");
execFileSync(EXE, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(dir, "u")}`, "--hide-scrollbars", "--window-size=1200,630", "--virtual-time-budget=8000", `--screenshot=${shot}`, pathToFileURL(path.join(dir, "a.html")).href], { stdio: "ignore" });
await sharp(shot).resize(1200, 630).png({ palette: true, quality: 90 }).toFile(path.join(IMAGES, "share.png"));
console.log("做好了：public/images/share.png", fs.statSync(path.join(IMAGES, "share.png")).size, "bytes");
