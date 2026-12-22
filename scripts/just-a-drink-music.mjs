// 「我只是想買個東西」換音樂，或把聲音檔更新成聲音包裡最新的：
//   node scripts/just-a-drink-music.mjs 聲音包的資料夾 a     換成音樂 1
//   node scripts/just-a-drink-music.mjs 聲音包的資料夾 b     換成音樂 2
//   node scripts/just-a-drink-music.mjs 聲音包的資料夾       音樂不換，只重新拿一次最新的檔案
// 換完重新 npm run build。拉插頭、拔掉、收銀機那四聲是這個遊戲自己做的（just-a-drink-sfx.py），這裡不會動到。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const pack = args.find((x) => !["a", "b"].includes(x));
if (!pack) throw new Error("要給聲音包的資料夾");
const KIT = path.resolve(pack);
const FROM = path.join(KIT, "sounds", "drink");
const TO = path.join(ROOT, "public", "sounds", "drink");
const SWITCH = path.join(ROOT, "app", "just-a-drink", "music.ts");
const LINE = /^export const MUSIC: Version = "([ab])";/m;

const code = fs.readFileSync(SWITCH, "utf8");
const now = code.match(LINE)?.[1];
if (!now) throw new Error("music.ts 裡找不到 MUSIC 那一行");
const want = args.find((x) => x !== pack) ?? now;

const tunes = (v) => [`music-${v}.mp3`, `music-${v}-tense1.mp3`, `music-${v}-tense2.mp3`];
const files = ["press", "good", "bad", "tick", "tick-last"].map((n) => `${n}.mp3`).concat(tunes(want));
const lost = files.filter((f) => !fs.existsSync(path.join(FROM, f)));
// 少一個就整個不換，不會換到一半
if (lost.length) throw new Error(`${FROM} 裡少了 ${lost.join("、")}`);

const changed = [];
function put(from, to) {
  const next = fs.readFileSync(from);
  if (fs.existsSync(to) && fs.readFileSync(to).equals(next)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, next);
  changed.push(path.basename(to));
}
for (const f of files) put(path.join(FROM, f), path.join(TO, f));
// 拍子和循環的位置跟著聲音檔一起更新
put(path.join(KIT, "kit", "presets.ts"), path.join(ROOT, "app", "just-a-drink", "audio", "presets.ts"));
// 沒選的那一版不留在網站上，原檔都還在聲音包裡
for (const f of tunes(want === "a" ? "b" : "a")) {
  if (!fs.existsSync(path.join(TO, f))) continue;
  fs.rmSync(path.join(TO, f));
  changed.push(`拿掉 ${f}`);
}
if (want !== now) fs.writeFileSync(SWITCH, code.replace(LINE, `export const MUSIC: Version = "${want}";`));

const size = files.reduce((n, f) => n + fs.statSync(path.join(TO, f)).size, 0);
console.log(`現在是音樂 ${want === "a" ? 1 : 2}，${files.length} 個檔案，共 ${Math.round(size / 1024)} KB。${changed.length ? `這次換了：${changed.join("、")}` : "跟聲音包一樣，沒有要換的。"}`);
