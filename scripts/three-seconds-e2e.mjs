// 用真的瀏覽器玩「三秒台灣」，專門做一些搗蛋的事。
// 先 npm run build、node scripts/preview.mjs 4379，再 node scripts/three-seconds-e2e.mjs
// 只跑其中幾項：node scripts/three-seconds-e2e.mjs away back
import "./mini-game/ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";
import { launch, sleep, until, UA } from "./mini-game/browser.mjs";
import { autoplay } from "./three-seconds-autoplay.mjs";
import { GOOD, KEYS } from "./three-seconds-bots.mjs";

const G = await import("../app/three-seconds/game.ts");
const L = await import("../app/three-seconds/levels.ts");
const T_ = await import("../app/three-seconds/lines.ts");
const { FIRST, USES } = await import("../app/three-seconds/art.ts");
const { posed } = await import("../app/three-seconds/pose.ts");
const SITE = process.env.SITE ?? "http://127.0.0.1:4379";
const URL_ = `${SITE}/three-seconds`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "three-seconds-cards");
const PHONE = { width: 390, height: 664 };
const LAST = "three-seconds:last:v1";
const RECORD = "three-seconds:record:v1";
fs.mkdirSync(OUT, { recursive: true });
// 同一台電腦可能開著好幾個預覽，先確認開到的是這個遊戲
if (!(await (await fetch(URL_)).text()).includes("<title>三秒台灣")) throw new Error(`${URL_} 不是「三秒台灣」，先看看這個埠是誰開的`);

const before = (p, source) => p.cdp("Page.addScriptToEvaluateOnNewDocument", { source });
/** 讓網頁裡的時間走快一點。1 就是照真的時間 */
const speed = (p, k) => before(p, `(() => { const n = performance.now.bind(performance), t = n(); performance.now = () => t + (n() - t) * ${k}; })()`);
const listen = (p) => before(p, "addEventListener('three-seconds:card', (e) => { (window.__cards ??= []).push(e.detail); })");
const stage = (p) => p.eval(`(document.querySelector(".ts-play") ? (document.querySelector(".ts-paused") ? "paused" : "play") : document.querySelector(".ts-guest") ? "guest" : document.querySelector(".ts-result") ? "result" : document.querySelector(".ts-intro") ? "intro" : "none")`);
const at = (p, want, what = want, ms = 15000) => until(async () => (await stage(p)) === want, what, ms);
const ready = (p) => until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.ts-btn-red'))"), "開始鈕按得動");
const open = async (p, url = URL_) => { await p.go(url); await ready(p); };
/** 開頁面、裝好代替手指的程式、按開始。plan 是一段程式：每一關回傳 "good"、"idle" 或失敗的號碼 */
const start = async (p, plan = `() => "good"`, url = URL_) => {
  await open(p, url);
  await p.eval(autoplay());
  await p.eval(`(__auto.on = true, __auto.plan = ${plan}, 1)`);
  await p.tap(".ts-btn-red");
  await at(p, "play", "開始玩");
};
const run = (p, f) => p.eval(`(g => ${f})(window.__auto.run)`);
const hasRun = (p, f, what, ms) => until(() => run(p, f), what ?? f, ms);
const cardReady = (p) => until(() => p.eval("!!document.querySelector('.ts-cardbox img')?.complete"), "結果卡", 20000);
const stored = (p) => p.eval(`JSON.parse(sessionStorage.getItem("${LAST}"))`);
const touch = (p, type, points) => p.cdp("Input.dispatchTouchEvent", { type, touchPoints: points });
/** 直接停在某一關的某個樣子，拿來量版面。停住的時候時間不會走完 */
const pose = async (p, id, why, turn) => {
  const s = posed(id, why);
  await p.eval(`(() => { const g = window.__auto.run; __auto.on = false; Object.assign(g, { level: ${JSON.stringify(id)}, s: ${JSON.stringify(s)}, lives: 3, turn: ${turn}, phase: ${why === null ? '"cue"' : '"after"'}, since: -1e9, missed: ${why !== null} }); return 1; })()`);
  await until(() => p.eval(`(e => e?.dataset.level === "${id}" && !!e.querySelector(".ts-cmd") && e.hasAttribute("data-out") === ${why !== null})(document.querySelector(".ts-play"))`), `${id} ${why}`);
};
const noOverflow = async (p, what) => {
  const bad = await p.eval(`(async () => { await Promise.all(document.getAnimations().map((a) => { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); }));
    const w = document.documentElement.clientWidth, h = innerHeight, out = [];
    if (document.documentElement.scrollWidth > w + 1) out.push("整頁左右會捲 " + document.documentElement.scrollWidth + ">" + w);
    const play = document.querySelector(".ts-play");
    for (const e of (play ?? document.querySelector(".ts")).querySelectorAll("button, a, h1, h2, p, li")) {
      if (e.closest(".ts-between") && e.matches(".ts-news") && !e.textContent.trim()) continue;
      const g = document.createRange(); g.selectNodeContents(e); const r = e.matches("button, a, li") ? e.getBoundingClientRect() : g.getBoundingClientRect(); if (!r.width) continue;
      if (r.left < -1 || r.right > w + 1) out.push(e.className + "：" + e.textContent.slice(0, 12) + " " + Math.round(r.left) + "~" + Math.round(r.right));
      if (play && (r.top < -1 || r.bottom > h + 1)) out.push("上下超出 " + e.className + e.textContent.slice(0, 12) + " " + Math.round(r.top) + "~" + Math.round(r.bottom));
    }
    // 失敗的那一句，每一小句都要在同一行。「杯子」拆成兩行，剩一個「子」掛在下面
    if (window.__whole) for (const e of play?.querySelectorAll(".ts-cmd[data-small] .ts-ph") ?? []) if (e.getClientRects()[0].height > parseFloat(getComputedStyle(e).lineHeight) * 1.5) out.push("斷成兩行：" + e.textContent);
    // 指令不能壓到兩顆按鈕和關數
    const cmd = play?.querySelector(".ts-cmd");
    if (cmd) { const g = document.createRange(); g.selectNodeContents(cmd); const a = g.getBoundingClientRect();
      for (const e of play.querySelectorAll(".ts-hud button, .ts-n")) { g.selectNodeContents(e); const b = e.matches("button") ? e.getBoundingClientRect() : g.getBoundingClientRect(); if (b.width && a.left < b.right - 2 && a.right > b.left + 2 && a.top + a.height * 0.1 < b.bottom - (e.matches("button") ? 0 : b.height * 0.12) && a.bottom > b.top + 2) out.push("指令「" + cmd.textContent + "」壓到 " + (e.ariaLabel ?? e.className) + " " + Math.round(b.bottom - a.top)); } }
    return out; })()`);
  assert.deepEqual(bad, [], what);
};

const T = {
  async intro(b) {
    const p = await b.page(PHONE);
    await open(p);
    assert.equal(await p.eval("document.title"), "三秒台灣 — Judy's Blog");
    assert.equal(await p.eval("document.querySelector('.ts-back').getAttribute('href')"), "/tools");
    assert.equal(await p.eval("document.querySelector('meta[property=\"og:image\"]').content"), "https://judyxi.github.io/images/three-seconds/share.png");
    const s = await p.spot(".ts-btn-red");
    assert.ok(s.bottom < 664 && s.h >= 44, `開始鈕要在第一個畫面裡：${s.bottom}`);
    assert.ok(await p.eval("document.fonts.ready.then(() => document.fonts.check('20px \"Huninn Seconds\"', '三秒台灣'))"), "字型沒載到");
    return p;
  },
  async "one-round"(b) {
    const p = await b.page(PHONE);
    await speed(p, 3);
    await listen(p);
    await start(p, "(g) => (g.n < 10 ? 'good' : 'idle')");
    await at(p, "result", "結果", 40000);
    await cardReady(p);
    const card = (await p.eval("window.__cards")).at(-1);
    assert.ok(card.font && card.foe >= 60 && card.why >= 44 && card.right < 1080, JSON.stringify(card));
    const { r, b: old, f } = await stored(p);
    const d = G.decodeShare(r);
    assert.ok(d.n >= 10 && d.n <= 13 && d.fails.length === 3, JSON.stringify(d));
    assert.deepEqual([old, f], [0, null]);
    assert.match(await p.eval("document.querySelector('.ts-story h1').textContent"), new RegExp(`^撐過 ${d.n} 關，你是${G.tierOf(d.n).name}$`));
    assert.equal(await p.eval("document.querySelectorAll('.ts-fails li').length"), 3);
    const rec = await p.eval(`JSON.parse(localStorage.getItem("${RECORD}"))`);
    assert.deepEqual([rec.plays, rec.best], [1, d.n]);
    assert.equal(await p.eval("document.querySelectorAll('.ts-levels li[data-got]').length"), rec.passed.length);
    // 重新整理，結果還在
    await p.go(URL_);
    await cardReady(p);
    assert.match(await p.eval("document.querySelector('.ts-story h1').textContent"), new RegExp(`撐過 ${d.n} 關`));
    // 存下來的檔案真的是 1080×1440
    const file = path.join(OUT, "round.png");
    await sleep(1500);
    await p.download(file, () => p.tap(".ts-btn-dark"));
    const m = await sharp(file).metadata();
    assert.deepEqual([m.width, m.height], [1080, 1440]);
    // 再撐一次，輸得比較快：說最多撐過幾關
    await p.eval(autoplay());
    await p.eval("(__auto.on = true, __auto.plan = () => 'idle', 1)");
    await p.tap(".ts-btn-red");
    await at(p, "play");
    await at(p, "result", "第二次結果", 40000);
    assert.equal(await p.eval("document.querySelector('.ts-best').textContent"), (await stored(p)).r.slice(3, 5) === "00" ? "先看懂再動手，下一次就會了" : `最多撐過 ${d.n} 關`);
    return p;
  },
  async fingers(b) {
    // 十六關都用真的觸控事件玩過。看畫面、想、點下去，跟人一樣慢
    const list = [...L.LEVEL_IDS];
    await Promise.all([0, 1, 2, 3].map(async () => {
      const p = await b.page(PHONE);
      await start(p, "() => 'good'");
      await p.eval("(__auto.on = false, 1)");
      while (list.length) {
        const id = list.shift();
        for (let k = 1; ; k++) {
          await p.eval(`(() => { const g = window.__auto.run; g.bag = [${JSON.stringify(id)}]; g.lives = 3; g.n = 0; g.phase = "after"; g.since = 1e9; g.s.end = -1; return 1; })()`);
          await hasRun(p, `g.level === "${id}" && g.phase === "play"`);
          const memo = {};
          let down = false;
          const map = await p.eval("(() => { const cv = document.querySelector('.ts-play canvas'), m = cv.getContext('2d').getTransform(), d = cv.width / cv.clientWidth; return [m.a / d, m.e / d, m.f / d]; })()");
          let s;
          for (;;) {
            s = await run(p, "g.phase === 'play' && g.s.end === null ? { ...g.s, r: 0, cues: [] } : g.s.end");
            if (s === null || typeof s === "number") break;
            // 這一格要做的事，連續的點之間照順序送
            const acts = GOOD[id](s, memo);
            for (const a of acts) {
              const pt = { x: a.x * map[0] + map[1], y: a.y * map[0] + map[2] };
              if (a.k === "up") { await touch(p, "touchEnd", []); down = false; } else { await touch(p, a.k === "down" ? "touchStart" : "touchMove", [pt]); down = true; }
            }
            await sleep(9);
          }
          if (down) await touch(p, "touchEnd", []);
          if (s === L.WIN) break;
          assert.ok(k < 6, `${T_.LINES[id].name}用手指玩了 ${k} 次都沒過`);
        }
      }
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async human(b) {
    // 真人的手：看到畫面 0.7～1.2 秒才動、會點歪、會按早按晚。每一件第一次看到，各玩幾局
    const N = Number(process.env.ROUNDS ?? 3);
    const list = [...L.LEVEL_IDS];
    const got = {};
    await Promise.all([[390, 664], [320, 568], [844, 390], [430, 932], [390, 664], [375, 553]].map(async ([w, h]) => {
      const p = await b.page({ width: w, height: h, dpr: 1 });
      await start(p, "() => 'good'");
      await p.eval("(__auto.on = false, 1)");
      while (list.length) {
        const id = list.shift();
        got[id] = await p.eval(`(async () => { const g = __auto.run, out = [];
          const when = (f) => new Promise((ok) => { (function look() { document.querySelector(".ts-paused .ts-btn-gold")?.click(); f() ? ok() : setTimeout(look, 5); })(); });
          for (let k = 0; k < ${N}; k++) {
            __auto.be("young");
            Object.assign(g, { bag: ["${id}"], lives: 3, n: 0, news: null, missed: false, seen: [], phase: "after", since: 1e9 });
            g.s.end = -1;
            await when(() => g.level === "${id}" && g.phase === "play");
            await when(() => g.s.end !== null);
            out.push(g.s.end === -1);
          }
          __auto.be(null);
          return out.filter(Boolean).length; })()`);
      }
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
    console.log(`   真人的手，每件 ${N} 局：${L.LEVEL_IDS.map((id) => `${T_.LINES[id].name} ${got[id]}`).join("、")}`);
    for (const id of L.LEVEL_IDS) assert.ok(got[id] >= N / 3, `${T_.LINES[id].name} ${N} 局只過 ${got[id]} 局`);
    const all = Object.values(got).reduce((a, v) => a + v, 0);
    assert.ok(all >= N * 16 * 0.88, `第一輪應該幾乎都過，${N * 16} 局只過 ${all} 局`);
  },
  async "early-finger"(b) {
    // 還在喊指令，手指就先按住開始拖：坐墊要跟著走，不用放開再按一次
    const p = await b.page(PHONE);
    await start(p, "() => 'good'");
    await p.eval("(__auto.on = false, 1)");
    for (const id of ["cup", "drip"]) {
      await p.eval(`(() => { const g = window.__auto.run; Object.assign(g, { bag: ["${id}"], phase: "after", since: 1e9, lives: 3, seen: [] }); g.s.end = -1; return 1; })()`);
      await hasRun(p, `g.level === "${id}" && g.phase === "cue"`);
      await p.eval("(__auto.run.calm = 0, 1)");
      await touch(p, "touchStart", [{ x: 195, y: 600 }]);
      await touch(p, "touchMove", [{ x: 230, y: 600 }]);
      await hasRun(p, `g.phase === "play" && g.s.t > 0.03`);
      await touch(p, "touchMove", [{ x: 330, y: 600 }]);
      await until(() => run(p, id === "cup" ? "g.s.hand > 280" : "g.s.goal > 280"), `${id} 先按住的手指沒有算`, 1500);
      await touch(p, "touchEnd", []);
    }
    return p;
  },
  async thumbs(b) {
    // 兩根拇指輪流點「關門」，前一根還沒離開就點下一根，每一下都要算
    const p = await b.page(PHONE);
    await start(p, "() => 'good'");
    await p.eval("(__auto.on = false, 1)");
    await p.eval(`(() => { const g = window.__auto.run; g.bag = ["lift"]; g.phase = "after"; g.since = 1e9; g.s.end = -1; return 1; })()`);
    await hasRun(p, "g.level === 'lift' && g.phase === 'play'");
    const A = { x: 130, y: 560, id: 1 };
    const B = { x: 260, y: 560, id: 2 };
    const was = await run(p, "g.s.open");
    await touch(p, "touchStart", [A]);
    await touch(p, "touchStart", [A, B]);
    await touch(p, "touchEnd", [A]);
    await touch(p, "touchStart", [A, B]);
    await touch(p, "touchEnd", [B]);
    await touch(p, "touchEnd", [A]);
    await sleep(60);
    const now = await run(p, "g.s.open");
    assert.ok(was - now > 0.155 * 3 - 0.1, `三下只算到 ${((was - now) / 0.155).toFixed(1)} 下`);
    return p;
  },
  async keyboard(b) {
    // 只用鍵盤：Tab 到開始、Enter、方向鍵和空白鍵、Esc 暫停再繼續，玩到結果頁
    const p = await b.page({ ...PHONE, touch: false });
    await open(p);
    await p.eval(autoplay());
    await p.eval("document.querySelector('.ts-btn-red').focus()");
    await p.key("Enter");
    await at(p, "play");
    const CODE = { left: ["ArrowLeft", 37], right: ["ArrowRight", 39], up: ["ArrowUp", 38], go: [" ", 32] };
    const send = (type, k) => p.cdp("Input.dispatchKeyEvent", { type, key: CODE[k][0], code: k === "go" ? "Space" : CODE[k][0], windowsVirtualKeyCode: CODE[k][1] });
    let [turn, memo, won] = [-1, {}, 0];
    const t = Date.now();
    while ((await stage(p)) === "play" && Date.now() - t < 26000) {
      const g = await run(p, "({ turn: g.turn, n: g.n, level: g.level, phase: g.phase, s: { ...g.s, r: 0, cues: [] } })");
      if (g.turn !== turn) { turn = g.turn; memo = {}; }
      won = g.n;
      if (g.phase === "play" && g.s.end === null) for (const a of KEYS[g.level](g.s, memo)) await send(a.k === "key" ? "keyDown" : "keyUp", a.key);
      await sleep(9);
    }
    assert.ok(won >= 5, `鍵盤只過了 ${won} 關`);
    for (const k of Object.keys(CODE)) await send("keyUp", k);
    await p.key("Escape");
    await at(p, "paused", "Esc 暫停");
    // 暫停的時候 Tab 只在兩顆按鈕之間走，不會跑到後面的畫布和聲音鈕
    for (let i = 0; i < 4; i++) {
      await p.key("Tab");
      assert.ok(await p.eval("!!document.activeElement.closest('.ts-paused') || document.activeElement === document.body"), await p.eval("document.activeElement.outerHTML.slice(0, 80)"));
    }
    await p.key("Escape");
    await at(p, "play", "Esc 繼續");
    // 什麼都不按，等到結束；空白鍵按著不放，結果頁不能一直往下捲
    await p.eval("(__auto.run.lives = 1, 1)");
    for (let i = 0; i < 3 && (await stage(p)) === "play"; i++) {
      await hasRun(p, "g.phase === 'play' || g.phase === 'done'", "下一關", 20000);
      await until(async () => (await stage(p)) !== "play" || (await run(p, "g.phase !== 'play'")), "這一關結束", 8000);
    }
    await send("keyDown", "go");
    for (let i = 0; i < 40; i++) { await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32, autoRepeat: true }); await sleep(30); }
    await at(p, "result", "結果", 30000);
    for (let i = 0; i < 20; i++) { await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32, autoRepeat: true }); await sleep(20); }
    assert.equal(await p.eval("scrollY"), 0, "按著空白鍵，結果頁自己捲下去了");
    await send("keyUp", "go");
    return p;
  },
  async "random-taps"(b) {
    // 小朋友拿到手機：整個畫面亂點亂滑，玩到結束為止
    const p = await b.page(PHONE);
    await speed(p, 2);
    await start(p, "() => 'idle'");
    const r = G.seeded(77);
    const t = Date.now();
    let taps = 0;
    while (["play", "paused"].includes(await stage(p)) && Date.now() - t < 45000) {
      if ((await stage(p)) === "paused") { await p.tap(".ts-btn-gold"); continue; }
      const pt = () => ({ x: 5 + r() * 380, y: 60 + r() * 590 });
      await touch(p, "touchStart", [pt()]);
      for (let i = r() < 0.4 ? 5 : 0; i > 0; i--) await touch(p, "touchMove", [pt()]);
      await touch(p, "touchEnd", []);
      taps++;
      await sleep(20 + r() * 90);
    }
    await at(p, "result", "亂點也有結果");
    await cardReady(p);
    console.log(`   亂點 ${taps} 下，撐了 ${G.decodeShare((await stored(p)).r).n} 關`);
    return p;
  },
  async "result-gate"(b) {
    // 結果頁一放上去就被點到（最後一關還在連點、手機又慢）：成績要留著，不能直接跳進下一局或打開分享
    for (const target of [".ts-btn-red", ".ts-cardbtns button", ".ts-cardbtns a", ".ts-back"]) {
      const p = await b.page(PHONE);
      await speed(p, 4);
      await before(p, `window.__share = 0; navigator.share = async () => { window.__share++; };
        addEventListener("three-seconds:run", () => { window.__runs = (window.__runs ?? 0) + 1; });
        new MutationObserver((_, o) => { const e = document.querySelector(".ts-result ${target}"); if (!e) return; o.disconnect(); window.__hit = 1; e.click(); }).observe(document, { childList: true, subtree: true });`);
      await start(p, "() => 'idle'");
      await p.eval("(__auto.run.lives = 1, 1)");
      await until(() => p.eval("window.__hit === 1"), "結果頁", 30000);
      await sleep(500);
      assert.deepEqual(await p.eval("[location.pathname, window.__runs, window.__share]"), ["/three-seconds", 1, 0], `${target} 太早被點到`);
      assert.equal(await stage(p), "result", target);
      assert.deepEqual(p.problems, []);
      await p.close();
    }
  },
  async mash(b) {
    // 最後一關還在連點，不能按到結果頁剛出現的按鈕
    const log = "window.__share = 0; navigator.share = async () => { window.__share++; }; addEventListener('click', (e) => { (window.__clicks ??= []).push(performance.now()); }, true); addEventListener('three-seconds:run', () => { window.__runs = (window.__runs ?? 0) + 1; })";
    for (let attempt = 1; ; attempt++) {
      const p = await b.page(PHONE);
      await before(p, log);
      await start(p, "() => 'idle'");
      await p.eval("(__auto.run.lives = 1, 1)");
      // 再撐一次、存圖片、傳給朋友、上面的連結會出現的位置
      const spots = [[195, 590], [100, 655], [290, 655], [60, 88]];
      const tap = (i) => [touch(p, "touchStart", [{ x: spots[i % 4][0], y: Math.min(660, spots[i % 4][1]) }]), touch(p, "touchEnd", [])];
      for (let i = 0; (await stage(p)) !== "result"; i++) { await Promise.all(tap(i)); await sleep(60); if ((await stage(p)) === "paused") break; }
      if ((await stage(p)) !== "result") {
        assert.ok(attempt < 4, "四次都玩到一半就暫停，這項沒有驗到");
        await p.close();
        continue;
      }
      assert.equal(await p.eval("window.__runs"), 1, "連點直接跳進下一局，成績沒看到");
      await p.eval("(window.__clicks = [], 1)");
      const taps = [];
      const from = await p.eval("performance.now()");
      for (let i = 0; i < 24; i++) { taps.push(...tap(i)); await sleep(70); }
      await Promise.all(taps);
      const clicks = await p.eval("window.__clicks ?? []");
      const gap = Math.max(...clicks.map((v, i) => v - (clicks[i - 1] ?? from)));
      // 電腦太忙，點擊之間隔太久就不算連點，這一次不能拿來判斷
      if ((gap > 380 || clicks.length < 20) && attempt < 4) { await p.close(); continue; }
      assert.ok(gap <= 380 && clicks.length >= 20, `四次都點不快：${clicks.length} 下，最久隔 ${gap}ms，這項沒有驗到`);
      assert.equal(await p.eval("location.pathname"), "/three-seconds");
      assert.equal(await p.eval("window.__share"), 0);
      assert.equal(await p.eval("window.__runs"), 1, "結果頁剛出來就按到再撐一次");
      assert.equal(await stage(p), "result");
      console.log(`   第 ${attempt} 次：連點 ${clicks.length} 下，最久隔 ${gap.toFixed(0)}ms，都沒有按到`);
      await sleep(1200);
      await cardReady(p);
      await p.tap(".ts-cardbtns button");
      await until(() => p.eval("window.__share === 1"), "傳給朋友");
      return p;
    }
  },
  async away(b) {
    const p = await b.page(PHONE);
    await start(p, "() => 'idle'");
    await hasRun(p, "g.phase === 'play' && g.s.t > 0.4");
    await touch(p, "touchStart", [{ x: 195, y: 640 }]);
    assert.equal(await p.away(3500), "hidden");
    await at(p, "paused", "回來要停著");
    const was = await run(p, "[g.s.t, g.turn, g.lives, g.level]");
    await sleep(700);
    assert.deepEqual(await run(p, "[g.s.t, g.turn, g.lives, g.level]"), was, "暫停的時候時間不能走");
    assert.match(await p.eval("document.querySelector('.ts-paused h2').textContent"), /貓在原地等你/);
    // 手指從離開前就按著，放開不能剛好按到「繼續」或「不玩了」
    await touch(p, "touchEnd", []).catch(() => {});
    await sleep(150);
    assert.equal(await stage(p), "paused");
    await p.tap(".ts-btn-gold");
    await at(p, "play", "繼續");
    assert.ok(L.LEVEL_IDS.some((id) => id === was[3]) && (await p.eval("document.querySelector('.ts-cmd').textContent")) === T_.LINES[was[3]].cmd, "回來要再說一次這一件要做什麼");
    await sleep(450);
    assert.equal((await run(p, "g.s.t")), was[0], "繼續以後先停一下再開始");
    await until(async () => (await run(p, "g.s.t")) !== was[0], "接著玩");
    return p;
  },
  async cancel(b) {
    // 來電或系統手勢把觸控搶走：不能卡住，之後照樣能點
    const p = await b.page(PHONE);
    await start(p, "() => 'good'");
    // 手裡的垃圾不能因為來電就自己飛出去
    await p.eval(`(() => { __auto.on = false; const g = window.__auto.run; g.bag = ["truck"]; g.phase = "after"; g.since = 1e9; g.s.end = -1; return 1; })()`);
    await hasRun(p, "g.level === 'truck' && g.phase === 'play'");
    await touch(p, "touchStart", [{ x: 195, y: 560 }]);
    await until(() => run(p, "g.s.press"), "拿起垃圾");
    await touch(p, "touchCancel", []);
    await until(() => run(p, "!g.s.press"), "放掉");
    await sleep(80);
    assert.equal(await run(p, "g.s.bag"), null, "來電把垃圾丟出去了");
    await p.eval(`(() => { __auto.on = false; const g = window.__auto.run; g.bag = ["noodle"]; g.phase = "after"; g.since = 1e9; g.s.end = -1; return 1; })()`);
    await hasRun(p, "g.level === 'noodle' && g.phase === 'play'");
    await touch(p, "touchStart", [{ x: 195, y: 400 }]);
    await until(() => run(p, "g.s.pour && g.s.v > 0.05"), "倒水");
    await touch(p, "touchCancel", []);
    await until(() => run(p, "!g.s.pour && !g.s.press"), "水停了");
    await touch(p, "touchStart", [{ x: 195, y: 400 }]);
    await until(() => run(p, "g.s.pour"), "再倒");
    await touch(p, "touchEnd", []);
    return p;
  },
  async rotate(b) {
    // 玩到一半一直轉方向，照樣點得準
    const p = await b.page(PHONE);
    await start(p, "() => 'good'");
    for (const [w, h] of [[844, 390], [390, 664], [664, 320], [320, 480], [390, 664]]) {
      const n = await run(p, "g.n");
      await p.size(w, h);
      await hasRun(p, `g.n >= ${n + 2} || g.phase === 'done'`, `轉成 ${w}x${h} 之後還過得了關`, 30000);
      if ((await stage(p)) === "play") await noOverflow(p, `${w}x${h}`);
      assert.ok(await run(p, "g.lives > 0"), `轉成 ${w}x${h} 之後一直失敗`);
      await p.eval("(__auto.run.lives = 3, 1)");
    }
    return p;
  },
  async layout(b) {
    // 十六關的指令和每一句失敗說明，在每一種大小都不能超出去、不能壓到按鈕
    const sizes = [[320, 480], [375, 553], [360, 740], [430, 932], [664, 320], [844, 390], [1024, 1366], [1280, 720], [1920, 1080]];
    await Promise.all([0, 1, 2].map(async () => {
      while (sizes.length) {
        const [w, h] = sizes.shift();
        const p = await b.page({ width: w, height: h, dpr: 1 });
        await start(p, "() => 'idle'");
        await p.eval("(window.__whole = true, 1)");
        await noOverflow(p, `開場 ${w}x${h}`);
        let turn = 1000;
        for (const id of L.LEVEL_IDS) for (const why of [null, ...T_.LINES[id].why.keys()]) {
          await pose(p, id, why, turn++);
          await noOverflow(p, `${w}x${h} ${id} ${why}`);
        }
        for (const news of ["faster", "life", "rival", null]) for (const n of [8, 128]) {
          await p.eval(`(Object.assign(window.__auto.run, { phase: "card", since: -1e9, news: ${JSON.stringify(news)}, n: ${n}, turn: ${turn++} }), 1)`);
          await until(() => p.eval(`document.querySelector(".ts-count")?.textContent === "${n}"`), "報關數");
          await sleep(60);
          await noOverflow(p, `${w}x${h} 報關數 ${news} ${n}`);
        }
        await p.eval("(document.querySelector('.ts-hud button[aria-label=\"暫停\"]').click(), 1)");
        await at(p, "paused");
        await noOverflow(p, `${w}x${h} 暫停`);
        assert.deepEqual(p.problems, []);
        await p.close();
      }
    }));
  },
  async pages(b) {
    // 開頭、結果、朋友的卡片，每一種大小都不會左右捲；最重要的按鈕不用捲就看得到
    const code = G.encodeShare({ n: 14, fails: [{ id: "cup", why: 0 }, { id: "find", why: 3 }, { id: "bill", why: 1 }] });
    const sizes = [[320, 480], [320, 568], [375, 553], [390, 844], [664, 320], [844, 390], [768, 1024], [1280, 720], [1920, 1080]];
    await Promise.all([0, 1, 2].map(async () => {
      while (sizes.length) {
        const [w, h] = sizes.shift();
        const p = await b.page({ width: w, height: h, touch: w < 1100, dpr: 1 });
        const seen = async (what) => {
          await noOverflow(p, `${what} ${w}x${h}`);
          const y = await p.eval("(() => { scrollTo({ top: 0, behavior: 'instant' }); const r = document.querySelector('.ts-btn-red').getBoundingClientRect(); return [r.top, r.bottom, r.height]; })()");
          // 一般手機和 LINE 的視窗要整顆都看得到，更小的至少看得到字
          assert.ok(y[2] >= 44 && y[0] > 0 && (h >= 550 ? y[1] <= h : y[0] + 30 < h), `${what} ${w}x${h} 按鈕在第一個畫面外：${y.map(Math.round)}`);
          await p.shot(path.join(OUT, `${what}-${w}x${h}.png`));
        };
        await open(p);
        await seen("intro");
        await open(p, `${URL_}?r=${code}`);
        await cardReady(p);
        await seen("guest");
        await p.eval(`(sessionStorage.setItem("${LAST}", JSON.stringify({ r: "${code}", b: 9, f: 11 })), localStorage.setItem("${RECORD}", JSON.stringify({ best: 14, plays: 2, passed: ${JSON.stringify(L.LEVEL_IDS.slice(0, 11))} })), 1)`);
        await open(p);
        await cardReady(p);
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
    const code = G.encodeShare({ n: 14, fails: [{ id: "lift", why: 0 }] });
    await Promise.all([[320, 24, 0], [360, 32, 0], [430, 32, 0], [360, 0, 130], [390, 0, 160], [412, 0, 200]].map(async ([w, px, zoom]) => {
      const name = `${w} 寬、${px ? `${px}px` : `${zoom}%`}`;
      const p = await b.page({ width: w, height: 740, dpr: 1 });
      await before(p, css(px, zoom));
      await open(p);
      await noOverflow(p, `大字開頭 ${name}`);
      await p.shot(path.join(OUT, `big-intro-${w}-${px || zoom}.png`));
      await open(p, `${URL_}?r=${code}`);
      await cardReady(p);
      await noOverflow(p, `大字朋友的卡 ${name}`);
      await p.shot(path.join(OUT, `big-guest-${w}-${px || zoom}.png`));
      await start(p, "() => 'idle'");
      let turn = 1000;
      for (const [id, why] of [["nail", null], ["typhoon", null], ["straw", 0], ["lift", 0], ["drip", 0], ["find", 3]]) {
        await pose(p, id, why, turn++);
        await noOverflow(p, `大字 ${name} ${id} ${why}`);
      }
      await p.shot(path.join(OUT, `big-play-${w}-${px || zoom}.png`));
      await p.eval("(document.querySelector('.ts-hud button[aria-label=\"暫停\"]').click(), 1)");
      await at(p, "paused");
      await noOverflow(p, `大字暫停 ${name}`);
      assert.deepEqual(p.problems, []);
      await p.close();
    }));
  },
  async "double-start"(b) {
    const p = await b.page(PHONE);
    await open(p);
    const s = await p.spot(".ts-btn-red");
    for (let i = 0; i < 6; i++) await p.tapAt(s.x, s.y);
    await sleep(300);
    assert.equal(await stage(p), "play");
    assert.equal(await p.eval("document.querySelectorAll('.ts-play').length"), 1);
    return p;
  },
  async quit(b) {
    // 不玩了：回到開頭；如果是從結果頁按「再撐一次」不小心開始的，回到上一張結果
    const p = await b.page(PHONE);
    await speed(p, 3);
    await start(p, "() => 'idle'");
    await p.eval("document.querySelector('.ts-hud button[aria-label=\"暫停\"]').click()");
    await at(p, "paused");
    await p.tap(".ts-text");
    await at(p, "intro", "回到開頭");
    assert.equal(await p.eval("document.documentElement.classList.contains('ts-lock') || document.querySelector('header').hasAttribute('inert')"), false);
    assert.equal(await p.eval(`localStorage.getItem("${RECORD}")`), null, "沒玩完不能留紀錄");
    await p.tap(".ts-btn-red");
    await at(p, "result", "結果", 30000);
    const was = (await stored(p)).r;
    await sleep(2200);
    await p.tap(".ts-btn-red");
    await at(p, "play");
    await p.eval("document.querySelector('.ts-hud button[aria-label=\"暫停\"]').click()");
    await at(p, "paused");
    await p.tap(".ts-text");
    await at(p, "result", "上一張結果還在");
    assert.equal((await stored(p)).r, was);
    return p;
  },
  async back(b) {
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    await start(p, "() => 'idle'");
    await p.eval("history.back()");
    await until(() => p.eval("location.pathname === '/tools'"), "上一頁");
    await sleep(300);
    assert.equal(await p.eval("document.documentElement.classList.contains('ts-lock')"), false);
    await p.eval("history.forward()");
    await until(() => p.eval("location.pathname === '/three-seconds' && document.readyState === 'complete'"), "下一頁");
    await until(async () => ["intro", "play", "paused"].includes(await stage(p)), "回來還能玩");
    return p;
  },
  async guest(b) {
    const p = await b.page(PHONE);
    await speed(p, 3);
    const d = { n: 2, fails: [{ id: "moz", why: 0 }, { id: "bill", why: 1 }] };
    const code = G.encodeShare(d);
    await start(p, "(g) => (g.n < 4 ? 'good' : 'idle')", `${URL_}?r=${code}`);
    assert.equal(await p.eval("location.search"), "", "網址要清掉，不然重新整理又回到朋友的卡");
    await hasRun(p, "g.news === 'rival'", "超過朋友");
    await until(() => p.eval("document.querySelector('.ts-news')?.textContent === '超過朋友了！'"), "畫面上要說");
    await at(p, "result", "結果", 40000);
    assert.match(await p.eval("document.querySelector('.ts-rival').textContent"), /^朋友撐了 2 關，你多 \d+ 關。可以傳回去了。$/);
    await open(p, `${URL_}?r=${code}${encodeURIComponent("。")}`);
    await cardReady(p);
    assert.equal(await p.eval("document.querySelector('.ts-cardbox img').alt"), `在台灣撐了 2 關，剛下飛機。最後敗給搶著付錢的阿姨：阿姨先付了，你又欠一次。`);
    const torn = "(document.querySelector('.ts-torn')?.textContent ?? '')";
    await p.eval("sessionStorage.clear()");
    for (const bad of ["zzz", "1", "%F0%9F%90%B1", "", "<script>", "1".repeat(5000), code.slice(0, -1), code.slice(0, 5), code.replace(/.$/, (c) => (c === "1" ? "0" : "1"))]) {
      await open(p, `${URL_}?r=${encodeURIComponent(bad)}`);
      assert.equal(await stage(p), "intro", bad.slice(0, 20));
      if (bad) assert.match(await p.eval(torn), /朋友的成績沒有傳完整/, bad.slice(0, 20));
      else assert.equal(await p.eval(torn), "");
    }
    await p.tap(".ts-btn-red");
    await at(p, "play", "網址壞掉也能自己玩");
    return p;
  },
  async cards(b) {
    // 二十六種敗因的結果卡都畫一張：字不能太小、不能超出去、圖要到齊
    const list = L.LEVEL_IDS.flatMap((id) => T_.LINES[id].why.map((_, why) => ({ id, why })));
    assert.equal(list.length, 26);
    const NS = [0, 3, 7, 12, 18, 25, 33, 41, 128, 1295];
    let i = 0;
    await Promise.all([0, 1, 2].map(async () => {
      const p = await b.page(PHONE);
      await listen(p);
      while (list.length) {
        const f = list.shift();
        const n = NS[i++ % NS.length];
        await p.go(`${URL_}?r=${G.encodeShare({ n, fails: [f] })}`);
        const c = await until(() => p.eval("window.__cards?.at(-1)"), `${f.id} 的卡片`, 20000);
        assert.ok(c.font && c.foe >= 60 && c.why >= 44 && c.right < 1040 && c.stamp >= 60, `${f.id} ${f.why} ${JSON.stringify(c)}`);
        const src = await until(() => p.eval("document.querySelector('.ts-cardbox img')?.src"), "圖");
        fs.writeFileSync(path.join(OUT, `card-${f.id}-${f.why}.png`), Buffer.from(src.split(",")[1], "base64"));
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
    await p.eval("document.querySelector('.ts-btn-red').click()");
    await at(p, "play");
    await sleep(200);
    for (let i = 0; i < 3 && (await scale()) > 1.02; i++) await pinch(195, 400, 150, 30);
    assert.ok((await scale()) <= 1.02, `縮不回來，停在 ${await scale()} 倍`);
    await sleep(200);
    assert.equal(await p.eval("getComputedStyle(document.querySelector('.ts-play canvas')).touchAction"), "none", "縮回來之後，兩根手指不能再縮放");
    return p;
  },
  async sound(b) {
    // 按開始才准出聲；靜音之後一路都靜音，重新整理也記得
    const p = await b.page(PHONE);
    await before(p, "window.__ctx = 0; for (const k of ['AudioContext', 'webkitAudioContext']) { const C = window[k]; if (C) window[k] = class extends C { constructor(...a) { super(...a); window.__ctx++; } }; }");
    await open(p);
    await sleep(600);
    assert.equal(await p.eval("window.__ctx"), 0, "還沒按開始就動到聲音");
    await p.tap(".ts-btn-red");
    await at(p, "play");
    await until(() => p.eval("window.__ctx > 0"), "按開始之後打開聲音");
    await p.tap(".ts-hud button");
    const muted = () => p.eval("JSON.parse(localStorage.getItem('judy-games:sound:v1')).muted");
    await until(muted, "靜音");
    assert.equal(await stage(p), "play", "按靜音不能害你暫停");
    await open(p);
    assert.ok(await muted());
    return p;
  },
  async "sound-tail"(b) {
    // 音效響到一半切走或按靜音，回來不能把剩下那一小截放完。直接量音效送出來的聲音，全程靜音
    const ears = `(() => { const E = (window.__E = { ctx: [], src: [] }); const R = window.AudioContext; window.AudioContext = class extends R { constructor(...a) { super(...a); E.ctx.push(this); } };
      const go = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) { const e = { n: this, at: this.context.currentTime, d: this.buffer.duration, end: false }; this.addEventListener("ended", () => (e.end = true)); E.src.push(e); } return go.apply(this, a); };
      E.live = () => E.src.filter((e) => !e.end && e.at + e.d > E.ctx.at(-1).currentTime + 0.3);
      E.arm = () => { const c = E.ctx.at(-1), d = new Float32Array(1024); const as = E.src.filter((e) => !e.end).map((e) => { const a = c.createAnalyser(); a.fftSize = 1024; e.n.connect(a); return a; }); let most = 0; const stop = performance.now() + 1200;
        E.heard = new Promise((ok) => { (function look() { if (c.state === "running") for (const a of as) { a.getFloatTimeDomainData(d); for (const x of d) most = Math.max(most, Math.abs(x)); } performance.now() > stop ? ok(most) : setTimeout(look, 8); })(); }); };
    })()`;
    const mute = "(document.querySelector('.ts-hud button').click(), 1)";
    for (const [how, leave, back] of [
      ["暫停再繼續", "(document.querySelector('.ts-hud button[aria-label=\"暫停\"]').click(), 1)", "(document.querySelector('.ts-btn-gold').click(), 1)"],
      ["靜音再打開", mute, mute],
    ]) {
      const p = await b.page(PHONE);
      await before(p, ears);
      await start(p, "() => 'idle'");
      await until(() => p.eval("__E.ctx.length > 0 && __E.live().length > 0"), "有一聲還在響", 20000);
      await p.eval(leave);
      await until(() => p.eval("__E.ctx.at(-1).state === 'suspended'"), "停住", 5000);
      await p.eval("__E.arm()");
      await p.eval(back);
      const loud = await p.eval("__E.heard");
      assert.equal(await p.eval("__E.ctx.at(-1).state"), "running", `${how}：回來以後沒有聲音了`);
      assert.ok(loud < 0.01, `${how}：回來多響了一小聲，最大 ${loud.toFixed(3)}`);
      assert.deepEqual(p.problems, []);
      await p.close();
    }
  },
  async storage(b) {
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    for (const v of ["{", "null", "[]", '{"best":"x","passed":[1,"no"],"plays":-3}', '{"r":5,"b":"x"}', "🐱"]) {
      await p.eval(`localStorage.setItem("${RECORD}", ${JSON.stringify(v)}); sessionStorage.setItem("${LAST}", ${JSON.stringify(v)})`);
      await open(p);
      assert.equal(await stage(p), "intro", v);
    }
    // 無痕模式之類，完全不能存
    const q = await b.page(PHONE);
    await before(q, "for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new Error('no'); } })");
    await speed(q, 4);
    await start(q, "() => 'idle'");
    await at(q, "result", "結果", 30000);
    await cardReady(q);
    assert.deepEqual(q.problems, []);
    await q.close();
    return p;
  },
  async offline(b) {
    // 頁面打開之後就斷網：只剩開頭抓到的那幾張圖，也要玩得到結果
    const KEEP = ["cat-hero", ...FIRST];
    const p = await b.page(PHONE);
    await speed(p, 3);
    await before(p, `const real = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...real, set(v) { if (/images\\/three-seconds/.test(v)) (window.__want ??= []).push(v); if (window.__cut?.(v)) v = v.replace('three-seconds', 'nowhere'); real.set.call(this, v); } }); const KEEP = ${JSON.stringify(KEEP)}; window.__cut = (v) => /images\\/three-seconds/.test(v) && !KEEP.some((k) => v.includes('/' + k + '.webp'));`);
    await open(p);
    await sleep(1500);
    await p.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await p.eval(autoplay());
    await p.eval("(__auto.on = true, __auto.plan = (g) => (g.n < 5 ? 'good' : 'idle'), 1)");
    await p.tap(".ts-btn-red");
    await at(p, "result", "斷網的結果", 40000);
    await cardReady(p);
    const played = await p.eval("[...new Set(__auto.log.map((l) => l.id))].sort()");
    assert.ok(played.length >= 2, played.join());
    assert.deepEqual(played.filter((id) => !USES[id].every((n) => KEEP.includes(n))), [], "抽到沒有圖的關");
    await p.shot(path.join(OUT, "offline.png"));
    return p;
  },
  async slow(b) {
    // 線上的網站會先壓縮再送，這裡也照做，量出來才準
    const zip = http.createServer(async (q, r) => {
      const a = await fetch(SITE + q.url);
      const type = a.headers.get("content-type") ?? "";
      const body = Buffer.from(await a.arrayBuffer());
      const text = /text|javascript|json/.test(type);
      r.writeHead(a.status, { "content-type": type, ...(text ? { "content-encoding": "gzip" } : {}) });
      r.end(text ? zlib.gzipSync(body) : body);
    });
    await new Promise((r) => zip.listen(0, "127.0.0.1", r));
    // 這一項沒過的時候，也不能讓它拖著整個程式不結束
    zip.unref();
    const p = await b.page(PHONE);
    await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 20_000 });
    const t = Date.now();
    p.cdp("Page.navigate", { url: `http://127.0.0.1:${zip.address().port}/three-seconds` });
    await until(() => p.eval("!!document.querySelector('.ts-intro h1')").catch(() => false), "看到標題", 20000);
    const first = (Date.now() - t) / 1000;
    await until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.ts-btn-red'))").catch(() => false), "開始鈕按得動", 40000);
    const go = (Date.now() - t) / 1000;
    console.log(`   每秒 50 KB 的網路：${first.toFixed(1)} 秒看到標題，${go.toFixed(1)} 秒可以開始`);
    assert.ok(first < 6 && go < 22, `${first} ${go}`);
    // 開始之後每一關的圖都要到齊了才抽到
    await p.eval(autoplay());
    await p.eval("(__auto.on = true, window.__bare = [], __auto.plan = (g) => { if (!g.has(g.level)) window.__bare.push(g.level); return 'good'; }, 1)");
    await p.tap(".ts-btn-red");
    await at(p, "play");
    await hasRun(p, "g.n >= 4 || g.phase === 'done'", "慢網路過四關", 40000);
    assert.deepEqual(await p.eval("window.__bare"), [], "圖還沒到就開始了");
    return p;
  },
  async "in-app"(b) {
    const code = G.encodeShare({ n: 14, fails: [{ id: "bill", why: 1 }] });
    for (const ua of [UA.lineIos, UA.lineAndroid, UA.threads]) {
      const p = await b.page({ width: 375, height: 553, ua });
      await before(p, "delete Navigator.prototype.share; delete Navigator.prototype.canShare;");
      await open(p, `${URL_}?r=${code}`);
      await cardReady(p);
      await sleep(300);
      await p.tap(".ts-btn-dark");
      const note = await until(() => p.eval("(n => /沒反應|存不了/.test(n) && n)(document.querySelector('.ts-note').textContent)"), "存圖說明");
      if (ua !== UA.threads) assert.ok((await p.eval("document.querySelector('.ts-note a').href")).endsWith(`?r=${code}&openExternalBrowser=1`), note);
      else assert.match(note, /截圖/);
      await sleep(500);
      assert.ok(await p.eval("(r => r.top >= 0 && r.top < innerHeight - 20)(document.querySelector('.ts-note').getBoundingClientRect())"), "說明在畫面外，看起來像沒反應");
      // 沒有分享功能：複製文字和網址
      await p.eval("window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true })");
      await p.tap(".ts-cardbtns button");
      const text = await until(() => p.eval("window.__copied"), "複製");
      assert.equal(text, `有人在台灣撐了 14 關，最後敗給搶著付錢的阿姨。每關三秒，換你：https://judyxi.github.io/three-seconds?r=${code}`);
      await p.tap(".ts-btn-red");
      await at(p, "play", "App 裡面開始玩");
      assert.deepEqual(p.problems, []);
      await p.close();
    }
  },
  async outside(b) {
    // 玩一整局，不能連到別的網站（全站版型原本就有的字型除外），也不能有抓不到的檔案
    const p = await b.page(PHONE);
    const missing = [];
    p.on((m) => { if (m.method === "Network.responseReceived" && m.params.response.status >= 400) missing.push(m.params.response.url); });
    await speed(p, 3);
    await start(p, "(g) => (g.n < 6 ? 'good' : 'idle')");
    await at(p, "result", "結果", 40000);
    await cardReady(p);
    const hosts = [...new Set(p.requests.map((u) => new URL(u)).filter((u) => /^http/.test(u.protocol) && u.origin !== SITE).map((u) => u.host))];
    console.log(`   外部連線只有全站版型原本就有的：${hosts.join("、") || "沒有"}`);
    assert.deepEqual(hosts.filter((h) => !/^fonts\.(googleapis|gstatic)\.com$/.test(h)), []);
    assert.deepEqual(missing.filter((u) => u.includes("three-seconds")), []);
    return p;
  },
  async "real-time"(b) {
    // 照真的時間玩十二關，量畫面順不順；再把處理器放慢六倍玩四關
    const p = await b.page(PHONE);
    await start(p, "() => 'good'");
    const measure = async (upto) => {
      await p.eval("(__auto.frames.length = 0, 1)");
      const t = Date.now();
      const from = await run(p, "g.n");
      await hasRun(p, `g.n >= ${upto} || g.phase === 'done'`, `玩到第 ${upto} 關`, 90000);
      return p.eval("(() => { const f = [...__auto.frames].sort((a, b) => a - b); return { n: f.length, mid: f[f.length >> 1], p99: f[Math.floor(f.length * .99)] }; })()").then((f) => ({ ...f, secs: (Date.now() - t) / 1000, from }));
    };
    const a = await measure(12);
    console.log(`   十二關 ${a.secs.toFixed(0)} 秒，每格中位數 ${a.mid.toFixed(1)}ms，99% 在 ${a.p99.toFixed(1)}ms 內`);
    assert.ok(a.p99 < 60, JSON.stringify(a));
    await p.cdp("Emulation.setCPUThrottlingRate", { rate: 6 });
    const n = await run(p, "g.n");
    const s = await measure(n + 4);
    console.log(`   處理器慢 6 倍：每格中位數 ${s.mid.toFixed(1)}ms，99% 在 ${s.p99.toFixed(1)}ms 內，還剩 ${await run(p, "g.lives")} 隻拖鞋`);
    assert.ok(s.mid < 50 && (await run(p, `g.n >= ${n + 4}`)), JSON.stringify(s));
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
const LIMIT_MS = 150_000;
async function go(b, n) {
  const t = Date.now();
  let bell;
  try {
    const p = await Promise.race([T[n](b), new Promise((_, no) => { bell = setTimeout(() => no(new Error(`${LIMIT_MS / 1000} 秒還沒做完`)), LIMIT_MS); })]);
    if (p) { assert.deepEqual(p.problems, [], "主控台有錯誤"); await p.close(); }
    console.log(`✔ ${n}（${((Date.now() - t) / 1000).toFixed(1)} 秒）`);
  } catch (e) {
    failed.push(n);
    console.log(`✘ ${n}：${e.stack.split("\n").slice(0, 7).join("\n    ")}`);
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
