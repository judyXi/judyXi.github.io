// 發布某一天的閱讀紀錄（預設：台北時間的昨天）
//
//   node scripts/publish-bradbury.mjs                       發布昨天
//   node scripts/publish-bradbury.mjs --date 2026-12-07     發布指定日期
//   node scripts/publish-bradbury.mjs --dry-run             檢查＋build，不 commit、不 push、不留檔
//
// 只會 add / commit content/bradbury/<日期>.md。結束碼 0 = 成功或沒有紀錄；非 0 = 失敗或被擋下。
// lib/bradbury-switch.json 的 show 是 false 時什麼都不做（結束碼 0）。打開後，藏著那段時間寫的用 --date 一天一天補發。
// 測試用：--notes <資料夾> --blocklist <檔案>（對正式站時只能搭配 --dry-run）
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import {
  BLOCKLIST, NOTES_DIR, ROOT, START_DATE, extractSection, findSensitive, hasRecord,
  listNotes, loadBlocklist, parseSection, render,
} from "./bradbury-core.mjs";

const SITE = "https://judyxi.github.io";

class Fail extends Error {}
const fail = (message) => { throw new Fail(message); };

function parseArgs(argv) {
  const opts = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (["--date", "--notes", "--blocklist"].includes(a) && argv[i + 1]) opts[a.slice(2)] = argv[++i];
    else fail(`看不懂的參數：${a}`);
  }
  return opts;
}

function taipeiYesterday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date(Date.now() - 864e5));
}

const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };
delete env.BRADBURY_PREVIEW;

function git(...args) {
  try {
    return execFileSync("git", args, { cwd: ROOT, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 }).trim();
  } catch (err) {
    fail(`git ${args[0]} 失敗：${(err.stderr || err.message).toString().trim()}`);
  }
}
const lines = (text) => text.split("\n").filter(Boolean);

function build() {
  const result = spawnSync("npm run build", { cwd: ROOT, env, shell: true, encoding: "utf8", timeout: 600000, maxBuffer: 64e6 });
  if (result.status !== 0) {
    fail(`build 沒有通過，沒有發布。\n${`${result.stdout}\n${result.stderr}`.trim().split("\n").slice(-25).join("\n")}`);
  }
}

async function waitForPage(url) {
  const deadline = Date.now() + 10 * 60 * 1000;
  let status = "連不上";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
      if (res.status === 200) return;
      status = res.status;
    } catch {}
    await new Promise((r) => setTimeout(r, 20000));
  }
  fail(`已經 push，但等了 10 分鐘網頁還沒生效（最後狀態 ${status}）。請到 GitHub Actions 看部署結果：${url}`);
}

// 回傳這一天要發布的資料；沒有紀錄回傳 null
function readRecord(date, notesDir, words) {
  if (!fs.existsSync(notesDir)) fail("找不到每日筆記資料夾。");
  if (date < START_DATE) return null;
  const notes = listNotes(notesDir).filter((n) => n.date === date);
  if (notes.length > 1) fail(`${date} 有 ${notes.length} 個同名每日筆記，不確定要用哪一個。`);
  if (!notes.length) return null;
  const text = fs.readFileSync(notes[0].file, "utf8");
  const section = extractSection(text);
  if (!section) return null;
  const data = parseSection(section);
  if (!data.day || !Object.keys(data.pieces).length) {
    fail(`${date} 的 Bradbury 一節格式讀不懂（找不到「第 N 天」或書單），沒有發布。`);
  }
  if (!hasRecord(data)) return null;

  const hits = findSensitive(data, words);
  if (hits.length) {
    const all = text.split(/\r?\n/);
    const start = all.indexOf(section.heading);
    const report = hits.map((h) => {
      const probe = h.text.trim();
      const at = probe ? all.findIndex((l, i) => i > start && l.includes(probe)) : -1;
      return `  ${at >= 0 ? `筆記第 ${at + 1} 行，` : ""}${h.field}（${h.reason}）：${h.text}`;
    });
    fail(`安全檢查擋下，沒有發布。請確認 ${date} 的這些內容：\n${report.join("\n")}`);
  }
  return data;
}

async function main() {
  if (!JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "bradbury-switch.json"), "utf8")).show) {
    console.log("閱讀挑戰先隱藏中，沒有發布");
    return;
  }
  const opts = parseArgs(process.argv.slice(2));
  const date = opts.date ?? taipeiYesterday();
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== date) {
    fail(`日期格式要是 YYYY-MM-DD：${date}`);
  }

  const isRealSite = git("remote", "get-url", "origin").includes("judyXi.github.io");
  if ((opts.notes || opts.blocklist) && isRealSite && !opts.dryRun) {
    fail("--notes / --blocklist 是測試用的，對正式站只能搭配 --dry-run。");
  }

  let words;
  try { words = loadBlocklist(opts.blocklist ?? BLOCKLIST); } catch (err) { fail(err.message); }
  const data = readRecord(date, opts.notes ? path.resolve(opts.notes) : NOTES_DIR, words);
  if (!data) {
    console.log(date === taipeiYesterday() ? `昨天沒有紀錄（${date}），什麼都沒做。` : `${date} 沒有紀錄，什麼都沒做。`);
    return;
  }

  const rel = `content/bradbury/${date}.md`;
  const target = path.join(ROOT, rel);

  if (!opts.dryRun) {
    if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") fail("目前不在 main 分支，沒有發布。");
    const staged = lines(git("diff", "--cached", "--name-only")).filter((f) => f !== rel);
    if (staged.length) fail(`git 裡有其他已暫存的東西，先處理完再發布：\n  ${staged.join("\n  ")}`);
    git("fetch", "origin", "main");
    if (git("rev-list", "--count", "HEAD..origin/main") !== "0") fail("本機落後 GitHub，請先 git pull 再發布。");
    // 之前 push 失敗留下的紀錄 commit 可以一起推；其他未推的 commit 不代推
    const others = lines(git("log", "--name-only", "--pretty=format:", "origin/main..HEAD"))
      .filter((f) => !/^content\/bradbury\/\d{4}-\d{2}-\d{2}\.md$/.test(f));
    if (others.length) fail(`本機有還沒 push 的其他修改，沒有發布：\n  ${[...new Set(others)].join("\n  ")}`);
  }

  const before = fs.existsSync(target) ? fs.readFileSync(target) : null;
  const restore = () => (before ? fs.writeFileSync(target, before) : fs.rmSync(target, { force: true }));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, render(date, false, data), "utf8");

  try {
    build();
    if (opts.dryRun) {
      console.log(`[dry-run] 檢查與 build 通過。會發布的內容（${rel}）：\n${fs.readFileSync(target, "utf8")}`);
      console.log("[dry-run] 沒有 commit、沒有 push。");
      restore();
      return;
    }
    git("add", "--", rel);
    if (git("diff", "--cached", "--name-only", "--", rel)) {
      git("commit", "-m", `bradbury: ${date}`, "--", rel);
      console.log(`已 commit：${git("rev-parse", "--short", "HEAD")}`);
    } else {
      console.log("內容沒有變更，不重複 commit。");
    }
  } catch (err) {
    restore();
    if (!opts.dryRun) spawnSync("git", ["reset", "-q", "--", rel], { cwd: ROOT, env });
    throw err;
  }
  fs.rmSync(path.join(ROOT, "content", "bradbury", `${date}.preview.md`), { force: true });

  if (git("rev-list", "--count", "origin/main..HEAD") !== "0") {
    git("push", "origin", "main");
    console.log("已 push。");
  }
  const url = `${SITE}/bradbury/${date}`;
  if (!isRealSite) {
    console.log("（測試用遠端，略過網頁檢查）");
    return;
  }
  console.log("等 GitHub Pages 生效…");
  await waitForPage(url);
  console.log(`發布完成：${url}`);
}

main().catch((err) => {
  console.error(`發布失敗：${err instanceof Fail ? err.message : err.stack}`);
  process.exitCode = 1;
});
