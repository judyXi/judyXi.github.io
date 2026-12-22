// 文章同步的安全規則：node --test scripts/sync-posts.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { apply, imagesIn, keepRecord, normal, plan, statusOf } from "./sync-posts.mjs";

const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const post = (body, status = "blog_status: published", extra = "") => `---\ntitle: 測試\ndate: 2026-01-01\n${status ? `${status}\n` : ""}${extra}---\n${body}\n`;

function world({ vault = {}, site = {}, vaultImages = {}, siteImages = {} }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sync-posts-"));
  made.push(root);
  const dirs = {};
  for (const [key, files] of Object.entries({ vaultBlog: vault, vaultImages, siteBlog: site, siteImages })) {
    dirs[key] = path.join(root, key);
    fs.mkdirSync(dirs[key]);
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dirs[key], name), text);
  }
  const snapshot = () => JSON.stringify(["siteBlog", "siteImages"].map((k) => fs.readdirSync(dirs[k]).sort().map((f) => [f, fs.readFileSync(path.join(dirs[k], f), "utf8")])));
  return { dirs, snapshot };
}
const stopNames = (p) => p.stops.map((s) => s.name);

test("只有 published 會發：草稿、作廢、沒寫、看不懂的都不發", () => {
  const says = { "a.md": "blog_status: draft", "b.md": "blog_status: 作廢（說不要）", "c.md": "", "d.md": "blog_status: publish", "e.md": "blog_status: published\nstatus: draft", "f.md": "blog_status:" };
  const { dirs } = world({ vault: Object.fromEntries(Object.entries(says).map(([f, s]) => [f, post("內文", s)]).concat([["ok.md", post("內文", "blog_status: published # 可以發")]])) });
  const p = plan(dirs);
  assert.deepEqual(p.write.map((w) => w.name), ["ok.md"]);
  assert.deepEqual(p.skipped.map((s) => s.name), Object.keys(says));
  assert.deepEqual(p.stops, []);
  assert.equal(statusOf("沒有開頭資料的檔案").ok, false);
});

test("內文裡提到 blog_status 不算狀態", () => {
  assert.equal(statusOf(post("blog_status: published", "blog_status: draft")).ok, false);
  assert.equal(statusOf(post("blog_status: draft")).ok, true);
});

test("兩邊字不一樣就停，連沒問題的新文章也先不寫", () => {
  const { dirs, snapshot } = world({ vault: { "a.md": post("筆記庫的字"), "new.md": post("新文章") }, site: { "a.md": post("網站上比較新的字") } });
  const before = snapshot(), p = plan(dirs);
  assert.deepEqual(stopNames(p), ["a.md"]);
  assert.match(p.stops[0].why, /筆記庫的字[\s\S]*網站上比較新/);
  assert.equal(snapshot(), before);
});

test("只差換行、空白行、不公開區塊、記帳欄位，不算不一樣", () => {
  const { dirs } = world({
    vault: { "a.md": post("第一段  \n\n\n第二段\n<!-- blog-private-start -->\n秘密\n<!-- blog-private-end -->", "blog_status: published", "blog_url: https://example.org\n") },
    site: { "a.md": post("第一段\n\n第二段").replace(/\n/g, "\r\n") },
  });
  assert.deepEqual(plan(dirs), { stops: [], write: [], copy: [], skipped: [] });
  assert.notEqual(normal(post("第一段")), normal(post("第一段。")));
});

test("不公開區塊不會寫到網站", () => {
  const { dirs } = world({ vault: { "a.md": post("公開\n<!-- blog-private-start -->\n秘密\n<!-- blog-private-end -->\n結尾") } });
  apply(plan(dirs), dirs);
  const text = fs.readFileSync(path.join(dirs.siteBlog, "a.md"), "utf8");
  assert.ok(text.includes("公開") && text.includes("結尾") && !text.includes("秘密"));
});

test("以筆記庫為準時，會弄丟圖就停；說好了才拿掉", () => {
  const { dirs } = world({ vault: { "a.md": post("字") }, site: { "a.md": post("字\n![圖](/images/cover.webp)") }, siteImages: { "cover.webp": "x" } });
  assert.match(plan(dirs).stops[0].why, /只有網站有的圖：cover\.webp/);
  assert.match(plan({ ...dirs, useVault: ["a.md"] }).stops[0].why, /會不見：cover\.webp/);
  assert.deepEqual(plan({ ...dirs, useVault: ["a.md"], dropImages: true }).write.map((w) => w.name), ["a.md"]);
});

test("以網站為準：記下來就不再問，任何一邊再改又會問", () => {
  const { dirs } = world({ vault: { "a.md": post("舊的字") }, site: { "a.md": post("新的字") } });
  const kept = { "a.md": keepRecord("a.md", dirs) };
  assert.deepEqual(plan({ ...dirs, kept }), { stops: [], write: [], copy: [], skipped: [] });
  fs.writeFileSync(path.join(dirs.vaultBlog, "a.md"), post("又改了"));
  assert.deepEqual(stopNames(plan({ ...dirs, kept })), ["a.md"]);
  fs.writeFileSync(path.join(dirs.vaultBlog, "a.md"), post("舊的字"));
  fs.writeFileSync(path.join(dirs.siteBlog, "a.md"), post("網站又改了"));
  assert.deepEqual(stopNames(plan({ ...dirs, kept })), ["a.md"]);
});

test("網站上還在、筆記庫卻寫作廢或不見了，都停下來，不會自己刪", () => {
  const { dirs, snapshot } = world({ vault: { "a.md": post("字", "blog_status: 作廢") }, site: { "a.md": post("字"), "gone.md": post("字") } });
  const before = snapshot(), p = plan(dirs);
  assert.deepEqual(stopNames(p), ["a.md", "gone.md"]);
  assert.equal(snapshot(), before);
  const kept = Object.fromEntries(["a.md", "gone.md"].map((n) => [n, keepRecord(n, dirs)]));
  assert.deepEqual(plan({ ...dirs, kept }).stops, []);
});

test("圖：缺圖要停、同名不同圖要停、正常的會帶過去", () => {
  const { dirs } = world({
    vault: { "ok.md": post("![[My Pic.PNG|300]]"), "missing.md": post("![[沒有這張.png]]"), "clash.md": post("![[same.png]]"), "link.md": post("![x](/images/none.webp)") },
    vaultImages: { "My Pic.PNG": "1", "same.png": "筆記庫" }, siteImages: { "same.png": "網站" },
  });
  const p = plan(dirs);
  assert.deepEqual(stopNames(p).sort(), ["clash.md", "link.md", "missing.md"]);
  assert.deepEqual(p.copy.map((c) => c.to), ["my-pic.png"]);
  assert.deepEqual(imagesIn("<!-- blog-private-start -->![[秘密.png]]<!-- blog-private-end -->"), []);
});

test("檔名打錯會說，不會當作沒事", () => {
  const { dirs } = world({ vault: { "a.md": post("字") }, site: { "a.md": post("字") } });
  assert.deepEqual(stopNames(plan({ ...dirs, useVault: ["打錯.md"] })), ["打錯.md"]);
  assert.throws(() => keepRecord("打錯.md", dirs), /網站上沒有這篇/);
});

test("還原：寫到一半失敗或之後反悔，網站檔案回到原樣", () => {
  const { dirs, snapshot } = world({ vault: { "a.md": post("筆記庫"), "b.md": post("新的 ![[p.png]]") }, site: { "a.md": post("網站") }, vaultImages: { "p.png": "圖" } });
  const before = snapshot(), p = plan({ ...dirs, useVault: ["a.md"] });
  const restore = apply(p, dirs);
  assert.notEqual(snapshot(), before);
  restore();
  assert.equal(snapshot(), before);
  assert.throws(() => apply({ write: p.write, copy: [...p.copy, { to: "x.png", src: path.join(dirs.vaultImages, "不存在.png") }] }, dirs));
  assert.equal(snapshot(), before);
});
