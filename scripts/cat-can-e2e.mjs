// 用真的瀏覽器玩「四隻貓分罐頭」，專門做一些搗蛋的事。
// 先 npm run build、node scripts/preview.mjs 4363，再 node scripts/cat-can-e2e.mjs
// 只跑其中幾項：node scripts/cat-can-e2e.mjs last away
// 預覽開在別的埠：前面加 SITE=http://127.0.0.1:4372
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import "./cat-can-ts.mjs";
import { launch, sleep, until, UA } from "./cat-can-browser.mjs";
import { plan } from "./cat-can-robot.mjs";

const G = await import("../app/cat-can/game.ts");
const { CATS } = await import("../app/cat-can/cats.ts");
const { areaOf } = await import("../app/cat-can/slice.ts");
const SITE = process.env.SITE ?? "http://127.0.0.1:4363";
const PAGE = `${SITE}/cat-can`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "cat-can-cards");
const KEY = "cat-can:game:v1";

/** 盯著聲音：開了幾個喇叭、幾首音樂在循環、實際有多大聲 */
const EAR = `{
  const ears = (window.__ears = { made: 0, loops: new Set(), shots: [], meters: [] });
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(...a) { super(...a); ears.made++; const m = this.createAnalyser(); m.fftSize = 2048; ears.meters.push([this, m]); } };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof AudioDestinationNode) { const m = ears.meters.find(([c]) => c === this.context); if (m) connect.call(this, m[1]); } return connect.call(this, to, ...rest); };
  const start = AudioBufferSourceNode.prototype.start, stop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) { ears.loops.add(this); this.addEventListener("ended", () => ears.loops.delete(this)); } else ears.shots.push([Math.round(performance.now()), +this.buffer.duration.toFixed(2)]); return start.apply(this, a); };
  window.__loud = () => Math.max(0, ...ears.meters.filter(([c]) => c.state === "running").map(([, m]) => { const d = new Float32Array(2048); m.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length); }));
  /** 正在放的主旋律有幾首（緊張層是另外的，長度短很多） */
  window.__songs = () => [...ears.loops].filter((s) => s.buffer.duration > 20 && s.context.state !== "closed").length;
}`;
const loudest = (p, ms = 500) => p.eval(`new Promise((ok) => { let top = 0; const end = performance.now() + ${ms}; const t = setInterval(() => { top = Math.max(top, __loud()); if (performance.now() > end) { clearInterval(t); ok(top); } }, 20); })`);

const phase = (p) => p.eval(`document.querySelector(".cc-play")?.dataset.phase ?? (document.querySelector(".cc-result") ? "result" : "intro")`);
const secs = (p) => p.eval(`Number(document.querySelector(".cc-secs b")?.textContent)`);
const saved = (p) => p.eval(`JSON.parse(sessionStorage.getItem("${KEY}"))`);
const text = (p, sel) => p.eval(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ""`);
const is = (p, want, ms) => until(async () => (await phase(p)) === want, `進到 ${want}`, ms);
const whole = (g) => areaOf(G.plateOf(g.seed, g.n).meat);
const meat = (g) => g.pieces.reduce((s, x) => s + areaOf(x), 0);
/** 盤子上的肉有沒有少 */
const noLoss = (g) => assert.ok(Math.abs(meat(g) - whole(g)) < 0.5, `肉從 ${whole(g)} 變成 ${meat(g)}`);

async function open(b, { url = PAGE, ...size } = {}) {
  const p = await b.page(size);
  await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: EAR + `addEventListener("cat-can:card", (e) => (window.__card = e.detail));` });
  await p.go(url);
  await until(() => p.eval(`!!document.querySelector(".cc-btn-start:not([disabled]), .cc-play, .cc-result")`), "可以開始");
  return p;
}
async function start(p) {
  await p.tap(".cc-btn-start");
  await is(p, "cut");
}
/** 用固定的一組罐頭開局，每次測的都一樣 */
const seeded = (seed) => `${PAGE}?c=${seed.toString(36)}-0-0-0-0`;
/** 切一盤。goals 見 cat-can-robot */
async function serveOne(p, goals, pace) {
  const g = await saved(p);
  const how = plan(g, goals?.(g.diners.length));
  for (const [a, b] of how.strokes) await p.swipe(a, b, { steps: 4, wait: pace });
  await until(async () => (await phase(p)) !== "cut", "端盤", 4000).catch(async (e) => {
    const now = await saved(p);
    throw new Error(`${e.message}：${g.shape} 要 ${g.diners.length} 份，切出 ${now.pieces.length} 塊，最後一刀 ${now.last}，畫面 ${await phase(p)}，刀 ${JSON.stringify(how.strokes)}`);
  });
  return how;
}
/** 畫面、存檔、結果圖三邊對帳 */
async function audit(p) {
  const g = await saved(p);
  const card = await until(() => p.eval("window.__card"), "結果圖");
  const e = G.endingOf(g.log);
  assert.equal(card.title, e.title);
  assert.equal(await text(p, ".cc-story h1"), `四隻貓分罐頭，這局的下場\n${e.title}`);
  assert.equal(card.plates, g.log.length);
  assert.equal(card.score, G.fairness(g.log));
  assert.deepEqual(card.tally, Object.fromEntries(G.tallyOf(g.log).map((t) => [CATS[t.cat].name, t.grudges])));
  // 記最多筆的那隻曾經因為正字太長，沒寫總共少多少
  assert.deepEqual(card.losses, Object.fromEntries(G.tallyOf(g.log).filter((t) => t.grudges).map((t) => [CATS[t.cat].name, t.short])));
  assert.deepEqual(card.overflow, []);
  assert.equal(card.missing, 0);
  const story = card.pick < 0 ? null : G.storyOfPlate(g.log[card.pick]);
  if (story) {
    assert.equal(card.reason, G.reasonOf(story));
    assert.deepEqual([...card.labels].sort(), story.plate.shares.map((s) => `${CATS[s.cat].name}${s.grams}`).sort());
    if (story.victims.length) assert.deepEqual(card.cats, story.victims.map((v) => ({ cat: v.cat, mood: v.mood })));
    else assert.ok(card.cats.every((c) => c.mood === (story.plate.shares.some((s) => s.cat === c.cat) ? "happy" : "watch")));
  }
  for (const x of g.log) assert.equal(x.shares.reduce((s, y) => s + y.grams, 0), 120);
  return { g, card, e };
}
async function savePng(p, name) {
  await sleep(900);
  const to = path.join(OUT, `${name}.png`);
  assert.equal(await p.download(to, () => p.tap(".cc-cardbtns a")), "四隻貓分罐頭.png");
  const { width, height, format } = await sharp(to).metadata();
  assert.deepEqual([width, height, format], [1080, 1440, "png"]);
  return fs.readFileSync(to).toString("base64");
}
/** 每一盤都照 how 切，一路玩到結束 */
async function playOut(p, goals, { think = 700, pace } = {}) {
  for (;;) {
    const now = await phase(p);
    if (now === "result") return;
    if (now !== "cut") {
      await sleep(80);
      continue;
    }
    await sleep(think);
    const g = await saved(p);
    if (g?.phase !== "cut" || g.pieces.length > 1) continue;
    const how = plan(g, goals?.(g.diners.length));
    for (const [a, b] of how.strokes) if ((await phase(p)) === "cut") await p.swipe(a, b, { steps: 4, wait: pace });
    await sleep(60);
  }
}

const cases = {
  /** 照真的時間玩完一局，切得很準 */
  async fair(b, note) {
    const p = await open(b, { url: seeded(4242) });
    assert.equal(await p.eval("__ears.made"), 0, "按開始之前就開了喇叭");
    const at = Date.now();
    await start(p);
    assert.equal(await p.eval("location.search"), "", "開局後網址要乾淨");
    await playOut(p);
    const took = (Date.now() - at) / 1000;
    assert.ok(took > 60 && took < 64, `一局花了 ${took} 秒`);
    const { g, card, e } = await audit(p);
    assert.ok(card.score >= 95, `公平度 ${card.score}`);
    assert.equal(g.log.length >= 12, true);
    await savePng(p, `real-fair-${e.id}`);
    note(`實際 ${took.toFixed(1)} 秒，${g.log.length} 盤，公平度 ${card.score}，「${e.title}」${card.reason}`);
    return p;
  },
  /** 照真的時間玩完一局，切得歪。倒數、音樂、緊張層都聽 */
  async crooked(b, note) {
    const p = await open(b);
    await start(p);
    await until(async () => (await loudest(p, 100)) > 0.003, "開始後有音樂");
    let most = 0;
    let quietest = 1;
    const listen = (async () => {
      while ((await phase(p)) !== "result") {
        most = Math.max(most, await p.eval("__songs()"));
        const s = await secs(p);
        if (s > 2 && s < 58) quietest = Math.min(quietest, await loudest(p, 300));
        await sleep(400);
      }
    })();
    await playOut(p, (n) => ({ 2: [0.42], 3: [0.25, 0.7], 4: [0.17, 0.45, 0.72] })[n], { think: 1100 });
    await listen;
    assert.equal(most, 1, `同時有 ${most} 首音樂`);
    assert.ok(quietest > 0.001, "玩到一半音樂斷了");
    const { g, card, e } = await audit(p);
    await sleep(1500);
    assert.equal(await p.eval("__songs()"), 0, "結算後音樂還在");
    assert.ok((await loudest(p)) < 0.001, "結算後還有聲音");
    await savePng(p, `real-crooked-${e.id}`);
    note(`${g.log.length} 盤，公平度 ${card.score}，「${e.title}」${card.reason}`);
    return p;
  },
  /** 三局不同的切法，存三張圖，圖都不一樣，內容都對得上那一局 */
  async cards(b, note) {
    const p = await open(b, { width: 1280, height: 800, touch: false, dpr: 1 });
    const files = new Set();
    const ends = [];
    const ways = [null, (n) => ({ 2: [0.2], 3: [0.12, 0.8], 4: [0.1, 0.3, 0.9] })[n], (n) => ({ 2: [0.47], 3: [0.28, 0.63], 4: [0.2, 0.47, 0.73] })[n]];
    for (const [i, how] of ways.entries()) {
      if (i) {
        await p.tap(".cc-btn-again");
        await is(p, "cut");
      } else await start(p);
      assert.ok((await secs(p)) >= 59);
      for (let k = 0; k < 6; k++) {
        await is(p, "cut");
        await serveOne(p, how);
      }
      await is(p, "cut");
      await p.eval("window.__card = null");
      await p.resumeWith(PAGE, { left: 400 });
      await p.tap(".cc-paused .cc-btn-main");
      await is(p, "result");
      const { card, e } = await audit(p);
      ends.push(e.id);
      files.add(await savePng(p, `game-${i + 1}-${e.id}`));
      note(`第 ${i + 1} 局「${e.title}」公平度 ${card.score}：${card.reason}`);
      if (i) assert.match(await text(p, ".cc-versus"), /上一局/);
    }
    assert.equal(files.size, 3);
    assert.equal(new Set(ends).size, 3, ends.join());
    // 點別盤，圖跟著換
    const was = await p.eval("window.__card.pick");
    const other = was === 0 ? 1 : 0;
    await p.tap(".cc-plates button", other);
    await until(() => p.eval(`window.__card.pick === ${other}`), "換一盤上圖");
    await audit(p);
    return p;
  },
  /** 沿著邊切、只刮一點、劃過凹口、劃一半、亂按 */
  async edges(b, note) {
    const p = await open(b, { url: seeded(77) });
    await start(p);
    await p.resumeWith(PAGE, (() => {
      const n = Array.from({ length: 12 }, (_, i) => i).find((i) => G.plateOf(77, i).diners.length === 4);
      const { shape, diners, meat: m } = G.plateOf(77, n);
      return { n, shape, diners, pieces: [m], phase: "cut", t: 0, last: null };
    })());
    await p.tap(".cc-paused .cc-btn-main");
    let g = await saved(p);
    const xs = g.pieces[0].outer.map((q) => q[0]);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const says = async () => text(p, ".cc-task");
    for (const [from, to, want] of [
      [[x0 + 0.4, 0], [x0 + 0.4, 400], /只刮到邊/],
      [[x0 - 14, 0], [x0 - 14, 400], /沒碰到肉/],
      [[200, -10], [200, 60], /沒切斷|沒碰到肉/],
      [[x1 - 0.4, 400], [x1 - 0.4, 0], /只刮到邊/],
    ]) {
      await p.swipe(from, to);
      await until(async () => want.test(await says()), String(want));
      g = await saved(p);
      assert.equal(g.pieces.length, 1);
      noLoss(g);
    }
    const before = g.swipes;
    // 輕點、第二根手指、右鍵拖曳，都不算一刀
    for (const [x, y] of [[200, 200], [120, 260], [201, 200]]) await p.swipe([x, y], [x + 2, y + 2], { steps: 1 });
    assert.equal((await saved(p)).swipes, before);
    const [[ax, ay], [bx, by]] = await p.onPlate([[60, 20], [330, 20]]);
    await p.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: ax, y: ay, id: 1 }] });
    await p.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: ax, y: ay, id: 1 }, { x: bx, y: by, id: 2 }] });
    await p.cdp("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: ax, y: ay, id: 1 }, { x: bx, y: by + 300, id: 2 }] });
    await p.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(60);
    assert.equal((await saved(p)).swipes, before, "第二根手指也切下去了");
    // 從字上、從貓身上開始劃，也要切得到
    const [mid] = await p.onPlate([[0, 0]]);
    const task = await p.spot(".cc-task");
    assert.ok(task.y < mid[1] + 40);
    noLoss(await saved(p));
    // 兩百刀快速亂劃，每一步都對帳
    let n = 0;
    let cuts = 0;
    let seed = 9;
    const r = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
    const end = Date.now() + 25_000;
    while (n < 200 && Date.now() < end) {
      if ((await phase(p)) === "result") break;
      const a = [r() * 400, r() * 400];
      await p.swipe(a, [r() * 400, r() * 400], { steps: 2 });
      n++;
      const now = await saved(p);
      noLoss(now);
      if (now.phase === "serve") {
        cuts++;
        assert.equal(now.served.shares.reduce((s, x) => s + x.grams, 0), 120);
        assert.ok(Math.abs(now.served.shares.flatMap((s) => s.parts).reduce((s, x) => s + areaOf(x), 0) - whole(now)) < 0.5);
      }
    }
    note(`亂劃 ${n} 刀，沒有一刀讓肉變少；端盤畫面看到 ${cuts} 次`);
    return p;
  },
  /** 最後一秒連劃，馬上重玩：上一局的倒數、音樂、刀都不能留下來 */
  async last(b, note) {
    const p = await open(b, { url: seeded(31) });
    await start(p);
    await serveOne(p);
    await is(p, "cut");
    await p.resumeWith(PAGE, { left: 2600 });
    await p.tap(".cc-paused .cc-btn-main");
    await until(async () => (await loudest(p, 100)) > 0.003, "音樂接回來");
    let n = 0;
    for (; (await phase(p)) !== "result" && n < 400; n++) await p.swipe([60 + ((n * 37) % 280), 0], [90 + ((n * 53) % 280), 400], { steps: 2 });
    // 手還沒停，結果頁已經出來：不能誤按
    for (let i = 0; i < 6; i++) await p.tapAt(195, 330 + i * 40);
    assert.equal(await phase(p), "result");
    const one = await saved(p);
    assert.equal(one.left, 0);
    noLoss(one);
    await sleep(700);
    await p.tap(".cc-btn-again");
    await p.tapAt(195, 400);
    await p.tapAt(195, 400);
    await is(p, "cut");
    const two = await saved(p);
    assert.equal(two.run, one.run + 1, "連點開了兩局");
    assert.equal(two.log.length, 0);
    assert.equal(two.pieces.length, 1);
    assert.ok(two.left > 59_000);
    // 量四秒：時間照真的走，音樂只有一首，沒有滴答聲
    const from = [await p.eval("performance.now()"), (await saved(p)).left];
    await p.eval("__ears.shots.length = 0");
    let most = 0;
    for (let i = 0; i < 20; i++) {
      most = Math.max(most, await p.eval("__songs()"));
      await sleep(200);
    }
    await p.eval(`dispatchEvent(new Event("pagehide"))`);
    const to = [await p.eval("performance.now()"), (await saved(p)).left];
    const [real, clock] = [to[0] - from[0], from[1] - to[1]];
    assert.ok(Math.abs(real - clock) < 1100, `真的過了 ${real}，遊戲過了 ${clock}`);
    assert.equal(most, 1, `同時有 ${most} 首音樂`);
    assert.deepEqual(await p.eval("__ears.shots"), [], "新的一局才剛開始就有音效");
    note(`最後 2.6 秒劃了 ${n} 刀；新的一局 ${(real / 1000).toFixed(1)} 秒走了 ${(clock / 1000).toFixed(1)} 秒，音樂 1 首`);
    return p;
  },
  /** 靜音之後切走再回來；沒靜音的切走也一樣 */
  async away(b, note) {
    const p = await open(b);
    await start(p);
    await until(async () => (await loudest(p, 100)) > 0.003, "有音樂");
    await p.tap(".cc-hud .cc-round");
    await sleep(400);
    assert.ok((await loudest(p)) < 0.0005, "靜音後還有聲音");
    await serveOne(p, () => [0.2]);
    await until(() => p.eval(`!!document.querySelector(".cc-verdict")`), "判決");
    assert.match(await text(p, ".cc-verdict"), /少 \d+ 公克/);
    assert.equal(await p.eval(`document.querySelectorAll(".cc-got[data-short]").length`), 1);
    await is(p, "cut");
    const left = (await saved(p)).left;
    assert.equal(await p.away(3000), "hidden");
    await until(() => text(p, ".cc-paused"), "暫停畫面");
    const after = (await saved(p)).left;
    assert.ok(left - after < 1500, `切走三秒，扣了 ${left - after} 毫秒`);
    assert.ok((await loudest(p)) < 0.0005, "回來自己出聲了");
    await p.tap(".cc-paused .cc-btn-main");
    await is(p, "cut");
    await sleep(500);
    assert.ok((await loudest(p)) < 0.0005, "靜音的人按繼續，聲音跑出來了");
    assert.equal(await p.eval(`document.querySelector(".cc-hud .cc-round").getAttribute("aria-pressed")`), "false");
    // 打開聲音，再切走一次
    await p.tap(".cc-hud .cc-round");
    await until(async () => (await loudest(p, 100)) > 0.003, "聲音打開");
    await p.away(1200);
    assert.ok((await loudest(p)) < 0.0005, "暫停中還有聲音");
    await p.tap(".cc-paused .cc-btn-main");
    await until(async () => (await loudest(p, 100)) > 0.003, "聲音接回來");
    assert.equal(await p.eval("__songs()"), 1);
    note(`切走三秒只扣 ${Math.round(left - after)} 毫秒，靜音回來還是靜音`);
    return p;
  },
  /** 上一頁、重新整理、轉橫、按暫停、離開再回來 */
  async leave(b, note) {
    const p = await open(b);
    await start(p);
    await serveOne(p, () => [0.3]);
    await is(p, "cut");
    const g = await saved(p);
    await p.go(PAGE);
    await until(() => text(p, ".cc-paused"), "接回那一局");
    assert.equal(await p.eval("__ears.made"), 0, "重新整理後自己出聲");
    const h = await saved(p);
    assert.deepEqual([h.n, h.log.length, h.shape], [g.n, 1, g.shape]);
    await p.tap(".cc-paused .cc-btn-main");
    await is(p, "cut");
    await p.size(844, 390);
    await sleep(300);
    const how = plan(await saved(p));
    for (const [x, y] of how.strokes) await p.swipe(x, y);
    await until(async () => (await phase(p)) === "serve", "轉橫也切得到");
    await p.size(390, 664);
    await is(p, "cut");
    // 切一半的時候暫停，那一刀作廢，回來可以繼續切
    const up = await p.swipe([200, 0], [200, 200], { hold: true });
    await p.eval(`document.querySelector('[aria-label="暫停"]').click()`);
    await until(() => text(p, ".cc-paused"), "暫停");
    await up();
    const paused = await saved(p);
    await sleep(1200);
    assert.equal((await saved(p)).left, paused.left, "暫停時還在倒數");
    await p.tap(".cc-paused .cc-btn-main");
    await is(p, "cut");
    assert.equal(await p.eval(`!!document.querySelector(".cc-knife")`), false, "暫停前那一刀還留著");
    await serveOne(p);
    // 站內離開再按上一頁
    await is(p, "cut");
    // 連劃幾刀之後，第一下點擊曾經被瀏覽器吃掉，所以這裡一定要用手指點，而且只點一下
    await p.tap('[aria-label="暫停"]');
    await until(() => text(p, ".cc-paused"), "點一下就要暫停");
    await p.tap(".cc-paused .cc-btn-text");
    await is(p, "intro");
    assert.equal(await p.eval(`document.documentElement.classList.contains("cc-lock")`), false);
    assert.equal(await saved(p), null);
    await p.tap(".cc-back");
    await until(() => p.eval(`location.pathname === "/tools"`), "回工具頁");
    await p.eval("void setTimeout(() => history.back())");
    await until(async () => (await phase(p)) === "intro" && (await p.eval(`!!document.querySelector(".cc-btn-start:not([disabled])")`)), "上一頁回來");
    await sleep(200);
    assert.equal(await p.eval("Math.round(scrollY)"), 0, "回來時開頭畫面被捲走");
    await start(p);
    assert.ok((await secs(p)) >= 59);
    // 玩到一半按上一頁，再按下一頁
    await p.eval("void setTimeout(() => history.back())");
    await until(() => p.eval(`location.pathname !== "/cat-can"`), "離開");
    assert.equal(await p.eval(`document.documentElement.classList.contains("cc-lock") || !!document.querySelector("body > header[inert]")`), false, "別頁被鎖住");
    await sleep(300);
    assert.ok((await loudest(p)) < 0.0005, "離開頁面還有音樂");
    await p.eval("void setTimeout(() => history.forward())");
    await until(() => text(p, ".cc-paused"), "回來還在");
    note("重新整理、轉橫、切一半暫停、上一頁下一頁，局都接得回來");
    return p;
  },
  /** 一盤都沒切、朋友的網址、亂改的網址、分享和複製 */
  async links(b, note) {
    const p = await open(b);
    await start(p);
    const zero = await saved(p);
    await p.resumeWith(PAGE, { left: 300 });
    await p.tap(".cc-paused .cc-btn-main");
    await is(p, "result");
    const { e } = await audit(p);
    assert.equal(e.id, "stare");
    await p.eval(`navigator.clipboard.writeText = (t) => ((window.__copied = t), Promise.resolve()); navigator.share = undefined`);
    await sleep(900);
    await p.tap(".cc-note button");
    const url = await until(() => p.eval("window.__copied"), "複製");
    assert.equal(url, `https://judyxi.github.io/cat-can?c=${zero.seed.toString(36)}-0-0-0-0`);
    await p.tap(".cc-cardbtns button");
    await until(() => p.eval(`window.__copied.includes("光看不切")`), "分享文字");
    // 同一組罐頭重切
    await p.tap(".cc-story .cc-btn-text");
    await is(p, "cut");
    assert.equal((await saved(p)).seed, zero.seed);
    // 朋友那邊打開
    const q = await open(b, { url: `${PAGE}?c=${zero.seed.toString(36)}-9-63-3-21` });
    assert.match(await text(q, ".cc-friend"), /9 盤.*63.*柚子.*21 公克/s);
    await start(q);
    assert.equal((await saved(q)).seed, zero.seed);
    for (const bad of ["", "%20%20", "🐱🐱🐱", "<img src=x onerror=alert(1)>", "a".repeat(3000), "1-1-101-1-1", "%E0%A4%A", "0-0-0-0-0-0"]) {
      // 離開頁面時遊戲會存檔，所以先到別頁再清
      await q.go(`${SITE}/robots.txt`);
      await q.eval("sessionStorage.clear()");
      await q.go(`${PAGE}?c=${bad}`);
      await until(() => q.eval(`!!document.querySelector(".cc-btn-start:not([disabled])")`), `壞網址也能開始 ${bad.slice(0, 20)}`);
      assert.equal(await q.eval(`!!document.querySelector(".cc-friend")`), false, bad.slice(0, 20));
    }
    await start(q);
    assert.deepEqual(q.problems, []);
    note("沒切也有結果圖；朋友拿到同一組罐頭；八種壞網址都當作沒有");
    return p;
  },
  /** 只用鍵盤玩 */
  async keys(b, note) {
    const p = await open(b, { width: 1280, height: 800, touch: false, dpr: 1 });
    const press = async (key, code, vk) => {
      await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk });
      await p.cdp("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
    };
    await p.eval(`document.querySelector(".cc-btn-start").focus()`);
    await p.key("Enter");
    await is(p, "cut");
    await press("ArrowRight", "ArrowRight", 39);
    await press("ArrowUp", "ArrowUp", 38);
    assert.equal(await p.eval(`!!document.querySelector(".cc-knife[data-keys]")`), true);
    await p.key("Enter");
    await is(p, "serve");
    await is(p, "cut");
    await p.key("p");
    await until(() => text(p, ".cc-paused"), "按 P 暫停");
    assert.equal(await p.eval(`document.activeElement.textContent`), "繼續切");
    await p.key("Enter");
    await is(p, "cut");
    await sleep(200);
    await p.key("Enter");
    await p.key("Enter");
    await is(p, "serve");
    assert.equal((await saved(p)).log.length, 2);
    note("Enter 開始、方向鍵瞄準、Enter 切、P 暫停");
    return p;
  },
  /** 網路很慢、聲音和圖抓不到、玩到一半斷網 */
  async network(b, note) {
    const p = await b.page({});
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: EAR + `addEventListener("cat-can:card", (e) => (window.__card = e.detail));` });
    await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 50_000 });
    const at = Date.now();
    await p.cdp("Page.navigate", { url: PAGE });
    await until(() => p.eval(`!!document.querySelector(".cc-btn-start:not([disabled])")`), "慢網路可以開始", 40000);
    const slow = Date.now() - at;
    await start(p);
    await serveOne(p, () => [0.3]);
    await until(() => p.eval(`(window.__c = window.__c ?? 0, performance.getEntriesByType("resource").filter((r) => r.name.includes("/cats/") && r.responseEnd).length >= 24)`), "貓圖到齊", 40000);
    await p.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await is(p, "cut");
    await serveOne(p, () => [0.3]);
    await is(p, "cut");
    await p.eval(`(() => { const g = JSON.parse(sessionStorage.getItem("${KEY}")); window.__left = g.left; })()`);
    // 斷網不能換頁，讓頁面裡的時鐘直接跳到最後
    await p.eval(`{ const real = performance.now.bind(performance); let skip = 0; performance.now = () => real() + skip; const t = setInterval(() => { skip += 700; if (document.querySelector(".cc-result")) clearInterval(t); }, 25); }`);
    // 電腦忙的時候，時鐘一次跳太多，遊戲會當成切走而停下來，按繼續
    let stops = 0;
    await until(async () => {
      if (await text(p, ".cc-paused")) {
        stops++;
        await p.tap(".cc-paused .cc-btn-main");
      }
      return (await phase(p)) === "result";
    }, "結算", 30000);
    if (stops) note(`時鐘跳太快停了 ${stops} 次，按繼續都接得回來`);
    await audit(p);
    note(`約 400 kbps 的網路，${(slow / 1000).toFixed(1)} 秒可以按開始；斷網後照樣結算、出圖`);
    // 聲音全部抓不到，遊戲照玩
    const q = await b.page({});
    await q.cdp("Page.addScriptToEvaluateOnNewDocument", { source: EAR });
    await q.cdp("Network.setBlockedURLs", { urls: ["*/sounds/*"] });
    await q.go(PAGE);
    await until(() => q.eval(`!!document.querySelector(".cc-btn-start:not([disabled])")`), "沒聲音也能開始");
    await start(q);
    await serveOne(q);
    await is(q, "cut");
    assert.deepEqual(q.problems, []);
    return p;
  },
  /** 結果圖畫不出來、不能存東西的瀏覽器 */
  async broken(b, note) {
    const p = await b.page({});
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `Object.defineProperty(window, "sessionStorage", { get() { throw new Error("no"); } }); Object.defineProperty(window, "localStorage", { get() { throw new Error("no"); } }); window.AudioContext = undefined; window.webkitAudioContext = undefined; HTMLCanvasElement.prototype.getContext = () => null; { const real = performance.now.bind(performance); performance.now = () => real() * 5; }` });
    await p.go(PAGE);
    await until(() => p.eval(`!!document.querySelector(".cc-btn-start:not([disabled])")`), "可以開始");
    await p.tap(".cc-btn-start");
    await is(p, "cut");
    await p.swipe([200, 0], [200, 400]);
    // 電腦忙的時候一格畫面拖太久，遊戲會自己停下來，按繼續
    await until(async () => {
      if (await text(p, ".cc-paused")) await p.tap(".cc-paused .cc-btn-main");
      return (await phase(p)) === "result";
    }, "結算", 30000);
    await until(async () => /截圖/.test(await text(p, ".cc-cardbox")), "畫不出圖的說明");
    note("不能存檔、沒有聲音、沒有 canvas，還是能玩完看到結果");
    return p;
  },
};

/** 讓這一局馬上結束，看結果 */
async function hurry(p) {
  await is(p, "cut");
  await p.resumeWith(PAGE, { left: 300 });
  await p.tap(".cc-paused .cc-btn-main");
  await is(p, "result");
  await sleep(900);
}
/** 點得到才算看得見：按鈕中心點到的要是它自己 */
const reachable = (p, sel) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && !!hit && (e.contains(hit) || hit.contains(e)); })()`);

Object.assign(cases, {
  /** 手機橫放：開頭的返回和靜音鈕曾經看得到卻按不到，結果圖也蓋住過它們，還要捲三個畫面才看得到按鈕 */
  async sideways(b, note) {
    for (const [width, height] of [[568, 320], [740, 300], [844, 390], [932, 430]]) {
      const p = await open(b, { url: seeded(7), width, height });
      for (const sel of [".cc-btn-start", ".cc-back", ".cc-intro-top .cc-round"]) assert.ok(await reachable(p, sel), `${width}×${height} 開頭的 ${sel} 按不到`);
      await start(p);
      await serveOne(p, () => [0.3]);
      await hurry(p);
      for (const sel of [".cc-back", ".cc-intro-top .cc-round"]) assert.ok(await reachable(p, sel), `${width}×${height} ${sel} 被蓋住`);
      const card = await p.eval(`document.querySelector(".cc-cardbox").getBoundingClientRect().height`);
      assert.ok(card < height * 1.2, `${width}×${height} 結果圖高 ${card}`);
      assert.deepEqual(p.problems, []);
    }
    note("四種橫放，開罐、返回、靜音鈕都按得到，結果圖不會塞滿畫面");
    return b.page({});
  },
  /** 字放大：暫停鈕曾經被推出畫面，結果圖曾經被切掉右半邊 */
  async bigtext(b, note) {
    for (const [width, height, zoom] of [[375, 667, 1.3], [375, 667, 2], [320, 568, 1.5]]) {
      const p = await b.page({ width, height });
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: EAR + `addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("font-size", "${zoom * 100}%", "important"));` });
      await p.go(seeded(7));
      await until(() => p.eval(`!!document.querySelector(".cc-btn-start:not([disabled])")`), "可以開始");
      await start(p);
      for (const sel of [".cc-hud .cc-round", '[aria-label="暫停"]']) assert.ok(await reachable(p, sel), `${zoom} 倍 ${sel} 按不到`);
      await serveOne(p, () => [0.2]);
      await until(() => p.eval(`!!document.querySelector(".cc-verdict")`), "判決");
      const lines = await p.eval(`[...document.querySelectorAll(".cc-verdict .cc-ph")].filter((e) => e.getClientRects().length > 1 || e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).fontSize) * 1.9).map((e) => e.textContent)`);
      assert.deepEqual(lines, [], `${zoom} 倍 一個詞被拆成兩行`);
      const plate = await p.eval(`document.querySelector(".cc-board svg").getScreenCTM().a * 388`);
      assert.ok(plate > width * 0.6, `${zoom} 倍 盤子只剩 ${plate}`);
      await hurry(p);
      const out = await p.eval(`[...document.querySelectorAll(".cc-result :is(h1, p, b, a, button, img, dt, dd, i, em, li > span)")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => e.className || e.textContent || e.tagName)`);
      assert.deepEqual(out, [], `${width} 寬、${zoom} 倍 跑出畫面`);
      assert.deepEqual(p.problems, []);
    }
    note("1.3、1.5、2 倍字，暫停鈕按得到，一個詞不拆兩行，結果頁沒有超出畫面");
    return b.page({});
  },
  /** 手機強制深色：盤子還是白的，字卻變白，「匡啷！」整句看不見 */
  async dark(b, note) {
    const p = await b.page({});
    await p.cdp("Emulation.setAutoDarkModeOverride", { enabled: true });
    await p.go(seeded(7));
    await until(() => p.eval(`!!document.querySelector(".cc-btn-start:not([disabled])")`), "可以開始");
    const { data } = await p.cdp("Page.captureScreenshot", { format: "png" });
    const { width, height } = await sharp(Buffer.from(data, "base64")).metadata();
    // 桌子的左下角：應該還是蜂蜜色，不是黑的
    const px = await sharp(Buffer.from(data, "base64")).extract({ left: 6, top: height - 12, width: Math.min(6, width), height: 4 }).removeAlpha().raw().toBuffer();
    assert.ok(px[0] > 220 && px[1] > 180, `桌子變成 rgb(${px[0]}, ${px[1]}, ${px[2]})`);
    note("強制深色時，整頁顏色不變");
    return p;
  },
  /** 朋友傳來的罐頭：不切了還在，玩完會跟朋友比，重切也一樣；公平的那盤不能有紅牌子 */
  async friend(b, note) {
    const p = await open(b, { url: `${PAGE}?c=7-9-63-3-21` });
    await start(p);
    await p.tap('[aria-label="暫停"]');
    await until(() => text(p, ".cc-paused"), "暫停");
    await p.tap(".cc-paused .cc-btn-text");
    await until(async () => /朋友端出 9 盤/.test(await text(p, ".cc-friend")), "回到開頭，朋友的成績還在");
    await start(p);
    // 每隻差一公克以內算公平，少一公克的不能標紅
    await serveOne(p, () => [0.49]);
    await until(() => p.eval(`!!document.querySelector(".cc-verdict[data-fair]")`), "公平");
    assert.notEqual(await p.eval(`document.querySelectorAll(".cc-got")[0].textContent`), "60g");
    assert.equal(await p.eval(`document.querySelectorAll(".cc-got[data-short]").length`), 0, "公平的盤還有紅牌子");
    await hurry(p);
    const g = await saved(p);
    const now = { score: G.fairness(g.log), plates: g.log.length };
    assert.equal((await text(p, ".cc-versus")).replace(/\s/g, ""), G.versusFriend(now, g.rival).replace(/\s/g, ""));
    assert.match(await text(p, ".cc-versus"), /朋友 63，你 \d+/);
    await p.tap(".cc-story .cc-btn-text");
    await is(p, "cut");
    assert.equal((await saved(p)).rival.score, 63, "同一組重切，還是跟朋友比");
    await hurry(p);
    await p.tap(".cc-btn-again");
    await is(p, "cut");
    assert.equal((await saved(p)).rival, null, "換一組罐頭就不比了");
    note("朋友的成績留得住，玩完會比，換一組就不比");
    return p;
  },
  /** 從朋友的網址進來，多了一塊成績：開罐鈕曾經被擠出畫面 */
  async invited(b, note) {
    const sizes = [[320, 460], [320, 568], [375, 553], [375, 667], [360, 640], [430, 740], [568, 320], [667, 375], [740, 300], [844, 390], [1366, 640], [768, 1024]];
    const p = await b.page({});
    for (const [width, height] of sizes) {
      await p.size(width, height);
      await p.go(`${PAGE}?c=7-18-68-3-26`);
      await until(() => p.eval(`!!document.querySelector(".cc-friend") && !!document.querySelector(".cc-btn-start:not([disabled])") && document.fonts.status === "loaded"`), "朋友的成績");
      for (const sel of [".cc-friend", ".cc-btn-start", ".cc-intro-top .cc-round"]) assert.ok(await reachable(p, sel), `${width}×${height} ${sel} 沒有整個看得到`);
      const hit = await p.eval(`(() => { const f = document.querySelector(".cc-friend").getBoundingClientRect(); return [...document.querySelectorAll(".cc-cats-intro .cc-name")].some((n) => n.getBoundingClientRect().bottom > f.top + 1); })()`);
      assert.equal(hit, false, `${width}×${height} 貓的名牌壓到朋友的成績`);
    }
    note(`${sizes.length} 種畫面，朋友的成績和開罐鈕都一眼看得到`);
    return p;
  },
  /** 一局記了十幾筆仇：正字變多，圖上還是要寫得下總共少幾公克 */
  async grudges(b, note) {
    const p = await open(b, { url: seeded(12) });
    await start(p);
    await serveOne(p, () => [0.2]);
    await is(p, "cut");
    const g = await saved(p);
    const one = g.log[0];
    const most = [];
    // 同一盤重複很多次，等於一直虧待同一隻
    for (const times of [11, 16, 21]) {
      await p.resumeWith(PAGE, { left: 300, log: Array.from({ length: times }, (_, n) => ({ ...one, n })), n: times });
      await p.tap(".cc-paused .cc-btn-main");
      await is(p, "result");
      const { card } = await audit(p);
      most.push(Math.max(...Object.values(card.tally)));
      await sleep(900);
      await p.tap(".cc-btn-again");
      await is(p, "cut");
      await p.eval("window.__card = null");
    }
    assert.deepEqual(most, [11, 16, 21]);
    note("記 11、16、21 筆，正字和總共少幾公克都寫得下");
    return p;
  },
  /** App 裡存不了圖：另開瀏覽器是從頭開始，說明不能講成打開就能存這一張 */
  async escape(b, note) {
    for (const who of ["lineIos", "lineAndroid", "threads"]) {
      const p = await open(b, { ua: UA[who], url: seeded(7) });
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `delete Navigator.prototype.share; delete Navigator.prototype.canShare;` });
      await start(p);
      await serveOne(p, () => [0.3]);
      await hurry(p);
      await p.tap(".cc-cardbtns a");
      await until(async () => /截圖/.test(await text(p, ".cc-note")), "說明");
      assert.match(await text(p, ".cc-note"), /下一局|下次/, `${who} 沒說清楚是下一局`);
      assert.deepEqual(p.problems, []);
    }
    note("LINE 和 Threads：先教截圖，另開瀏覽器寫明是下一局");
    return b.page({});
  },
});

/** LINE、Threads 內建瀏覽器和小手機：排版不超出，按鈕按得到，存圖有退路 */
for (const [name, who, width, height] of [
  ["line-ios", "lineIos", 375, 553], ["line-android", "lineAndroid", 360, 560], ["threads", "threads", 390, 664],
  ["small", undefined, 320, 568], ["big", undefined, 430, 740], ["wide", undefined, 667, 375],
]) {
  cases[name] = async (b, note) => {
    const p = await open(b, { ua: UA[who], width, height });
    const fits = async (where) => {
      const [w, sw] = await p.eval("[innerWidth, document.documentElement.scrollWidth]");
      assert.ok(sw <= w, `${where} ${width} 寬超出 ${sw - w}`);
    };
    await fits("開頭");
    const btn = await p.eval(`document.querySelector(".cc-btn-start").getBoundingClientRect().bottom`);
    assert.ok(btn <= height, `${width}×${height} 開頭看不到按鈕：${btn}`);
    await start(p);
    const box = await p.eval(`(() => { const m = document.querySelector(".cc-board svg").getScreenCTM(); const t = document.querySelector(".cc-task").getBoundingClientRect(); return { top: m.f + 6 * m.d, bottom: m.f + 394 * m.d, left: m.e + 6 * m.a, right: m.e + 394 * m.a, task: t.bottom, size: 388 * m.a }; })()`);
    assert.ok(box.bottom <= height && box.left >= 0 && box.right <= width && box.top >= box.task - 2, `${width}×${height} 盤子 ${JSON.stringify(box)}`);
    assert.ok(box.size >= 230, `盤子太小 ${box.size}`);
    for (let i = 0; i < 5; i++) {
      await is(p, "cut");
      await serveOne(p, (n) => ({ 2: [0.3], 3: [0.2, 0.7], 4: [0.12, 0.4, 0.7] })[n]);
      await until(() => p.eval(`!!document.querySelector(".cc-verdict")`), "判決");
      const out = await p.eval(`[...document.querySelectorAll(".cc-say, .cc-got, .cc-verdict b, .cc-cat:not([data-mood=flip]) .cc-name")].map((e) => [e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight).map(([t]) => t)`);
      assert.deepEqual(out, [], `${width}×${height} 跑出畫面`);
    }
    await is(p, "cut");
    await p.resumeWith(PAGE, { left: 300 });
    await p.tap(".cc-paused .cc-btn-main");
    await is(p, "result");
    await audit(p);
    await fits("結果");
    await sleep(900);
    if (who) {
      await p.eval(`navigator.canShare = undefined; navigator.share = undefined`);
      await p.tap(".cc-cardbtns a");
      await until(async () => /截圖/.test(await text(p, ".cc-note")), "存不了圖的說明");
      assert.equal(await p.eval(`!!document.querySelector('.cc-note a[href*="openExternalBrowser=1"]')`), who.startsWith("line"));
    }
    const small = await p.eval(`[...document.querySelectorAll(".cc button, .cc a")].filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => e.textContent)`);
    assert.deepEqual(small, [], "按鈕太小");
    note(`${width}×${height} 五盤都切得到，排版沒超出，按鈕都夠大`);
    return p;
  };
}

const want = process.argv.slice(2);
const list = Object.entries(cases).filter(([k]) => !want.length || want.includes(k));
fs.mkdirSync(OUT, { recursive: true });
const b = await launch();
const failed = [];
const queue = [...list];
// 同時跑四項。真的時間的兩局排最前面
await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
  for (let job; (job = queue.shift()); ) {
    const [name, run] = job;
    const at = Date.now();
    try {
      const p = await run(b, (t) => console.log(`  ${name}：${t}`));
      assert.deepEqual(p.problems, [], "頁面有錯誤訊息");
      console.log(`✔ ${name}（${((Date.now() - at) / 1000).toFixed(0)} 秒）`);
    } catch (err) {
      failed.push(name);
      console.log(`✖ ${name}：${err.stack?.split("\n").slice(0, 4).join("\n   ")}`);
    }
  }
}));
await b.close();
console.log(failed.length ? `沒過：${failed.join("、")}` : `${list.length} 項全過。結果圖在 ${OUT}`);
process.exitCode = failed.length ? 1 : 0;
