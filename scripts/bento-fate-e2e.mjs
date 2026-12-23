// 用真的瀏覽器玩「便當命盤」，專門做一些搗蛋的事。
// 先 npm run build、node scripts/preview.mjs 4380，再 node scripts/bento-fate-e2e.mjs
// 只跑其中幾項：node scripts/bento-fate-e2e.mjs away back
import "./mini-game/ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";
import { launch, sleep, until, UA } from "./mini-game/browser.mjs";

const B = await import("../app/bento-fate/box.ts");
const D = await import("../app/bento-fate/dishes.ts");
const F = await import("../app/bento-fate/fate.ts");
const L = await import("../app/bento-fate/lines.ts");
const { phrases } = await import("../app/bento-fate/Say.tsx");
const { FIRST } = await import("../app/bento-fate/art.ts");
const SITE = process.env.SITE ?? "http://127.0.0.1:4380";
const URL_ = `${SITE}/bento-fate`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "bento-fate-cards");
const PHONE = { width: 390, height: 664 };
const LAST = "bento-fate:last:v1";
const RECORD = "bento-fate:record:v1";
fs.mkdirSync(OUT, { recursive: true });
// 同一台電腦可能開著好幾個預覽，先確認開到的是這個遊戲
if (!(await (await fetch(URL_)).text()).includes("<title>便當命盤")) throw new Error(`${URL_} 不是「便當命盤」，先看看這個埠是誰開的`);

const item = (k, cell, n = 2, x = 15, y = 15) => ({ k, cell, n, x, y });
const boxed = (items, more = {}) => ({ rice: "white", seed: 0, saw: B.foods(items).length ? "polite" : "none", num: 3, items, ...more });
const PAL = boxed([item("mapo", "ming", 4), item("cabbage", "guan"), item("chop", "fu", 3), item("sauce", "ming", 3, 25, 25)], { seed: 3, saw: "quick", num: 9 });
/** 字最多的一盒：名字長、每宮兩樣、缺三行、命宮還有別的 */
const LONG = boxed([item("milkfish", "ming", 5), item("sprouts", "ming", 1), item("bamboo", "ming", 1), ...["guan", "jiao", "qian", "fu"].flatMap((c) => [item("napa", c, 3)]), item("kungpao", "guan"), item("tomato", "jiao"), item("sauce", "ming", 5)], { seed: 9, saw: "back", num: 12 });

const before = (p, source) => p.cdp("Page.addScriptToEvaluateOnNewDocument", { source });
/** 讓網頁裡的時間走快一點。1 就是照真的時間。點擊的時間也要一起變快，不然兩個鐘對不起來 */
const speed = (p, k) => before(p, `(() => { const n = performance.now.bind(performance), t = n(); const fast = (x) => t + (x - t) * ${k}; performance.now = () => fast(n()); const g = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp').get; Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get() { return fast(g.call(this)); } }); })()`);
const stage = (p) => p.eval(`(document.querySelector(".bf-play") ? (document.querySelector(".bf-paused") ? "paused" : "play") : document.querySelector(".bf-guest") ? "guest" : document.querySelector(".bf-result") ? "result" : document.querySelector(".bf-intro") ? "intro" : "none")`);
const at = (p, want, what = want, ms = 15000) => until(async () => (await stage(p)) === want, what, ms);
const ready = (p) => until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.bf-btn-red'))"), "開始鈕按得動");
const open = async (p, url = URL_) => { await p.go(url); await ready(p); };
/** 剛開始的一小段時間不收，免得連點兩下就夾到菜 */
const EARLY = 500;
/** 第一盒是隨機的。測試要按得到固定的菜，所以先寫好一份菜單，其他跟第一次來的人一樣 */
const MENU = ["egg", "trio", "drum", "cabbage", "tomato", "mapo", "milkfish", "kelp"];
const FRESH = JSON.stringify({ plays: 0, can: false, got: [], menus: [MENU, ...B.dealMenus(B.seeded(1), [], D.DISH_IDS.filter((d) => !MENU.includes(d)))], prev: [], mains: [], saws: [] });
const newcomer = (p) => before(p, `try { localStorage.getItem("${RECORD}") ?? localStorage.setItem("${RECORD}", ${JSON.stringify(FRESH)}) } catch {}`);
const start = async (p, url = URL_) => {
  // 從朋友的網址來的，菜單要照朋友的命重抽，不能先寫好
  if (!url.includes("?r=")) await newcomer(p);
  await before(p, "addEventListener('bento-fate:run', (e) => { window.__g = e.detail; window.__runs = (window.__runs ?? 0) + 1; }); addEventListener('bento-fate:card', (e) => { (window.__cards ??= []).push(e.detail); })");
  await open(p, url);
  await p.tap(".bf-btn-red");
  await at(p, "play", "開始夾");
  await until(() => p.eval("!!window.__g"), "這一盒");
  await sleep(EARLY);
};
/** 已經會自己放菜的人 */
const veteran = (p) => before(p, `try { localStorage.getItem("${RECORD}") ?? localStorage.setItem("${RECORD}", ${JSON.stringify(JSON.stringify({ plays: 1, can: true, got: [], menus: [MENU], prev: [], mains: [], saws: [] }))}) } catch {}`);
const saying = (p) => p.eval("document.querySelector('.bf-say')?.textContent");
const run = (p, f) => p.eval(`(g => ${f})(window.__g)`);
const hasRun = (p, f, what, ms) => until(() => run(p, f), what ?? f, ms);
const cardReady = (p) => until(() => p.eval("!!document.querySelector('.bf-cardbox img')?.complete"), "結果卡", 20000);
const stored = (p) => p.eval(`JSON.parse(sessionStorage.getItem("${LAST}"))`);
const touch = (p, type, points) => p.cdp("Input.dispatchTouchEvent", { type, touchPoints: points });
const spotOf = (p, sel) => p.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
const FOOD = (k) => `[data-food="${k}"]`;
const CELL = (c) => `[data-cell="${c}"]`;
/** 手指擋住的那一段，夾子畫在手指上面 */
const LIFT = 34;
/** 真的用手指：按住、拖過去、放開 */
const serve = async (p, k, cell, ms = 260, dx = 0, dy = 0) => {
  const a = await spotOf(p, FOOD(k));
  const b = await spotOf(p, CELL(cell));
  const to = { x: b.x + dx * b.w, y: b.y + dy * b.h + LIFT };
  await touch(p, "touchStart", [{ x: a.x, y: a.y }]);
  await sleep(ms);
  for (let i = 1; i <= 5; i++) { await touch(p, "touchMove", [{ x: a.x + ((to.x - a.x) * i) / 5, y: a.y + ((to.y - a.y) * i) / 5 }]); await sleep(12); }
  await touch(p, "touchEnd", []);
};
const finish = async (p) => { await p.tap(".bf-close"); await at(p, "result", "結果", 20000); await cardReady(p); };
const pauseBtn = "(document.querySelector('.bf-hud button[aria-label=\"暫停\"]').click(), 1)";

const noOverflow = async (p, what) => {
  const bad = await p.eval(`(async () => { await Promise.all(document.getAnimations().map((a) => { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); }));
    const w = document.documentElement.clientWidth, h = innerHeight, out = [];
    const range = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
    if (document.documentElement.scrollWidth > w + 1) out.push("整頁左右會捲 " + document.documentElement.scrollWidth + ">" + w);
    const play = document.querySelector(".bf-play");
    for (const e of (play ?? document.querySelector(".bf")).querySelectorAll("button, a, h1, h2, p, li, .bf-tag, .bf-cell b, .bf-cell span")) {
      if (e.matches(".bf-queue") || (play && document.querySelector(".bf-paused") && !e.closest(".bf-paused"))) continue;
      const r = e.matches("button, a, li") ? e.getBoundingClientRect() : range(e); if (!r.width) continue;
      if (r.left < -1 || r.right > w + 1) out.push(e.className + "：" + e.textContent.slice(0, 12) + " " + Math.round(r.left) + "~" + Math.round(r.right));
      if (play && (r.top < -1 || r.bottom > h + 1)) out.push("上下超出 " + e.className + e.textContent.slice(0, 12) + " " + Math.round(r.top) + "~" + Math.round(r.bottom));
      // 菜名、宮名、按鈕的字不能超出自己的框
      const home = e.closest(".bf-tray, .bf-cell, .bf-btn, .bf-palaces li, .bf-all li, .bf-wu li"); if (home && home !== e) { const q = home.getBoundingClientRect(); if (r.left < q.left - 2 || r.right > q.right + 2) out.push("字超出框 " + e.textContent.slice(0, 12) + " " + Math.round(q.left - r.left) + "/" + Math.round(r.right - q.right)); }
      if (e.matches(".bf-btn, .bf-pot") && (range(e).width > r.width + 1 || range(e).height > r.height + 1)) out.push("字超出按鈕 " + e.textContent);
    }
    if (play && !document.querySelector(".bf-paused")) {
      // 菜名要整個看得到，宮名不能跑出格子，便當盒不能被擠得太小，排隊的貓不能鑽到按鈕後面
      for (const e of play.querySelectorAll(".bf-tag, .bf-cell b, .bf-cell span")) { const r = range(e), q = e.closest(".bf-tray, .bf-cell").getBoundingClientRect(); if (r.height && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && (r.top < q.top - 2 || r.bottom > q.bottom + 2)) out.push("字上下超出 " + e.textContent + " " + Math.round(q.top - r.top) + "/" + Math.round(r.bottom - q.bottom)); }
      const box = play.querySelector(".bf-box").getBoundingClientRect(); if (box.width < Math.min(w * .7, h * .6, 480)) out.push("便當盒太小 " + Math.round(box.width));
      const hud = play.querySelector(".bf-hud button").getBoundingClientRect(); for (const e of play.querySelectorAll(".bf-queue img[data-here]")) { const r = e.getBoundingClientRect(); if (r.right > hud.left + 2 && r.top < hud.bottom) out.push("貓躲到按鈕後面 " + Math.round(r.right - hud.left)); }
    }
    // 阿姨的話不能碰到兩顆按鈕、排隊的貓和菜
    const say = play?.querySelector(".bf-say")?.getBoundingClientRect();
    if (say && !document.querySelector(".bf-paused")) for (const e of play.querySelectorAll(".bf-hud button, .bf-tray, .bf-queue img[data-here], .bf-cell")) { const b = e.getBoundingClientRect(); if (say.left < b.right - 1 && say.right > b.left + 1 && say.top < b.bottom - 1 && say.bottom > b.top + 1) out.push("「" + play.querySelector(".bf-say").textContent + "」壓到 " + (e.ariaLabel || e.className || e.src) + " " + Math.round(b.bottom - say.top)); }
    return out; })()`);
  assert.deepEqual(bad, [], what);
};
/** 直接擺出夾菜時的某個樣子，拿來量版面。時間停在那裡 */
const pose = (p, more) => p.eval(`(Object.assign(window.__g, ${JSON.stringify(more)}), 1)`);

const T = {
  async intro(b) {
    const p = await b.page(PHONE);
    await open(p);
    assert.equal(await p.eval("document.title"), "便當命盤 — Judy's Blog");
    assert.equal(await p.eval("document.querySelector('.bf-back').getAttribute('href')"), "/tools");
    assert.equal(await p.eval("document.querySelector('meta[property=\"og:image\"]').content"), "https://judyxi.github.io/images/bento-fate/share.png");
    const s = await p.spot(".bf-btn-red");
    assert.ok(s.bottom < 664 && s.h >= 44, `開始鈕要在第一個畫面裡：${s.bottom}`);
    assert.ok(await p.eval("document.fonts.ready.then(() => document.fonts.check('20px \"Huninn Bento\"', '便當命盤'))"), "字型沒載到");
    return p;
  },
  async "one-round"(b) {
    const p = await b.page(PHONE);
    await start(p);
    assert.match(await p.eval("document.querySelector('.bf-say').textContent"), /按著菜/);
    await serve(p, "egg", "ming", 700, 0.1, 0.05);
    const first = await run(p, "g.items[0]");
    assert.ok(first.k === "egg" && first.cell === "ming" && first.n >= 3, JSON.stringify(first));
    assert.equal(await saying(p), L.TEACH_MING, "第一次放菜，要講飯上那一格就是命");
    await serve(p, "drum", "guan");
    assert.equal(await saying(p), L.DISH_LINES.drum.hey);
    await serve(p, "cabbage", "fu");
    await serve(p, "sauce", "ming", 300, -0.2);
    assert.deepEqual(await run(p, "g.items.map((i) => i.k + i.cell)"), ["eggming", "drumguan", "cabbagefu", "sauceming"]);
    const from = Date.now();
    await p.tap(".bf-close");
    await until(() => p.eval("document.querySelector('.bf-look p')?.textContent === '我看一下。'"), "阿姨看一眼");
    await until(() => p.eval("!!document.querySelector('.bf-lid b')"), "寫價錢");
    const price = Number(await p.eval("document.querySelector('.bf-lid b').textContent"));
    await at(p, "result", "結果", 20000);
    assert.ok(Date.now() - from < 7000, "蓋起來到看結果太久");
    await cardReady(p);
    const card = (await p.eval("window.__cards")).at(-1);
    assert.ok(card.font && card.lines <= 2 && card.widest <= 960 && card.right < 1040 && card.art === card.need, JSON.stringify(card));
    const { r, f } = await stored(p);
    const d = F.decode(r);
    assert.deepEqual([F.read(d).title, F.priceOf(d), f, d.items.length], ["滷蛋坐命", price, null, 4]);
    assert.match(await p.eval("document.querySelector('.bf-story h1').textContent"), /你的命宮放了滷蛋，你是滷蛋坐命$/);
    assert.equal(await p.eval("document.querySelectorAll('.bf-palaces li').length"), 4);
    const rec = await p.eval(`JSON.parse(localStorage.getItem("${RECORD}"))`);
    assert.deepEqual([rec.plays, rec.can, rec.got, rec.menus.length, rec.mains], [1, true, ["egg"], 2, ["egg"]]);
    assert.equal(await p.eval("document.querySelectorAll('.bf-all li[data-got]').length"), 1);
    // 重新整理，結果還在
    await p.go(URL_);
    await cardReady(p);
    assert.match(await p.eval("document.querySelector('.bf-story h1').textContent"), /滷蛋坐命/);
    // 存下來的檔案真的是 1080×1440
    const file = path.join(OUT, "round.png");
    await p.download(file, () => p.tap(".bf-btn-dark"));
    const m = await sharp(file).metadata();
    assert.deepEqual([m.width, m.height], [1080, 1440]);
    return p;
  },
  async "three-rounds"(b) {
    // 照著頁面連玩四次：菜單每次都換、坐命每次都不一樣，第二次開始阿姨記得你
    const p = await b.page(PHONE);
    await speed(p, 2);
    await start(p);
    const seen = [];
    for (let i = 0; i < 4; i++) {
      const menu = await run(p, "g.menu");
      const say = await p.eval("document.querySelector('.bf-say').textContent");
      if (i) assert.ok([...L.HELLO_AGAIN, L.REMEMBER.replace("{d}", F.nameOf(seen.at(-1).id))].includes(say), say);
      const shown = await p.eval("[...document.querySelectorAll('.bf-tag')].map((e) => e.textContent)");
      assert.deepEqual(shown, menu.map((k) => D.DISHES[k].name));
      await serve(p, menu[i], "ming");
      await serve(p, menu[i + 3], "jiao");
      await finish(p);
      seen.push({ id: menu[i], menu });
      assert.match(await p.eval("document.querySelector('.bf-story h1').textContent"), new RegExp(`${F.nameOf(menu[i])}坐命$`));
      if (i === 3) break;
      const n = await p.eval("window.__runs");
      await sleep(1500);
      await p.tap(".bf-btn-red");
      await until(() => p.eval(`window.__runs === ${n + 1}`), "再夾一個");
      await at(p, "play");
      await sleep(EARLY);
    }
    for (let i = 1; i < 4; i++) assert.deepEqual(seen[i].menu.filter((k) => seen[i - 1].menu.includes(k)), [], "上一次賣過的又出現");
    for (let i = 2; i < 4; i++) assert.equal(new Set(seen.slice(i - 2, i + 1).map((s) => s.id)).size, 3);
    assert.equal(await p.eval("document.querySelector('.bf-story h2:last-of-type').textContent"), `27 種命，坐過 ${new Set(seen.map((s) => s.id)).size} 種`);
    return p;
  },
  async tap(b) {
    // 不會拖的人：點一下菜，再點要放的格子；再點同一樣會多夾一點，點別樣就換一樣
    const p = await b.page(PHONE);
    await veteran(p);
    await start(p);
    const a = await spotOf(p, FOOD("trio"));
    await p.tapAt(a.x, a.y);
    await p.tapAt(a.x, a.y);
    await hasRun(p, "g.held?.k === 'trio' && g.held.n === 2", "點兩下變大把");
    const c = await spotOf(p, FOOD("kelp"));
    await p.tapAt(c.x, c.y);
    await hasRun(p, "g.held?.k === 'kelp' && g.backs === 1", "換一樣");
    const m = await spotOf(p, CELL("ming"));
    await p.tapAt(m.x + 60, m.y + 10);
    await hasRun(p, "g.items.length === 1 && g.items[0].k === 'kelp' && !g.held", "放好");
    // 沒有夾東西就點格子：阿姨教你怎麼夾
    await p.tapAt(m.x - 60, m.y);
    await until(() => p.eval("document.querySelector('.bf-say').textContent === '按著菜，夾越久越大把。'"), "教怎麼夾");
    // 再點一次，同一句也要再跳一下，不然看起來像當掉
    await p.eval("(window.__say = document.querySelector('.bf-say'), 1)");
    await p.tapAt(m.x - 60, m.y);
    await until(() => p.eval("document.querySelector('.bf-say') !== window.__say"), "同一句再跳一次");
    // 拖到便當外面放開：放回去
    await touch(p, "touchStart", [{ x: a.x, y: a.y }]);
    await touch(p, "touchMove", [{ x: 380, y: 200 }]);
    await touch(p, "touchMove", [{ x: 385, y: 130 }]);
    await touch(p, "touchEnd", []);
    await hasRun(p, "!g.held && g.backs === 2 && g.items.length === 1", "放回去");
    return p;
  },
  async hold(b) {
    // 一直按著：越來越大把，太大把會掉，掉了還夾著一些
    const p = await b.page(PHONE);
    await start(p);
    await serve(p, "egg", "guan");
    const a = await spotOf(p, FOOD("mapo"));
    await touch(p, "touchStart", [{ x: a.x, y: a.y }]);
    await hasRun(p, "g.held.n === 5", "最大把", 4000);
    const big = await p.eval("document.querySelector('.bf-clump').getBoundingClientRect().width");
    await hasRun(p, "g.spills === 1 && g.held.n <= 3", "掉了", 4000);
    assert.match(await p.eval("document.querySelector('.bf-say').textContent"), /掉了啦/);
    assert.ok(big > 60, `${big}`);
    await touch(p, "touchEnd", []);
    await finish(p);
    // 手上那一把也算你的
    assert.equal(F.read(F.decode((await stored(p)).r)).title, "麻婆豆腐坐命");
    return p;
  },
  async keyboard(b) {
    // 只用鍵盤：Enter 開始、按住空白鍵夾、方向自己選格子、Esc 放回去和暫停
    const p = await b.page({ ...PHONE, touch: false });
    await start(p).catch(() => {});
    await at(p, "play");
    const key = (type, k, more = {}) => p.cdp("Input.dispatchKeyEvent", { type, key: k, code: k === " " ? "Space" : k, windowsVirtualKeyCode: k === " " ? 32 : 13, ...more });
    const focus = (sel) => p.eval(`(document.querySelector(${JSON.stringify(sel)}).focus(), 1)`);
    await focus(FOOD("tomato"));
    await key("keyDown", " ");
    for (let i = 0; i < 12; i++) { await sleep(50); await key("keyDown", " ", { autoRepeat: true }); }
    await key("keyUp", " ");
    assert.ok((await run(p, "g.held?.n")) >= 3, "按住空白鍵要越夾越多");
    assert.equal(await p.eval("document.activeElement.dataset.cell"), "ming", "放開以後要跳到便當盒");
    await p.key("Enter");
    await hasRun(p, "g.items.length === 1 && g.items[0].cell === 'ming'", "放進命宮");
    assert.equal(await p.eval("document.activeElement.dataset.food"), "tomato", "放好以後要回到剛剛那盤");
    await key("keyDown", " "); await key("keyUp", " ");
    await hasRun(p, "!!g.held");
    await p.key("Escape");
    await hasRun(p, "!g.held && g.backs === 1", "Esc 放回去");
    assert.equal(await stage(p), "play");
    await p.key("Escape");
    await at(p, "paused", "Esc 暫停");
    for (let i = 0; i < 4; i++) {
      await p.key("Tab");
      assert.ok(await p.eval("!!document.activeElement.closest('.bf-paused') || document.activeElement === document.body"), "暫停的時候 Tab 跑到後面去了");
    }
    await p.key("Escape");
    await at(p, "play", "Esc 繼續");
    // 報讀軟體直接點，也夾得到、放得進去
    await p.eval(`(document.querySelector('${FOOD("egg")}').click(), document.querySelector('${CELL("fu")}').click(), 1)`);
    await hasRun(p, "g.items.length === 2 && g.items[1].k === 'egg' && g.items[1].n === 3", "直接點");
    await focus(".bf-close");
    await p.key("Enter");
    await at(p, "result", "結果", 20000);
    assert.equal(await p.eval("document.activeElement.tagName"), "H1", "結果要先唸標題");
    return p;
  },
  async "result-words"(b) {
    // 口頭禪自己帶問號的，後面不再多一個句號；長按存圖只跟手機說；下一盒說的菜，真的有賣、真的沒坐過
    const ask = D.DISH_IDS.find((d) => /？$/.test(L.DISH_LINES[d].say));
    const box = F.encode(boxed([item("egg", "ming", 5), item(ask, "ming", 1)]));
    await Promise.all([[PHONE, true], [{ width: 1280, height: 800, touch: false, dpr: 1 }, false]].map(async ([size, phone]) => {
      const p = await b.page(size);
      await open(p);
      await p.eval(`(sessionStorage.setItem("${LAST}", JSON.stringify({ r: "${box}", f: null })), localStorage.setItem("${RECORD}", JSON.stringify({ plays: 1, can: true, got: ["egg"], menus: [], prev: [], mains: ["egg"], saws: [] })), 1)`);
      await open(p);
      await cardReady(p);
      const words = await p.eval("document.querySelector('.bf-result').textContent");
      assert.ok(words.includes(`你有時候也會說「${L.DISH_LINES[ask].say}」`), words);
      assert.doesNotMatch(words, /[？！]」。|。。|undefined|NaN/);
      assert.equal(await p.eval("getComputedStyle(document.querySelector('.bf-touch')).display !== 'none'"), phone, "長按存圖的說明");
      const news = await p.eval("document.querySelector('.bf-more p').textContent");
      const names = news.match(/下一盒有(.+)，你都還沒坐過/)[1].split("、");
      assert.equal(new Set(names).size, 3, news);
      assert.ok(!names.includes(D.DISHES.egg.name), news);
      await p.eval("(document.querySelector('.bf-more button').scrollIntoView({ block: 'center', behavior: 'instant' }), 1)");
      await sleep(300);
      await p.eval("(addEventListener('bento-fate:run', (e) => { window.__g = e.detail; }), 1)");
      await p.tap(".bf-more button");
      await at(p, "play", "下面那顆再夾一個");
      const menu = (await run(p, "g.menu")).map((d) => D.DISHES[d].name);
      assert.ok(names.every((n) => menu.includes(n)), `說有${names}，結果賣${menu}`);
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async mouse(b) {
    const p = await b.page({ width: 1280, height: 800, touch: false, dpr: 1 });
    await start(p);
    const M = (type, x, y, buttons) => p.cdp("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", buttons, clickCount: 1 });
    const [a, c, m] = [await spotOf(p, FOOD("drum")), await spotOf(p, FOOD("egg")), await spotOf(p, CELL("ming"))];
    await M("mousePressed", a.x, a.y, 1);
    await sleep(500);
    for (let i = 1; i <= 8; i++) await M("mouseMoved", a.x + ((m.x - a.x) * i) / 8, a.y + ((m.y - a.y) * i) / 8, 1);
    await M("mouseReleased", m.x, m.y, 0);
    await hasRun(p, "g.items.length === 1 && g.items[0].cell === 'ming'", "拖過去");
    const s = B.spot(await run(p, "g.items[0]"));
    assert.ok(Math.abs(s.x - 180) < 8 && Math.abs(s.y - 171) < 8, `放開在哪裡就停在哪裡：${JSON.stringify(s)}`);
    // 點一下夾起來，菜跟著滑鼠走
    await M("mousePressed", c.x, c.y, 1); await M("mouseReleased", c.x, c.y, 0);
    await M("mouseMoved", 900, 300, 0);
    await sleep(50);
    assert.match(await p.eval("document.querySelector('.bf-hand').style.transform"), /900px, 300px/);
    // 右鍵不算夾
    const n = await run(p, "g.backs");
    await p.cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: a.x, y: a.y, button: "right", buttons: 2, clickCount: 1 });
    await p.cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: a.x, y: a.y, button: "right", buttons: 0, clickCount: 1 });
    assert.equal(await run(p, "g.backs"), n);
    return p;
  },
  async "time-up"(b) {
    // 完全不動：後面開始排隊、倒數，最後阿姨自己蓋起來
    const p = await b.page(PHONE);
    await speed(p, 4);
    await start(p);
    await until(() => p.eval("document.querySelectorAll('.bf-queue img[data-here]').length === 4"), "四個在排隊", 30000);
    await until(() => p.eval("!!document.querySelector('.bf-close em')"), "倒數", 20000);
    await at(p, "result", "時間到", 20000);
    await cardReady(p);
    assert.match(await p.eval("document.querySelector('.bf-story h1').textContent"), /你的命宮只有飯，你是白飯坐命$/);
    assert.match(await p.eval("document.querySelector('.bf-saw p').textContent"), /你站了 60 秒，一樣都沒夾/);
    return p;
  },
  async "random-taps"(b) {
    // 小朋友拿到手機：整個畫面亂點亂滑，玩到結束為止
    const p = await b.page(PHONE);
    await speed(p, 2);
    await start(p);
    const r = B.seeded(77);
    let taps = 0;
    const t = Date.now();
    while (["play", "paused"].includes(await stage(p)) && Date.now() - t < 40000) {
      if ((await stage(p)) === "paused") { await p.tap(".bf-paused .bf-btn-red"); continue; }
      // 最下面那條是蓋子，先不要點到，才會亂點久一點
      const pt = () => ({ x: 5 + r() * 380, y: 10 + r() * (taps < 90 ? 570 : 640) });
      await touch(p, "touchStart", [pt()]);
      for (let i = r() < 0.5 ? 4 : 0; i > 0; i--) await touch(p, "touchMove", [pt()]);
      if (r() < 0.2) await sleep(400);
      await touch(p, "touchEnd", []);
      taps++;
      await sleep(10 + r() * 60);
    }
    await at(p, "result", "亂點也有結果");
    await cardReady(p);
    console.log(`   亂點 ${taps} 下，夾了 ${F.decode((await stored(p)).r).items.length} 樣，${await p.eval("document.querySelector('.bf-story h1').lastChild.textContent")}`);
    return p;
  },
  async "two-fingers"(b) {
    // 另一隻手也按上來：只認第一根手指，放開以後不會卡住
    const p = await b.page(PHONE);
    await start(p);
    const [a, c, m] = [await spotOf(p, FOOD("egg")), await spotOf(p, FOOD("drum")), await spotOf(p, CELL("guan"))];
    const A = { x: a.x, y: a.y, id: 1 };
    const C = { x: c.x, y: c.y, id: 2 };
    await touch(p, "touchStart", [A]);
    await touch(p, "touchStart", [A, C]);
    assert.equal(await run(p, "g.held.k"), "egg");
    await touch(p, "touchEnd", [C]);
    assert.equal(await run(p, "g.held?.k"), "egg", "第二根手指放開，不能把菜放掉");
    await touch(p, "touchMove", [{ ...A, x: m.x, y: m.y + LIFT }]);
    await touch(p, "touchEnd", []);
    await hasRun(p, "g.items.length === 1 && g.items[0].cell === 'guan'", "放好");
    await serve(p, "drum", "ming");
    await hasRun(p, "g.items.length === 2", "還能繼續夾");
    return p;
  },
  async "lost-click"(b) {
    // 剛甩完一把菜馬上按「蓋起來」，瀏覽器有時候只送手指按下和放開，不送點擊。照樣要蓋起來
    const p = await b.page(PHONE);
    await start(p);
    await serve(p, "egg", "ming");
    const s = await p.spot(".bf-close");
    const send = (type, id, x, y) => p.eval(`(document.querySelector(".bf-close").dispatchEvent(new PointerEvent("${type}", { bubbles: true, pointerId: ${id}, pointerType: "touch", clientX: ${x}, clientY: ${y} })), 1)`);
    // 按下去以後滑到外面才放開，不算
    await send("pointerdown", 91, s.x, s.y); await send("pointerup", 91, s.x, 100);
    await sleep(120);
    assert.equal(await run(p, "g.phase"), "play");
    // 一手還夾著菜，另一手碰到按鈕，也不算
    const a = await spotOf(p, FOOD("drum"));
    await touch(p, "touchStart", [{ x: a.x, y: a.y }]);
    await hasRun(p, "g.held?.k === 'drum'");
    await send("pointerdown", 92, s.x, s.y); await send("pointerup", 92, s.x, s.y);
    await sleep(120);
    assert.equal(await run(p, "g.phase"), "play");
    await touch(p, "touchEnd", []);
    await send("pointerdown", 93, s.x, s.y); await send("pointerup", 93, s.x, s.y);
    await hasRun(p, "g.phase !== 'play' && g.items.length === 2", "蓋起來");
    await at(p, "result", "結果", 20000);
    return p;
  },
  async "result-gate"(b) {
    // 想跳過動畫一直點，結果頁剛放上去就被點到：結果要留著，不能直接跳進下一盒或打開分享
    await Promise.all([".bf-btn-red", ".bf-cardbtns button", ".bf-cardbtns a", ".bf-back"].map(async (target) => {
      const p = await b.page(PHONE);
      await speed(p, 3);
      await before(p, `window.__share = 0; navigator.share = async () => { window.__share++; };
        new MutationObserver((_, o) => { const e = document.querySelector(".bf-result ${target}"); if (!e) return; o.disconnect(); window.__hit = 1; e.click(); }).observe(document, { childList: true, subtree: true });`);
      await start(p);
      await serve(p, "egg", "ming");
      await p.eval("(document.querySelector('.bf-close').click(), 1)");
      await until(() => p.eval("window.__hit === 1"), "結果頁", 30000);
      await sleep(500);
      assert.deepEqual(await p.eval("[location.pathname, window.__runs, window.__share]"), ["/bento-fate", 1, 0], `${target} 太早被點到`);
      assert.equal(await stage(p), "result", target);
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async mash(b) {
    // 一路連點跳過動畫，結果頁出來還在點，不能按到剛出現的按鈕；停手以後就按得動
    const p = await b.page(PHONE);
    await before(p, "window.__share = 0; navigator.share = async () => { window.__share++; };");
    await start(p);
    await serve(p, "egg", "ming");
    const s = await p.spot(".bf-close");
    const t = Date.now();
    let more = 0;
    for (let i = 0; more < 16; i++) { await p.tapAt(i % 2 ? s.x : 195, i % 2 ? s.y : 590); await sleep(60); if ((await stage(p)) === "result") more++; }
    assert.equal(await stage(p), "result");
    assert.deepEqual(await p.eval("[window.__runs, window.__share, location.pathname]"), [1, 0, "/bento-fate"]);
    console.log(`   一路連點，${((Date.now() - t) / 1000).toFixed(1)} 秒看到結果`);
    await sleep(1200);
    await p.tap(".bf-btn-red");
    await until(() => p.eval("window.__runs === 2"), "停手以後按得動");
    return p;
  },
  async away(b) {
    const p = await b.page(PHONE);
    await start(p);
    await serve(p, "egg", "ming");
    const a = await spotOf(p, FOOD("drum"));
    await touch(p, "touchStart", [{ x: a.x, y: a.y }]);
    await hasRun(p, "g.held?.k === 'drum'");
    assert.equal(await p.away(3000), "hidden");
    await at(p, "paused", "回來要停著");
    const was = await run(p, "[g.t, g.items.length, g.held?.k, g.held?.n]");
    await sleep(700);
    assert.deepEqual(await run(p, "[g.t, g.items.length, g.held?.k, g.held?.n]"), was, "暫停的時候時間不能走");
    assert.match(await p.eval("document.querySelector('.bf-paused h2').textContent"), /便當幫你留著/);
    // 手指從離開前就按著，放開不能剛好按到「繼續夾」
    await touch(p, "touchEnd", []).catch(() => {});
    await sleep(150);
    assert.equal(await stage(p), "paused");
    await p.tap(".bf-paused .bf-btn-red");
    await at(p, "play", "繼續");
    await until(async () => (await run(p, "g.t")) > was[0], "時間接著走");
    const f = await spotOf(p, CELL("fu"));
    await p.tapAt(f.x, f.y);
    await hasRun(p, "g.items.length === 2 && g.items[1].k === 'drum'", "手上那一把還在，點格子就放得進去");
    return p;
  },
  async cancel(b) {
    // 來電或系統手勢把觸控搶走：菜還在夾子上，不會自己掉進便當，之後照樣能放
    const p = await b.page(PHONE);
    await start(p);
    const [a, m] = [await spotOf(p, FOOD("egg")), await spotOf(p, CELL("ming"))];
    await touch(p, "touchStart", [{ x: a.x, y: a.y }]);
    await touch(p, "touchMove", [{ x: m.x, y: m.y + LIFT }]);
    await touch(p, "touchCancel", []);
    await sleep(120);
    assert.deepEqual(await run(p, "[g.items.length, g.held?.k]"), [0, "egg"]);
    const n = await run(p, "g.held.n");
    await sleep(900);
    assert.equal(await run(p, "g.held.n"), n, "手指已經不在了，不能一直變大把");
    await p.tapAt(m.x, m.y);
    await hasRun(p, "g.items.length === 1", "放好");
    return p;
  },
  async rotate(b) {
    // 夾到一半一直轉方向，照樣放得準
    const p = await b.page(PHONE);
    await start(p);
    for (const [i, [w, h]] of [[844, 390], [390, 664], [664, 320], [320, 480], [390, 664]].entries()) {
      await p.size(w, h);
      await sleep(250);
      const cell = B.CELLS[i];
      await serve(p, MENU[i], cell);
      await hasRun(p, `g.items.length === ${i + 1} && g.items[${i}].cell === "${cell}"`, `轉成 ${w}x${h} 之後放得進 ${cell}`, 4000);
      await noOverflow(p, `${w}x${h}`);
    }
    await finish(p);
    return p;
  },
  async layout(b) {
    // 夾菜的每一種畫面、阿姨最長的話，在每一種大小都不能超出去、不能壓到別的東西
    const sizes = [[280, 653], [320, 480], [320, 568], [375, 553], [360, 740], [430, 932], [568, 270], [664, 320], [844, 390], [768, 1024], [1024, 1366], [1280, 720], [1920, 1080]];
    const all = [L.TEACH_HOLD, L.TEACH_DROP, L.TEACH_MING, ...L.QUEUE_LINES.flat(), L.ASK_NONE, L.ASK_TEACH, L.SAME_AGAIN, L.BACK, ...D.DISH_IDS.map((d) => L.DISH_LINES[d].hey), L.REMEMBER.replace("{d}", "虱目魚肚")].sort((x, y) => y.length - x.length).slice(0, 9);
    await Promise.all([0, 1, 2].map(async () => {
      while (sizes.length) {
        const [w, h] = sizes.shift();
        const p = await b.page({ width: w, height: h, dpr: 1 });
        await start(p);
        await noOverflow(p, `一開始 ${w}x${h}`);
        // 菜盤裡的雞腿，左右兩頭都看得到，不能只剩一團肉
        const drums = await p.eval(`(() => { const o = document.querySelector('${FOOD("drum")} .bf-pan').getBoundingClientRect(); return [...document.querySelectorAll('${FOOD("drum")} .bf-pan img')].map((i) => i.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left - o.left, o.right - r.right, o.width]); })()`);
        assert.ok(drums.length >= 2 && drums.every(([l, r, width]) => l > -0.05 * width && r > -0.05 * width), `${w}x${h} 雞腿被切掉：${JSON.stringify(drums)}`);
        await serve(p, "egg", "guan"); await serve(p, "drum", "ming");
        await pose(p, { t: 56_000 });
        await until(() => p.eval("document.querySelectorAll('.bf-queue img[data-here]').length === 4 && !!document.querySelector('.bf-close em')"), "排滿四個、倒數");
        for (const s of all) {
          await p.eval(`(document.querySelector(".bf-say").innerHTML = ${JSON.stringify(phrases(s).map((x) => `<span class="bf-ph">${x}</span>`).join(""))}, window.__g.t = 56000, 1)`);
          await noOverflow(p, `${w}x${h} ${s}`);
        }
        const size = await p.eval("(() => { const b = document.querySelector('.bf-box').getBoundingClientRect(), t = document.querySelector('.bf-tray').getBoundingClientRect(), f = document.querySelector('.bf-foot').getBoundingClientRect(); return { box: b.width, bottom: f.top - b.bottom, tray: Math.min(t.width, t.height) }; })()");
        assert.ok(size.box >= (h < 300 ? 190 : 230) && size.bottom >= 0 && size.tray >= 44, `${w}x${h} ${JSON.stringify(size)}`);
        await p.shot(path.join(OUT, `play-${w}x${h}.png`));
        await p.eval(pauseBtn);
        await at(p, "paused");
        await noOverflow(p, `${w}x${h} 暫停`);
        assert.deepEqual(p.problems, []);
        await p.close();
      }
    }));
  },
  async pages(b) {
    // 開頭、結果、朋友的卡片，每一種大小都不會左右捲；最重要的按鈕不用捲就看得到
    const code = F.encode(PAL);
    const sizes = [[280, 653], [320, 480], [320, 568], [375, 553], [390, 844], [664, 320], [844, 390], [768, 1024], [1280, 720], [1920, 1080]];
    await Promise.all([0, 1, 2].map(async () => {
      while (sizes.length) {
        const [w, h] = sizes.shift();
        const p = await b.page({ width: w, height: h, touch: w < 1100, dpr: 1 });
        const seen = async (what) => {
          await noOverflow(p, `${what} ${w}x${h}`);
          const broken = await p.eval("[...document.querySelectorAll('.bf-btn')].filter((e) => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].filter((r) => r.width).map((r) => Math.round((r.top + r.bottom) / 40))).size > 1; }).map((e) => e.textContent)");
          assert.deepEqual(broken, [], `${what} ${w}x${h} 按鈕的字斷成兩行`);
          const y = await p.eval("(() => { scrollTo({ top: 0, behavior: 'instant' }); const r = document.querySelector('.bf-btn-red').getBoundingClientRect(); return [r.top, r.bottom, r.height]; })()");
          // 一般手機和 LINE 的視窗要整顆都看得到，更小的至少看得到字
          assert.ok(y[2] >= 44 && y[0] > 0 && (h >= 550 ? y[1] <= h : y[0] + 30 < h), `${what} ${w}x${h} 按鈕在第一個畫面外：${y.map(Math.round)}`);
          await p.shot(path.join(OUT, `${what}-${w}x${h}.png`));
        };
        await open(p);
        await seen("intro");
        await open(p, `${URL_}?r=${code}`);
        await cardReady(p);
        await seen("guest");
        await p.eval(`(sessionStorage.setItem("${LAST}", JSON.stringify({ r: "${F.encode(LONG)}", f: "${code}" })), localStorage.setItem("${RECORD}", JSON.stringify({ plays: 9, got: ${JSON.stringify(F.FATE_IDS)}, menus: [], mains: [], saws: [] })), 1)`);
        await open(p);
        await cardReady(p);
        assert.ok(await p.eval("!!document.querySelector('.bf-pair')"));
        await seen("result");
        await open(p, `${URL_}?r=${code.slice(0, -1)}`);
        await seen("torn");
        assert.deepEqual(p.problems, []);
        await p.close();
      }
    }));
  },
  async "big-text"(b) {
    // 手機字級調到很大：一種是整頁變大，一種是 LINE 這類內建瀏覽器把每個字放大
    const css = (px, zoom) => `addEventListener('DOMContentLoaded', () => { const s = document.documentElement.style; ${px ? `s.fontSize = '${px}px'` : `s.setProperty('-webkit-text-size-adjust', '${zoom}%', 'important')`}; })`;
    await Promise.all([[320, 24, 0], [360, 32, 0], [430, 32, 0], [360, 0, 130], [390, 0, 160], [412, 0, 200]].map(async ([w, px, zoom]) => {
      const name = `${w} 寬、${px ? `${px}px` : `${zoom}%`}`;
      const p = await b.page({ width: w, height: 740, dpr: 1 });
      await before(p, css(px, zoom));
      await open(p);
      await noOverflow(p, `大字開頭 ${name}`);
      await p.shot(path.join(OUT, `big-intro-${w}-${px || zoom}.png`));
      await open(p, `${URL_}?r=${F.encode(PAL)}`);
      await cardReady(p);
      await noOverflow(p, `大字朋友的卡 ${name}`);
      await p.eval(`(sessionStorage.setItem("${LAST}", JSON.stringify({ r: "${F.encode(LONG)}", f: "${F.encode(PAL)}" })), 1)`);
      await open(p);
      await cardReady(p);
      await noOverflow(p, `大字結果 ${name}`);
      await p.shot(path.join(OUT, `big-result-${w}-${px || zoom}.png`), true);
      await start(p);
      await noOverflow(p, `大字夾菜 ${name}`);
      await serve(p, "egg", "ming");
      await hasRun(p, "g.items.length === 1", `大字也放得準 ${name}`).catch(async () => { throw new Error(`大字放不準 ${name}`); });
      await noOverflow(p, `大字放好 ${name}`);
      await p.shot(path.join(OUT, `big-play-${w}-${px || zoom}.png`));
      await p.eval(pauseBtn);
      await at(p, "paused");
      await noOverflow(p, `大字暫停 ${name}`);
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async "double-start"(b) {
    const p = await b.page(PHONE);
    await start(p);
    const s = { x: 195, y: 590 };
    for (let i = 0; i < 6; i++) await p.tapAt(s.x, s.y);
    await sleep(300);
    assert.equal(await stage(p), "play");
    assert.deepEqual(await p.eval("[document.querySelectorAll('.bf-play').length, window.__runs]"), [1, 1]);
    // 「拿便當盒」和「再夾一個」連點兩下、三下，第二下會落在「蓋起來」或菜盤上：不能馬上變成白飯坐命
    await Promise.all([[320, 568], [375, 553], [375, 667], [430, 932], [667, 331]].map(async ([width, height]) => {
      const q = await b.page({ width, height, dpr: 1 });
      await before(q, "addEventListener('bento-fate:run', (e) => { window.__g = e.detail; })");
      for (const [where, y] of [["開頭", 0.85], ["結果", 0.5], ["結果", 0.9]]) {
        await open(q);
        await sleep(300);
        const r = await q.spot(".bf-btn-red");
        const t0 = Date.now();
        for (const at of [0, 170, 520]) { await sleep(Math.max(0, t0 + at - Date.now())); await q.tapAt(r.x, r.top + r.h * y); }
        await sleep(300);
        assert.deepEqual(await run(q, "[g.phase, g.items.length, g.held]"), ["play", 0, null], `${width}x${height} 在${where}連點三下`);
        if (where === "開頭") assert.match(await saying(q), /按著菜/, `${width}x${height} 教怎麼夾的那句被蓋掉了`);
        await q.eval(`(sessionStorage.setItem("${LAST}", JSON.stringify({ r: "${F.encode(PAL)}", f: null })), 1)`);
      }
      assert.deepEqual(q.problems, []);
      await q.close();
    }));
    return p;
  },
  async "first-menu"(b) {
    // 什麼紀錄都沒有的人，每個人第一盒賣的都不一樣，裡面有熟的菜，圖也都到了
    const menus = await Promise.all(Array.from({ length: 6 }, async (_, i) => {
      const p = await b.page(PHONE);
      await before(p, "addEventListener('bento-fate:run', (e) => { window.__g = e.detail; })");
      await open(p, i % 2 ? `${URL_}?r=${F.encode(PAL)}` : URL_);
      await p.tap(".bf-btn-red");
      await at(p, "play");
      const menu = await run(p, "g.menu");
      assert.ok(menu.filter((d) => D.KNOWN.includes(d)).length >= D.KNOWN_MIN && B.isFair(menu), menu.join());
      if (i % 2) assert.ok(!menu.includes("mapo"), "不能給朋友坐命的那一樣");
      await until(() => p.eval("[...document.querySelectorAll('.bf-pan img')].every((e) => e.complete && e.naturalWidth > 0)"), "菜的圖");
      assert.deepEqual(p.problems, []);
      await p.close();
      return [...menu].sort().join();
    }));
    assert.ok(new Set(menus).size >= 5, menus.join("\n"));
  },
  async "friend-saw"(b) {
    // 朋友的網址打開，「阿姨看到的」是朋友那一句；重新整理、重開都一樣，不會重抽
    await Promise.all(["neat", "stuffed"].flatMap((saw) => [0, 1, 2].map(async (num) => {
      const p = await b.page(PHONE);
      const url = `${URL_}?r=${F.encode({ ...PAL, saw, num })}`;
      for (let i = 0; i < 3; i++) {
        await open(p, url);
        assert.ok((await p.eval("document.querySelector('.bf-guest .bf-saw p').textContent")).startsWith(L.SAW_LINES[saw][num]), `${saw} ${num}`);
      }
      assert.deepEqual(p.problems, []);
      await p.close();
    })));
    // 自己夾的：結果頁、重新整理、傳出去的網址，三個地方同一句
    const p = await b.page(PHONE);
    await speed(p, 3);
    await start(p);
    for (const [i, c] of B.CELLS.entries()) await serve(p, MENU[i], c, 180);
    await until(() => run(p, "g.t > 13000"), "慢慢夾", 20000);
    await finish(p);
    const says = () => p.eval("document.querySelector('.bf-saw p').textContent");
    const mine = await says();
    assert.ok(L.SAW_LINES.neat.some((s) => mine.startsWith(s)), mine);
    const { r } = await stored(p);
    await open(p);
    assert.equal(await says(), mine);
    await open(p, `${URL_}?r=${r}`);
    assert.equal(await says(), mine);
    return p;
  },
  async "first-bite"(b) {
    // 第一次玩的人只會按菜，不知道要放格子：第一口自己飛到飯上，後面的自己找空格，不會變成白飯坐命
    const taps = async (p, k, ms = 60) => { const s = await spotOf(p, FOOD(k)); await touch(p, "touchStart", [{ x: s.x, y: s.y }]); await sleep(ms); await touch(p, "touchEnd", []); };
    const go = async (size, more) => { const p = await b.page(size); await start(p); await more(p); assert.deepEqual(p.problems, []); await p.close(); };
    await Promise.all([
      ...[PHONE, { width: 320, height: 568 }, { width: 667, height: 331 }].map((size) => go(size, async (p) => {
        await taps(p, "drum");
        await hasRun(p, "g.items.length === 1 && g.items[0].k === 'drum' && g.items[0].cell === 'ming' && !g.held", "第一口自己到飯上");
        await until(async () => (await saying(p)) === L.TEACH_MING, "告訴他飯上那一格就是命");
        for (const k of ["egg", "kelp", "trio"]) { await taps(p, k); await sleep(120); assert.equal(await saying(p), L.TEACH_DROP); }
        await hasRun(p, "g.items.map((i) => i.cell).join() === 'ming,guan,jiao' && g.held.k === 'trio' && g.backs === 0", "後面的自己找空格，不算放回去");
        await finish(p);
        const d = F.decode((await stored(p)).r);
        assert.deepEqual([F.read(d).title, d.items.length], ["雞腿坐命", 4]);
        assert.equal(await p.eval(`JSON.parse(localStorage.getItem("${RECORD}")).can`), false, "還沒自己放過，下一盒要再教");
      })),
      // 拖到一半就放開、按著五秒才放開，第一口一樣放得進去，中間不會掉
      go(PHONE, async (p) => {
        const a = await spotOf(p, FOOD("mapo"));
        await touch(p, "touchStart", [{ x: a.x, y: a.y }]);
        await touch(p, "touchMove", [{ x: 30, y: 60 }]);
        await touch(p, "touchEnd", []);
        await hasRun(p, "g.items[0]?.cell === 'ming' && g.backs === 0", "丟到便當外面也算");
      }),
      go(PHONE, async (p) => {
        await taps(p, "mapo", 5000);
        await hasRun(p, "g.items[0]?.cell === 'ming' && g.items[0].n === 5 && g.spills === 0", "按很久也不會掉");
      }),
      // 連點兩下同一樣：多夾一點，不會飛走一半
      go(PHONE, async (p) => {
        await taps(p, "egg", 20); await taps(p, "egg", 20);
        await hasRun(p, "g.items.length === 1 && g.items[0].n === 2 && !g.held", "點兩下");
      }),
      // 飛到一半就按蓋子、就暫停
      go(PHONE, async (p) => { await taps(p, "egg", 20); await p.tap(".bf-close"); await hasRun(p, "g.phase !== 'play' && g.items[0]?.cell === 'ming'", "飛到一半蓋起來"); }),
      go(PHONE, async (p) => { await taps(p, "egg", 20); await p.eval(pauseBtn); await at(p, "paused"); await p.key("Escape"); await hasRun(p, "g.items[0]?.cell === 'ming' && !g.held", "飛到一半暫停"); }),
      // 滑鼠點一下也一樣
      go({ width: 1280, height: 800, touch: false }, async (p) => { const s = await spotOf(p, FOOD("egg")); await p.tapAt(s.x, s.y); await hasRun(p, "g.items[0]?.cell === 'ming'", "滑鼠點一下"); }),
      // 關掉動態效果的人，直接放好
      go(PHONE, async (p) => { await p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }); await taps(p, "egg", 20); await hasRun(p, "g.items[0]?.cell === 'ming'", "不飛，直接放", 200); }),
    ]);
  },
  async "empty-lid"(b) {
    // 便當空空的就按「蓋起來」：先問一聲，停一下再按才算數
    const p = await b.page(PHONE);
    await start(p);
    await sleep(500);
    await p.tap(".bf-close");
    await until(async () => (await saying(p)) === L.ASK_TEACH, "先問一聲，順便教");
    await p.tap(".bf-close"); await p.tap(".bf-close");
    assert.equal(await run(p, "g.phase"), "play", "連點不算數");
    await sleep(800);
    await p.tap(".bf-close");
    await at(p, "result", "真的不夾", 20000);
    assert.match(await p.eval("document.querySelector('.bf-story h1').textContent"), /白飯坐命$/);
    return p;
  },
  async "say-on-top"(b) {
    // 夾子停在哪一盤上面，阿姨的話和右上角兩顆按鈕都要看得清楚：跟沒有夾子的時候比，畫面要一模一樣
    await Promise.all([[320, 480], [320, 568], [375, 667], [430, 932], [667, 331], [844, 390], [1280, 800]].map(async ([width, height]) => {
      const p = await b.page({ width, height, dpr: 1, touch: width < 1000 });
      await before(p, "addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>.bf-say,.bf-cat img,.bf-cell,.bf-clump,.bf-hand{animation:none!important}</style>'))");
      await start(p);
      // 時間停住，左右兩張才比得起來
      await p.eval("(Object.defineProperty(window.__g, 't', { get: () => 0, set() {} }), 1)");
      const eye = async () => {
        const out = [];
        for (const sel of [".bf-say", ".bf-hud button", ".bf-hud button:last-child"]) {
          const r = await spotOf(p, sel);
          const m = sel === ".bf-say" ? 8 : 12;
          const { data } = await p.cdp("Page.captureScreenshot", { format: "png", clip: { x: r.x - r.w / 2 + m, y: r.y - r.h / 2 + m / 2, width: r.w - m * 2, height: r.h - m, scale: 1 } });
          out.push(await sharp(Buffer.from(data, "base64")).greyscale().raw().toBuffer());
        }
        return out;
      };
      for (const k of await run(p, "g.menu")) {
        await p.eval(`(document.querySelector('${FOOD(k)}').click(), 1)`);
        await sleep(60);
        const [on, off] = [await eye(), (await p.eval("(document.querySelector('.bf-hand').style.visibility = 'hidden', 1)"), await sleep(40), await eye())];
        await p.eval("(document.querySelector('.bf-hand').style.visibility = '', 1)");
        // 按鈕底色是九成不透明，後面的夾子透出來一點點沒關係
        on.forEach((a, i) => { const worst = a.reduce((m, v, j) => Math.max(m, Math.abs(v - off[i][j])), 0); assert.ok(worst < 30, `${width}x${height} ${k} 的夾子擋住${["阿姨的話", "聲音鈕", "暫停鈕"][i]}：差 ${worst}`); });
      }
      await p.close();
    }));
  },
  async numbers(b) {
    // 畫面上寫的數字，要跟真的做的一樣
    const p = await b.page(PHONE);
    await start(p);
    await serve(p, "egg", "ming"); await serve(p, "egg", "fu"); await serve(p, "sauce", "ming");
    await p.eval(pauseBtn);
    await at(p, "paused");
    assert.match(await p.eval("document.querySelector('.bf-paused p').textContent"), /^已經夾了 1 樣/, "同一樣夾兩次是一樣，滷汁不算菜");
    await p.key("Escape");
    await finish(p);
    assert.match(await p.eval("document.querySelector('.bf-saw p').textContent"), /只夾了 1 樣/);
    assert.match(await p.eval("document.querySelector('.bf-wu').textContent"), /黑色 2 份$/);
    const d = F.decode((await stored(p)).r);
    assert.ok((await p.eval("document.querySelector('.bf-price').textContent")).includes(String(F.priceOf(d))));
    return p;
  },
  async "tilt-held"(b) {
    // 夾著菜的時候轉方向，夾子要跟著盤子走
    const p = await b.page(PHONE);
    await veteran(p);
    await start(p);
    const s = await spotOf(p, FOOD("egg"));
    await p.tapAt(s.x, s.y);
    await hasRun(p, "!!g.held");
    await p.size(844, 390);
    await sleep(300);
    const r = await spotOf(p, FOOD("egg"));
    const h = await p.eval("(() => { const q = document.querySelector('.bf-hand').getBoundingClientRect(); return { x: q.x, y: q.y }; })()");
    assert.ok(Math.abs(h.x - r.x) < 6 && Math.abs(h.y - r.y) < r.h / 2, `夾子留在原地：${JSON.stringify([h, r])}`);
    return p;
  },
  async "share-twice"(b) {
    // 「傳給朋友」「存圖片」連點：分享選單只開一次，也不會跳出「複製好了」
    const p = await b.page({ ...PHONE, ua: UA.lineIos });
    await before(p, "window.__share = 0; Navigator.prototype.canShare = () => true; Navigator.prototype.share = () => { window.__share++; return window.__share > 1 ? Promise.reject(new DOMException('busy', 'InvalidStateError')) : new Promise(() => {}); };");
    await open(p, `${URL_}?r=${F.encode(PAL)}`);
    await cardReady(p);
    for (const sel of [".bf-cardbtns button", ".bf-btn-dark"]) {
      await p.eval("(window.__share = 0, 1)");
      await p.tap(sel); await p.tap(sel); await p.tap(sel);
      await sleep(300);
      assert.equal(await p.eval("window.__share"), 1, sel);
      assert.doesNotMatch(await p.eval("document.querySelector('.bf-note').textContent"), /複製好了，貼|沒反應/);
      await sleep(900);
    }
    // 有些 App 的選單關掉以後不會回報。過一下再按，要有退路，不能從此沒反應
    await p.tap(".bf-cardbtns button");
    await until(() => p.eval("/複製/.test(document.querySelector('.bf-note').textContent)"), "改成複製文字");
    return p;
  },
  async quit(b) {
    // 不夾了：回到開頭；如果是從結果頁按「再夾一個」不小心開始的，回到上一張結果
    const p = await b.page(PHONE);
    await speed(p, 2);
    await start(p);
    await p.eval(pauseBtn);
    await at(p, "paused");
    await p.tap(".bf-text");
    await at(p, "intro", "回到開頭");
    assert.equal(await p.eval("document.documentElement.classList.contains('bf-lock') || document.querySelector('header').hasAttribute('inert')"), false);
    assert.equal(await p.eval(`localStorage.getItem("${RECORD}")`), FRESH, "沒包完不能留紀錄");
    await p.tap(".bf-btn-red");
    await at(p, "play");
    await sleep(EARLY);
    await serve(p, "kelp", "ming");
    await finish(p);
    const was = (await stored(p)).r;
    await sleep(1500);
    await p.tap(".bf-btn-red");
    await at(p, "play");
    await p.eval(pauseBtn);
    await at(p, "paused");
    await p.tap(".bf-text");
    await at(p, "result", "上一張結果還在");
    assert.equal((await stored(p)).r, was);
    return p;
  },
  async back(b) {
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    await start(p);
    await p.eval("history.back()");
    await until(() => p.eval("location.pathname === '/tools'"), "上一頁");
    await sleep(300);
    assert.equal(await p.eval("document.documentElement.classList.contains('bf-lock')"), false);
    await p.eval("history.forward()");
    await until(() => p.eval("location.pathname === '/bento-fate' && document.readyState === 'complete'"), "下一頁");
    await until(async () => ["intro", "play", "paused"].includes(await stage(p)), "回來還能玩");
    return p;
  },
  async guest(b) {
    const p = await b.page(PHONE);
    await speed(p, 2);
    const code = F.encode(PAL);
    await start(p, `${URL_}?r=${code}`);
    // 夾到一半重新整理、或按「不夾了」，朋友的便當都還在
    await open(p, await p.eval("location.href"));
    assert.equal(await stage(p), "guest", "夾到一半重新整理，朋友的便當不見了");
    await sleep(300);
    await p.tap(".bf-btn-red");
    await at(p, "play");
    await p.eval(pauseBtn);
    await at(p, "paused");
    await p.tap(".bf-text");
    await at(p, "guest", "不夾了，回到朋友的卡");
    await sleep(300);
    await p.tap(".bf-btn-red");
    await at(p, "play");
    await sleep(EARLY);
    const menu = await run(p, "g.menu");
    assert.ok(!menu.includes("mapo"), "不能給朋友坐命的那一樣");
    await serve(p, menu[0], "ming");
    await finish(p);
    assert.equal(await p.eval("location.search"), "", "包好以後網址要清掉，不然重新整理又回到朋友的卡");
    const mine = F.decode((await stored(p)).r);
    const pair = F.pairUp(mine, PAL);
    assert.equal(await p.eval("document.querySelector('.bf-pair').innerText.replace(/\\s/g, '')"), `跟朋友併桌：${pair.title}你朋友${pair.line}${pair.swap}`.replace(/\s/g, ""));
    // 重新整理，併桌還在
    await open(p);
    assert.ok(await p.eval("!!document.querySelector('.bf-pair')"));
    await open(p, `${URL_}?r=${code}${encodeURIComponent("。")}`);
    await cardReady(p);
    assert.equal(await p.eval("document.querySelector('.bf-cardbox img').alt"), `麻婆豆腐坐命。口頭禪：你有沒有怎樣。${L.DISH_LINES.mapo.ming}`);
    const torn = "(document.querySelector('.bf-torn')?.textContent ?? '')";
    await p.eval("sessionStorage.clear()");
    for (const bad of ["zzz", "1", "%F0%9F%90%B1", "", "<script>", "1".repeat(5000), code.slice(0, -1), code.slice(0, 5), code.replace(/.$/, (c) => (c === "1" ? "0" : "1"))]) {
      await open(p, `${URL_}?r=${encodeURIComponent(bad)}`);
      assert.equal(await stage(p), "intro", bad.slice(0, 20));
      if (bad) assert.match(await p.eval(torn), /朋友的便當沒有傳完整/, bad.slice(0, 20));
      else assert.equal(await p.eval(torn), "");
    }
    await p.tap(".bf-btn-red");
    await at(p, "play", "網址壞掉也能自己玩");
    return p;
  },
  async cards(b) {
    // 二十七種命的結果卡都畫一張：字不能太小、不能超出去、圖要到齊
    const r = B.seeded(4);
    const list = F.FATE_IDS.map((id, i) => ({ id, b: F.isDish(id) ? boxed([item(id, "ming", 5), ...Array.from({ length: i % 5 }, () => item(D.DISH_IDS[Math.floor(r() * 24)], B.CELLS[Math.floor(r() * 4)], 1 + Math.floor(r() * 3)))], { seed: i, rice: D.RICE_IDS[i % 3] }) : boxed([item("egg", "fu")], { rice: id, seed: i }) }));
    await Promise.all([0, 1, 2].map(async () => {
      const p = await b.page(PHONE);
      await before(p, "addEventListener('bento-fate:card', (e) => { (window.__cards ??= []).push(e.detail); })");
      while (list.length) {
        const { id, b: box } = list.shift();
        await p.go(`${URL_}?r=${F.encode(box)}`);
        const c = await until(() => p.eval("window.__cards?.at(-1)"), `${id} 的卡片`, 20000);
        assert.ok(c.font && c.title >= 130 && c.lines <= 2 && c.widest <= 960 && c.right < 1040 && c.art === c.need, `${id} ${JSON.stringify(c)}`);
        const src = await until(() => p.eval("document.querySelector('.bf-cardbox img')?.src"), "圖");
        fs.writeFileSync(path.join(OUT, `card-${id}.png`), Buffer.from(src.split(",")[1], "base64"));
      }
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async pinch(b) {
    // 先用兩根手指把網頁放大，再按開始：要縮得回來，縮回來之後照樣能玩
    const p = await b.page(PHONE);
    await open(p);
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
    await p.eval("document.querySelector('.bf-btn-red').click()");
    await at(p, "play");
    await sleep(200);
    for (let i = 0; i < 3 && (await scale()) > 1.02; i++) await pinch(195, 400, 150, 30);
    assert.ok((await scale()) <= 1.02, `縮不回來，停在 ${await scale()} 倍`);
    await sleep(200);
    assert.equal(await p.eval("getComputedStyle(document.querySelector('.bf-tray')).touchAction"), "none", "縮回來之後，兩根手指不能再縮放");
    return p;
  },
  async sound(b) {
    // 按開始才准出聲；靜音之後一路都靜音，重新整理也記得
    const p = await b.page(PHONE);
    await before(p, "window.__ctx = 0; for (const k of ['AudioContext', 'webkitAudioContext']) { const C = window[k]; if (C) window[k] = class extends C { constructor(...a) { super(...a); window.__ctx++; } }; }");
    await open(p);
    await sleep(600);
    assert.equal(await p.eval("window.__ctx"), 0, "還沒按開始就動到聲音");
    await p.tap(".bf-btn-red");
    await at(p, "play");
    await until(() => p.eval("window.__ctx > 0"), "按開始之後打開聲音");
    await p.tap(".bf-hud button");
    const muted = () => p.eval("JSON.parse(localStorage.getItem('judy-games:sound:v1')).muted");
    await until(muted, "靜音");
    assert.equal(await stage(p), "play", "按靜音不能害你暫停");
    await open(p);
    assert.ok(await muted());
    // 結果頁剛出現、鑼還在響的時候按靜音，要馬上安靜，不能跟別的按鈕一起被擋
    const q = await b.page(PHONE);
    await before(q, "new MutationObserver((_, o) => { const e = document.querySelector('.bf-result:not(.bf-guest) .bf-row button'); if (!e) return; o.disconnect(); e.click(); window.__hit = 1; }).observe(document, { childList: true, subtree: true });");
    await start(q);
    await serve(q, "egg", "ming");
    await q.tap(".bf-close");
    await until(() => q.eval("window.__hit === 1"), "結果頁", 20000);
    assert.ok(await q.eval("JSON.parse(localStorage.getItem('judy-games:sound:v1') ?? '{}').muted === true"), "剛到結果頁按靜音沒反應");
    assert.equal(await stage(q), "result");
    await q.close();
    return p;
  },
  async "sound-tail"(b) {
    // 音效響到一半切走或按靜音，回來不能把剩下那一小截放完。直接量音效送出來的聲音，全程靜音
    const ears = `(() => { const E = (window.__E = { ctx: [], src: [] }); const R = window.AudioContext; window.AudioContext = class extends R { constructor(...a) { super(...a); E.ctx.push(this); } };
      const go = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) { const e = { n: this, at: this.context.currentTime, d: this.buffer.duration, end: false }; this.addEventListener("ended", () => (e.end = true)); E.src.push(e); } return go.apply(this, a); };
      E.live = () => E.src.filter((e) => !e.end && e.at + e.d > E.ctx.at(-1).currentTime + 0.25);
      E.arm = () => { const c = E.ctx.at(-1), d = new Float32Array(1024); const as = E.src.filter((e) => !e.end).map((e) => { const a = c.createAnalyser(); a.fftSize = 1024; e.n.connect(a); return a; }); let most = 0; const stop = performance.now() + 1200;
        E.heard = new Promise((ok) => { (function look() { if (c.state === "running") for (const a of as) { a.getFloatTimeDomainData(d); for (const x of d) most = Math.max(most, Math.abs(x)); } performance.now() > stop ? ok(most) : setTimeout(look, 8); })(); }); };
    })()`;
    const mute = "(document.querySelector('.bf-hud button').click(), 1)";
    await Promise.all([
      ["暫停再繼續", pauseBtn, "(document.querySelector('.bf-paused .bf-btn-red').click(), 1)"],
      ["靜音再打開", mute, mute],
    ].map(async ([how, leave, back]) => {
      const p = await b.page(PHONE);
      await before(p, ears);
      await start(p);
      await until(async () => { await serve(p, "sauce", "ming", 30); return p.eval("__E.ctx.length > 0 && __E.live().length > 0"); }, "有一聲還在響", 20000);
      await p.eval(leave);
      await until(() => p.eval("__E.ctx.at(-1).state === 'suspended'"), "停住", 5000);
      await p.eval("__E.arm()");
      await p.eval(back);
      const loud = await p.eval("__E.heard");
      assert.equal(await p.eval("__E.ctx.at(-1).state"), "running", `${how}：回來以後沒有聲音了`);
      assert.ok(loud < 0.01, `${how}：回來多響了一小聲，最大 ${loud.toFixed(3)}`);
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async storage(b) {
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    for (const v of ["{", "null", "[]", '{"plays":-3,"got":[1,"no"],"menus":[["egg"],5],"mains":"x"}', '{"plays":1.5,"menus":{"a":1}}', '{"r":5,"f":"x"}', "🐱"]) {
      await p.eval(`localStorage.setItem("${RECORD}", ${JSON.stringify(v)}); sessionStorage.setItem("${LAST}", ${JSON.stringify(v)})`);
      await open(p);
      assert.equal(await stage(p), "intro", v);
    }
    await p.tap(".bf-btn-red");
    await at(p, "play", "紀錄壞掉也能玩");
    assert.equal(await p.eval("document.querySelectorAll('.bf-tray').length"), 8);
    // 無痕模式之類，完全不能存
    const q = await b.page(PHONE);
    await before(q, "for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new Error('no'); } })");
    await start(q);
    await serve(q, (await run(q, "g.menu"))[0], "ming");
    await finish(q);
    assert.deepEqual(q.problems, []);
    await q.close();
    return p;
  },
  async offline(b) {
    // 頁面打開之後就斷網：只剩開頭抓到的那幾張圖，也要玩得到結果，還能再玩一次
    const p = await b.page(PHONE);
    await before(p, `const real = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); const KEEP = ${JSON.stringify([...FIRST, ...MENU])}; Object.defineProperty(HTMLImageElement.prototype, 'src', { ...real, set(v) { if (/images\\/bento-fate/.test(v) && !KEEP.some((k) => v.includes('/' + k + '.webp'))) v = v.replace('bento-fate', 'nowhere'); real.set.call(this, v); } });`);
    await start(p);
    await p.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await serve(p, "egg", "ming");
    await serve(p, "sauce", "ming");
    await finish(p);
    await p.shot(path.join(OUT, "offline.png"));
    await sleep(1200);
    await p.tap(".bf-btn-red");
    await at(p, "play", "斷網再玩一次");
    // 沒有圖的菜先不賣，換成有圖的
    const menu = await run(p, "g.menu");
    assert.equal(new Set(menu).size, 8, menu.join());
    assert.ok(menu.filter((k) => MENU.includes(k)).length >= 7, menu.join());
    return p;
  },
  async slow(b) {
    // 線上的網站會先壓縮再送，也會讓瀏覽器把圖留十分鐘。這裡照做，量出來才準
    const zip = http.createServer(async (q, r) => {
      const a = await fetch(SITE + q.url);
      const type = a.headers.get("content-type") ?? "";
      const body = Buffer.from(await a.arrayBuffer());
      const text = /text|javascript|json/.test(type);
      r.writeHead(a.status, { "content-type": type, "cache-control": "max-age=600", ...(text ? { "content-encoding": "gzip" } : {}) });
      r.end(text ? zlib.gzipSync(body) : body);
    });
    await new Promise((r) => zip.listen(0, "127.0.0.1", r));
    // 這一項沒過的時候，也不能讓它拖著整個程式不結束
    zip.unref();
    const p = await b.page(PHONE);
    await before(p, "addEventListener('bento-fate:run', (e) => { window.__g = e.detail; })");
    await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 20_000 });
    const t = Date.now();
    p.cdp("Page.navigate", { url: `http://127.0.0.1:${zip.address().port}/bento-fate` });
    await until(() => p.eval("!!document.querySelector('.bf-intro h1')").catch(() => false), "看到標題", 20000);
    const first = (Date.now() - t) / 1000;
    await until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.bf-btn-red'))").catch(() => false), "開始鈕按得動", 40000);
    const go = (Date.now() - t) / 1000;
    console.log(`   每秒 50 KB 的網路：${first.toFixed(1)} 秒看到標題，${go.toFixed(1)} 秒可以開始`);
    assert.ok(first < 6 && go < 22, `${first} ${go}`);
    await p.tap(".bf-btn-red");
    await at(p, "play");
    // 從瀏覽器留著的那份拿，一下就到；重新從網路抓的話，半秒一定不夠
    const missing = () => p.eval("[...document.querySelectorAll('.bf-pan img, .bf-tool')].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.src)");
    for (let i = 0; i < 5 && (await missing()).length; i++) await sleep(100);
    assert.deepEqual(await missing(), [], "菜的圖還沒到就開始了");
    await sleep(EARLY);
    await serve(p, (await run(p, "g.menu"))[0], "ming");
    await p.tap(".bf-close");
    await at(p, "result", "慢網路的結果", 20000);
    await until(() => p.eval("!!document.querySelector('.bf-cardbox img')?.complete"), "慢網路的結果卡", 30000);
    return p;
  },
  async "in-app"(b) {
    const code = F.encode(PAL);
    await Promise.all([UA.lineIos, UA.lineAndroid, UA.threads].map(async (ua) => {
      const p = await b.page({ width: 375, height: 553, ua });
      await before(p, "delete Navigator.prototype.share; delete Navigator.prototype.canShare;");
      await open(p, `${URL_}?r=${code}`);
      await cardReady(p);
      await sleep(300);
      await p.tap(".bf-btn-dark");
      const note = await until(() => p.eval("(n => /沒反應|存不了/.test(n) && n)(document.querySelector('.bf-note').textContent)"), "存圖說明");
      if (ua !== UA.threads) assert.ok((await p.eval("document.querySelector('.bf-note a').href")).endsWith(`?r=${code}&openExternalBrowser=1`), note);
      else assert.match(note, /截圖/);
      await sleep(500);
      assert.ok(await p.eval("(r => r.top >= 0 && r.top < innerHeight - 20)(document.querySelector('.bf-note').getBoundingClientRect())"), "說明在畫面外，看起來像沒反應");
      // 沒有分享功能：複製文字和網址
      await p.eval("window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true })");
      await p.tap(".bf-cardbtns button");
      const text = await until(() => p.eval("window.__copied"), "複製");
      assert.equal(text, `有人是麻婆豆腐坐命，口頭禪是「你有沒有怎樣」。你也去夾一個便當，看你是什麼命：https://judyxi.github.io/bento-fate?r=${code}`);
      await p.tap(".bf-btn-red");
      await at(p, "play", "App 裡面開始玩");
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async outside(b) {
    // 玩一整盒，不能連到別的網站（全站版型原本就有的字型除外），也不能有抓不到的檔案
    const p = await b.page(PHONE);
    const missing = [];
    p.on((m) => { if (m.method === "Network.responseReceived" && m.params.response.status >= 400) missing.push(m.params.response.url); });
    await start(p);
    await serve(p, "egg", "ming");
    await serve(p, "drum", "fu", 1900);
    await finish(p);
    await p.eval("scrollTo(0, document.body.scrollHeight)");
    await sleep(500);
    const hosts = [...new Set(p.requests.map((u) => new URL(u)).filter((u) => /^http/.test(u.protocol) && u.origin !== SITE).map((u) => u.host))];
    console.log(`   外部連線只有全站版型原本就有的：${hosts.join("、") || "沒有"}`);
    assert.deepEqual(hosts.filter((h) => !/^fonts\.(googleapis|gstatic)\.com$/.test(h)), []);
    assert.deepEqual(missing.filter((u) => u.includes("bento-fate")), []);
    return p;
  },
  async "real-time"(b) {
    // 照真的時間一直夾，量畫面順不順；再把處理器放慢六倍夾一次
    const p = await b.page(PHONE);
    await start(p);
    await p.eval("(window.__f = [], (function f(t) { window.__f.push(t); requestAnimationFrame(f); })(performance.now()), 1)");
    const measure = async (from, n) => {
      await p.eval("(window.__f.length = 0, 1)");
      for (let i = from; i < from + n; i++) await serve(p, MENU[i % 8], B.CELLS[i % 5], 500, 0.1);
      return p.eval("(() => { const f = window.__f.slice(1).map((v, i) => v - window.__f[i]).sort((a, b) => a - b); return { n: f.length, mid: f[f.length >> 1], p99: f[Math.floor(f.length * .99)] }; })()");
    };
    const a = await measure(0, 5);
    await p.cdp("Emulation.setCPUThrottlingRate", { rate: 6 });
    const s = await measure(5, 4);
    console.log(`   每格中位數 ${a.mid.toFixed(1)}ms，99% 在 ${a.p99.toFixed(1)}ms 內；處理器慢 6 倍：中位數 ${s.mid.toFixed(1)}ms，99% 在 ${s.p99.toFixed(1)}ms 內`);
    assert.ok(a.p99 < 60 && s.mid < 50, JSON.stringify([a, s]));
    assert.equal(await run(p, "g.items.length"), 9, "慢的手機也每一樣都放得進去");
    return p;
  },
};

// 需要量時間的單獨跑，其他的分幾條一起跑
const ALONE = ["real-time", "mash"];
const pick = process.argv.slice(2);
const names = pick.length ? pick : Object.keys(T);
for (const n of names) if (!T[n]) throw new Error(`沒有這一項：${n}。有的是 ${Object.keys(T).join(" ")}`);
const failed = [];
/** 一項最久跑這麼久。卡住也要算沒過，不能安靜地停在那裡 */
const LIMIT_MS = 90_000;
async function go(b, n) {
  const t = Date.now();
  let bell;
  try {
    const p = await Promise.race([T[n](b), new Promise((_, no) => { bell = setTimeout(() => no(new Error(`${LIMIT_MS / 1000} 秒還沒做完`)), LIMIT_MS); })]);
    if (p) { assert.deepEqual(p.problems, [], "主控台有錯誤"); await p.close(); }
    console.log(`✔ ${n}（${((Date.now() - t) / 1000).toFixed(1)} 秒）`);
  } catch (e) {
    failed.push(n);
    console.log(`✘ ${n}：${e.stack.split("\n").slice(0, 12).join("\n    ")}`);
  } finally {
    clearTimeout(bell);
  }
}
const lanes = Number(process.env.LANES ?? 4);
const together = names.filter((n) => !ALONE.includes(n));
await Promise.all(Array.from({ length: Math.min(lanes, together.length) }, async () => {
  const b = await launch();
  try { while (together.length) await go(b, together.shift()); } finally { await b.close(); }
}));
const alone = names.filter((n) => ALONE.includes(n));
if (alone.length) { const b = await launch(); try { for (const n of alone) await go(b, n); } finally { await b.close(); } }
console.log(failed.length ? `沒過：${failed.join("、")}` : `${names.length} 項都過`);
process.exit(failed.length ? 1 : 0);
