// 重做行動電源工具的分享縮圖：node scripts/power-bank-images.mjs
// 會寫出 public/images/power-bank/share.png，分享連結和 /tools 卡片共用。改了工具名稱或貓的插圖後要跑一次。
// 需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import sharp from "sharp";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "images", "power-bank");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

// 讓 Node 直接讀 art.tsx，貓跟頁面上的是同一隻
registerHooks({
  load(url, ctx, next) {
    if (!url.endsWith(".tsx")) return next(url, ctx);
    const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { Cat, Mark } = await import(pathToFileURL(path.join(ROOT, "app", "power-bank", "art.tsx")).href);
const svg = (C, props) => renderToStaticMarkup(createElement(C, props));
// 貓的插圖直接塞進 HTML，暫存資料夾裡的頁面才讀得到
const inline = (mood) => `data:image/webp;base64,${fs.readFileSync(path.join(ROOT, "public", "images", "power-bank", `cat-${mood}.webp`)).toString("base64")}`;

const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700;900&display=block">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{width:1200px;height:630px;overflow:hidden;position:relative;background:#D8E6ED;color:#1E2B3A;font-family:"Noto Sans TC";font-weight:700}
h1{position:absolute;left:64px;top:30px;font-size:104px;line-height:1.2;font-weight:900;letter-spacing:-.01em}
.cat{position:absolute;left:836px;top:82px;width:318px}.cat svg{display:block;width:100%}
.bank{position:absolute;left:48px;top:296px;width:1104px;height:400px;border-radius:58px;background:#2B3D56;padding:34px 34px 0}
.row{display:flex;align-items:center;gap:22px;height:92px;border-radius:26px;padding:0 28px;font-size:52px;white-space:nowrap;color:#D5DFE8;font-weight:500}
.row svg{width:52px;height:52px;flex:none;color:#FF9C86}
.pick{background:#fff;color:#1E2B3A;font-weight:700}.pick svg{color:#1F7A4D}
.pick b{background:#FFC93F;border-radius:16px;padding:2px 20px;font-weight:900}
.bar{position:absolute;left:34px;right:34px;top:236px;height:64px;border-radius:32px;overflow:hidden;display:grid;grid-template-columns:1fr 1fr 1fr;font-size:36px;line-height:64px;text-align:center}
.bar i{font-style:normal}
</style>
<h1>行動電源<br>能不能上飛機？</h1>
<div class="bank">
  <p class="row pick">${svg(Mark, { level: "can" })}電池容量 20000mAh <b>3.7V</b></p>
  <p class="row">${svg(Mark, { level: "no" })}輸出 5V⎓3A</p>
  <p class="bar"><i style="background:#1F7A4D;color:#fff">可以帶</i><i style="background:#FFC93F">先問</i><i style="background:#C4361F;color:#fff">不能帶</i></p>
</div>
<div class="cat">${svg(Cat, { mood: "ask", src: inline })}</div></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "power-bank-img-"));
try {
  const file = path.join(tmp, "share.html");
  const raw = path.join(tmp, "share.png");
  fs.writeFileSync(file, html);
  execFileSync(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run",
    "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=15000", `--screenshot=${raw}`, pathToFileURL(file).href], { stdio: "ignore" });
  fs.mkdirSync(OUT, { recursive: true });
  await sharp(raw).png({ palette: true, quality: 95, effort: 7 }).toFile(path.join(OUT, "share.png"));
  console.log("做好 share.png");
} finally {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
