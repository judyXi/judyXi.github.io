// 重做「手機變大字牌」的分享縮圖：node scripts/big-sign-share.mjs
// 會寫出 public/images/big-sign/share.png。改了工具名稱或舉牌的兩位（Holders.tsx）後要跑一次。
// 需要 Edge 或 Chrome，並連得上 Google Fonts。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import ts from "typescript";
import { SIGN_TITLE } from "../app/big-sign/sign.ts";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "images", "big-sign");
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

// 直接用頁面上的插圖，兩邊才不會越改越不像
const js = ts.transpileModule(fs.readFileSync(path.join(ROOT, "app", "big-sign", "Holders.tsx"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const mod = { exports: {} };
new Function("require", "module", "exports", js)(createRequire(import.meta.url), mod, mod.exports);
const svg = (el) => renderToStaticMarkup(el);
// 貓的插圖直接塞進 HTML，暫存資料夾裡的頁面才讀得到
const inline = (name) => `data:image/webp;base64,${fs.readFileSync(path.join(OUT, name)).toString("base64")}`;
const art = { awake: inline("cat-awake.webp"), sleep: inline("cat-sleep.webp") };

const W = 900;
const TOP = 268;
const html = `<!doctype html><html lang="zh-TW"><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700&display=block">
<style>*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;background:#2F674B;color:#1B1B19;font-family:"Noto Sans TC"}
.h{position:absolute;left:${(1200 - W) / 2}px;top:${TOP - W * (100 / 360)}px;width:${W}px}.h svg{display:block;width:100%;overflow:visible}
.card{position:absolute;left:44px;right:44px;top:${TOP}px;height:420px;border-radius:44px;background:#FFD53D;text-align:center}
h1{font-size:168px;line-height:1.2;font-weight:700;margin-top:50px;white-space:nowrap}p{font-size:42px;line-height:1.4;font-weight:500;margin-top:6px}</style>
<div class="h">${svg(createElement(mod.exports.HoldersBack, { awake: true, art }))}</div>
<div class="card"><h1>${SIGN_TITLE}</h1><p>打幾個字，整支手機就是一塊牌子</p></div>
<div class="h">${svg(createElement(mod.exports.HoldersFront, { art }))}</div></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "big-sign-share-"));
try {
  const file = path.join(tmp, "share.html");
  const shot = path.join(tmp, "share.png");
  fs.writeFileSync(file, html);
  execFileSync(exe, ["--headless=new", "--mute-audio", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2", "--window-size=1200,630", "--virtual-time-budget=8000", `--user-data-dir=${path.join(tmp, "p")}`, `--screenshot=${shot}`, pathToFileURL(file).href], { stdio: "ignore", timeout: 60000 });
  fs.mkdirSync(OUT, { recursive: true });
  await sharp(shot).resize(1200, 630).png({ palette: true, quality: 90, compressionLevel: 9 }).toFile(path.join(OUT, "share.png"));
  console.log("寫好了", path.join(OUT, "share.png"), Math.round(fs.statSync(path.join(OUT, "share.png")).size / 1024) + "KB");
} finally {
  try {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // 瀏覽器還沒放手就留在暫存資料夾
  }
}
