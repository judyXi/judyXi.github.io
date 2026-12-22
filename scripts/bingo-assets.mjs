// 重做 /bingo 的字型子集和圖片：node scripts/bingo-assets.mjs [font|cats|share]
// font：改過 app/bingo/ 裡的任何文字就要跑一次，不然新的字會變成別的字型。
//       向 Google Fonts 拿「只含這頁用到的字」的 Noto Sans TC 700 和 Noto Serif TC 900（OFL 授權）。
// cats：把去背前的貓圖（藍底、綠紙）變成透明背景。CATS=資料夾，裡面放 peek.png、back.png。
// share：用網站上同一套畫法排出 1200×630 的分享縮圖。先 npm run build，開好 node scripts/preview.mjs 4364，
//        再 PLAYWRIGHT=某個資料夾/node_modules/playwright/index.mjs node scripts/bingo-assets.mjs share
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import ts from "typescript";
import "./bingo-ts.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "app", "bingo");
const FONT_DIR = path.join(ROOT, "public", "fonts", "bingo");
const IMG_DIR = path.join(ROOT, "public", "images", "bingo");
const only = process.argv[2];

/** 程式裡會顯示出來的字，註解不算 */
function charsIn(file, set) {
  const src = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function walk(n) {
    if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) for (const ch of n.text) if (ch > "\u007e") set.add(ch);
    ts.forEachChild(n, walk);
  })(src);
}
export async function charsUsed() {
  const { DECKS } = await import("../app/bingo/decks.ts");
  const { GAME_TITLE } = await import("../app/bingo/rules.ts");
  const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
  const sans = new Set(ascii);
  for (const f of fs.readdirSync(APP).filter((x) => /\.tsx?$/.test(x))) charsIn(path.join(APP, f), sans);
  const serif = new Set(ascii);
  for (const s of [GAME_TITLE, "宜忌", ...Object.values(DECKS).flatMap((d) => [d.name, d.tab, ...d.titles.map((t) => t.name), ...d.lines.map((l) => l.name)])]) for (const ch of s) serif.add(ch);
  const join = (s) => [...s].sort().join("");
  return { sans: join(sans), serif: join(serif) };
}

async function font() {
  const used = await charsUsed();
  fs.mkdirSync(FONT_DIR, { recursive: true });
  let css = "/* 由 scripts/bingo-assets.mjs 產生，不要手改。Noto Sans TC、Noto Serif TC 的子集，授權見 public/fonts/bingo/OFL.txt */\n";
  for (const [name, family, weight, chars] of [["sans", "Noto Sans TC", 700, used.sans], ["serif", "Noto Serif TC", 900, used.serif]]) {
    // 一次給太多字，Google 會退回整套字型，所以分批
    const list = [...chars];
    for (let part = 0; part * 700 < list.length; part++) {
      const some = list.slice(part * 700, part * 700 + 700);
      const res = await fetch(`https://fonts.googleapis.com/css2?family=${family.replaceAll(" ", "+")}:wght@${weight}&text=${encodeURIComponent(some.join(""))}`, {
        headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" },
      });
      if (!res.ok) throw new Error(`字型樣式拿不到：${res.status}`);
      const urls = [...(await res.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
      if (urls.length !== 1) throw new Error(`${name} 預期一個字型檔，拿到 ${urls.length} 個`);
      const file = Buffer.from(await (await fetch(urls[0])).arrayBuffer());
      if (file.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error("拿到的不是 woff2");
      const out = `${name}-${part}.woff2`;
      fs.writeFileSync(path.join(FONT_DIR, out), file);
      css += `@font-face {\n  font-family: "Bingo ${name === "sans" ? "Sans" : "Serif"}";\n  src: url("/fonts/bingo/${out}") format("woff2");\n  font-weight: ${weight};\n  font-display: swap;\n  unicode-range: ${some.map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`).join(", ")};\n}\n`;
      console.log(`字型 ${out}：${some.length} 個字，${(file.length / 1024).toFixed(0)} KB`);
    }
  }
  fs.writeFileSync(path.join(APP, "font.css"), css);
  const license = await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/notosanstc/OFL.txt");
  if (!license.ok) throw new Error("授權檔拿不到");
  fs.writeFileSync(path.join(FONT_DIR, "OFL.txt"), await license.text());
}

/**
 * 去背。貓身上每個顏色都偏暖（紅 ≥ 綠 ≥ 藍），背景是藍的、紙是綠的，
 * 所以看「暖不暖」就分得出來，影子（比較深的綠和藍）也會一起拿掉。
 */
async function cut(file, out, width) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const rgba = Buffer.alloc(w * h * 4);
  let [x0, x1, y0, y1] = [w, 0, h, 0];
  // 紙邊：最左邊那一欄從藍變綠的地方
  let edge = h;
  for (let y = 1; y < h; y++) if (data[(y * w + 4) * 3 + 1] > data[(y * w + 4) * 3 + 2] + 8) { edge = y; break; }
  for (let y = 0; y < h; y++) {
    const side = (y * w + 4) * 3;
    const back = [data[side], data[side + 1], data[side + 2]];
    const cool = y >= edge ? 1 : 2; // 綠紙看綠色，藍底看藍色
    const cold = (back[0] - back[cool]) / back[cool];
    for (let x = 0; x < w; x++) {
      const p = [data[(y * w + x) * 3], data[(y * w + x) * 3 + 1], data[(y * w + x) * 3 + 2]];
      const warm = (p[0] - p[cool]) / Math.max(p[cool], 1);
      const a = Math.min(1, Math.max(0, (warm - cold * 0.8) / (-0.02 - cold * 0.8)));
      if (!a) continue;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) rgba[i + k] = Math.min(255, Math.max(0, Math.round((p[k] - (1 - a) * back[k]) / a)));
      rgba[i + 3] = Math.round(a * 255);
      if (a > 0.5) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
  }
  const box = { left: x0 - 4, top: y0 - 4, width: x1 - x0 + 9, height: y1 - y0 + 9 };
  const k = width / box.width;
  fs.mkdirSync(IMG_DIR, { recursive: true });
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract(box).resize({ width }).webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(path.join(IMG_DIR, out));
  console.log(`${out}：${width}×${Math.round(box.height * k)}，紙邊在 ${Math.round((edge - box.top) * k)}，${(fs.statSync(path.join(IMG_DIR, out)).size / 1024).toFixed(0)} KB`);
}
async function cats() {
  const dir = process.env.CATS;
  if (!dir) throw new Error("要用 CATS=資料夾 指定去背前的 peek.png 和 back.png");
  await cut(path.join(dir, "peek.png"), "peek.webp", 480);
  await cut(path.join(dir, "back.png"), "back.webp", 420);
}

/** 分享縮圖在 LINE 裡只有手掌寬，所以只放九格，字放到最大 */
async function share() {
  const { DECKS } = await import("../app/bingo/decks.ts");
  const { THEMES, STAMPS, PAPER, TEXT, LINE, burst, tilt } = await import("../app/bingo/art.ts");
  const { fitCell } = await import("../app/bingo/text.ts");
  const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright");
  const t = THEMES.work;
  const pick = [["work", 1], ["cat", 2], ["taiwan", 4], ["cat", 7], ["taiwan", 12], ["work", 12], ["taiwan", 21], ["work", 11], ["cat", 6]];
  const on = [0, 4, 8];
  const W = 208;
  const H = 178;
  const spark = (x, y, size, color) => {
    const b = burst();
    return `<svg viewBox="0 0 100 100" style="position:absolute;left:${x}px;top:${y}px;width:${size}px" fill="${color}" stroke="${color}" stroke-width="2.6" stroke-linecap="round"><path d="${b.lines}"/><path d="${b.dots}" stroke="none"/></svg>`;
  };
  const cells = pick.map(([deck, i], k) => {
    const f = fitCell(DECKS[deck].cells[i].text, false, H / W);
    const a = tilt(k + 3);
    const stamp = on.includes(k) ? `<svg viewBox="0 0 100 100" style="position:absolute;left:18px;top:3px;width:172px;opacity:.58;transform:rotate(${a.turn}deg)" fill="none" stroke="${t.stamp}">${STAMPS.work.map((x) => `<path d="${x.d}" stroke-width="${x.line}"/>`).join("")}</svg>` : "";
    return `<div style="position:relative;display:grid;place-items:center;width:${W}px;height:${H}px;box-shadow:inset 0 0 0 1.5px ${t.ink};${on.includes(k) ? `background:${t.tint}` : ""}">${stamp}<div style="position:relative;z-index:3;text-align:center;font:700 ${f.size * W}px/1.18 'Bingo Sans';color:${TEXT}">${f.lines.join("<br>")}</div></div>`;
  });
  const html = `<div id="share" style="position:relative;width:1200px;height:630px;overflow:hidden;background:${t.sky};color:#fff">
    ${spark(352, 286, 220, t.sparks[0])}${spark(20, 262, 110, t.sparks[2])}${spark(440, 8, 84, t.sparks[1])}
    <div style="position:absolute;left:0;right:0;bottom:0;height:120px;background:${t.city}"></div>
    <div style="position:absolute;left:48px;top:48px;font:900 94px/1.18 'Bingo Serif'">你的 2026<br>中了幾格？</div>
    <img src="/images/bingo/peek.webp" style="position:absolute;left:70px;bottom:78px;width:270px">
    <div style="position:absolute;left:0;width:560px;bottom:0;height:86px;background:${t.city}"></div>
    <img src="/images/bingo/peek.webp" style="position:absolute;left:70px;bottom:78px;width:270px;clip-path:inset(0 72% 0 0)">
    <div style="position:absolute;left:556px;top:-22px;transform:rotate(3deg);transform-origin:0 0;padding:0 8px 8px;background:${PAPER};border-radius:10px;box-shadow:0 8px 0 #E6DAC0,0 16px 0 #CBBE9F">
      <div style="height:46px;margin:0 -8px 8px;background:${t.strip};border-radius:10px 10px 0 0"></div>
      <div style="position:relative;display:grid;grid-template-columns:repeat(3,${W}px)">${cells.join("")}
        <svg viewBox="0 0 ${W * 3} ${H * 3}" style="position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:multiply"><path d="M26 24L${W * 3 - 26} ${H * 3 - 24}" stroke="${LINE}" stroke-width="40" stroke-linecap="round"/></svg>
      </div>
    </div></div>`;
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.goto(process.env.SITE ?? "http://127.0.0.1:4364/bingo");
    await page.evaluate(async (h) => {
      document.body.innerHTML = h;
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
      await document.fonts.ready;
    }, html);
    const png = await page.locator("#share").screenshot();
    await sharp(png).png({ palette: true, quality: 92, effort: 9 }).toFile(path.join(IMG_DIR, "share.png"));
    console.log(`share.png：${(fs.statSync(path.join(IMG_DIR, "share.png")).size / 1024).toFixed(0)} KB`);
  } finally {
    await browser.close();
  }
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  if (!only || only === "font") await font();
  if (only === "cats") await cats();
  if (only === "share") await share();
}
