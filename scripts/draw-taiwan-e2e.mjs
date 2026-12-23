// 用真的瀏覽器玩「憑記憶畫台灣」，專門做一些搗蛋的事。
// 先 npm run build、node scripts/preview.mjs 4376，再 node scripts/draw-taiwan-e2e.mjs
// 只跑其中幾項：node scripts/draw-taiwan-e2e.mjs away back
import "./mini-game/ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { launch, sleep, until, UA } from "./mini-game/browser.mjs";
import { DRAWN, into, seeded } from "./draw-taiwan-shapes.mjs";

const G = await import("../app/draw-taiwan/game.ts");
const L = await import("../app/draw-taiwan/lines.ts");
const { camFor, nearBox, placed } = await import("../app/draw-taiwan/scene.ts");
const SITE = process.env.SITE ?? "http://127.0.0.1:4376";
const URL_ = `${SITE}/draw-taiwan`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "draw-taiwan-cards");
const PHONE = { width: 390, height: 664 };
fs.mkdirSync(OUT, { recursive: true });

/** 讓網頁裡的時間走快一點。1 就是照真的時間 */
const speed = (p, k) => p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const n = performance.now.bind(performance), t = n(); performance.now = () => t + (n() - t) * ${k}; })()` });
const see = (p) => p.eval(`(() => {
  const e = document.querySelector(".dt-play");
  if (!e) return { stage: document.querySelector(".dt-result") ? "result" : document.querySelector(".dt-intro") ? "intro" : "none" };
  return { stage: e.dataset.stage, drawing: e.hasAttribute("data-drawing"), say: e.querySelector(".dt-bubble").textContent, title: e.querySelector("h1").textContent };
})()`);
const stage = (p, want, what = want, ms) => until(async () => { const s = await see(p); return s.stage === want && s; }, what, ms)
  .catch(async (e) => { throw new Error(`${e.message}。停在 ${JSON.stringify(await see(p))}，點過 ${JSON.stringify(await p.eval("window.__taps ?? null"))}`); });
const ready = (p) => until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.dt-btn-gold'))"), "開頭");
const start = async (p, url = URL_) => {
  await p.go(url);
  await ready(p);
  await p.tap(".dt-btn-gold");
  await stage(p, "draw", "開始畫");
  await sleep(150);
};
const touch = (p, type, points) => p.cdp("Input.dispatchTouchEvent", { type, touchPoints: points });
/** 用手指畫一筆。照順序送，不等每一點的回覆 */
async function stroke(p, points, { lift = true } = {}) {
  await touch(p, "touchStart", [{ x: points[0][0], y: points[0][1] }]);
  await Promise.all(points.slice(1).map(([x, y]) => touch(p, "touchMove", [{ x, y }])));
  if (lift) await touch(p, "touchEnd", []);
}
const place = async (p) => {
  const [w, h] = await p.eval("[innerWidth, innerHeight]");
  return w > h * 1.1 ? [w * 0.4, h * 0.06, w * 0.55, h * 0.88] : [w * 0.12, h * 0.2, w * 0.76, h * 0.58];
};
const paint = async (p, shape = "sweetpotato") => stroke(p, into(DRAWN[shape], ...(await place(p))));
/** 地圖上的位置在螢幕的哪裡 */
const spotOf = async (p, x, y) => {
  const [k, cx, cy] = (await p.eval("document.querySelector('.dt-play canvas').dataset.cam")).split(",").map(Number);
  return { x: x * k + cx, y: y * k + cy };
};
const tapMap = async (p, at) => { await touch(p, "touchStart", [at]); await sleep(40); await touch(p, "touchEnd", []); };
const setSize = (px) => `addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '${px}px'; })`;
const askedIsland = async (p) => G.ISLANDS.findIndex((s) => p && s.n === asked.get(p));
const asked = new WeakMap();
const where = async (p) => {
  const s = await stage(p, "where", "找離島");
  asked.set(p, s.title.replace("在哪裡？", ""));
  await sleep(600);
  return askedIsland(p);
};
const skip = async (p) => {
  await where(p);
  // 沒過的時候，看得出來是沒點到，還是點到了卻沒反應
  await p.eval("window.__taps = []; for (const k of ['touchstart', 'touchend', 'click', 'contextmenu']) addEventListener(k, (e) => window.__taps.push([k, String(e.target.className || e.target.tagName), Math.round(e.timeStamp)]), true)");
  await p.tap(".dt-skip");
  await stage(p, "show", "揭曉");
};
const cardReady = (p) => until(() => p.eval("!!document.querySelector('.dt-cardbox img')?.complete"), "結果卡", 20000);
const noOverflow = async (p, what) => {
  const bad = await p.eval(`(() => { const w = document.documentElement.clientWidth, h = innerHeight; const out = [];
    if (document.documentElement.scrollWidth > w + 1) out.push("整頁左右會捲 " + document.documentElement.scrollWidth + ">" + w);
    const play = document.querySelector(".dt-play");
    for (const e of (play ?? document.querySelector(".dt")).querySelectorAll("button, a, h1, h2, p, li, .dt-foot img")) {
      if (!e.offsetParent && getComputedStyle(e).position !== "fixed") continue;
      const r = e.getBoundingClientRect(); if (!r.width) continue;
      if (r.left < -1 || r.right > w + 1) out.push(e.className + "：" + e.textContent.slice(0, 12) + " " + Math.round(r.left) + "~" + Math.round(r.right));
      if (play && (r.top < -1 || r.bottom > h + 1)) out.push("上下超出 " + e.className + e.textContent.slice(0, 12) + " " + Math.round(r.top) + "~" + Math.round(r.bottom));
    }
    if (play) { const a = play.querySelector(".dt-title").getBoundingClientRect(), b = play.querySelector(".dt-foot").getBoundingClientRect(); if (a.bottom > b.top + 1 && a.right > b.left && b.right > a.left) out.push("標題壓到貓"); }
    return out; })()`);
  assert.deepEqual(bad, [], what);
};

const T = {
  async intro(b) {
    const p = await b.page(PHONE);
    await p.go(URL_);
    await ready(p);
    assert.equal(await p.eval("document.title"), "憑記憶畫台灣 — Judy's Blog");
    // 傳網址的時候，聊天室裡會看到這一句
    for (const k of ['name="description"', 'property="og:description"']) assert.equal(await p.eval(`document.querySelector('meta[${k}]').content`), "一筆畫完，放手就算分。沒畫好的縣市會掉到海裡，看看你家有沒有畫到。");
    assert.equal(await p.eval("document.querySelector('.dt-back').getAttribute('href')"), "/tools");
    assert.equal(await p.eval("document.querySelector('meta[property=\"og:image\"]').content"), "https://judyxi.github.io/images/draw-taiwan/share.png");
    const s = await p.spot(".dt-btn-gold");
    assert.ok(s.bottom < 664 && s.h >= 44, `開始鈕要在第一個畫面裡：${s.bottom}`);
    assert.ok(await p.eval("document.fonts.ready.then(() => document.fonts.check('20px \"Huninn Taiwan\"', '憑記憶畫台灣'))"), "字型沒載到");
    return p;
  },
  async "one-round"(b) {
    const p = await b.page(PHONE);
    await speed(p, 3);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "addEventListener('draw-taiwan:card', (e) => { window.__card = e.detail; })" });
    await start(p);
    await paint(p);
    const i = await where(p);
    assert.ok(i >= 0, "沒有問離島");
    // 點在真的那座島上
    await tapMap(p, await spotOf(p, G.islandAt[i].x, G.islandAt[i].y));
    await stage(p, "show", "揭曉");
    await stage(p, "result", "結果", 15000);
    await cardReady(p);
    const card = await p.eval("window.__card");
    assert.ok(card.font && card.lines <= 2 && card.wetLines === 1 && card.smallest >= 38 && card.art === 2, JSON.stringify(card));
    assert.ok(card.box.x0 > 0 && card.box.x1 < 1080 && card.box.y0 > 370 && card.box.y1 < 1300, JSON.stringify(card.box));
    const last = await p.eval("JSON.parse(sessionStorage.getItem('draw-taiwan:last:v1'))");
    const d = G.decode(last.r);
    const r = G.judge(d);
    assert.equal(d.guess.island, i);
    assert.ok(r.guess.km <= 5, `點在${G.ISLANDS[i].n}上面卻差 ${r.guess.km} 公里`);
    assert.equal(await p.eval("document.querySelector('.dt-best b').textContent"), r.score.toFixed(1), "畫面和代碼的分數要一樣");
    // 螢幕上畫的，跟直接拿形狀去算，分數要一樣
    const direct = G.judge({ ring: G.pack(DRAWN.sweetpotato).ring, guess: null }).score;
    assert.ok(Math.abs(r.score - direct) < 2, `手指畫 ${r.score}，直接算 ${direct}`);
    assert.equal(await p.eval("document.querySelectorAll('.dt-isles li[data-got]').length"), 1);
    assert.equal(await p.eval("document.querySelectorAll('.dt-shapes li[data-got]').length"), 1);
    const rec = await p.eval("JSON.parse(localStorage.getItem('draw-taiwan:record:v1'))");
    assert.deepEqual([rec.plays, rec.best, rec.found, rec.shapes], [1, r.score, [i], [r.shape]]);
    // 重新整理，結果還在
    await p.go(URL_);
    await cardReady(p);
    assert.equal(await p.eval("document.querySelector('.dt-best b').textContent"), r.score.toFixed(1));
    // 存下來的檔案真的是 1080×1440
    const file = path.join(OUT, "round.png");
    await sleep(2600);
    await p.download(file, () => p.tap(".dt-btn-dark"));
    const m = await sharp(file).metadata();
    assert.deepEqual([m.width, m.height], [1080, 1440]);
    // 再畫一次，這次畫好一點：破紀錄，問另一個島
    await p.tap(".dt-story .dt-btn-gold");
    await stage(p, "draw", "再畫一次");
    await sleep(150);
    await paint(p, "taiwan");
    assert.notEqual(await where(p), i, "連續問同一個島");
    await p.tap(".dt-skip");
    await stage(p, "result", "第二次結果", 15000);
    assert.match(await p.eval("document.querySelector('.dt-best').textContent"), /破紀錄，上次最高/);
    assert.equal(await p.eval("document.querySelector('.dt-story h1').textContent"), "你畫出來的，真的是台灣");
    return p;
  },
  async "real-time"(b) {
    // 照真的時間看一次揭曉，量畫面順不順
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__f = []; let l = 0; requestAnimationFrame(function f(t) { if (l) window.__f.push(t - l); l = t; requestAnimationFrame(f); })" });
    await start(p);
    await paint(p, "ball");
    await skip(p);
    await p.eval("window.__f.length = 0");
    const t = Date.now();
    await stage(p, "result", "結果", 15000);
    const took = (Date.now() - t) / 1000;
    const f = await p.eval("(() => { const f = [...window.__f].sort((a, b) => a - b); return { n: f.length, mid: f[f.length >> 1], p99: f[Math.floor(f.length * .99)] }; })()");
    console.log(`   揭曉 ${took.toFixed(1)} 秒，每格中位數 ${f.mid.toFixed(1)}ms，99% 在 ${f.p99.toFixed(1)}ms 內`);
    assert.ok(took > 7 && took < 11, `揭曉 ${took} 秒`);
    assert.ok(f.p99 < 60, JSON.stringify(f));
    return p;
  },
  async "slow-phone"(b) {
    // 把處理器放慢 6 倍，放手到看見島不能卡太久
    const p = await b.page(PHONE);
    await start(p);
    await p.cdp("Emulation.setCPUThrottlingRate", { rate: 6 });
    await p.eval("window.__t = 0; document.querySelector('.dt-play canvas').addEventListener('pointerup', () => { const t = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => { window.__t = performance.now() - t; })); }, true)");
    await paint(p, "ball");
    const ms = await until(() => p.eval("window.__t"), "放手之後的畫面", 15000);
    console.log(`   處理器慢 6 倍時，放手到畫面動起來 ${ms.toFixed(0)}ms`);
    assert.ok(ms < 900, `卡了 ${ms.toFixed(0)}ms`);
    return p;
  },
  async small(b) {
    const p = await b.page(PHONE);
    await start(p);
    await stroke(p, into(DRAWN.sweetpotato, 150, 300, 50, 60));
    await until(async () => L.TOO_SMALL.includes((await see(p)).say), "太小要提醒");
    await tapMap(p, { x: 200, y: 300 });
    await sleep(120);
    await stroke(p, Array.from({ length: 40 }, (_, i) => [60 + i * 6, 150 + i * 8]));
    await sleep(200);
    assert.equal((await see(p)).stage, "draw", "點一下、畫一條線都不能算");
    await paint(p);
    await where(p);
    return p;
  },
  async scribble(b) {
    const p = await b.page(PHONE);
    await speed(p, 3);
    await start(p);
    const rand = seeded(9);
    await stroke(p, Array.from({ length: 500 }, () => [20 + rand() * 350, 100 + rand() * 450]));
    await skip(p);
    await stage(p, "result", "亂塗也有結果", 15000);
    await cardReady(p);
    assert.match(await p.eval("document.querySelector('.dt-story h1').textContent"), /毛線球/);
    assert.ok(Number(await p.eval("document.querySelector('.dt-best b').textContent")) < 15, "亂塗不能高分");
    assert.match(await p.eval("document.querySelector('.dt-story').textContent"), /線疊來疊去，分數打了折/, "要說為什麼低分");
    return p;
  },
  async fingers(b) {
    // 畫到一半，另一根手指或手掌碰到螢幕，線不能跳過去
    const p = await b.page(PHONE);
    await speed(p, 3);
    await start(p);
    const pts = into(DRAWN.sweetpotato, ...(await place(p)));
    const at = ([x, y], id = 1) => ({ x, y, id });
    await touch(p, "touchStart", [at(pts[0])]);
    for (const q of pts.slice(1, 40)) await touch(p, "touchMove", [at(q)]);
    await touch(p, "touchStart", [at(pts[39]), { x: 20, y: 620, id: 2 }]);
    for (const q of pts.slice(40, 60)) await touch(p, "touchMove", [at(q), { x: 30, y: 610, id: 2 }]);
    await touch(p, "touchEnd", [{ x: 30, y: 610, id: 2 }]);
    await sleep(60);
    assert.ok((await see(p)).drawing, "放開第二根手指，不能算畫完");
    for (const q of pts.slice(60)) await touch(p, "touchMove", [at(q)]);
    await touch(p, "touchEnd", []);
    await skip(p);
    await stage(p, "result", "結果", 15000);
    const score = Number(await p.eval("document.querySelector('.dt-best b').textContent"));
    const direct = G.judge({ ring: G.pack(DRAWN.sweetpotato).ring, guess: null }).score;
    assert.ok(Math.abs(score - direct) < 2, `${score} 和 ${direct}`);
    return p;
  },
  async away(b) {
    const p = await b.page(PHONE);
    await start(p);
    const pts = into(DRAWN.sweetpotato, ...(await place(p)));
    await stroke(p, pts.slice(0, 50), { lift: false });
    assert.ok((await see(p)).drawing);
    assert.equal(await p.away(1200), "hidden");
    await touch(p, "touchCancel", []).catch(() => {});
    await sleep(150);
    const s = await see(p);
    assert.deepEqual([s.stage, s.drawing, s.say], ["draw", false, L.CAT.slip]);
    // 揭曉的時候跳走，回來要接著播
    await paint(p);
    await skip(p);
    await sleep(700);
    await p.away(3000);
    assert.equal((await see(p)).stage, "show", "離開的時候不能自己播完");
    await stage(p, "result", "回來接著播完", 15000);
    return p;
  },
  async cancel(b) {
    // 來電或系統手勢把觸控搶走
    const p = await b.page(PHONE);
    await start(p);
    await stroke(p, into(DRAWN.sweetpotato, ...(await place(p))).slice(0, 60), { lift: false });
    await touch(p, "touchCancel", []);
    await until(async () => (await see(p)).say === L.CAT.slip, "手滑了");
    await paint(p);
    await where(p);
    await touch(p, "touchStart", [{ x: 80, y: 300 }]);
    await touch(p, "touchCancel", []);
    await sleep(150);
    assert.equal((await see(p)).stage, "where", "被搶走的那一下不能算答案");
    return p;
  },
  async rotate(b) {
    const p = await b.page(PHONE);
    await start(p);
    // 畫到一半轉方向：重畫
    await stroke(p, into(DRAWN.sweetpotato, ...(await place(p))).slice(0, 50), { lift: false });
    await p.size(844, 390);
    await until(async () => (await see(p)).say === L.CAT.turned, "畫面轉了");
    await touch(p, "touchEnd", []);
    await noOverflow(p, "橫的畫");
    await sleep(150);
    await paint(p);
    const i = await where(p);
    // 找離島和揭曉的時候轉來轉去
    for (const [w, h] of [[390, 664], [844, 390], [320, 480], [664, 320]]) {
      await p.size(w, h);
      await sleep(250);
      await noOverflow(p, `找離島 ${w}x${h}`);
      const at = await spotOf(p, G.islandAt[i].x, G.islandAt[i].y);
      assert.ok(at.x > 0 && at.x < w && at.y > 0 && at.y < h, `${w}x${h} 島在畫面外 ${JSON.stringify(at)}`);
    }
    await tapMap(p, await spotOf(p, G.islandAt[i].x, G.islandAt[i].y));
    await stage(p, "show");
    await p.size(390, 664);
    await sleep(1500);
    await noOverflow(p, "揭曉");
    await stage(p, "result", "結果", 15000);
    const d = G.decode(await p.eval("JSON.parse(sessionStorage.getItem('draw-taiwan:last:v1')).r"));
    assert.ok(G.judge(d).guess.km <= 6, `轉過方向之後點的位置要準：${G.judge(d).guess.km}`);
    return p;
  },
  async "double-start"(b) {
    const p = await b.page(PHONE);
    await p.go(URL_);
    await ready(p);
    const s = await p.spot(".dt-btn-gold");
    for (let i = 0; i < 6; i++) await p.tapAt(s.x, s.y);
    await sleep(300);
    assert.equal((await see(p)).stage, "draw");
    assert.equal(await p.eval("document.querySelectorAll('.dt-play').length"), 1);
    await paint(p);
    await where(p);
    return p;
  },
  async mash(b) {
    // 揭曉時一直點是快轉；點到結果頁出現還在點，不能按到剛出現的按鈕
    const log = "window.__share = 0; navigator.share = async () => { window.__share++; }; addEventListener('click', (e) => { const k = 'mash'; sessionStorage.setItem(k, JSON.stringify([...JSON.parse(sessionStorage.getItem(k) ?? '[]'), Math.round(performance.timeOrigin + e.timeStamp)])); }, true)";
    for (let attempt = 1; ; attempt++) {
      const p = await b.page(PHONE);
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: log });
      await start(p);
      await paint(p);
      await skip(p);
      const t = Date.now();
      const spots = [[100, 560], [290, 560], [60, 90], [195, 600]];
      const tap = (i) => [touch(p, "touchStart", [{ x: spots[i % 4][0], y: spots[i % 4][1] }]), touch(p, "touchEnd", [])];
      for (let i = 0; (await see(p)).stage !== "result"; i++) { await Promise.all(tap(i)); await sleep(60); }
      const show = (Date.now() - t) / 1000;
      await p.eval("sessionStorage.setItem('mash', '[]')");
      const from = Date.now();
      const taps = [];
      for (let i = 0; i < 24; i++) { taps.push(...tap(i)); await sleep(70); }
      await Promise.all(taps);
      const at = await p.eval("JSON.parse(sessionStorage.getItem('mash'))");
      const gap = Math.max(...at.map((v, i) => v - (at[i - 1] ?? from)));
      // 電腦太忙，點擊之間隔太久就不算連點，這一次不能拿來判斷
      if (gap > 380 && attempt < 4) { await p.close(); continue; }
      assert.ok(gap <= 380, `四次都點不快，最久隔 ${gap}ms，這項沒有驗到`);
      assert.ok(at.length >= 20, `只點到 ${at.length} 下`);
      assert.equal(await p.eval("location.pathname"), "/draw-taiwan");
      assert.equal(await p.eval("window.__share"), 0);
      assert.equal((await see(p)).stage, "result");
      assert.ok(show < 5, `連點要快轉，花了 ${show} 秒`);
      console.log(`   第 ${attempt} 次：快轉後 ${show.toFixed(1)} 秒到結果，連點 ${at.length} 下，最久隔 ${gap}ms，都沒有按到`);
      await sleep(1200);
      await cardReady(p);
      await p.tap(".dt-cardbtns button");
      await until(() => p.eval("window.__share === 1"), "傳給朋友");
      return p;
    }
  },
  async quit(b) {
    const p = await b.page(PHONE);
    for (const upto of ["draw", "where", "show"]) {
      await start(p);
      if (upto !== "draw") { await paint(p); await where(p); }
      if (upto === "show") { await p.tap(".dt-skip"); await sleep(900); }
      await p.tap(".dt-bar button");
      await stage(p, "intro", `${upto} 的時候離開`);
      assert.equal(await p.eval("document.documentElement.classList.contains('dt-lock')"), false);
      assert.equal(await p.eval("document.querySelector('header').hasAttribute('inert')"), false);
    }
    assert.equal(await p.eval("localStorage.getItem('draw-taiwan:record:v1')"), null, "沒畫完不能留紀錄");
    return p;
  },
  async back(b) {
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    await start(p);
    await p.eval("history.back()");
    await until(() => p.eval("location.pathname === '/tools'"), "上一頁");
    await sleep(300);
    assert.equal(await p.eval("document.documentElement.classList.contains('dt-lock')"), false);
    await p.eval("history.forward()");
    await until(() => p.eval("location.pathname === '/draw-taiwan' && document.readyState === 'complete'"), "下一頁");
    await until(async () => ["intro", "draw"].includes((await see(p)).stage), "回來還能玩");
    return p;
  },
  async sizes(b) {
    const code = G.encode({ ring: G.pack(DRAWN.ball).ring, guess: null });
    await Promise.all([[320, 480, true], [360, 560, true], [390, 844, true], [768, 1024, true], [1280, 720, false], [1920, 1080, false]].map(async ([w, h, isTouch]) => {
      const p = await b.page({ width: w, height: h, touch: isTouch, dpr: 1 });
      await p.go(URL_); await ready(p); await sleep(300);
      await noOverflow(p, `開頭 ${w}x${h}`);
      const s = await p.spot(".dt-btn-gold");
      if (h >= 560) assert.ok(s.bottom <= h, `開頭 ${w}x${h} 按鈕在第一個畫面外：${s.bottom}`);
      await p.shot(path.join(OUT, `intro-${w}.png`));
      await p.tap(".dt-btn-gold");
      await stage(p, "draw");
      await sleep(200);
      await noOverflow(p, `畫 ${w}x${h}`);
      if (isTouch) await paint(p, "ball");
      else {
        const pts = into(DRAWN.ball, ...(await place(p)));
        const mouse = (type, [x, y]) => p.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1 });
        await mouse("mousePressed", pts[0]);
        for (const q of pts) await mouse("mouseMoved", q);
        await mouse("mouseReleased", pts[0]);
      }
      await where(p);
      await noOverflow(p, `找離島 ${w}x${h}`);
      await p.shot(path.join(OUT, `where-${w}.png`));
      await p.tap(".dt-skip");
      await sleep(4100);
      await noOverflow(p, `揭曉 ${w}x${h}`);
      await p.shot(path.join(OUT, `show-${w}.png`));
      await p.go(`${URL_}?r=${code}`); await cardReady(p);
      await noOverflow(p, `朋友的卡 ${w}x${h}`);
      await p.shot(path.join(OUT, `guest-${w}.png`));
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async "big-text"(b) {
    // 手機字級調到很大。開頭也要看：標題、聲音鈕、開始鈕都不能被切掉
    for (const [w, px] of [[320, 24], [360, 32], [390, 26], [430, 32]]) {
      const q = await b.page({ width: w, height: 740 });
      await q.cdp("Page.addScriptToEvaluateOnNewDocument", { source: setSize(px) });
      await q.go(URL_); await ready(q); await sleep(300);
      await noOverflow(q, `大字開頭 ${w} 寬、${px}px`);
      await q.shot(path.join(OUT, `big-intro-${w}.png`));
      await q.tap(".dt-btn-gold");
      await stage(q, "draw");
      await sleep(200);
      await noOverflow(q, `大字畫布 ${w} 寬、${px}px`);
      await q.close();
    }
    // Android 的 LINE、Facebook 內建瀏覽器會照系統字級，直接把每個字放大
    for (const [w, zoom] of [[360, 130], [390, 160], [412, 115]]) {
      const q = await b.page({ width: w, height: 740 });
      await q.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener('DOMContentLoaded', () => { document.documentElement.style.setProperty('-webkit-text-size-adjust', '${zoom}%', 'important'); })` });
      await q.go(URL_); await ready(q); await sleep(300);
      await noOverflow(q, `系統字級 ${zoom}%，開頭 ${w} 寬`);
      await q.shot(path.join(OUT, `zoom-intro-${w}.png`));
      await q.tap(".dt-btn-gold");
      await stage(q, "draw");
      await paint(q);
      await where(q);
      await noOverflow(q, `系統字級 ${zoom}%，找離島 ${w} 寬`);
      await q.close();
    }
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: setSize(26) });
    await start(p);
    await noOverflow(p, "大字，畫");
    await paint(p, "ball");
    await where(p);
    await noOverflow(p, "大字，找離島");
    await p.shot(path.join(OUT, "big-where.png"));
    await p.tap(".dt-skip");
    await sleep(4000);
    await noOverflow(p, "大字，揭曉");
    await p.shot(path.join(OUT, "big-show.png"));
    await stage(p, "result", "結果", 15000);
    await cardReady(p);
    await noOverflow(p, "大字，結果");
    await p.shot(path.join(OUT, "big-result.png"), true);
    return p;
  },
  async guest(b) {
    const p = await b.page(PHONE);
    const d = { ring: G.pack(DRAWN.ball).ring, guess: null };
    const r = G.judge(d);
    await p.go(`${URL_}?r=${G.encode(d)}`);
    await cardReady(p);
    assert.match(await p.eval("document.querySelector('.dt-cardbox img').alt"), new RegExp(`貢丸，${r.score.toFixed(1)} 分`));
    assert.equal(await p.eval("document.querySelector('.dt-home h2').textContent"), "你家有畫到嗎？");
    // 選自己家
    const pick = async (n) => {
      const at = await p.eval(`[...document.querySelectorAll('.dt-homes button')].findIndex((e) => e.textContent === ${JSON.stringify(n)})`);
      await p.tap(".dt-homes button", at);
      return until(() => p.eval(`(t => t.includes(${JSON.stringify(n)}) && t)(document.querySelector('.dt-home .dt-hint').textContent)`), n);
    };
    const wet = G.wetOf(r)[0];
    assert.equal(await pick(wet), L.homeLine(wet, r.counties.find((c) => c.n === wet).dry));
    assert.equal(await pick("南投"), "南投完整上岸，一坪都沒少。");
    assert.match(await pick("澎湖"), /本來就四面都是海/);
    await p.tap(".dt-story .dt-btn-gold");
    await stage(p, "draw", "換我畫");
    assert.equal(await p.eval("location.search"), "", "網址要清掉，不然重新整理又回到朋友的卡");
    // 網址少了幾個字：不能冒出一張朋友沒畫過的圖，也要說為什麼看不到
    const good = G.encode(d);
    const torn = "(document.querySelector('.dt-intro-torn')?.textContent ?? '')";
    for (const bad of ["zzz", "1-", "1-WWWWWWWWWWWWWWWWWW", "%F0%9F%90%B1", "", "<script>", "1".repeat(5000), good.slice(0, -2), good.slice(0, 60), good.replace(/.$/, (c) => (c === "a" ? "b" : "a"))]) {
      await p.go(`${URL_}?r=${encodeURIComponent(bad)}`);
      await ready(p);
      assert.equal((await see(p)).stage, "intro", bad.slice(0, 20));
      const said = await p.eval(torn);
      if (bad) assert.match(said, /朋友的圖沒有傳完整/, bad.slice(0, 20));
      else assert.equal(said, "");
      await noOverflow(p, `網址壞掉 ${bad.slice(0, 20)}`);
    }
    await p.shot(path.join(OUT, "torn.png"));
    await p.tap(".dt-btn-gold");
    await stage(p, "draw", "網址壞掉也能自己畫");
    // 後面黏到句號，還是打得開
    await p.go(`${URL_}?r=${good}${encodeURIComponent("。")}`);
    await cardReady(p);
    return p;
  },
  async islands(b) {
    // 七個離島都要點得中。以前綠島、蘭嶼、小琉球點在正中間也會說差六十公里以上
    const all = G.ISLANDS.map((_, i) => i);
    await Promise.all([[0, 1, 2, 3], [4, 5, 6]].map(async (list) => {
      const p = await b.page(PHONE);
      await speed(p, 4);
      await p.go(URL_);
      for (const i of list) {
        // 只剩這一個沒找到，下一局就會問它
        await p.eval(`sessionStorage.clear(); localStorage.setItem("draw-taiwan:record:v1", ${JSON.stringify(JSON.stringify({ best: 1, plays: 1, shapes: [], found: all.filter((v) => v !== i), asked: null }))})`);
        await start(p);
        await paint(p);
        assert.equal(await where(p), i);
        await tapMap(p, await spotOf(p, G.islandAt[i].x, G.islandAt[i].y));
        await stage(p, "result", "結果", 15000);
        const r = G.judge(G.decode(await p.eval("JSON.parse(sessionStorage.getItem('draw-taiwan:last:v1')).r")));
        assert.ok(r.guess.km <= 5, `點在${G.ISLANDS[i].n}正中間，卻說差 ${r.guess.km} 公里`);
        assert.equal(await p.eval("document.querySelectorAll('.dt-isles li[data-got]').length"), 7);
      }
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async cards(b) {
    // 每一種結果卡：名字不能蓋到別的東西，島不能碰到貓、泡泡、旁邊的圖和離島框
    const turned = (r, deg) => { const a = (deg * Math.PI) / 180; return r.map((v, i) => (i % 2 ? r[i - 1] * Math.sin(a) + v * Math.cos(a) : v * Math.cos(a) - r[i + 1] * Math.sin(a))); };
    const list = [...Object.entries(DRAWN), ["歪 45 度", turned(DRAWN.taiwan, 45)], ["歪 90 度", turned(DRAWN.taiwan, 90)], ["歪 -20 度", turned(DRAWN.taiwan, -20)], ["一條橫的", turned(DRAWN.tempura, 80)], ["上下顛倒", DRAWN.taiwan.map((v, i) => (i % 2 ? -v : v))]];
    await Promise.all([0, 1].map(async () => {
      const p = await b.page(PHONE);
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "addEventListener('draw-taiwan:card', (e) => { window.__card = e.detail; })" });
      while (list.length) {
        const [n, shape] = list.shift();
        await p.go(`${URL_}?r=${G.encode({ ring: G.pack(shape).ring, guess: null })}`);
        const c = await until(() => p.eval("window.__card"), `${n} 的卡片`, 20000);
        // 毛線球的線到處都是，最多只能有一個名字壓到線頭
        assert.ok(c.covered.length <= (n === "yarn" ? 1 : 0), `${n}：縣市名字蓋到東西 ${c.covered}`);
        assert.deepEqual(c.hit, [], `${n}：島碰到東西`);
        assert.ok(c.lines <= 2 && c.wetLines === 1 && c.smallest >= 38 && c.art === 2, `${n} ${JSON.stringify(c)}`);
        assert.ok(c.box.x0 > 0 && c.box.x1 < 1080 && c.box.y0 > 370, `${n} ${JSON.stringify(c.box)}`);
        const src = await until(() => p.eval("document.querySelector('.dt-cardbox img')?.src"), "圖");
        fs.writeFileSync(path.join(OUT, `card-${n}.png`), Buffer.from(src.split(",")[1], "base64"));
      }
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async return(b) {
    // 玩完去總頁看一下再按上一頁，結果卡要跟剛才一模一樣。以前島會跑到別的位置
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__cards = []; addEventListener('draw-taiwan:card', (e) => { window.__cards.push(e.detail); })" });
    await speed(p, 3);
    await start(p);
    await paint(p);
    await skip(p);
    await stage(p, "result", "結果", 15000);
    await cardReady(p);
    const look = () => p.eval("[document.querySelector('.dt-cardbox img').src, document.querySelector('.dt-best b').textContent]");
    const before = await look();
    await sleep(2600);
    await p.tap(".dt-back");
    await until(() => p.eval("location.pathname === '/tools'"), "工具總頁");
    await sleep(500);
    await p.eval("history.back()");
    await until(() => p.eval("location.pathname === '/draw-taiwan'"), "上一頁");
    await cardReady(p);
    const [first, last] = await p.eval("[window.__cards[0], window.__cards.at(-1)]");
    assert.equal(await p.eval("window.__cards.length"), 2, "結果卡重複畫了，會浪費電");
    for (const k of ["x0", "y0", "x1", "y1"]) assert.ok(Math.abs(first.box[k] - last.box[k]) < 1, `島跑掉了：${JSON.stringify([first.box, last.box])}`);
    const after = await look();
    assert.equal(after[1], before[1]);
    // 顯示卡畫兩次，偶爾會有一兩個點差 1，眼睛看不出來，不算
    const [one, two] = await Promise.all([before[0], after[0]].map((u) => sharp(Buffer.from(u.split(",")[1], "base64")).raw().toBuffer()));
    assert.equal(one.length, two.length);
    let off = 0;
    for (let i = 0; i < one.length; i++) if (one[i] !== two[i]) off += Math.abs(one[i] - two[i]) > 2 ? 1000 : 1;
    assert.ok(off < 100, `結果卡跟剛才不一樣：${off}`);
    return p;
  },
  async flicker(b) {
    // 貓換一句話，泡泡的高度會變。畫布的大小沒變就不能重設，一重設整個畫面會閃一格空白
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `window.__wipe = [];
      for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k);
        Object.defineProperty(HTMLCanvasElement.prototype, k, { ...d, set(v) { if (this.closest('.dt-play')) window.__wipe.push([k, d.get.call(this), v]); d.set.call(this, v); } }); }` });
    await speed(p, 2);
    await start(p);
    await paint(p, "ball");
    await skip(p);
    await stage(p, "result", "結果", 15000);
    const wipe = await p.eval("window.__wipe");
    assert.ok(wipe.length >= 2, "沒有量到畫布");
    assert.deepEqual(wipe.filter(([, was, now]) => was === now), [], "大小沒變卻清空畫布");
    return p;
  },
  async flag(b) {
    // 拉近看本島的時候，插在遠方的旗子不能切一半露在畫面邊邊；拉遠之後要回來
    const red = async (p, name) => {
      const file = path.join(OUT, `flag-${name}.png`);
      await p.shot(file);
      const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let n = 0;
      for (let i = 0; i < data.length; i += info.channels) if (data[i] > 190 && data[i + 1] < 90 && data[i + 2] < 80) n++;
      return n;
    };
    const ring = G.pack(DRAWN.sweetpotato).ring;
    const mine = placed(ring, G.judge({ ring, guess: null }));
    const watch = async (name, at) => {
      const p = await b.page(PHONE);
      await start(p);
      await paint(p);
      await where(p);
      const q = at && await spotOf(p, at.x, at.y);
      if (at) await tapMap(p, q);
      else await p.tap(".dt-skip");
      await stage(p, "show", "揭曉");
      await sleep(2900);
      const close = await red(p, `${name}-close`);
      const [top, low] = await p.eval("['.dt-head', '.dt-foot'].map((s, i) => { const r = document.querySelector(s).getBoundingClientRect(); return i ? r.top : r.bottom; })");
      await until(async () => /公里|神準|到齊/.test((await see(p)).say), "拉遠之後", 15000);
      await sleep(300);
      const wide = await red(p, `${name}-wide`);
      await p.close();
      return { close, wide, top, low, q, near: camFor(nearBox(mine), { x: 10, y: top + 6, w: PHONE.width - 20, h: low - top - 10 }) };
    };
    const none = await watch("none", null);
    // 拉近之後會剛好壓在畫面左邊邊上的那個位置
    const far = await watch("far", { x: (3 - none.near.x) / none.near.k, y: (300 - none.near.y) / none.near.k });
    assert.ok(none.close > 300, `沒有拍到紅色的海岸線：${none.close}`);
    assert.ok(Math.abs(far.close - none.close) < 60, `拉近的時候多了紅色的東西：${JSON.stringify([none, far])}`);
    assert.ok(far.wide > none.wide + 60, `拉遠之後旗子沒有回來：${far.wide} 和 ${none.wide}`);
  },
  async contrast(b) {
    // 高對比模式：畫布上的字還是遊戲的顏色，底下不能冒出整塊的黑底或白底把島蓋住
    const p = await b.page(PHONE);
    await p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] });
    await start(p);
    await paint(p);
    await where(p);
    const bg = await p.eval("[...document.querySelectorAll('.dt-play .dt-head, .dt-play .dt-title, .dt-play .dt-title h1, .dt-play .dt-title p, .dt-play .dt-title span')].map((e) => [e.className || e.tagName, getComputedStyle(e).backgroundColor, getComputedStyle(e).forcedColorAdjust])");
    for (const [n, color] of bg) assert.match(color, /rgba\(.*, 0\)|transparent/, `${n} 有底色 ${color}`);
    for (const [n, , adjust] of bg) assert.equal(adjust, "none", `${n} 的字會被換成系統的顏色，底下再墊一塊`);
    return p;
  },
  async hop(b) {
    // 貓的泡泡變高變矮的時候，地圖要慢慢讓開，不能一格就跳大跳小
    const p = await b.page({ width: 320, height: 480 });
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `window.__k = []; let last = 0; const o = CanvasRenderingContext2D.prototype.scale;
      CanvasRenderingContext2D.prototype.scale = function (k, y) { const t = performance.now(); if (this.canvas.closest('.dt-play') && k < .5 && t - last > 4) { last = t; window.__k.push([t, k, document.querySelector('.dt-play').dataset.stage]); } return o.call(this, k, y); };` });
    await start(p);
    await paint(p, "ball");
    await where(p);
    await sleep(900);
    await p.eval("window.__k = window.__k.slice(-1)");
    await p.tap(".dt-skip");
    await stage(p, "show", "揭曉");
    await sleep(5200);
    const k = await p.eval("window.__k");
    assert.ok(k.length > 60, `只量到 ${k.length} 格`);
    // 一格 17 毫秒，換算成每一格最多變多少
    const jumps = k.slice(1).map(([t, v], i) => Math.abs(v / k[i][1] - 1) / Math.max(1, (t - k[i][0]) / 17));
    assert.ok(Math.max(...jumps) < 0.08, `地圖一格就變了 ${(Math.max(...jumps) * 100).toFixed(0)}%`);
    return p;
  },
  async poster(b) {
    // 開頭的貓、鉛筆和島要一起放大縮小，筆尖才會停在海岸線上
    const at = [];
    for (const [w, h] of [[320, 568], [390, 664], [768, 1024], [1280, 720], [1920, 1080]]) {
      const p = await b.page({ width: w, height: h, touch: w < 1000, dpr: 1 });
      await p.go(URL_); await ready(p); await sleep(200);
      at.push(await p.eval(`(() => { const [m, c] = ['.dt-poster-in svg path', '.dt-poster-in img'].map((s) => document.querySelector(s).getBoundingClientRect());
        return [(c.x - m.x) / m.width, (c.y - m.y) / m.height, c.width / m.width]; })()`));
      await p.close();
    }
    for (const v of at) v.forEach((n, i) => assert.ok(Math.abs(n - at[0][i]) < 0.012, `貓和島的相對位置會跑掉：${JSON.stringify(at.map((a) => a.map((x) => Number(x.toFixed(3)))))}`));
  },
  async pinch(b) {
    // 先用兩根手指把網頁放大，再按開始：要縮得回來，縮回來之後照樣能畫
    const p = await b.page(PHONE);
    await p.go(URL_); await ready(p);
    const scale = () => p.eval("visualViewport.scale");
    const pinch = async (x, y, from, to) => {
      const two = (d) => [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }];
      await touch(p, "touchStart", two(from));
      for (let i = 1; i <= 12; i++) { await touch(p, "touchMove", two(from + ((to - from) * i) / 12)); await sleep(16); }
      await touch(p, "touchEnd", []);
      await sleep(300);
    };
    await pinch(195, 330, 40, 110);
    assert.ok((await scale()) > 1.5, `沒有放大，這項沒驗到：${await scale()}`);
    await p.eval("document.querySelector('.dt-btn-gold').click()");
    await stage(p, "draw", "放大之後開始");
    await sleep(200);
    for (let i = 0; i < 3 && (await scale()) > 1.02; i++) await pinch(195, 400, 150, 30);
    assert.ok((await scale()) <= 1.02, `縮不回來，停在 ${await scale()} 倍`);
    await sleep(200);
    assert.equal(await p.eval("getComputedStyle(document.querySelector('.dt-play canvas')).touchAction"), "none", "縮回來之後，兩根手指不能再縮放");
    await paint(p);
    await where(p);
    return p;
  },
  async storage(b) {
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    for (const v of ["{", "null", "[]", '{"best":"x","shapes":[1,"no"],"found":[{},99],"plays":-3,"asked":77}', '{"r":5,"b":"x"}', "🐱"]) {
      await p.eval(`localStorage.setItem("draw-taiwan:record:v1", ${JSON.stringify(v)}); sessionStorage.setItem("draw-taiwan:last:v1", ${JSON.stringify(v)})`);
      await p.go(URL_); await ready(p);
      assert.equal((await see(p)).stage, "intro", v);
    }
    await p.tap(".dt-btn-gold");
    await stage(p, "draw", "紀錄壞掉也能開始");
    const q = await b.page(PHONE);
    await q.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new Error('no'); } })" });
    await speed(q, 4);
    await start(q);
    await paint(q);
    await skip(q);
    await stage(q, "result", "結果", 15000);
    await cardReady(q);
    assert.deepEqual(q.problems, []);
    return p;
  },
  async offline(b) {
    const p = await b.page(PHONE);
    await speed(p, 3);
    await p.go(URL_); await ready(p);
    await p.eval("addEventListener('draw-taiwan:card', (e) => { window.__card = e.detail; })");
    await sleep(2500);
    await p.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await p.tap(".dt-btn-gold");
    await stage(p, "draw", "斷網開始");
    await sleep(150);
    await paint(p, "ball");
    await skip(p);
    await stage(p, "result", "結果", 15000);
    await cardReady(p);
    assert.ok(await p.eval("window.__card.font"), "開始前就斷網，卡片的字變成別的字型");
    return p;
  },
  async slow(b) {
    const p = await b.page(PHONE);
    await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 20_000 });
    const t = Date.now();
    p.cdp("Page.navigate", { url: URL_ });
    await until(() => p.eval("!!document.querySelector('.dt-intro h1')").catch(() => false), "看到標題", 20000);
    const first = (Date.now() - t) / 1000;
    const wait = await until(() => p.eval("document.querySelector('.dt-btn-gold')?.textContent").catch(() => ""), "按鈕", 20000);
    assert.match(wait, /削鉛筆/, "按不動的時候要讓人知道在等");
    await until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.dt-btn-gold'))").catch(() => false), "可以開始", 50000);
    console.log(`   約 400kbps：${first.toFixed(1)} 秒看到標題，${((Date.now() - t) / 1000).toFixed(1)} 秒按得動`);
    await p.tap(".dt-btn-gold");
    await stage(p, "draw", "慢網路開始");
    await sleep(200);
    await paint(p);
    await where(p);
    return p;
  },
  async "no-art"(b) {
    // 圖、聲音、字型全部抓不到，還是能玩完
    const p = await b.page(PHONE);
    await speed(p, 3);
    await p.cdp("Network.setBlockedURLs", { urls: ["*/images/draw-taiwan/*", "*/sounds/*", "*/fonts/*"] });
    await start(p);
    await paint(p);
    await skip(p);
    await stage(p, "result", "結果", 15000);
    await cardReady(p);
    return p;
  },
  async keyboard(b) {
    const p = await b.page({ width: 1280, height: 720, touch: false, dpr: 1 });
    await p.go(URL_); await ready(p); await sleep(300);
    await p.eval("document.querySelector('.dt-btn-gold').focus()");
    await p.key("Enter");
    await stage(p, "draw", "Enter 開始");
    await sleep(200);
    const hold = async (ms, ...keys) => {
      const code = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
      for (const k of keys) await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: k, code: k, windowsVirtualKeyCode: code[k] });
      await sleep(ms);
      for (const k of keys) await p.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: k, windowsVirtualKeyCode: code[k] });
    };
    await hold(200, "ArrowUp");
    await p.key("Enter");
    await until(async () => (await see(p)).drawing, "Enter 下筆");
    await hold(700, "ArrowRight"); await hold(1500, "ArrowDown"); await hold(700, "ArrowLeft"); await hold(1200, "ArrowUp");
    await p.key("Enter");
    await where(p);
    await hold(400, "ArrowLeft", "ArrowDown");
    await p.key("Enter");
    await stage(p, "show", "Enter 插旗");
    await sleep(700);
    await p.key("Enter");
    await stage(p, "result", "結果", 15000);
    assert.equal(await p.eval("document.activeElement.tagName"), "H1", "報讀軟體要從結果開始唸");
    assert.match(await p.eval("document.querySelector('.dt-story h1').textContent"), /豆干/);
    return p;
  },
  async sound(b) {
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__ctx = []; const C = window.AudioContext; window.AudioContext = class extends C { constructor(...a) { super(...a); window.__ctx.push(this); } createGain() { const g = super.createGain(); (window.__gain ??= []).push(g); return g; } }" });
    await p.go(URL_); await ready(p);
    await sleep(500);
    assert.equal(await p.eval("window.__ctx.length"), 0, "按開始之前不能建立聲音");
    await p.tap(".dt-btn-gold");
    await until(() => p.eval("window.__ctx[0]?.state === 'running'"), "按了開始才出聲");
    const gain = await until(() => p.eval("window.__gain?.find((g) => g.context === window.__ctx[0])?.gain.value"), "音量");
    assert.ok(gain > 0.8 && gain <= 1, `總音量 ${gain}，要夠大但不能超過 1`);
    await p.tap(".dt-bar button", 1);
    await until(() => p.eval("window.__ctx[0]?.state === 'suspended'"), "靜音");
    assert.equal(await p.eval("JSON.parse(localStorage.getItem('judy-games:sound:v1')).muted"), true);
    await p.go(URL_); await ready(p);
    await p.tap(".dt-btn-gold");
    await stage(p, "draw");
    await sleep(500);
    assert.equal(await p.eval("window.__ctx.length"), 0, "關過聲音的人，下次也不出聲");
    return p;
  },
  async tail(b) {
    // 音效響到一半切走或按靜音，回來不能把剩下那一小截放完。正在收小的音樂也算，還在放的音樂不算
    const ears = `(() => { const E = window.__E = { ctx: [], src: [] }; const R = window.AudioContext;
      window.AudioContext = class extends R { constructor(...a) { super(...a); E.ctx.push(this); } };
      const P = AudioBufferSourceNode.prototype, { start, stop } = P;
      P.start = function (...a) { const e = { n: this, at: this.context.currentTime, d: this.loop ? Infinity : this.buffer.duration, end: false }; this.addEventListener('ended', () => { e.end = true; }); E.src.push(e); return start.apply(this, a); };
      P.stop = function (...a) { const e = E.src.find((v) => v.n === this); if (e?.d === Infinity) e.d = Math.max(0, (a[0] ?? 0) - e.at); return stop.apply(this, a); };
      E.on = () => E.src.filter((e) => !e.end && e.d !== Infinity);
      E.left = () => Math.max(0, ...E.on().map((e) => e.at + e.d - E.ctx.at(-1).currentTime));
      E.arm = () => { const c = E.ctx.at(-1), d = new Float32Array(1024); let most = 0;
        const as = E.on().map((e) => { const a = c.createAnalyser(); a.fftSize = 1024; e.n.connect(a); return a; }), end = performance.now() + 1500;
        E.heard = new Promise((ok) => (function look() { if (c.state === 'running') for (const a of as) { a.getFloatTimeDomainData(d); for (const x of d) most = Math.max(most, Math.abs(x)); } if (performance.now() > end) ok(most); else setTimeout(look, 8); })()); return as.length; };
    })()`;
    const seen = (p, v) => p.eval(`(Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${v}' }), document.dispatchEvent(new Event('visibilitychange')), 1)`);
    const mute = (p) => p.eval("document.querySelectorAll('.dt-bar button')[1].click()");
    const out = [];
    await Promise.all([["切走", (p) => seen(p, "hidden"), (p) => seen(p, "visible")], ["靜音", mute, mute]].map(async ([how, away, back]) => {
      const p = await b.page(PHONE);
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: ears });
      await p.go(URL_); await ready(p);
      await p.tap(".dt-btn-gold");
      await stage(p, "draw", "開始畫");
      await sleep(900);
      await paint(p, "ball");
      await skip(p);
      await until(() => p.eval("__E.left() > 0.45"), `${how}：正在響長的音效`, 15000);
      const left = await p.eval("__E.left()");
      await away(p);
      await until(() => p.eval("__E.ctx.at(-1).state === 'suspended'"), `${how}：停住`, 5000);
      await sleep(300);
      await p.eval("__E.arm()");
      await back(p);
      const most = await p.eval("__E.heard");
      assert.equal(await p.eval("__E.ctx.at(-1).state"), "running", `${how}：回來要接著有聲音`);
      out.push(`${how}時還剩 ${left.toFixed(2)} 秒，回來聽到 ${most.toFixed(3)}`);
      assert.deepEqual(p.problems, []);
      await p.close();
      assert.ok(most < 0.02, out.at(-1));
    }));
    console.log(`   ${out.join("；")}`);
    // 還沒停好就馬上回來，也要接得回去
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: ears });
    await start(p);
    await until(() => p.eval("__E.ctx.at(-1)?.state === 'running'"), "有聲音");
    await p.eval(`(() => { const v = (s) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s }); document.dispatchEvent(new Event('visibilitychange')); }; v('hidden'); v('visible'); })()`);
    await sleep(500);
    assert.equal(await p.eval("__E.ctx.at(-1).state"), "running", "切走又馬上回來，聲音沒有接回去");
    return p;
  },
  async loud(b) {
    // 手機喇叭放不出低音：濾掉低音之後，主角的聲音還是要夠大聲；全部疊在一起不能破音
    const p = await b.page(PHONE);
    await p.go(URL_); await ready(p);
    const got = await p.eval(`(async () => {
      const SR = 44100, at = async (n) => new OfflineAudioContext(1, 1, SR).decodeAudioData(await (await fetch('/sounds/draw-taiwan/' + n + '.mp3')).arrayBuffer());
      const names = ['splash', 'splash-big', 'count', 'zoom', 'bad', 'good', 'ok', 'dry', 'line', 'island', 'near', 'music'];
      const B = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await at(n)])));
      const phone = {};
      for (const n of names) {
        const c = new OfflineAudioContext(1, B[n].length, SR), s = c.createBufferSource(), f = c.createBiquadFilter();
        s.buffer = B[n]; f.type = 'highpass'; f.frequency.value = 500; s.connect(f); f.connect(c.destination); s.start();
        const x = (await c.startRendering()).getChannelData(0), w = SR / 10, hop = w >> 2; let best = 0;
        for (let i = 0; i + w <= x.length; i += hop) { let e = 0; for (let j = 0; j < w; j++) e += x[i + j] ** 2; best = Math.max(best, e / w); }
        phone[n] = 10 * Math.log10(best);
      }
      // 照揭曉的時間表把一整段混起來，快轉（5 倍）的時候最擠
      const peak = {};
      for (const fast of [1, 5]) for (const drops of [['splash-big'], ['splash'], ['splash-big', 'splash', 'dry']]) for (const end of ['good', 'bad']) {
        const c = new OfflineAudioContext(1, SR * 11, SR), out = c.createGain(), bus = c.createGain();
        out.gain.value = 0.9; bus.gain.value = 0.5; out.connect(c.destination); bus.connect(out);
        const put = (n, t, to = out) => { const s = c.createBufferSource(); s.buffer = B[n]; s.connect(to); s.start(t / (to === out ? fast : 1)); };
        put('music', 0, bus); put('line', .55); put('count', 1.9 + 19 * .092); put('zoom', 4); put('island', 4.5); put('near', 5.5); put(end, 7.2);
        for (let i = 0, last = {}; i < 19; i++) { const n = drops[i % drops.length], t = 2.07 + i * .092; if ((t - (last[n] ?? -9)) / fast < .045) continue; last[n] = t; put(n, t); }
        const x = (await c.startRendering()).getChannelData(0); let m = 0; for (const v of x) m = Math.max(m, Math.abs(v));
        peak[fast + drops.join() + end] = m;
      }
      return { phone, peak };
    })()`);
    const top = Math.max(...Object.values(got.peak));
    console.log(`   手機喇叭聽到的：${["splash", "splash-big", "count", "zoom", "bad"].map((n) => `${n} ${(got.phone[n] - 0.9).toFixed(0)}`).join("、")} dB；全部疊起來最高 ${top.toFixed(2)}（1 會破音）`);
    for (const n of ["splash", "splash-big", "count", "zoom", "bad"]) assert.ok(got.phone[n] > -25, `${n} 在手機喇叭太小聲：${got.phone[n].toFixed(1)} dB`);
    assert.ok(top < 1, JSON.stringify(got.peak));
    return p;
  },
  async line(b) {
    // LINE、Threads 裡面打開
    const code = G.encode({ ring: G.pack(DRAWN.cutlet).ring, guess: null });
    // X 和其他 Android App 的內建瀏覽器，也沒辦法直接存圖
    const others = ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/10.60", "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36"];
    for (const ua of [UA.lineIos, UA.lineAndroid, UA.threads, ...others]) {
      const p = await b.page({ ...PHONE, height: 600, ua });
      // LINE 裡沒有分享選單
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "for (const k of ['share', 'canShare']) Object.defineProperty(Navigator.prototype, k, { value: undefined, configurable: true })" });
      await p.go(`${URL_}?r=${code}`); await cardReady(p);
      await noOverflow(p, ua.slice(-40));
      await sleep(300);
      await p.tap(".dt-btn-dark");
      const note = await until(() => p.eval("(n => /沒反應|存不了/.test(n) && n)(document.querySelector('.dt-note').textContent)"), "存圖說明");
      if (ua === UA.lineIos || ua === UA.lineAndroid) assert.ok((await p.eval("document.querySelector('.dt-note a').href")).endsWith(`?r=${code}&openExternalBrowser=1`), note);
      else assert.match(note, /截圖/);
      // 沒有分享功能：複製文字和網址
      await p.eval("window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true })");
      await p.tap(".dt-cardbtns button");
      const text = await until(() => p.eval("window.__copied"), "複製");
      assert.match(text, /^有人憑記憶畫台灣，畫出一片雞排，\d+\.\d 分/);
      assert.ok(text.endsWith(`看看你家有沒有畫到：https://judyxi.github.io/draw-taiwan?r=${code}`), text);
      await p.tap(".dt-story .dt-btn-gold");
      await stage(p, "draw", "App 裡面開始畫");
      assert.deepEqual(p.problems, []);
      await p.close();
    }
  },
  async outside(b) {
    // 玩一整局，不能連到別的網站（全站版型原本就有的字型除外）
    const p = await b.page(PHONE);
    await speed(p, 3);
    await start(p);
    await paint(p);
    await skip(p);
    await stage(p, "result", "結果", 15000);
    await cardReady(p);
    const hosts = [...new Set(p.requests.map((u) => new URL(u)).filter((u) => /^http/.test(u.protocol) && u.origin !== SITE).map((u) => u.host))];
    console.log(`   外部連線只有全站版型原本就有的：${hosts.join("、") || "沒有"}`);
    assert.deepEqual(hosts.filter((h) => !/^fonts\.(googleapis|gstatic)\.com$/.test(h)), []);
    return p;
  },
};

// 需要量時間的單獨跑，其他的分幾條一起跑
const ALONE = ["real-time", "slow-phone", "mash"];
const pick = process.argv.slice(2);
const names = pick.length ? pick : Object.keys(T);
for (const n of names) if (!T[n]) throw new Error(`沒有這一項：${n}。有的是 ${Object.keys(T).join(" ")}`);
const failed = [];
async function run(b, n) {
  const t = Date.now();
  try {
    const p = await T[n](b);
    if (p) { assert.deepEqual(p.problems, [], "主控台有錯誤"); await p.close(); }
    console.log(`✔ ${n}（${((Date.now() - t) / 1000).toFixed(1)} 秒）`);
  } catch (e) {
    failed.push(n);
    console.log(`✘ ${n}：${e.stack.split("\n").slice(0, 6).join("\n    ")}`);
  }
}
const lanes = Number(process.env.LANES ?? 4);
const together = names.filter((n) => !ALONE.includes(n));
await Promise.all(Array.from({ length: Math.min(lanes, together.length) }, async () => {
  const b = await launch();
  try { while (together.length) await run(b, together.shift()); } finally { await b.close(); }
}));
const alone = names.filter((n) => ALONE.includes(n));
if (alone.length) { const b = await launch(); try { for (const n of alone) await run(b, n); } finally { await b.close(); } }
console.log(failed.length ? `沒過：${failed.join("、")}` : `${names.length} 項都過`);
process.exitCode = failed.length ? 1 : 0;
