// 用真的瀏覽器玩「神明還沒吃完」，專門做一些搗蛋的事。
// 先 npm run build、node scripts/preview.mjs 4371，再 node scripts/offering-cat-e2e.mjs
// 只跑其中幾項：node scripts/offering-cat-e2e.mjs away back
import "./mini-game/ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { launch, sleep, until, UA } from "./mini-game/browser.mjs";

const G = await import("../app/offering-cat/game.ts");
const L = await import("../app/offering-cat/lines.ts");
const SITE = process.env.SITE ?? "http://127.0.0.1:4371";
const URL_ = `${SITE}/offering-cat`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "offering-cat-cards");
const PHONE = { width: 390, height: 664 };
fs.mkdirSync(OUT, { recursive: true });

/** 讓網頁裡的時間走快一點，一局不用真的等 60 秒。1 就是照真的時間 */
const speed = (p, k) => p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const n = performance.now.bind(performance), t = n(); performance.now = () => t + (n() - t) * ${k}; })()` });
const ready = (p) => until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.oc-btn-gold'))"), "可以開始");
const see = (p) => p.eval(`(() => {
  const e = document.querySelector(".oc-play");
  if (!e) return { phase: document.querySelector(".oc-result") ? "result" : "intro" };
  return { phase: e.dataset.phase, slots: [...e.querySelectorAll(".oc-slot")].map((x) => !!x.querySelector("img")), plate: !!e.querySelector(".oc-plate img"),
    arm: parseFloat(e.querySelector(".oc-arm").style.height) || 0, bites: Number(e.querySelector(".oc-bites b").textContent), lucky: !!e.querySelector(".oc-cat[data-lucky]"),
    secs: Number(e.querySelector(".oc-incense").getAttribute("aria-label").match(/\\d+/)[0]), gone: e.querySelectorAll(".oc-time svg[data-gone]").length, paused: document.querySelector("#oc-paused-title")?.textContent ?? "" };
})()`);
const start = async (p, url = URL_) => {
  await p.go(url);
  await ready(p);
  await p.tap(".oc-btn-gold");
  await until(async () => (await see(p)).phase === "pray", "開局");
};
const finger = (p, points, up = false) => p.cdp("Input.dispatchTouchEvent", { type: up ? "touchEnd" : "touchStart", touchPoints: points });
/** 自己暫停了就按繼續。電腦忙的時候，按下去要等一下才收起來，還沒收起來先不要再按 */
async function resume(p) {
  const at = await p.spot(".oc-paused .oc-btn-gold");
  if (at) await p.tapAt(at.x, at.y);
  for (let i = 0; i < 40 && (await see(p)).paused; i++) await sleep(50);
}
/** 像人一樣玩到結果頁：閉眼就伸手，有動靜就放開。reckless 是睜眼也不放 */
async function round(p, { w = 390, h = 664, reckless = false, each = () => {} } = {}) {
  let held = false;
  for (;;) {
    const s = await see(p);
    if (s.phase === "result") break;
    // 電腦太忙、畫面停住太久，遊戲會自己暫停。像真人一樣按繼續，不然會永遠等下去
    if (s.paused) { if (held) await finger(p, [], true); held = false; await resume(p); continue; }
    await each(s);
    const go = !["hint", "look", "caught", "end", "out"].includes(s.phase) || (reckless && s.phase !== "caught");
    if (go && !held) {
      const slot = s.slots?.findIndex(Boolean) ?? -1;
      if (slot >= 0) { await finger(p, [{ x: w * G.SLOTS[slot], y: h * 0.6 }]); held = true; }
    } else if (held && (!go || (!s.plate && s.arm < 8))) { await finger(p, [], true); held = false; }
    await sleep(12);
  }
  if (held) await finger(p, [], true);
}
/** 什麼都不做，等一炷香燒完 */
async function idle(p) {
  const end = Date.now() + 40000;
  for (let s; (s = await see(p)).phase !== "result"; await sleep(60)) {
    assert.ok(Date.now() < end, "一炷香一直沒燒完");
    if (s.paused) await resume(p);
  }
}
const cardReady = (p) => until(() => p.eval("!!document.querySelector('.oc-cardbox img')?.complete"), "結果卡");
const noOverflow = async (p, what) => {
  const bad = await p.eval(`(() => { const w = document.documentElement.clientWidth; const out = [];
    if (document.documentElement.scrollWidth > w + 1) out.push("整頁左右會捲 " + document.documentElement.scrollWidth + ">" + w);
    const play = document.querySelector(".oc-play");
    for (const e of (play ?? document.querySelector(".oc")).querySelectorAll("button, h1, h2, .oc-say, .oc-tip, .oc-hud, .oc-agong-say, .oc-poster-say, p")) {
      if (e.closest(".oc-sr") || !e.offsetParent && getComputedStyle(e).position !== "fixed") continue;
      const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > w + 1)) out.push(e.className + "：" + e.textContent.slice(0, 12) + " " + Math.round(r.left) + "~" + Math.round(r.right));
    } return out; })()`);
  assert.deepEqual(bad, [], what);
};

const T = {
  async intro(b) {
    const p = await b.page(PHONE);
    await p.go(URL_);
    await ready(p);
    assert.equal(await p.eval("document.title"), "神明還沒吃完 — Judy's Blog");
    assert.equal(await p.eval("document.querySelector('.oc-back').getAttribute('href')"), "/tools");
    assert.equal(await p.eval("document.querySelector('meta[property=\"og:image\"]').content"), "https://judyxi.github.io/images/offering-cat/share.png");
    const b1 = await p.spot(".oc-btn-gold");
    assert.ok(b1.bottom < 664, `開始鈕要在第一個畫面裡：${b1.bottom}`);
    assert.ok(b1.h >= 44);
    const font = await p.eval("document.fonts.ready.then(() => document.fonts.check('20px \"Huninn Offering\"', '神明還沒吃完'))");
    assert.ok(font, "字型沒載到");
    // 手機強制深色時，不寫 only light，金色按鈕上的字會變白
    assert.match(await p.eval("getComputedStyle(document.querySelector('.oc')).colorScheme"), /only/);
    return p;
  },
  async "one-round"(b) {
    const p = await b.page(PHONE);
    await speed(p, 3);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "addEventListener('offering-cat:card', (e) => { window.__card = e.detail; })" });
    await start(p);
    const seen = new Set();
    // 電腦忙的時候，假玩家會反應不過來被抓三次；重來，最多四局
    let plays = 0;
    for (; plays < 4 && !seen.has("end"); plays++) {
      if (plays) { await sleep(1500); await p.tap(".oc-cardside .oc-btn-gold"); await until(async () => (await see(p)).phase === "pray", "再偷一次"); }
      await round(p, { each: (s) => { seen.add(s.phase); if (s.lucky) seen.add("lucky"); } });
    }
    for (const x of ["pray", "hint", "look", "ring", "phone", "end"]) assert.ok(seen.has(x), `沒看到 ${x}：${[...seen]}`);
    await cardReady(p);
    const card = await p.eval("window.__card");
    assert.ok(card.font && card.lines <= 2 && card.smallest >= 38 && card.art >= 2, JSON.stringify(card));
    const rec = await p.eval("JSON.parse(localStorage.getItem('offering-cat:record:v1'))");
    assert.equal(rec.plays, plays);
    assert.ok(rec.best >= Number(await p.eval("document.querySelector('.oc-best b').textContent")));
    // 重新整理，結果還在
    const title = await p.eval("document.querySelector('.oc-story h1').textContent");
    await p.go(URL_);
    await cardReady(p);
    assert.equal(await p.eval("document.querySelector('.oc-story h1').textContent"), title);
    // 換一句上卡片，再重新整理也記得
    const n = await p.eval("document.querySelectorAll('.oc-quotes button').length");
    if (n > 1) {
      await sleep(3000);
      const at = await p.eval("[...document.querySelectorAll('.oc-quotes button')].findIndex((b) => b.getAttribute('aria-pressed') === 'false')");
      await p.tap(".oc-quotes button", at);
      await until(() => p.eval(`document.querySelectorAll('.oc-quotes button')[${at}].getAttribute('aria-pressed') === 'true'`), "換一句");
      await p.go(URL_);
      await cardReady(p);
      assert.equal(await p.eval(`document.querySelectorAll('.oc-quotes button')[${at}].getAttribute('aria-pressed')`), "true");
    }
    // 存下來的檔案真的是 1080×1440
    const file = path.join(OUT, "round.png");
    await sleep(800);
    await p.download(file, () => p.tap(".oc-btn-dark"));
    const m = await sharp(file).metadata();
    assert.deepEqual([m.width, m.height], [1080, 1440]);
    return p;
  },
  async "real-time"(b) {
    // 照真的時間玩一局，量畫面順不順
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__f = []; let l = 0; requestAnimationFrame(function f(t) { if (l) window.__f.push(t - l); l = t; requestAnimationFrame(f); })" });
    await start(p);
    await p.eval("window.__f.length = 0");
    const t = Date.now();
    await round(p);
    const took = (Date.now() - t) / 1000;
    assert.ok(took > 60 && took < 70, `一局 ${took} 秒`);
    const f = await p.eval("(() => { const f = [...window.__f].sort((a, b) => a - b); return { n: f.length, mid: f[f.length >> 1], p99: f[Math.floor(f.length * .99)], max: f.at(-1) }; })()");
    console.log(`   一局 ${took.toFixed(1)} 秒，每格中位數 ${f.mid.toFixed(1)}ms，99% 在 ${f.p99.toFixed(1)}ms 內，最久 ${f.max.toFixed(0)}ms`);
    assert.ok(f.p99 < 60, JSON.stringify(f));
    return p;
  },
  async reckless(b) {
    const p = await b.page(PHONE);
    await speed(p, 4);
    await start(p);
    await round(p, { reckless: true });
    await cardReady(p);
    assert.match(await p.eval("document.querySelector('.oc-stats').textContent"), /被抓 3 次/);
    return p;
  },
  async "double-start"(b) {
    const p = await b.page(PHONE);
    await p.go(URL_);
    await ready(p);
    const s = await p.spot(".oc-btn-gold");
    for (let i = 0; i < 5; i++) await p.tapAt(s.x, s.y);
    await sleep(400);
    const g = await see(p);
    assert.notEqual(g.phase, "intro");
    assert.ok(g.secs >= 58, `連點五下不能吃掉時間：${g.secs}`);
    assert.equal(await p.eval("document.querySelectorAll('.oc-play').length"), 1);
    return p;
  },
  async mash(b) {
    // 結束那一刻還在狂點，不能按到剛出現的按鈕
    const log = "window.__share = 0; navigator.share = async () => { window.__share++; }; addEventListener('click', (e) => { const k = 'mash'; sessionStorage.setItem(k, JSON.stringify([...JSON.parse(sessionStorage.getItem(k) ?? '[]'), Math.round(performance.timeOrigin + e.timeStamp)])); }, true)";
    for (let attempt = 1; ; attempt++) {
      const p = await b.page(PHONE);
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: log });
      await start(p);
      const spots = [[100, 560], [290, 560], [60, 90], [195, 600]];
      // 連點也會被抓三次，直接到結果
      for (let i = 0; (await see(p)).phase !== "result"; i++) {
        await finger(p, [{ x: spots[i % 4][0], y: spots[i % 4][1] }]);
        await sleep(i % 8 ? 90 : 700);
        await finger(p, [], true);
      }
      await p.eval("sessionStorage.setItem('mash', '[]')");
      const from = Date.now();
      const taps = [];
      // 按下、放開照順序送出去，不等回覆，電腦忙也點得夠快
      for (let i = 0; i < 24; i++) {
        taps.push(finger(p, [{ x: spots[i % 4][0], y: spots[i % 4][1] }]), finger(p, [], true));
        await sleep(70);
      }
      await Promise.all(taps);
      const at = await p.eval("JSON.parse(sessionStorage.getItem('mash'))");
      const gap = Math.max(...at.map((t, i) => t - (at[i - 1] ?? from)));
      const took = at.at(-1) - from;
      // 電腦太忙，點擊之間隔太久就不算連點；拖超過 5 秒，按鈕本來就會開放。這一次不能拿來判斷
      if ((gap > 380 || took > 4000) && attempt < 4) { await p.close(); continue; }
      assert.ok(gap <= 380 && took <= 4000, `四次都點不快，最久隔 ${gap}ms、共 ${took}ms，這項沒有驗到`);
      assert.ok(at.length >= 20, `只點到 ${at.length} 下`);
      assert.equal(await p.eval("location.pathname"), "/offering-cat", `最久隔 ${gap}ms`);
      assert.equal(await p.eval("window.__share"), 0);
      assert.equal((await see(p)).phase, "result");
      console.log(`   第 ${attempt} 次：連點 ${at.length} 下，最久隔 ${gap}ms，都沒有按到`);
      // 停手之後按鈕要按得動
      await sleep(1200);
      await cardReady(p);
      await p.tap(".oc-cardbtns button");
      await until(() => p.eval("window.__share === 1"), "傳給朋友");
      return p;
    }
  },
  async "keep-last"(b) {
    // 結果卡剛出來就不小心按到「再偷一次」：不玩了、重新整理，都要回得去那張卡
    const p = await b.page(PHONE);
    await p.go(URL_); await ready(p);
    await p.eval("sessionStorage.setItem('offering-cat:last:v1', JSON.stringify({ r: '47-16-5-2-1-11-0', q: ['0-0-0-0-0-11-0'], b: 0 }))");
    await p.go(URL_); await cardReady(p); await sleep(900);
    const title = () => p.eval("document.querySelector('.oc-story h1')?.textContent ?? ''");
    const mine = await title();
    assert.match(mine, /有吃到，有被唸/);
    await p.tap(".oc-cardside .oc-btn-gold");
    await until(async () => (await see(p)).phase === "pray", "再偷一次");
    await p.key("Escape");
    await until(async () => (await see(p)).paused, "暫停");
    await p.tap(".oc-paused .oc-text");
    await cardReady(p);
    assert.equal(await title(), mine, "按不偷了，回到上一張結果");
    await sleep(900);
    await p.tap(".oc-cardside .oc-btn-gold");
    await until(async () => (await see(p)).phase === "pray", "再偷一次");
    await p.go(URL_); await cardReady(p);
    assert.equal(await title(), mine, "玩到一半重新整理，回到上一張結果");
    return p;
  },
  async away(b) {
    const p = await b.page(PHONE);
    await start(p);
    await sleep(1500);
    await finger(p, [{ x: 50, y: 405 }]);
    await sleep(200);
    const before = await see(p);
    assert.equal(await p.away(2500), "hidden");
    const after = await until(async () => { const s = await see(p); return s.paused && s; }, "暫停");
    assert.ok(before.secs - after.secs <= 1, `離開不能扣時間：${before.secs} → ${after.secs}`);
    // 手指正好壓在「不偷了」上面放開，不能算按到
    await finger(p, [], true);
    await sleep(500);
    assert.equal((await see(p)).paused, "貓先趴下來等你", "放開手指不能按到暫停畫面的按鈕");
    assert.equal((await see(p)).secs, after.secs, "暫停的時候香不能燒");
    await p.tap(".oc-paused .oc-btn-gold");
    await until(async () => !(await see(p)).paused, "繼續");
    await until(async () => (await see(p)).secs < after.secs, "香繼續燒");
    // 回來之後手不能自己伸
    assert.ok((await see(p)).gone <= 1);
    return p;
  },
  async pause(b) {
    const p = await b.page(PHONE);
    await start(p);
    await p.tap(".oc-hud .oc-round:last-child");
    await until(async () => (await see(p)).paused === "先不要動", "暫停");
    // 暫停時點畫面沒有反應
    await finger(p, [{ x: 50, y: 500 }]); await sleep(300); await finger(p, [], true);
    assert.equal((await see(p)).arm, 0);
    await p.tap(".oc-paused .oc-text");
    await until(async () => (await see(p)).phase === "intro", "不偷了");
    assert.equal(await p.eval("document.documentElement.classList.contains('oc-lock')"), false);
    assert.equal(await p.eval("document.querySelector('header').hasAttribute('inert')"), false);
    await sleep(300);
    await p.tap(".oc-btn-gold");
    await until(async () => (await see(p)).phase === "pray", "再開一局");
    return p;
  },
  async back(b) {
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    await start(p);
    await sleep(300);
    await p.eval("history.back()");
    await until(() => p.eval("location.pathname === '/tools'"), "上一頁");
    await sleep(300);
    assert.equal(await p.eval("document.documentElement.classList.contains('oc-lock')"), false);
    await p.eval("history.forward()");
    await until(() => p.eval("location.pathname === '/offering-cat' && document.readyState === 'complete'"), "下一頁");
    await until(async () => ["intro", "pray", "hint", "look"].includes((await see(p)).phase), "回來還能玩");
    return p;
  },
  async rotate(b) {
    const p = await b.page(PHONE);
    await start(p);
    for (const [w, h] of [[664, 390], [844, 320], [390, 664], [320, 460]]) {
      await p.size(w, h);
      await sleep(250);
      await noOverflow(p, `${w}x${h}`);
      const slot = await until(async () => { const s = await see(p); return s.phase === "pray" && s.slots.findIndex(Boolean) + 1; }, "閉眼") - 1;
      const box = await p.eval("(() => { const r = document.querySelector('.oc-stage').getBoundingClientRect(); return [r.left, r.width]; })()");
      await finger(p, [{ x: box[0] + box[1] * G.SLOTS[slot], y: h * 0.7 }]);
      await sleep(160);
      assert.ok((await see(p)).arm > 8, `${w}x${h} 手沒有伸出去`);
      await finger(p, [], true);
      const cat = await p.spot(".oc-cat");
      assert.ok(cat.top < h - 60, `${w}x${h} 看不到貓`);
    }
    return p;
  },
  async sizes(b) {
    const code = G.encodeShare({ bites: 47, dishes: 16, lucky: 5, caught: 2, touched: true, quote: { kind: "carry", dish: "cans", i: 1 } });
    for (const [w, h, touch] of [[320, 480, true], [360, 560, true], [390, 844, true], [430, 932, true], [768, 1024, true], [1280, 720, false], [1920, 1080, false]]) {
      const p = await b.page({ width: w, height: h, touch, dpr: 1 });
      await p.go(URL_); await ready(p);
      await noOverflow(p, `開頭 ${w}x${h}`);
      const s = await p.spot(".oc-btn-gold");
      if (h >= 560) assert.ok(s.bottom <= h, `開頭 ${w}x${h} 按鈕在第一個畫面外：${s.bottom}`);
      await p.shot(path.join(OUT, `intro-${w}.png`));
      await p.tap(".oc-btn-gold");
      await until(async () => (await see(p)).phase === "pray", "開局");
      await noOverflow(p, `遊戲 ${w}x${h}`);
      await p.shot(path.join(OUT, `play-${w}.png`));
      await p.go(`${URL_}?r=${code}`); await cardReady(p);
      await noOverflow(p, `朋友的卡 ${w}x${h}`);
      await p.shot(path.join(OUT, `guest-${w}.png`));
      assert.deepEqual(p.problems, []);
      await p.close();
    }
  },
  async "big-text"(b) {
    // 手機字級調到最大（網頁的 1rem 變兩倍）
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '26px'; })" });
    await start(p);
    await sleep(300);
    await noOverflow(p, "大字");
    await p.shot(path.join(OUT, "big-play.png"));
    await p.go(`${URL_}?r=47-16-5-2-1-1-0`); await cardReady(p);
    await noOverflow(p, "大字的朋友卡");
    await p.shot(path.join(OUT, "big-guest.png"));
    return p;
  },
  async bubbles(b) {
    // 每一句話、每一種大小都量：泡泡不能蓋到分數、香、貓掌、按鈕，也不能蓋到阿嬤的臉
    const names = L.DISH_IDS.map((d) => L.DISHES[d].name);
    const lines = [
      ...[...L.PRAY, ...L.FAKE].map((t) => ["pray", t]), ...[...L.HINT, L.PHONE_END].map((t) => ["hint", t]), ["ring", L.RING], ...L.PHONE.map((t) => ["phone", t]),
      ...[...Object.values(L.CARRY).flat(), ...L.PAW, ...L.SIT, ...L.GONE.flatMap((s) => names.map((n) => s.replace("{一}", n).replace("{那}", n.replace(/^一/, "那"))))].map((t) => ["look", t]),
      ...L.CAUGHT.map((t) => ["caught", t]), ["end", L.DONE],
    ];
    const measure = `((LINES) => {
      const phrases = (t) => t.match(/[^，。、？！…：]+[，。、？！…：]*|[，。、？！…：]+/g) ?? [t];
      const stage = document.querySelector(".oc-stage"), old = stage.querySelector(".oc-say"), say = old.cloneNode(true);
      old.style.display = "none"; say.style.animation = "none"; stage.append(say);
      const time = document.querySelector(".oc-time p"), em = document.createElement("em"); em.innerHTML = "<span>下一盤 </span>×2"; em.style.animation = "none"; time.append(em);
      document.querySelector(".oc-bites b").textContent = "88";
      const box = (e) => e.getBoundingClientRect(), hud = [".oc-bites", ".oc-incense", ".oc-time svg", ".oc-time em", ".oc-hud button"].flatMap((q) => [...document.querySelectorAll(q)].map((e) => [q, box(e)]));
      const hit = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1;
      const a = box(document.querySelector(".oc-ama")), face = a.top + a.height * .2, bad = new Set();
      hud.forEach(([n, r], i) => hud.slice(i + 1).forEach(([m, s]) => hit(r, s) && bad.add("抬頭自己疊到 " + n + " " + m)));
      for (const [kind, text] of LINES) {
        say.dataset.kind = kind; say.innerHTML = phrases(text).map((x) => '<span class="oc-ph">' + x + "</span>").join("");
        const s = box(say);
        for (const [n, r] of hud) if (hit(s, r)) bad.add(n + "：" + text);
        if (s.left < 0 || s.right > innerWidth || s.bottom > face) bad.add("超出去或蓋到臉：" + text);
      }
      return [...bad].slice(0, 6);
    })(${JSON.stringify(lines)})`;
    const sizes = [[320, 480], [320, 568], [360, 560], [360, 640], [375, 553], [375, 667], [390, 664], [390, 844], [412, 732], [430, 740], [430, 932], [568, 232], [568, 320], [740, 300], [667, 331], [844, 390], [932, 430], [768, 1024], [1280, 600], [1366, 768]];
    const p = await b.page({ ...PHONE, dpr: 1 });
    for (const root of [16, 24]) {
      await p.go(URL_); await ready(p);
      await p.eval(`document.documentElement.style.fontSize = "${root}px"`);
      await p.tap(".oc-btn-gold");
      await until(async () => (await see(p)).phase === "pray", "開局");
      await p.key("Escape");
      for (const [w, h] of sizes) {
        if (root > 16 && h < 300) continue;
        await p.size(w, h);
        await sleep(60);
        const bad = await p.eval(measure);
        await p.eval("document.querySelector('.oc-stage .oc-say:last-child').remove(); document.querySelector('.oc-time em').remove(); 0");
        assert.deepEqual(bad, [], `${w}x${h}，1rem=${root}px`);
      }
      await p.size(PHONE.width, PHONE.height);
    }
    return p;
  },
  async "phone-big-text"(b) {
    // 手機系統字級調大，LINE 這類內建瀏覽器會把每個字再放大：標題要完整，按鈕要在畫面裡
    for (const [k, w, h] of [[130, 360, 640], [160, 390, 664], [200, 360, 640]]) {
      const p = await b.page({ width: w, height: h });
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "html { -webkit-text-size-adjust: ${k}% !important; text-size-adjust: ${k}% !important }"; document.head.append(s); })` });
      await p.go(URL_); await ready(p); await sleep(200);
      assert.ok(await p.eval("parseFloat(getComputedStyle(document.querySelector('.oc-intro-panel p')).fontSize) > 17.5"), "放大沒有生效，這項沒有驗到");
      const out = await p.eval(`[...document.querySelectorAll(".oc-intro h1, .oc-intro p, .oc-intro button, .oc-intro a")].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > ${w} + 1 || e.scrollWidth > e.clientWidth + 2 && e.tagName === "H1"; }).map((e) => e.textContent || e.className)`);
      assert.deepEqual(out, [], `${k}% 開頭`);
      const s = await p.spot(".oc-intro .oc-btn-gold");
      assert.ok(Math.abs(s.x - w / 2) < 2, `${k}% 開始鈕歪掉`);
      await p.eval("scrollTo(0, 0)");
      await p.tap(".oc-btn-gold");
      await until(async () => (await see(p)).phase === "pray", "開局");
      await noOverflow(p, `${k}% 遊戲`);
      const hit = await p.eval(`(() => { const s = document.querySelector(".oc-say").getBoundingClientRect(); return [...document.querySelectorAll(".oc-bites, .oc-time svg, .oc-hud button")].some((e) => e.getBoundingClientRect().bottom > s.top + 1); })()`);
      assert.equal(hit, false, `${k}% 泡泡蓋到抬頭`);
      assert.deepEqual(p.problems, []);
      await p.close();
    }
  },
  async "first-view"(b) {
    // 朋友點進來、自己玩完，最重要的那顆按鈕不用捲就看得到
    const p = await b.page(PHONE);
    const check = async (label) => {
      await cardReady(p);
      for (const [w, h] of [[320, 568], [375, 553], [375, 667], [390, 664], [430, 740], [1366, 768]]) {
        await p.size(w, h);
        await sleep(60);
        const [text, bottom] = await p.eval("(e => [e.textContent, e.getBoundingClientRect().bottom])(document.querySelector('.oc-btn-gold'))");
        assert.match(text, label);
        assert.ok(bottom <= h, `${w}x${h} 「${text}」在第一個畫面外：${bottom}`);
      }
      await p.size(PHONE.width, PHONE.height);
    };
    await p.go(`${URL_}?r=47-16-5-2-1-11-0`);
    await ready(p);
    await check(/換我伸手/);
    await p.eval("sessionStorage.setItem('offering-cat:last:v1', JSON.stringify({ r: '47-16-5-2-1-11-0', q: ['0-0-0-0-0-11-0'], b: 0 }))");
    await p.go(URL_);
    await check(/再偷一次/);
    return p;
  },
  async edges(b) {
    // 紅桌布要鋪滿左右兩邊，不能露出一條牆壁的顏色
    const p = await b.page(PHONE);
    await start(p);
    for (const [w, h] of [[375, 667], [393, 660], [667, 331]]) {
      await p.size(w, h);
      await sleep(200);
      const file = path.join(OUT, `edge-${w}.png`);
      await p.shot(file);
      const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      for (const x of [0, info.width - 1]) {
        const at = (Math.round(info.height * 0.8) * info.width + x) * 3;
        assert.ok(data[at] > 170 && data[at + 1] < 90, `${w} 寬 x=${x}：${[...data.subarray(at, at + 3)]}`);
      }
    }
    return p;
  },
  async calm(b) {
    // 手沒有伸出去，就不要叫人放開
    const p = await b.page(PHONE);
    await speed(p, 6);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__tips = new Set(); new MutationObserver(() => { const t = document.querySelector('.oc-tip'); if (t) window.__tips.add(t.textContent); }).observe(document, { childList: true, subtree: true })" });
    await start(p);
    await idle(p);
    const tips = await p.eval("[...window.__tips]");
    assert.deepEqual(tips, ["按住一盤，手就伸過去"]);
    return p;
  },
  async "no-face"(b) {
    // 阿嬤睜眼那張圖還沒到，不能只剩兩顆黑眼珠飄在半空中
    const p = await b.page(PHONE);
    await p.cdp("Network.setBlockedURLs", { urls: ["*/ama-look.webp"] });
    await p.go(URL_); await ready(p);
    const eyes = "getComputedStyle(document.querySelector('.oc-eyes')).opacity";
    assert.equal(await p.eval(eyes), "0", "開頭");
    await p.tap(".oc-btn-gold");
    await until(async () => (await see(p)).phase === "look", "睜眼");
    assert.equal(await p.eval(eyes), "0", "遊戲中");
    const q = await b.page(PHONE);
    await start(q);
    await until(async () => (await see(q)).phase === "look", "睜眼");
    assert.equal(await q.eval(eyes), "1", "圖有到的時候眼珠要在");
    await q.close();
    return p;
  },
  async "late-art"(b) {
    // 玩到一半斷網，後面才用到的表情沒載到：結果卡上還是要有阿嬤和貓
    const p = await b.page(PHONE);
    await speed(p, 6);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "addEventListener('offering-cat:card', (e) => { window.__card = e.detail; })" });
    await p.cdp("Network.setBlockedURLs", { urls: ["*/ama-joy.webp", "*/ama-shout.webp", "*/cat-full.webp", "*/cat-polite.webp", "*/cat-sulk.webp"] });
    await start(p);
    await idle(p);
    await cardReady(p);
    assert.equal(await p.eval("window.__card.art"), 2);
    return p;
  },
  async "hold-space"(b) {
    // 空白鍵一直按到結束，結果頁不能自己往下捲
    const p = await b.page({ width: 1280, height: 640, touch: false, dpr: 1 });
    await speed(p, 6);
    await start(p);
    const space = (type) => p.cdp("Input.dispatchKeyEvent", { type, key: " ", code: "Space", text: type === "keyDown" ? " " : undefined, windowsVirtualKeyCode: 32, autoRepeat: type === "keyDown" });
    const end = Date.now() + 25000;
    for (let after = 0; after < 12; ) {
      await space("keyDown");
      const s = await see(p);
      if (s.phase === "result") after += 1;
      if (s.paused) { await space("keyUp"); await resume(p); }
      assert.ok(Date.now() < end, "一直沒結束");
      await sleep(30);
    }
    assert.equal(await p.eval("scrollY"), 0);
    await space("keyUp");
    // 放開之後空白鍵照樣可以捲
    await p.key(" ", "Space");
    await until(() => p.eval("scrollY > 0"), "放開後可以捲");
    return p;
  },
  async guest(b) {
    const p = await b.page(PHONE);
    const one = { bites: 47, dishes: 16, lucky: 5, caught: 2, touched: true, quote: { kind: "carry", dish: "chicken", i: 0 } };
    await p.go(`${URL_}?r=${G.encodeShare(one)}`);
    await cardReady(p);
    assert.match(await p.eval("document.querySelector('.oc-cardbox img').alt"), /這隻招財貓，怎麼拿著一隻雞？/);
    await ready(p);
    await p.tap(".oc-cardside .oc-btn-gold");
    await until(async () => (await see(p)).phase === "pray", "換我伸手");
    assert.equal(await p.eval("location.search"), "", "網址要清掉，不然重新整理又回到朋友的卡");
    for (const bad of ["zzz", "999-1-1-1-1-1-1", "%F0%9F%90%B1", "", "<script>", "1".repeat(5000)]) {
      await p.go(`${URL_}?r=${encodeURIComponent(bad)}`);
      await ready(p);
      assert.equal((await see(p)).phase, "intro", bad.slice(0, 20));
    }
    return p;
  },
  async storage(b) {
    // 瀏覽器裡的紀錄被改壞，或根本不能存
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    for (const v of ["{", "null", "[]", '{"best":"x","ends":[1,"no"],"said":[{}],"plays":-3}', "🐱"]) {
      await p.eval(`localStorage.setItem("offering-cat:record:v1", ${JSON.stringify(v)}); sessionStorage.setItem("offering-cat:last:v1", ${JSON.stringify(v)})`);
      await p.go(URL_); await ready(p);
      assert.equal((await see(p)).phase, "intro", v);
    }
    const q = await b.page(PHONE);
    await q.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new Error('no'); } })" });
    await speed(q, 5);
    await start(q);
    await round(q);
    await cardReady(q);
    assert.deepEqual(q.problems, []);
    return p;
  },
  async offline(b) {
    const p = await b.page(PHONE);
    await speed(p, 5);
    await p.go(URL_); await ready(p);
    await sleep(1500);
    await p.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await p.tap(".oc-btn-gold");
    await until(async () => (await see(p)).phase === "pray", "斷網開局");
    await round(p);
    await cardReady(p);
    return p;
  },
  async slow(b) {
    // 很慢的網路：圖還沒到也要能開始，不能一直等
    const p = await b.page(PHONE);
    await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 20_000 });
    const t = Date.now();
    p.cdp("Page.navigate", { url: URL_ });
    await until(() => p.eval("!!document.querySelector('.oc-intro h1')").catch(() => false), "看到標題", 20000);
    const first = (Date.now() - t) / 1000;
    await until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.oc-btn-gold'))").catch(() => false), "可以開始", 45000);
    console.log(`   約 400kbps：${first.toFixed(1)} 秒看到標題，${((Date.now() - t) / 1000).toFixed(1)} 秒可以開始`);
    await p.tap(".oc-btn-gold");
    await until(async () => (await see(p)).phase === "pray", "慢網路開局");
    await sleep(1500);
    assert.notEqual((await see(p)).phase, "intro");
    return p;
  },
  async "no-art"(b) {
    // 圖全部抓不到：還是能玩完，結果頁不會壞
    const p = await b.page(PHONE);
    await speed(p, 6);
    await p.cdp("Network.setBlockedURLs", { urls: ["*/images/offering-cat/*", "*/sounds/*", "*/fonts/*"] });
    await start(p);
    await round(p);
    await until(() => p.eval("!!document.querySelector('.oc-cardbox img, .oc-cardbox p')"), "結果");
    return p;
  },
  async keyboard(b) {
    const p = await b.page({ width: 1280, height: 720, touch: false, dpr: 1 });
    await p.go(URL_); await ready(p);
    await p.eval("document.querySelector('.oc-btn-gold').focus()");
    await p.key("Enter");
    await until(async () => (await see(p)).phase === "pray", "Enter 開局");
    const hold = (type, k, code, vk) => p.cdp("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk });
    await hold("keyDown", "ArrowRight", "ArrowRight", 39); await hold("keyUp", "ArrowRight", "ArrowRight", 39);
    // 看得到現在選哪一盤，換一盤記號就跟著走
    const mark = () => p.eval(`(() => { const all = [...document.querySelectorAll(".oc-slot")].map((e) => getComputedStyle(e, "::after").content !== "none"); return all.filter(Boolean).length === 1 ? all.indexOf(true) : -1; })()`);
    const one = await until(async () => { const m = await mark(); return m >= 0 && [m]; }, "選盤子的記號");
    await hold("keyDown", "ArrowRight", "ArrowRight", 39); await hold("keyUp", "ArrowRight", "ArrowRight", 39);
    await until(async () => { const m = await mark(); return m >= 0 && m !== one[0]; }, "記號跟著換");
    await hold("keyDown", " ", "Space", 32);
    await sleep(350);
    const out = await see(p);
    assert.ok(out.arm > 8, "空白鍵沒有伸手");
    await hold("keyUp", " ", "Space", 32);
    await sleep(80);
    const a = (await see(p)).arm; await sleep(200);
    assert.equal((await see(p)).arm, a, "放開空白鍵手要停");
    await p.key("Escape");
    await until(async () => (await see(p)).paused, "Esc 暫停");
    assert.equal(await p.eval("document.activeElement.textContent"), "繼續伸手");
    // Tab 只會在暫停畫面裡走，不會跑到後面的按鈕
    for (let i = 0; i < 5; i++) {
      await p.key("Tab");
      assert.ok(await p.eval("document.activeElement === document.body || !!document.activeElement.closest('.oc-paused')"), `第 ${i + 1} 下 Tab 跑到後面`);
    }
    await p.key("Escape");
    await until(async () => !(await see(p)).paused, "再按一次 Esc 繼續");
    await p.key("Escape");
    await until(async () => (await see(p)).paused, "Esc 暫停");
    await p.key("Enter");
    await until(async () => !(await see(p)).paused, "Enter 繼續");
    // 滑鼠：按住伸手，拖出視窗放開也要停
    await until(async () => (await see(p)).phase === "pray", "閉眼");
    await p.cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: 640, y: 500, button: "left", clickCount: 1 });
    await sleep(200);
    await p.cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: 640, y: -20, button: "left", clickCount: 1 });
    await sleep(60);
    const c = (await see(p)).arm; await sleep(150);
    assert.equal((await see(p)).arm, c);
    return p;
  },
  async fingers(b) {
    // 兩根手指：放開一根還算按著，兩根都放開才停
    const p = await b.page(PHONE);
    await start(p);
    await p.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 50, y: 450, id: 1 }] });
    await p.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 50, y: 450, id: 1 }, { x: 330, y: 500, id: 2 }] });
    await p.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ x: 50, y: 450, id: 1 }] });
    await sleep(50);
    const a = (await see(p)).arm; await sleep(120);
    assert.ok((await see(p)).arm > a, "還有一根按著，手要繼續伸");
    await p.cdp("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await sleep(60);
    const c = (await see(p)).arm; await sleep(150);
    assert.equal((await see(p)).arm, c, "來電之類的中斷，手要停");
    assert.equal(await p.eval("scrollY"), 0);
    return p;
  },
  async sound(b) {
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__ctx = []; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.__ctx.push(this); } }" });
    await p.go(URL_); await ready(p); await sleep(500);
    assert.ok(await p.eval("window.__ctx.every((c) => c.state !== 'running')"), "還沒按開始就有聲音");
    await p.tap(".oc-btn-gold");
    await until(() => p.eval("window.__ctx.some((c) => c.state === 'running')"), "開始後有聲音");
    assert.equal(await p.eval("document.querySelector('.oc-hud .oc-round').getAttribute('aria-pressed')"), "true");
    await p.tap(".oc-hud .oc-round");
    await until(() => p.eval("document.querySelector('.oc-hud .oc-round').getAttribute('aria-pressed') === 'false'"), "靜音");
    await p.go(URL_); await ready(p);
    assert.equal(await p.eval("document.querySelector('.oc-round').getAttribute('aria-pressed')"), "false", "重新整理要記得靜音");
    return p;
  },
  async line(b) {
    for (const ua of [UA.lineIos, UA.lineAndroid, UA.threads]) {
      const p = await b.page({ ...PHONE, height: 600, ua });
      // LINE 裡沒有分享選單
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "for (const k of ['share', 'canShare']) Object.defineProperty(Navigator.prototype, k, { value: undefined, configurable: true })" });
      await p.go(`${URL_}?r=47-16-5-2-1-11-0`);
      await cardReady(p);
      await sleep(300);
      await p.tap(".oc-btn-dark");
      const note = await until(() => p.eval("(n => /沒反應|存不了/.test(n) && n)(document.querySelector('.oc-note').textContent)"), "存圖說明");
      // 說明要自己捲到看得見的地方，不然像按了沒反應
      await until(() => p.eval("(r => r.top >= 0 && r.bottom <= innerHeight)(document.querySelector('.oc-note').getBoundingClientRect())"), "說明在畫面裡", 3000);
      if (ua !== UA.threads) assert.match(await p.eval("document.querySelector('.oc-note a').href"), /r=47-16-5-2-1-11-0&openExternalBrowser=1$/);
      else assert.match(note, /截圖/);
      // 沒有分享功能：複製文字和網址
      await p.eval("window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true })");
      await p.tap(".oc-cardbtns button");
      const text = await until(() => p.eval("window.__copied"), "複製");
      assert.match(text, /偷吃了 47 口/);
      assert.match(text, /https:\/\/judyxi\.github\.io\/offering-cat\?r=47-16-5-2-1-11-0$/);
      assert.deepEqual(p.problems, []);
      await p.close();
    }
  },
  async outside(b) {
    // 沒有連到外面的網站：圖、字型、聲音都在自己家
    const p = await b.page(PHONE);
    await speed(p, 6);
    await start(p);
    await round(p);
    await cardReady(p);
    const out = p.requests.filter((u) => !u.startsWith(SITE) && !/^(data|blob):/.test(u));
    // 全站版型本來就會載 Google 字型
    const known = out.filter((u) => /googletagmanager|google-analytics|fonts\.googleapis|fonts\.gstatic/.test(u));
    assert.deepEqual(out.filter((u) => !known.includes(u)), []);
    if (known.length) console.log("   外部連線只有全站版型原本就有的：", [...new Set(known.map((u) => new URL(u).host))].join("、"));
    return p;
  },
};

const pick = process.argv.slice(2);
const names = Object.keys(T).filter((n) => !pick.length || pick.includes(n));
const LANES = Number(process.env.LANES ?? 4);
const b = await launch();
// Edge 剛下載完檔案就關掉那個分頁，偶爾會整個當掉（跟遊戲無關）。下載過的先留著，最後跟瀏覽器一起關
const page = b.page;
b.page = async (o) => {
  const p = await page(o);
  const { download, close } = p;
  let saved = false;
  p.download = (...a) => { saved = true; return download(...a); };
  p.close = () => (saved ? p.cdp("Page.navigate", { url: "about:blank" }) : close());
  return p;
};
let bad = 0;
const queue = [...names].sort((x, y) => (y === "real-time") - (x === "real-time"));
await Promise.all(Array.from({ length: Math.min(LANES, queue.length) }, async () => {
  for (let n; (n = queue.shift()); ) {
    const t = Date.now();
    try {
      const p = await T[n](b);
      if (p) assert.deepEqual(p.problems, [], "畫面有錯誤訊息");
      await p?.close();
      console.log(`✔ ${n}（${((Date.now() - t) / 1000).toFixed(1)} 秒）`);
    } catch (e) {
      bad += 1;
      console.log(`✖ ${n}：${e.message.split("\n").slice(0, 12).join("\n   ")}`);
    }
  }
}));
await b.close();
console.log(bad ? `${bad} 項沒過` : `${names.length} 項都過`);
process.exitCode = bad ? 1 : 0;
