// 用 iPhone 的瀏覽器引擎（WebKit）檢查「憑記憶畫台灣」。Windows 上也能跑，但不等於真的 iPhone。
// 網站本身沒有裝 Playwright，要另外指定位置：
//   PLAYWRIGHT=C:/某個資料夾/node_modules/playwright/index.mjs node scripts/draw-taiwan-webkit.mjs
import "./mini-game/ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DRAWN, into } from "./draw-taiwan-shapes.mjs";

const G = await import("../app/draw-taiwan/game.ts");
const { webkit } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");
const URL_ = `${process.env.SITE ?? "http://127.0.0.1:4376"}/draw-taiwan`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "draw-taiwan-cards");
fs.mkdirSync(OUT, { recursive: true });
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
  return { p, problems, close: () => ctx.close() };
}
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function paint(p, shape, w, h) {
  const pts = into(DRAWN[shape], ...(w > h * 1.1 ? [w * 0.4, h * 0.06, w * 0.55, h * 0.88] : [w * 0.12, h * 0.2, w * 0.76, h * 0.58]));
  await p.mouse.move(...pts[0]);
  await p.mouse.down();
  for (const q of pts) await p.mouse.move(...q);
  await p.mouse.up();
}

const CASES = {
  async "畫一整局，畫出結果卡"() {
    const { p, problems, close } = await open(390, 664);
    await p.locator(".dt-btn-gold:not([disabled])").tap();
    await p.locator(".dt-play").waitFor();
    await sleep(400);
    await paint(p, "sweetpotato", 390, 664);
    await p.locator('.dt-play[data-stage="where"]').waitFor();
    await sleep(900);
    await p.screenshot({ path: path.join(OUT, "webkit-where.png") });
    await p.touchscreen.tap(90, 330);
    await p.locator('.dt-play[data-stage="show"]').waitFor();
    await sleep(3600);
    await p.screenshot({ path: path.join(OUT, "webkit-show.png") });
    await p.locator(".dt-cardbox img").waitFor({ timeout: 20000 });
    assert.deepEqual(await p.evaluate(() => { const i = document.querySelector(".dt-cardbox img"); return [i.naturalWidth, i.naturalHeight]; }), [1080, 1440]);
    // 換一個瀏覽器引擎，分數也要一樣
    const code = await p.evaluate(() => JSON.parse(sessionStorage.getItem("draw-taiwan:last:v1")).r);
    assert.equal(await p.locator(".dt-best b").textContent(), G.judge(G.decode(code)).score.toFixed(1));
    await p.screenshot({ path: path.join(OUT, "webkit-result.png") });
    const src = await p.locator(".dt-cardbox img").getAttribute("src");
    fs.writeFileSync(path.join(OUT, "webkit-card.png"), Buffer.from(src.split(",")[1], "base64"));
    assert.deepEqual(problems, []);
    await close();
  },
  async "各種大小不會左右捲"() {
    for (const [w, h] of [[320, 568], [375, 553], [430, 740], [667, 331]]) {
      const { p, problems, close } = await open(w, h);
      await p.locator(".dt-btn-gold:not([disabled])").waitFor();
      assert.ok((await over(p)) <= 1, `開頭 ${w}`);
      await p.locator(".dt-btn-gold").tap();
      await p.locator(".dt-play").waitFor();
      await sleep(400);
      await paint(p, "ball", w, h);
      await p.locator('.dt-play[data-stage="where"]').waitFor();
      await sleep(900);
      assert.ok((await over(p)) <= 1, `遊戲 ${w}`);
      await p.screenshot({ path: path.join(OUT, `webkit-where-${w}.png`) });
      assert.deepEqual(problems, []);
      await close();
    }
  },
  async "朋友的卡片打得開，選得到自己家"() {
    const d = { ring: G.pack(DRAWN.ball).ring, guess: null };
    const { p, problems, close } = await open(390, 664, `${URL_}?r=${G.encode(d)}`);
    await p.locator(".dt-cardbox img").waitFor();
    assert.match(await p.locator(".dt-cardbox img").getAttribute("alt"), new RegExp(`貢丸，${G.judge(d).score.toFixed(1)} 分`));
    await p.locator(".dt-homes button", { hasText: "基隆" }).tap();
    await p.locator(".dt-home .dt-hint", { hasText: "基隆" }).waitFor();
    await p.screenshot({ path: path.join(OUT, "webkit-guest.png") });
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
