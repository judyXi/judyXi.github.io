// 用真的瀏覽器玩「你的 2026 中了幾格？」，專門做一些搗蛋的事。
// 先 npm run build、node scripts/preview.mjs 4364，再：
//   PLAYWRIGHT=某個資料夾/node_modules/playwright/index.mjs node scripts/bingo-e2e.mjs
// 換瀏覽器：BROWSER=webkit（跟 iPhone 同一套核心）或 firefox，預設 chromium
// 只跑幾項：node scripts/bingo-e2e.mjs center long
// 存下來的圖和截圖放在 OUT 指定的資料夾
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import "./bingo-ts.mjs";

const { DECKS } = await import("../app/bingo/decks.ts");
const { encode } = await import("../app/bingo/rules.ts");
const { THEMES } = await import("../app/bingo/art.ts");
const pw = await import(process.env.PLAYWRIGHT ?? "playwright");
const NAME = process.env.BROWSER ?? "chromium";
const SITE = process.env.SITE ?? "http://127.0.0.1:4364";
const URL_ = `${SITE}/bingo`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "bingo-shots");
const KEY = "bingo:v1";
const UA = {
  lineIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.12.0",
  lineAndroid: "Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Line/15.12.0/IAB",
  threads: "Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Barcelona 390.0.0.0 Android",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1",
};
fs.mkdirSync(OUT, { recursive: true });
// 測試不能真的出聲：旁邊可能有人在睡覺。Windows 版 WebKit 本來就沒有聲音
const browser = await pw[NAME].launch({ chromium: { args: ["--mute-audio"] }, firefox: { firefoxUserPrefs: { "media.volume_scale": "0" } } }[NAME] ?? {});
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// ── 小工具 ─────────────────────────────────────────────
/** 不看網站的程式，自己再算一次連線 */
function linesBy(on) {
  let n = 0;
  const all = (f) => [0, 1, 2, 3, 4].every((k) => on.has(f(k)));
  for (let r = 0; r < 5; r++) n += all((k) => r * 5 + k) + all((k) => k * 5 + r);
  return n + all((k) => k * 6) + all((k) => 4 + k * 4);
}
const sayTally = (on) => (on.size === 0 ? "還沒蓋章" : on.size === 25 ? "全中" : linesBy(on) ? `中 ${on.size} 格，連 ${linesBy(on)} 條線` : `中 ${on.size} 格`);

async function open({ w = 390, h = 664, ua, url = URL_, init, before, until = "load", ...more } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, locale: "zh-TW", hasTouch: true, ...(NAME === "firefox" ? {} : { isMobile: w < 900 }), ...(ua ? { userAgent: ua } : {}), acceptDownloads: true, ...more });
  const p = await c.newPage();
  p.setDefaultTimeout(12000);
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_INTERNET|ERR_FAILED|Cross-Origin Request Blocked|downloadable font/.test(m.text()) && p.errors.push(m.text()));
  await p.addInitScript(() => {
    window.__images = [];
    window.__moved = -1000;
    let was = "";
    new MutationObserver(() => {
      const now = document.querySelector(".bn-result") ? "result" : document.querySelector("dialog") ? "edit" : "play";
      if (was && now !== was) window.__moved = performance.now();
      was = now;
    }).observe(document, { childList: true, subtree: true });
    window.addEventListener("bingo:image", (e) => window.__images.push(e.detail));
  });
  if (init) await p.addInitScript(init);
  if (before) await before(p, c);
  await p.goto(url, { waitUntil: until });
  await ready(p);
  return p;
}
const ready = (p) => p.waitForFunction(() => document.querySelector(".bn-tabs button:not([disabled]), .bn-preview"));
/** 剛換畫面的 0.35 秒內，網頁故意不收點擊（防連點）。像人一樣等它一下再按 */
const settle = (p) => p.waitForFunction(() => performance.now() - window.__moved > 400);
const hit = async (what, o) => { await settle(what.page()); await what.tap(o); };
const cell = (p, i) => p.locator(".bn-cell").nth(i);
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const said = (p) => p.locator(".bn-say p").innerText();
const tally = (p) => p.locator(".bn-tally").innerText();
const tap = async (p, ...cells) => { for (const i of cells) await hit(cell(p, i)); };
const toDeck = async (p, name) => { await hit(btn(p, name)); await p.waitForFunction((n) => document.querySelector('.bn-tabs [aria-pressed="true"]')?.textContent === n, name); };
const onScreen = (p) => p.evaluate(() => [...document.querySelectorAll(".bn-cell")].flatMap((b, i) => (b.getAttribute("aria-pressed") === "true" ? [i] : [])));
const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const result = async (p) => {
  await hit(p.locator(".bn-go .bn-btn"));
  await p.waitForSelector(".bn-result");
};
const image = (p, format) => p.waitForFunction((f) => window.__images.findLast((x) => x.format === f), format).then((h) => h.jsonValue());
const pixels = async (file) => {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, at: (x, y) => [...data.subarray((Math.round(y) * info.width + Math.round(x)) * 3, (Math.round(y) * info.width + Math.round(x)) * 3 + 3)] };
};
const near = (a, hex, d = 10) => [1, 3, 5].every((k, i) => Math.abs(parseInt(hex.slice(k, k + 2), 16) - a[i]) <= d);
/** 存檔按鈕真的按下去，打開存下來的檔案檢查 */
async function download(p, format, name) {
  await hit(p.locator(".bn-sizes button").nth(format === "story" ? 0 : 1));
  const [d] = await Promise.all([p.waitForEvent("download"), hit(p.locator(".bn-do a.bn-btn").first())]);
  assert.equal(d.suggestedFilename(), format === "story" ? "我的2026賓果-限動.png" : "我的2026賓果-貼文.png");
  const file = path.join(OUT, `${name}-${format}.png`);
  await d.saveAs(file);
  return file;
}
/** 圖裡每一格有沒有蓋章、連線在不在、字有沒有跑出去 */
async function checkImage(file, format, report, deck, on) {
  const img = await pixels(file);
  assert.deepEqual([img.w, img.h], format === "story" ? [1080, 1920] : [1080, 1350]);
  const wrong = [];
  for (const k of report.cells) {
    // 格子右上角內側：章和字都碰不到，只有斜線會經過
    const spots = [[0.05, 0.3], [0.95, 0.3], [0.05, 0.7], [0.95, 0.7]].map(([a, b]) => img.at(k.x + k.w * a, k.y + k.h * b));
    const tinted = spots.filter((s) => near(s, THEMES[deck].tint)).length;
    if (on.has(k.i) !== tinted >= 2) wrong.push(k.i);
    assert.ok(k.widest <= k.w - 8 && k.height <= k.h - 4, `第 ${k.i} 格的字超出格子`);
    assert.ok(k.px >= 22, `第 ${k.i} 格的字只有 ${k.px}px`);
  }
  assert.deepEqual(wrong, [], `${format} 圖上的章跟畫面不一樣`);
  assert.ok(report.bottom <= report.limit - 6, "評語壓到下面那條");
  if (format === "story") {
    assert.ok(report.cells[0]?.y >= 250, "限動上面 250 是介面的位置");
    assert.ok(250 + 1330 <= 1920 - 340, "限動下面 340 是回覆的位置");
  }
  // 連線的螢光筆：在兩格交界的地方看得到黃色
  const line = (cells) => {
    const a = report.cells.find((k) => k.i === cells[1]);
    const b = report.cells.find((k) => k.i === cells[2]);
    const [x, y] = [(a.x + b.x + a.w) / 2, (a.y + b.y + a.h) / 2];
    for (let d = -9; d <= 9; d += 3) for (const [dx, dy] of [[d, 0], [0, d], [d, -d], [d, d]]) if (near(img.at(x + dx, y + dy), "#FFD23F", 24)) return true;
    return false;
  };
  const all = [];
  for (let r = 0; r < 5; r++) all.push([0, 1, 2, 3, 4].map((k) => r * 5 + k), [0, 1, 2, 3, 4].map((k) => k * 5 + r));
  all.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  if (report.cells.length === 25) for (const l of all) assert.equal(line(l), l.every((i) => on.has(i)), `${format} 圖上第 ${l} 這條線不對`);
}
async function noSideScroll(p, what) {
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 0, `${what}：左右多了 ${over}px`);
}
const rng = (n) => () => ((n = (n * 9301 + 49297) % 233280), n / 233280);

// ── 測試 ───────────────────────────────────────────────
const T = {
  async stamp() {
    const p = await open();
    const rand = rng(11);
    for (const name of ["上班", "養貓", "台灣日常"]) {
      await toDeck(p, name);
      const on = new Set();
      const seq = [...Array.from({ length: 25 }, (_, i) => i), ...Array.from({ length: 45 }, () => Math.floor(rand() * 25))];
      for (const i of seq) {
        await cell(p, i).dispatchEvent("click");
        if (on.has(i)) on.delete(i);
        else on.add(i);
        assert.equal(await tally(p), sayTally(on), `${name} 點了第 ${i} 格`);
        assert.equal(await p.locator(".bn-lines path").count(), linesBy(on), "畫面上的線");
      }
      assert.deepEqual(await onScreen(p), [...on].sort((a, b) => a - b));
    }
    return p;
  },
  async say() {
    // 每一格的字和貓講的話都對得上，收回後貓不會還在講那格
    const p = await open();
    for (const [name, d] of [["上班", "work"], ["養貓", "cat"], ["台灣日常", "taiwan"]]) {
      await toDeck(p, name);
      for (let i = 0; i < 25; i++) {
        await cell(p, i).dispatchEvent("click");
        assert.ok((await said(p)).includes(DECKS[d].cells[i].say), `${name} 第 ${i} 格：${await said(p)}`);
        await cell(p, i).dispatchEvent("click");
        assert.ok(!(await said(p)).includes(DECKS[d].cells[i].say));
      }
      assert.equal(await tally(p), "還沒蓋章");
    }
    return p;
  },
  async center() {
    // 一定要測的那一題：中心格一次湊成四條，取消，改成帶表情符號的長句，馬上存兩種尺寸
    const p = await open();
    await toDeck(p, "台灣日常");
    const ring = [10, 11, 13, 14, 2, 7, 17, 22, 0, 6, 18, 24, 4, 8, 16, 20];
    await tap(p, ...ring);
    assert.equal(await tally(p), "中 16 格");
    assert.equal(await cell(p, 12).getAttribute("data-near"), "true", "差中間那格要提醒");
    await tap(p, 12);
    assert.equal(await tally(p), "中 17 格，連 4 條線");
    assert.match(await said(p), /一格連了 4 條！/);
    await p.waitForTimeout(250);
    await p.screenshot({ path: path.join(OUT, `center-${NAME}.png`) });
    await tap(p, 12);
    assert.equal(await tally(p), "中 16 格");
    assert.equal(await p.locator(".bn-lines path").count(), 0);
    await hit(btn(p, "改格子的字"));
    await tap(p, 12);
    const text = "🗑️垃圾車一響我拖鞋跑出人生最快的一百公尺🩴💨";
    await p.locator(".bn-editor textarea").fill(text);
    await hit(btn(p, "存好"));
    await p.waitForSelector(".bn-editor", { state: "detached" });
    await hit(btn(p, "改好了"));
    await tap(p, 12);
    assert.equal(await tally(p), "中 17 格，連 4 條線");
    await result(p);
    const on = new Set([...ring, 12]);
    for (const f of ["story", "post"]) {
      const file = await download(p, f, `center-${NAME}`);
      const r = await image(p, f);
      assert.ok(r.fonts, "字型沒載好");
      await checkImage(file, f, r, "taiwan", on);
    }
    assert.ok((await p.locator(".bn-sheet").innerText()).includes(text), "名場面要有自己寫的那格");
    assert.equal(await p.locator(".bn-list dt").count(), 4);
    // 回去收掉中間那格，回顧要跟著變成沒連線
    await hit(btn(p, "回去繼續蓋"));
    await p.waitForSelector(".bn-grid");
    await tap(p, 12);
    await result(p);
    assert.equal(await p.locator(".bn-list dt").count(), 0);
    assert.equal(await p.locator(".bn-title").innerText(), DECKS.taiwan.titles[1].name);
    on.delete(12);
    for (const f of ["post", "story"]) await checkImage(await download(p, f, `center-off-${NAME}`), f, await image(p, f), "taiwan", on);
    return p;
  },
  async images() {
    // 0 格、1 條、全滿，三套和自己寫的，兩種尺寸都存下來看
    const p = await open();
    for (const [name, d, cells] of [["上班", "work", []], ["養貓", "cat", [2, 7, 12, 17, 22, 5]], ["台灣日常", "taiwan", Array.from({ length: 25 }, (_, i) => i)]]) {
      await toDeck(p, name);
      for (const i of cells) await cell(p, i).dispatchEvent("click");
      const shown = await tally(p);
      await result(p);
      for (const f of ["story", "post"]) {
        const file = await download(p, f, `${d}-${cells.length}-${NAME}`);
        await checkImage(file, f, await image(p, f), d, new Set(cells));
      }
      const alt = await p.locator(".bn-preview img").getAttribute("alt");
      assert.ok(alt.includes(cells.length ? shown : "中 0 格"), alt);
      assert.ok((await p.locator(".bn-sheet").innerText()).length > 60, "沒連線也要有回顧");
      await p.goBack();
      await p.waitForSelector(".bn-grid");
    }
    return p;
  },
  async mash() {
    // 亂按三百下：什麼都按，包括上一頁
    const p = await open({ before: (q) => q.route("**/*", (r) => (r.request().isNavigationRequest() && !r.request().url().includes("/bingo") ? r.abort() : r.continue())) });
    const rand = rng(77);
    for (let n = 0; n < 300; n++) {
      if (rand() < 0.03) { await p.evaluate(() => history.state?.bingo && history.back()); continue; }
      await p.evaluate((r) => {
        const all = [...document.querySelectorAll("dialog[open] button, .bn button, .bn a[download]")].filter((b) => !b.disabled && b.offsetParent && (!document.querySelector("dialog[open]") || b.closest("dialog")));
        const b = all[Math.floor(r * all.length)];
        if (b && !/問朋友/.test(b.textContent)) b.click();
      }, rand());
      if (n % 12 === 0) await sleep(120);
    }
    await sleep(900);
    await p.reload();
    await ready(p);
    const s = await saved(p);
    for (const d of ["work", "cat", "taiwan", "mine"]) assert.ok(Number.isInteger(s.cards[d].marks));
    return p;
  },
  async twice() {
    // 連點：同一格快點兩下＝蓋了又收；「撕下來」連點三下只進去一次，也不會按到剛出現的按鈕
    const p = await open();
    await cell(p, 3).dblclick();
    assert.equal(await tally(p), "還沒蓋章");
    await tap(p, 0);
    const before = await p.evaluate(() => history.length);
    const b = await p.locator(".bn-go .bn-btn").boundingBox();
    // 記下每一下真正發生的時間：電腦太忙的時候，測試按得比人還慢，那就不算連點
    await p.evaluate(() => {
      window.__clicks = [];
      window.addEventListener("click", (e) => window.__clicks.push(e.timeStamp), true);
    });
    for (let i = 0; i < 14; i++) { await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(60); }
    await p.waitForSelector(".bn-result");
    assert.equal(await p.evaluate(() => history.length), before + 1);
    const [clicks, moved] = await p.evaluate(() => [window.__clicks, window.__moved]);
    const after = clicks.filter((t) => t > moved);
    const gap = Math.max(...after.map((t, k) => t - (k ? after[k - 1] : moved)));
    if (gap < 340) assert.equal(await p.locator(".bn-note").innerText(), "複製連結", `每下最多隔 ${Math.round(gap)} 毫秒，還是按到別的東西了`);
    else console.log(`　　 twice：電腦太忙，兩下之間隔了 ${Math.round(gap)} 毫秒，這次不算連點`);
    assert.ok(after.length > 0, "換畫面以後沒有再按到，沒測到東西");
    await p.goBack();
    await p.waitForSelector(".bn-grid");
    assert.deepEqual(await onScreen(p), [0]);
    return p;
  },
  async back() {
    const p = await open();
    await tap(p, 0, 1, 2, 3, 4);
    const start = await p.evaluate(() => history.length);
    for (let i = 0; i < 3; i++) {
      await result(p);
      await hit(btn(p, "回去繼續蓋"));
      await p.waitForSelector(".bn-grid");
    }
    assert.ok((await p.evaluate(() => history.length)) <= start + 1, "紀錄越疊越多");
    // 改字的視窗：上一頁關掉它，人還在這頁
    await hit(btn(p, "改格子的字"));
    await tap(p, 7);
    await p.waitForSelector("dialog[open]");
    await p.goBack();
    await p.waitForSelector("dialog", { state: "detached" });
    assert.equal(await p.locator(".bn-cell").count(), 25);
    await hit(btn(p, "改好了"));
    // 回顧頁重新整理還在回顧頁；上一頁回到格子
    await result(p);
    await p.reload();
    await p.waitForSelector(".bn-result .bn-preview img");
    await p.goBack();
    await p.waitForSelector(".bn-grid");
    assert.equal(await tally(p), "中 5 格，連 1 條線");
    // 視窗開著的時候重新整理：回到格子，不會卡住
    await hit(btn(p, "改格子的字"));
    await tap(p, 7);
    await p.waitForSelector("dialog[open]");
    await p.reload();
    await ready(p);
    assert.equal(await p.locator("dialog").count(), 0);
    await tap(p, 9);
    assert.equal(await tally(p), "中 6 格，連 1 條線");
    return p;
  },
  async sizes() {
    const p = await open();
    await tap(p, 0, 6, 12, 18, 24);
    const looks = [[320, 568], [360, 640], [375, 553], [390, 664], [430, 932], [568, 320], [640, 320], [667, 375], [740, 360], [844, 390], [932, 430], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]];
    for (const [w, h] of looks) {
      await p.setViewportSize({ width: w, height: h });
      await sleep(60);
      const what = `${w}×${h}`;
      await noSideScroll(p, what);
      const bad = await p.evaluate(() => {
        const out = [];
        for (const b of document.querySelectorAll(".bn-cell")) {
          const c = b.getBoundingClientRect();
          for (const l of b.querySelectorAll(".bn-text span")) {
            const r = l.getBoundingClientRect();
            if (r.left < c.left || r.right > c.right || r.top < c.top - 1 || r.bottom > c.bottom + 1) out.push(`字跑出格子：${l.textContent}`);
          }
        }
        for (const b of document.querySelectorAll(".bn button, .bn a")) {
          const r = b.getBoundingClientRect();
          if (r.width && !b.matches(".bn-back") && (r.width < 43.5 || r.height < 43.5)) out.push(`太小按不到：${b.textContent} ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
        // 超出去的會被裁掉，左右捲動看不出來，所以要一個一個量
        for (const b of document.querySelectorAll(".bn-tabs button, .bn-go > *, .bn-say p, .bn-tools button, .bn-head h1")) {
          const r = b.getBoundingClientRect();
          if (r.left < -0.5 || r.right > innerWidth + 0.5 || b.scrollWidth > b.clientWidth + 1) out.push(`被切掉：${b.textContent} ${Math.round(r.left)}–${Math.round(r.right)}`);
        }
        const bar = document.querySelector(".bn-bar").getBoundingClientRect();
        for (const b of document.querySelectorAll(".bn-go > *")) if (b.getBoundingClientRect().right > bar.right) out.push(`跑出下面那條：${b.textContent}`);
        const say = document.querySelector(".bn-say p");
        if (say.clientWidth < 8 * parseFloat(getComputedStyle(say).fontSize)) out.push(`貓的話一行放不到 8 個字：${say.clientWidth}px`);
        const size = parseFloat(getComputedStyle(document.querySelector(".bn-text")).fontSize);
        if (size < 10.5) out.push(`格子裡的字只有 ${size}px`);
        return out;
      });
      assert.deepEqual(bad, [], what);
      // 最後一排捲得出來，不會永遠被下面那條蓋住
      const free = await p.evaluate(() => {
        const c = document.querySelectorAll(".bn-cell")[24];
        c.scrollIntoView({ block: "center", behavior: "instant" });
        const r = c.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const ok = c.contains(hit);
        window.scrollTo({ top: 0, behavior: "instant" });
        return ok;
      });
      assert.ok(free, `${what}：右下角那格按不到`);
    }
    await p.setViewportSize({ width: 390, height: 664 });
    await result(p);
    await p.waitForSelector(".bn-preview img");
    for (const [w, h] of looks) {
      await p.setViewportSize({ width: w, height: h });
      await sleep(60);
      await noSideScroll(p, `回顧 ${w}×${h}`);
      for (const b of await p.locator(".bn-do .bn-btn").all()) {
        const r = await b.evaluate((x) => [x.scrollWidth - x.clientWidth, x.getBoundingClientRect().height]);
        assert.ok(r[0] <= 0 && r[1] >= 44, `回顧 ${w}×${h} 按鈕的字塞不下`);
      }
    }
    return p;
  },
  async words() {
    const p = await open({ w: 375, h: 553 });
    const field = p.locator(".bn-editor textarea");
    const done = () => p.waitForSelector("dialog", { state: "detached" });
    await hit(btn(p, "改格子的字"));
    // 太長：存不進去，會說多了幾個字
    await tap(p, 0);
    await field.fill("今年".repeat(40));
    assert.match(await p.locator(".bn-count").innerText(), /多了 56 個字/);
    await hit(btn(p, "存好"), { force: true });
    assert.equal(await p.locator("dialog[open]").count(), 1, "太長不能存");
    // 剛好 24 個表情符號
    await field.fill("👨‍👩‍👧‍👦".repeat(24));
    assert.match(await p.locator(".bn-count").innerText(), /24／24/);
    await hit(btn(p, "存好"));
    await done();
    assert.equal((await saved(p)).cards.work.edits[0], "👨‍👩‍👧‍👦".repeat(24));
    // 空白：現成的格子不能清空，會留在視窗裡
    await tap(p, 1);
    await field.fill("   \n \u200b ");
    await hit(btn(p, "存好"), { force: true });
    assert.equal(await p.locator("dialog[open]").count(), 1);
    await hit(btn(p, "換回原本的"));
    await hit(btn(p, "存好"));
    await done();
    assert.equal((await saved(p)).cards.work.edits[1], undefined);
    // 長得像程式的字、網址、一整串英文
    for (const [i, s] of [[2, `<img src=x onerror=a()>`], [3, "https://judyxi.github.io"], [4, "WWWWWWWWWWWWWWWWWWWWWWWW"], [5, "a|b\\\"'&amp;"]]) {
      await tap(p, i);
      await field.fill(s);
      await hit(btn(p, "存好"));
      await done();
      assert.equal(await cell(p, i).getAttribute("aria-label"), `改第 ${i + 1} 格：${s}`);
    }
    // 手機鍵盤的「完成」
    await tap(p, 6);
    await field.fill("今年學會煮飯");
    await field.press("Enter");
    await done();
    await hit(btn(p, "改好了"));
    await tap(p, 0, 1, 2, 3, 4);
    await p.screenshot({ path: path.join(OUT, `words-${NAME}.png`) });
    await result(p);
    for (const f of ["story", "post"]) {
      const r = await image(p, f);
      for (const k of r.cells) assert.ok(k.widest <= k.w && k.height <= k.h, `第 ${k.i} 格`);
      await download(p, f, `words-${NAME}`);
    }
    await p.reload();
    await p.waitForSelector(".bn-preview img");
    await p.goBack();
    await p.waitForSelector(".bn-grid");
    assert.equal(await cell(p, 6).getAttribute("aria-label"), "今年學會煮飯");
    // 改格子以後全部換回來，還能反悔
    await hit(btn(p, "改格子的字"));
    await hit(btn(p, "全部換回原本的"));
    assert.equal(await tally(p), "還沒蓋章");
    await hit(btn(p, "救回剛剛那張"));
    assert.equal(await tally(p), "中 5 格，連 1 條線");
    assert.equal((await saved(p)).cards.work.edits[6], "今年學會煮飯");
    return p;
  },
  async mine() {
    const p = await open();
    await toDeck(p, "自己寫");
    // 空的格子一點就是寫字，寫完直接跳下一格
    await tap(p, 0);
    const field = p.locator(".bn-editor textarea");
    for (const s of ["把手機掉進火鍋", "搬家搬到隔壁", "終於戒掉宵夜（兩天）"]) {
      await field.fill(s);
      await hit(btn(p, "存好，寫下一格"));
      await p.waitForFunction(() => document.querySelector(".bn-editor textarea")?.value === "");
    }
    await hit(p.getByLabel("不改了，關掉"));
    await p.waitForSelector("dialog", { state: "detached" });
    assert.deepEqual(Object.values((await saved(p)).cards.mine.edits), ["把手機掉進火鍋", "搬家搬到隔壁", "終於戒掉宵夜（兩天）"]);
    await tap(p, 0);
    assert.equal(await tally(p), "中 1 格");
    await hit(btn(p, "幫我填滿"));
    const texts = Object.values((await saved(p)).cards.mine.edits);
    assert.equal(new Set(texts).size, 25, "填滿後不能有重複");
    assert.deepEqual(texts.slice(0, 3), ["把手機掉進火鍋", "搬家搬到隔壁", "終於戒掉宵夜（兩天）"]);
    for (let i = 1; i < 25; i++) await cell(p, i).dispatchEvent("click");
    assert.equal(await tally(p), "全中");
    await p.screenshot({ path: path.join(OUT, `mine-full-${NAME}.png`) });
    await result(p);
    for (const f of ["story", "post"]) await checkImage(await download(p, f, `mine-${NAME}`), f, await image(p, f), "mine", new Set(Array.from({ length: 25 }, (_, i) => i)));
    await p.goBack();
    await p.waitForSelector(".bn-grid");
    // 清掉一格的字，那格的章也要跟著不見
    await hit(btn(p, "改格子的字"));
    await tap(p, 5);
    await field.fill("");
    await hit(btn(p, "存好"));
    await p.waitForSelector("dialog", { state: "detached" });
    assert.ok((await tally(p)).startsWith("中 24 格"));
    // 全空的時候不能撕
    await hit(btn(p, "整張清空"));
    await hit(p.locator(".bn-go .bn-btn"), { force: true });
    await sleep(900);
    assert.equal(await p.locator(".bn-result").count(), 0, "白紙不能撕");
    return p;
  },
  async slow() {
    // 圖片和字型一直載不到：格子照玩，圖還是出得來
    const p = await open({ until: "commit", before: (q) => q.route(/\/images\/bingo\/|\/fonts\/|fonts\.gstatic|\/sounds\//, async (r) => { await sleep(20000); await r.abort().catch(() => {}); }) });
    await tap(p, 0, 1, 2, 3, 4);
    assert.equal(await tally(p), "中 5 格，連 1 條線");
    await result(p);
    await p.waitForSelector(".bn-preview img");
    const file = await download(p, "story", `slow-${NAME}`);
    await checkImage(file, "story", await image(p, "story"), "work", new Set([0, 1, 2, 3, 4]));
    return p;
  },
  async offline() {
    const p = await open();
    await p.waitForLoadState("networkidle");
    await sleep(1700);
    await p.waitForLoadState("networkidle");
    await p.context().setOffline(true);
    await tap(p, 4, 8, 12, 16, 20);
    await toDeck(p, "養貓");
    await tap(p, 4, 8, 12, 16, 20);
    await result(p);
    for (const f of ["story", "post"]) {
      const file = await download(p, f, `offline-${NAME}`);
      await checkImage(file, f, await image(p, f), "cat", new Set([4, 8, 12, 16, 20]));
    }
    const img = await pixels(path.join(OUT, `offline-${NAME}-story.png`));
    let cream = 0;
    for (let x = 700; x < 1040; x += 4) for (let y = 80; y < 380; y += 4) if (near(img.at(x, y), "#FFF6E4", 14)) cream++;
    assert.ok(cream > 300, "斷網時圖上沒有貓");
    return p;
  },
  async keys() {
    // 只用鍵盤
    const p = await open({ w: 1366, h: 768 });
    await cell(p, 12).focus();
    await p.keyboard.press("Space");
    assert.deepEqual(await onScreen(p), [12]);
    await p.keyboard.press("ArrowRight");
    await p.keyboard.press("Enter");
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Enter");
    assert.deepEqual(await onScreen(p), [12, 13, 18]);
    for (const k of ["ArrowRight", "ArrowRight", "ArrowRight"]) await p.keyboard.press(k);
    await p.keyboard.press("Enter");
    assert.deepEqual(await onScreen(p), [12, 13, 18, 19], "走到邊邊要停住");
    await btn(p, "改格子的字").focus();
    await p.keyboard.press("Enter");
    await cell(p, 7).focus();
    await p.keyboard.press("Enter");
    await p.waitForSelector("dialog[open]");
    assert.equal(await p.evaluate(() => document.activeElement.tagName), "TEXTAREA");
    await p.keyboard.press("Escape");
    await p.waitForSelector("dialog", { state: "detached" });
    await settle(p);
    assert.equal(await p.evaluate(() => [...document.querySelectorAll(".bn-cell")].indexOf(document.activeElement)), 7, "關掉後要回到那一格");
    // 注音選字按 Enter 不能當成存檔
    await p.keyboard.press("Enter");
    await p.waitForSelector("dialog[open]");
    await p.evaluate(() => document.querySelector("textarea").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, isComposing: true, bubbles: true, cancelable: true })));
    assert.equal(await p.locator("dialog[open]").count(), 1);
    return p;
  },
  async line() {
    // LINE 裡面不能存圖：要說清楚，也要能把卡帶到外面的瀏覽器
    for (const ua of ["lineIos", "lineAndroid", "threads"]) {
      const p = await open({ ua: UA[ua], w: 375, h: 600, init: () => { navigator.canShare = () => false; } });
      await tap(p, 0, 1, 2, 3, 4);
      await result(p);
      await p.waitForSelector(".bn-preview img");
      assert.ok((await p.locator(".bn-preview img").getAttribute("src")).startsWith("data:image/png"), "長按要存得到，不能是 blob");
      await hit(p.locator(".bn-do a.bn-btn").first());
      const note = await p.locator(".bn-note").innerText();
      assert.match(note, ua === "threads" ? /這個 App 裡面不能直接存圖/ : /LINE 裡面不能直接存圖/);
      if (ua !== "threads") {
        const href = await p.locator(".bn-note a").getAttribute("href");
        assert.match(href, /\/bingo\?openExternalBrowser=1#m=w/);
        const share = await p.locator(".bn-do a.bn-btn-light").getAttribute("href");
        assert.ok(share.startsWith("https://line.me/R/share?text="));
        assert.match(decodeURIComponent(share), /中 5 格，連 1 條線.*\nhttps:\/\/judyxi\.github\.io\/bingo#c=wv$/);
        const q = await open({ url: href });
        await q.waitForSelector(".bn-result .bn-preview img");
        assert.ok(!q.url().includes("#"), "收進來以後網址要乾淨");
        // 這一頁不是使用者自己點進來的，有些瀏覽器的上一頁會直接跳過它，所以用畫面上的按鈕
        await hit(btn(q, "回去繼續蓋"));
        await q.waitForSelector(".bn-grid");
        assert.deepEqual(await onScreen(q), [0, 1, 2, 3, 4]);
        await q.context().close();
      }
      // 從選單改用瀏覽器打開，帶的是現在這個網址
      assert.match(p.url(), /#m=wv$/);
      await p.reload();
      await p.waitForSelector(".bn-result");
      await p.goBack();
      await p.waitForSelector(".bn-grid");
      assert.equal(await tally(p), "中 5 格，連 1 條線");
      assert.deepEqual(p.errors, []);
      await p.context().close();
    }
  },
  async friend() {
    const p = await open({ url: `${URL_}#c=${encode({ deck: "cat", marks: 0b1000011, edits: {} })}` });
    assert.equal(await p.locator('.bn-tabs [aria-pressed="true"]').innerText(), "養貓");
    assert.match(await said(p), /朋友中了 3 格/);
    assert.equal(await tally(p), "還沒蓋章", "朋友蓋的不能先幫我蓋");
    await tap(p, 0);
    assert.match(await said(p), /你朋友也中這格/);
    await tap(p, 2);
    assert.doesNotMatch(await said(p), /你朋友也中/);
    await result(p);
    assert.match(await p.locator(".bn-vs").innerText(), /一起中 1 格/);
    await p.screenshot({ path: path.join(OUT, `friend-${NAME}.png`), fullPage: true });
    // 換一套以後，不會被網址拉回來
    await hit(p.getByRole("button", { name: /上班賓果/ }));
    await p.waitForSelector(".bn-grid");
    assert.equal(await p.locator('.bn-tabs [aria-pressed="true"]').innerText(), "上班");
    // 朋友自己寫的題目：另外開一張，我自己寫的不能被蓋掉
    await toDeck(p, "自己寫");
    await tap(p, 0);
    await p.locator("textarea").fill("我自己寫的");
    await hit(btn(p, "存好"));
    await p.waitForSelector("dialog", { state: "detached" });
    const theirs = encode({ deck: "mine", marks: 3, edits: { 0: "他寫的🍲", 1: "第二件", 2: "第三件" } });
    await p.evaluate((h) => { location.hash = h; }, `c=${theirs}`);
    await p.waitForFunction(() => document.querySelector(".bn-cell")?.getAttribute("aria-label") === "他寫的🍲");
    await tap(p, 0, 2);
    assert.equal(await tally(p), "中 2 格");
    await p.reload();
    await ready(p);
    assert.equal(await tally(p), "中 2 格", "朋友那張蓋到一半，重新整理還要在");
    await result(p);
    assert.match(await p.locator(".bn-vs").innerText(), /一起中 1 格/);
    await hit(btn(p, "回去繼續蓋"));
    await p.waitForSelector(".bn-grid");
    await hit(btn(p, "回到我自己那張"));
    assert.equal(await cell(p, 0).getAttribute("aria-label"), "我自己寫的");
    assert.ok(!p.url().includes("#"));
    return p;
  },
  async junk() {
    for (const h of ["#c=", "#c=zzzz", "#m=w!!!!", "#c=wzzzzzz", "#m=m1.%E0%A4%A", "#c=t1.AAAA", "#<script>", "#c=w0&c=c1"]) {
      const p = await open({ url: URL_ + h });
      assert.equal(await p.locator(".bn-cell").count(), 25, `${h}：看不懂的網址要回到格子`);
      assert.deepEqual(p.errors, [], h);
      await p.context().close();
    }
    // 存檔壞掉
    for (const v of ["{", "null", "[]", '{"cards":{"work":{"marks":-5,"edits":{"99":"x","0":7}}},"deck":"__proto__"}', '{"cards":{"mine":{"marks":33554431,"edits":{}}},"deck":"mine"}']) {
      const p = await open({ init: `localStorage.setItem("${KEY}", ${JSON.stringify(v)})` });
      assert.equal(await tally(p), "還沒蓋章", v);
      assert.deepEqual(p.errors, [], v);
      await p.context().close();
    }
    // 別人不小心把 #m= 傳給我：我原本那張還救得回來
    const p = await open();
    await tap(p, 20, 21);
    await p.goto("about:blank");
    await p.goto(`${URL_}#m=w1`);
    await p.waitForSelector(".bn-result");
    await p.goBack();
    await p.waitForSelector(".bn-grid");
    assert.deepEqual(await onScreen(p), [0]);
    await hit(btn(p, "救回剛剛那張"));
    assert.deepEqual(await onScreen(p), [20, 21]);
    return p;
  },
  async blocked() {
    // 不給存、不給畫圖、不給複製、不給震動：還是能玩完，也講得出為什麼
    const p = await open({ init: () => {
      const no = () => { throw new DOMException("no", "SecurityError"); };
      Object.defineProperty(window, "localStorage", { get: no });
      HTMLCanvasElement.prototype.toBlob = no;
      Object.defineProperty(navigator, "clipboard", { value: undefined });
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "vibrate", { value: undefined });
      document.execCommand = () => false;
      window.AudioContext = undefined;
    } });
    await tap(p, 0, 1, 2, 3, 4);
    await result(p);
    await p.waitForFunction(() => document.querySelector(".bn-preview")?.textContent.includes("畫不出圖"));
    await hit(btn(p, "問朋友中幾格"));
    await p.waitForFunction(() => /^2026 上班賓果，.*\nhttps:\/\/judyxi\.github\.io\/bingo#c=wv$/.test(document.querySelector(".bn-note textarea")?.value));
    assert.ok((await p.locator(".bn-note").boundingBox()).height < 260, "長網址不能把整頁往下推");
    await noSideScroll(p, "長網址");
    await p.goBack();
    await p.waitForSelector(".bn-grid");
    assert.equal(await tally(p), "中 5 格，連 1 條線");
    return p;
  },
  async share() {
    const p = await open({ ua: UA.iphone, init: () => {
      window.__shared = [];
      navigator.canShare = () => true;
      navigator.share = async (d) => { window.__shared.push({ text: d.text, files: d.files?.map((f) => [f.name, f.type, f.size]) }); if (window.__cancel) throw new DOMException("x", "AbortError"); };
    } });
    await tap(p, 12);
    await result(p);
    await p.waitForSelector(".bn-preview img");
    await image(p, "post");
    await hit(p.locator(".bn-sizes button").nth(1));
    await hit(p.locator(".bn-do a.bn-btn").first());
    await p.evaluate(() => { window.__cancel = true; });
    await hit(btn(p, "問朋友中幾格"));
    const got = await p.evaluate(() => window.__shared);
    assert.equal(got.length, 2);
    assert.equal(got[0].files[0][0], "我的2026賓果-貼文.png");
    assert.ok(got[0].files[0][2] > 50000);
    assert.match(got[1].text, /^2026 上班賓果，我中 1 格，結論是「低調的社畜」。你中幾格？\nhttps:\/\/judyxi\.github\.io\/bingo#c=w/);
    assert.equal(await p.locator(".bn-note").innerText(), "複製連結", "取消分享不用再說什麼");
    return p;
  },
  async sound() {
    const p = await open({ init: () => {
      window.__audio = 0;
      window.__played = 0;
      const A = window.AudioContext;
      if (A) window.AudioContext = class extends A { constructor(...a) { super(...a); window.__audio++; } };
      if (!A) return;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) { window.__played++; return start.apply(this, a); };
    } });
    if (!(await p.evaluate(() => "AudioContext" in window))) {
      // Windows 版的 WebKit 沒有聲音功能，只能確認沒有聲音也玩得下去
      await tap(p, 0, 1, 2, 3, 4);
      assert.equal(await tally(p), "中 5 格，連 1 條線");
      console.log("　　 sound：這個瀏覽器沒有 AudioContext，只驗了沒聲音也能玩");
      return p;
    }
    await sleep(500);
    await toDeck(p, "養貓");
    assert.equal(await p.evaluate(() => window.__audio), 0, "還沒蓋章就建立聲音了");
    await tap(p, 0);
    await sleep(500);
    assert.equal(await p.evaluate(() => window.__audio), 1);
    // 聲音檔還沒解開的時候，前一兩下會安靜跳過；之後一定要有
    for (let i = 5; i < 25 && !(await p.evaluate(() => window.__played)); i += 2) { await tap(p, i); await sleep(300); }
    assert.ok(await p.evaluate(() => window.__played), "按了好幾下都沒有聲音");
    await hit(p.getByLabel("聲音開著，按一下關掉"));
    await sleep(400);
    await tap(p, 1, 2, 3);
    await sleep(200);
    assert.equal(await p.evaluate(() => window.__audio), 1);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("judy-games:sound:v1")).muted), true);
    await p.reload();
    await ready(p);
    assert.equal(await p.getByLabel("聲音關著，按一下打開").count(), 1, "靜音要記得");
    return p;
  },
  async calm() {
    // 手機設定「減少動態效果」：不撕紙、不放煙火，功能一樣
    const p = await open({ reducedMotion: "reduce" });
    await tap(p, 0, 1, 2, 3, 4);
    assert.equal(await p.locator(".bn-boom").first().isVisible(), false);
    await result(p);
    await p.waitForSelector(".bn-preview img");
    return p;
  },
  async clock() {
    // 倒數：最後一分鐘讀秒，過了零點換句話
    const p = await open({ before: async (q) => { await q.clock.install({ time: new Date(2026, 11, 31, 23, 50) }); } });
    await p.clock.pauseAt(new Date(2026, 11, 31, 23, 59, 51));
    const strip = () => p.locator(".bn-strip").innerText();
    await p.clock.runFor(1000);
    assert.match(await strip(), /離 2027 還有 \d 秒/);
    await p.clock.runFor(12000);
    assert.match(await strip(), /2027 快樂/);
    return p;
  },
  async leave() {
    // 連按兩下「關掉」「存好」「回去」，或一直按 Esc：只退一步，不能整個離開這個網站
    const twiceOn = (p, sel) => p.evaluate((q) => { const b = [...document.querySelectorAll(q)].at(-1); b.click(); b.click(); }, sel).catch(() => {});
    const p = await open();
    await tap(p, 0);
    for (const how of ["esc", ".bn-icon", ".bn-editor-go .bn-btn"]) {
      if (await btn(p, "改格子的字").count()) await hit(btn(p, "改格子的字"));
      await tap(p, 7);
      await p.waitForSelector("dialog[open]");
      await settle(p);
      if (how === "esc") await Promise.all([1, 2, 3].map(() => p.keyboard.press("Escape").catch(() => {})));
      else await twiceOn(p, how);
      await sleep(700);
      assert.ok(p.url().endsWith("/bingo"), `${how}：跑到 ${p.url()}`);
      assert.equal(await p.locator("dialog").count(), 0, `${how}：視窗沒關`);
      assert.equal(await p.locator(".bn-cell").count(), 25);
    }
    await hit(btn(p, "改好了"));
    await result(p);
    await settle(p);
    await twiceOn(p, ".bn-again");
    await sleep(700);
    assert.ok(p.url().endsWith("/bingo"), `回去：跑到 ${p.url()}`);
    assert.equal(await tally(p), "中 1 格");
    // 退完還能再進再退，沒有卡住
    await result(p);
    await hit(btn(p, "回去繼續蓋"));
    await p.waitForSelector(".bn-grid");
    return p;
  },
  async tear() {
    // 紙撕到一半去按別的：回顧還是剛剛那張；半路離開就算了，不能在別頁塞紀錄
    const mid = (p, find) => p.evaluate((f) => { document.querySelector(".bn-go .bn-btn").click(); setTimeout(() => new Function(`return ${f}`)().click(), 60); }, find);
    for (const find of [`[...document.querySelectorAll(".bn-tabs button")][1]`, `[...document.querySelectorAll(".bn-tools button")].find((b) => b.textContent.includes("拿掉"))`, `document.querySelectorAll(".bn-cell")[3]`]) {
      const p = await open();
      await tap(p, 0, 1);
      await mid(p, find);
      await p.waitForSelector(".bn-result .bn-preview img");
      assert.match(await p.locator(".bn-preview img").getAttribute("alt"), /^2026 上班賓果，中 2 格/, find);
      await p.context().close();
    }
    const p = await open();
    await tap(p, 0);
    await p.evaluate(() => { document.querySelector(".bn-go .bn-btn").click(); setTimeout(() => [...document.querySelectorAll("a[href='/tools'], a[href='/']")].find((a) => !a.closest(".bn")).click(), 60); });
    await p.waitForURL((u) => !u.pathname.startsWith("/bingo"));
    await sleep(900);
    // 網路慢的時候會先看到回顧才換頁，那樣多一筆是對的；不能的是換到別頁以後才塞進去
    assert.equal(await p.evaluate(() => history.state?.bingo), undefined, "在別的頁面塞了賓果的紀錄");
    await p.goBack();
    await p.waitForURL("**/bingo");
    await ready(p);
    if (await p.locator(".bn-result").count()) await hit(btn(p, "回去繼續蓋"));
    await p.waitForSelector(".bn-grid");
    assert.equal(await tally(p), "中 1 格");
    return p;
  },
  async guest() {
    // 朋友自己寫的卡：話不能講得像是我寫的；沒寫完的格子要說清楚；傷心的事不能拿來笑
    const texts = ["外婆過世了", "手機掉進火鍋", "公司收掉了", "跟他分開了", "搬家搬到隔壁"];
    const edits = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i, `${texts[i % 5]}${i || ""}`]));
    const p = await open({ url: `${URL_}#c=${encode({ deck: "mine", marks: 0, edits })}` });
    assert.match(await said(p), /朋友寫了一張/);
    assert.equal(await p.locator(".bn-plus").count(), 0, "朋友沒寫的格子不能寫，就不要放加號");
    await tap(p, 24);
    assert.match(await said(p), /朋友沒有寫/);
    const all = [];
    for (let i = 0; i < 24; i++) { await cell(p, i).dispatchEvent("click"); all.push(await said(p)); }
    await result(p);
    all.push(await p.locator(".bn-sheet").innerText(), decodeURIComponent(await p.evaluate(() => document.querySelector(".bn-preview img")?.alt ?? "")));
    for (const t of all) assert.doesNotMatch(t, /你自己寫|你出的|你打這行|笑了一下|怪不了別人/, t);
    assert.equal(await p.locator(".bn-vs").count(), 0, "朋友只出題沒有蓋，沒有東西可以比");
    return p;
  },
  async rejoin() {
    // 朋友的連結：蓋到一半改了一格，重新整理，章還在；LINE 裡重新整理，跟朋友比的結果也還在
    const url = `${URL_}#c=${encode({ deck: "work", marks: 7, edits: {} })}`;
    const p = await open({ url, ua: UA.lineAndroid });
    await tap(p, 0, 1, 5);
    await hit(btn(p, "改格子的字"));
    await tap(p, 5);
    await p.locator("textarea").fill("我改過的");
    await hit(btn(p, "存好"));
    await p.waitForSelector("dialog", { state: "detached" });
    assert.match(await said(p), /章還在/, "有章的格子改了字，不能叫人再點一次（那會變成收回）");
    await p.reload();
    await ready(p);
    assert.equal(await tally(p), "中 3 格");
    await result(p);
    assert.match(await p.locator(".bn-vs").innerText(), /一起中 2 格/);
    const carried = p.url();
    await p.reload();
    await p.waitForSelector(".bn-result .bn-preview img");
    assert.match(await p.locator(".bn-vs").innerText(), /一起中 2 格/);
    const q = await open({ url: carried });
    await q.waitForSelector(".bn-result .bn-preview img");
    assert.match(await q.locator(".bn-vs").innerText(), /一起中 2 格/, "換到外面的瀏覽器，朋友也要跟著來");
    assert.deepEqual(q.errors, []);
    await q.context().close();
    return p;
  },
  async paper() {
    // 自己寫的還是空的：不給一張白紙，說該做什麼
    const p = await open();
    await toDeck(p, "自己寫");
    await hit(p.locator(".bn-go .bn-btn"), { force: true });
    await sleep(900);
    assert.equal(await p.locator(".bn-result").count(), 0);
    assert.match(await said(p), /還是白紙/);
    return p;
  },
  async big() {
    // 字放到兩倍大：下面那條不能把格子蓋光，四張卡都切得到
    for (const [w, h] of [[390, 664], [320, 568], [667, 375]]) {
      const p = await open({ w, h });
      await p.addStyleTag({ content: "html{font-size:200%!important}" });
      await cell(p, 12).evaluate((b) => b.scrollIntoView({ block: "center", behavior: "instant" }));
      for (const i of [10, 11, 12, 13, 14]) await cell(p, i).dispatchEvent("click");
      await sleep(300);
      const seen = await p.evaluate(() => [...document.querySelectorAll(".bn-cell")].filter((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).length);
      assert.ok(seen >= 5, `${w}×${h}：字放大以後只看得到 ${seen} 格`);
      const out = await p.evaluate(() => [...document.querySelectorAll(".bn-tabs button, .bn-go > *")].filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 0.5; }).map((b) => b.textContent));
      assert.deepEqual(out, [], `${w}×${h}：跑到畫面外面`);
      await p.context().close();
    }
    // Android 的 App 內建瀏覽器會照系統字級硬放大每個字：格子裡的要縮回來，不然會被切掉。這裡假裝放大 1.5 倍
    const p = await open({ init: () => {
      new MutationObserver(() => { for (const x of document.querySelectorAll(".bn-probe")) x.style.fontSize = "150px"; }).observe(document, { childList: true, subtree: true });
      const real = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function () { const r = real.call(this); return this.classList?.contains("bn-probe") ? new DOMRect(r.x, r.y, 150, r.height) : r; };
    } });
    const size = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".bn-text")).fontSize));
    const small = await size();
    await p.evaluate(() => document.documentElement.style.removeProperty("--bn-tz"));
    assert.ok(Math.abs((await size()) / small - 1.5) < 0.01, "系統字級放大沒有補回來");
    return p;
  },
  async dark() {
    // 手機強制深色：按鈕和格子要維持原本的顏色
    if (NAME !== "chromium") return console.log("　　 dark：只有 Chromium 能模擬強制深色");
    const p = await open({ colorScheme: "dark" });
    await (await p.context().newCDPSession(p)).send("Emulation.setAutoDarkModeOverride", { enabled: true });
    await tap(p, 0);
    await sleep(400);
    const file = path.join(OUT, "dark.png");
    await p.screenshot({ path: file });
    const img = await pixels(file);
    const b = await p.locator(".bn-go .bn-btn").boundingBox();
    assert.ok(near(img.at(b.x + b.width / 2, b.y + 5), "#FFD23F", 12), `主按鈕變成 ${img.at(b.x + b.width / 2, b.y + 5)}`);
    return p;
  },
  async note() {
    // 存不了圖的說明和「用手機瀏覽器打開」要在看得到的地方；複製連結就只有連結
    const p = await open({ ua: UA.lineIos, w: 375, h: 600, init: () => { navigator.canShare = () => false; Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__copied = t; } } }); } });
    await tap(p, 0);
    await result(p);
    await p.waitForSelector(".bn-preview img");
    await settle(p);
    // 用程式按：tap 會先把按鈕捲進畫面，就測不到說明被擋在外面
    await p.evaluate(() => { window.scrollTo({ top: 0, behavior: "instant" }); document.querySelector(".bn-do a.bn-btn").click(); });
    await p.waitForSelector(".bn-note a");
    await sleep(900);
    const r = await p.locator(".bn-note a").boundingBox();
    assert.ok(r.y >= 0 && r.y + r.height <= 600, `「用手機瀏覽器打開」在畫面外（${Math.round(r.y)}）`);
    await hit(btn(p, "複製連結"));
    await p.waitForFunction(() => window.__copied);
    assert.match(await p.evaluate(() => window.__copied), /^https:\/\/judyxi\.github\.io\/bingo#c=w1$/, "連結貼圖只吃連結，不能連文字一起");
    await hit(p.locator(".bn-sizes button").nth(1));
    assert.equal(await p.locator(".bn-note").innerText(), "複製連結", "換了尺寸，上一張的說明還留著");
    // 會唸出來的那一塊不能每次換掉，螢幕報讀才跟得上
    await hit(btn(p, "回去繼續蓋"));
    await p.waitForSelector(".bn-grid");
    await p.evaluate(() => { window.__live = document.querySelector(".bn-say [aria-live]"); });
    await tap(p, 1);
    assert.ok(await p.evaluate(() => window.__live.isConnected && window.__live.textContent.length > 4), "報讀的區塊被換掉了");
    return p;
  },
  async home() {
    const p = await open();
    await hit(p.getByRole("link", { name: "全部免費工具" }));
    await p.waitForURL("**/tools");
    await p.goBack();
    await ready(p);
    assert.equal(await p.locator(".bn-cell").count(), 25);
    return p;
  },
};

// ── 一次開幾頁一起跑，彼此的存檔分開 ───────────────────
const pick = process.argv.slice(2);
const queue = Object.entries(T).filter(([n]) => !pick.length || pick.includes(n));
const failed = [];
const t0 = Date.now();
await Promise.all(Array.from({ length: Number(process.env.PAGES ?? 4) }, async () => {
  for (let job; (job = queue.shift()); ) {
    const [name, run] = job;
    const t = Date.now();
    try {
      const p = await run();
      if (p) {
        assert.deepEqual(p.errors, [], "頁面有錯誤");
        await p.context().close();
      }
      console.log(`過　 ${name}（${((Date.now() - t) / 1000).toFixed(1)} 秒）`);
    } catch (e) {
      failed.push(name);
      console.log(`沒過 ${name}：${String(e.stack ?? e).split("\n").filter((l) => !/node:internal/.test(l)).slice(0, 14).join("\n     ")}`);
    }
  }
}));
await browser.close();
console.log(`${NAME}：${failed.length ? `沒過 ${failed.join("、")}` : "全部通過"}，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
process.exitCode = failed.length ? 1 : 0;
