// 重做 /relatives 的字型子集和分享縮圖：node scripts/relatives-assets.mjs
// 只要改了 app/relatives/ 裡的任何文字就要跑一次，不然新的字會變成別的字型。
// 只做其中一種：後面加 font 或 share。
// 換貓的圖：node scripts/relatives-assets.mjs cats 圖的資料夾。會縮到頁面用得到的大小，之後再跑一次 share。
// 換背景音樂：node scripts/relatives-assets.mjs sound a 音檔的資料夾（a 或 b）。檔案、循環秒數、頁面上的出處會一起換好。
// font：向 Google Fonts 拿「只含這頁用到的字」的粉圓體（Huninn，OFL 授權），放進 public/fonts/relatives/。
// share：用網頁裡同一套插畫排出 1200×630 的分享縮圖。需要 Edge 或 Chrome。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import "./relatives-ts.mjs";
import { charsUsed } from "./relatives-chars.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FONT_DIR = path.join(ROOT, "public", "fonts", "relatives");
const IMG_DIR = path.join(ROOT, "public", "images", "relatives");
const only = process.argv[2];

/** Google 一次最多收八百多字，所以分兩個檔：介面用的字先到，題庫的字另外一個 */
async function font() {
  const { ui, bank } = charsUsed();
  const range = (t) => [...t].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`).join(", ");
  fs.mkdirSync(FONT_DIR, { recursive: true });
  let css = "/* 由 scripts/relatives-assets.mjs 產生，不要手改。粉圓體 Huninn 的子集，授權見 public/fonts/relatives/OFL.txt */\n";
  for (const [name, chars] of [["ui", ui], ["bank", bank]]) {
    const res = await fetch(`https://fonts.googleapis.com/css2?family=Huninn&text=${encodeURIComponent(chars)}`, {
      headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" },
    });
    if (!res.ok) throw new Error(`字型樣式拿不到：${res.status}`);
    const urls = [...(await res.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
    if (urls.length !== 1) throw new Error(`${name} 預期一個字型檔，拿到 ${urls.length} 個。字太多就要再分一個檔`);
    const file = Buffer.from(await (await fetch(urls[0])).arrayBuffer());
    if (file.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error("拿到的不是 woff2");
    fs.writeFileSync(path.join(FONT_DIR, `huninn-${name}.woff2`), file);
    css += `@font-face {\n  font-family: "Huninn Relatives";\n  src: url("/fonts/relatives/huninn-${name}.woff2") format("woff2");\n  font-display: swap;\n  unicode-range: ${range(chars)};\n}\n`;
    console.log(`字型 ${name}：${[...chars].length} 個字，${(file.length / 1024).toFixed(0)} KB`);
  }
  fs.writeFileSync(path.join(ROOT, "app", "relatives", "font.css"), css);
  const license = await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/huninn/OFL.txt");
  if (!license.ok) throw new Error("授權檔拿不到");
  fs.writeFileSync(path.join(FONT_DIR, "OFL.txt"), await license.text());
}

async function share() {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ShareCover } = await import(pathToFileURL(path.join(ROOT, "app", "relatives", "art", "ShareCover.tsx")).href);
  const exe = [
    process.env.BROWSER_PATH,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
  ].find((p) => p && fs.existsSync(p));
  if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "relatives-"));
  const file = path.join(tmp, "share.html");
  const raw = path.join(tmp, "share.png");
  const face = ["ui", "bank"].map((n, i) => `@font-face{font-family:"${["Huninn Relatives", "Huninn Bank"][i]}";src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FONT_DIR, `huninn-${n}.woff2`)).toString("base64")})}`).join("");
  const cat = `data:image/webp;base64,${fs.readFileSync(path.join(IMG_DIR, "cat-walk.webp")).toString("base64")}`;
  fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>${face}*{margin:0}</style>${renderToStaticMarkup(createElement(ShareCover, { cat }))}`);
  try {
    execFileSync(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "profile")}`, "--hide-scrollbars", "--no-first-run", "--force-device-scale-factor=1",
      "--window-size=1200,630", "--virtual-time-budget=4000", `--screenshot=${raw}`, pathToFileURL(file).href], { stdio: "ignore" });
    fs.mkdirSync(IMG_DIR, { recursive: true });
    const out = path.join(IMG_DIR, "share.png");
    await sharp(raw).png({ palette: true, quality: 95, effort: 8 }).toFile(out);
    console.log(`分享縮圖：${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

/** 貓的圖縮成頁面用得到的大小。寬高寫在 app/relatives/art/cats.ts */
async function cats(from) {
  const { CAT_SIZE } = await import(pathToFileURL(path.join(ROOT, "app", "relatives", "art", "cats.ts")).href);
  if (!from) throw new Error("用法：node scripts/relatives-assets.mjs cats 圖的資料夾");
  for (const [pose, [width, height]] of Object.entries(CAT_SIZE)) {
    const out = path.join(IMG_DIR, `cat-${pose}.webp`);
    await sharp(path.join(from, `cat-${pose}.webp`)).resize(width, height, { fit: "fill" }).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(out);
    console.log(`貓 ${pose}：${width}×${height}，${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
  }
}

/**
 * 從放音檔的資料夾換成第 a 或 b 首。只留選中那一首的檔案，還有幾個小遊戲共用的那幾個音效。
 * 只換音檔，不換程式：這個遊戲的 game-sound.ts、presets.ts、connect.ts 都改過了。自己加的音效由 relatives-sfx.py 產生
 */
async function sound(version, kit) {
  const from = kit && path.join(kit, "sounds", "relatives");
  if (!["a", "b"].includes(version) || !from || !fs.existsSync(path.join(from, `music-${version}.mp3`))) throw new Error("用法：node scripts/relatives-assets.mjs sound a 音檔的資料夾");
  const { pick, relatives } = await import(pathToFileURL(path.join(ROOT, "app", "relatives", "sound", "presets.ts")).href);
  const { music, sounds } = pick(relatives, version);
  const to = path.join(ROOT, "public", "sounds", "relatives");
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(to)) if (f.startsWith("music-")) fs.rmSync(path.join(to, f));
  const files = [music.base.file, ...music.layers.map((t) => t.file), ...sounds.map((n) => `${n}.mp3`)];
  for (const f of files) if (fs.existsSync(path.join(from, f))) fs.copyFileSync(path.join(from, f), path.join(to, f));
  fs.writeFileSync(path.join(ROOT, "app", "relatives", "sound", "version.ts"), `// 由 scripts/relatives-assets.mjs 的 sound 產生。要換音樂就重跑一次，不要手改\nexport const MUSIC: "a" | "b" = "${version}";\n`);
  const size = files.reduce((n, f) => n + fs.statSync(path.join(to, f)).size, 0);
  console.log(`音樂 ${version}：${files.length} 個檔，${(size / 1024).toFixed(0)} KB`);
}

if (only === "cats") await cats(process.argv[3]);
if (only === "sound") await sound(process.argv[3], process.argv[4]);
if (!only || only === "font") await font();
if (!only || only === "share") await share();
