// 這一頁會用到哪些字：掃 app/relatives/ 的程式和共用的「回工具總頁」連結，註解裡的字不算。
// ui＝介面、稱號、結果卡；bank＝只有題庫用到的字。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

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

export function charsUsed() {
  const dir = path.join(ROOT, "app", "relatives");
  const ui = new Set();
  for (let c = 0x20; c < 0x7f; c++) ui.add(String.fromCharCode(c));
  const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && path.basename(f) !== "questions.ts");
  for (const f of [...files.map((x) => path.join(dir, x)), path.join(ROOT, "components", "AllToolsLink.tsx")]) {
    for (const ch of charsIn(f)) ui.add(ch);
  }
  const bank = [...charsIn(path.join(dir, "questions.ts"))].filter((ch) => !ui.has(ch));
  const join = (list) => [...list].sort().join("");
  return { ui: join(ui), bank: join(bank) };
}
