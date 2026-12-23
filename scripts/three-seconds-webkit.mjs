// 用 iPhone 的瀏覽器引擎（WebKit）檢查「三秒台灣」。Windows 上也能跑，但不等於真的 iPhone。
// 網站本身沒有裝 Playwright，要另外指定位置：
//   PLAYWRIGHT=C:/某個資料夾/node_modules/playwright/index.mjs node scripts/three-seconds-webkit.mjs
import "./mini-game/ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { autoplay } from "./three-seconds-autoplay.mjs";

const G = await import("../app/three-seconds/game.ts");
const L = await import("../app/three-seconds/levels.ts");
const { posed } = await import("../app/three-seconds/pose.ts");
const { webkit } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");
const URL_ = `${process.env.SITE ?? "http://127.0.0.1:4379"}/three-seconds`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "three-seconds-cards");
fs.mkdirSync(OUT, { recursive: true });
if (!(await (await fetch(URL_)).text()).includes("<title>三秒台灣")) throw new Error(`${URL_} 不是「三秒台灣」，先看看這個埠是誰開的`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await webkit.launch();

async function open(width, height, url = URL_) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "zh-TW" });
  // WebKit 沒有靜音的開關，直接把遊戲設成靜音，測試才不會從喇叭出聲
  await ctx.addInitScript(() => localStorage.setItem("judy-games:sound:v1", JSON.stringify({ muted: true, volume: 0 })));
  const p = await ctx.newPage();
  const problems = [];
  p.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  p.on("pageerror", (e) => problems.push(e.message));
  await p.goto(url);
  await p.locator(".ts-btn-red:not([disabled])").waitFor();
  return { p, problems, close: () => ctx.close() };
}
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** 電腦忙的時候，遊戲會以為手機去做別的事而暫停，幫它按繼續 */
const until = async (p, f, what, ms = 60000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) {
    if (await p.evaluate(f)) return;
    if (await p.evaluate("!!document.querySelector('.ts-paused')")) await p.keyboard.press("Escape");
  }
  throw new Error(`等不到：${what}`);
};
const start = async (p, plan) => {
  await p.evaluate(autoplay());
  await p.evaluate(`(__auto.on = true, __auto.plan = ${plan}, 1)`);
  await p.locator(".ts-btn-red").tap();
  await p.locator(".ts-play").waitFor();
};

const CASES = {
  async "玩一整局，畫出結果卡"() {
    const { p, problems, close } = await open(390, 664);
    await start(p, "(g) => (g.n < 8 ? 'good' : 'idle')");
    await until(p, "!!document.querySelector('.ts-cardbox img')", "結果卡", 100000);
    assert.deepEqual(await p.evaluate(() => { const i = document.querySelector(".ts-cardbox img"); return [i.naturalWidth, i.naturalHeight]; }), [1080, 1440]);
    const d = G.decodeShare(await p.evaluate(() => JSON.parse(sessionStorage.getItem("three-seconds:last:v1")).r));
    assert.ok(d.n >= 6 && d.fails.length === 3, JSON.stringify(d));
    await p.screenshot({ path: path.join(OUT, "webkit-result.png") });
    const src = await p.locator(".ts-cardbox img").getAttribute("src");
    fs.writeFileSync(path.join(OUT, "webkit-card.png"), Buffer.from(src.split(",")[1], "base64"));
    assert.deepEqual(problems, []);
    await close();
  },
  async "十六關都畫得出來"() {
    const { p, problems, close } = await open(390, 664);
    await start(p, "() => 'idle'");
    for (const [i, id] of L.LEVEL_IDS.entries()) {
      await p.evaluate(([level, s, turn]) => { window.__auto.on = false; Object.assign(window.__auto.run, { level, s, turn, lives: 3, phase: "after", since: -1e9, missed: true }); }, [id, JSON.parse(JSON.stringify(posed(id, 0))), 1000 + i]);
      await until(p, `document.querySelector(".ts-play")?.dataset.level === "${id}"`, id);
      await sleep(150);
      // 畫布中間不能是空的
      const colors = await p.evaluate(() => { const cv = document.querySelector(".ts-play canvas"); const d = cv.getContext("2d").getImageData(0, cv.height * 0.3, cv.width, cv.height * 0.5).data; const s = new Set(); for (let k = 0; k < d.length; k += 404) s.add(`${d[k] >> 4},${d[k + 1] >> 4},${d[k + 2] >> 4}`); return s.size; });
      assert.ok(colors >= 4, `${id} 只有 ${colors} 種顏色`);
      if (i % 5 === 0) await p.screenshot({ path: path.join(OUT, `webkit-${id}.png`) });
    }
    assert.deepEqual(problems, []);
    await close();
  },
  async "各種大小不會左右捲"() {
    await Promise.all([[320, 568], [375, 553], [430, 740], [667, 331]].map(async ([w, h]) => {
      const { p, problems, close } = await open(w, h);
      assert.ok((await over(p)) <= 1, `開頭 ${w}`);
      await p.screenshot({ path: path.join(OUT, `webkit-intro-${w}.png`) });
      await start(p, "() => 'good'");
      await until(p, "document.querySelector('.ts-play')?.dataset.phase === 'play'", "第一關");
      assert.ok((await over(p)) <= 1, `遊戲 ${w}`);
      await p.screenshot({ path: path.join(OUT, `webkit-play-${w}.png`) });
      assert.deepEqual(problems, []);
      await close();
    }));
  },
  async "結果頁一放上去就被點到，成績還在"() {
    const { p, problems, close } = await open(390, 664);
    await p.evaluate(() => {
      window.__runs = 0;
      window.addEventListener("three-seconds:run", () => { window.__runs += 1; });
      new MutationObserver((_, o) => {
        const e = document.querySelector(".ts-result .ts-btn-red");
        if (!e) return;
        o.disconnect();
        window.__hit = true;
        e.click();
      }).observe(document, { childList: true, subtree: true });
    });
    await start(p, "() => 'idle'");
    await p.evaluate(() => { window.__auto.run.lives = 1; });
    await until(p, "window.__hit === true", "結果頁");
    await sleep(500);
    assert.equal(await p.evaluate("window.__runs"), 1, "直接跳進下一局");
    assert.ok(await p.evaluate("!!document.querySelector('.ts-result')"));
    assert.deepEqual(problems, []);
    await close();
  },
  async "朋友的卡片打得開，按下去就開始"() {
    const { p, problems, close } = await open(390, 664, `${URL_}?r=${G.encodeShare({ n: 14, fails: [{ id: "bill", why: 1 }] })}`);
    await p.locator(".ts-cardbox img").waitFor();
    assert.match(await p.locator(".ts-cardbox img").getAttribute("alt"), /撐了 14 關，大學生。最後敗給搶著付錢的阿姨/);
    await p.screenshot({ path: path.join(OUT, "webkit-guest.png") });
    await p.locator(".ts-btn-red").tap();
    await p.locator(".ts-play").waitFor();
    assert.deepEqual(problems, []);
    await close();
  },
};
let bad = 0;
await Promise.all(Object.entries(CASES).map(async ([name, run]) => {
  try { await run(); console.log(`✔ ${name}`); } catch (e) { bad += 1; console.log(`✖ ${name}：${e.message.split("\n").slice(0, 8).join("\n   ")}`); }
}));
await browser.close();
process.exitCode = bad ? 1 : 0;
