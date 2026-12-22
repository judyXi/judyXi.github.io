// 用 iPhone 的瀏覽器引擎（WebKit）檢查「神明還沒吃完」。Windows 上也能跑，但不等於真的 iPhone。
// 網站本身沒有裝 Playwright，要另外指定位置：
//   PLAYWRIGHT=C:/某個資料夾/node_modules/playwright/index.mjs node scripts/offering-cat-webkit.mjs
import "./mini-game/ts.mjs";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const G = await import("../app/offering-cat/game.ts");
const { webkit } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");
const URL_ = `${process.env.SITE ?? "http://127.0.0.1:4371"}/offering-cat`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "offering-cat-cards");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await webkit.launch();

async function open(width, height, url = URL_, k = 1) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "zh-TW" });
  // WebKit 沒有 --mute-audio，用遊戲自己的靜音，測試的時候喇叭不出聲
  await ctx.addInitScript(() => { try { localStorage.setItem("judy-games:sound:v1", JSON.stringify({ muted: true, volume: 0 })); } catch {} });
  if (k !== 1) await ctx.addInitScript((k) => { const n = performance.now.bind(performance), t = n(); performance.now = () => t + (n() - t) * k; }, k);
  const p = await ctx.newPage();
  const problems = [];
  p.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  p.on("pageerror", (e) => problems.push(e.message));
  await p.goto(url);
  return { p, problems, close: () => ctx.close() };
}
const see = (p) => p.evaluate(() => {
  const e = document.querySelector(".oc-play");
  if (!e) return { phase: document.querySelector(".oc-result") ? "result" : "intro" };
  return { phase: e.dataset.phase, slots: [...e.querySelectorAll(".oc-slot")].map((x) => !!x.querySelector("img")), plate: !!e.querySelector(".oc-plate img"), arm: parseFloat(e.querySelector(".oc-arm").style.height) || 0, lucky: !!e.querySelector(".oc-cat[data-lucky]"), paused: !!document.querySelector("#oc-paused-title") };
});
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const CASES = {
  async "玩一整局，畫出結果卡"() {
    const { p, problems, close } = await open(390, 664, URL_, 2);
    await p.locator(".oc-btn-gold:not([disabled])").tap();
    let held = false, shot = false;
    const from = Date.now();
    for (;;) {
      assert.ok(Date.now() - from < 150_000, "一局玩了兩分半還沒結束");
      const s = await see(p);
      if (s.phase === "result") break;
      // 電腦太忙，遊戲會自己暫停。像真人一樣按繼續，不然會永遠等下去
      if (s.paused) { if (held) await p.mouse.up(); held = false; await p.locator(".oc-paused .oc-btn-gold").tap({ timeout: 2000 }).catch(() => {}); await sleep(200); continue; }
      const go = ["pray", "ring", "phone"].includes(s.phase);
      if (go && !held) {
        const i = s.slots.findIndex(Boolean);
        if (i >= 0) { await p.mouse.move(390 * G.SLOTS[i], 420); await p.mouse.down(); held = true; }
      } else if (held && (!go || (!s.plate && s.arm < 8))) { await p.mouse.up(); held = false; }
      if (s.lucky && s.plate && !shot) { shot = true; await sleep(250); await p.screenshot({ path: path.join(OUT, "webkit-lucky.png") }); }
      await sleep(15);
    }
    if (held) await p.mouse.up();
    await p.locator(".oc-cardbox img").waitFor();
    const size = await p.evaluate(() => { const i = document.querySelector(".oc-cardbox img"); return [i.naturalWidth, i.naturalHeight]; });
    assert.deepEqual(size, [1080, 1440]);
    await p.screenshot({ path: path.join(OUT, "webkit-result.png") });
    assert.deepEqual(problems, []);
    await close();
  },
  async "各種大小不會左右捲"() {
    for (const [w, h] of [[320, 568], [375, 553], [430, 740], [667, 331]]) {
      const { p, problems, close } = await open(w, h);
      await p.locator(".oc-btn-gold:not([disabled])").waitFor();
      assert.ok((await over(p)) <= 1, `開頭 ${w}`);
      await p.locator(".oc-btn-gold").tap();
      await p.locator(".oc-play").waitFor();
      await sleep(400);
      assert.ok((await over(p)) <= 1, `遊戲 ${w}`);
      await p.screenshot({ path: path.join(OUT, `webkit-play-${w}.png`) });
      assert.deepEqual(problems, []);
      await close();
    }
  },
  async "朋友的卡片打得開"() {
    const { p, problems, close } = await open(390, 664, `${URL_}?r=47-16-5-2-1-11-0`);
    await p.locator(".oc-cardbox img").waitFor();
    await p.screenshot({ path: path.join(OUT, "webkit-guest.png") });
    assert.match(await p.locator(".oc-cardbox img").getAttribute("alt"), /一隻雞/);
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
