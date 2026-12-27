// 重做分享縮圖：node scripts/banknote-share.mjs
// 寫出 public/images/banknote/share.png（1200×630），分享連結和 /tools 卡片共用。金額用 rules.ts 算，不手寫。
// 需要 Edge 或 Chrome，並連得上 Google Fonts。
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { judge, money, percent } from "../app/banknote/rules.ts";

const IMAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "images");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const kept = 120;
const { amount } = judge({ denom: 1000, pieces: "one", look: "clear", cause: "accident", voided: false, kept });
const cat = `data:image/webp;base64,${fs.readFileSync(path.join(IMAGES, "red-envelope", "cat-worry.webp")).toString("base64")}`;
// 20×10 的鈔票，從上面 16.5 撕到下面 7.5，左邊剛好剩 60%
const rough = [0, 0.5, -0.45, 0.35, -0.5, 0.55, -0.35, 0.4, -0.5, 0.3, 0];
const tear = rough.map((r, i) => `${(16.5 - 0.9 * i + r - 0.03).toFixed(2)} ${i}`).join("L");
const note = `<svg class="note" viewBox="-0.3 -0.3 20.6 10.6"><defs><clipPath id="left"><path d="M0 0L${tear}L0 10Z"/></clipPath></defs>
<rect width="20" height="10" rx=".5" fill="#fff" opacity=".45"/><rect width="20" height="10" rx=".5" fill="none" stroke="#7C5B33" stroke-width=".16" stroke-dasharray=".5 .42"/>
<g clip-path="url(#left)"><rect width="20" height="10" rx=".5" fill="#CFE0EF"/><rect x=".6" y=".6" width="18.8" height="8.8" rx=".3" fill="none" stroke="#86A8C9" stroke-width=".22"/>
<path d="M1.6 2.1H14M1.6 7.9H14" stroke="#86A8C9" stroke-width=".2"/><text x="1.5" y="6.5" font-size="4.1" font-weight="900" fill="#2F557B">1000</text></g>
<path d="M${tear}" fill="none" stroke="#fff" stroke-width=".34" stroke-linejoin="round"/></svg>`;
const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@700;900&display=block">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;position:relative;background:#FAD98B;color:#3B2A14;font-family:"Noto Sans TC";font-weight:900}
h1{position:absolute;left:56px;top:30px;font-size:112px;line-height:1.22}
.note{position:absolute;left:46px;top:326px;width:560px;transform:rotate(-3deg)}
.card{position:absolute;left:650px;top:340px;width:494px;height:252px;border-radius:34px;background:#1F5B45;color:#fff;padding:26px 40px}
.card p{font-size:52px;line-height:1.3}
.card b{display:block;margin-top:4px;font-size:92px;line-height:1.24;color:#FFE08F;white-space:nowrap}
img{position:absolute;right:82px;top:44px;width:330px}
</style>
<h1>這張破鈔票，<br>還能換多少？</h1>${note}<div class="card"><p>剩 ${percent(kept)}，可以換</p><b>${money(amount)}</b></div><img src="${cat}"></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "banknote-img-"));
try {
  const file = path.join(tmp, "share.html");
  const raw = path.join(tmp, "share.png");
  fs.writeFileSync(file, html);
  execFileSync(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run",
    "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=15000", `--screenshot=${raw}`, pathToFileURL(file).href], { stdio: "ignore", timeout: 60000 });
  const out = path.join(IMAGES, "banknote", "share.png");
  await sharp(raw).png({ palette: true, quality: 95, effort: 7 }).toFile(out);
  console.log("做好 share.png", fs.statSync(out).size, "bytes");
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
