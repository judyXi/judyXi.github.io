// 用真的瀏覽器玩「過年親戚連環問」，專門做一些搗蛋的事。
// 先 npm run build、node scripts/preview.mjs 4351，再 node scripts/relatives-e2e.mjs
// 只跑其中幾項：node scripts/relatives-e2e.mjs zero away
// 三局都照真的時間玩（約 5 分鐘）：node scripts/relatives-e2e.mjs three-real
import "./relatives-ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";
import { launch, sleep, until, UA } from "./relatives-browser.mjs";
import { ASKING, REACTING, badLines } from "./relatives-wrap.mjs";

const { QUESTIONS, CAT_LINES } = await import("../app/relatives/questions.ts");
const G = await import("../app/relatives/game.ts");
const SITE = process.env.SITE ?? "http://127.0.0.1:4351";
const URL_ = `${SITE}/relatives`;
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "relatives-cards");
const KEY = "relatives:game:v1";
const BY_ASK = new Map(QUESTIONS.map((q) => [q.ask, q]));
const PHONE = { width: 390, height: 664 };

const ready = (p) => until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.rl-btn-start, .rl-story .rl-btn-red'))"), "可以開始");
const phase = (p) => p.eval("document.querySelector('.rl-play')?.dataset.phase ?? (document.querySelector('.rl-result') ? 'result' : 'intro')");
const secs = (p) => p.eval("Number(document.querySelector('.rl-secs b')?.textContent)");
const saved = (p) => p.eval(`JSON.parse(sessionStorage.getItem("${KEY}"))`);
const paused = (p) => p.eval("document.querySelector('#rl-paused-title')?.textContent ?? ''");
const cardReady = (p) => until(() => p.eval("!!document.querySelector('.rl-cardbox img')?.complete"), "結果卡");
const start = async (p, url = URL_) => {
  await p.go(url);
  await ready(p);
  await p.tap(".rl-btn-start");
  await until(async () => (await phase(p)) === "ask", "開局");
};
/** 從指定的進度開始：先把存檔放好再打開頁面 */
async function seed(p, over = {}) {
  let n = 0;
  const rand = () => ((n = (n * 9301 + 49297) % 233280), n / 233280);
  const g = { ...G.tick(G.newGame(7, [], rand), 7, 800, rand), ...over };
  await p.go(`${SITE}/tools`);
  await p.eval(`sessionStorage.setItem("${KEY}", ${JSON.stringify(JSON.stringify(g))})`);
  await p.go(URL_);
  return g;
}
const sit = async (p) => {
  await until(() => paused(p), "暫停畫面");
  await p.tap(".rl-paused .rl-btn-main");
};
const read = (p) => p.eval(`(() => {
  const play = document.querySelector(".rl-play");
  return { phase: play?.dataset.phase ?? "result", q: document.querySelector(".rl-q")?.textContent, says: [...document.querySelectorAll(".rl-answer")].map((b) => b.lastChild.textContent),
    peace: Number(document.querySelector("[aria-label=和氣]")?.getAttribute("aria-valuenow")), calm: Number(document.querySelector("[aria-label=理智]")?.getAttribute("aria-valuenow")), cat: !document.querySelector(".rl-catbtn")?.disabled };
})()`);
/** 像人一樣看著畫面玩。choose(題目, 畫面) 回傳按鈕文字或 "cat" */
async function play(p, choose, { think = 900, look = 500 } = {}) {
  const log = [];
  for (;;) {
    // 時鐘調快的時候，網頁頓一下遊戲就當你離開了，自己暫停。回座繼續
    if (await paused(p)) {
      await sit(p);
      await sleep(120);
      continue;
    }
    const s = await read(p);
    if (s.phase === "result") return log;
    if (s.phase === "ask" && s.says.length === 3) {
      await sleep(think);
      const now = await read(p);
      if (now.phase !== "ask" || now.q !== s.q) continue;
      const say = choose(BY_ASK.get(s.q), now);
      // 按鈕可能剛好在這一刻換掉，那就回頭重看畫面，不要一直等它回來
      const at = await (say === "cat" ? p.spot(".rl-catbtn") : p.spot(".rl-answer", now.says.indexOf(say)));
      if (!at) continue;
      await p.tapAt(at.x, at.y);
      log.push({ q: s.q, say });
      await until(async () => (await phase(p)) !== "ask", "說出口");
    } else if (s.phase === "react") {
      await sleep(look);
      const at = await p.spot(".rl-next");
      if (at) await p.tapAt(at.x, at.y);
      await sleep(80);
    } else if (s.phase === "rush") {
      await sleep(260);
      // 在網頁裡面按：從外面點會先等按鈕出現，剛好這段結束就會空等
      await p.eval("[...document.querySelectorAll('.rl-play[data-phase=rush] .rl-quick button')].find((b) => !b.dataset.used && !b.disabled)?.click()");
    } else await sleep(80);
  }
}
/** 連問一句只有兩秒多，電腦忙的時候從外面點會來不及，改在網頁裡面按：每一句等 400 毫秒，換一句講，按滿 max 句就停。不能更短：剛回座的 380 毫秒內遊戲故意不理人（怕連點兩下），太早點會白點 */
const quickly = (max) => `window.__asks = []; { let key = "", since = 0; const t = setInterval(() => {
  const q = document.querySelector(".rl-play[data-phase=rush] .rl-ask-quick .rl-q"); if (!q || document.querySelector(".rl-paused")) return;
  const now = document.querySelectorAll(".rl-marks [data-mark]:not([data-mark=now])").length + q.textContent;
  if (now !== key) { key = now; since = performance.now(); return; }
  if (performance.now() - since < 400) return;
  if (window.__asks.length >= ${max}) return clearInterval(t);
  window.__asks.push(q.textContent); key = "";
  window.__spots = (window.__spots ?? new Set()).add(JSON.stringify([...document.querySelectorAll(".rl-quick button")].map((e) => [e.offsetLeft, e.textContent])));
  [...document.querySelectorAll(".rl-quick button")].find((b) => !b.dataset.used && !b.disabled)?.click();
}, 20); }`;
const style = (...order) => (q) => order.map((s) => q.answers.find((a) => a.style === s)).find(Boolean).say;
const careful = (q, s) => {
  if (s.cat && Math.min(s.peace, s.calm) < 40) return "cat";
  const v = q.answers.map((a) => (([x, y]) => Math.min(s.peace + x, s.calm + y) * 3 + x + y)(G.costOf(a)));
  return q.answers[v.indexOf(Math.max(...v))].say;
};
/** 讓頁面裡的時鐘走快 n 倍，長的測試才不用等 */
const faster = (p, n) => p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `{ const real = performance.now.bind(performance); performance.now = () => real() * ${n}; }` });
/** 在網頁裡面對著同一個位置一直點，直到結果頁出現後再過 after 毫秒。電腦忙的時候，間隔也不會被測試程式拖長 */
const tapping = ({ x, y }, every, after) => `new Promise((ok) => { let shown = 0, last = performance.now(), gap = 0; const t = setInterval(() => {
  const now = performance.now(); if (shown) gap = Math.max(gap, now - last); last = now;
  document.elementFromPoint(${x}, ${y})?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  if (!shown && document.querySelector(".rl-result")) shown = now;
  if (shown && now - shown > ${after}) { clearInterval(t); ok(Math.round(gap)); }
}, ${every}); })`;
async function checkPng(file) {
  const { width, height, format } = await sharp(file).metadata();
  assert.deepEqual([width, height, format], [1080, 1440, "png"]);
}

/** 三局連玩：三種打法、三張不同的結果卡，題目都不重複 */
async function threeGames(b, note, real) {
  const p = await b.page({ width: 1280, height: 800, touch: false, dpr: 1 });
  if (!real) await faster(p, 4);
  const pace = real ? { think: 3200, look: 2200 } : { think: 800, look: 500 };
  await p.go(URL_);
  await ready(p);
  await p.tap(".rl-btn-start");
  const seen = [];
  const ends = [];
  const files = [];
  for (const [i, how] of [style("flip", "flood", "dodge"), careful, style("nod", "dodge", "flood")].entries()) {
    const at = Date.now();
    await play(p, how, pace);
    const took = ((Date.now() - at) / 1000).toFixed(0);
    await cardReady(p);
    // 結果頁剛出現的瞬間故意不收點擊
    await sleep(800);
    const g = await saved(p);
    const end = G.endingOf(g);
    ends.push(end);
    seen.push(...g.log.map((e) => e.q));
    const to = path.join(OUT, `${real ? "real" : "fast"}-${i + 1}-${end}.png`);
    assert.equal(await p.download(to, () => p.tap(".rl-cardbtns a")), "除夕圍爐戰報.png");
    await checkPng(to);
    files.push(fs.readFileSync(to).toString("base64"));
    note(`第 ${i + 1} 局「${G.ENDINGS[end].title}」${G.statsLine(G.shareOf(g, 0))}${real ? `（實際 ${took} 秒）` : ""}：${g.log.map((e) => `${e.q}${G.tell(e).ask}`).join("／")}`);
    if (i === 2) break;
    await sleep(800);
    await p.tap(".rl-btn-red");
    await until(async () => (await phase(p)) === "ask", "下一局");
    assert.equal(await secs(p), 90);
  }
  assert.equal(new Set(seen).size, seen.length, "三局之間有重複的題目");
  assert.equal(new Set(ends).size, 3, ends.join());
  assert.equal(new Set(files).size, 3);
  return p;
}

const CASES = {
  "three-games": (b, note) => threeGames(b, note, false),
  "three-real": (b, note) => threeGames(b, note, true),

  async "real-90s"(b, note) {
    const p = await b.page({ width: 375, height: 553, ua: UA.lineIos });
    await start(p);
    const at = Date.now();
    let over = 0;
    const watch = until(async () => (await phase(p)) === "over", "時間到", 100_000).then(() => (over = Date.now()));
    await Promise.all([watch, play(p, careful, { think: 3000, look: 1800 })]);
    const real = (over - at) / 1000;
    note(`用真的時鐘量，一局 ${real.toFixed(1)} 秒`);
    assert.ok(Math.abs(real - 90) < 1.5, `一局 ${real} 秒`);
    await cardReady(p);
    return p;
  },

  async zero(b, note) {
    const p = await b.page(PHONE);
    await seed(p, { left: 1500, peace: 50, calm: 50, log: [{ q: "a1", reply: 1, cat: 0, peace: -13, calm: 5, stale: false, rescue: false }] });
    await sit(p);
    // 在網頁裡面記下新的一局是什麼時候出現的，不受測試程式快慢影響
    await p.eval(`(() => { let was = true; window.__born = []; (function look() { const on = !!document.querySelector(".rl-play"); if (on && !was) window.__born.push(performance.now()); was = on; requestAnimationFrame(look); })(); })()`);
    // 倒數歸零前後一直連點，位置包含答案、下一題、結果頁的重玩按鈕
    let taps = 0;
    const end = Date.now() + 5200;
    let result = 0;
    let early = 0;
    while (Date.now() < end) {
      await p.tapAt(195, 380 + (taps % 5) * 60);
      taps++;
      const now = await phase(p);
      if (now === "result" && !result) result = Date.now();
      if (result && now === "ask" && !early) early = Date.now() - result;
      if (early) break;
      await sleep(12);
    }
    assert.ok(result, "沒有進到結果");
    assert.ok(!early || early >= 600, `結果頁才出現 ${early} 毫秒就被點掉`);
    if (!early) {
      // 手停下來之後才收點擊
      await sleep(500);
      const t = await p.spot(".rl-btn-red");
      for (let i = 0; i < 12; i++) await p.tapAt(t.x, t.y);
    }
    await until(async () => (await phase(p)) === "ask", "重玩");
    const at = Date.now();
    // 新的一局至少要正常跑 6 秒，不能被上一局的計時器結束
    while (Date.now() - at < 6000) {
      assert.notEqual(await phase(p), "over");
      assert.notEqual(await phase(p), "result");
      await sleep(100);
    }
    const [left, lived, born] = await p.eval("[Number(document.querySelector('.rl-secs b').textContent), (performance.now() - window.__born.at(-1)) / 1000, window.__born.length]");
    note(`歸零前後連點 ${taps} 下，新的一局過了 ${lived.toFixed(1)} 秒，還剩 ${left} 秒`);
    assert.equal(born, 1, "連點開了不只一局");
    assert.ok(Math.abs(90 - lived - left) <= 1.1, `過了 ${lived} 秒，卻剩 ${left} 秒`);
    return p;
  },

  async "zero-spots"(b, note) {
    // 歸零前後手一直點同一個地方：結果頁剛出現時，不能誤按到分享、存圖、回總頁
    const spots = [[390, 664, ".rl-catbtn"], [320, 568, ".rl-catbtn"], [430, 740, ".rl-catbtn"], [375, 667, ".rl-answer"], [667, 320, ".rl-answer"], [844, 390, ".rl-answer"]];
    let again = 0;
    const once = async ([width, height, sel], tries) => {
      const p = await b.page({ width, height });
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__hit = []; Object.defineProperty(Navigator.prototype, 'share', { value: async () => { window.__hit.push('分享'); }, configurable: true }); addEventListener('click', (e) => { if (e.target.closest('a') && !e.defaultPrevented) window.__hit.push('連結'); });" });
      await seed(p, { left: 1200, peace: 50, calm: 50, log: [{ q: "a1", reply: 1, cat: 0, peace: -13, calm: 5, stale: false, rescue: false }] });
      await sit(p);
      const t = await p.spot(sel);
      await p.tapAt(t.x, t.y);
      const gap = await p.eval(tapping(t, 90, 1400));
      const where = `${width}×${height} ${sel}`;
      assert.equal(await p.eval("location.pathname"), "/relatives", `${where} 跑到別頁`);
      // 電腦忙到連點自己斷掉，就不算「一直點」了，重來一次
      if (gap >= 350) {
        await p.close();
        assert.ok(tries < 4, `${where} 電腦太忙，連點每次都中斷，最後一次停了 ${gap} 毫秒`);
        again++;
        return once([width, height, sel], tries + 1);
      }
      assert.deepEqual(await p.eval("window.__hit"), [], where);
      assert.equal(await phase(p), "result", where);
      // 手停下來，正常的按鈕要馬上能用
      await sleep(450);
      await p.tap(".rl-cardbtns button");
      await sleep(80);
      assert.deepEqual(await p.eval("window.__hit"), ["分享"], `${where} 停手之後按不動`);
      assert.deepEqual(p.problems, []);
      await p.close();
    };
    await Promise.all(spots.map((s) => once(s, 1)));
    note(`${spots.length} 種畫面在歸零時連點，都沒有誤按${again ? `（電腦忙，重來 ${again} 次）` : ""}`);
  },

  async "double-resume"(b, note) {
    // 連點「回座繼續」，後面幾下不能直接按到後面的回答
    const sizes = [[320, 480], [320, 568], [375, 553], [390, 664], [667, 320]];
    for (const [width, height] of sizes) {
      const p = await b.page({ width, height });
      const g = await seed(p, { left: 60_000 });
      await until(() => paused(p), "暫停畫面");
      const t = await p.spot(".rl-paused .rl-btn-main");
      // 真的手指連點三下。一次全部送出去，電腦再忙，三下也還是連在一起
      await Promise.all([1, 2, 3].flatMap(() => [
        p.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [t] }), p.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }),
      ]));
      await until(async () => !(await paused(p)), "回座");
      await sleep(80);
      assert.equal(await phase(p), "ask", `${width}×${height} 第二下直接答題了`);
      assert.equal((await saved(p)).log.length, g.log.length);
      await sleep(400);
      await p.tap(".rl-answer", 1);
      await sleep(60);
      assert.equal(await phase(p), "react", "之後要能正常回答");
      assert.deepEqual(p.problems, []);
      await p.close();
    }
    // 點得慢一點、連點四下：每下隔 0.2 秒，第三下以後已經過了保護的時間，還是同一次連點
    const p = await b.page({ width: 375, height: 553 });
    await seed(p, { left: 60_000 });
    await until(() => paused(p), "暫停畫面");
    const t = await p.spot(".rl-paused .rl-btn-main");
    const tap = (...all) => p.eval(`(() => { const click = (ms) => { const e = new MouseEvent("click", { bubbles: true, cancelable: true }); if (ms) Object.defineProperty(e, "timeStamp", { value: window.__sat + ms }); document.elementFromPoint(${t.x}, ${t.y}).dispatchEvent(e); };
      for (const ms of ${JSON.stringify(all)}) { click(ms); if (!ms) window.__sat = performance.now(); } })()`);
    await tap(0);
    await until(async () => !(await paused(p)), "回座");
    assert.ok(await p.eval(`!!document.elementFromPoint(${t.x}, ${t.y}).closest(".rl-answer")`), "回座按鈕的下面要剛好是回答，這一項才測得到");
    // 三下一次送完，只有點擊的時間不同，電腦再慢結果都一樣
    await tap(200, 400, 600);
    await sleep(50);
    assert.equal(await phase(p), "ask", "慢慢連點，後面幾下直接答題了");
    await tap(950);
    await until(async () => (await phase(p)) === "react", "手停一下再點，要能正常回答");
    note(`${sizes.length} 種畫面連點都只有回座，慢慢連點四下也是`);
    return p;
  },

  async wrap(b, note) {
    const p = await b.page(PHONE);
    const widths = [320, 344, 360, 375, 390, 430];
    for (const w of widths) {
      await p.size(w, 700);
      await seed(p, { left: 60_000, limit: 20_000 });
      await sit(p);
      await p.eval("document.fonts.ready.then(() => 1)");
      const bad = async (jobs) => { for (const job of jobs) assert.deepEqual(await p.eval(`(${badLines})(${JSON.stringify(job)})`), [], `寬 ${w} ${job[0]}`); };
      await bad(ASKING);
      // 量這麼多字會讓網頁停住，慢的電腦停超過一秒，遊戲就自己暫停。回座就好
      await sleep(150);
      if (await paused(p)) await sit(p);
      await sleep(420);
      await p.tap(".rl-answer", 0);
      await until(() => p.eval("!!document.querySelector('.rl-after')"), "反應");
      await bad(REACTING);
    }
    note(`題庫每一句在 ${widths.join("、")} 寬都沒有標點掉到行首`);
    return p;
  },

  async "replay-many"(b, note) {
    // 連續重玩 5 局，每局都在快結束時亂點，計時不能越走越快
    const p = await b.page(PHONE);
    await faster(p, 8);
    await start(p);
    for (let i = 0; i < 5; i++) {
      await until(async () => {
        if (await paused(p)) await sit(p);
        await p.tapAt(195, 400 + Math.random() * 230);
        return (await phase(p)) === "result";
      }, "結束", 30_000);
      await sleep(600);
      await p.tap(".rl-btn-red");
      await until(async () => (await phase(p)) === "ask", "重玩");
    }
    const a = await saved(p);
    const t0 = Date.now();
    await sleep(1500);
    await p.tap(".rl-round");
    const g = await saved(p);
    const speed = (a.left - g.left) / (Date.now() - t0) / 8;
    note(`第 ${g.run} 局的時鐘速度是正常的 ${speed.toFixed(2)} 倍`);
    assert.ok(g.run >= 6 && speed > 0.6 && speed < 1.15, `速度 ${speed}`);
    return p;
  },

  async away(b, note) {
    const p = await b.page(PHONE);
    await start(p);
    await sleep(1500);
    await p.tap(".rl-answer", 0);
    await sleep(500);
    await p.tap(".rl-next");
    await sleep(900);
    const before = { ...(await read(p)), secs: await secs(p) };
    const hidden = await p.away(6000);
    assert.equal(hidden, "hidden", "分頁沒有真的被蓋住");
    assert.equal(await paused(p), "離開座位了");
    const back = { ...(await read(p)), secs: await secs(p) };
    // 開另一個分頁也要一點時間，秒數剛好跨過去算正常
    assert.ok(before.secs - back.secs <= 1 && back.secs <= before.secs, `${before.secs} → ${back.secs}`);
    before.secs = back.secs;
    assert.deepEqual(back, before);
    await sleep(1500);
    assert.equal(await secs(p), before.secs, "暫停時還在倒數");
    // 暫停時後面的按鈕按不到
    await p.tapAt(195, 600);
    await p.key("1", "Digit1");
    assert.deepEqual({ ...(await read(p)), secs: await secs(p) }, before);
    await p.tap(".rl-paused .rl-btn-main");
    await sleep(1000);
    assert.equal(await paused(p), "");
    assert.ok(before.secs - (await secs(p)) <= 2);
    note(`蓋住 6 秒再回來：${before.secs} 秒 → ${back.secs} 秒，和氣 ${back.peace}、理智 ${back.calm} 不變`);
    // 手機整個凍結網頁（沒有任何事件先通知）
    const s1 = await secs(p);
    await p.eval("(() => { const t = Date.now(); while (Date.now() - t < 2500); })()");
    await until(() => paused(p), "卡住之後自動暫停");
    assert.ok(s1 - (await secs(p)) <= 1);
    // 快速切走切回很多次
    await p.tap(".rl-paused .rl-btn-main");
    const s2 = await secs(p);
    for (let i = 0; i < 5; i++) {
      await p.away(150);
      if (await paused(p)) await p.tap(".rl-paused .rl-btn-main");
    }
    assert.ok(s2 - (await secs(p)) <= 4, "來回切換多扣了時間");
    return p;
  },

  async "away-at-end"(b) {
    // 最後一秒切走，回來再繼續；結束動畫播到一半切走，回來直接看到結果
    const p = await b.page(PHONE);
    await seed(p, { left: 1800, peace: 50, calm: 50, log: [{ q: "a1", reply: 1, cat: 0, peace: -13, calm: 5, stale: false, rescue: false }] });
    await sit(p);
    await sleep(500);
    await p.away(3000);
    assert.equal(await paused(p), "離開座位了");
    assert.ok((await secs(p)) >= 1);
    await p.tap(".rl-paused .rl-btn-main");
    await until(async () => (await phase(p)) === "over", "時間到");
    await p.away(2500);
    await until(async () => (await phase(p)) === "result", "結果", 3000);
    const g = await saved(p);
    assert.equal(g.end, "time");
    await cardReady(p);
    return p;
  },

  async reload(b, note) {
    const p = await b.page(PHONE);
    await start(p);
    await sleep(1200);
    await p.tap(".rl-answer", 1);
    await sleep(600);
    await p.tap(".rl-next");
    await sleep(700);
    const same = async (what) => {
      await until(() => paused(p), what);
      const s = { ...(await read(p)), secs: await secs(p) };
      assert.deepEqual({ q: s.q, says: s.says, peace: s.peace, calm: s.calm }, { q: before.q, says: before.says, peace: before.peace, calm: before.calm }, what);
      assert.ok(before.secs - s.secs <= 2 && before.secs >= s.secs, `${what}：${before.secs} → ${s.secs}`);
    };
    let before = { ...(await read(p)), secs: await secs(p) };
    await p.cdp("Page.reload");
    await sleep(400);
    await same("重新整理");
    await p.tap(".rl-paused .rl-btn-main");
    await sleep(500);
    before = { ...(await read(p)), secs: await secs(p) };
    await p.go(`${SITE}/tools`);
    await p.eval("history.back()");
    await until(() => p.eval("location.pathname === '/relatives' && document.readyState === 'complete'"), "上一頁");
    await same("離開再按上一頁");
    await p.eval("history.forward()");
    await until(() => p.eval("location.pathname === '/tools'"), "下一頁");
    // 鎖住捲動的設定不能留在別的頁面
    assert.equal(await p.eval("document.documentElement.classList.contains('rl-lock')"), false);
    await p.eval("history.back()");
    await until(() => p.eval("location.pathname === '/relatives' && document.readyState === 'complete'"), "再上一頁");
    await same("來回兩次");
    // 不玩了：回到開頭，重新整理也不會跳回舊的局
    await p.tap(".rl-paused .rl-textbtn");
    assert.equal(await phase(p), "intro");
    assert.equal(await p.eval("!!document.querySelector('body > header[inert]')"), false);
    await p.cdp("Page.reload");
    await sleep(500);
    await ready(p);
    assert.equal(await phase(p), "intro");
    // 從開頭按「全部免費工具」，再從工具頁按上一頁
    await p.tap(".rl-back");
    await until(() => p.eval("location.pathname === '/tools'"), "工具總頁");
    await p.eval("history.back()");
    await until(() => p.eval("!!document.querySelector('.rl-intro')"), "回到開頭");
    // 玩到一半從站內換頁（不重新載入）：捲動和選單要還原，計時要停，回來接得上
    await ready(p);
    await p.tap(".rl-btn-start");
    await sleep(900);
    const locked = "[document.documentElement.classList.contains('rl-lock'), !!document.querySelector('body > header')?.inert]";
    assert.deepEqual(await p.eval(locked), [true, true]);
    const mid = { ...(await read(p)), secs: await secs(p) };
    await p.eval("window.__same = 1; history.forward()");
    await until(() => p.eval("location.pathname === '/tools' && !document.querySelector('.rl-play')"), "站內換頁");
    assert.deepEqual(await p.eval(locked), [false, false], "離開後選單或捲動還鎖著");
    await sleep(1500);
    await p.eval("history.back()");
    await until(() => paused(p), "站內回來");
    assert.equal(await p.eval("window.__same"), 1, "這一步應該沒有重新載入");
    assert.equal((await read(p)).q, mid.q);
    assert.ok(mid.secs - (await secs(p)) <= 1);
    note(`重新整理、上一頁、下一頁都接回同一題，還剩 ${before.secs} 秒`);
    return p;
  },

  async rotate(b, note) {
    const p = await b.page(PHONE);
    await start(p);
    await sleep(600);
    const before = await read(p);
    for (const [w, h] of [[844, 340], [390, 664], [667, 300], [320, 480], [568, 250], [375, 553]]) {
      await p.size(w, h);
      await sleep(260);
      const s = await read(p);
      assert.deepEqual([s.q, s.says.join(), s.peace, s.calm], [before.q, before.says.join(), before.peace, before.calm], `${w}×${h}`);
      const box = await p.eval(`(() => { const all = [...document.querySelectorAll(".rl-answer, .rl-catbtn, .rl-round, .rl-q")].map((e) => { e.scrollIntoView({ block: "nearest", behavior: "instant" }); const r = e.getBoundingClientRect(); return [r.top, r.bottom, r.left, r.right, r.height]; });
        document.querySelector(".rl-board").scrollTop = 0; const b = document.querySelector(".rl-board"); return { all, over: b.scrollHeight - b.clientHeight, wide: document.documentElement.scrollWidth - innerWidth }; })()`);
      for (const r of box.all) assert.ok(r[0] >= -1 && r[1] <= h + 1 && r[2] >= -1 && r[3] <= w + 1, `${w}×${h} 有東西在畫面外 ${r.map(Math.round)}`);
      assert.ok(box.wide <= 0, `${w}×${h} 橫向溢出 ${box.wide}`);
      note(`${w}×${h}${box.over > 0 ? ` 要捲 ${box.over}px` : " 不用捲"}`);
    }
    return p;
  },

  async keyboard(b, note) {
    const p = await b.page({ width: 1280, height: 800, touch: false, dpr: 1 });
    await p.go(URL_);
    await ready(p);
    for (let i = 0; i < 30 && !(await p.eval("document.activeElement.classList.contains('rl-btn-start')")); i++) await p.key("Tab");
    assert.ok(await p.eval("document.activeElement.classList.contains('rl-btn-start')"), "Tab 走不到開始按鈕");
    await p.key("Enter");
    await until(async () => (await phase(p)) === "ask", "鍵盤開局");
    await sleep(500);
    await p.key("2", "Digit2");
    assert.equal(await phase(p), "react");
    assert.equal(await p.eval("(e => e === document.querySelector('.rl-play') && e.matches(':focus-visible') && getComputedStyle(e).borderRadius)(document.activeElement)"), "0px", "遊戲外框被切成圓角，四個角會露出後面的網頁");
    await sleep(450);
    await p.key("Enter");
    assert.equal(await phase(p), "ask");
    await sleep(450);
    // 用 Tab 選到第一句，再按 Enter
    for (let i = 0; i < 12 && !(await p.eval("document.activeElement.classList.contains('rl-answer')")); i++) await p.key("Tab");
    assert.ok(await p.eval("document.activeElement.classList.contains('rl-answer')"), "Tab 走不到回答");
    await p.key("Enter");
    assert.equal(await phase(p), "react");
    await sleep(450);
    await p.key(" ", "Space");
    assert.equal(await phase(p), "ask");
    await sleep(450);
    await p.key("c", "KeyC");
    assert.equal(await phase(p), "react");
    assert.ok(await p.eval("!!document.querySelector('.rl-catwalk')"));
    await p.key("Escape");
    assert.equal(await paused(p), "先喘口氣");
    const at = await secs(p);
    // 暫停時 Tab 只在視窗裡轉，走不到後面的網頁
    for (let i = 0; i < 8; i++) {
      await p.key("Tab");
      assert.ok(await p.eval("document.activeElement === document.body || !!document.activeElement.closest('.rl-paused')"), "焦點跑到暫停視窗後面");
    }
    await sleep(1200);
    assert.equal(await secs(p), at);
    await p.key("Escape");
    assert.equal(await paused(p), "");
    // 按住 1 不放
    const n = (await saved(p)).log.length;
    for (let i = 0; i < 40; i++) await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "1", code: "Digit1", windowsVirtualKeyCode: 49, autoRepeat: i > 0 });
    await sleep(100);
    assert.ok((await saved(p)).log.length - n <= 1);
    note("Tab、Enter、空白鍵、1 2 3、C、Esc 都能用");
    return p;
  },

  async mash(b, note) {
    const p = await b.page({ width: 375, height: 553, ua: UA.lineAndroid });
    await start(p);
    const end = Date.now() + 15_000;
    let n = 0;
    while (Date.now() < end) {
      await p.tapAt(Math.random() * 375, Math.random() * 553);
      if (n % 9 === 0) await p.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 60, y: 420, id: 1 }, { x: 300, y: 480, id: 2 }] }).then(() => p.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }));
      if (n % 7 === 0) await p.key("123c4p"[Math.floor(Math.random() * 6)]);
      n++;
      assert.equal(await p.eval("location.pathname"), "/relatives", "亂點跑到別頁");
      if (await paused(p)) await p.tap(".rl-paused .rl-btn-main");
      if ((await phase(p)) === "result") break;
    }
    const g = await saved(p);
    assert.ok(G.restore(g), "存檔壞了");
    assert.equal(await p.eval("scrollY"), 0);
    note(`亂點 ${n} 下，答了 ${g.log.length} 題，沒有錯誤`);
    return p;
  },

  async slow(b, note) {
    // GitHub Pages 會先壓縮再送，這裡也照做，量到的時間才準
    const proxy = http.createServer(async (req, res) => {
      const r = await fetch(SITE + req.url);
      const type = r.headers.get("content-type") ?? "";
      const body = Buffer.from(await r.arrayBuffer());
      const zip = /text|javascript|json|svg/.test(type);
      res.writeHead(r.status, { "content-type": type, ...(zip ? { "content-encoding": "gzip" } : {}) });
      res.end(zip ? zlib.gzipSync(body) : body);
    });
    await new Promise((r) => proxy.listen(0, "127.0.0.1", r));
    const site = `http://127.0.0.1:${proxy.address().port}`;
    const p = await b.page(PHONE);
    await p.cdp("Network.setCacheDisabled", { cacheDisabled: true });
    await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 50_000 });
    const at = Date.now();
    await p.cdp("Page.navigate", { url: `${site}/relatives` });
    await until(() => p.eval("!!document.querySelector('.rl-intro h1')"), "標題", 30_000);
    const title = Date.now() - at;
    await until(() => p.eval("(b => !!b && !b.disabled)(document.querySelector('.rl-btn-start'))"), "可以開始", 30_000);
    const usable = Date.now() - at;
    await p.tap(".rl-btn-start");
    await until(async () => (await phase(p)) === "ask", "慢網路也能開局");
    note(`每秒 50 KB：${(title / 1000).toFixed(1)} 秒看到標題，${(usable / 1000).toFixed(1)} 秒能玩`);
    assert.ok(usable < 15_000);
    p.requests.splice(0, p.requests.length, ...p.requests.filter((u) => !u.startsWith(site)));
    proxy.close();
    return p;
  },

  async offline(b, note) {
    const p = await b.page(PHONE);
    await p.go(URL_);
    await ready(p);
    await p.eval("document.fonts.ready");
    await sleep(900);
    await p.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await p.eval("window.__card = null; addEventListener('relatives:card', (e) => (window.__card = e.detail))");
    await p.tap(".rl-btn-start");
    await play(p, style("flip", "flood", "dodge"), { think: 450, look: 420 });
    await cardReady(p);
    const card = await p.eval("window.__card");
    assert.ok(card.font, "斷網時結果卡的字型不見了");
    const file = path.join(OUT, "offline.png");
    await sleep(800);
    await p.download(file, () => p.tap(".rl-cardbtns a"));
    await checkPng(file);
    await sleep(500);
    await p.tap(".rl-btn-red");
    await until(async () => (await phase(p)) === "ask", "斷網重玩");
    note("載入後斷網：玩完、產生結果卡、存圖、重玩都正常");
    p.problems.length = 0;
    return p;
  },

  async links(b, note) {
    const p = await b.page(PHONE);
    const bad = ["", "%20%20", "%F0%9F%98%80%F0%9F%98%80", encodeURIComponent("超長".repeat(600)), "flip-a1-1-91-9-0", "%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E", "null", "%E0%A4%A"];
    for (const r of bad) {
      await p.go(`${URL_}?r=${r}`);
      await ready(p);
      assert.equal(await phase(p), "intro", r.slice(0, 30));
    }
    await p.go(`${URL_}?r=flip-h1-0-90-9-1&fbclid=abc&openExternalBrowser=1`);
    await ready(p);
    await cardReady(p);
    assert.match(await p.eval("document.querySelector('.rl-story h1').textContent"), /問題全部退回/);
    assert.match(await p.eval("document.querySelector('.rl-cardbox img').alt"), /阿姨是誰的親戚/);
    await p.tap(".rl-btn-red");
    await until(async () => (await phase(p)) === "ask", "從朋友的卡開局");
    assert.equal(await p.eval("location.search"), "");
    assert.equal(await secs(p), 90);
    note(`${bad.length} 種壞網址都回到開頭；正常的看得到朋友那張卡`);
    return p;
  },

  async storage(b) {
    // 存檔壞掉、完全不能存（無痕模式）都要能玩
    const p = await b.page(PHONE);
    await p.go(`${SITE}/tools`);
    await p.eval(`sessionStorage.setItem("${KEY}", "{壞掉"); localStorage.setItem("relatives:record:v1", '{"seen":[1,"zz",null],"ends":"x"}')`);
    await p.go(URL_);
    await ready(p);
    assert.equal(await phase(p), "intro");
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "for (const s of ['localStorage','sessionStorage']) Object.defineProperty(window, s, { get() { throw new DOMException('blocked', 'SecurityError'); } });" });
    await p.go(URL_);
    await ready(p);
    await p.tap(".rl-btn-start");
    await sleep(600);
    await p.tap(".rl-answer", 0);
    await sleep(100);
    assert.equal(await phase(p), "react");
    return p;
  },

  async "save-in-app"(b, note) {
    const done = { phase: "done", end: "time", left: 0, t: 1700, limit: 1700, peace: 50, calm: 50, log: [{ q: "h1", reply: 0, cat: 0, peace: -13, calm: 5, stale: false, rescue: false }] };
    for (const [name, ua] of Object.entries(UA)) {
      const p = await b.page({ width: 375, height: 553, ua });
      // App 內建瀏覽器常常沒有分享功能，也不給剪貼簿
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); Object.defineProperty(Navigator.prototype, 'clipboard', { value: undefined, configurable: true });" });
      await seed(p, done);
      await cardReady(p);
      await sleep(900);
      await p.tap(".rl-cardbtns a");
      await sleep(200);
      const text = await p.eval("document.querySelector('.rl-note').textContent");
      assert.match(text, name === "threads" ? /直接截圖，或從右上角選單/ : /長按圖片可以儲存/);
      const open = await p.eval("document.querySelector('.rl-note a')?.href ?? ''");
      if (name === "threads") assert.equal(open, "");
      else assert.match(open, /\?r=flip-h1-0-90-1-0&openExternalBrowser=1$|\?r=mix-h1-0-90-1-0&openExternalBrowser=1$/);
      await p.tap(".rl-cardbtns button");
      await sleep(200);
      assert.match(await p.eval("document.querySelector('.rl-note').textContent"), /貼給朋友就行|請手動複製/);
      // 有分享功能的，直接把圖檔交出去；關掉選單不跳錯誤
      await p.eval("window.__got = []; Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true }); Object.defineProperty(navigator, 'share', { value: async (d) => { window.__got.push([d.files?.[0]?.type, d.files?.[0]?.size > 20000, d.text ?? '']); throw new DOMException('x', 'AbortError'); }, configurable: true })");
      await p.tap(".rl-cardbtns a");
      await sleep(100);
      await p.tap(".rl-cardbtns button");
      await sleep(100);
      const got = await p.eval("window.__got");
      assert.equal(got.length, 2);
      assert.deepEqual(got[0], ["image/png", true, ""]);
      assert.match(got[1][2], /換你坐下：https:\/\/judyxi\.github\.io\/relatives\?r=/);
      assert.deepEqual(p.problems, []);
      await p.close();
    }
    note("LINE iPhone、LINE Android、Threads 三種身分都有存圖的退路");
  },

  async calm(b) {
    const p = await b.page(PHONE);
    await p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await start(p);
    assert.equal(await p.eval("[...document.querySelectorAll('.rl *')].filter((e) => getComputedStyle(e).animationName !== 'none').length"), 0);
    await sleep(500);
    await p.tap(".rl-answer", 2);
    assert.equal(await phase(p), "react");
    return p;
  },

  async layout(b, note) {
    const done = { phase: "done", end: "time", left: 0, t: 1700, limit: 1700, peace: 50, calm: 50, log: QUESTIONS.slice(0, 12).map((q, i) => ({ q: q.id, reply: i % 3, cat: 0, peace: 1, calm: 1, stale: false, rescue: false })) };
    const p = await b.page(PHONE);
    const check = async (where, w) => {
      const r = await p.eval(`(() => {
        const wide = document.documentElement.scrollWidth - innerWidth;
        const seen = (e) => e.offsetParent !== null && !e.closest('[inert]');
        const small = [...document.querySelectorAll('.rl button, .rl a')].filter(seen).map((e) => [e.textContent.slice(0, 8), e.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 43.5).map(([t, r]) => t + Math.round(r.width) + '×' + Math.round(r.height));
        const tiny = [...document.querySelectorAll('.rl *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.closest('svg, .sr-only, [hidden]') && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.textContent.slice(0, 8));
        const cut = [...document.querySelectorAll('.rl button, .rl p, .rl h1, .rl li')].filter((e) => seen(e) && !e.classList.contains('sr-only')).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); }).map((e) => e.textContent.slice(0, 10));
        return { wide, small, tiny, cut };
      })()`);
      assert.deepEqual(r, { wide: 0, small: [], tiny: [], cut: [] }, `${where} ${w}`);
    };
    const sizes = [[320, 480], [360, 560], [375, 553], [390, 664], [430, 800], [740, 340], [820, 1100], [1440, 900], [1920, 1080]];
    for (const [w, h] of sizes) {
      await p.size(w, h);
      await p.go(`${SITE}/tools`);
      await p.eval("sessionStorage.clear()");
      await p.go(URL_);
      await ready(p);
      await sleep(100);
      await check("開頭", w);
      const start = await p.eval("document.querySelector('.rl-btn-start').getBoundingClientRect().bottom - innerHeight");
      assert.ok(start <= 0, `${w}×${h} 開始按鈕要捲 ${start}px 才看得到`);
      await sleep(1900);
      const hit = await p.eval(`(() => { const r = [...document.querySelectorAll(".rl-pops li")].map((e) => e.getBoundingClientRect()); return r.some((a, i) => r.some((b, j) => i < j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)); })()`);
      assert.equal(hit, false, `${w}×${h} 開頭的對話泡泡疊在一起`);
      await p.tap(".rl-btn-start");
      await sleep(550);
      await check("遊戲中", w);
      await p.tap(".rl-answer");
      await sleep(350);
      await check("反應", w);
      await seed(p, done);
      await cardReady(p);
      await check("結果", w);
      assert.ok(await p.eval("[...document.querySelectorAll('.rl-cardbtns .rl-btn')].every((e) => e.getBoundingClientRect().height < 62)"), `${w} 按鈕的字折成兩行`);
    }
    // 轉橫的時候，講話的人頭髮不能被切平
    await p.size(667, 320);
    await seed(p, { left: 60_000 });
    await sit(p);
    assert.equal(await p.eval("getComputedStyle(document.querySelector('.rl-play .rl-stage')).overflowY"), "visible");
    note(`${sizes.length} 種尺寸：不會左右晃、按鈕都夠大、字都不小於 14px、第一眼看得到開始`);
    return p;
  },

  async siege(b, note) {
    // 全桌圍攻：真的一句一句點，中間切出去、重新整理，六句全擋下來
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__cues = []; addEventListener('relatives:cue', (e) => window.__cues.push(...e.detail.cues))" });
    await seed(p, { left: 47_000, phase: "react", t: 0, limit: 600, chain: 3, best: 3, peace: 50, calm: 50, log: [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }] });
    await sit(p);
    await until(async () => (await phase(p)) === "rush-in", "圍攻開始");
    assert.equal(await p.eval("document.querySelector('.rl-banner').textContent"), "全桌圍攻！");
    assert.equal(await p.eval("document.querySelectorAll('.rl-quick button:disabled').length"), 3);
    // 講兩句，第三句按暫停、重新整理，回來還是同一句
    await p.eval(quickly(2));
    await until(() => p.eval("document.querySelectorAll('.rl-marks [data-mark=hit]').length === 2"), "擋下兩句");
    await p.tap(".rl-round");
    await until(() => paused(p), "暫停");
    const held = await p.eval("document.querySelector('.rl-ask-quick .rl-q').textContent");
    const { left } = await saved(p);
    const asks = await p.eval("window.__asks");
    const spots = await p.eval("[...window.__spots]");
    await sleep(3500);
    await p.go(URL_);
    await until(() => paused(p), "暫停畫面");
    assert.equal(await p.eval("document.querySelector('.rl-ask-quick .rl-q').textContent"), held);
    assert.equal((await saved(p)).left, left, "離開的時候時間還在走");
    await p.eval(quickly(4));
    await p.tap(".rl-paused .rl-btn-main");
    await until(async () => (await phase(p)) === "rush-out", "圍攻結束");
    asks.push(...(await p.eval("window.__asks")));
    assert.equal(new Set(asks).size, 6, asks.join());
    assert.deepEqual([...new Set([...spots, ...(await p.eval("[...window.__spots]"))])].length, 1, "按鈕換了位子");
    assert.equal(await p.eval("document.querySelector('.rl-banner').textContent"), "全擋下來了！");
    assert.equal(await p.eval("document.querySelectorAll('.rl-seat[data-look=ko]').length"), 5);
    assert.ok((await p.eval("document.querySelectorAll('.rl-shower svg').length")) >= 6);
    const s = await read(p);
    assert.ok(s.peace >= 60 && s.calm >= 60, JSON.stringify(s));
    const cues = await p.eval("window.__cues");
    assert.ok(cues.includes("clear") && cues.filter((c) => c === "block").length === 4, cues.join());
    assert.match(await p.eval("document.querySelector('.rl-siege').textContent"), /整桌突然忙著夾菜/);
    await until(async () => (await phase(p)) === "ask", "圍攻後繼續問");
    note(asks.join("／"));
    return p;
  },

  async courier(b, note) {
    // 圍攻過後門鈴響，外送員擠進來問四句；中間離開再回來還是同一句；全擋下他就走，接著繼續問
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__cues = []; addEventListener('relatives:cue', (e) => window.__cues.push(...e.detail.cues))" });
    const log = [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }];
    const at = { left: 29_000, phase: "react", t: 0, limit: 600, chain: 0, best: 6, peace: 50, calm: 50, siege: { hits: 6, total: 6 }, log };
    await seed(p, at);
    await sit(p);
    await until(async () => (await phase(p)) === "rush-in", "門鈴");
    assert.equal(await p.eval("document.querySelector('.rl-banner').textContent"), "叮咚！有人來了！");
    assert.equal(await p.eval("document.querySelectorAll('.rl-rider').length"), 1);
    await p.eval(quickly(2));
    await until(() => p.eval("document.querySelectorAll('.rl-marks [data-mark=hit]').length === 2"), "擋下兩句");
    await p.tap(".rl-round");
    await until(() => paused(p), "暫停");
    const held = await p.eval("document.querySelector('.rl-ask-quick .rl-q').textContent");
    assert.equal(await p.eval("document.querySelector('.rl-ask-quick .rl-who').textContent"), "外送員");
    const asks = await p.eval("window.__asks");
    await p.go(URL_);
    await until(() => paused(p), "暫停畫面");
    assert.equal(await p.eval("document.querySelector('.rl-ask-quick .rl-q').textContent"), held);
    await p.eval(quickly(2));
    await p.tap(".rl-paused .rl-btn-main");
    await until(async () => (await phase(p)) === "rush-out", "外送員走了");
    asks.push(...(await p.eval("window.__asks")));
    assert.equal(new Set(asks).size, 4, asks.join());
    assert.equal(await p.eval("document.querySelector('.rl-banner').textContent"), "送客成功！");
    const cues = await p.eval("window.__cues");
    assert.equal(cues.filter((c) => c === "sent").length, 1, cues.join());
    await until(async () => (await phase(p)) === "ask", "走了之後繼續問");
    assert.equal(await p.eval("document.querySelectorAll('.rl-rider').length"), 0);
    // 都不理他，他就坐下來，但不會當場輸掉
    await seed(p, { ...at, peace: 10, calm: 10 });
    await sit(p);
    await until(async () => (await phase(p)) === "rush-out", "沒人理", 16_000);
    assert.equal(await p.eval("document.querySelector('.rl-banner').textContent"), "他坐下了");
    const s = await read(p);
    assert.ok(s.peace === G.RUSH_FLOOR && s.calm === G.RUSH_FLOOR, JSON.stringify(s));
    note(asks.join("／"));
    return p;
  },

  async cat(b, note) {
    // 布偶貓：開頭趴桌邊、按鈕上的頭、走過桌子、結果卡。每一張都真的有載到，不蓋到按鈕和字；斷網也畫得進結果卡
    const seenIn = (p, q) => p.eval(`(() => { const e = document.querySelector("${q}"); return !!e && e.complete && e.naturalWidth > 0; })()`);
    const covers = (p) => p.eval(`(() => { const c = document.querySelector(".rl-catwalk").getBoundingClientRect(); const box = { l: c.left + c.width * .05, r: c.right - c.width * .05, t: c.top + c.height * .04, b: c.bottom - c.height * .04 };
      return [...document.querySelector(".rl").querySelectorAll("button, a, h1, .rl-pops li, .rl-ask, .rl-react p, .rl-stamp, .rl-intro-panel p, .rl-hud b, .rl-hud span")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.left < box.r && r.right > box.l && r.top < box.b && r.bottom > box.t; }).map((e) => e.textContent); })()`);
    let p;
    for (const [width, height] of [[390, 664], [320, 568], [1440, 900], [740, 340]]) {
      p = await b.page({ width, height });
      await p.go(URL_);
      await ready(p);
      await until(() => seenIn(p, ".rl-intro .rl-catwalk"), "開頭的貓");
      await sleep(600);
      assert.deepEqual(await covers(p), [], `${width}×${height} 開頭`);
      await seed(p, { left: 60_000, t: 0 });
      await sit(p);
      await until(() => seenIn(p, ".rl-catbtn img"), "按鈕上的貓");
      await sleep(500);
      const btn = await p.eval("(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); const i = r('.rl-catbtn img'), t = r('.rl-catbtn small'), a = [...document.querySelectorAll('.rl-answer')].at(-1).getBoundingClientRect(); return { text: i.right <= t.left, answer: i.top >= a.bottom - 1 }; })()");
      assert.deepEqual(btn, { text: true, answer: true }, `${width}×${height} 按鈕`);
      await p.tap(".rl-catbtn");
      await until(() => seenIn(p, ".rl-catwalk"), "走過桌子的貓");
      await sleep(1500);
      assert.deepEqual(await covers(p), [], `${width}×${height} 走過桌子`);
      if (height !== 340) await p.close();
    }
    const log = [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }, { q: "b1", reply: "cat", cat: 0, peace: 8, calm: 18, stale: false, rescue: true }];
    const q = await b.page(PHONE);
    await seed(q, { left: 1_500, phase: "react", t: 0, limit: 4000, peace: 40, calm: 40, catUsed: true, log });
    await until(() => paused(q), "暫停畫面");
    await sleep(1800);
    await q.cdp("Network.enable");
    await q.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await q.tap(".rl-paused .rl-btn-main");
    await cardReady(q);
    assert.equal(await q.eval("document.querySelector('.rl-result h1').textContent.includes('被貓救走的人') || document.body.textContent.includes('被貓救走的人')"), true);
    // 結果卡上，貓的臉應該是咖啡色，中間是白的；沒畫進去就會是後面的牆
    const px = await q.eval(`(async () => { const i = document.querySelector(".rl-cardbox img"); await i.decode(); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return [[482, 485], [514, 568]].map(([a, b]) => [...x.getImageData(a, b, 1, 1).data].slice(0, 3)); })()`);
    assert.ok(px[0][0] < 150 && px[0][0] > px[0][2] + 15, `咖啡色：${px[0]}`);
    assert.ok(Math.min(...px[1]) > 190, `白色：${px[1]}`);
    note("四種尺寸都沒蓋到按鈕和字，斷網時結果卡上也有貓");
    await q.close();
    return p;
  },

  async final(b, note) {
    // 最後十秒：畫面一秒比一秒緊，按鈕完全不動，每秒一下心跳，時間到剛好結束
    const p = await b.page(PHONE);
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__cues = []; addEventListener('relatives:cue', (e) => window.__cues.push(...e.detail.cues))" });
    await seed(p, { left: 12_300, phase: "react", t: 0, limit: 300, peace: 40, calm: 40, log: [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }] });
    await sit(p);
    await p.eval(quickly(99));
    await until(async () => (await phase(p)) === "rush", "下桌前連問", 5000);
    const look = () => p.eval(`(() => { const c = getComputedStyle(document.querySelector(".rl-close")); return { phase: document.querySelector(".rl-play").dataset.phase, secs: Number(document.querySelector(".rl-secs b").textContent), dark: Number(c.opacity), seats: new DOMMatrix(getComputedStyle(document.querySelector(".rl-seats")).transform).a, beat: getComputedStyle(document.querySelector(".rl-secs b")).animationName,
      at: JSON.stringify([...document.querySelectorAll(".rl-quick button")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.width].map(Math.round); })) }; })()`);
    const seen = [];
    while ((await phase(p)) === "rush") {
      const s = await look().catch(() => null);
      // 時間一到心跳就停，剛好拍到那一下的不算
      if (s?.phase === "rush") seen.push(s);
      await sleep(200);
    }
    assert.equal(await phase(p), "over");
    const before = seen.filter((s) => s.secs > 10);
    const last = seen.filter((s) => s.secs <= 9);
    assert.ok(before.every((s) => s.dark === 0 && s.beat === "none"), JSON.stringify(before));
    assert.ok(last.every((s) => s.beat === "rl-heart"));
    assert.ok(last.every((s, i) => !i || (s.dark >= last[i - 1].dark - 0.01 && s.seats >= last[i - 1].seats - 0.001)), "沒有越來越緊");
    assert.ok(last.at(-1).dark > 0.6 && last.at(-1).seats > 1.1, JSON.stringify(last.at(-1)));
    assert.equal(new Set(seen.map((s) => s.at)).size, 1, "按鈕跑掉了");
    const cues = await p.eval("window.__cues");
    assert.deepEqual(["brace", "final", "beat", "beat-last", "end"].map((c) => cues.filter((x) => x === c).length), [1, 1, 7, 3, 1]);
    await cardReady(p);
    const g = await saved(p);
    assert.equal(g.end, "time");
    assert.ok(g.quick >= 8, String(g.quick));
    note(`最後連問擋下 ${g.quick} 句，最高 ${g.best} 連擊`);
    return p;
  },

  async combo(b, note) {
    // 連擊往上疊會亮燈籠、第五下有紅包；踩雷畫面才晃，燈籠全滅
    const p = await b.page(PHONE);
    const q = QUESTIONS.find((x) => x.answers.some((a) => a.tone === "good") && x.answers.some((a) => a.tone === "bad"));
    const at = (over) => seed(p, { q: q.id, left: 60_000, limit: 9000, chain: 4, best: 4, cast: [q.who, ...["aunt", "uncle", "shen", "jiu", "ama", "kid"].filter((w) => w !== q.who)].slice(0, 5), ...over });
    const lit = () => p.eval("document.querySelectorAll('.rl-combo [data-lit]').length");
    const moves = () => p.eval("({ stage: getComputedStyle(document.querySelector('.rl-scene')).animationName, face: document.querySelector('.rl-seat[data-on]').dataset.look, stamp: document.querySelector('.rl-stamp').textContent, em: [...document.querySelectorAll('.rl-delta em')].map((e) => e.textContent).join() })");
    const pick = async (tone) => {
      await sit(p);
      await sleep(450);
      assert.equal(await lit(), 4);
      const { says } = await read(p);
      await p.tap(".rl-answer", says.indexOf(q.answers.find((a) => a.tone === tone).say));
      await until(async () => (await phase(p)) === "react", "反應");
      return moves();
    };
    await at();
    const good = await pick("good");
    assert.equal(await lit(), 5);
    assert.equal(good.stage, "none", "答得好不該晃");
    assert.ok(["ko", "joy"].includes(good.face), good.face);
    assert.match(good.stamp, /漂亮！5 連擊/);
    assert.match(good.em, /紅包/);
    await at();
    const bad = await pick("bad");
    assert.equal(await lit(), 0);
    assert.match(bad.stage, /rl-shake/);
    assert.match(bad.em, /4 連擊斷了/);
    note(`${good.em}／${bad.em}`);
    return p;
  },

  async "shake-edge"(b, note) {
    // 踩雷、漏接的晃動：停在最歪的那兩格，左右邊緣不能露出後面的底色，也不能突然多出可以捲的高度
    const seen = await Promise.all([[390, 664], [320, 568], [740, 340], [1280, 800], [1920, 1080]].map(async ([width, height]) => {
      const p = await b.page({ width, height, touch: width < 1000, dpr: 1 });
      await seed(p, { left: 60_000, limit: 20_000 });
      await sit(p);
      await sleep(500);
      const look = async () => {
        const { data } = await p.cdp("Page.captureScreenshot", { format: "png" });
        return sharp(Buffer.from(data, "base64")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      };
      const still = await look();
      const paint = (await p.eval("getComputedStyle(document.querySelector('.rl-play')).backgroundColor")).match(/\d+/g).map(Number);
      // 牆的上半部本來就是這個顏色，人晃開會看到，所以只查踢腳線以下。橫放的右邊整片是選項，從最上面查起
      const [low, side] = await p.eval("(() => { const s = document.querySelector('.rl-stage').getBoundingClientRect(); return [Math.ceil(s.bottom - s.height * .46) + 6, document.querySelector('.rl-panel').getBoundingClientRect().left > 20]; })()");
      let worst = 0;
      for (const fx of ["flop-0", "flop-1", "miss-0", "miss-1"]) for (const at of [54, 126]) {
        const over = await p.eval(`(() => { const play = document.querySelector(".rl-play"); play.dataset.fx = ""; void play.offsetWidth; play.dataset.fx = "${fx}";
          const all = document.getAnimations().filter((a) => /^rl-shake/.test(a.animationName ?? "")); for (const a of all) { a.pause(); a.currentTime = ${at}; }
          const board = document.querySelector(".rl-board"); return all.length ? board.scrollHeight - board.clientHeight : "沒有晃"; })()`);
        assert.equal(over, 0, `${width}×${height} ${fx} 晃的時候多出 ${over}px 可以捲`);
        const { data: px, info } = await look();
        // 後面的底色就是牆的顏色，越緊張顏色越暖，所以要看當下是什麼色。沒晃的時候附近（左右 12 點、上下 4 點）沒有這個顏色，晃的時候最外面卻變成它＝露出來了
        const wall = (from, y, x) => paint.every((c, i) => Math.abs(from[(y * info.width + x) * 3 + i] - c) <= 12);
        const bare = (y, xs) => { if (!wall(px, y, xs[0])) return false; for (let v = -4; v <= 4; v++) if (xs.some((x) => wall(still.data, y + v, x))) return false; return true; };
        for (const xs of [Array.from({ length: 12 }, (_, i) => 1 + i), Array.from({ length: 12 }, (_, i) => info.width - 2 - i)]) {
          let rows = 0;
          for (let y = side && xs[0] !== 1 ? 0 : low; y < info.height; y++) if (bare(y, xs)) rows++;
          worst = Math.max(worst, rows);
          assert.ok(rows <= 1, `${width}×${height} ${fx} 停在 ${at} 毫秒，${xs[0] === 1 ? "左" : "右"}邊有 ${rows} 列露出底色`);
        }
      }
      assert.deepEqual(p.problems, []);
      await p.close();
      return `${width}×${height} 最多 ${worst} 列`;
    }));
    note(`晃到最歪，邊緣沒有露底（${seen.join("、")}）`);
  },

  async "rider-leaves"(b, note) {
    // 四句全擋下，畫面說他騎走了，人就要真的離開畫面。寬螢幕最容易停在半路
    const list = ["bell-rider-1", "bell-rider-5", "bell-rider-4", "bell-rider-8"];
    const log = [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }];
    const once = async ([width, height], tries) => {
      const p = await b.page({ width, height, touch: width < 1000, dpr: 1 });
      await seed(p, { left: 60_000, phase: "rush", t: 0, limit: 9000, log, rush: { kind: "bell", list, at: 3, last: 1, marks: [true, true, true] } });
      await sit(p);
      await sleep(450);
      const left = () => p.eval("Math.round(document.querySelector('.rl-rider')?.getBoundingClientRect().left ?? -1)");
      // 橫放的時候右半邊是選項，走到選項後面就看不到了
      const edge = await p.eval("(x => x > 20 ? Math.round(x) : innerWidth)(document.querySelector('.rl-panel').getBoundingClientRect().left)");
      assert.ok((await left()) < edge, "一開始要看得到人");
      await p.tap(".rl-quick button");
      await until(async () => (await phase(p)) === "rush-out", "全擋下");
      // 在網頁裡每一格都記他走到哪、有沒有卡住。從外面看會漏掉最後那一段
      await p.eval(`(() => { window.__far = -1; window.__gap = 0; let last = performance.now(); const look = () => { const now = performance.now(); window.__gap = Math.max(window.__gap, now - last); last = now;
        const e = document.querySelector(".rl-rider"); if (!e) return; window.__far = Math.max(window.__far, Math.round(e.getBoundingClientRect().left)); requestAnimationFrame(look); }; requestAnimationFrame(look); })()`);
      await until(async () => (await p.eval("window.__far")) >= edge || (await phase(p)) !== "rush-out", "離開畫面", 8000);
      const [at, gap] = await p.eval("[window.__far, Math.round(window.__gap)]");
      assert.deepEqual(p.problems, []);
      await p.close();
      // 電腦忙到網頁停住半秒以上，他本來就來不及走完，重來一次
      if (at < edge && gap > 500 && tries < 4) return once([width, height], tries + 1);
      assert.ok(at >= edge, `${width}×${height} 他騎走了，人還停在 ${at}（網頁最久停了 ${gap} 毫秒）`);
      return `${width} 寬走到 ${at}`;
    };
    const seen = await Promise.all([[390, 664], [740, 340], [1280, 800], [1920, 1080], [2560, 1300]].map((v) => once(v, 1)));
    note(seen.join("、"));
  },

  async "calm-thrill"(b) {
    // 關閉動態效果：晃動、縮緊、紅包雨都看不到，玩法一樣
    const p = await b.page(PHONE);
    await p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const still = async (where) => {
      const r = await p.eval(`(() => { const s = (q) => document.querySelector(q) && getComputedStyle(document.querySelector(q)); return {
        moving: [...document.querySelectorAll(".rl, .rl *")].filter((e) => getComputedStyle(e).animationName !== "none" || getComputedStyle(e).transitionDuration.split(",").some((t) => parseFloat(t) > 0)).length,
        close: s(".rl-close").display, seats: s(".rl-seats").transform, shower: s(".rl-shower")?.display ?? "none" }; })()`);
      assert.deepEqual(r, { moving: 0, close: "none", seats: "none", shower: "none" }, where);
    };
    const log = [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }];
    await seed(p, { left: 47_000, phase: "react", t: 0, limit: 100, chain: 4, log });
    await sit(p);
    await until(async () => (await phase(p)) === "rush", "圍攻");
    await still("圍攻");
    await sleep(300);
    await p.tap(".rl-quick button", 0);
    await sleep(60);
    await still("擋下、拿紅包");
    await sleep(300);
    await p.tap(".rl-quick button", 0);
    await sleep(60);
    // 電腦慢的時候，中間可能又多漏一句，所以只看有沒有漏
    assert.ok((await p.eval("document.querySelectorAll('.rl-marks [data-mark=miss]').length")) >= 1, "同一句連講要算漏");
    await still("漏一句");
    await seed(p, { left: 28_000, phase: "react", t: 0, limit: 100, siege: { hits: 6, total: 6 }, log });
    await sit(p);
    await until(async () => (await phase(p)) === "rush", "外送員");
    await still("外送員");
    assert.equal(await p.eval("document.querySelectorAll('.rl-rider').length"), 1);
    await seed(p, { left: 6_500, phase: "rush", t: 0, limit: 2400, log, rush: { kind: "door", list: ["door-aunt-1", "door-ama-1", "door-kid-1"], at: 0, last: -1, marks: [] } });
    await sit(p);
    await sleep(400);
    await still("最後幾秒");
    return p;
  },

  async "layout-rush"(b, note) {
    // 圍攻、下桌前連問，在各種尺寸和放大的字都放得下
    const log = [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }];
    const list = ["siege-aunt-1", "siege-shen-2", "siege-ama-2", "siege-kid-1", "siege-wang-1", "siege-all-2"];
    const bell = ["bell-rider-1", "bell-rider-5", "bell-rider-4", "bell-rider-8"];
    const siege = { hits: 6, total: 6 };
    const cast = ["aunt", "shen", "ama", "kid", "wang"];
    const states = {
      圍攻開始: { left: 45_000, phase: "rush-in", limit: 2300, rush: { kind: "siege", list, at: 0, last: -1, marks: [] } },
      圍攻: { left: 40_000, phase: "rush", limit: 2600, rush: { kind: "siege", list, at: 2, last: 1, marks: [true, false] } },
      全桌: { left: 36_000, phase: "rush", limit: 2600, rush: { kind: "siege", list, at: 5, last: 1, marks: [true, false, true, true, true] } },
      圍攻結束: { left: 34_000, phase: "rush-out", limit: 2200, siege: { hits: 5, total: 6 }, rush: { kind: "siege", list, at: 6, last: 1, marks: [true, false, true, true, true, true] } },
      門鈴: { left: 29_000, phase: "rush-in", limit: 2100, siege, rush: { kind: "bell", list: bell, at: 0, last: -1, marks: [] } },
      外送員: { left: 25_000, phase: "rush", limit: 2200, siege, rush: { kind: "bell", list: bell, at: 1, last: 0, marks: [true] } },
      送客: { left: 20_000, phase: "rush-out", limit: 2800, siege, bell: { hits: 4, total: 4 }, rush: { kind: "bell", list: bell, at: 4, last: 1, marks: [true, true, true, true] } },
      下桌前開始: { left: 11_800, phase: "rush-in", limit: 1500, rush: { kind: "door", list: ["door-uncle-2", "door-shen-2"], at: 0, last: -1, marks: [] } },
      下桌前: { left: 5_000, phase: "rush", limit: 2400, rush: { kind: "door", list: ["door-uncle-2", "door-shen-2"], at: 1, last: 0, marks: [true] } },
    };
    const sizes = [[320, 480, 100], [360, 560, 100], [375, 553, 100], [390, 664, 100], [740, 340, 100], [820, 1100, 100], [1440, 900, 100], [320, 568, 130], [390, 664, 150], [390, 664, 200]];
    const one = async ([width, height, zoom]) => {
      const p = await b.page({ width, height });
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "${zoom}%"; })` });
      for (const [name, over] of Object.entries(states)) {
        await seed(p, { t: 0, chain: 12, best: 12, quick: 3, log, cast, ...over });
        await sit(p);
        await sleep(500);
        const r = await p.eval(`(() => { const b = document.querySelector(".rl-board"); const text = [...b.querySelectorAll("p, button, span, b")].filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.closest("svg, .sr-only"));
          return { over: b.scrollHeight - b.clientHeight > 1, wide: document.documentElement.scrollWidth > innerWidth,
            small: [...b.querySelectorAll("button")].map((e) => e.getBoundingClientRect()).filter((r) => r.width < 43.5 || r.height < 43.5 || r.bottom > innerHeight + 1).length,
            tiny: text.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.textContent),
            cut: text.filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map((e) => e.textContent),
            two: [...b.querySelectorAll(".rl-ask-quick .rl-q, .rl-quick button, .rl-banner p > span")].filter((e) => { const g = document.createRange(); g.selectNodeContents(e.matches("button") ? e.lastChild : e); return new Set([...g.getClientRects()].map((r) => Math.round(r.top))).size > 1; }).map((e) => e.textContent),
            hidden: (() => { const n = document.querySelector(".rl-combo b").getBoundingClientRect(); return [...document.querySelectorAll(".rl-hudbtns button")].some((e) => e.getBoundingClientRect().left < n.right - 1 && n.width > 0); })(),
            bars: [...document.querySelectorAll(".rl-meter i")].every((e) => e.getBoundingClientRect().width >= 40) }; })()`);
        assert.deepEqual(r, { over: false, wide: false, small: 0, tiny: [], cut: [], two: [], hidden: false, bars: true }, `${width}×${height} ${zoom}% ${name}`);
      }
      assert.deepEqual(p.problems, []);
      await p.close();
    };
    await Promise.all([0, 1, 2, 3, 4].map(async (k) => { for (let i = k; i < sizes.length; i += 5) await one(sizes[i]); }));
    note(`${sizes.length} 種尺寸、${Object.keys(states).length} 個瞬間都放得下，短句都只有一行，連擊數字沒被按鈕蓋住`);
  },

  async "huge-text"(b, note) {
    // 字放大到 130%、150%、200%：三句回答、放貓、下一題都不用捲就看得到，兩條分數也還在
    const long = [...QUESTIONS].filter((q) => !q.follow).sort((x, y) => y.ask.length - x.ask.length)[0];
    const cast = [long.who, ...["aunt", "uncle", "shen", "jiu", "ama", "kid"].filter((w) => w !== long.who)].slice(0, 5);
    const sizes = [[320, 568, 130], [360, 640, 150], [375, 667, 150], [390, 664, 150], [390, 664, 200], [430, 740, 200]];
    for (const [width, height, zoom] of sizes) {
      const p = await b.page({ width, height });
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "${zoom}%"; })` });
      await seed(p, { left: 60_000, q: long.id, cast, limit: 20_000 });
      await sit(p);
      const fits = async (what) => {
        const r = await p.eval(`(() => { const b = document.querySelector(".rl-board"); return { over: b.scrollHeight - b.clientHeight, bars: [...document.querySelectorAll(".rl-meter i")].map((e) => Math.round(e.getBoundingClientRect().width)), low: Math.max(...[...b.querySelectorAll("button")].map((e) => Math.round(e.getBoundingClientRect().bottom))) }; })()`);
        assert.ok(r.over <= 1 && r.low <= height + 1, `${width}×${height} ${zoom}% ${what} 要捲 ${r.over}px`);
        assert.ok(r.bars.every((n) => n >= 40), `${width}×${height} ${zoom}% 分數條只剩 ${r.bars}px`);
      };
      await fits("選答案");
      await sleep(450);
      await p.tap(".rl-answer", 0);
      await until(async () => (await phase(p)) === "react", "反應");
      await fits("看反應");
      assert.deepEqual(p.problems, []);
      await p.close();
    }
    note(`${sizes.length} 種組合都不用捲`);
  },

  async "big-text"(b) {
    // 手機把字放大到 130%，長的題目也要按得到
    const p = await b.page({ width: 360, height: 560 });
    const long = [...QUESTIONS].filter((q) => !q.follow).sort((x, y) => y.ask.length + Math.max(...y.answers.map((a) => a.say.length)) - x.ask.length - Math.max(...x.answers.map((a) => a.say.length)))[0];
    await seed(p, { q: long.id, cast: [long.who, ...["aunt", "uncle", "shen", "jiu", "ama", "kid"].filter((w) => w !== long.who)].slice(0, 5), limit: 12_000 });
    await p.eval("document.documentElement.style.fontSize = '20.8px'");
    await sit(p);
    await sleep(500);
    const boxes = [];
    for (const i of [0, 1, 2]) boxes.push(await p.spot(".rl-answer", i));
    boxes.push(await p.spot(".rl-catbtn"));
    for (const x of boxes) assert.ok(x.bottom <= 561 && x.top >= 0);
    await p.tap(".rl-answer", 2);
    await sleep(100);
    assert.equal(await phase(p), "react");
    await sleep(400);
    const n = await p.spot(".rl-next");
    assert.ok(n.bottom <= 561);
    return p;
  },
};

// 每一種一問一答都畫成結果卡，量有沒有超出那張紙。分三批同時畫
const every = QUESTIONS.flatMap((q) => [0, 1, 2, "silent"].map((reply) => ({ q: q.id, reply, cat: 0 })).concat(CAT_LINES.map((_, cat) => ({ q: q.id, reply: "cat", cat }))))
  .filter((e, i) => e.reply !== "cat" || i % 5 === 0 || QUESTIONS.findIndex((q) => q.id === e.q) % 8 === 0)
  .map((e) => ({ ...e, peace: 0, calm: 0, stale: false, rescue: false }));
for (const part of [0, 1, 2]) {
  CASES[`cards-${part + 1}`] = async (b, note) => {
    const p = await b.page({ width: 390, height: 664, dpr: 1 });
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__cards = {}; window.__drawn = 0; addEventListener('relatives:card', (e) => { window.__cards[e.detail.key] = e.detail; window.__drawn++; })" });
    const mine = every.filter((_, i) => i % 3 === part);
    const ways = [{ end: "calm" }, { end: "peace" }, { end: "time", peace: 80, calm: 80 }, { end: "time", peace: 30, calm: 30 }];
    let count = 0;
    let least = 9;
    for (let i = 0; i * 95 < mine.length; i++) {
      const log = mine.slice(i * 95, i * 95 + 95);
      await seed(p, { phase: "done", left: 0, t: 1700, limit: 1700, catUsed: true, peace: 0, calm: 0, ...ways[(i + part) % 4], log });
      await cardReady(p);
      await sleep(800);
      const cards = await p.eval(`(async () => {
        const rest = (f) => new Promise((r) => { const t = setInterval(() => { if (f()) { clearInterval(t); r(); } }, 8); });
        const list = document.querySelectorAll(".rl-log button");
        for (const b of list) { if (b.getAttribute("aria-pressed") === "true") continue; const n = window.__drawn; b.click(); await rest(() => window.__drawn > n); }
        return Object.values(window.__cards);
      })()`);
      assert.equal(cards.length, log.length);
      for (const c of cards) {
        assert.ok(c.font, `${c.key} 字型沒進去`);
        assert.ok(c.bottom <= c.limit - 14, `${c.key} 字超出紙張 ${c.bottom}/${c.limit}`);
        assert.ok(c.textScale >= 0.8, `${c.key} 字縮太小 ${c.textScale}`);
        assert.ok(c.titleSize >= 110, c.key);
        assert.ok(c.smallest >= 34, `${c.key} 最小的字只有 ${c.smallest}，手機上看不清楚`);
        least = Math.min(least, c.textScale);
      }
      count += cards.length;
    }
    note(`畫了 ${count} 張，字都在紙裡，最小縮到 ${least.toFixed(2)} 倍`);
    return p;
  };
}

// ── 開跑：同時最多六個分頁，電腦忙的時候用 JOBS=3 少開幾個 ──────────────────────────
/** 偷看聲音：開了幾個、放了哪些、有沒有停。真的出聲交給瀏覽器 */
const EAR = `{ const A = window.AudioContext, ear = window.__ear = { ctx: [], played: [], rates: [], heats: [], muffled: [], final: [] };
  window.AudioContext = class extends A { constructor(...a) { super(...a); ear.ctx.push(this); } };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { ear.played.push({ at: performance.now(), loop: this.loop, secs: this.buffer?.duration }); return start.apply(this, a); };
  const set = AudioParam.prototype.setValueAtTime;
  AudioParam.prototype.setValueAtTime = function (v, t) { if (this.maxValue < 1e6 && v > 100 && v < 1000) ear.muffled.push(performance.now() + (t - ear.ctx.at(-1).currentTime) * 1000); if (v > 1.01 && v < 1.5) ear.rates.push([v, performance.now() + (t - ear.ctx.at(-1).currentTime) * 1000]); return set.call(this, v, t); };
  addEventListener("relatives:cue", (e) => { if (e.detail.cues.includes("final")) ear.final.push(performance.now()); if (e.detail.heat !== ear.heats.at(-1)?.[0]) ear.heats.push([e.detail.heat, performance.now()]); }); }`;
const ear = (p) => p.eval("({ n: __ear.ctx.length, state: __ear.ctx.at(-1)?.state ?? 'none', loops: __ear.played.filter((x) => x.loop).length, hits: __ear.played.filter((x) => !x.loop).length })");
const muteBtn = "button[aria-label^=聲音]";

CASES.sound = async (b, note) => {
  const p = await b.page(PHONE);
  await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: EAR });
  await p.go(URL_);
  await ready(p);
  await sleep(1200);
  await p.tapAt(195, 330);
  await sleep(200);
  assert.deepEqual(await ear(p), { n: 0, state: "none", loops: 0, hits: 0 }, "還沒按開始就碰了聲音");
  await p.tap(".rl-btn-start");
  await until(async () => (await ear(p)).loops === 3 && (await ear(p)).state === "running", "音樂和兩個緊張層");
  // 連點：一句只有「按下」加「好或壞」兩聲，不會越疊越多
  await sleep(500);
  const before = (await ear(p)).hits;
  await p.eval("new Promise((ok) => { let n = 0; const t = setInterval(() => { document.querySelector('.rl-answer')?.click(); if (++n > 25) { clearInterval(t); ok(); } }, 12); })");
  assert.ok((await ear(p)).hits - before <= 2, `連點疊了 ${(await ear(p)).hits - before} 聲`);
  // 暫停就停，回座繼續就接著放
  await p.tap(".rl-round");
  await until(async () => (await ear(p)).state === "suspended", "暫停沒有安靜");
  await sit(p);
  await until(async () => (await ear(p)).state === "running", "回座沒有接上");
  // 切去別的 App：停；回來也要等玩家坐下
  await p.eval("Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))");
  await until(async () => (await ear(p)).state === "suspended", "切走沒有安靜");
  await p.eval("Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))");
  await sleep(500);
  assert.equal((await ear(p)).state, "suspended", "還沒坐下就出聲了");
  await sit(p);
  await until(async () => (await ear(p)).state === "running", "回來沒有接上");
  assert.equal((await ear(p)).n, 1);
  // 剛坐下的一瞬間不收別的點擊
  await sleep(450);
  // 關聲音：馬上安靜、記住；重新整理還是關的，而且不下載聲音檔、照樣能玩
  await p.tap(muteBtn);
  await until(async () => (await ear(p)).state === "suspended", "靜音沒有安靜");
  await p.go(URL_);
  await sit(p);
  await sleep(700);
  assert.match(await p.eval(`document.querySelector("${muteBtn}").getAttribute("aria-label")`), /關著/);
  assert.deepEqual(await ear(p), { n: 0, state: "none", loops: 0, hits: 0 });
  assert.equal(await p.eval("performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.mp3')).length"), 0);
  await p.tap(".rl-round");
  await until(() => paused(p), "暫停");
  await p.tap(".rl-paused .rl-textbtn");
  await ready(p);
  await p.tap(muteBtn);
  await p.tap(".rl-btn-start");
  await until(async () => (await ear(p)).state === "running", "打開之後有聲音");
  // 從站內連結離開：關掉
  await p.tap(".rl-round");
  await until(() => paused(p), "暫停");
  await p.tap(".rl-paused .rl-textbtn");
  await ready(p);
  await p.tap(".rl-back");
  await until(() => p.eval("location.pathname.startsWith('/tools')"), "離開頁面");
  assert.equal(await p.eval("window.__ear?.ctx.at(-1)?.state ?? 'closed'"), "closed");
  note("按開始才出聲、連點不疊、暫停和切走都停、回來接著放、靜音記得住、離開就關掉");
  return p;
};

CASES["sound-sync"] = async (b, note) => {
  // 畫面變緊的同一刻，音樂也變快；聲音檔全部載不到也照樣玩完
  const p = await b.page(PHONE);
  await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: EAR });
  const log = [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }];
  await seed(p, { left: 67_500, phase: "react", t: 0, limit: 5000, log });
  await sit(p);
  const change = async (heat) => {
    await until(() => p.eval(`document.querySelector(".rl-play")?.dataset.heat === "${heat}"`), `緊張 ${heat}`, 9000);
    await sleep(900);
    const { heats, rates } = await p.eval("({ heats: __ear.heats, rates: __ear.rates })");
    const at = heats.findLast(([h]) => h === heat)?.[1];
    const gap = Math.min(...rates.filter(([, t]) => t > at - 60).map(([, t]) => t - at));
    assert.ok(gap < 800, `緊張 ${heat} 的音樂晚了 ${gap} 毫秒`);
    return Math.round(gap);
  };
  const first = await change(1);
  await seed(p, { left: 47_000, phase: "react", t: 0, limit: 1500, log });
  await sit(p);
  const siege = await change(3);
  await seed(p, { left: 12_000, phase: "react", t: 0, limit: 300, log });
  await sit(p);
  await until(() => p.eval("document.querySelector('.rl-play')?.dataset.final === 'true'"), "最後十秒", 6000);
  const last = await change(3);
  // 畫面縮緊的同一刻，音樂被悶住、低音響
  const { final, muffled, boom } = await p.eval("({ final: __ear.final, muffled: __ear.muffled, boom: __ear.played.filter((x) => !x.loop && Math.abs(x.at - __ear.final[0]) < 60).length })");
  assert.equal(final.length, 1);
  assert.ok(Math.abs(muffled[0] - final[0]) < 60 && boom >= 1, JSON.stringify({ final, muffled, boom }));
  assert.equal(await p.eval("Number(document.querySelector('.rl-secs b').textContent) <= 10"), true);
  await until(async () => (await phase(p)) === "result", "結束", 14_000);
  await sleep(700);
  assert.equal(await p.eval("[...document.querySelectorAll('.rl-credit a')].length > 0"), true);
  note(`畫面變了之後，音樂在 ${first}、${siege}、${last} 毫秒內跟上（等到下一拍）`);
  const q = await b.page(PHONE);
  await q.cdp("Network.enable");
  await q.cdp("Network.setBlockedURLs", { urls: ["*.mp3"] });
  await q.go(URL_);
  await ready(q);
  await q.tap(".rl-btn-start");
  await sleep(900);
  await q.tap(".rl-answer", 0);
  await sleep(300);
  assert.equal(await phase(q), "react");
  return p;
};

const want = process.argv.slice(2);
const queue = Object.entries(CASES).filter(([n]) => (want.length ? want.some((w) => n === w || (w === "cards" && n.startsWith("cards"))) : n !== "three-real"));
// 最久的先跑
queue.sort((a, b) => (b[0] === "real-90s") - (a[0] === "real-90s") || b[0].startsWith("cards") - a[0].startsWith("cards"));
const b = await launch();
let bad = 0;
const began = Date.now();
try {
  await Promise.all(Array.from({ length: Number(process.env.JOBS) || 6 }, async () => {
    for (let job; (job = queue.shift()); ) {
      const [name, run] = job;
      const notes = [];
      const at = Date.now();
      try {
        const p = await Promise.race([run(b, (s) => notes.push(s)), sleep(name === "three-real" ? 420_000 : 240_000).then(() => { throw new Error("太久沒結束"); })]);
        if (p) {
          assert.deepEqual(p.problems, [], "網頁有錯誤訊息");
          // 全站版型原本就會抓 Google 字型，其他外部網站一律不准
          const foreign = p.requests.filter((u) => /^https?:/.test(u) && !u.startsWith(SITE) && !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u));
          assert.deepEqual(foreign, [], "連到外面的網站");
          await p.close();
        }
        console.log(`✔ ${name}（${((Date.now() - at) / 1000).toFixed(1)} 秒）${notes.map((n) => `\n    ${n}`).join("")}`);
      } catch (e) {
        bad++;
        console.log(`✖ ${name}（${((Date.now() - at) / 1000).toFixed(1)} 秒）${notes.map((n) => `\n    ${n}`).join("")}\n    ${String(e.stack ?? e).split("\n").slice(0, 14).join("\n    ")}`);
      }
    }
  }));
} finally {
  await b.close();
}
console.log(`${bad ? `✖ ${bad} 項沒過` : "全部通過"}，共 ${((Date.now() - began) / 1000).toFixed(0)} 秒。圖存在 ${OUT}`);
process.exit(bad ? 1 : 0);
