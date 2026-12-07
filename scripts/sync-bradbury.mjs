// 本機整理用：每日筆記 → content/bradbury/（不 commit、不 push；發布用 publish-bradbury.mjs）
//
//   node scripts/sync-bradbury.mjs             輸出有紀錄的日子 → YYYY-MM-DD.md
//   node scripts/sync-bradbury.mjs --preview   另外把還沒寫的日子輸出成 YYYY-MM-DD.preview.md
//                                              （.gitignore 排除，不會被帶上線）
//   選項：--notes <每日筆記資料夾>  --out <輸出資料夾>
import fs from "node:fs";
import path from "node:path";
import {
  BLOCKLIST, NOTES_DIR, ROOT, extractSection, findSensitive, hasRecord,
  listNotes, loadBlocklist, parseSection, render,
} from "./bradbury-core.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? path.resolve(args[i + 1]) : fallback;
};
const preview = args.includes("--preview");
const notesDir = option("--notes", NOTES_DIR);
const outDir = option("--out", path.join(ROOT, "content", "bradbury"));

if (!fs.existsSync(notesDir)) {
  console.error("找不到每日筆記資料夾，什麼都沒改。");
  process.exit(1);
}
const words = loadBlocklist(BLOCKLIST);
fs.mkdirSync(outDir, { recursive: true });

let written = 0;
for (const { date, file } of listNotes(notesDir).sort((a, b) => a.date.localeCompare(b.date))) {
  const target = path.join(outDir, `${date}.md`);
  const draft = path.join(outDir, `${date}.preview.md`);
  // 不刪已輸出的正式紀錄；只清掉過期的預覽檔
  const skip = (reason) => {
    fs.rmSync(draft, { force: true });
    console.log(`略過 ${date}：${reason}`);
  };

  const section = extractSection(fs.readFileSync(file, "utf8"));
  if (!section) { skip("沒有 Bradbury 一節"); continue; }
  const data = parseSection(section);
  if (!data.day || Object.keys(data.pieces).length === 0) { skip("讀不到天數或書單"); continue; }
  const record = hasRecord(data);
  if (!record && !preview) { skip("沒有勾選，也沒有寫字"); continue; }
  const hits = findSensitive(data, words);
  if (hits.length) { skip(`安全檢查擋下（${hits.map((h) => `${h.field}：${h.reason}`).join("；")}）`); continue; }

  fs.rmSync(draft, { force: true });
  fs.writeFileSync(record ? target : draft, render(date, !record, data), "utf8");
  written++;
  console.log(`輸出 ${date}：第 ${data.day} 天${record ? "" : "（僅預覽）"}`);
}
console.log(`完成，輸出 ${written} 天。`);
