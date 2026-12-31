// 把筆記庫的文章帶到網站。先看、有疑問就停，不會自己決定。
//
//   node scripts/sync-posts.mjs                    只看，不動任何檔案
//   node scripts/sync-posts.mjs --write            寫進 content/blog，不上線（sync.bat）
//   node scripts/sync-posts.mjs --publish          寫入、建置、提交、推上線（deploy.bat）
//   node scripts/sync-posts.mjs --publish --dry-run  寫入、建置，然後全部還原
//
// 兩邊不一樣就停下來列出來，什麼都不寫。決定之後再加上：
//   --use-vault "檔名"    這篇以筆記庫為準（可以重複寫）
//   --keep-site "檔名"    這篇以網站為準，記在 content/blog-sync.json（保留線上版本名單）
//                         兩邊都沒再改就跳過、不覆蓋，只印一行「保留線上版本」；任何一邊改了就再問
//   --drop-images         以筆記庫為準時，同意拿掉網站上多出來的圖
//
// 結束碼：0 = 沒事或做完了，2 = 有要決定的，1 = 出錯。不論哪一種失敗，網站的檔案都維持原樣。
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { ROOT, VAULT_DIR } from "./bradbury-core.mjs";

const PRIVATE = /<!--\s*blog-private-start\s*-->[\s\S]*?<!--\s*blog-private-end\s*-->/gi;
/** 只是筆記庫自己記帳用的欄位，不算內容不一樣 */
const OWN_KEYS = /^(blog_url|blog_status|status):.*\n?/gm;

export const publicText = (text) => text.replace(PRIVATE, "");
/** 比對用：換行、行尾空白、空行數、記帳欄位不算差別 */
export function normal(text) {
  const t = publicText(text.replace(/^\uFEFF/, "")).replace(/\r\n?/g, "\n");
  const m = t.match(/^---\n([\s\S]*?\n)---\n/);
  const body = m ? t.slice(m[0].length) : t;
  return `${m ? m[1].replace(OWN_KEYS, "") : ""}---\n${body}`.replace(/[ \t]+$/gm, "").replace(/\n{2,}/g, "\n").trim();
}
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);

/** 只有明確寫 published 的才上線。draft、作廢、空白、看不懂的都不發 */
export function statusOf(text) {
  const head = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  const values = [...head.matchAll(/^(?:blog_status|status):[ \t]*(.*)$/gm)]
    .map((m) => m[1].replace(/\s+#.*$/, "").trim().replace(/^(["'])(.*)\1$/, "$2")).filter(Boolean);
  if (!values.length) return { ok: false, says: "沒寫狀態" };
  const other = values.find((v) => v.toLowerCase() !== "published");
  return other ? { ok: false, says: other } : { ok: true, says: "published" };
}

const IMAGE_EXT = "png|jpe?g|webp|gif";
export function imagesIn(text) {
  const t = publicText(text);
  const embeds = [...t.matchAll(new RegExp(`!\\[\\[([^\\]|]+\\.(?:${IMAGE_EXT}))(?:\\|[^\\]]+)?\\]\\]`, "gi"))].map((m) => ({ from: m[1], to: m[1].replace(/ /g, "-").toLowerCase() }));
  const links = [...t.matchAll(/!\[[^\]]*\]\(\/images\/([^)\s#?]+)[^)]*\)/g)].map((m) => ({ to: decodeURIComponent(m[1]) }));
  return [...embeds, ...links];
}

const readDir = (dir) => new Map((fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith(".md")).sort().map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")]));
const count = (s) => s.slice(s.indexOf("---\n") + 4).replace(/!\[[^\]]*\]\([^)]*\)|!\[\[[^\]]*\]\]|[\s>#*]/g, "").length;

/** 第一個不一樣的地方，兩邊各拿一小段 */
function firstDiff(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const cut = (s) => s.slice(Math.max(0, i - 6), i + 24).replace(/\n/g, " ") || "（到這裡就沒了）";
  return { vault: cut(a), site: cut(b) };
}

/**
 * 看兩邊差在哪，不動任何檔案。
 * stops：要人決定的；write：可以寫的文章；copy：要一起帶過去的圖；skipped：沒發的和原因
 */
export function plan({ vaultBlog, vaultImages, siteBlog, siteImages, kept = {}, useVault = [], dropImages = false, onKept = () => {} }) {
  const vault = readDir(vaultBlog), site = readDir(siteBlog);
  const stops = [], write = [], copy = new Map(), skipped = [];
  for (const name of useVault) if (!vault.has(name)) stops.push({ name, why: "筆記庫裡找不到這個檔名" });

  const take = (name, text, isNew) => {
    const problems = [];
    const pics = imagesIn(text), have = new Set(pics.map((p) => p.to.toLowerCase()));
    if (!isNew && !dropImages) {
      const lost = imagesIn(site.get(name)).map((p) => p.to).filter((p) => !have.has(p.toLowerCase()));
      if (lost.length) problems.push(`網站上這 ${lost.length} 張圖，筆記庫沒有，會不見：${lost.join("、")}`);
    }
    for (const { from, to } of pics) {
      const dst = path.join(siteImages, to), src = from && path.join(vaultImages, from);
      const inSite = fs.existsSync(dst), inVault = !!src && fs.existsSync(src);
      if (!inSite && !inVault) problems.push(`找不到圖：${from ?? to}`);
      else if (inSite && inVault && !fs.readFileSync(dst).equals(fs.readFileSync(src))) problems.push(`同一個檔名，兩邊是不同的圖：${from}`);
      else if (!inSite) copy.set(to, src);
    }
    if (problems.length) stops.push({ name, why: problems.join("\n     ") });
    else write.push({ name, text: publicText(text), isNew });
  };

  for (const [name, text] of vault) {
    const status = statusOf(text), old = site.get(name);
    if (old === undefined) {
      if (status.ok) take(name, text, true);
      else skipped.push({ name, says: status.says });
      continue;
    }
    const a = normal(text), b = normal(old);
    if (status.ok && a === b) continue;
    if (status.ok && useVault.includes(name)) { take(name, text, false); continue; }
    if (kept[name]?.vault === hash(status.says + a) && kept[name]?.site === hash(b)) { onKept(name); continue; }
    if (!status.ok) { stops.push({ name, why: `筆記庫的狀態是「${status.says}」，但網站上還有這篇` }); continue; }
    const d = firstDiff(a, b), pics = new Set(imagesIn(text).map((p) => p.to.toLowerCase()));
    const lost = imagesIn(old).map((p) => p.to).filter((p) => !pics.has(p.toLowerCase()));
    stops.push({ name, why: [`兩邊不一樣。筆記庫 ${count(a)} 字，網站 ${count(b)} 字`, `筆記庫：${d.vault}`, `網　站：${d.site}`, ...(lost.length ? [`只有網站有的圖：${lost.join("、")}`] : [])].join("\n     ") });
  }
  for (const [name, text] of site) {
    if (vault.has(name)) continue;
    if (kept[name]?.vault === "" && kept[name]?.site === hash(normal(text))) { onKept(name); continue; }
    stops.push({ name, why: "網站有，筆記庫沒有。可能是改了檔名或移走了" });
  }
  return { stops, write, copy: [...copy].map(([to, src]) => ({ to, src })), skipped };
}

/** 記下「這篇以網站為準」時兩邊的樣子 */
export function keepRecord(name, { vaultBlog, siteBlog }) {
  const read = (dir) => { try { return fs.readFileSync(path.join(dir, name), "utf8"); } catch { return null; } };
  const v = read(vaultBlog), s = read(siteBlog);
  if (s === null) throw new Error(`網站上沒有這篇：${name}`);
  return { vault: v === null ? "" : hash(statusOf(v).says + normal(v)), site: hash(normal(s)) };
}

/** 寫檔，回傳「還原」的函式 */
export function apply({ write, copy }, { siteBlog, siteImages }) {
  const undo = [];
  const put = (file, data) => {
    const before = fs.existsSync(file) ? fs.readFileSync(file) : null;
    undo.unshift(() => (before ? fs.writeFileSync(file, before) : fs.rmSync(file, { force: true })));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };
  const restore = () => undo.splice(0).forEach((f) => f());
  try {
    for (const { to, src } of copy) put(path.join(siteImages, to), fs.readFileSync(src));
    for (const { name, text } of write) put(path.join(siteBlog, name), text);
  } catch (err) { restore(); throw err; }
  return restore;
}

// ───────────────────────── 指令 ─────────────────────────

const dirs = {
  vaultBlog: path.join(VAULT_DIR, "創作", "Blog"), vaultImages: path.join(VAULT_DIR, "圖片"),
  siteBlog: path.join(ROOT, "content", "blog"), siteImages: path.join(ROOT, "public", "images"),
};
const KEPT = "content/blog-sync.json";
const MINE = /^(content\/blog\/[^/]+\.md|content\/blog-sync\.json|public\/images\/[^/]+)$/;
const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };
const git = (...args) => execFileSync("git", ["-c", "core.quotepath=false", ...args], { cwd: ROOT, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 }).trim();
const lines = (s) => s.split("\n").filter(Boolean);
class Stop extends Error {}

function parseArgs(argv) {
  const o = { mode: "look", useVault: [], keepSite: [], dropImages: false, dryRun: false };
  const file = (n) => (n.endsWith(".md") ? n : `${n}.md`);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--write" || a === "--publish") o.mode = a.slice(2);
    else if (a === "--dry-run") o.dryRun = true;
    else if (a === "--drop-images") o.dropImages = true;
    else if (a === "--use-vault" && argv[i + 1]) o.useVault.push(file(argv[++i]));
    else if (a === "--keep-site" && argv[i + 1]) o.keepSite.push(file(argv[++i]));
    else throw new Stop(`看不懂的參數：${a}`);
  }
  return o;
}

/** 上線前先確認 git 的狀況，免得蓋掉別人剛推的，或把別的東西一起推出去 */
function checkGit() {
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") throw new Stop("這個資料夾現在不在 main 分支，沒有上線。");
  const staged = lines(git("diff", "--cached", "--name-only"));
  if (staged.length) throw new Stop(`git 裡有其他準備提交的東西，先處理完：\n   ${staged.join("\n   ")}`);
  git("fetch", "origin", "main");
  if (git("rev-list", "--count", "HEAD..origin/main") !== "0") throw new Stop("網站上有比這台電腦新的版本，請先 git pull。");
  const others = lines(git("log", "--name-only", "--pretty=format:", "origin/main..HEAD")).filter((f) => !MINE.test(f));
  if (others.length) throw new Stop(`有還沒上線的其他修改，不會順便推出去：\n   ${[...new Set(others)].join("\n   ")}`);
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(dirs.vaultBlog)) throw new Stop("找不到筆記庫的文章資料夾。");
  if (o.mode === "publish" && !o.dryRun) checkGit();

  const keptFile = path.join(ROOT, KEPT);
  const keptBefore = fs.existsSync(keptFile) ? fs.readFileSync(keptFile, "utf8") : null;
  const kept = keptBefore ? JSON.parse(keptBefore) : {};
  for (const name of o.keepSite) kept[name] = keepRecord(name, dirs);

  const p = plan({ ...dirs, kept, useVault: o.useVault, dropImages: o.dropImages, onKept: (name) => console.log(`保留線上版本：〈${name.slice(0, -3)}〉`) });
  const loud = p.skipped.filter((s) => !/^draft$/i.test(s.says)), drafts = p.skipped.length - loud.length;
  if (drafts) console.log(`草稿 ${drafts} 篇，沒有動。`);
  for (const s of loud) console.log(`沒有發：〈${s.name.slice(0, -3)}〉，狀態是「${s.says}」。`);

  if (p.stops.length) {
    console.log(`\n✋ 停下來了，什麼都沒改。有 ${p.stops.length} 篇要先決定：\n`);
    p.stops.forEach((s, i) => console.log(`  ${i + 1}. 〈${s.name.slice(0, -3)}〉\n     ${s.why}\n`));
    if (p.write.length) console.log(`另外 ${p.write.length} 篇沒問題，等上面決定完再一起：${p.write.map((w) => `〈${w.name.slice(0, -3)}〉`).join("")}\n`);
    console.log("每一篇選一邊：以筆記庫為準加 --use-vault \"檔名\"；以網站為準加 --keep-site \"檔名\"。");
    process.exitCode = 2;
    return;
  }

  const names = p.write.map((w) => `〈${w.name.slice(0, -3)}〉`).join("");
  if (p.write.length) console.log(`${p.write.map((w) => `${w.isNew ? "新增" : "更新"}：〈${w.name.slice(0, -3)}〉`).join("\n")}${p.copy.length ? `\n一起帶的圖：${p.copy.length} 張` : ""}`);
  if (!p.write.length && !o.keepSite.length) { console.log("沒有要上線的文章。"); if (o.mode !== "publish" || o.dryRun || git("rev-list", "--count", "origin/main..HEAD") === "0") return; }
  if (o.mode === "look") { console.log("\n只是看看，沒有改任何檔案。"); return; }

  let restore = apply(p, dirs);
  if (o.keepSite.length) {
    const undoPosts = restore;
    fs.writeFileSync(keptFile, `${JSON.stringify(kept, null, 2)}\n`);
    restore = () => { undoPosts(); if (keptBefore === null) fs.rmSync(keptFile, { force: true }); else fs.writeFileSync(keptFile, keptBefore); };
  }
  if (o.mode === "write") { console.log("\n寫好了，還沒上線。"); return; }

  try {
    console.log("建置中…");
    const r = spawnSync("npm run build", { cwd: ROOT, env, shell: true, encoding: "utf8", timeout: 600000, maxBuffer: 64e6 });
    if (r.status !== 0) throw new Stop(`建置沒有過，沒有上線，檔案已還原。\n${`${r.stdout}\n${r.stderr}`.trim().split("\n").slice(-20).join("\n")}`);
    if (o.dryRun) { restore(); console.log("試跑：建置通過，檔案已還原，沒有提交也沒有上線。"); return; }
    const files = [...p.write.map((w) => `content/blog/${w.name}`), ...p.copy.map((c) => `public/images/${c.to}`), ...(o.keepSite.length ? [KEPT] : [])];
    if (files.length) {
      git("add", "--", ...files);
      if (git("diff", "--cached", "--name-only")) git("commit", "-m", names ? `文章上線：${names}` : "記下以網站為準的文章", "--", ...files);
    }
  } catch (err) {
    restore();
    if (!o.dryRun) spawnSync("git", ["reset", "-q"], { cwd: ROOT, env });
    throw err;
  }
  try { git("push", "origin", "main"); } catch (err) { throw new Stop(`已經提交，但推不上去，網站還沒變。之後再跑一次就會補推。\n${(err.stderr || err.message).toString().trim()}`); }
  console.log("推上去了，大約 2 分鐘後在 https://judyxi.github.io/blog 看得到。");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (err) {
    console.error(`\n沒有上線：${err instanceof Stop ? err.message : err.stack}`);
    process.exitCode = 1;
  }
}
