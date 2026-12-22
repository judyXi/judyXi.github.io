// 用 WebKit（iPhone 瀏覽器的核心）和 Firefox 玩一小段。需要 Playwright，專案沒有裝，用環境變數指過去：
// PLAYWRIGHT=/路徑/node_modules/playwright/index.mjs node scripts/cat-can-webkit.mjs
// Windows 版 WebKit 放不出聲音，也不等於真的 iPhone，只能當作語法和排版的檢查。
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import "./cat-can-ts.mjs";
import { plan } from "./cat-can-robot.mjs";

const pw = await import(pathToFileURL(process.env.PLAYWRIGHT).href);
const { fairness } = await import("../app/cat-can/game.ts");
const URL_ = `${process.env.SITE ?? "http://127.0.0.1:4363"}/cat-can`;
const KEY = "cat-can:game:v1";
let bad = 0;
await Promise.all([["webkit", 390, 664], ["webkit", 844, 390], ["firefox", 390, 664]].map(async ([kind, width, height]) => {
  const name = `${kind} ${width}×${height}`;
  const b = await pw[kind].launch(kind === "firefox" ? { firefoxUserPrefs: { "media.volume_scale": "0.0" } } : {}); // 測試不出聲
  try {
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, ...(kind === "webkit" ? { isMobile: true, hasTouch: true } : {}) });
    const p = await c.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    // 記下頁面收到的每一筆，哪一盤切歪了才知道是刀的問題還是遊戲的問題
    await p.addInitScript(() => {
      window.__hand = [];
      for (const t of ["pointerdown", "pointerup", "pointercancel"]) addEventListener(t, (e) => {
        const m = document.querySelector(".cc-board svg")?.getScreenCTM();
        if (m) window.__hand.push([t.slice(7), Math.round((e.clientX - m.e) / m.a), Math.round((e.clientY - m.f) / m.d)]);
      }, true);
    });
    await p.goto(URL_);
    await p.locator(".cc-btn-start:not([disabled])").click();
    const odd = [];
    const saved = () => p.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), KEY);
    for (let i = 0; i < 6; i++) {
      await p.locator('.cc-play[data-phase="cut"]').waitFor();
      const how = plan(await saved());
      await p.evaluate(() => (window.__hand.length = 0));
      for (const pts of how.strokes) {
        const [a, z] = await p.evaluate((q) => { const m = document.querySelector(".cc-board svg").getScreenCTM(); return q.map(([x, y]) => [m.e + x * m.a, m.f + y * m.d]); }, pts);
        await p.mouse.move(...a);
        await p.mouse.down();
        await p.mouse.move((a[0] + z[0]) / 2, (a[1] + z[1]) / 2);
        await p.mouse.move(...z);
        await p.mouse.up();
      }
      await p.locator(".cc-verdict").waitFor();
      const got = fairness([(await saved()).log.at(-1)]);
      if (got < how.score * 100 - 8) odd.push(`第 ${i + 1} 盤 ${got}，要劃 ${JSON.stringify(how.strokes.map((q) => q.map((x) => x.map(Math.round))))}，頁面收到 ${JSON.stringify(await p.evaluate(() => window.__hand))}`);
      if (process.env.OUT && i === 4) await p.screenshot({ path: `${process.env.OUT}/${kind}-${width}.png` });
    }
    await p.locator('.cc-play[data-phase="cut"]').waitFor();
    // 剩 0.3 秒，接回來玩完
    await p.goto(new URL("/robots.txt", URL_).href);
    await p.evaluate((k) => sessionStorage.setItem(k, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(k)), left: 300 })), KEY);
    await p.goto(URL_);
    await p.locator(".cc-paused .cc-btn-main").click();
    const img = p.locator(".cc-cardbox img");
    await img.waitFor();
    assert.deepEqual(await img.evaluate(async (e) => (await e.decode(), [e.naturalWidth, e.naturalHeight])), [1080, 1440]);
    const g = await saved();
    assert.equal(g.log.length, 6);
    assert.ok(fairness(g.log) > 90, `公平度 ${fairness(g.log)}\n${odd.join("\n")}`);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "結果頁超出畫面");
    if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/${kind}-${width}-result.png` });
    assert.deepEqual(errors, []);
    console.log(`✔ ${name}：六盤都切得到，公平度 ${fairness(g.log)}，結果圖畫得出來`);
  } catch (e) {
    bad++;
    console.log(`✖ ${name}：${e.message.split("\n").slice(0, 6).join("\n   ")}`);
  } finally {
    await b.close();
  }
}));
process.exitCode = bad ? 1 : 0;
