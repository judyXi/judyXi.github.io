// 還沒公開的題目檔放在專案外面，這裡只負責找到它。
// 環境變數 LIFE_EXAM_HELD 指定位置；沒設就找專案旁邊的 life-exam-held 資料夾，再找旁邊每個資料夾裡面一層。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const inside = (dir) => path.join(dir, "life-exam-held", "questions.json");

export function heldPath(root = ROOT) {
  if (process.env.LIFE_EXAM_HELD) return process.env.LIFE_EXAM_HELD;
  const near = path.join(root, "..");
  const dirs = fs.readdirSync(near, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(near, d.name));
  return [near, ...dirs].map(inside).find((f) => fs.existsSync(f)) ?? inside(near);
}
