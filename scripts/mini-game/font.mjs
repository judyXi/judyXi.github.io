// 重做小遊戲的字型子集：node scripts/mini-game/font.mjs offering-cat "Huninn Offering"
// 後面可以再接「第一個畫面」用到的檔名或文字，那些字會單獨放第一個檔，慢網路先載小的那個：
//   node scripts/mini-game/font.mjs draw-taiwan "Huninn Taiwan" DrawTaiwan.tsx "憑記憶畫台灣"
// 只要改了 app/<遊戲>/ 裡的任何文字就要跑一次，不然新的字會變成別的字型。
// 向 Google Fonts 拿「只含這頁用到的字」的粉圓體（Huninn，OFL 授權），放進 public/fonts/<遊戲>/。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
/** Google 一次最多收八百多字，留一點空間 */
const PER_FILE = 700;

function charsIn(f) {
  const set = new Set();
  const src = ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function walk(n) {
    if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      for (const ch of n.text) if (ch > "\u007e") set.add(ch);
    }
    ts.forEachChild(n, walk);
  })(src);
  return set;
}

/** 這一頁會用到哪些字：掃 app/<遊戲>/ 的程式和共用的「回工具總頁」連結，註解裡的字不算 */
export function charsUsed(slug) {
  const dir = path.join(ROOT, "app", slug);
  const all = new Set();
  for (let c = 0x20; c < 0x7f; c++) all.add(String.fromCharCode(c));
  const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(dir, f));
  for (const f of [...files, path.join(ROOT, "components", "AllToolsLink.tsx")]) for (const ch of charsIn(f)) all.add(ch);
  return [...all].sort();
}

/** 第一個畫面用到的字。.tsx 是檔名，其他當成文字；「回工具總頁」連結每個遊戲都有 */
export function charsFirst(slug, first) {
  const all = new Set(first.filter((f) => !/\.tsx?$/.test(f)).join(""));
  const files = first.filter((f) => /\.tsx?$/.test(f)).map((f) => path.join(ROOT, "app", slug, f));
  for (const f of [...files, path.join(ROOT, "components", "AllToolsLink.tsx")]) for (const ch of charsIn(f)) all.add(ch);
  return [...all].sort();
}

async function build(slug, family, first) {
  const chars = charsUsed(slug);
  const early = first.length ? charsFirst(slug, first) : [];
  const rest = chars.filter((c) => !early.includes(c));
  const groups = early.length ? [early] : [];
  for (let i = 0; i < rest.length; i += PER_FILE) groups.push(rest.slice(i, i + PER_FILE));
  const dir = path.join(ROOT, "public", "fonts", slug);
  fs.mkdirSync(dir, { recursive: true });
  let css = `/* 由 scripts/mini-game/font.mjs 產生，不要手改。粉圓體 Huninn 的子集，授權見 public/fonts/${slug}/OFL.txt */\n`;
  for (const [i, part] of groups.entries()) {
    const res = await fetch(`https://fonts.googleapis.com/css2?family=Huninn&text=${encodeURIComponent(part.join(""))}`, {
      headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" },
    });
    if (!res.ok) throw new Error(`字型樣式拿不到：${res.status}`);
    const urls = [...(await res.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
    if (urls.length !== 1) throw new Error(`預期一個字型檔，拿到 ${urls.length} 個`);
    const file = Buffer.from(await (await fetch(urls[0])).arrayBuffer());
    if (file.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error("拿到的不是 woff2");
    fs.writeFileSync(path.join(dir, `huninn-${i + 1}.woff2`), file);
    const range = part.map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`).join(", ");
    css += `@font-face {\n  font-family: "${family}";\n  src: url("/fonts/${slug}/huninn-${i + 1}.woff2") format("woff2");\n  font-display: swap;\n  unicode-range: ${range};\n}\n`;
    console.log(`字型 ${i + 1}/${groups.length}：${part.length} 個字，${(file.length / 1024).toFixed(0)} KB`);
  }
  fs.writeFileSync(path.join(ROOT, "app", slug, "font.css"), css);
  const license = await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/huninn/OFL.txt");
  if (!license.ok) throw new Error("授權檔拿不到");
  fs.writeFileSync(path.join(dir, "OFL.txt"), await license.text());
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [slug, family, ...first] = process.argv.slice(2);
  if (!slug || !family) throw new Error('用法：node scripts/mini-game/font.mjs 遊戲的資料夾名 "字型名稱"');
  await build(slug, family, first);
}
