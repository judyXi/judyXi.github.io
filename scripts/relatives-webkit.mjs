// 用 iPhone 的瀏覽器引擎（WebKit）檢查「過年親戚連環問」。Windows 上也能跑，但不等於真的 iPhone。
// 網站本身沒有裝 Playwright，要另外指定位置：
//   PLAYWRIGHT=C:/某個資料夾/node_modules/playwright/index.mjs node scripts/relatives-webkit.mjs
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { ASKING, REACTING, badLines } from "./relatives-wrap.mjs";

const G = await import("../app/relatives/game.ts");
const { webkit } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");
const URL_ = `${process.env.SITE ?? "http://127.0.0.1:4351"}/relatives`;
const KEY = "relatives:game:v1";
const entry = { q: "a1", reply: 0, cat: 0, peace: 1, calm: 1, stale: false, rescue: false };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await webkit.launch();

async function open(width, height, over = {}, touch = true) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: touch, hasTouch: touch, locale: "zh-TW" });
  const g = { ...G.newGame(1, []), t: 1000, log: [entry], ...over };
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem("once")) { sessionStorage.setItem("once", "1"); sessionStorage.setItem(k, v); } }, [KEY, JSON.stringify(g)]);
  // 這個瀏覽器沒有靜音的開關，直接把遊戲的聲音關掉，跑測試才不會吵到人
  await ctx.addInitScript(() => { try { localStorage.setItem("judy-games:sound:v1", JSON.stringify({ muted: true, volume: 0.45 })); } catch {} });
  const p = await ctx.newPage();
  const problems = [];
  p.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  p.on("pageerror", (e) => problems.push(e.message));
  await p.goto(URL_);
  return { p, problems, close: () => ctx.close() };
}

const CASES = Object.fromEntries([[320, 568], [360, 640], [375, 553], [390, 664], [430, 740]].map(([w, h]) => [`換行 ${w}`, async () => {
  const { p, problems, close } = await open(w, h, { left: 60_000, limit: 20_000 });
  await p.evaluate(() => document.fonts.ready);
  await p.locator(".rl-paused .rl-btn-main").tap();
  for (const job of ASKING) assert.deepEqual(await p.evaluate(badLines, job), []);
  await sleep(450);
  await p.locator(".rl-answer").first().tap();
  await p.locator(".rl-after").waitFor();
  for (const job of REACTING) assert.deepEqual(await p.evaluate(badLines, job), []);
  assert.deepEqual(problems, []);
  await close();
}]));
CASES["每位親戚每種表情都畫得出來，結果卡也有"] = async () => {
  // 結果頁的每一題都點一次：臉和卡片都重畫
  const { QUESTIONS } = await import("../app/relatives/questions.ts");
  const log = QUESTIONS.map((q, i) => ({ ...entry, q: q.id, reply: i % 3 }));
  const { p, problems, close } = await open(390, 664, { phase: "done", end: "time", left: 0, t: 1700, limit: 1700, log });
  await p.locator(".rl-cardbox img").waitFor();
  await sleep(800);
  for (let i = 0; i < log.length; i++) await p.evaluate((n) => document.querySelectorAll(".rl-log button")[n].click(), i);
  await p.locator(".rl-cardbox img").waitFor();
  assert.ok(await p.evaluate(() => document.querySelector(".rl-cardbox img").src.length > 100_000));
  assert.deepEqual(problems, []);
  await close();
};
CASES["貓：走過桌子看得到，結果卡上也有"] = async () => {
  const a = await open(390, 664, { left: 60_000, limit: 20_000 });
  await a.p.locator(".rl-paused .rl-btn-main").tap();
  await sleep(500);
  await a.p.locator(".rl-catbtn").tap();
  await sleep(1500);
  assert.ok(await a.p.evaluate(() => { const c = document.querySelector(".rl-catwalk"); const r = c.getBoundingClientRect(); return c.naturalWidth > 0 && r.left > 0 && r.right < innerWidth; }));
  await a.close();
  // iPhone 把 SVG 畫進圖片時，裡面的圖有時會漏掉，所以直接看結果卡上的顏色
  const { p, problems, close } = await open(390, 664, { phase: "done", end: "time", left: 0, t: 1700, limit: 1700, peace: 40, calm: 40, catUsed: true, log: [entry, { ...entry, q: "b1", reply: "cat", rescue: true }] });
  await p.locator(".rl-cardbox img").waitFor();
  await sleep(500);
  const [face, white] = await p.evaluate(async () => {
    const i = document.querySelector(".rl-cardbox img");
    await i.decode();
    const c = Object.assign(document.createElement("canvas"), { width: i.naturalWidth, height: i.naturalHeight });
    const x = c.getContext("2d");
    x.drawImage(i, 0, 0);
    return [[482, 485], [514, 568]].map(([l, t]) => [...x.getImageData(l, t, 1, 1).data].slice(0, 3));
  });
  assert.ok(face[0] < 150 && face[0] > face[2] + 15, `咖啡色：${face}`);
  assert.ok(Math.min(...white) > 190, `白色：${white}`);
  assert.deepEqual([...problems, ...a.problems], []);
  await close();
};
CASES["計時、切走、重新整理、歸零"] = async () => {
  const { p, problems, close } = await open(390, 664, { left: 5000, limit: 20_000 });
  const secs = () => p.evaluate(() => Number(document.querySelector(".rl-secs b")?.textContent));
  const see = (v) => p.evaluate((s) => { Object.defineProperty(document, "visibilityState", { value: s, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, v);
  await p.locator(".rl-paused .rl-btn-main").tap();
  await sleep(1300);
  await see("hidden");
  const at = await secs();
  await sleep(2500);
  await see("visible");
  assert.equal(await secs(), at);
  assert.equal(await p.locator("#rl-paused-title").innerText(), "離開座位了");
  await p.reload();
  assert.equal(await p.locator("#rl-paused-title").innerText(), "位子還幫你留著");
  assert.ok(at - (await secs()) <= 1);
  await p.locator(".rl-paused .rl-btn-main").tap();
  await p.locator(".rl-result .rl-cardbox img").waitFor({ timeout: 9000 });
  await sleep(800);
  await p.locator(".rl-btn-red").tap();
  await sleep(1200);
  assert.ok((await secs()) >= 88);
  assert.deepEqual(problems, []);
  await close();
};

CASES["圍攻、外送員、最後十秒：放得下、按得到、畫面會縮緊"] = async () => {
  const list = ["siege-aunt-1", "siege-shen-2", "siege-ama-2", "siege-kid-1", "siege-wang-1", "siege-all-2"];
  const { p, problems, close } = await open(375, 553, { left: 40_000, phase: "rush", t: 0, limit: 2800, cast: ["aunt", "shen", "ama", "kid", "wang"], rush: { kind: "siege", list, at: 0, last: -1, marks: [] } });
  const fits = () => p.evaluate(() => { const b = document.querySelector(".rl-board"); return b.scrollHeight - b.clientHeight <= 1 && [...b.querySelectorAll("button")].every((e) => e.getBoundingClientRect().bottom <= innerHeight + 1); });
  await p.locator(".rl-paused .rl-btn-main").tap();
  await sleep(500);
  assert.ok(await fits());
  await p.locator(".rl-quick button").nth(1).tap();
  await sleep(500);
  assert.equal(await p.locator(".rl-marks [data-mark=hit]").count(), 1);
  await close();
  const visit = await open(375, 553, { left: 25_000, phase: "rush", t: 0, limit: 2500, siege: { hits: 6, total: 6 }, rush: { kind: "bell", list: ["bell-rider-1", "bell-rider-3", "bell-rider-5", "bell-rider-7"], at: 0, last: -1, marks: [] } });
  await visit.p.locator(".rl-paused .rl-btn-main").tap();
  await sleep(500);
  assert.ok(await visit.p.evaluate(() => { const b = document.querySelector(".rl-board"), r = document.querySelector(".rl-rider").getBoundingClientRect(); return b.scrollHeight - b.clientHeight <= 1 && r.left >= 0 && r.right <= innerWidth; }));
  await visit.p.locator(".rl-quick button").nth(1).tap();
  await sleep(500);
  assert.equal(await visit.p.locator(".rl-marks [data-mark=hit]").count(), 1);
  await visit.close();
  const end = await open(390, 664, { left: 6000, phase: "rush", t: 0, limit: 2400, rush: { kind: "door", list: ["door-aunt-1", "door-ama-1", "door-kid-1"], at: 0, last: -1, marks: [] } });
  await end.p.locator(".rl-paused .rl-btn-main").tap();
  const tight = () => end.p.evaluate(() => Number(getComputedStyle(document.querySelector(".rl-close")).opacity));
  await sleep(1300);
  const before = await tight();
  await sleep(2500);
  assert.ok((await tight()) > before + 0.1, `${before}`);
  await end.p.locator(".rl-result .rl-cardbox img").waitFor({ timeout: 9000 });
  assert.deepEqual([...problems, ...visit.problems, ...end.problems], []);
  await end.close();
};

let bad = 0;
await Promise.all(Object.entries(CASES).map(async ([name, run]) => {
  try {
    await run();
    console.log(`✔ ${name}`);
  } catch (e) {
    bad++;
    console.log(`✖ ${name}\n    ${String(e.stack ?? e).split("\n").slice(0, 16).join("\n    ")}`);
  }
}));
await browser.close();
console.log(bad ? `✖ ${bad} 項沒過` : `全部通過，共 ${Object.keys(CASES).length} 項`);
process.exit(bad ? 1 : 0);
