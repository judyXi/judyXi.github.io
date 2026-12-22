// 解答頁轉換工具的共用邏輯（不碰檔案系統以外的東西，方便測試）
//
// 輸入：Shorts 定稿／口白與查證筆記（「## 第 N 支｜日期 時間」一題一節；
//       每節有「標題」「完整口白」「來源連結」幾個欄位）。
// 輸出：每題一份 layout: answer 的部落格草稿骨架（blog_status: draft）。
//
// 重跑規則（不洗掉人工修訂）：
//   - 草稿檔已存在 → 內文一個字都不動。
//   - 只有影片欄位（video_id／video_title／video_public_at／video_status）由工具維護：
//     欄位是空的、或還是工具上次寫的值，才會更新；人改過就保留，並在報告裡說。
//     video_status 只會往前走（unknown → scheduled → public），不會倒退。
//   - 定稿那一題有改（標題／口白／來源），不覆蓋草稿，只在草稿的後台備註最上面加一條【待核】提醒。
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";

// vault 名稱用跳脫碼寫，避免出現在公開 repo 的文字裡
export const VAULT_NAME = "\u8166\u888B\u74DC\u74DC";
export const VAULT_DIR = process.env.ANSWER_VAULT || path.join(os.homedir(), "Documents", VAULT_NAME);
export const DRAFTS_DIR = process.env.ANSWER_DRAFTS_DIR || path.join(VAULT_DIR, "創作", "Blog");
export const OVERVIEW_FILE = path.join(VAULT_DIR, "創作", "影片", "影片總覽.md");
export const TODO = "【待核】";
export const VIDEO_FIELDS = ["video_id", "video_title", "video_public_at", "video_status"];
const STATUS_RANK = { "": 0, unknown: 1, scheduled: 2, public: 3 };

// ─────────────────────────────────────────────────────
// 小工具
// ─────────────────────────────────────────────────────
export const normalizeNewlines = (s) => s.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
const hash = (v) => crypto.createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 12);
const clean = (s) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();

export function taipeiToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(now);
}

// "2027-01-01（五）12:00" → { date: "2027-01-01", time: "12:00" }
export function parseSlot(text) {
  const m = (text || "").match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[^\d\n]{0,8}?(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const date = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const time = m[4] ? `${m[4].padStart(2, "0")}:${m[5]}` : "";
  return { date, time, text: time ? `${date} ${time}` : date };
}

// 跟 lib/posts.ts 的 toSlug 同一套，預覽網址才對得上
function simpleHash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) { h = ((h << 5) - h) + s.charCodeAt(i); h |= 0; }
  return Math.abs(h).toString(36);
}
export function toSlug(title, filename = "") {
  const a = title.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-")
    .replace(/^-|-$/g, "").substring(0, 60);
  if (a) return a;
  const b = filename.replace(/\.md$/i, "").toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (b) return b;
  return "post-" + simpleHash(title);
}

// ─────────────────────────────────────────────────────
// 讀定稿筆記
// ─────────────────────────────────────────────────────
const SECTION = /^##\s+第\s*(\d+)\s*支(.*)$/;
// 欄位起點：「- **標題：**」這種粗體項目，或 ##～#### 小標
const FIELD = /^(?:-\s+\*\*(.+?)\*\*|#{2,4}\s+(.+))\s*(.*)$/;

export function splitSections(text) {
  const lines = normalizeNewlines(text).split("\n");
  const starts = [];
  lines.forEach((l, i) => { if (SECTION.test(l)) starts.push(i); });
  if (starts.length === 0) {
    // 單題筆記：整份當一題
    return [{ number: 1, heading: "", lines }];
  }
  return starts.map((s, k) => {
    const m = lines[s].match(SECTION);
    const end = k + 1 < starts.length ? starts[k + 1] : lines.length;
    // 每節結尾的分隔線不算內容
    const body = lines.slice(s + 1, end);
    while (body.length && /^\s*(---+)?\s*$/.test(body[body.length - 1])) body.pop();
    return { number: Number(m[1]), heading: m[2].replace(/^[｜|\s]+/, "").trim(), lines: body };
  });
}

function fieldBlocks(lines) {
  const blocks = [];
  let cur = null;
  for (const line of lines) {
    const m = line.match(FIELD);
    if (m) {
      cur = { label: clean(m[1] || m[2]).replace(/[：:]\s*$/, ""), inline: clean(m[3] || ""), lines: [] };
      blocks.push(cur);
    } else if (cur) {
      cur.lines.push(line);
    }
  }
  return blocks;
}

const listItem = (l) => l.match(/^\s*(?:\d+[.)]|[-*+])\s+(.+)$/)?.[1]?.trim();

export function parseTitles(block) {
  if (!block) return [];
  return block.lines.map(listItem).filter(Boolean).map((item) => {
    const kw = item.match(/[（(]\s*關鍵詞[：:]\s*([^）)]+)[）)]/);
    const text = item.replace(/[（(]\s*關鍵詞[：:][^）)]*[）)]/, "").replace(/\*\*/g, "")
      .replace(/\s*[（(](?:推薦|備選|主推|首選)[）)]\s*$/, "").trim();
    const keywords = kw ? kw[1].split(/[、,，/]/).map((k) => k.trim()).filter(Boolean) : [];
    return { text, keywords };
  }).filter((t) => t.text);
}

export function parseNarration(block) {
  if (!block) return { paragraphs: [], outro: "" };
  const plain = [];
  const quoted = [];
  for (const l of block.lines) {
    const q = l.match(/^\s*>\s?(.*)$/);
    if (q) quoted.push(q[1]);
    else plain.push(l);
  }
  // 批次定稿把口白放在引用區塊；單題筆記放一般段落（引用區塊是備註）
  const useLines = plain.some((l) => l.trim() && !listItem(l)) ? plain : quoted;
  const paragraphs = [];
  let outro = "";
  let buf = [];
  const flush = () => { if (buf.length) paragraphs.push(buf.join("").trim()); buf = []; };
  for (const raw of useLines) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    if (/^[（(]固定片尾[）)]/.test(l)) { flush(); outro = l.replace(/^[（(]固定片尾[）)]\s*/, ""); continue; }
    buf.push(l);
  }
  flush();
  return { paragraphs: paragraphs.filter(Boolean), outro };
}

export function parseSources(block) {
  if (!block) return [];
  const out = [];
  for (const l of block.lines) {
    const item = listItem(l);
    if (!item) continue;
    const md = item.match(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)(.*)$/);
    if (md) { out.push({ label: md[1].trim(), url: md[2], note: clean(md[3]).replace(/^[：:]\s*/, "").replace(/^[（(]|[）)]$/g, "") }); continue; }
    const u = item.match(/https?:\/\/[^\s）)>]+/);
    if (!u) { out.push({ label: clean(item), url: "", note: "" }); continue; }
    const label = item.slice(0, u.index).replace(/[：:]\s*$/, "").trim();
    const note = item.slice(u.index + u[0].length).trim().replace(/^[）)]\s*/, "").replace(/^[：:]\s*/, "").replace(/^[（(]/, "").replace(/[）)]$/, "").trim();
    out.push({ label: clean(label), url: u[0], note: clean(note) });
  }
  return out;
}

export function parseQuestion(section) {
  const blocks = fieldBlocks(section.lines);
  const find = (re) => blocks.find((b) => re.test(b.label));
  const titleBlock = find(/標題/);
  const narrationBlock = find(/口白/);
  const sourceBlock = find(/來源/);
  const directionBlock = find(/題目方向|主題/);
  const questionBlock = blocks.find((b) => b.label === "題目");
  let titles = parseTitles(titleBlock);
  // 有些筆記沒有標題清單，只有一行「題目：」問句
  if (!titles.length && questionBlock?.inline) titles = [{ text: questionBlock.inline, keywords: [] }];
  const narration = parseNarration(narrationBlock);
  const sources = parseSources(sourceBlock);
  // 查核日期：來源欄位標題裡的日期（「來源連結（2026-12-22 台北親開核對）」），或欄位裡「查證時間：…」那行
  const checkLine = sourceBlock?.lines.find((l) => /查證|查核|核對/.test(l) && !listItem(l)) || "";
  const checked = parseSlot(sourceBlock ? `${sourceBlock.label} ${sourceBlock.inline}` : "")?.date
    || parseSlot(checkLine)?.date || "";
  const slot = parseSlot(section.heading);
  const direction = directionBlock ? clean(directionBlock.inline || directionBlock.lines.join(" ")) : "";
  return {
    number: section.number,
    slot: slot?.time ? slot.text : (slot?.date || ""),
    direction,
    titles,
    narration,
    sources,
    checked,
    inputHash: {
      titles: hash(titles),
      narration: hash(narration.paragraphs),
      sources: hash(sources.map((s) => s.url || s.label)),
    },
  };
}

export function parseNote(text) {
  return splitSections(text).map(parseQuestion).filter((q) => q.titles.length || q.narration.paragraphs.length);
}

// ─────────────────────────────────────────────────────
// 影片總覽：| 作品 | 類型 | 狀態 | 公開時間（台北） | 連結 | 製作總表 |
// ─────────────────────────────────────────────────────
export function parseOverview(text) {
  const rows = [];
  for (const line of normalizeNewlines(text).split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.replace(/\\\|/g, "\u0000").split("|").slice(1, -1).map((c) => c.replace(/\u0000/g, "|").trim());
    if (cells.length < 5) continue;
    const link = cells.find((c) => /youtu\.?be/.test(c)) || "";
    const id = link.match(/(?:shorts\/|watch\?v=|youtu\.be\/)([\w-]{11})/)?.[1];
    if (!id) continue;
    const status = /已公開/.test(cells[2]) ? "public" : /排程/.test(cells[2]) ? "scheduled" : "unknown";
    const state = cells.find((c) => c.includes("[[")) || "";
    const statePath = state.match(/\[\[([^\]|]+)/)?.[1] || "";
    const folder = statePath ? statePath.split("/").slice(-2, -1)[0] || "" : "";
    rows.push({
      title: cells[0].replace(/\s*#shorts\s*$/i, "").trim(),
      statusText: cells[2],
      status,
      publicAt: parseSlot(cells[3])?.text || "",
      id,
      statePath,
      topic: folder.replace(/^\d{4}-\d{2}-\d{2}-/, ""),
    });
  }
  return rows;
}

// 比對用：去掉結尾的（推薦）（備選）這類註記和空白
const titleKey = (t) => t.replace(/(?:\s*[（(][^）)]{1,8}[）)])+\s*$/, "").replace(/\s+/g, "");
export function findVideo(q, rows) {
  const titles = q.titles.map((t) => titleKey(t.text));
  return rows.find((r) => titles.includes(titleKey(r.title)))
    || (q.slot && q.slot.includes(" ") ? rows.find((r) => r.publicAt === q.slot) : undefined)
    || null;
}

// ─────────────────────────────────────────────────────
// 草稿檔：frontmatter 讀寫（只動指定欄位，其他行原樣保留）
// ─────────────────────────────────────────────────────
export function splitFrontmatter(text) {
  const t = normalizeNewlines(text);
  if (!t.startsWith("---\n")) return { fm: "", body: t };
  const end = t.indexOf("\n---", 4);
  if (end === -1) return { fm: "", body: t };
  const after = t.indexOf("\n", end + 4);
  return { fm: t.slice(4, end), body: after === -1 ? "" : t.slice(after + 1) };
}

export function readField(fm, key) {
  const m = fm.match(new RegExp(`^${key}:[ \\t]*(.*)$`, "m"));
  return m ? m[1].trim().replace(/^(["'])(.*)\1$/, "$2") : undefined;
}

export function readTags(fm) {
  const lines = fm.split("\n");
  const i = lines.findIndex((l) => /^tags:/.test(l));
  if (i === -1) return [];
  const inline = lines[i].replace(/^tags:\s*/, "").trim();
  if (inline) return inline.replace(/^\[|\]$/g, "").split(",").map((t) => t.trim()).filter(Boolean);
  const out = [];
  for (let j = i + 1; j < lines.length && /^\s+-\s+/.test(lines[j]); j++) out.push(lines[j].replace(/^\s+-\s+/, "").trim());
  return out;
}

export function setField(fm, key, value) {
  const line = `${key}: ${value}`;
  const re = new RegExp(`^${key}:.*$`, "m");
  return re.test(fm) ? fm.replace(re, line) : `${fm}\n${line}`;
}

export function joinFrontmatter(fm, body) {
  return `---\n${fm}\n---\n${body}`;
}

// 工具狀態放在後台備註裡的一行註解（公開網站不會顯示）
const STATE_RE = /<!--\s*answer-pages:state\s+(\{.*?\})\s*-->/;
export function readState(text) {
  const m = text.match(STATE_RE);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
export function writeState(text, state) {
  const line = `<!-- answer-pages:state ${JSON.stringify(state)} -->`;
  return STATE_RE.test(text) ? text.replace(STATE_RE, line) : text;
}

// 在後台備註最上面插一段提醒（不碰其他內容）
export function addPrivateNotice(text, notice) {
  const marker = /<!--\s*blog-private-start\s*-->\n?/;
  if (!marker.test(text)) return `${text.trimEnd()}\n\n<!-- blog-private-start -->\n${notice}\n<!-- blog-private-end -->\n`;
  return text.replace(marker, (m) => `${m.endsWith("\n") ? m : m + "\n"}${notice}\n\n`);
}

// ─────────────────────────────────────────────────────
// 新草稿骨架
// ─────────────────────────────────────────────────────
export function videoValues(video) {
  if (!video) return { video_id: "", video_title: "", video_public_at: "", video_status: "" };
  return { video_id: video.id, video_title: video.title, video_public_at: video.publicAt, video_status: video.status };
}

function publicSourceLine(s) {
  if (!s.url) return `- ${TODO}找不到連結：${s.label}`;
  // 「全國法規資料庫《某某法》第 N 條」或「全國法規資料庫｜某某法 第 N 條」→ 連結文字是法條，網站名放後面
  const site = s.label.match(/^([^《｜|]+?)\s*(?=《)/)?.[1]?.trim() || s.label.match(/^([^《｜|]+?)\s*[｜|]/)?.[1]?.trim();
  const text = site ? s.label.slice(s.label.indexOf(site) + site.length).replace(/^\s*[｜|]\s*/, "").trim() : s.label;
  return `- [${text || s.url}](${s.url})${site ? `（${site}）` : ""}`;
}

export function topicName(q, video) {
  const raw = video?.topic
    || q.direction.split(/[（(]/)[0]
    || q.titles[0]?.text
    || `第${q.number}題`;
  return raw.replace(/[\\/:*?"<>|#^[\]]/g, "").replace(/\s+/g, "").slice(0, 24) || `第${q.number}題`;
}

export function questionKey(q) {
  return q.slot || q.titles[0]?.text || `第${q.number}支`;
}

export function renderDraft(q, { video, noteLink, today }) {
  const keywords = [...new Set(q.titles.flatMap((t) => t.keywords))];
  const v = videoValues(video);
  const checked = q.checked || "";
  const sourcesBody = q.sources.length
    ? q.sources.map(publicSourceLine).join("\n")
    : `- ${TODO}這題定稿沒有附來源連結，請補官方原文連結。`;
  const narration = q.narration.paragraphs.length
    ? q.narration.paragraphs.join("\n\n")
    : `${TODO}定稿裡找不到口白。`;
  const fm = [
    `title: ${TODO}${q.titles[0]?.text || q.direction || ""}`,
    "slug:",
    `date: ${today}`,
    "publish-date:",
    "blog_status: draft",
    "layout: answer",
    "category: 生活解答",
    `excerpt: ${TODO}用一句話回答標題的問題（會出現在 Google 搜尋結果，80 字內）`,
    `checked: ${checked}`,
    "updated:",
    "tags:",
    ...(keywords.length ? keywords.map((k) => `  - ${k}`) : [`  - ${TODO}`]),
    `video_id: ${v.video_id}`,
    `video_title: ${v.video_title}`,
    `video_public_at: ${v.video_public_at}`,
    `video_status: ${v.video_status}`,
  ].join("\n");

  const titleList = q.titles.map((t, i) => `${i + 1}. ${t.text}${t.keywords.length ? `（關鍵詞：${t.keywords.join("、")}）` : ""}`).join("\n")
    || `${TODO}定稿裡找不到標題。`;
  const evidence = q.sources.length
    ? q.sources.map((s, i) => `| E${i + 1} | ${s.note || TODO} | ${s.url || TODO} | ${TODO}原文短句（要能在來源頁搜到） | ${checked || TODO} | ${/law\.moj\.gov\.tw|\.gov\.tw/.test(s.url) ? "A" : TODO} |`).join("\n")
    : `| E1 | ${TODO} | ${TODO} | ${TODO} | ${TODO} | ${TODO} |`;
  const videoNote = video
    ? `- YouTube：https://youtube.com/shorts/${video.id}｜預定公開 ${video.publicAt || "（未寫）"}｜總覽狀態：${video.statusText || video.status}\n- 製作總表：${video.statePath ? `[[${video.statePath}]]` : "（總覽沒寫）"}`
    : "- ⚠ 影片總覽用標題和時段都找不到這一題。影片有 ID、寫進總覽後重跑 `draft`，會自動補上 video_ 欄位。";
  const state = {
    key: questionKey(q),
    input: q.inputHash,
    fields: Object.fromEntries(VIDEO_FIELDS.map((k) => [k, v[k]])),
  };

  const body = `
> [!answer] 先講答案
> ${TODO}一兩句直接回答標題的問題：答案是什麼、看什麼條件。

${TODO}開頭用讀者遇到的場景切入，一兩段就好。下面是短片口白原文，改寫成文章後拆進各小節，用完刪掉。

${narration}

## ${TODO}規則怎麼算（適用條件）

${TODO}

## ${TODO}例外與常見誤會

${TODO}

## ${TODO}遇到了怎麼做

1. ${TODO}

## 常見問題

### ${TODO}讀者會接著問的問題？

${TODO}答案（這裡的每一題都會自動變成 Google 的 FAQ 結構化資料）。

## 依據與查核

以下是本文引用的官方資料，點開就是原文。查核日期：${checked || TODO}。

${sourcesBody}

<!-- blog-private-start -->
## 後台備註（不公開）

<!-- answer-pages:state ${JSON.stringify(state)} -->

### 發布前要補的（全文搜尋「${TODO}」，清空才能發布）

- 標題改成讀者會搜尋的問句；slug 填英文網址（小寫、用 - 連接，發布後不要再改）；excerpt 填一句話答案。
- 每個法規、數字都要在下面的查證表有一列，原文摘錄要能在來源頁搜到。
- 常見問題 2～4 題，答案要能單獨看懂。

### 素材：短片標題（定稿照抄）

${titleList}

### 素材：定稿來源（照抄）

${q.sources.map((s) => `- ${s.label}：${s.url}${s.note ? `（${s.note}）` : ""}`).join("\n") || `- ${TODO}沒有來源`}

### 查證表

| 編號 | 說法 | 來源連結 | 原文摘錄 | 查證時間（台北） | 可信度 |
|---|---|---|---|---|---|
${evidence}

### 短片

${videoNote}

### 從哪裡轉來

- ${noteLink}${q.slot ? `｜${q.slot}` : ""}｜第 ${q.number} 支｜${today} 轉換工具產生
<!-- blog-private-end -->
`;
  return joinFrontmatter(fm, body);
}

// ─────────────────────────────────────────────────────
// 重跑：只更新工具維護的影片欄位
// ─────────────────────────────────────────────────────
// 回傳 { text, changes: [..], kept: [..] }
export function refreshVideoFields(text, video, { allowStatusOnly = false } = {}) {
  const { fm, body } = splitFrontmatter(text);
  const state = readState(text) || { fields: {} };
  const last = state.fields || {};
  const next = videoValues(video);
  let newFm = fm;
  const changes = [];
  const kept = [];
  for (const key of VIDEO_FIELDS) {
    if (allowStatusOnly && key !== "video_status") continue;
    const want = next[key] || "";
    const cur = readField(fm, key) ?? "";
    if (!want || cur === want) continue;
    if (key === "video_status" && (STATUS_RANK[want] ?? 0) < (STATUS_RANK[cur] ?? 0)) continue; // 不倒退
    const humanEdited = cur !== "" && cur !== (last[key] ?? "");
    if (humanEdited) { kept.push(`${key}（現在是「${cur}」，工具想改成「${want}」）`); continue; }
    newFm = setField(newFm, key, want);
    last[key] = want;
    changes.push(`${key}: ${cur || "（空）"} → ${want}`);
  }
  let out = joinFrontmatter(newFm, body);
  if (changes.length) out = writeState(out, { ...state, fields: last });
  return { text: out, changes, kept };
}

// 定稿那題和上次產生時比，哪幾塊不一樣
export function inputChanges(state, q) {
  if (!state?.input) return [];
  const names = { titles: "標題", narration: "口白", sources: "來源" };
  return Object.keys(names).filter((k) => state.input[k] && state.input[k] !== q.inputHash[k]).map((k) => names[k]);
}

// ─────────────────────────────────────────────────────
// 發布前檢查
// ─────────────────────────────────────────────────────
// 筆記庫名稱一定擋；團隊代號只提醒（可能剛好是一般用字）
export const BLOCKED_WORDS = [VAULT_NAME];
// 團隊代號用跳脫碼寫，不在公開 repo 留下明文
export const INTERNAL_WORDS = ["\u67DA\u5B50\u5BE9", "\u5C0F\u9ECF", "\u5C0F\u52A0", "\u5167\u5BB9\u4F01\u5283", "CEO Agent", "Orca"];

export function removePrivate(body) {
  return body.replace(/<!--\s*blog-private-start\s*-->[\s\S]*?<!--\s*blog-private-end\s*-->/gi, "").replace(/\n{3,}/g, "\n\n").trim();
}

export function checkDraft(text, { extraBlocked = [] } = {}) {
  const { fm, body } = splitFrontmatter(text);
  const pub = removePrivate(body);
  const errors = [];
  const warnings = [];
  const todoLines = [...`${fm}\n${pub}`.split("\n").entries()].filter(([, l]) => l.includes(TODO)).map(([, l]) => l.trim());
  if (todoLines.length) errors.push(`還有 ${todoLines.length} 處${TODO}：${todoLines.slice(0, 4).map((l) => `「${l.slice(0, 30)}」`).join("、")}${todoLines.length > 4 ? "…" : ""}`);
  const title = readField(fm, "title") || "";
  const slug = readField(fm, "slug") || "";
  const excerpt = readField(fm, "excerpt") || "";
  const checked = readField(fm, "checked") || "";
  if (!title) errors.push("缺 title");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) errors.push("slug 要填英文小寫網址（例如 damaged-banknote-exchange）");
  if (!excerpt) errors.push("缺 excerpt（搜尋結果下方那句）");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checked)) errors.push("缺 checked（官方資料查核日期 YYYY-MM-DD）");
  if (readField(fm, "layout") !== "answer") errors.push("layout 不是 answer");
  if (!/^>\s*\[!answer\]/m.test(pub)) errors.push("缺「> [!answer] 先講答案」");
  const faqSection = pub.split(/^##\s+/m).find((s) => /^(常見問題|FAQ)/i.test(s)) || "";
  const faqCount = (faqSection.match(/^###\s+/gm) || []).length;
  if (faqCount === 0) errors.push("「## 常見問題」底下沒有 ### 問題");
  const srcSection = pub.split(/^##\s+/m).find((s) => /^(依據|來源)/.test(s)) || "";
  const srcLinks = (srcSection.match(/\]\(https?:\/\//g) || []).length;
  if (srcLinks === 0) errors.push("「## 依據與查核」沒有可點的官方連結");
  if (/\[\[/.test(pub)) errors.push("公開內文有 Obsidian 連結 [[…]]，網站上不會動");
  const publicText = `${fm}\n${pub}`;
  for (const w of [...BLOCKED_WORDS, ...extraBlocked]) {
    if (w && publicText.includes(w)) errors.push(`公開內容出現不能公開的字「${w === VAULT_NAME ? "（筆記庫名稱）" : w}」`);
  }
  for (const w of INTERNAL_WORDS) {
    if (publicText.includes(w)) warnings.push(`公開內容出現團隊內部用語「${w}」，確認是不是要拿掉`);
  }
  if ([...title].length > 40) warnings.push(`標題 ${[...title].length} 字，Google 可能截斷（建議 40 字內）`);
  if ([...excerpt].length > 120) warnings.push(`摘要 ${[...excerpt].length} 字，建議 120 字內`);
  if (!readField(fm, "video_id")) warnings.push("沒有對應短片（video_id 空白）");
  return { errors, warnings, faqCount, srcLinks, title, slug };
}

// 發布用的公開版：frontmatter 只留網站用得到的欄位，後台備註拿掉
export const PUBLIC_FIELDS = ["title", "slug", "date", "publish-date", "blog_status", "layout", "category",
  "excerpt", "checked", "updated", ...VIDEO_FIELDS];
export function publicVersion(text, overrides = {}) {
  const { fm, body } = splitFrontmatter(text);
  const lines = [];
  for (const key of PUBLIC_FIELDS) {
    const v = key in overrides ? overrides[key] : readField(fm, key);
    if (v !== undefined && v !== "") lines.push(`${key}: ${v}`);
    if (key === "excerpt") {
      const tags = readTags(fm);
      if (tags.length) lines.push("tags:", ...tags.map((t) => `  - ${t}`));
    }
  }
  return `---\n${lines.join("\n")}\n---\n${removePrivate(body)}\n`;
}
