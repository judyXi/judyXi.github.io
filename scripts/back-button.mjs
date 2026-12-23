// 「上一頁」實測：從別人傳的連結進來、點「全部免費工具」、按上一頁、再按下一頁，畫面都要跟著網址走。
// 先 npm run build、node scripts/preview.mjs 4330。需要 Playwright，專案沒有裝，用環境變數指過去：
// PLAYWRIGHT=/路徑/node_modules/playwright/index.mjs node scripts/back-button.mjs
// 三種瀏覽器輪流跑；只跑一種加 firefox，只跑幾項加 --only=賓果。換網址用 SITE=http://127.0.0.1:4330
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { TOOLS } from "../lib/tools.ts";

const pw = await import(pathToFileURL(process.env.PLAYWRIGHT).href);
const SITE = process.env.SITE ?? "http://127.0.0.1:4330";
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "";
const KINDS = ["chromium", "webkit", "firefox"];
const kinds = KINDS.some((k) => process.argv.includes(k)) ? KINDS.filter((k) => process.argv.includes(k)) : KINDS;
const LANES = 3;

/** 朋友真的會傳來的連結。沒列到的工具，用臉書自己加在後面的那一串代替 */
const SHARED = {
  "/bingo": "#c=w7",
  "/long-weekend": "?sale=thsr.cny",
  "/offering-cat": "?r=20-3-1-0-1-x-0",
  "/cat-can": "?c=abc-5-80-0-0",
  "/life-exam": "?p=mwbdsrcdgm&s=80",
  "/relatives": "?r=flip-h1-0-90-1-0",
  "/draw-taiwan": "?r=168-UwUjSiOsKqPePdGhOZEZOVFRNRHJQOKCRMP8S6W6a6d8gBdNkHmLnRnWnbmhddjnhrduYj",
  "/lucky-draw": "#quiz",
};

/** 點頁面上的連結 */
const tap = (sel) => async (p) => {
  await p.locator(sel).first().waitFor({ state: "attached" });
  await p.evaluate((q) => document.querySelector(q).click(), sel);
};
/** 在同一個分頁貼上別人傳的連結 */
const paste = (hash) => (p) => p.evaluate((h) => void (location.href = h), hash);

const cases = [
  ...TOOLS.map((t) => ({ name: `${t.name}：從朋友傳的連結進來`, from: t.href, link: SHARED[t.href] ?? "?fbclid=abc" })),
  // 下面每一項都壞過
  { name: "請假攻略：點「下一波搶票」跳到搶票表", from: "/long-weekend", act: tap('main a[href="#sale"]'), at: "#sale" },
  { name: "AI 派工單：點「填好了，看交辦單」", from: "/ai-brief", act: tap('main a[href="#brief"]'), at: "#brief" },
  { name: "賓果：同一個分頁再貼朋友的卡", from: "/bingo", act: paste("#c=w7"), at: "#c=w7" },
  { name: "賓果：貼了朋友的卡，先退回自己的卡再離開", from: "/bingo", act: async (p) => { await paste("#c=w7")(p); await p.waitForTimeout(400); await p.goBack(); }, at: "" },
  { name: "大字牌：同一個分頁貼到缺字的連結", from: "/big-sign", act: paste("#1aQQQ"), at: "#1aQQQ" },
  { name: "尾牙轉桌抽獎：點「貼名單」", from: "/lucky-draw", act: tap('main a[href="#ld-setup"]'), at: "#ld-setup" },
  { name: "工具總頁：點上面的分類，再去玩一個", from: "/tools", act: tap('main a[href="#fun"]'), at: "#fun", to: "/bingo" },
  { name: "服務頁：點「看哪一種適合我」", from: "/services", act: tap('main a[href="#which"]'), at: "#which" },
  { name: "文章：點目錄", from: "/blog/ai-2", act: tap(".toc-link"), at: null },
  // 網站的程式還沒準備好，紀錄就先被清空：補不回來，要重新載入，不能卡住
  { name: "紀錄被清空了，也要回得來", from: "/power-bank", act: (p) => p.evaluate(() => History.prototype.replaceState.call(history, null, "", location.href)) },
].filter((c) => c.name.includes(ONLY));

/** 現在畫面上是哪一頁：看內容，不看網址。list 是不是工具總頁，只有總頁有 #fun 這一區 */
const look = (p) => p.evaluate(() => ({ title: document.title, list: !!document.querySelector("main #fun"), any: !!document.querySelector("main")?.innerText.trim(), url: location.pathname + location.search + location.hash }));
async function until(fn, what, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) {
    // 換頁途中會讀不到，再試
    if (await fn().catch(() => false)) return;
    if (Date.now() > end) throw new Error(what);
    await new Promise((r) => setTimeout(r, 60));
  }
}

async function check(browser, { from, link = "", act, at, to = "/tools" }) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "zh-TW", timezoneId: "Asia/Taipei" });
  try {
    const p = await c.newPage();
    // 停在有車票要開賣的日子，不然「下一波搶票」不會出現
    await p.clock.setFixedTime(new Date("2026-12-23T10:00:00+08:00"));
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(`${SITE}${from}${link}`, { waitUntil: "domcontentloaded" });
    // 等網站的程式接好，連結才是在頁面裡換頁。整頁重新載入之後也要等
    const wired = async () => {
      await p.waitForFunction(() => [...document.querySelectorAll("header a, nav a")].some((a) => Object.keys(a).some((k) => k.startsWith("__reactProps"))));
      await p.waitForTimeout(400);
    };
    await wired();
    await act?.(p);
    await p.waitForTimeout(300);
    if (typeof at === "string") assert.equal(await p.evaluate(() => location.hash), at, "動作做完，網址不對");
    const tool = await look(p);
    const onTool = async () => { const s = await look(p); return s.any && s.url === tool.url && s.title === tool.title && s.list === tool.list; };
    const onOther = async () => { const s = await look(p); return s.any && s.url === to && s.title !== tool.title && s.list === (to === "/tools"); };
    // 自己寫的 click 一定按得到，不會被別的東西蓋住
    await p.evaluate((h) => { const all = [...document.querySelectorAll(`a[href="${h}"]`)]; (all.find((a) => a.textContent.includes("全部免費工具")) ?? all[0]).click(); }, to);
    await until(onOther, `點了連結，沒有到 ${to}`);
    for (const round of ["第一次", "第二次"]) {
      await wired();
      await p.goBack({ waitUntil: "commit" });
      await until(onTool, `${round}按上一頁，畫面沒有回來`);
      await wired();
      await p.goForward({ waitUntil: "commit" });
      await until(onOther, `${round}按下一頁，沒有到 ${to}`);
    }
    assert.deepEqual(errors, [], "頁面有錯誤");
  } finally {
    await c.close().catch(() => {});
  }
}

let bad = 0;
for (const kind of kinds) {
  // 測試不出聲
  const browser = await pw[kind].launch(kind === "chromium" ? { args: ["--mute-audio"] } : kind === "firefox" ? { firefoxUserPrefs: { "media.volume_scale": "0.0" } } : {});
  const list = [...cases];
  let good = 0;
  await Promise.all(Array.from({ length: LANES }, async () => {
    for (let c; (c = list.shift()); ) {
      try {
        await check(browser, c);
        good++;
      } catch (e) {
        bad++;
        console.log(`✖ ${kind}｜${c.name}\n    ${String(e.message).split("\n")[0]}`);
      }
    }
  }));
  await browser.close();
  console.log(`${kind}：${good}/${cases.length}`);
}
process.exit(bad ? 1 : 0);
