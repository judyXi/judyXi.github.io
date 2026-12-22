// 重做 /cat-can 的字型子集和分享縮圖：node scripts/cat-can-assets.mjs [font|share]
// 改了 app/cat-can/ 裡的任何文字就要跑一次 font，不然新的字會變成別的字型。
// 換了貓的花色對應，跑一次 share（圖上沒有寫名字，只是讓左右順序一致）。
// font：向 Google Fonts 拿「只含這頁用到的字」的粉圓體（Huninn，OFL 授權）。
// share：需要先 npm run build 並開著預覽，用 Edge 或 Chrome 排出 1200×630。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "app", "cat-can");
const FONTS = path.join(ROOT, "public", "fonts", "cat-can");

/** 這頁程式裡出現的字，註解不算 */
export function charsUsed() {
  const set = new Set();
  for (let c = 0x20; c < 0x7f; c++) set.add(String.fromCharCode(c));
  const files = fs.readdirSync(APP, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(APP, f));
  for (const f of [...files, path.join(ROOT, "components", "AllToolsLink.tsx")]) {
    const src = ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    (function walk(n) {
      if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) for (const ch of n.text) if (ch > "\u007e") set.add(ch);
      ts.forEachChild(n, walk);
    })(src);
  }
  return [...set].filter((c) => c !== "\u3000").sort().join("");
}

async function font() {
  const chars = charsUsed();
  const res = await fetch(`https://fonts.googleapis.com/css2?family=Huninn&text=${encodeURIComponent(chars)}`, {
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" },
  });
  if (!res.ok) throw new Error(`字型樣式拿不到：${res.status}`);
  const urls = [...(await res.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
  if (urls.length !== 1) throw new Error(`預期一個字型檔，拿到 ${urls.length} 個`);
  const file = Buffer.from(await (await fetch(urls[0])).arrayBuffer());
  if (file.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error("拿到的不是 woff2");
  fs.mkdirSync(FONTS, { recursive: true });
  fs.writeFileSync(path.join(FONTS, "huninn.woff2"), file);
  const range = [...chars].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`).join(", ");
  fs.writeFileSync(path.join(APP, "font.css"), `/* 由 scripts/cat-can-assets.mjs 產生，不要手改。粉圓體 Huninn 的子集，授權見 public/fonts/cat-can/OFL.txt */\n@font-face {\n  font-family: "Huninn Cat";\n  src: url("/fonts/cat-can/huninn.woff2") format("woff2");\n  font-display: swap;\n  unicode-range: ${range};\n}\n`);
  const license = await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/huninn/OFL.txt");
  if (!license.ok) throw new Error("授權檔拿不到");
  fs.writeFileSync(path.join(FONTS, "OFL.txt"), await license.text());
  console.log(`字型：${[...chars].length} 個字，${(file.length / 1024).toFixed(0)} KB`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv[2];
  if (!only || only === "font") await font();
  if (!only || only === "share") await (await import("./cat-can-share.mjs")).share();
}
