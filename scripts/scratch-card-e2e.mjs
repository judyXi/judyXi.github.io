// 用真的瀏覽器查「過年刮刮樂戒賭模擬器」幾個只有在畫面上才會出事的地方。不出聲。
// 需要 Playwright，專案沒有裝，用環境變數指過去：
// PLAYWRIGHT=/路徑/node_modules/playwright/index.mjs SITE=http://127.0.0.1:4365 node scripts/scratch-card-e2e.mjs
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT).href);
const PAGE = `${process.env.SITE ?? "http://127.0.0.1:4365"}/scratch-card`;
const LINE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.9.0";
const PRICES = [100, 200, 500, 1000, 2000];
const b = await chromium.launch({ args: ["--mute-audio"] });

const phone = (width = 375, height = 667) => ({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "zh-TW", userAgent: LINE });
const desk = (width = 1280, height = 800) => ({ viewport: { width, height }, locale: "zh-TW" });
/** slips：先擺好已經刮過的票，[面額, 獎金]。zoom：手機把字放大幾倍 */
async function open(kind, { slips, hash = "", init, zoom } = {}) {
  const p = await (await b.newContext(kind)).newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(String(e)));
  if (init) await p.addInitScript(init);
  if (zoom) await p.addInitScript((z) => addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style");
    s.textContent = `html{-webkit-text-size-adjust:${z * 100}%!important;text-size-adjust:${z * 100}%!important}`;
    document.head.append(s);
  }), zoom);
  if (slips) await p.addInitScript((v) => sessionStorage.length || sessionStorage.setItem("scratch-card:v1", v),
    JSON.stringify({ game: JSON.stringify({ v: 1, open: true, s: slips.map(([a, z]) => [PRICES.indexOf(a), z]) }), pick: `p${slips.at(-1)[0]}`, leg: 70 }));
  await p.goto(PAGE + hash);
  await p.waitForSelector("[data-ready]");
  return p;
}
const view = (p) => p.evaluate(() => (document.querySelector(".sc-bill") ? "帳單" : document.querySelector(".sc-run.is-done") ? "整本結果" : document.querySelector(".sc-run") ? "連刮中" : document.querySelector(".is-start") ? "開頭" : "票"));
const start = async (p) => { await p.locator(".sc-start").click(); await p.waitForTimeout(450); };
/** 手指沒有移開，同一個位置點兩下 */
const twice = async (p, target) => {
  const r = await target.boundingBox();
  for (let i = 0; i < 2; i++) { await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(110); }
  await p.waitForTimeout(150);
};
const cardReady = (p) => p.waitForFunction(() => document.querySelector(".sc-peek img")?.naturalWidth > 0, null, { timeout: 8000 });

const CASES = {
  async "連點整本和直接看結果，不會跳到帳單，也不會多買一本"() {
    for (const kind of [desk(), phone(), phone(844, 390)]) {
      const p = await open(kind);
      await start(p);
      await twice(p, p.locator(".sc-btn.is-line"));
      assert.equal(await view(p), "連刮中");
      await p.waitForTimeout(300);
      await twice(p, p.getByText("直接看結果"));
      assert.equal(await view(p), "整本結果");
      await p.waitForTimeout(400);
      assert.match(await p.getByTestId("tally").innerText(), /\$38,000/);
      await p.getByText("收手看帳單").click();
      assert.equal(await view(p), "帳單");
    }
  },
  async "清掉、按下一頁、再玩一次，「回去看票」按一下就回得去"() {
    const p = await open(phone());
    await start(p);
    await p.getByText("收手看帳單").click();
    await p.getByText("清掉，從頭再來").click();
    await p.waitForTimeout(400);
    await p.goForward();
    await p.waitForTimeout(300);
    assert.ok(!p.url().includes("#"), p.url());
    await start(p);
    await p.getByText("收手看帳單").click();
    await p.waitForTimeout(300);
    await p.getByText("按錯了").click();
    await p.waitForTimeout(400);
    assert.equal(await view(p), "票");
  },
  async "剩的張數不夠刮一本，要說為什麼不能按"() {
    const p = await open(phone(), { slips: Array.from({ length: 988 }, () => [2000, 0]) });
    assert.ok(await p.locator(".sc-btn.is-line").isDisabled());
    assert.match(await p.locator(".sc-note").innerText(), /剩 12 張，不夠刮完一本/);
  },
  async "改了雞腿價錢馬上存圖，圖是新的，不會破"() {
    const p = await open(phone(), { slips: [[2000, 0]], hash: "#bill" });
    await p.getByText("存帳單圖").click();
    await cardReady(p);
    const old = await p.locator(".sc-peek img").getAttribute("src");
    await p.getByText("關掉").click();
    // 同一瞬間按兩顆，中間不留時間給它畫圖
    await p.evaluate(() => { document.querySelector("[aria-label='雞腿貴 5 元']").click(); document.querySelector(".is-bill .is-main").click(); });
    await p.waitForTimeout(30);
    assert.equal(await p.locator(".sc-peek img").count(), 0, "舊圖還在");
    assert.match(await p.locator(".sc-peek").innerText(), /正在畫圖/);
    await cardReady(p);
    assert.notEqual(await p.locator(".sc-peek img").getAttribute("src"), old);
  },
  async "畫不出圖，要說怎麼辦"() {
    const p = await open(phone(), { slips: [[2000, 0]], hash: "#bill", init: () => { HTMLCanvasElement.prototype.toBlob = (f) => f(null); } });
    await p.getByText("存帳單圖").click();
    await p.getByText("直接截帳單").waitFor({ timeout: 4000 });
  },
  async "舊瀏覽器沒有 roundRect，圖上的「模擬，不能兌獎」還是看得到"() {
    const p = await open(phone(), { slips: [[2000, 0]], hash: "#bill", init: () => { delete CanvasRenderingContext2D.prototype.roundRect; } });
    await p.getByText("存帳單圖").click();
    await cardReady(p);
    const dark = await p.evaluate(() => {
      const im = document.querySelector(".sc-peek img"), el = Object.assign(document.createElement("canvas"), { width: 1080, height: 1350 }), c = el.getContext("2d");
      c.drawImage(im, 0, 0);
      return [...c.getImageData(350, 237, 1, 1).data].slice(0, 3);
    });
    assert.ok(Math.max(...dark) < 90, `底色 ${dark}`);
  },
  async "LINE 裡面按下載、不能複製，都有說明"() {
    const p = await open(phone(), { slips: [[2000, 0]], hash: "#bill", init: () => { Object.defineProperty(navigator, "clipboard", { value: undefined }); document.execCommand = () => false; } });
    await p.getByText("存帳單圖").click();
    await cardReady(p);
    assert.match(await p.locator(".sc-peek").innerText(), /存不了就截圖/);
    await p.getByText("下載", { exact: true }).click();
    assert.match(await p.locator(".sc-peek").innerText(), /這個 App 裡面不能下載/);
    assert.ok(p.url().endsWith("/scratch-card#bill"));
    await p.getByText("關掉").click();
    await p.locator(".sc-rows summary").click();
    await p.getByText("複製整張表").click();
    await p.getByText("這裡不能複製").waitFor({ timeout: 2000 });
  },
  async "存圖視窗開著，Tab 鍵不會跑到後面"() {
    const p = await open(desk(), { slips: [[2000, 0]], hash: "#bill" });
    await p.getByText("存帳單圖").click();
    await cardReady(p);
    for (const key of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab"]) {
      await p.keyboard.press(key);
      assert.ok(await p.evaluate(() => !!document.activeElement.closest(".sc-peek")), key);
    }
    await p.keyboard.press("Escape");
    assert.equal(await p.locator(".sc-peek").count(), 0);
  },
  async "手機強制深色，按鈕的顏色不變"() {
    const shots = [];
    for (const dark of [false, true]) {
      const p = await open({ ...phone(), colorScheme: dark ? "dark" : "light" });
      if (dark) await (await p.context().newCDPSession(p)).send("Emulation.setAutoDarkModeOverride", { enabled: true });
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(900);
      shots.push((await p.locator(".sc-start span").screenshot()).toString("base64"));
    }
    assert.ok(shots[0] === shots[1], "深色時長得不一樣");
  },
  async "標題和票裡的字，橫放和放大字級都不會被切掉"() {
    const cut = () => {
      const out = [], vw = innerWidth;
      if (document.documentElement.scrollWidth > vw) out.push("超出畫面");
      for (const e of document.querySelectorAll(".sc-title:not(.is-small) span, .sc-picks button, .sc-start span")) {
        const r = e.getBoundingClientRect();
        if (r.right > vw + 1 || e.scrollWidth > e.clientWidth + 1) out.push(e.innerText);
      }
      const q = document.querySelector(".sc-panel").getBoundingClientRect();
      for (const e of document.querySelectorAll(".sc-said p")) {
        const r = e.getBoundingClientRect();
        if (r.top < q.top || r.bottom > q.bottom || e.scrollWidth > e.clientWidth + 1) out.push(e.innerText);
      }
      return out;
    };
    const kinds = [[phone(932, 430)], [desk(900, 600)], [phone(320, 568), 1.3], [phone(375, 667), 1.3], [phone(375, 667), 1.8], [phone(568, 320)], [phone(844, 390), 1.3]];
    await Promise.all(kinds.map(async ([kind, zoom]) => {
      for (const slips of [undefined, [[1000, 0], [1000, 0]], [[2000, 0], [2000, 100_000]]]) {
        const p = await open(kind, { slips, zoom });
        await p.waitForTimeout(250);
        assert.deepEqual(await p.evaluate(cut), [], `${kind.viewport.width}×${kind.viewport.height} ${zoom ?? 1} 倍`);
        await p.context().close();
      }
    }));
  },
  async "賺錢的帳單，也看得到有多少人輸"() {
    const p = await open(phone(), { slips: [[2000, 5000]], hash: "#bill" });
    const text = await p.getByTestId("bill").innerText();
    assert.match(text, /\+\$3,000\s+刮一樣多的 100 個人，\s*大約 71 個輸錢。/);
    assert.match(text, /實際入帳 \$0/);
    const q = await open(phone(), { slips: [[100, 0]], hash: "#bill" });
    assert.doesNotMatch(await q.getByTestId("bill").innerText(), /100 個人/);
    assert.match(await q.locator(".sc-tip").innerText(), /輸 \$100 以內：每 100 人約 67 個/);
  },
};

let bad = 0;
const queue = Object.entries(CASES).filter(([name]) => !process.argv[2] || name.includes(process.argv[2]));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let next; (next = queue.shift()); ) {
    try {
      await next[1]();
      console.log(`過　${next[0]}`);
    } catch (e) {
      bad++;
      console.log(`沒過　${next[0]}\n    ${String(e.message).split("\n").slice(0, 12).join("\n    ")}`);
    }
  }
}));
await b.close();
console.log(bad ? `${bad} 項沒過` : "全部通過");
process.exitCode = bad ? 1 : 0;
