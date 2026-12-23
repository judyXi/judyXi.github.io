// 「紅包抽抽牌」真的用瀏覽器跑一遍（要先 npm run build，再開預覽）：
//   node scripts/preview.mjs 4375
//   PLAYWRIGHT=<playwright 資料夾>/index.mjs node scripts/red-packet-cards-browser.mjs [chromium|webkit|firefox] [只跑名字含這幾個字的]
// 專案沒有裝 Playwright，所以路徑從外面給。每個情境一個獨立分頁，一次跑六個。瀏覽器都靜音。
import assert from "node:assert/strict";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { pathToFileURL } from "node:url";

if (!process.env.PLAYWRIGHT) throw new Error("請用環境變數 PLAYWRIGHT 指到 playwright/index.mjs");
const pw = await import(pathToFileURL(process.env.PLAYWRIGHT).href);
const engine = process.argv[2] ?? "chromium", only = process.argv[3];
const URL0 = process.env.RPC_URL ?? "http://127.0.0.1:4375/red-packet-cards";
const UA = {
  line: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.9.0",
  threadsIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 360.0.0",
  threadsAndroid: "Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Barcelona 360.0",
};
const phone = (width = 375, height = 667, more = {}) => ({ viewport: { width, height }, hasTouch: true, ...(engine === "firefox" ? {} : { isMobile: true }), ...more });
const desk = (width = 1280, height = 800, more = {}) => ({ viewport: { width, height }, ...more });

// 全部台詞，配上會說這句的座位
const L = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(fs.readFileSync(new URL("../app/red-packet-cards/lines.ts", import.meta.url), "utf8")).replace(/^import .*$/m, 'const IMG = "";'))}`);
const LINES = [
  ...[L.TAKE, L.MORE, L.LESS, L.SAME, L.AGAIN].flatMap((list) => list.map((text, seat) => ({ seat, text }))),
  ...Object.entries(L.TRANSLATE).flatMap(([k, list]) => list.flatMap((x) => [{ seat: 0, text: x.say }, { seat: Number(k), text: x.back }])),
  ...Object.entries(L.TRANSLATED).flatMap(([k, list]) => list.map((text) => ({ seat: Number(k), text }))),
  { seat: 0, text: "喵喵，\n喵喵喵。" },
];

const tests = [], t = (name, opt, fn, init) => tests.push({ name, opt, fn, init });
const open = async (p) => { await p.goto(URL0, { waitUntil: "domcontentloaded" }); await p.getByRole("button", { name: "開始玩一輪" }).waitFor(); };
const start = async (p) => { await p.getByRole("button", { name: "開始玩一輪" }).click(); await p.locator(".rpc-game[data-on]").waitFor(); await p.waitForTimeout(900); };
const total = (p) => p.evaluate(() => [".rpc-pot", ".rpc-pile", ".rpc-fly"].flatMap((s) => [...document.querySelectorAll(s)]).reduce((a, e) => a + Number(e.textContent.match(/(\d+) 份/)?.[1] ?? 0), 0));
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** 洗牌和選話固定，每次測到的都一樣 */
const seed = (n) => `(() => { let x = ${n}; Math.random = () => (x = (x * 16807) % 2147483647) / 2147483647; })()`;

/** 玩到完。每走一步就叫一次 look；press 換成別的按法（鍵盤） */
async function finish(p, look = async () => {}, press = (b) => b.click({ timeout: 15000 })) {
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(430);
    await look();
    if (await p.getByRole("button", { name: "再玩一輪" }).count()) return;
    const tone = p.locator(".rpc-picks button[aria-pressed=false]"), red = p.locator(".rpc-panel button.rpc-btn-red"), pick = p.locator(".rpc-picks .rpc-btn");
    const b = (await tone.count()) ? tone.first() : (await red.count()) ? red.first() : (await pick.count()) ? pick.nth(i % (await pick.count())) : null;
    if (b) await press(b);
  }
  assert.fail("玩不完");
}

// ── 版面 ──────────────────────────────────────────────

for (const [w, h] of [[320, 568], [375, 667], [430, 932], [844, 390], [568, 320], [820, 1180], [1280, 800]]) {
  t(`${w}×${h}：不會左右捲，按鈕按得到，字沒被切`, w > 1000 ? desk(w, h) : phone(w, h), async (p) => {
    await open(p);
    assert.ok((await over(p)) <= 0);
    const bad = await p.evaluate(() => [...document.querySelectorAll(".rpc button, .rpc a.rpc-btn")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 44 || b.scrollWidth > b.clientWidth + 1); }).map((b) => b.textContent));
    assert.deepEqual(bad, []);
    // 一句話換行之後，最後一行只剩一個字
    const alone = await p.evaluate(() => [...document.querySelectorAll(".rpc-ph")].filter((e) => {
      const rows = {}, r = document.createRange(), walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) for (let i = 0; i < n.length; i++) { r.setStart(n, i); r.setEnd(n, i + 1); const y = Math.round(r.getBoundingClientRect().top / 4); rows[y] = (rows[y] ?? "") + n.data[i]; }
      const all = Object.values(rows);
      return all.length > 1 && all.some((x) => x.replace(/[，。、？！「」\s]/g, "").length < 2);
    }).map((e) => e.textContent));
    assert.deepEqual(alone, []);
    const lines = await p.evaluate(() => { const s = document.querySelector(".rpc-get-more span"), r = document.createRange(); r.selectNodeContents(s); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
    assert.equal(lines, 1);
  });
}

for (const [w, h] of [[844, 390], [932, 430], [667, 375], [568, 320]]) {
  t(`手機橫放 ${w}×${h}：牌和按鈕同時看得到`, phone(w, h), async (p) => {
    await open(p);
    await start(p);
    await finish(p, async () => {
      // 玩完了沒，要跟位置在同一瞬間量，不然會量到結束畫面的按鈕
      const r = await p.evaluate(() => { if (/再玩一輪/.test(document.querySelector(".rpc-panel").textContent)) return null; const box = (e) => { const q = e?.getBoundingClientRect(); return q && { top: q.top, bottom: q.bottom }; }; const head = document.querySelector("nav, header")?.getBoundingClientRect().bottom ?? 0; const b = [...document.querySelectorAll(".rpc-panel button")].map(box); return { head, vh: innerHeight, card: box(document.querySelector(".rpc-open .rpc-card")), first: b[0] }; });
      if (!r) return;
      if (r.first) assert.ok(r.first.bottom <= r.vh + 1, `按鈕在畫面外：${JSON.stringify(r)}`);
      // 最小的手機（高 320）選三句翻譯時，整塊比畫面高一點，上緣可以差一條邊
      if (r.card) assert.ok(r.card.top >= r.head - (h < 350 ? 16 : 6) && r.card.bottom <= r.vh + 1, `牌看不完整：${JSON.stringify(r)}`);
      // 測試工具點按鈕前會自己捲頁面（Firefox 捲到正中間），最矮的手機改成不捲的按法，才量得到頁面自己的位置
    }, h < 350 ? (b) => b.evaluate((e) => e.click()) : undefined);
  }, seed(5));
}

for (const [w, h, seeds] of [[320, 568, [7, 23]], [375, 667, [7, 11]], [430, 932, [5, 31]], [844, 390, [5, 23]], [1280, 800, [7, 11]]]) {
  for (const s of seeds) t(`${w}×${h}（第 ${s} 種洗法）：講話的框沒蓋到誰有幾份，也沒跑出去`, w > 1000 ? desk(w, h) : phone(w, h), async (p) => {
    await open(p);
    await start(p);
    let seen = 0;
    await finish(p, async () => {
      const r = await p.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
        const says = [...document.querySelectorAll(".rpc-say:not([data-tone])")], piles = [...document.querySelectorAll(".rpc-pile, .rpc-seat b")], table = box(document.querySelector(".rpc-table"));
        const bad = says.flatMap((e, i) => [...piles.filter((q) => hit(box(e), box(q))).map((q) => `「${e.innerText}」蓋到 ${q.textContent}`), ...says.slice(i + 1).filter((q) => hit(box(e), box(q))).map((q) => `「${e.innerText}」蓋到「${q.innerText}」`)]);
        for (const e of says) if (box(e).left < table.left || box(e).right > table.right || box(e).top < table.top || box(e).bottom > table.bottom) bad.push(`「${e.innerText}」跑出桌子`);
        return { bad, n: says.length };
      });
      seen += r.n;
      assert.deepEqual(r.bad, []);
    });
    assert.ok(seen >= 5, `只看到 ${seen} 句`);
  }, seed(s));
}

for (const [w, h] of [[320, 568], [375, 667], [844, 390], [568, 320], [1280, 800]]) t(`${w}×${h}：每一句台詞都放得下，沒蓋到份數，也沒有一個字自己一行`, w > 1000 ? desk(w, h) : phone(w, h), async (p) => {
  await open(p);
  await start(p);
  await finish(p);
  await p.evaluate(() => document.fonts.ready);
  const bad = await p.evaluate((lines) => {
    const box = (e) => e.getBoundingClientRect(), hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    const table = document.querySelector(".rpc-table"), piles = [...table.querySelectorAll(".rpc-pile")], out = [];
    // 每個人都放最寬的份數來量
    const wide = piles.reduce((a, b) => (box(a).width > box(b).width ? a : b)).innerHTML;
    for (const q of piles) q.innerHTML = wide;
    for (const x of lines) {
      const e = document.createElement("p"), r = document.createRange(), rows = {};
      Object.assign(e, { className: "rpc-say", textContent: x.text }).dataset.seat = x.seat;
      e.style.animation = "none";
      table.append(e);
      for (let i = 0; i < x.text.length; i++) if (x.text[i] !== "\n") { r.setStart(e.firstChild, i); r.setEnd(e.firstChild, i + 1); const y = Math.round(box(r).top); rows[y] = (rows[y] ?? "") + x.text[i]; }
      const text = `${x.seat}「${Object.values(rows).join("／")}」`, b = box(e), f = box(table);
      if (piles.some((q) => hit(b, box(q)))) out.push(`${text}蓋到份數`);
      if (b.left < f.left || b.right > f.right || b.top < f.top || b.bottom > f.bottom) out.push(`${text}跑出桌子`);
      if (Object.values(rows).some((row) => row.replace(/[，。！？…]/g, "").length === 1 && !x.text.split("\n").includes(row))) out.push(`${text}一個字自己一行`);
      e.remove();
    }
    return out;
  }, LINES);
  assert.deepEqual(bad, []);
}, seed(7));

t("電腦版：三種口氣的按鈕，字不會斷成一個字一行", desk(), async (p) => {
  await open(p);
  await start(p);
  let seen = false;
  await finish(p, async () => {
    const rows = await p.evaluate(() => [...document.querySelectorAll(".rpc-picks:not([data-long]) .rpc-btn[aria-pressed]")].map((b) => { const r = document.createRange(); r.selectNodeContents(b); return [b.textContent, new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size]; }));
    if (!rows.length) return;
    seen = true;
    for (const [text, n] of rows) assert.ok(n <= (text.length > 4 ? 2 : 1), `${text} 斷成 ${n} 行`);
  });
  assert.ok(seen);
}, seed(7));

t("字放大兩倍：不會左右捲，玩得完", phone(375, 667), async (p) => {
  await open(p);
  await p.addStyleTag({ content: "html { font-size: 32px !important }" });
  await start(p);
  await finish(p, async () => assert.ok((await over(p)) <= 0));
  assert.equal(await total(p), 12);
});

t("深色模式：顏色沒有變，字看得到", phone(375, 667, { colorScheme: "dark" }), async (p) => {
  await open(p);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector(".rpc-panel .rpc-ask")).color), "rgb(35, 33, 31)");
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector(".rpc-game")).backgroundColor), "rgb(255, 255, 255)");
});

// ── 亂用 ──────────────────────────────────────────────

t("亂按 400 下，錢一直是 12 份，還玩得完", phone(), async (p) => {
  await open(p);
  await start(p);
  const bad = await p.evaluate(async () => {
    const out = new Set();
    for (let i = 0; i < 400; i++) {
      const q = [...document.querySelectorAll(".rpc-game button")].filter((x) => !x.disabled);
      q[Math.floor(Math.random() * q.length)]?.click();
      if (i % 5 === 0) await new Promise((r) => setTimeout(r, 20));
      const sum = [".rpc-pot", ".rpc-pile", ".rpc-fly"].flatMap((s) => [...document.querySelectorAll(s)]).reduce((a, e) => a + Number(e.textContent.match(/(\d+) 份/)?.[1] ?? 0), 0);
      if (sum !== 12) out.add(sum);
    }
    return [...out];
  });
  assert.deepEqual(bad, []);
  await p.waitForTimeout(900);
  await finish(p);
  assert.equal(await total(p), 12);
});

t("抽牌連點兩下，看得到牌，也不會多抽", phone(), async (p) => {
  await open(p);
  await start(p);
  await p.locator(".rpc-panel button.rpc-btn-red").first().dblclick();
  await p.waitForTimeout(150);
  assert.equal(await p.locator(".rpc-open").count(), 1);
  assert.match(await p.locator(".rpc-bar span").first().innerText(), /抽了 1\/6 張/);
});

t("玩到一半重新整理、去別頁再按上一頁，都能從頭玩", phone(), async (p) => {
  await open(p);
  await start(p);
  await p.locator(".rpc-panel button.rpc-btn-red").first().click();
  await p.reload();
  await start(p);
  await p.locator(".rpc-hero a[href='/tools']").click();
  await p.waitForURL("**/tools");
  await p.goBack();
  await p.locator(".rpc-panel .rpc-btn").first().waitFor();
  if (await p.getByRole("button", { name: "開始玩一輪" }).count()) await start(p);
  await finish(p);
  assert.equal(await total(p), 12);
});

t("只用鍵盤：從頭玩到完，位置不會掉回頁首", desk(), async (p) => {
  await open(p);
  const press = async (b) => { await b.focus(); await p.keyboard.press("Enter"); };
  await press(p.getByRole("button", { name: "開始玩一輪" }));
  await finish(p, async () => assert.notEqual(await p.evaluate(() => document.activeElement === document.body), true, "鍵盤位置不見了"), press);
});

t("關閉動態效果：沒有動畫，玩得完", phone(375, 667, { reducedMotion: "reduce" }), async (p) => {
  await open(p);
  await start(p);
  await finish(p, async () => assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.(".rpc")).length), 0));
});

t("不能存東西的瀏覽器：照樣玩得完", phone(), async (p) => {
  await open(p);
  await start(p);
  await p.getByRole("button", { name: /聲音/ }).click();
  await finish(p);
  assert.equal(await total(p), 12);
}, `for (const k of ["localStorage", "sessionStorage"]) Object.defineProperty(window, k, { get() { throw new DOMException("no", "SecurityError"); } });`);

t("切到背景再回來：停在原本那一步", phone(), async (p) => {
  await open(p);
  await start(p);
  await p.locator(".rpc-panel button.rpc-btn-red").first().click();
  const before = await p.locator(".rpc-panel").innerText();
  for (const v of ["hidden", "visible"]) {
    await p.evaluate((s) => { Object.defineProperty(document, "visibilityState", { value: s, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, v);
    await p.waitForTimeout(300);
  }
  assert.equal(await p.locator(".rpc-panel").innerText(), before);
  await finish(p);
});

t("斷網：按下載會說沒有網路，試玩照樣玩完", phone(), async (p) => {
  await open(p);
  await start(p);
  await p.waitForLoadState("networkidle").catch(() => {});
  await p.context().setOffline(true);
  await finish(p);
  await p.evaluate(() => Object.defineProperty(navigator, "onLine", { value: false, configurable: true }));
  await p.locator(".rpc-panel .rpc-btn-main").click();
  assert.match(await p.locator(".rpc-panel .rpc-get-off").innerText(), /沒有網路/);
  assert.match(p.url(), /red-packet-cards$/);
});

t("網路很慢：還沒好之前按鈕寫「準備中」，好了才能按，玩得完", phone(), async (p) => {
  await p.route(/\.(js|webp|png|woff2|mp3)(\?|$)/, async (r) => { await new Promise((f) => setTimeout(f, 2500)); await r.continue().catch(() => {}); });
  await p.goto(URL0, { waitUntil: "commit" });
  const wait = p.getByRole("button", { name: "準備中…" });
  await wait.waitFor();
  assert.ok(await wait.isDisabled());
  assert.ok(await p.locator(".rpc-hero .rpc-get a").first().isVisible(), "還沒好的時候也要能下載");
  await start(p);
  await finish(p);
  assert.equal(await total(p), 12);
});

t("圖、字型、聲音都載不到：牌上還是有字，玩得完", phone(), async (p) => {
  await p.route(/\.(webp|png|jpg|woff2|mp3)(\?|$)/, (r) => r.abort());
  await open(p);
  await start(p);
  let read = 0;
  await finish(p, async () => { if (await p.locator(".rpc-card h3").count()) read += (await p.locator(".rpc-card").innerText()).length > 10 ? 1 : 0; });
  assert.ok(read >= 5);
});

// ── 下載和分享 ──────────────────────────────────────────

t("LINE：下載換到外面的瀏覽器開，也寫了沒反應怎麼辦", phone(375, 667, { userAgent: UA.line }), async (p) => {
  await open(p);
  const get = p.locator(".rpc-hero .rpc-get");
  assert.match(await get.locator("a").first().getAttribute("href"), /\.pdf\?openExternalBrowser=1$/);
  assert.match(await get.locator("a").nth(1).getAttribute("href"), /\.png\?openExternalBrowser=1$/);
  assert.match(await get.innerText(), /沒反應的話.*使用預設瀏覽器開啟/s);
});

for (const k of ["threadsIphone", "threadsAndroid"]) t(`${k}：說清楚要換瀏覽器打開`, phone(375, 667, { userAgent: UA[k] }), async (p) => {
  await open(p);
  assert.match(await p.locator(".rpc-hero .rpc-get").innerText(), /改用瀏覽器打開這一頁/);
  assert.ok((await over(p)) <= 0);
});

t("一般瀏覽器：不多出 App 的說明，兩個檔案都下載得到", phone(), async (p) => {
  await open(p);
  assert.doesNotMatch(await p.locator(".rpc-hero .rpc-get").innerText(), /App|預設瀏覽器/);
  for (const [i, type] of [[0, /pdf/], [1, /png/]]) {
    const r = await p.request.get(new URL(await p.locator(".rpc-hero .rpc-get a").nth(i).getAttribute("href"), URL0).href);
    assert.equal(r.status(), 200);
    assert.match(r.headers()["content-type"], type);
    assert.ok((await r.body()).length > 100_000);
  }
});

t("傳給朋友：沒有系統分享、也不能複製時，直接把網址寫出來", phone(320, 568), async (p) => {
  await open(p);
  await p.getByRole("button", { name: "傳給朋友" }).click();
  await p.locator("text=https://judyxi.github.io/red-packet-cards").waitFor();
  assert.ok((await over(p)) <= 0);
}, `Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }); Document.prototype.execCommand = () => false;`);

// ── 開跑 ──────────────────────────────────────────────

const browser = await pw[engine].launch(engine === "chromium" ? { args: ["--mute-audio"] } : engine === "firefox" ? { firefoxUserPrefs: { "media.volume_scale": "0.0" } } : {});
const list = tests.filter((x) => !only || x.name.includes(only)), fails = [];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let x = list.shift(); x; x = list.shift()) {
    const c = await browser.newContext(x.opt), p = await c.newPage(), errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    try {
      if (x.init) await p.addInitScript(x.init);
      await x.fn(p);
      assert.deepEqual(errs, [], "頁面出錯");
      console.log("過　", x.name);
    } catch (e) {
      fails.push(x.name);
      console.log("沒過", x.name, "\n    ", String(e.message).split("\n").slice(0, 12).join("\n     "));
    }
    await c.close();
  }
}));
await browser.close();
const n = tests.filter((x) => !only || x.name.includes(only)).length;
console.log(`${engine}：${n - fails.length}/${n} 過`);
process.exit(fails.length ? 1 : 0);
