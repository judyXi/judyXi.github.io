// 台灣生活選擇題（或任何 Shorts 定稿）→ 部落格「解答頁」草稿，以及預覽、發布。
//
//   node scripts/answer-pages.mjs draft <定稿筆記>    每題產生一份草稿到 vault 的部落格草稿資料夾
//                                                    （已存在的草稿：內文不動，只補影片欄位、提醒定稿有改）
//   node scripts/answer-pages.mjs videos [--oembed]  依影片總覽更新所有解答頁草稿的短片狀態
//                                                    （--oembed：時間到了的片，直接問 YouTube 是否已公開）
//   node scripts/answer-pages.mjs check [草稿…]       列出每份草稿還缺什麼（【待核】、slug、FAQ、依據…）
//   node scripts/answer-pages.mjs preview [--port 3004]   本機預覽草稿（開 http://localhost:3004）
//   node scripts/answer-pages.mjs publish <草稿>      檢查 → 寫進 content/blog → build → 只 commit 這一篇；不 push
//
// 共用選項：--dry-run（只顯示會做什麼，不寫檔）  --out <草稿資料夾>  --overview <影片總覽.md>
// 路徑預設：vault 在「使用者資料夾/Documents/<vault>」，可用環境變數 ANSWER_VAULT／ANSWER_DRAFTS_DIR 改。
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  DRAFTS_DIR, OVERVIEW_FILE, VAULT_DIR, addPrivateNotice, checkDraft, findVideo,
  inputChanges, joinFrontmatter, normalizeNewlines, parseNote, parseOverview, publicVersion,
  questionKey, readField, readState, refreshVideoFields, removePrivate, renderDraft, setField,
  splitFrontmatter, taipeiToday, toSlug, topicName, writeState,
} from "./answer-pages-core.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://judyxi.github.io";

class Fail extends Error {}
const fail = (m) => { throw new Fail(m); };

function parseArgs(argv) {
  const opts = { _: [], dryRun: false, oembed: false, build: true, commit: true, port: 3004 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--oembed") opts.oembed = true;
    else if (a === "--no-build") opts.build = false;
    else if (a === "--no-commit") opts.commit = false;
    else if (["--out", "--overview", "--port", "--date"].includes(a) && argv[i + 1]) opts[a.slice(2)] = argv[++i];
    else if (a.startsWith("--")) fail(`看不懂的參數：${a}`);
    else opts._.push(a);
  }
  return opts;
}

const read = (f) => normalizeNewlines(fs.readFileSync(f, "utf8"));
// vault 是 Windows 筆記：寫回時維持 CRLF，Obsidian／git 看起來不會整份都變
const write = (f, text) => fs.writeFileSync(f, text.replace(/\r?\n/g, "\r\n"), "utf8");
const rel = (f) => path.relative(VAULT_DIR, f).replace(/\\/g, "/");

function resolveNote(arg) {
  if (!arg) fail("要給定稿筆記路徑，例如：node scripts/answer-pages.mjs draft \"創作/內容草稿/Shorts預寫/<定稿筆記>.md\"");
  const tries = [arg, path.join(VAULT_DIR, arg), `${arg}.md`, path.join(VAULT_DIR, `${arg}.md`)];
  const hit = tries.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
  if (!hit) fail(`找不到筆記：${arg}`);
  return path.resolve(hit);
}

function loadOverview(opts) {
  const file = opts.overview || OVERVIEW_FILE;
  if (!fs.existsSync(file)) { console.warn(`⚠ 找不到影片總覽（${file}），這次不帶影片資料。`); return []; }
  return parseOverview(read(file));
}

function answerDrafts(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".md")).map((f) => path.join(dir, f))
    .filter((f) => readField(splitFrontmatter(read(f)).fm, "layout") === "answer");
}

// ── draft ─────────────────────────────────────────────
function cmdDraft(opts) {
  const notePath = resolveNote(opts._[0]);
  const outDir = path.resolve(opts.out || DRAFTS_DIR);
  if (!fs.existsSync(outDir)) fail(`找不到草稿資料夾：${outDir}`);
  const questions = parseNote(read(notePath));
  if (!questions.length) fail("這份筆記讀不到任何一題（要有「## 第 N 支」小節，或標題／完整口白欄位）。");
  const rows = loadOverview(opts);
  const today = opts.date || taipeiToday();
  const noteLink = `[[${rel(notePath).replace(/\.md$/i, "")}]]`;

  // 已存在的草稿：用後台備註裡的 key（時段）對，草稿改檔名也找得到
  const existing = new Map();
  for (const f of answerDrafts(outDir)) {
    const st = readState(read(f));
    if (st?.key) existing.set(st.key, f);
  }

  console.log(`讀到 ${questions.length} 題：${path.basename(notePath)}`);
  for (const q of questions) {
    const video = findVideo(q, rows);
    const key = questionKey(q);
    const label = `第 ${q.number} 支 ${q.titles[0]?.text?.slice(0, 18) || ""}`;
    const found = existing.get(key);
    if (!found) {
      let name = `解答頁-${topicName(q, video)}.md`;
      for (let n = 2; fs.existsSync(path.join(outDir, name)); n++) name = `解答頁-${topicName(q, video)}-${n}.md`;
      const file = path.join(outDir, name);
      const missing = [
        !q.titles.length && "標題",
        !q.narration.paragraphs.length && "口白",
        !q.sources.length && "來源",
        !q.checked && "查核日期",
        !video && "影片（總覽查無）",
      ].filter(Boolean);
      console.log(`  + 新草稿 ${name}｜${label}${video ? `｜短片 ${video.id}（${video.status}）` : ""}${missing.length ? `｜缺：${missing.join("、")}` : ""}`);
      if (!opts.dryRun) write(file, renderDraft(q, { video, noteLink, today }));
      continue;
    }
    // 已存在：只更新影片欄位；定稿有改就加提醒
    let text = read(found);
    const notes = [];
    const { text: t2, changes, kept } = refreshVideoFields(text, video);
    text = t2;
    if (changes.length) notes.push(`影片欄位 ${changes.join("；")}`);
    if (kept.length) notes.push(`保留人工修改：${kept.join("；")}`);
    const changed = inputChanges(readState(text), q);
    if (changed.length) {
      const srcLines = q.sources.map((s) => `> - ${s.label}：${s.url}`).join("\n");
      text = addPrivateNotice(text, `> 【待核】${today} 重跑轉換工具：定稿這題的「${changed.join("、")}」和產生草稿時不一樣，草稿內文沒有自動改。請對照定稿調整，處理完刪掉這段。\n${changed.includes("來源") ? `> 定稿現在的來源：\n${srcLines}` : ""}`.trimEnd());
      const st = readState(text);
      text = writeState(text, { ...st, input: q.inputHash });
      notes.push(`定稿的${changed.join("、")}有改 → 已在草稿後台備註加【待核】提醒`);
    }
    console.log(`  = 已有 ${path.basename(found)}｜${label}｜${notes.length ? notes.join("｜") : "沒有要更新的"}`);
    if (!opts.dryRun && (changes.length || changed.length)) write(found, text);
  }
  if (opts.dryRun) console.log("（--dry-run：沒有寫任何檔）");
  console.log(`草稿資料夾：${outDir}`);
}

// ── videos ────────────────────────────────────────────
async function oembedPublic(id) {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/shorts/${id}`)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    return res.status === 200;
  } catch {
    return null; // 連不上就當不知道，不改
  }
}

async function refreshOne(file, rows, opts) {
  const original = read(file);
  let text = original;
  const { fm } = splitFrontmatter(text);
  const id = readField(fm, "video_id");
  if (!id) return { file, notes: ["沒有 video_id，略過"] };
  const row = rows.find((r) => r.id === id) || null;
  const notes = [];
  if (row) {
    const r = refreshVideoFields(text, row);
    text = r.text;
    if (r.changes.length) notes.push(r.changes.join("；"));
    if (r.kept.length) notes.push(`保留人工修改：${r.kept.join("；")}`);
  }
  const status = readField(splitFrontmatter(text).fm, "video_status");
  if (opts.oembed && status !== "public") {
    const at = readField(splitFrontmatter(text).fm, "video_public_at") || "";
    const due = !at || new Date(`${at.replace(" ", "T")}:00+08:00`).getTime() <= Date.now();
    if (due) {
      const ok = await oembedPublic(id);
      if (ok) {
        const r = refreshVideoFields(text, { ...(row || {}), id, status: "public",
          title: readField(splitFrontmatter(text).fm, "video_title") || row?.title || "",
          publicAt: at }, { allowStatusOnly: true });
        text = r.text;
        notes.push(r.changes.length ? `YouTube 查到已公開 → ${r.changes.join("；")}` : "YouTube 查到已公開");
      } else notes.push(ok === false ? "YouTube 查詢：還沒公開" : "YouTube 查詢失敗（網路？），狀態不改");
    } else notes.push(`還沒到公開時間（${at}）`);
  }
  if (!opts.dryRun && text !== original) write(file, text);
  return { file, notes: notes.length ? notes : ["沒有要更新的"] };
}

async function cmdVideos(opts) {
  const dir = path.resolve(opts.out || DRAFTS_DIR);
  const rows = loadOverview(opts);
  const files = answerDrafts(dir);
  if (!files.length) { console.log("沒有解答頁草稿。"); return; }
  for (const f of files) {
    const { notes } = await refreshOne(f, rows, opts);
    console.log(`  ${path.basename(f)}：${notes.join("｜")}`);
  }
  if (opts.dryRun) console.log("（--dry-run：沒有寫任何檔）");
}

// ── check ─────────────────────────────────────────────
function pickDrafts(names, dir) {
  const all = answerDrafts(dir);
  if (!names.length) return all;
  return names.map((n) => {
    if (fs.existsSync(n)) return path.resolve(n);
    const hits = all.filter((f) => path.basename(f).includes(n));
    if (hits.length !== 1) fail(hits.length ? `「${n}」對到不只一份草稿：${hits.map((h) => path.basename(h)).join("、")}` : `找不到草稿「${n}」`);
    return hits[0];
  });
}

function cmdCheck(opts) {
  const dir = path.resolve(opts.out || DRAFTS_DIR);
  const files = pickDrafts(opts._, dir);
  if (!files.length) { console.log("沒有解答頁草稿。"); return; }
  let ready = 0;
  for (const f of files) {
    const r = checkDraft(read(f));
    const ok = r.errors.length === 0;
    if (ok) ready++;
    console.log(`${ok ? "✅ 可以發布" : "⛔ 還不能發布"}｜${path.basename(f)}｜FAQ ${r.faqCount} 題、官方連結 ${r.srcLinks} 個${r.slug ? `｜/blog/${r.slug}` : ""}`);
    r.errors.forEach((e) => console.log(`    ⛔ ${e}`));
    r.warnings.forEach((w) => console.log(`    ⚠ ${w}`));
  }
  console.log(`${ready}/${files.length} 份可以發布。`);
}

// ── preview ───────────────────────────────────────────
function cmdPreview(opts) {
  const dir = path.resolve(opts.out || DRAFTS_DIR);
  const port = String(opts.port);
  const files = answerDrafts(dir).filter((f) => /^draft/i.test(readField(splitFrontmatter(read(f)).fm, "blog_status") || ""));
  console.log(`預覽 ${files.length} 份解答頁草稿（只在這台電腦，不會上線）：`);
  for (const f of files) {
    const { fm, body } = splitFrontmatter(read(f));
    const title = readField(fm, "title") || "";
    const slug = (readField(fm, "slug") && toSlug(readField(fm, "slug"))) || toSlug(title, path.basename(f));
    console.log(`  http://localhost:${port}/blog/${slug}   ← ${path.basename(f)}${body.includes("【待核】") ? "（還有【待核】）" : ""}`);
  }
  console.log("手機版：Chrome／Edge 按 F12 → 左上角手機圖示（Ctrl+Shift+M）→ 選 iPhone 或 Pixel。關掉預覽：在這個視窗按 Ctrl+C。\n");
  if (opts.dryRun) return;
  const next = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [next, "dev", "-p", port], {
    cwd: ROOT, stdio: "inherit",
    env: { ...process.env, BLOG_PREVIEW: "1", ANSWER_DRAFTS_DIR: dir },
  });
  child.on("exit", (code) => process.exit(code ?? 0));
}

// ── publish ───────────────────────────────────────────
function git(...args) {
  const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) fail(`git ${args.join(" ")} 失敗：${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
}

async function cmdPublish(opts) {
  const dir = path.resolve(opts.out || DRAFTS_DIR);
  if (opts._.length !== 1) fail("一次發布一篇：node scripts/answer-pages.mjs publish <草稿檔名或其中幾個字>");
  const [file] = pickDrafts(opts._, dir);
  const rows = loadOverview(opts);

  // 1. 先更新短片狀態（時間到了就直接問 YouTube），公開了才會放播放器
  if (!opts.dryRun) {
    const { notes } = await refreshOne(file, rows, { ...opts, oembed: true });
    console.log(`短片：${notes.join("｜")}`);
  }
  let text = read(file);
  // 2. 檢查
  const r = checkDraft(text);
  r.warnings.forEach((w) => console.log(`⚠ ${w}`));
  if (r.errors.length) fail(`還不能發布 ${path.basename(file)}：\n  ${r.errors.join("\n  ")}`);

  // 3. 寫公開版到 content/blog（同檔名）
  const { fm } = splitFrontmatter(text);
  const today = opts.date || taipeiToday();
  const target = path.join(ROOT, "content", "blog", path.basename(file));
  const old = fs.existsSync(target) ? read(target) : "";
  const oldFm = old ? splitFrontmatter(old).fm : "";
  const publishDate = readField(oldFm, "publish-date") || readField(fm, "publish-date") || today;
  const overrides = { "blog_status": "published", "publish-date": publishDate };
  // 重新發布而且內文有改 → 標更新日
  if (old && removePrivate(splitFrontmatter(old).body) !== removePrivate(splitFrontmatter(text).body)) {
    const u = readField(fm, "updated");
    overrides.updated = u && u > today ? u : today;
  }
  const pub = publicVersion(text, overrides);
  const url = `${SITE}/blog/${r.slug}`;
  console.log(`${old ? "更新" : "新增"} content/blog/${path.basename(file)} → ${url}`);
  if (opts.dryRun) { console.log("（--dry-run：沒有寫任何檔）"); return; }
  fs.writeFileSync(target, pub, "utf8");

  // 4. build 檢查（失敗就把 content/blog 還原）
  if (opts.build) {
    console.log("npm run build 檢查中…");
    const b = spawnSync("npm run build",
      { cwd: ROOT, stdio: "inherit", shell: true, env: { ...process.env, BLOG_PREVIEW: "" } });
    if (b.status !== 0) {
      if (old) fs.writeFileSync(target, old, "utf8"); else fs.rmSync(target, { force: true });
      fail("build 失敗，content/blog 已還原，什麼都沒 commit。");
    }
  }

  // 5. vault 草稿標成已發布（只改 frontmatter 三個欄位）
  let fm2 = setField(fm, "blog_status", "published");
  fm2 = setField(fm2, "publish-date", publishDate);
  fm2 = setField(fm2, "blog_url", url);
  if (overrides.updated) fm2 = setField(fm2, "updated", overrides.updated);
  write(file, joinFrontmatter(fm2, splitFrontmatter(text).body));

  // 6. 只 commit 這一篇（不碰工作區其他人的檔案）；不 push
  const relTarget = path.relative(ROOT, target).replace(/\\/g, "/");
  if (!opts.commit) { console.log(`已寫好 ${relTarget}，沒有 commit（--no-commit）。`); return; }
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  git("add", "--", relTarget);
  git("commit", "-m", `publish: ${readField(fm, "title")} (${publishDate})`, "--", relTarget);
  console.log(`\n已 commit（分支 ${branch}），還沒上線。`);
  console.log(`最後一步（Judy 按）：在 ${ROOT} 執行  git push origin ${branch}`);
  console.log(`  → GitHub Actions 約 1～3 分鐘重建網站，之後 ${url} 就看得到。`);
}

// ── main ──────────────────────────────────────────────
const [cmd, ...rest] = process.argv.slice(2);
const commands = { draft: cmdDraft, videos: cmdVideos, check: cmdCheck, preview: cmdPreview, publish: cmdPublish };
try {
  if (!commands[cmd]) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).slice(0, 13).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
    process.exit(cmd ? 1 : 0);
  }
  await commands[cmd](parseArgs(rest));
} catch (e) {
  if (e instanceof Fail) { console.error(`✖ ${e.message}`); process.exit(1); }
  throw e;
}
