// 台灣生活罰單考卷的題目管理。短片還沒公開的題目放在這個專案外面，公開了才搬進來。
//   node scripts/life-exam.mjs list            每一題對應哪支短片、公開日、現在公開了沒
//   node scripts/life-exam.mjs release [題號]  時間到了、短片也真的公開了，才把題目搬進題庫（先看不動手：--dry-run）
//   node scripts/life-exam.mjs hold <題號>     把題目收回去
//   node scripts/life-exam.mjs link <題號> on|off   只開關影片連結，題目留著（關掉時影片編號也搬出專案）
//   node scripts/life-exam.mjs audit           已發的題目，短片還公開著嗎
//   node scripts/life-exam.mjs leaks           專案檔案和 out/ 裡有沒有還沒公開的題目
//   node scripts/life-exam.mjs laws            每段引文跟現行法條一字不差嗎（約 1 分鐘）
// 還沒公開的題目放哪裡：環境變數 LIFE_EXAM_HELD，沒設就在專案旁邊找，見 life-exam-held.mjs。
// 這支只改檔案，不會 commit、push 或部署。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { heldPath } from "./life-exam-held.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BANK = process.env.LIFE_EXAM_BANK ?? path.join(ROOT, "app", "life-exam", "bank.json");
const HELD = heldPath();
const OUT = path.join(ROOT, "out");
const OEMBED = process.env.LIFE_EXAM_OEMBED ?? "https://www.youtube.com/oembed";
const URL_BASE = "https://judyxi.github.io/life-exam";

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const [cmd = "list", id, value] = args.filter((a) => !a.startsWith("--"));
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const save = (f, d) => {
  fs.writeFileSync(`${f}.tmp`, `${JSON.stringify(d, null, 2)}\n`);
  fs.renameSync(`${f}.tmp`, f);
};
const die = (msg) => {
  console.error(msg);
  process.exit(1);
};
const bank = read(BANK);
const held = fs.existsSync(HELD) ? read(HELD) : null;
const needHeld = () => held ?? die(`找不到還沒公開的題目：${HELD}\n用環境變數 LIFE_EXAM_HELD 指定位置。`);
const at = (v) => new Date(`${v.publicAt.replace(" ", "T")}:00+08:00`);

/** 同時最多跑 n 個 */
async function pool(list, n, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => {
    while (i < list.length) {
      const k = i++;
      out[k] = await fn(list[k]);
    }
  }));
  return out;
}

/** 公開 200、私人或排程中 401/403、刪掉 404。連不上就回 null，一律當作還沒公開 */
async function youtube(v) {
  try {
    const r = await fetch(`${OEMBED}?format=json&url=https://www.youtube.com/shorts/${v.id}`, { signal: AbortSignal.timeout(15000) });
    return r.status;
  } catch {
    return null;
  }
}
const state = (s) => (s === 200 ? "公開" : s === null ? "連不上，查不到" : `沒公開（${s}）`);

async function list() {
  const off = held?.links ?? {};
  const all = [...bank.questions.map((q) => [off[q.id] ? { ...q, video: off[q.id] } : q, "已在考卷裡"]), ...(held?.questions ?? []).map((q) => [q, "收著，還沒發"])];
  const status = await pool(all, 5, async ([q]) => (q.video ? youtube(q.video) : undefined));
  console.log("| 題號 | 考什麼 | 考卷 | 對應短片 | 公開日 | 現在 | 影片連結 |\n|---|---|---|---|---|---|---|");
  all.forEach(([q, where], i) => {
    const v = q.video;
    console.log(`| ${q.id} | ${q.topic} | ${where} | ${v ? `[${v.title}](https://youtube.com/shorts/${v.id})` : "沒有對應短片"} | ${v ? v.publicAt : "－"} | ${v ? state(status[i]) : "－"} | ${v ? (where.startsWith("收") ? "跟題目一起開" : off[q.id] ? "關" : "開") : "－"} |`);
  });
  if (!held) console.log(`\n（找不到 ${HELD}，只列出已經在考卷裡的題目）`);
}

async function release() {
  const h = needHeld();
  const want = h.questions.filter((q) => !id || q.id === id);
  if (id && !want.length) die(`收著的題目裡沒有 ${id}`);
  const now = Date.now();
  let n = 0;
  for (const q of want) {
    const due = q.video && at(q.video).getTime() <= now;
    const s = q.video && due ? await youtube(q.video) : undefined;
    if (!due || s !== 200) {
      console.log(`還不能發　${q.id}：${!due ? `要等到 ${q.video?.publicAt ?? "有公開日"}` : state(s)}`);
      continue;
    }
    n += 1;
    console.log(`${flag("--dry-run") ? "可以發了" : "發了"}　${q.id}　短片說明欄可以放 ${URL_BASE}?p=${q.code}`);
    if (flag("--dry-run")) continue;
    if (bank.questions.some((x) => x.id === q.id || x.code === q.code)) die(`題庫裡已經有 ${q.id}，沒有動任何檔案`);
    bank.questions.push(q);
    h.questions = h.questions.filter((x) => x.id !== q.id);
    save(BANK, bank);
    save(HELD, h);
  }
  if (n && !flag("--dry-run")) console.log("接著跑 node --test scripts/life-exam.test.mjs 和 npm run build，再照平常的方式上線。");
}

function hold() {
  const h = needHeld();
  const q = bank.questions.find((x) => x.id === id) ?? die(`題庫裡沒有 ${id}`);
  bank.questions = bank.questions.filter((x) => x.id !== id);
  h.questions.push({ ...q, video: h.links?.[id] ?? q.video });
  delete h.links?.[id];
  save(HELD, h);
  save(BANK, bank);
  console.log(`收回　${id}。重新 build 上線後，舊連結和重玩都抽不到這題。已經 commit 過的內容，git 紀錄裡還看得到。`);
}

function link() {
  const q = bank.questions.find((x) => x.id === id) ?? die(`題庫裡沒有 ${id}`);
  if (value !== "on" && value !== "off") die("最後要寫 on 或 off");
  const h = needHeld();
  h.links ??= {};
  if (!q.video && !h.links[id]) die(`${id} 沒有對應短片`);
  if (value === "on") {
    q.video ??= h.links[id];
    delete h.links[id];
    save(BANK, bank);
    save(HELD, h);
  } else {
    h.links[id] ??= q.video;
    q.video = null;
    save(HELD, h);
    save(BANK, bank);
  }
  console.log(`${id} 的影片連結：${value === "on" ? "開" : "關"}`);
}

async function audit() {
  const qs = bank.questions.filter((q) => q.video);
  const s = await pool(qs, 5, (q) => youtube(q.video));
  qs.forEach((q, i) => console.log(`${s[i] === 200 ? "可以" : "要處理"}　${q.id}　${state(s[i])}`));
  const bad = qs.filter((_, i) => s[i] !== 200);
  if (bad.length) die(`短片沒公開的題目要收回：${bad.map((q) => `node scripts/life-exam.mjs hold ${q.id}`).join("；")}`);
}

/** 還沒公開的題目，任何一段字、影片編號出現在專案或 out/ 都算外洩 */
function leaks() {
  const h = needHeld();
  const needles = h.questions.flatMap((q) => [
    ...[q.id, q.topic, q.q, q.why, q.extra.text, q.video?.id, q.video?.title, ...q.laws.flatMap((l) => l.quote.split("……"))].map((s) => [q.id, s]),
    [q.id, `"code":"${q.code}"`], [q.id, `code:"${q.code}"`],
  ]).concat(Object.entries(h.links ?? {}).flatMap(([qid, v]) => [[qid, v.id], [qid, v.title]])).filter(([, s]) => s);
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1e8 }).split("\n").filter(Boolean).map((f) => path.join(ROOT, f));
  const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
  const built = walk(OUT);
  const hits = [];
  // JSON 和 JS 檔裡的中文可能寫成 \uXXXX，還原後再找
  const plain = (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, x) => String.fromCharCode(parseInt(x, 16)));
  for (const f of [...files, ...built]) {
    if (!fs.existsSync(f) || /\.(png|jpe?g|webp|ico|woff2?)$/i.test(f)) continue;
    const text = plain(fs.readFileSync(f, "utf8"));
    // 題目代號只是一個英文字，別的工具也可能用到，所以只在考卷自己的檔案裡找；題目內容則整個網站都找
    const own = f.includes("life-exam");
    for (const [qid, s] of needles) if ((own || s !== qid) && text.includes(s)) hits.push(`${path.relative(ROOT, f)}　${qid}　「${s.slice(0, 24)}」`);
  }
  const log = execFileSync("git", ["log", "--format=%B", "-p", "main..HEAD"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1e9 });
  for (const [qid, s] of needles) if (s !== qid && log.includes(s)) hits.push(`git 紀錄　${qid}　「${s.slice(0, 24)}」`);
  console.log(`找了 ${files.length} 個專案檔案、${built.length} 個公開檔案和這條分支的 git 紀錄，比對 ${h.questions.length} 題、${needles.length} 段字`);
  if (hits.length) die(`外洩 ${hits.length} 處：\n${[...new Set(hits)].join("\n")}`);
  console.log("沒有外洩");
}

async function laws() {
  const norm = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, "");
  const rows = [...bank.questions, ...(held?.questions ?? [])].flatMap((q) => q.laws.map((l) => ({ q, l })));
  const urls = [...new Set(rows.map((r) => r.l.url))];
  // …… 前後是同一條裡的不同段，分開比對
  const has = (p, l) => l.quote.split("……").every((s) => p.includes(norm(s)));
  const pages = new Map(await pool(urls, 8, async (u) => {
    const need = rows.filter((r) => r.l.url === u && !r.l.manual);
    let page = null;
    // 網站偶爾會回一頁空的，對不上就隔一下再抓，三次都不一樣才算數
    for (let i = 0; i < 3; i += 1) {
      if (i) await new Promise((ok) => setTimeout(ok, 1500));
      try {
        const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
        if (r.ok) page = norm(await r.text());
        if (page && need.every((x) => has(page, x.l))) break;
      } catch { /* 再試一次 */ }
    }
    return [u, page];
  }));
  let bad = 0;
  for (const { q, l } of rows) {
    const p = pages.get(l.url);
    if (p && has(p, l)) continue;
    if (l.manual && p) {
      console.log(`要用眼睛看　${q.id}　${l.label}：原文在掃描檔裡，網頁只有公告標題`);
      continue;
    }
    bad += 1;
    console.log(`${p ? "原文不一樣" : "網頁打不開"}　${q.id}　${l.label}　${l.url}`);
  }
  console.log(`對了 ${rows.length} 段引文，${bad} 段有問題`);
  if (bad) process.exit(1);
}

const run = { list, release, hold, link, audit, leaks, laws }[cmd] ?? die("可以用的指令：list、release、hold、link、audit、leaks、laws");
await run();
