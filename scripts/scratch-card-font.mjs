// 重做標題字型的小包：node scripts/scratch-card-font.mjs
// 只留 app/scratch-card/ 裡標題、票名、金額、帳單大字會用到的字。改了這些字就要重跑一次。
// 字型：昭源環方 Chiron GoRound TC（SIL Open Font License 1.1），從 Google Fonts 下載。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "./scratch-card-ts.mjs";

const { TITLE, verdict } = await load("copy");
const { TICKETS } = await load("tickets");

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "app", "scratch-card", "fonts");

/** 用這套字的每一句話 */
export const DISPLAY = [
  TITLE, ...TICKETS.map((t) => t.name), ...[-1, 0, 1].flatMap((n) => [0, 1234].flatMap((legs) => Object.values(verdict(n, legs)))),
  "0123456789$,.+−-×%／・ ", "沒中 中 萬", "用手指刮開", "開始刮", "整本 張，輸賺打平", "如果 100 個人都刮一樣多", "這筆錢夠我加次雞腿照算可以",
];
export const displayChars = () => [...new Set(DISPLAY.join(""))].sort().join("");

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = displayChars();
  const UA = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36" };
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Chiron+GoRound+TC:wght@900&text=${encodeURIComponent(text)}`, { headers: UA })).text();
  const url = /src: url\(([^)]+)\)/.exec(css)?.[1];
  if (!url) throw new Error(`拿不到字型：${css.slice(0, 200)}`);
  const font = Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer());
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, "display.woff2"), font);
  fs.writeFileSync(path.join(DIR, "display.txt"), text);
  console.log(`${[...text].length} 個字，${(font.length / 1024).toFixed(1)} KB`);
}
