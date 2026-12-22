// 閱讀挑戰共用邏輯：擷取每日筆記的 Bradbury 一節、安全檢查、輸出格式。
// 隱私原則：只取該節裡的固定欄位。節外內容、節內不屬於欄位的內容一律不輸出。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const START_DATE = "2026-12-07";
// vault 名稱用跳脫碼寫，避免出現在公開 repo 的文字裡
const VAULT = "\u8166\u888B\u74DC\u74DC";
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// vault 位置：預設「使用者資料夾/Documents/<vault>」（2026-12-22 起這台的 vault 在這裡）。
// 要換位置就設環境變數 BRADBURY_VAULT（指到 vault 根目錄）；--notes／--blocklist 參數仍可個別覆蓋。
export const VAULT_DIR = process.env.BRADBURY_VAULT || path.join(os.homedir(), "Documents", VAULT);
export const NOTES_DIR = path.join(VAULT_DIR, "每日筆記");
// 敏感字清單放在 vault，不進公開 repo（清單內容本身就是私事）
export const BLOCKLIST = path.join(VAULT_DIR, "scripts", "bradbury-blocklist.txt");

const HEADING = /^##\s.*Bradbury\s*閱讀挑戰/;
// 節的結束：下一個任何層級標題，或分隔線
const SECTION_END = /^(#{1,6}\s|(-{3,}|\*{3,}|_{3,})\s*$)/;
// 第二篇是韻文：清單上標「詩」或「詞」（也預留曲、歌、賦），都放在 poem 這一格
const VERSE = ["詩", "詞", "曲", "歌", "賦"];
const PIECE = /^[-*]\s+\[([ xX])\]\s*(短篇|詩|詞|曲|歌|賦|散文)[：:]\s*\[(.+?)\]\((https?:\/\/[^)\s]+)\)/;
// 「今天這一篇」（2026-12-22 起一天一篇的填寫欄）：心得歸到節裡第一行篇目那一格。
// 小標「今天這一篇（勾了就算一天）：」有括號，不會被這裡認成填寫欄
const LABEL = /^\*\*\s*(今天的標題|今天這一篇|短篇|詩|詞|曲|歌|賦|散文|今日小結[^*]*?|標籤)\s*(?:[：:]\s*\*\*|\*\*\s*[：:])(.*)$/;
// 不認得的粗體欄名（例如之後新增的欄位）：結束上一欄，欄名本身不當成內容，也不輸出
const OTHER_LABEL = /^\*\*[^*]{1,30}?(?:[：:]\s*\*\*|\*\*\s*[：:])/;
// 欄位內容遇到這些就停：待辦、表格、程式區塊、callout、嵌入
const FIELD_STOP = /^\s*([-*]\s+\[.\]|\||```|~~~|>\s*\[!|!\[\[)/;
const KEYS = { 今天的標題: "title", 今天這一篇: "featured", 短篇: "story", 散文: "essay", 標籤: "tags" };
for (const k of VERSE) KEYS[k] = "poem";

export function extractSection(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const start = lines.findIndex((l) => HEADING.test(l));
  if (start === -1) return null;
  let end = start + 1;
  while (end < lines.length && !SECTION_END.test(lines[end])) end++;
  const body = lines
    .slice(start + 1, end)
    .join("\n")
    // 註解與私密區塊不輸出；沒收尾的註解就從那裡整段截掉
    .replace(/<!--\s*blog-private-start\s*-->[\s\S]*?(<!--\s*blog-private-end\s*-->|$)/gi, "")
    .replace(/<!--[\s\S]*?(-->|$)/g, "")
    .replace(/%%[\s\S]*?(%%|$)/g, "");
  return { heading: lines[start], lines: body.split("\n") };
}

export function parseSection({ heading, lines }) {
  const pieces = {};
  const raw = {};
  let current = null;
  for (const line of lines) {
    const label = line.match(LABEL);
    if (label) {
      current = KEYS[label[1]] ?? "summary";
      raw[current] = [label[2]];
      continue;
    }
    if (OTHER_LABEL.test(line)) {
      current = null;
      continue;
    }
    const piece = line.match(PIECE);
    if (piece) {
      const [, mark, kind, name, url] = piece;
      const work = name.match(/^(.*?)〈(.*)〉$/);
      pieces[KEYS[kind]] = {
        author: work ? work[1].trim() : "",
        title: work ? work[2] : name,
        url,
        read: mark !== " ",
        // 「詩」以外的韻文標籤記下來，頁面照原標籤顯示；「詩」不多寫，舊日子的輸出不變
        ...(KEYS[kind] === "poem" && kind !== "詩" ? { kind } : {}),
      };
      current = null;
      continue;
    }
    if (FIELD_STOP.test(line)) current = null;
    if (current) raw[current].push(line);
  }

  const text = (key) => (raw[key] ?? []).join("\n").trim();
  // 標題只取第一行
  const title = text("title").split("\n")[0].trim();
  // 標籤只認標籤欄同一行；寫在下一行的話必須是 # 開頭
  const [sameLine = "", ...rest] = raw.tags ?? [];
  const nextLine = rest.find((l) => l.trim()) ?? "";
  const tagLine = sameLine.trim() || (/^\s*#[^#\s]/.test(nextLine) ? nextLine : "");
  const tags = [...new Set(tagLine.split(/[\s,，、#]+/).filter(Boolean))];

  // 「今天這一篇」的心得併到第一行篇目那一格（模板把今天這一篇放第一行）
  const featured = Object.keys(pieces)[0];
  const note = (key) => [text(key), key === featured ? text("featured") : ""].filter(Boolean).join("\n");

  const day = heading.match(/第\s*(\d+)\s*天/);
  return {
    day: day ? Number(day[1]) : null,
    title,
    pieces,
    notes: { story: note("story"), poem: note("poem"), essay: note("essay") },
    summary: text("summary"),
    tags,
  };
}

export function listNotes(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listNotes(full);
    const m = entry.name.match(/^(\d{4}-\d{2}-\d{2})\.md$/);
    return m && m[1] >= START_DATE ? [{ date: m[1], file: full }] : [];
  });
}

// 有勾任何一篇，或欄位裡寫了任何字，就算有紀錄
export function hasRecord(data) {
  return Boolean(
    Object.values(data.pieces).some((p) => p.read) ||
      data.title || data.summary || data.tags.length ||
      Object.values(data.notes).some(Boolean)
  );
}

// JSON 值本身就是合法的 YAML，文字原樣保留
export function render(date, preview, data) {
  const front = { date, preview, ...data };
  const yaml = Object.entries(front).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join("\n");
  return `---\n${yaml}\n---\n`;
}

export function loadBlocklist(file) {
  const words = fs.existsSync(file)
    ? fs.readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
    : [];
  if (!words.length) throw new Error(`讀不到敏感字清單（${file}），為了安全不發布。`);
  return [...words, VAULT];
}

const PATTERNS = [
  ["email", /[A-Za-z0-9._%+-]+\s*@\s*[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/],
  ["電話號碼", /(?<!\d)(\+?886[-\s.]?|\(?0)\d{1,3}\)?[-\s.]?\d{3,4}[-\s.]?\d{3,4}(?!\d)/],
  ["電話號碼", /(?<!\d)\d{8,}(?!\d)|\+\d[\d\s-]{7,}\d/],
  ["金額", /(NT|US|HK)?\$\s*\d|[¥€£₩]\s*\d/i],
  ["金額", /\d[\d,.]*\s*(萬|千|百)?\s*(元|圓|塊|台幣|臺幣|美金|美元|日圓|日幣|人民幣|港幣)/],
  ["金額", /(NTD|TWD|USD|RMB|CNY|JPY|HKD)\s*\d|\d\s*(NTD|TWD|USD|RMB|CNY|JPY|HKD)/i],
  ["金額", /(?<!\d)\d{1,3}(,\d{3})+(?!\d)|\d\s*萬(?![字年人次里個種])|[一二兩三四五六七八九十百千萬]+(萬元|塊錢)/],
];

const squash = (s) => s.normalize("NFKC").replace(/[\s​-‍﻿]/g, "").toLowerCase();

// 回傳被擋下的項目：{ field, text, reason }
export function findSensitive(data, words) {
  const names = { story: "短篇", poem: "詩", essay: "散文" };
  const fields = [
    ["今天的標題", data.title],
    ...Object.entries(data.notes).map(([k, v]) => [`${names[k]}心得`, v]),
    ["今日小結", data.summary],
    ["標籤", data.tags.join(" ")],
    ...Object.entries(data.pieces).map(([k, p]) => [`${names[k]}書目`, `${p.author} ${p.title}`]),
  ];
  const hits = [];
  const check = (field, text, usePatterns) => {
    const normal = text.normalize("NFKC");
    const reasons = words.filter((w) => squash(text).includes(squash(w))).map((w) => `敏感字「${w}」`);
    if (usePatterns) for (const [label, re] of PATTERNS) if (re.test(normal)) reasons.push(label);
    if (reasons.length) hits.push({ field, text, reason: [...new Set(reasons)].join("、") });
  };
  for (const [field, value] of fields) for (const line of value.split("\n")) check(field, line, true);
  // 連結只查敏感字（網址編碼裡的數字不當電話／金額）
  for (const [k, p] of Object.entries(data.pieces)) {
    let url = p.url;
    try { url = decodeURIComponent(p.url); } catch {}
    check(`${names[k]}連結`, url, false);
  }
  return hits;
}
