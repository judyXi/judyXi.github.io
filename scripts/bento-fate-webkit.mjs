// 用 iPhone 的瀏覽器引擎（WebKit）檢查「便當命盤」。Windows 上也能跑，但不等於真的 iPhone。
// 網站本身沒有裝 Playwright，要另外指定位置：
//   PLAYWRIGHT=C:/某個資料夾/node_modules/playwright/index.mjs node scripts/bento-fate-webkit.mjs
import "./mini-game/ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const F = await import("../app/bento-fate/fate.ts");
const { webkit } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");
const URL_ = `${process.env.SITE ?? "http://127.0.0.1:4380"}/bento-fate`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "bento-fate-cards");
fs.mkdirSync(OUT, { recursive: true });
if (!(await (await fetch(URL_)).text()).includes("<title>便當命盤")) throw new Error(`${URL_} 不是「便當命盤」，先看看這個埠是誰開的`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await webkit.launch();

async function open(width, height, url = URL_) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "zh-TW" });
  // WebKit 沒有靜音的開關，直接把遊戲設成靜音，測試才不會從喇叭出聲
  await ctx.addInitScript(() => {
    localStorage.setItem("judy-games:sound:v1", JSON.stringify({ muted: true, volume: 0 }));
    // 第一盒是隨機的，先寫好一份菜單，才按得到固定的菜。從朋友的網址來的，照朋友的命重抽
    if (!location.search.includes("r=") && !localStorage.getItem("bento-fate:record:v1")) localStorage.setItem("bento-fate:record:v1", JSON.stringify({ plays: 0, menus: [["egg", "trio", "drum", "cabbage", "tomato", "mapo", "milkfish", "kelp"]] }));
    window.addEventListener("bento-fate:run", (e) => { window.__g = e.detail; window.__runs = (window.__runs ?? 0) + 1; });
  });
  const p = await ctx.newPage();
  const problems = [];
  p.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  p.on("pageerror", (e) => problems.push(e.message));
  await p.goto(url);
  await p.locator(".bf-btn-red:not([disabled])").waitFor();
  return { p, problems, close: () => ctx.close() };
}
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** 電腦忙的時候，遊戲會以為手機去做別的事而暫停，幫它按繼續 */
const until = async (p, f, what, ms = 40000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) {
    if (await p.evaluate(f)) return;
    if (await p.evaluate("!!document.querySelector('.bf-paused')")) await p.keyboard.press("Escape");
  }
  throw new Error(`等不到：${what}`);
};
const start = async (p) => { await p.locator(".bf-btn-red").tap(); await until(p, "!!document.querySelector('.bf-play') && !!window.__g", "開始夾"); await sleep(500); };
/** 這裡沒辦法真的拖，改成直接送手指的事件：按住、移到格子、放開 */
const serve = async (p, k, cell, ms) => {
  const n = await p.evaluate("window.__g.items.length");
  const send = (type, sel, dy) => p.evaluate(([t, s, d]) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 + d })); }, [type, sel, dy]);
  await send("pointerdown", `[data-food="${k}"]`, 0);
  await sleep(ms);
  await send("pointermove", `[data-cell="${cell}"]`, 34);
  await sleep(60);
  await send("pointerup", `[data-cell="${cell}"]`, 34);
  await until(p, `window.__g.items.length === ${n + 1}`, `${k} 放進 ${cell}`);
};

const CASES = {
  async "玩一整盒，畫出結果卡"() {
    const { p, problems, close } = await open(390, 664);
    await start(p);
    await serve(p, "egg", "ming", 700);
    await serve(p, "drum", "guan", 300);
    await serve(p, "cabbage", "fu", 300);
    await serve(p, "sauce", "ming", 300);
    assert.deepEqual(await p.evaluate("window.__g.items.map((i) => i.k + i.cell)"), ["eggming", "drumguan", "cabbagefu", "sauceming"]);
    // 畫布上真的有畫東西
    const colors = await p.evaluate(() => { const cv = document.querySelector(".bf-box canvas"); const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; const s = new Set(); for (let k = 0; k < d.length; k += 404) s.add(`${d[k] >> 4},${d[k + 1] >> 4},${d[k + 2] >> 4}`); return s.size; });
    assert.ok(colors > 20, `便當只有 ${colors} 種顏色`);
    await p.screenshot({ path: path.join(OUT, "webkit-play.png") });
    await p.locator(".bf-close").tap();
    await until(p, "!!document.querySelector('.bf-look')", "阿姨看一眼");
    await sleep(500);
    await p.screenshot({ path: path.join(OUT, "webkit-look.png") });
    await until(p, "!!document.querySelector('.bf-cardbox img')", "結果卡");
    assert.deepEqual(await p.evaluate(() => { const i = document.querySelector(".bf-cardbox img"); return i.decode().then(() => [i.naturalWidth, i.naturalHeight]); }), [1080, 1440]);
    const d = F.decode(await p.evaluate(() => JSON.parse(sessionStorage.getItem("bento-fate:last:v1")).r));
    assert.equal(F.read(d).title, "滷蛋坐命");
    await p.screenshot({ path: path.join(OUT, "webkit-result.png") });
    const src = await p.locator(".bf-cardbox img").getAttribute("src");
    fs.writeFileSync(path.join(OUT, "webkit-card.png"), Buffer.from(src.split(",")[1], "base64"));
    // 停一下再按，可以馬上夾下一個
    await sleep(1300);
    await p.locator(".bf-btn-red").first().tap();
    await until(p, "window.__runs === 2 && !!document.querySelector('.bf-play')", "再夾一個");
    assert.deepEqual(problems, []);
    await close();
  },
  async "用點的也可以"() {
    const { p, problems, close } = await open(390, 664);
    await start(p);
    // 第一口自己飛到飯上；第二口夾起來等他點格子
    await p.locator('[data-food="kelp"]').tap();
    await until(p, "window.__g.items.length === 1 && window.__g.items[0].cell === 'ming' && !window.__g.held", "第一口自己到飯上");
    await p.locator('[data-food="egg"]').tap();
    await until(p, "window.__g.held?.k === 'egg'", "夾起來");
    await p.screenshot({ path: path.join(OUT, "webkit-held.png") });
    await p.locator('[data-cell="fu"]').tap();
    await until(p, "window.__g.items.length === 2 && window.__g.items[1].cell === 'fu'", "放進福德宮");
    assert.deepEqual(problems, []);
    await close();
  },
  async "各種大小不會左右捲"() {
    await Promise.all([[320, 568], [375, 553], [430, 740], [667, 331]].map(async ([w, h]) => {
      const { p, problems, close } = await open(w, h);
      assert.ok((await over(p)) <= 1, `開頭 ${w}`);
      await p.screenshot({ path: path.join(OUT, `webkit-intro-${w}.png`) });
      await start(p);
      await p.evaluate("(window.__g.t = 40000, 1)");
      await sleep(500);
      assert.ok((await over(p)) <= 1, `夾菜 ${w}`);
      const r = await p.evaluate(() => { const b = document.querySelector(".bf-box").getBoundingClientRect(), f = document.querySelector(".bf-close").getBoundingClientRect(); return [b.width, b.bottom - f.top, f.bottom - innerHeight]; });
      assert.ok(r[0] > 230 && r[1] <= 1 && r[2] <= 1, `${w}x${h} ${r}`);
      await p.screenshot({ path: path.join(OUT, `webkit-play-${w}.png`) });
      assert.deepEqual(problems, []);
      await close();
    }));
  },
  async "結果頁一放上去就被點到，結果還在"() {
    const { p, problems, close } = await open(390, 664);
    await p.evaluate(() => {
      new MutationObserver((_, o) => {
        const e = document.querySelector(".bf-result .bf-btn-red");
        if (!e) return;
        o.disconnect();
        window.__hit = true;
        e.click();
      }).observe(document, { childList: true, subtree: true });
    });
    await start(p);
    await serve(p, "egg", "ming", 300);
    await p.locator(".bf-close").tap();
    await until(p, "window.__hit === true", "結果頁");
    await sleep(500);
    assert.equal(await p.evaluate("window.__runs"), 1, "直接跳進下一盒");
    assert.ok(await p.evaluate("!!document.querySelector('.bf-result')"));
    assert.deepEqual(problems, []);
    await close();
  },
  async "朋友的便當打得開，按下去就開始"() {
    const code = F.encode({ rice: "white", seed: 3, saw: "quick", num: 9, items: [{ k: "mapo", cell: "ming", n: 4, x: 15, y: 15 }, { k: "chop", cell: "fu", n: 3, x: 15, y: 15 }] });
    const { p, problems, close } = await open(390, 664, `${URL_}?r=${code}`);
    await p.locator(".bf-cardbox img").waitFor();
    assert.match(await p.locator(".bf-cardbox img").getAttribute("alt"), /^麻婆豆腐坐命。口頭禪：你有沒有怎樣/);
    await p.screenshot({ path: path.join(OUT, "webkit-guest.png") });
    await start(p);
    assert.ok(!(await p.evaluate("window.__g.menu")).includes("mapo"), "朋友坐命的那一樣不要再賣");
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
