// 檢查整個網站做出來的樣子。先 npm run build，再 npm test（需要 Node 22.18 以上）。
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { TOOLS, cardImage, isFun, isNew, moreTools, toolForPost, toolGroups } from "../lib/tools.ts";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "out");
const SITE = "https://judyxi.github.io";
const read = (f) => fs.readFileSync(path.join(OUT, f), "utf8");
const isFile = (f) => fs.existsSync(f) && fs.statSync(f).isFile();
/** 網址對不對得到檔案，規則跟 GitHub Pages 一樣 */
const exists = (url) => {
  const p = path.join(OUT, decodeURIComponent(url.split(/[?#]/)[0]));
  return [p, `${p.replace(/[\\/]$/, "")}.html`, path.join(p, "index.html")].some(isFile);
};
const plain = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attr = (html, re) => { const m = html.match(re); return m ? plain(m[1]) : null; };
const meta = (html, name) => attr(html, new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`));
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap((m) => { const d = JSON.parse(m[1]); return d["@graph"] ?? [d]; });

const walk = (d = "") => fs.readdirSync(path.join(OUT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}${e.name}/`) : [d + e.name]));
const files = walk();
// 整站每一頁。直接放在 public 的單頁（示範、跳轉頁）不是網站的一部分，404 另外測
const pages = files.filter((f) => f.endsWith(".html") && !/^(demos\/|_not-found|404)/.test(f) && !isFile(path.join(ROOT, "public", f)))
  .map((f) => ({ u: f === "index.html" ? "/" : `/${f.slice(0, -5)}`, html: read(f) }));
const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => plain(m[1]).slice(SITE.length));
const posts = pages.filter((p) => p.u.startsWith("/blog/"));

test("每一頁都有標題、說明、分享圖和正確的網址", () => {
  assert.ok(pages.length >= urls.length, `只有 ${pages.length} 頁`);
  const titles = new Map();
  for (const { u, html } of pages) {
    const title = attr(html, /<title>([^<]*)<\/title>/);
    assert.ok(title, `${u} 沒有標題`);
    assert.ok(!titles.has(title), `${u} 和 ${titles.get(title)} 標題一樣：${title}`);
    titles.set(title, u);
    assert.ok((meta(html, "description") ?? "").length >= 10, `${u} 沒有說明`);
    const image = meta(html, "og:image");
    assert.ok(image?.startsWith(`${SITE}/`) && exists(image.slice(SITE.length)), `${u} 的分享圖不見了：${image}`);
    assert.equal(meta(html, "twitter:card"), "summary_large_image", u);
    const canonical = attr(html, /<link rel="canonical" href="([^"]*)"/);
    if (canonical) assert.equal(decodeURIComponent(canonical.replace(/\/$/, "")), decodeURIComponent((SITE + u).replace(/\/$/, "")), u);
  }
});

test("站內連結和圖片都找得到", () => {
  const bad = new Set();
  for (const { u, html } of [...pages, { u: "/404", html: read("404.html") }])
    for (const m of html.matchAll(/(?:href|src)="(\/(?!\/)[^"]*)"/g)) if (!exists(plain(m[1]))) bad.add(`${u} → ${plain(m[1])}`);
  assert.deepEqual([...bad], []);
});

test("文章：搜尋引擎看得懂、讀完有下一篇、有分享按鈕", () => {
  for (const { u, html } of posts) {
    const data = ld(html), post = data.find((d) => d["@type"] === "BlogPosting");
    assert.ok(post?.headline && post.datePublished && post.image, `${u} 缺文章資料`);
    assert.ok(data.some((d) => d["@type"] === "BreadcrumbList"), `${u} 缺路徑資料`);
    const tail = html.slice(html.indexOf("接著看"));
    assert.ok(new Set([...tail.matchAll(/href="(\/blog\/[^"#]+)"/g)].map((m) => m[1])).size >= Math.min(3, posts.length - 1), `${u} 接著看不到 3 篇`);
    assert.ok(html.includes("傳給朋友"), `${u} 沒有分享按鈕`);
  }
});

test("文章圖片只載輕的那份，第一張以外都等捲到才載", () => {
  for (const { u, html } of posts) {
    const imgs = [...html.matchAll(/<figure class="obsidian-image"><img ([^>]*)>/g)].map((m) => m[1]);
    imgs.forEach((a, i) => {
      assert.match(a, i ? /loading="lazy"/ : /loading="eager"/, `${u} 第 ${i + 1} 張`);
      if (/src="\/images\//.test(a)) assert.match(a, /src="\/images\/_light\//, `${u} 第 ${i + 1} 張`);
    });
  }
});

test("工具小卡用小圖，不拿分享用的大圖；三種大小都在", () => {
  let cards = 0;
  for (const { u, html } of [...pages, { u: "/404", html: read("404.html") }])
    for (const [, a] of html.matchAll(/<span class="tool-item-pic"><img ([^>]*)>/g)) {
      const files = [attr(a, /src="([^"]*)"/), ...(attr(a, /srcSet="([^"]*)"/i) ?? "").split(",").map((s) => s.trim().split(" ")[0])];
      assert.equal(files.length, 4, `${u}：${a}`);
      for (const f of files) assert.ok(f.startsWith("/images/_light/cards/") && exists(f), `${u}：${f}`);
      cards++;
    }
  assert.ok(cards >= TOOLS.length * 2, `只看到 ${cards} 張小卡`);
  for (const t of TOOLS) {
    const sizes = cardImage(t.image.src).srcSet.split(", ").map((s) => fs.statSync(path.join(OUT, s.split(" ")[0])).size);
    assert.ok(sizes[0] < 35_000 && sizes[1] < 60_000 && sizes[2] < 110_000, `${t.name} 的小卡圖太大：${sizes}`);
  }
});

test("換頁用的資料裡沒有偷偷預載別頁的圖", () => {
  assert.deepEqual(files.filter((f) => f.endsWith(".txt") && /:HL\["[^"]+\.(?:png|jpe?g|webp)","image"/.test(read(f))), []);
});

test("閱讀挑戰：開關關著時整站沒有它，打開時都在", () => {
  const { show } = JSON.parse(fs.readFileSync(path.join(ROOT, "lib", "bradbury-switch.json"), "utf8"));
  if (show) return assert.ok(exists("/bradbury") && urls.includes("/bradbury") && read("index.html").includes('href="/bradbury"'));
  assert.deepEqual(files.filter((f) => /^bradbury[./]/.test(f)), []);
  assert.deepEqual(files.filter((f) => /\.(html|txt|xml)$/.test(f) && /href="\/bradbury|"\/bradbury|閱讀挑戰/.test(read(f))), []);
});

test("網站地圖列的每一頁都打得開，每篇文章都有列", () => {
  assert.deepEqual(urls.filter((u) => !exists(u)), []);
  assert.deepEqual(posts.map((p) => p.u).filter((u) => !urls.map(decodeURIComponent).includes(u)), []);
});

test("RSS 讀得到每一篇", () => {
  const feed = read("feed.xml");
  const items = [...feed.matchAll(/<item>.*?<link>([^<]+)<\/link>.*?<\/item>/gs)].map((m) => plain(m[1]).slice(SITE.length));
  assert.equal(items.length, Math.min(posts.length, 20));
  items.forEach((u) => assert.ok(exists(u), u));
  assert.doesNotMatch(feed, /&(?!(?:#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos);)/i);
});

test("找不到頁面是中文的，回得了首頁", () => {
  const html = read("404.html");
  for (const s of ["找不到這一頁", 'href="/"', "回首頁", 'href="/tools"', 'href="/blog"']) assert.ok(html.includes(s), s);
  assert.doesNotMatch(html, /This page could not be found/);
});

test("工具總頁：每個工具都在，分組不漏不重複", () => {
  const html = read("tools.html");
  for (const t of TOOLS) {
    assert.ok(html.includes(`href="${t.href}"`), t.name);
    assert.ok(exists(t.href) && exists(t.image.src), `${t.name} 的頁面或圖不見了`);
  }
  const fake = Array.from({ length: 16 }, (_, i) => ({ ...TOOLS[0], href: `/t${i}`, tag: i % 3 ? "免費工具" : "小遊戲" }));
  const groups = toolGroups(fake);
  assert.deepEqual(groups.map((g) => g.id), ["fun", "useful"]);
  assert.deepEqual(groups.flatMap((g) => g.tools.map((t) => t.href)).sort(), fake.map((t) => t.href).sort());
  assert.ok(groups[0].tools.every(isFun) && !groups[1].tools.some(isFun));
  assert.equal(toolGroups(fake.slice(0, 4)).length, 1, "工具還很少時不分組");
});

test("首頁和網站地圖：每個工具都點得到，舊的也在", () => {
  const home = read("index.html");
  for (const t of TOOLS) {
    assert.ok(home.includes(`href="${t.href}"`), `首頁找不到 ${t.name}`);
    assert.ok(urls.includes(t.href), `網站地圖沒有 ${t.name}`);
  }
});

test("再逛逛：不會推薦自己，而且每個工具都有人連過去", () => {
  const fake = Array.from({ length: 16 }, (_, i) => ({ ...TOOLS[0], href: `/t${i}`, tag: i % 3 ? "免費工具" : "小遊戲" }));
  const seen = new Set();
  for (const t of fake) {
    const more = moreTools(t.href, 3, fake).map((x) => x.href);
    assert.equal(new Set(more).size, 3);
    assert.ok(!more.includes(t.href));
    more.forEach((h) => seen.add(h));
  }
  assert.equal(seen.size, fake.length);
});

test("「新」只掛 14 天；文章配得到相關的工具", () => {
  const t = { ...TOOLS[0], added: "2026-01-01" };
  assert.ok(isNew(t, Date.parse("2026-01-14T12:00:00+08:00")));
  assert.ok(!isNew(t, Date.parse("2026-01-15T00:00:01+08:00")));
  assert.ok(!isNew({ ...t, added: undefined }));
  assert.ok(toolForPost(["不存在的標籤"])?.tool);
  assert.equal(toolForPost(["x"], []), null);
});

test("外面的字型不回應時，每一頁都先看得到字（示範和 404 也算）", () => {
  const outside = /^(https?:)?\/\//;
  for (const f of files.filter((x) => x.endsWith(".html"))) {
    // 關掉 JavaScript 的人才會走 noscript
    const html = read(f).replace(/<noscript>.*?<\/noscript>/gs, "");
    for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) {
      if (!/\brel="[^"]*\bstylesheet\b/.test(tag) || !outside.test(attr(tag, /\bhref="([^"]*)"/) ?? "")) continue;
      // 列印用的樣式瀏覽器不會等，載好再換成全部
      assert.match(tag, /\bmedia="print"/, `${f}：這份外面的樣式會擋住整頁 ${tag}`);
    }
    for (const [css] of html.matchAll(/<style\b.*?<\/style>/gs)) assert.doesNotMatch(css, /@import\s+(url\()?["']?(https?:)?\/\//, `${f}：@import 外面的樣式會擋住整頁`);
  }
  assert.match(read("demos/shop-site/index.html"), /addEventListener\('DOMContentLoaded', syncBar\)/, "示範商店：內容讀完就要排好頁首和按鈕，等整頁載完才排的話，字型沒回應時會疊在一起");
  for (const { u, html } of pages) assert.match(html, /l\.media="print";l\.onload=\(\)=>\{l\.media="all"\};l\.href="https:\/\/fonts\.googleapis\.com/, `${u} 的字型要載好才套用`);
});

test("示範網站：勾選框排得回一行，重點卡片不會撐破畫面", () => {
  assert.match(read("demos/shop-site/index.html"), /\.fld \.chips input\{width:18px/);
  assert.match(read("demos/ai-workflow/index.html"), /\.ex\{min-width:0/);
});
