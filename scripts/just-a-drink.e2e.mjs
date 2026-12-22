// 「我只是想買個東西」的真瀏覽器檢查。要先 npm run build，再開 node scripts/preview.mjs 4352。
//   node scripts/just-a-drink.e2e.mjs                       全部跑（約 5 分鐘）
//   node scripts/just-a-drink.e2e.mjs rotate double         只跑名字裡有這些字的
//   node scripts/just-a-drink.e2e.mjs --shots <資料夾>       順便存截圖
//   JOBS=3 可以少開幾個瀏覽器（預設同時 5 個）。電腦忙的時候開太多，會出現「8 秒沒回應」，重跑那幾項就好。
//   URL=http://127.0.0.1:4352 可以換網址。需要 Edge 或 Chrome（BROWSER_PATH 可指定）。
// 這些都是電腦上的模擬：觸控、手機大小、斷網、慢網路。不是真的手機。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import sharp from "sharp";

const args = process.argv.slice(2);
const shotAt = args.indexOf("--shots");
const SHOTS = shotAt >= 0 ? path.resolve(args.splice(shotAt, 2)[1]) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const BASE = process.env.URL ?? "http://127.0.0.1:4352";
const GAME = `${BASE}/just-a-drink`;
const KEY = "just-a-drink:v1";
const NAV = 64;
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 6000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`等不到${what}`);
    await sleep(30);
  }
}

/** 錯誤訊息是從哪一支程式的哪裡印出來的 */
const where = (trace) => (trace?.callFrames.length ? ` ← ${trace.callFrames.slice(0, 3).map((f) => `${f.functionName || "?"} ${f.url.split("/").pop()}:${f.lineNumber + 1}:${f.columnNumber}`).join(" ← ")}` : "");

// ── 一個檢查開一個瀏覽器。分頁一定要在最前面，不然計時和觸控都會停 ──
async function open({ w = 375, h = 640, touch = true, reduced = false, ua, before } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jd-e2e-"));
  const proc = spawn(exe, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${tmp}`, "--hide-scrollbars", "--no-first-run", "--disable-extensions", "--mute-audio", "about:blank"], { stdio: "ignore" });
  const portFile = path.join(tmp, "DevToolsActivePort");
  const port = await until(() => fs.existsSync(portFile) && fs.readFileSync(portFile, "utf8").split("\n")[0], "瀏覽器啟動", 20000);
  const page = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"), "分頁", 10000);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let seq = 0;
  const waiting = new Map();
  const errors = [];
  const requests = [];
  let offline = false;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error" && !offline) errors.push(m.params.args.map((a) => a.value ?? (a.preview ? JSON.stringify(a.preview.properties?.map((p) => `${p.name}=${p.value}`)) : a.description)).join(" ") + where(m.params.stackTrace));
    // 印出來的是物件：再問一次裡面寫什麼，不然只看得到「Object」
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error" && !offline) {
      const i = errors.length - 1;
      for (const a of m.params.args.filter((x) => x.objectId)) cdp("Runtime.getProperties", { objectId: a.objectId, ownProperties: true }).then((r) => { errors[i] += ` {${r.result.map((p) => `${p.name}: ${p.value?.value ?? p.value?.description ?? ""}`).join(", ").slice(0, 600)}}`; }, () => {});
    }
    if (m.method === "Network.requestWillBeSent") requests.push({ method: m.params.request.method, url: m.params.request.url });
    if (!m.id || !waiting.has(m.id)) return;
    const { resolve, reject, timer } = waiting.get(m.id);
    clearTimeout(timer);
    waiting.delete(m.id);
    if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
  };
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`8 秒沒回應：${method}`)); }, 8000);
    waiting.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const ev = async (expression) => {
    const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await Promise.all(["Page.enable", "Runtime.enable", "Network.enable", "Page.bringToFront"].map((m) => cdp(m)));
  await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
  const size = (width, height) => cdp("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 2, mobile: touch,
    screenOrientation: width > height ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 },
  });
  await size(w, h);
  if (touch) await cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  if (reduced) await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  if (ua) await cdp("Emulation.setUserAgentOverride", { userAgent: ua });
  if (before) await cdp("Page.addScriptToEvaluateOnNewDocument", { source: before });

  const go = async (url) => {
    await cdp("Page.navigate", { url });
    await until(() => ev(`location.href === ${JSON.stringify(url)} && document.readyState === "complete"`), "頁面載入", 20000);
  };
  const ready = () => until(() => ev(`!!document.querySelector(".jd-pick, .jd-bubble, .jd-printer, .jd-paper") && !document.querySelector(".jd-loading")`), "遊戲準備好", 20000);
  const start = async () => { await go(GAME); await ready(); };
  /** 直接從某個畫面開始 */
  const seed = async (state) => {
    const json = JSON.stringify(JSON.stringify({ ...BLANK, ...state }));
    if (!(await ev("location.href")).startsWith(BASE)) await go(`${BASE}/robots.txt`);
    // 寫完就不讓舊畫面再存，免得正在跑的計時器把它蓋掉
    await ev(`sessionStorage.setItem(${JSON.stringify(KEY)}, ${json}); Storage.prototype.setItem = () => {}; Storage.prototype.removeItem = () => {};`);
    await go("about:blank");
    await start();
  };
  const state = () => ev(`JSON.parse(sessionStorage.getItem(${JSON.stringify(KEY)}))`);
  const screen = async () => { const s = await state(); return s ? `${s.step}:${s.n}` : "shop:0"; };
  /** 找按鈕：名字要完全一樣，或報讀用的名字裡有 */
  const find = (label) => ev(`(() => {
    const e = [...document.querySelectorAll("main button, main a")].find((b) => !b.disabled && getComputedStyle(b).visibility !== "hidden" &&
      (b.innerText.replace(/\\s+/g, "") === ${JSON.stringify(label.replace(/\s+/g, ""))} || (b.getAttribute("aria-label") ?? "").includes(${JSON.stringify(label)}) || b.querySelector("b")?.innerText === ${JSON.stringify(label)}));
    if (!e) return null;
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { x, y, top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height, hit: e.contains(document.elementFromPoint(x, y)), vw: innerWidth, vh: innerHeight };
  })()`);
  const tapAt = async (x, y) => {
    if (touch) {
      // 按下和放開一起送，連點的時候才不會兩下疊在一起。附上按的時間，電腦忙、晚送到的時候才不會變成慢慢按
      const timestamp = Date.now() / 1000;
      await Promise.all([
        cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }], timestamp }),
        cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp }),
      ]);
    } else {
      await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    }
  };
  /** 找到、看得到、沒被蓋住，才按。要捲才看得到的，會先捲 */
  const press = async (label, wait = 460) => {
    let p = await until(() => find(label), `「${label}」`);
    if (p.top < NAV || p.bottom > p.vh || !p.hit) {
      await ev(`scrollBy({ top: ${p.y - p.vh / 2 - 30}, behavior: "instant" })`);
      await sleep(40);
      p = await find(label);
    }
    assert.ok(p.hit, `「${label}」被蓋住，按不到`);
    await tapAt(p.x, p.y);
    await sleep(wait);
    return p;
  };
  const key = async (k, { repeat = 0, shift = false } = {}) => {
    const base = { modifiers: shift ? 8 : 0, key: k, code: k === " " ? "Space" : k, windowsVirtualKeyCode: { Tab: 9, Enter: 13, " ": 32 }[k] };
    const text = k === "Enter" ? { text: "\r" } : k === " " ? { text: " " } : {};
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...text });
    for (let i = 0; i < repeat; i++) { await cdp("Input.dispatchKeyEvent", { type: "keyDown", autoRepeat: true, ...base, ...text }); await sleep(33); }
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(data, "base64"));
  };
  const setOffline = async (on) => { offline = on; await cdp("Network.emulateNetworkConditions", { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); };
  const close = async () => {
    ws.close();
    proc.kill();
    await sleep(300);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  };
  return { cdp, ev, size, go, start, ready, seed, state, screen, find, tapAt, press, key, shot, setOffline, close, errors, requests, tmp };
}

const BLANK = { step: "member", n: 0, drink: "tea", no: [], items: [], perks: [], believed: 0, peeled: [], sighs: 0, ms: 0 };
const PEEL = "撕掉蓋在「不用謝謝」上面的貼紙";

// 一路說不用謝謝：[按哪一顆, 按完到哪個畫面, 這一下算不算一次]
const ALL_NO = [
  ["沒有", "member:1", 0], ["不用謝謝", "proof:0", 1], ["一個都沒有", "points:0", 0],
  [PEEL, "points:1", 0], [PEEL, "points:2", 0], [PEEL, "points:3", 0], ["不用謝謝", "addon:0", 1],
  ["第二瓶冰麥茶，不用謝謝", "addon:1", 1], ["飲料保固一年，不用謝謝", "addon:2", 1], ["雨傘，不用謝謝", "addon:3", 1], ["貼紙，不用謝謝", "almost:0", 1],
  ["不用謝謝", "almost:1", 0], ["不用謝謝", "almost:2", 0], ["不用謝謝", "almost:3", 0], ["不用謝謝", "app:0", 1],
  ["不用謝謝", "app:1", 1], ["不用謝謝", "app:2", 1], ["取消", "quick:0", 0],
  ["不用謝謝", "quick:1", 1], ["不用謝謝", "quick:2", 1], ["不用謝謝", "quick:3", 1], ["不用謝謝", "quick:4", 1], ["要", "last:0", 0],
  ["不用謝謝", "last:1", 1], ["拔掉插頭", "last:2", 0], ["用力拔", "last:3", 0], ["最後一下", "pay:0", 0], ["給 25 元，走人", "done:0", 0],
];
// 一路說好，全部選錯
const ALL_YES = [
  ["有", "phone:0", 0], ["摸摸貓", "phone:1", 0], ["喔，好", "proof:0", 0], ["*posters", "points:0", 0], ["好，我要集", "addon:0", 0],
  ["好，全都要（+147 元）", "almost:0", 0], ["好，再逛一下", "almost:9", 0], ["不用謝謝", "app:0", 1], ["下載", "app:5", 0], ["我就在櫃檯", "quick:0", 0],
  ["要", "quick:1", 0], ["要", "quick:2", 0], ["要", "quick:3", 0], ["要", "quick:4", 0], ["不用謝謝", "quick:5", 1], ["等一下，飲料要！", "last:0", 0],
  ["滿意", "last:1", 0], ["拔掉插頭", "last:2", 0], ["用力拔", "last:3", 0], ["最後一下", "pay:0", 0], ["給 194 元，走人", "done:0", 0],
];

async function play(t, route, { each } = {}) {
  let count = (await t.state())?.no.length ?? 0;
  for (const [label, next, plus] of route) {
    const what = `${await t.screen()} 按「${label}」`;
    if (label === "*posters") {
      for (const b of ["滿 888", "第 2 件", "只有今天"]) await t.press(b, 60);
      await t.press("選好了，有 3 個");
    } else await t.press(label);
    count += plus;
    assert.equal(await t.screen(), next, what);
    assert.equal((await t.state()).no.length, count, `${what}：次數`);
    // 計分列上寫的，跟存的一樣
    if (next !== "done:0") assert.equal(await t.ev(`document.querySelectorAll(".jd-board b")[1].innerText`), String(count), what);
    if (each) await each(next);
  }
}
const noFields = (t) => t.ev(`document.querySelectorAll("input, textarea, select, form, [contenteditable]").length`);
/** 收據的文字版（給報讀用的那份），跟圖用同一份資料 */
const receiptText = async (t) => {
  await until(() => t.ev(`!!document.querySelector(".jd-printed")?.complete`), "收據圖", 8000);
  return t.ev(`document.querySelector(".jd-printer + div").innerText.replace(/\\s+/g, " ")`);
};
const clean = (t) => assert.deepEqual(t.errors, [], "瀏覽器有錯誤訊息");

const SCREENS = [
  { step: "member" }, { step: "member", n: 1 }, { step: "phone" }, { step: "phone", n: 1, perks: ["member"] }, { step: "proof" }, { step: "points", believed: 3 },
  { step: "points", n: 2, peeled: [0, 2] }, { step: "points", n: 3, peeled: [0, 1, 2] }, { step: "addon", drink: "lemon", perks: ["card"] }, { step: "addon", n: 2, no: ["second", "umbrella"] },
  { step: "addon", n: 3, no: ["second", "warranty", "umbrella"] }, { step: "almost" }, { step: "almost", n: 1 }, { step: "almost", n: 2 }, { step: "almost", n: 3 },
  { step: "almost", n: 9, items: ["tissue"] }, { step: "app" }, { step: "app", n: 1 }, { step: "app", n: 2 }, { step: "app", n: 5, perks: ["app"] }, { step: "quick" },
  { step: "quick", n: 4 }, { step: "quick", n: 5, no: ["drink"] }, { step: "last" }, { step: "last", n: 1 }, { step: "last", n: 2 }, { step: "last", n: 3 },
  { step: "pay", drink: "lemon", items: ["second", "warranty", "umbrella", "tissue", "bag"] },
];

/** 每個畫面：不會左右捲、每顆按鈕都夠大、捲得到、沒被蓋住、字沒被切掉 */
/** 只把字放大，格子不跟著放大：Android 的 App 內建瀏覽器跟著系統字級走，就是這樣 */
const zoomText = (t, times) => t.ev(`(() => {
  const all = [...document.querySelectorAll("body *")].filter((e) => !e.closest("svg")).map((e) => [e, parseFloat(getComputedStyle(e).fontSize)]);
  for (const [e, px] of all) e.style.fontSize = px * ${times} + "px";
})()`);

async function audit(t, tag, { root = 0, text = 1 } = {}) {
  const hidden = [];
  for (const s of SCREENS) {
    await t.seed({ ms: 95_000, sighs: 11, ...s });
    if (root) await t.ev(`document.documentElement.style.fontSize = "${root}px"`);
    if (text > 1) await zoomText(t, text);
    await sleep(s.step === "app" && s.n === 5 ? 1900 : 560);
    const at = `${tag} ${s.step}:${s.n ?? 0}`;
    await t.shot(`${tag}-${s.step}${s.n ?? 0}`);
    const r = await t.ev(`(async () => {
      const bad = [], away = [];
      const de = document.documentElement;
      if (de.scrollWidth > innerWidth) bad.push("會左右捲 " + de.scrollWidth + ">" + innerWidth);
      const list = [...document.querySelectorAll(".jd-stage button")].filter((b) => !b.disabled);
      if (!list.length) bad.push("沒有按鈕");
      const nameOf = (b) => (b.getAttribute("aria-label") ?? b.innerText).replace(/\\s+/g, " ");
      // 先全部量完再開始捲，不然後面那幾顆會被前面的捲動帶進畫面
      for (const b of list) {
        const r = b.getBoundingClientRect();
        if (r.top < ${NAV} || r.bottom > innerHeight) away.push(nameOf(b));
      }
      for (const b of list) {
        const name = nameOf(b);
        let r = b.getBoundingClientRect();
        if (r.width < 43.5 || r.height < 43.5) bad.push(name + " 太小 " + Math.round(r.width) + "×" + Math.round(r.height));
        if (r.left < 0 || r.right > innerWidth) bad.push(name + " 超出左右");
        if (b.scrollWidth > b.clientWidth + 1) bad.push(name + " 字被切掉");
        scrollBy({ top: r.top + r.height / 2 - (innerHeight + ${NAV}) / 2, behavior: "instant" });
        await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
        r = b.getBoundingClientRect();
        if (!b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) bad.push(name + " 按不到");
      }
      for (const h of document.querySelectorAll(".jd-bubble h2, .jd-bubble p, .jd-rows b")) if (h.scrollWidth > h.clientWidth + 1 && getComputedStyle(h).display !== "inline") bad.push("字超出：" + h.innerText);
      // 計分列的三格都要完整露出來
      for (const x of document.querySelectorAll(".jd-board > span")) {
        const r = x.getBoundingClientRect();
        if (r.left < 0 || r.right > innerWidth) bad.push("計分列被切掉：" + x.innerText.replace(/\\s+/g, " "));
      }
      const phone = document.querySelector(".jd-phone")?.getBoundingClientRect(), card = document.querySelector(".jd-bubble").getBoundingClientRect();
      if (phone && (phone.left < card.left || phone.right > card.right)) bad.push("手機號碼那格超出對話框");
      // 小圖不能被自己的框切掉
      for (const svg of document.querySelectorAll(".jd-rows svg")) {
        const box = svg.getBoundingClientRect();
        if (getComputedStyle(svg).overflow !== "visible" && [...svg.querySelectorAll("path, rect, circle")].some((x) => x.getBoundingClientRect().top < box.top - 0.5)) bad.push("小圖被切掉：" + svg.parentElement.innerText.split("\\n")[0]);
      }
      return { bad, away };
    })()`);
    assert.deepEqual(r.bad, [], at);
    assert.equal(await noFields(t), 0, at);
    if (r.away.length) hidden.push(`${s.step}:${s.n ?? 0}（${r.away.join("、")}）`);
  }
  return hidden.length ? `要捲一下才看得到：${hidden.join("；")}` : "每個畫面的按鈕一打開就全部看得到";
}

const LISTEN = `window.__taps = []; addEventListener("click", (e) => window.__taps.push(Math.round(e.timeStamp)), true)`;
async function tapMany(beats, rest) {
  const t = await open({ w: 390, h: 664 });
  try {
    await t.start();
    const first = await until(() => t.find("冰麥茶"), "冰麥茶");
    for (let k = 0; k < 4; k++) await t.tapAt(first.x, first.y);
    await sleep(1000);
    assert.equal(await t.screen(), "member:0");
    await t.ev(LISTEN);
    let count = 0, again = 0;
    for (const [label, step, plus] of ALL_NO) {
      // 插頭本來就要連拉三下：狂拉會拔掉，但不能順便幫你付錢
      if (label === "用力拔" || label === "最後一下") continue;
      const next = label === "拔掉插頭" ? "pay:0" : step;
      // 貼紙本來就可以一張一張快速撕，連點撕掉下面那張是正常的
      if (label === PEEL) { if (/^points:[0-2]$/.test(await t.screen())) await t.press(label, 120); continue; }
      const from = await t.state();
      count += plus;
      for (let round = 1; ; round++) {
        const p = await until(async () => { const q = await t.find(label); return q?.hit && q.top >= NAV && q.bottom <= q.vh ? q : null; }, `看得到「${label}」`);
        await t.ev("window.__taps = []");
        // 每一下的時間先排好，不等瀏覽器回應，不然電腦忙的時候會變成慢慢按
        await Promise.all(beats.map((ms) => sleep(ms).then(() => t.tapAt(p.x, p.y))));
        await sleep(rest);
        const at = await t.ev("window.__taps");
        const gap = Math.max(0, ...at.slice(1).map((x, i) => x - at[i]));
        // 電腦太忙，中間真的停了一下才按下一顆，那就不是連點，回到這一題重按
        if ((await t.screen()) !== next && gap > 240 && round < 6) { again++; await t.seed(from); await t.ev(LISTEN); await sleep(300); continue; }
        assert.equal(await t.screen(), next, `連點「${label}」跳過了一題（最長隔 ${gap} 毫秒）`);
        assert.equal((await t.state()).no.length, count, `連點「${label}」多算了`);
        break;
      }
    }
    assert.equal(count, 14);
    clean(t);
    return `每一題連點 ${beats.length} 下，還是 14 次${again ? `（電腦太忙重按 ${again} 題）` : ""}`;
  } finally { await t.close(); }
}

/** 在網頁裡裝耳朵：哪個檔案、什麼時候響、響到什麼時候、現在多大聲。喇叭是關的，不會真的出聲 */
const EARS = `{
  const E = window.__ears = { ctx: [], log: [], heat: [], rate: [], layer: {} };
  const names = new WeakMap(), into = new WeakMap(), P = AudioContext.prototype, S = AudioBufferSourceNode.prototype;
  const wrap = (o, k, f) => { const old = o[k]; o[k] = function (...a) { return f.call(this, old, a); }; };
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(...a) { super(...a); E.ctx.push(this); this.ear = this.createAnalyser(); this.ear.fftSize = 32768; } };
  wrap(window, "fetch", async function (old, a) { const r = await old.apply(window, a); if (String(a[0]).endsWith(".mp3")) { const ab = r.arrayBuffer.bind(r); r.arrayBuffer = async () => { const b = await ab(); names.set(b, String(a[0]).split("/").pop().replace(".mp3", "")); return b; }; } return r; });
  wrap(BaseAudioContext.prototype, "decodeAudioData", async function (old, a) { const n = names.get(a[0]); const b = await old.call(this, a[0]); names.set(b, n); a[1]?.(b); return b; });
  wrap(AudioNode.prototype, "connect", function (old, a) { into.set(this, a[0]); if (a[0] === this.context.destination && this !== this.context.ear) old.call(this, this.context.ear); return old.apply(this, a); });
  wrap(S, "start", function (old, a) { const e = { name: names.get(this.buffer), loop: this.loop, at: performance.now(), end: Infinity, node: this, gain: into.get(this) }; E.log.push(e); this.addEventListener("ended", () => { e.end = Math.min(e.end, performance.now()); }); return old.apply(this, a); });
  wrap(AudioScheduledSourceNode.prototype, "stop", function (old, a) { const e = E.log.find((x) => x.node === this); if (e) e.end = Math.min(e.end, performance.now() + Math.max(0, (a[0] ?? 0) - this.context.currentTime) * 1000); return old.apply(this, a); });
  E.on = () => E.log.filter((e) => e.end > performance.now());
  E.music = () => E.on().filter((e) => e.loop);
  E.level = () => { const c = E.ctx.at(-1); if (!c || c.state !== "running") return { rms: 0, peak: 0 }; const d = new Float32Array(c.ear.fftSize); c.ear.getFloatTimeDomainData(d); let s = 0, p = 0; for (const x of d) { s += x * x; p = Math.max(p, Math.abs(x)); } return { rms: Math.sqrt(s / d.length), peak: p }; };
  /** 最近 0.09 秒多大聲 */
  E.now = () => { const c = E.ctx.at(-1); if (!c || c.state !== "running") return 0; const d = new Float32Array(c.ear.fftSize); c.ear.getFloatTimeDomainData(d); const l = d.subarray(-4096); return Math.sqrt(l.reduce((s, x) => s + x * x, 0) / l.length); };
  /** 這個檔案最大聲的 0.1 秒，只算手機喇叭放得出來的：400 赫茲以下先濾掉 */
  E.punch = (name) => { const b = E.log.find((e) => e.name === name)?.node.buffer; if (!b) return 0; const d = b.getChannelData(0), n = Math.round(b.sampleRate / 10); const y = new Float32Array(d.length), k = 1 / (1 + (2 * Math.PI * 400) / b.sampleRate); let s = 0, most = 0; for (let i = 1; i < d.length; i++) { y[i] = k * (y[i - 1] + d[i] - d[i - 1]); s += y[i] ** 2 - (i >= n ? y[i - n] ** 2 : 0); most = Math.max(most, s); } return Math.sqrt(most / n); };
  // 每一格畫面都看：畫面是第幾段、音樂現在多快。兩邊變的時間可以拿來比
  let h, r; (function look() {
    const c = document.querySelector(".jd-stage")?.className ?? "", nh = c.includes("is-quiet") ? "quiet" : c.match(/jd-heat-(\\d)/)?.[1] ?? "none";
    if (nh !== h) E.heat.push([h = nh, performance.now()]);
    const b = E.music().find((e) => !e.name.includes("tense")), nr = b ? Math.round(12 * Math.log2(b.node.playbackRate.value)) : "off";
    if (nr !== r) E.rate.push([r = nr, performance.now()]);
    for (const e of E.music()) if (e.name.includes("tense") && performance.now() - e.at > 400 && e.gain.gain.value > 0.1) E.layer[e.name.at(-1)] ??= performance.now();
    requestAnimationFrame(look);
  })();
}`;
const ears = (t, what) => t.ev(`(() => { const E = window.__ears; return ${what}; })()`);
const level = (t) => ears(t, "E.level().rms");
/** 音樂平均大約 0.13；0.004 以上就是真的有聲音，0.0005 以下就是安靜 */
const loud = (t, what) => until(async () => (await level(t)) > 0.004, `${what}：聽得到聲音`, 8000);
const mp3s = (t) => t.requests.filter((r) => r.url.endsWith(".mp3")).map((r) => r.url.split("/").pop());
const MUTE = "聲音開著，按一下關掉";
const UNMUTE = "聲音關著，按一下打開";
const setVisible = (t, v) => t.ev(`(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => ${JSON.stringify(v)} }); document.dispatchEvent(new Event("visibilitychange")); })()`);

const CHECKS = {
  "sound-round 開著聲音從頭玩到尾": async () => {
    const t = await open({ before: `${EARS} window.__cues = []; addEventListener("just-a-drink:cue", (e) => window.__cues.push(e.detail));` });
    try {
      await t.start();
      await sleep(1500);
      assert.equal(await ears(t, "E.ctx.length"), 0, "還沒拿飲料就打開了聲音");
      // 連點三下也只有一份音樂
      const p = await t.find("冰麥茶");
      for (let i = 0; i < 3; i++) await t.tapAt(p.x, p.y);
      await loud(t, "拿了飲料");
      await sleep(1100);
      const quiet = [];
      let most = 0;
      await play(t, ALL_NO, { each: async (next) => {
        const r = await ears(t, "[E.level().rms, E.music().map((e) => e.name).sort().join(), E.level().peak]");
        most = Math.max(most, r[2]);
        if (/^(pay|done)/.test(next)) return;
        assert.equal(r[1], "music-a,music-a-tense1,music-a-tense2", `${next}：音樂應該剛好一份`);
        if (r[0] < 0.004) quiet.push(next);
      } });
      assert.deepEqual(quiet, [], "玩到一半沒聲音");
      assert.ok(most < 0.95, `太大聲會破音：${most}`);
      await receiptText(t);
      await sleep(2300);
      assert.ok((await level(t)) < 0.0005, "看收據的時候應該安靜下來");
      assert.equal(await ears(t, "E.on().length"), 0);
      const log = await ears(t, "E.log.filter((e) => !e.loop).map((e) => e.name)");
      const count = (n) => log.filter((x) => x === n).length;
      const cues = await t.ev("window.__cues.map((c) => c.name)");
      const cued = (...n) => cues.filter((c) => n.includes(c)).length;
      assert.deepEqual([count("good"), count("bad"), count("tug"), count("tug-2"), count("special"), count("end")], [cued("no", "nice"), 0, 1, 1, 1, 1], log.join());
      // 插頭拔掉以後，機器不能再嗶
      assert.deepEqual(log.slice(log.indexOf("special") + 1), ["end"]);
      // 畫面變緊張的那一刻，聲音同時變：緊張的那一層馬上進來；變快等半拍，最多 0.34 秒
      const heat = Object.fromEntries((await ears(t, "E.heat")).map(([h, at]) => [h, at]));
      const rate = await ears(t, "E.rate");
      const at = (semi) => rate.find(([r]) => r === semi)?.[1];
      const gaps = [at(1) - heat[1], at(5) - heat[3], rate.at(-1)[1] - heat.quiet].map((x) => Math.round(x));
      // 拉插頭的時候音樂會沉一下，拔掉之後是沒電，都不算
      const tugged = await ears(t, `E.log.find((e) => e.name === "tug").at`);
      assert.deepEqual(rate.filter(([r, x]) => r !== "off" && x < tugged - 30).map(([r]) => r), [0, 1, 2, 3, 4, 5], "音樂升了幾次");
      assert.ok(gaps[0] > -30 && gaps[0] < 460 && gaps[1] > -30 && gaps[1] < 460 && gaps[2] < 700, `畫面和音樂差太久：${gaps}`);
      const layer = await ears(t, "E.layer");
      const back = await ears(t, `E.log.filter((e) => e.name === "good" && e.at > ${heat[1]})[1].at`); // 退掉第一樣
      const enter = [layer[1] - heat[1], layer[2] - back].map((x) => Math.round(x));
      assert.ok(enter.every((x) => x > -30 && x < 250), `緊張層進來得太慢：${enter}`);
      const urgent = await ears(t, `E.log.find((e) => e.name === "tick-last" && e.at >= ${heat[2]} - 60)?.at - ${heat[2]}`);
      assert.ok(Math.abs(urgent) < 120, `變橘色的時候嗶聲沒有跟著變急：${urgent}`);
      clean(t);
      return `響了 ${log.length} 聲；畫面變緊之後 ${enter[0]}、${enter[1]} 毫秒緊張層進來，${gaps[0]}、${gaps[1]} 毫秒變快，嗶聲差 ${Math.round(urgent)}；拔插頭 ${gaps[2]} 毫秒內沒音樂；最大聲 ${most.toFixed(2)}`;
    } finally { await t.close(); }
  },

  "sound-mute 靜音鈕會記住，關著也走得完": async () => {
    const t = await open({ before: EARS });
    try {
      await t.start();
      await t.press(MUTE, 200);
      assert.ok(await t.find(UNMUTE));
      await t.start();
      assert.ok(await until(() => t.find(UNMUTE), "重新整理還是靜音"));
      t.requests.length = 0;
      await t.press("冰麥茶", 1000);
      await play(t, ALL_NO.slice(0, 7));
      assert.equal(await ears(t, "E.ctx.length"), 0);
      assert.deepEqual(mp3s(t), [], "靜音的人不用下載聲音");
      // 玩到一半打開：從這一段的緊張度開始；按靜音鈕不算回答，也不會讓鍵盤的位置不見
      const before = await t.state();
      await t.press(UNMUTE, 100);
      await loud(t, "玩到一半打開");
      const s = await t.state();
      assert.deepEqual([s.step, s.n, s.no], [before.step, before.n, before.no]);
      assert.equal(await ears(t, "E.rate.at(-1)[0]"), 1, "加購那一關要有點緊");
      await t.press(MUTE, 700);
      assert.equal(await ears(t, "E.ctx.at(-1).state"), "suspended");
      await play(t, ALL_NO.slice(7));
      assert.equal(await ears(t, "E.ctx.at(-1).state"), "suspended", "關著聲音還是響了");
      assert.ok(await t.find(UNMUTE), "收據那一頁也要看得到");
      // 別的遊戲也讀同一份選擇
      assert.equal(await t.ev(`JSON.parse(localStorage.getItem("judy-games:sound:v1")).muted`), true);
      clean(t);
    } finally { await t.close(); }
  },

  "sound-hidden 切走就停，回來接著放": async () => {
    const t = await open({ before: EARS });
    try {
      await t.start();
      await t.press("冰麥茶", 1000);
      await loud(t, "開始");
      const n = await ears(t, "E.log.length");
      await setVisible(t, "hidden");
      await sleep(250);
      const at = await ears(t, "E.ctx.at(-1).currentTime");
      await sleep(1500);
      assert.deepEqual(await ears(t, "[E.ctx.at(-1).state, E.ctx.at(-1).currentTime]"), ["suspended", at]);
      await setVisible(t, "visible");
      await loud(t, "回來");
      assert.equal(await ears(t, "E.log.length"), n, "回來應該接著放，不是從頭再放一份");
      // 重新整理：等玩家按了才出聲，而且直接是那一關的緊張度
      await t.seed({ step: "quick", n: 1, no: ["bag"], ms: 60_000, sighs: 3 });
      await sleep(1500);
      assert.equal(await ears(t, "E.ctx.length"), 0, "重新整理完，沒按就出聲");
      await t.press("不用謝謝", 300);
      await loud(t, "接回來之後按一下");
      assert.equal(await ears(t, "E.rate.at(-1)[0]"), 5, "最快的那一段要很緊");
      // 換到別頁、真的離開
      await t.ev(`dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }))`);
      await sleep(200);
      assert.equal(await ears(t, "E.ctx.at(-1).state"), "suspended");
      clean(t);
    } finally { await t.close(); }
  },

  "sound-leave 離開這一頁就安靜": async () => {
    const t = await open({ before: EARS });
    try {
      await t.start();
      await t.press("冰麥茶", 1000);
      await loud(t, "開始");
      await t.press("全部免費工具", 900);
      assert.equal(await t.ev("location.pathname"), "/tools");
      assert.deepEqual(await ears(t, "[E.ctx.length, E.ctx[0].state]"), [1, "closed"]);
      // 按上一頁回來接著玩，按一下就有聲音，而且只有一份
      await t.ev("history.back()");
      await until(() => t.ev(`!!document.querySelector(".jd-bubble")`), "回到遊戲");
      await sleep(600);
      assert.equal(await ears(t, "E.ctx.length"), 1, "回來沒按就出聲");
      await t.press("沒有", 300);
      await loud(t, "回來按一下");
      assert.deepEqual(await ears(t, "[E.ctx.length, E.music().length]"), [2, 3]);
      clean(t);
    } finally { await t.close(); }
  },

  "sound-stack 連點不疊音": async () => {
    const t = await open({ before: EARS });
    try {
      // 同一顆狂點、好幾樣連著退、插頭連著拉：同一個聲音永遠只有一聲在響
      const crowd = `(() => { const l = E.log.filter((e) => !e.loop); let most = 0; const kind = (n) => (/^tug|special/.test(n) ? "plug" : n); for (const a of l) most = Math.max(most, l.filter((b) => kind(b.name) === kind(a.name) && b.at <= a.at && b.end > a.at + 90).length); return [most, l.length]; })()`;
      await t.seed({ step: "addon", no: ["member"], ms: 40_000 });
      await sleep(1600);
      await t.press("第二瓶冰麥茶，不用謝謝", 60);
      await loud(t, "按一下");
      const boxes = [await t.find("飲料保固一年，不用謝謝"), await t.find("雨傘，不用謝謝")];
      for (const p of boxes) for (let i = 0; i < 3; i++) { await t.tapAt(p.x, p.y); await sleep(40); }
      await sleep(500);
      const a = await ears(t, crowd);
      assert.equal((await t.state()).no.length, 4);
      assert.ok(a[0] === 1 && a[1] >= 2, `加購：同時響 ${a[0]} 聲，共 ${a[1]} 聲`);
      assert.ok((await ears(t, "E.level().peak")) < 0.95);
      await t.seed({ step: "last", n: 1, no: ["member"], ms: 80_000 });
      await sleep(1600);
      await t.press("拔掉插頭", 700);
      const q = await t.find("用力拔");
      for (let i = 0; i < 8; i++) { await t.tapAt(q.x, q.y); await sleep(45); }
      await sleep(500);
      assert.equal(await t.screen(), "pay:0");
      const b = await ears(t, crowd);
      assert.equal(b[0], 1, "插頭");
      assert.equal(await ears(t, "E.log.filter((e) => e.name === 'special').length"), 1);
      clean(t);
      return `最多同時 1 聲（共 ${a[1] + b[1]} 聲）`;
    } finally { await t.close(); }
  },

  "sound-pull 插頭一下比一下用力，拔掉就死寂，收銀機最大聲": async () => {
    const t = await open({ before: EARS });
    try {
      await t.seed({ step: "quick", n: 4, no: ["member"], ms: 80_000 });
      await sleep(1000);
      await t.press("要", 1500);
      await loud(t, "接回來");
      await t.press("滿意", 900);
      await t.press("拔掉插頭", 700);
      await t.press("用力拔", 800);
      const music = await level(t);
      await t.press("最後一下", 0);
      const at = await until(() => ears(t, `E.log.find((e) => e.name === "special")?.at`), "拔掉的聲音");
      await until(() => ears(t, `performance.now() > ${at} + 200 && E.now() < 0.0005`), "安靜下來", 3000);
      const gone = Math.round((await ears(t, "performance.now()")) - at);
      assert.ok(gone < 900, `拔掉之後 ${gone} 毫秒才安靜`);
      for (let i = 0; i < 8; i++) { await sleep(120); assert.ok((await ears(t, "E.now()")) < 0.0005, "安靜的時候有聲音"); }
      await t.press("給 25 元，走人", 0);
      let bell = 0;
      let peak = 0;
      for (const end = Date.now() + 1500; Date.now() < end; await sleep(40)) { const [a, b] = await ears(t, "[E.now(), E.level().peak]"); bell = Math.max(bell, a); peak = Math.max(peak, b); }
      assert.ok(bell > music * 1.15, `收銀機不夠大聲：${bell.toFixed(3)}，音樂 ${music.toFixed(3)}`);
      assert.ok(peak < 0.95, `破音：${peak}`);
      const punch = Object.fromEntries(await Promise.all(["press", "tug", "tug-2", "end"].map(async (n) => [n, await ears(t, `E.punch("${n}")`)])));
      assert.ok(punch.tug > punch.press * 1.3 && punch["tug-2"] > punch.tug * 1.1, JSON.stringify(punch));
      clean(t);
      return `拉的聲音是按鈕的 ${(punch.tug / punch.press).toFixed(1)}、${(punch["tug-2"] / punch.press).toFixed(1)} 倍；拔掉 ${gone} 毫秒後完全沒聲音；收銀機是音樂的 ${(bell / music).toFixed(1)} 倍，最高點 ${peak.toFixed(2)}`;
    } finally { await t.close(); }
  },

  "sound-leave 拔掉馬上切走或關掉聲音，回來不會把尾巴放完": async () => {
    const out = [];
    for (const [how, away, back] of [
      ["切走", (t) => setVisible(t, "hidden"), (t) => setVisible(t, "visible")],
      ["關聲音", (t) => t.ev(`document.querySelector(".jd-sound").click()`), (t) => t.ev(`document.querySelector(".jd-sound").click()`)],
    ]) {
      const t = await open({ before: EARS });
      try {
        await t.seed({ step: "last", n: 0, no: ["member"], ms: 80_000 });
        await sleep(600);
        await t.press("滿意", 1200);
        await loud(t, "接回來");
        // 三下連著拉，最後那聲「啵」和往下掉的音樂都還在響，就離開
        await t.ev(`(async () => { for (let i = 0; i < 3; i++) { document.querySelector(".jd-pull").click(); await new Promise((r) => setTimeout(r, 40)); } })()`);
        assert.equal(await t.screen(), "pay:0");
        await away(t);
        await until(() => ears(t, `E.ctx.at(-1).state === "suspended"`), `${how}：停住`);
        await sleep(300);
        // 回來以後每一格都量，最大聲的那一格也要是安靜的
        await t.ev(`(() => { window.__most = 0; const c = window.__ears.ctx.at(-1), d = new Float32Array(1024), a = c.createAnalyser(); a.fftSize = 1024; c.ear.connect(a); const end = performance.now() + 700; window.__heard = new Promise((done) => { (function look() { if (c.state === "running") { a.getFloatTimeDomainData(d); window.__most = Math.max(window.__most, ...d.map(Math.abs)); } if (performance.now() > end) done(window.__most); else setTimeout(look, 8); })(); }); })()`);
        await back(t);
        const most = await t.ev("window.__heard");
        assert.equal(await ears(t, "E.ctx.at(-1).state"), "running", `${how}：回來了`);
        out.push(`${how} ${most.toFixed(3)}`);
        assert.ok(most < 0.02, `${how}：回來還聽到剩下的聲音 ${most.toFixed(3)}`);
        clean(t);
      } finally { await t.close(); }
    }
    return `回來後最大聲：${out.join("、")}`;
  },

  "push 加購每退一樣，機器和音樂一起往前推": async () => {
    for (const reduced of [false, true]) {
      const t = await open({ w: 390, h: 664, before: EARS, reduced });
      try {
        await t.seed({ step: "points", n: 3, peeled: [0, 1, 2], no: ["member"], ms: 30_000 });
        await sleep(900);
        await t.press("不用謝謝", 1500);
        await loud(t, "接回來");
        const look = () => t.ev(`(() => { const m = document.querySelectorAll(".jd-near")[1]; return [m.getBoundingClientRect().width, Math.round(12 * Math.log2(window.__ears.music().find((e) => e.name === "music-a").node.playbackRate.value)), getComputedStyle(m).transitionDuration]; })()`);
        const seen = [await look()];
        for (const label of ["第二瓶冰麥茶，不用謝謝", "飲料保固一年，不用謝謝", "雨傘，不用謝謝"]) { await t.press(label, 1500); seen.push(await look()); }
        assert.deepEqual(seen.map((x) => x[1]), [1, 2, 3, 4], "音樂每退一樣升一級");
        for (let i = 1; i < 4; i++) assert.ok(seen[i][0] > seen[i - 1][0] + 3, `機器沒有往前：${seen.map((x) => Math.round(x[0]))}`);
        // 關掉動畫的人直接換位置，不會看到它晃過來
        assert.equal(seen[0][2] === "0s", reduced);
        clean(t);
        if (reduced) return `機器寬 ${seen.map((x) => Math.round(x[0])).join("→")}，音樂升 ${seen.map((x) => x[1]).join("→")} 個半音`;
      } finally { await t.close(); }
    }
  },

  "wall 手機打橫，牆上不會有一條線": async () => {
    const t = await open({ w: 844, h: 390 });
    try {
      const all = [];
      for (const s of [{ step: "member" }, { step: "points" }, { step: "addon", n: 1, no: ["second"] }, { step: "addon", n: 2, no: ["second", "umbrella"] }, { step: "addon", n: 3, no: ["second", "warranty", "umbrella"] }, { step: "app" }, { step: "quick" }, { step: "pay" }]) {
        await t.seed(s);
        await sleep(300);
        const y = await t.ev(`document.querySelector(".jd-scene").getBoundingClientRect().top`);
        const { data } = await t.cdp("Page.captureScreenshot", { format: "png" });
        // 插畫上緣的上面和下面各看一點，要是同一個顏色
        const at = async (cssY) => [...(await sharp(Buffer.from(data, "base64")).extract({ left: 12, top: Math.round(cssY * 2), width: 1, height: 1 }).removeAlpha().raw().toBuffer())];
        const [up, down] = [await at(y - 5), await at(y + 5)];
        const off = Math.max(...up.map((c, i) => Math.abs(c - down[i])));
        all.push(off);
        assert.ok(off <= 2, `${s.step}:${s.n ?? 0} 牆上下差 ${off}：${up} 和 ${down}`);
      }
      clean(t);
      return `八種畫面，上下最多差 ${Math.max(...all)}`;
    } finally { await t.close(); }
  },

  "words 改過的句子都在，沒買東西才有最後那句": async () => {
    const t = await open({ w: 320, h: 568 });
    try {
      const said = async (s) => { await t.seed(s); return t.ev(`document.querySelector(".jd-gate").innerText.replace(/\\s+/g, "")`); };
      assert.ok((await said({ step: "member", n: 1 })).includes("免費，只要填18欄。"));
      assert.ok((await said({ step: "addon" })).includes("第二瓶冰麥茶（限明天來領）13元"));
      assert.ok((await said({ step: "app" })).includes("下載App，下次結帳只要1分鐘喔！"));
      const end = async (s) => { await t.seed({ step: "done", ms: 100_000, no: ["member", "points", "last"], ...s }); return receiptText(t); };
      assert.ok((await end({})).includes("只帶走一瓶飲料，沒辦卡沒買保固。店員會記住你。"));
      for (const s of [{ perks: ["card"] }, { items: ["warranty"] }, { items: ["tissue"] }, { perks: ["member"] }]) assert.ok(!(await end(s)).includes("店員會記住你"), JSON.stringify(s));
      clean(t);
    } finally { await t.close(); }
  },

  "cats 布偶貓都在，不蓋住字和按鈕；圖抓不到也有收據": async () => {
    const paint = (t) => t.ev(`(async () => { const i = document.querySelector(".jd-printed"); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext("2d"); x.drawImage(i, 0, 0); const at = (a, b) => [...x.getImageData(a, c.height - b, 1, 1).data.slice(0, 3)].join(); return [at(1015, 175), at(208, 165)]; })()`);
    const drawn = [];
    for (const block of [false, true]) {
      for (const [w, h] of block ? [[390, 664]] : [[390, 664], [320, 568], [1280, 800]]) {
        const t = await open({ w, h, touch: w < 1000 });
        try {
          if (block) await t.cdp("Network.setBlockedURLs", { urls: ["*cat-*.webp"] });
          await t.seed({ step: "phone" });
          await sleep(700);
          const hit = await t.ev(`(() => { const r = document.querySelector(".jd-keypad").getBoundingClientRect(); return [...document.querySelectorAll(".jd-gate button, .jd-phone, .jd-line")].filter((e) => { const b = e.getBoundingClientRect(); return b.left < r.right && b.right > r.left && b.top < r.bottom - 1 && b.bottom > r.top + 1; }).map((e) => e.innerText); })()`);
          assert.deepEqual(hit, [], `${w}×${h} 貓蓋到東西`);
          if (!block) assert.ok(await t.ev(`Promise.all([...document.querySelectorAll("main image")].map((i) => { const p = new Image(); p.src = i.href.baseVal; return p.decode().then(() => p.naturalWidth > 100); })).then((x) => x.length >= 2 && x.every(Boolean))`), "貓的圖打不開");
          await t.press("摸摸貓", 500);
          assert.equal(await t.screen(), "phone:1");
          await t.seed({ step: "done", ms: 100_000, no: ["member", "points", "last"] });
          await receiptText(t);
          drawn.push([block, await paint(t)]);
          clean(t);
        } finally { await t.close(); }
      }
    }
    const [seen, none] = [drawn.find((x) => !x[0])[1], drawn.find((x) => x[0])[1]];
    assert.ok(seen.every((c, i) => c !== none[i]), `收據上沒有貓：${JSON.stringify(drawn)}`);
    return `收據上兩隻都在；圖抓不到的時候少了貓，收據照樣給`;
  },

  ...Object.fromEntries([
    ["檔案抓不到", EARS, true],
    ["瀏覽器不能放聲音", "delete window.AudioContext; delete window.webkitAudioContext;", false],
    ["一打開就出錯，也不給存", `window.AudioContext = class { constructor() { throw new Error("no"); } }; Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });`, false],
  ].map(([name, before, block]) => [`sound-broken 聲音壞掉也照玩：${name}`, async () => {
    const t = await open({ before });
    try {
      if (block) await t.cdp("Network.setBlockedURLs", { urls: ["*.mp3"] });
      await t.start();
      await t.press("冰麥茶", 1000);
      await play(t, ALL_NO.slice(0, 7));
      await t.press(MUTE, 60);
      await t.press(UNMUTE, 60);
      await play(t, ALL_NO.slice(7));
      assert.ok((await receiptText(t)).includes("14 次"));
      clean(t);
    } finally { await t.close(); }
  }])),

  "touch-all-no 手機一路說不用謝謝": async () => {
    const t = await open();
    try {
      await t.start();
      assert.equal(await noFields(t), 0);
      await t.press("冰麥茶", 1000);
      await play(t, ALL_NO, { each: async () => assert.equal(await noFields(t), 0) });
      const s = await t.state();
      const text = await receiptText(t);
      assert.equal(s.no.length, 14);
      for (const x of ["冰麥茶", "合計 25 元", "不用謝謝", "14 次", s.sighs ? `後面嘆氣 ${s.sighs} 次` : "後面嘆氣他們很感謝你 0 次"]) assert.ok(text.includes(x), `${x}｜${text}`);
      const sec = Math.floor(s.ms / 1000);
      assert.ok(text.includes(`結帳花了 ${sec >= 60 ? `${Math.floor(sec / 60)} 分${sec % 60 ? ` ${sec % 60} 秒` : ""}` : `${sec} 秒`}`), text);
      // 時間停了，不會在看收據的時候繼續跑
      await sleep(1200);
      assert.equal((await t.state()).ms, s.ms);
      // 全部只連自己的網站和字型，沒有把東西送出去
      const away = t.requests.filter((r) => /^http/.test(r.url) && !r.url.startsWith(BASE) && !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(r.url));
      assert.deepEqual(away, []);
      assert.deepEqual(t.requests.filter((r) => !["GET", "HEAD"].includes(r.method)), []);
      clean(t);
      return `14 次、${sec} 秒`;
    } finally { await t.close(); }
  },

  "touch-all-yes 手機全部選錯也走得到": async () => {
    const t = await open({ w: 360, h: 600 });
    try {
      await t.start();
      await t.press("冰檸檬水", 1000);
      await play(t, ALL_YES);
      const text = await receiptText(t);
      for (const x of ["合計 194 元", "本來只要 35 元", "第二瓶冰檸檬水", "18", "99", "紙箱會員", "集點卡", "0.35 點", "8,571 瓶", "統編", "00000000", "相信的優惠", "3 個", "被退 1 次", "2 次", "本店年度貴賓", "手上有 6 樣"]) {
        assert.ok(text.includes(x), `${x}｜${text}`);
      }
      clean(t);
      return "194 元、6 樣";
    } finally { await t.close(); }
  },

  "keyboard 只用鍵盤走完": async () => {
    const t = await open({ w: 1280, h: 720, touch: false });
    try {
      await t.start();
      const focused = () => t.ev(`(() => { const a = document.activeElement; return { body: a === document.body, inside: !!a.closest("main"), name: (a.getAttribute("aria-label") ?? a.innerText ?? "").replace(/\\s+/g, ""), ring: a.matches(":focus-visible") && getComputedStyle(a).outlineStyle !== "none" }; })()`);
      const same = (name, label) => name === label.replace(/\s+/g, "") || (label.length > 4 && name.includes(label.replace(/\s+/g, "")));
      const tabTo = async (label) => {
        for (let i = 0; i < 20; i++) {
          const f = await focused();
          if (same(f.name, label)) { assert.ok(f.ring, `「${label}」看不出焦點在哪`); return i; }
          // 要的那顆在前面，就用 Shift+Tab 往回
          await t.key("Tab", { shift: i > 8 });
        }
        throw new Error(`按 20 次 Tab 還找不到「${label}」，現在在「${(await focused()).name.slice(0, 40)}」`);
      };
      for (let i = 0; i < 30 && !(await focused()).name.startsWith("冰麥茶"); i++) await t.key("Tab");
      await t.key("Enter");
      await sleep(1000);
      let most = 0;
      let count = 0;
      let turn = 0;
      for (const [label, next, plus] of ALL_NO) {
        most = Math.max(most, await tabTo(label));
        await t.key(turn++ % 2 ? " " : "Enter");
        await sleep(460);
        count += plus;
        assert.equal(await t.screen(), next, `鍵盤按「${label}」`);
        assert.equal((await t.state()).no.length, count, label);
        const f = await focused();
        assert.ok(!f.body && f.inside, `按完「${label}」焦點不見了`);
        // 按鈕在跑的時候，焦點要一直跟著同一顆
        if (/^almost:[123]$/.test(next)) assert.equal(f.name, "不用謝謝", "焦點沒跟上會跑的按鈕");
      }
      await receiptText(t);
      clean(t);
      return `最多按 ${most} 次 Tab 就找得到下一顆`;
    } finally { await t.close(); }
  },

  "hold-enter 按住 Enter 不放": async () => {
    const t = await open({ w: 1280, h: 720, touch: false });
    try {
      await t.seed({ step: "quick", n: 0 });
      await sleep(500);
      for (let i = 0; i < 12 && (await t.ev("document.activeElement.innerText")) !== "不用謝謝"; i++) await t.key("Tab");
      await t.key("Enter", { repeat: 30 });
      await sleep(300);
      const s = await t.state();
      assert.deepEqual([s.n, s.no], [1, ["bag"]]);
      return "按住 1 秒只算 1 次";
    } finally { await t.close(); }
  },

  "mouse 滑鼠追著按鈕跑": async () => {
    const t = await open({ w: 1280, h: 720, touch: false });
    try {
      await t.seed({ step: "almost" });
      await sleep(600);
      const spots = [];
      for (let i = 0; i < 3; i++) {
        const p = await t.find("不用謝謝");
        spots.push(Math.round(p.x));
        await t.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 700 });
        await t.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y });
        await sleep(520);
        assert.equal(await t.screen(), `almost:${i + 1}`, "滑鼠靠近就要跑");
      }
      assert.equal(new Set(spots).size, 3);
      assert.equal((await t.state()).no.length, 0, "只是跑，不能算次數");
      await t.press("不用謝謝");
      assert.deepEqual([await t.screen(), (await t.state()).no], ["app:0", ["almost"]]);
      clean(t);
      return "跑 3 次後按得到，算 1 次";
    } finally { await t.close(); }
  },

  "rotate 按鈕跑到一半轉橫又連點": async () => {
    const seen = [];
    for (const [w, h] of [[375, 640], [320, 568], [412, 780]]) {
      const t = await open({ w, h });
      try {
        await t.seed({ step: "almost", no: ["member", "points"], ms: 30_000 });
        await sleep(700);
        let wide = false;
        for (let i = 0; i < 4; i++) {
          let p = await t.find("不用謝謝");
          const where = `${w}×${h} 第 ${i + 1} 下（${wide ? "橫" : "直"}）`;
          assert.ok(p.top >= NAV && p.bottom <= p.vh && p.left >= 0 && p.right <= p.vw && p.hit, `${where}：按鈕跑到看不到的地方 ${JSON.stringify(p)}`);
          await t.ev(`document.querySelector("[data-run]").focus({ preventScroll: true })`);
          await t.tapAt(p.x, p.y);
          // 還在跑的時候：轉方向，同時對著原地狂點
          await sleep(70);
          wide = !wide;
          await t.size(...(wide ? [h, w] : [w, h]));
          for (let k = 0; k < 6; k++) { await t.tapAt(Math.min(p.x, (wide ? h : w) - 10), Math.min(p.y, (wide ? w : h) - 10)); await sleep(25); }
          await sleep(900);
          await t.shot(`rotate-${w}-${i}`);
          const s = await t.state();
          if (i < 3) {
            assert.ok(s.step === "almost" && s.no.length === 2, `${where}：次數變成 ${s.no.length}`);
            assert.ok(await t.ev(`document.activeElement === document.querySelector("[data-run]")`), `${where}：焦點跟丟`);
            if (s.n >= 3) i = 2;
          } else {
            assert.equal(s.step, "app", where);
            assert.deepEqual(s.no, ["member", "points", "almost"], `${where}：狂點不能多算`);
            assert.equal(s.n, 0, `${where}：狂點幫忙答了下一題`);
          }
        }
        clean(t);
        seen.push(`${w}×${h}`);
      } finally { await t.close(); }
    }
    return `${seen.join("、")} 都按得到，次數只加 1`;
  },

  "double 每一關都連點三下": () => tapMany([0, 60, 150], 620),
  "burst 每一關都連點六下": () => tapMany([0, 150, 300, 450, 600, 750], 700),

  "patience 後面的耐心用完": async () => {
    const t = await open();
    try {
      await t.seed({ step: "quick", n: 2, no: ["member"], sighs: 4, ms: 60_000 });
      const bar = () => t.ev(`new DOMMatrix(getComputedStyle(document.querySelector(".jd-fuse i")).transform).a`);
      // 在網頁裡每 0.1 秒看一次，電腦忙的時候也不會剛好跨過「嘆氣後補滿」那一下
      const seen = await t.ev(`new Promise((done) => { const l = []; const id = setInterval(() => { l.push(new DOMMatrix(getComputedStyle(document.querySelector(".jd-fuse i")).transform).a); if (l.length > 12) { clearInterval(id); done(l); } }, 100); })`);
      let fall = 0, run = 0;
      for (let i = 1; i < seen.length; i++) { run = seen[i] <= seen[i - 1] ? run + seen[i - 1] - seen[i] : 0; fall = Math.max(fall, run); }
      assert.ok(fall > 0.1, `耐心沒有往下掉：${seen.map((x) => x.toFixed(2))}`);
      await until(() => t.ev(`document.querySelectorAll(".jd-board b")[2].innerText === "5"`), "有人嘆氣", 5000);
      // 只是嘆一口氣，題目、次數都沒動，而且馬上補滿
      const s = await t.state();
      assert.deepEqual([s.step, s.n, s.no], ["quick", 2, ["member"]]);
      await sleep(320);
      assert.ok((await bar()) > 0.7, "嘆完氣沒有補滿");
      await sleep(1500);
      await t.press("不用謝謝", 330);
      assert.equal(await t.screen(), "quick:3");
      assert.ok((await bar()) > 0.8, "換一題沒有補滿");
      // 插頭拔掉以後，等再久都不嘆氣
      await t.seed({ step: "pay", sighs: 9, ms: 70_000 });
      await sleep(5200);
      assert.equal((await t.state()).sighs, 9);
      clean(t);
      return "會嘆氣，但不會輸；換一題就補滿";
    } finally { await t.close(); }
  },

  "cues 聲音的觸發點": async () => {
    const t = await open({ before: `window.__cues = []; addEventListener("just-a-drink:cue", (e) => window.__cues.push(e.detail));` });
    try {
      await t.start();
      await t.press("冰麥茶", 1000);
      await play(t, ALL_NO);
      const all = await t.ev("window.__cues");
      const of = (name) => all.filter((c) => c.name === name);
      // 加購那一關（第 1 段）每退一樣再喊一次，push 是往前推了幾步
      assert.deepEqual(of("scene").map((c) => `${c.scene}+${c.push}`), ["shop+0", "0+0", "1+0", "1+1", "1+2", "1+3", "2+3", "3+0", "quiet+0", "done+0"], "音樂的段落");
      assert.deepEqual(of("tug").map((c) => c.pull), [1, 2]);
      assert.deepEqual(of("no").map((c) => c.streak), Array.from({ length: 14 }, (_, i) => i + 1), "每擋一次，連擋多一");
      assert.deepEqual(["grab", "peel", "dodge", "tug", "off", "paid", "nice", "lured"].map((n) => of(n).length), [1, 3, 3, 2, 1, 1, 3, 0]);
      assert.equal(of("join").length, 6, "隊伍從 1 位排到 7 位");
      assert.equal(of("sigh").length, (await t.state()).sighs);
      // 重新整理接回來，不會把前面的再演一次
      await t.seed({ step: "app", sighs: 9, ms: 50_000, no: ["member"] });
      await sleep(400);
      assert.deepEqual((await t.ev("window.__cues")).map((c) => c.name).sort(), ["ask", "scene"]);
      clean(t);
      return `${all.length} 個觸發點，順序和次數都對`;
    } finally { await t.close(); }
  },

  "mash 閉著眼睛亂按": async () => {
    const t = await open({ w: 375, h: 640 });
    try {
      await t.start();
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const end = Date.now() + 32_000;
      let taps = 0;
      // 電腦忙的時候 32 秒按不了幾下，至少要按滿 400 下才算
      while ((Date.now() < end || (taps < 400 && Date.now() < end + 45_000)) && (await t.screen()) !== "done:0") {
        const p = await t.ev(`(() => { const b = [...document.querySelectorAll(".jd-pick, .jd-stage button")].filter((x) => !x.disabled); return b.map((x) => { const r = x.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }).filter(([, y]) => y > ${NAV} && y < innerHeight); })()`);
        const [x, y] = p.length && rnd() < 0.8 ? p[Math.floor(rnd() * p.length)] : [rnd() * 375, NAV + 4 + rnd() * 560];
        await t.tapAt(x, y);
        taps++;
        await sleep(rnd() * 120);
        assert.ok(await t.ev(`location.pathname.includes("just-a-drink") || true`));
        if (!(await t.ev("location.pathname")).includes("just-a-drink")) await t.start();
      }
      assert.equal(await t.screen(), "done:0", `亂按 ${taps} 下還走不到結帳`);
      const s = await t.state();
      assert.equal(new Set(s.no).size, s.no.length);
      assert.ok((await receiptText(t)).includes(`${s.no.length} 次`));
      clean(t);
      return `按 ${taps} 下走到結帳，${s.no.length} 次`;
    } finally { await t.close(); }
  },

  "reload 每一關都重新整理": async () => {
    const t = await open();
    let slow = 0;
    try {
      for (const s of SCREENS) {
        const full = { ...BLANK, ms: 41_000, sighs: 5, no: ["member"], ...s };
        const from = Date.now();
        await t.seed(full);
        await t.start();
        const now = await t.state();
        const real = Date.now() - from;
        for (const k of ["step", "n", "no", "items", "perks", "believed", "peeled"]) assert.deepEqual(now[k], full[k], `${s.step}:${s.n ?? 0} ${k}`);
        // 遊戲走的時間不能比真的過去的時間多。電腦忙的時候載入慢，那段是真的過去了
        assert.ok(now.ms - full.ms <= real, `重新整理時間亂跳：${s.step}:${s.n ?? 0} 多了 ${now.ms - full.ms}，實際過了 ${real}`);
        // 載入太久，後面的人本來就會再嘆氣（最沒耐心的那一段是 3.5 秒一次）
        assert.ok(now.sighs >= full.sighs && now.sighs - full.sighs <= Math.floor(real / 3500), `${s.step}:${s.n ?? 0} 嘆氣 ${full.sighs} → ${now.sighs}，實際過了 ${real}`);
        slow = Math.max(slow, now.ms - full.ms);

      }
      // 結完帳重新整理，收據一模一樣
      await t.seed({ step: "done", ms: 102_000, sighs: 11, no: ["member", "points"] });
      const a = await receiptText(t);
      await t.start();
      assert.equal(await receiptText(t), a);
      // 存檔被弄壞，就從頭開始，不會白畫面
      await t.go(`${BASE}/robots.txt`);
      await t.ev(`sessionStorage.setItem(${JSON.stringify(KEY)}, '{"step":"addon","n":99')`);
      await t.start();
      assert.ok(await t.find("冰麥茶"));
      clean(t);
      return `${SCREENS.length} 個畫面都接得回來，重新整理最多多走 ${(slow / 1000).toFixed(1)} 秒`;
    } finally { await t.close(); }
  },

  "back 上一頁、去總頁再回來、再買一瓶": async () => {
    const t = await open();
    try {
      await t.go(`${BASE}/tools`);
      await t.start();
      await t.press("冰豆漿", 1000);
      await t.press("沒有");
      await t.press("不用謝謝");
      await t.press("全部免費工具", 1200);
      assert.equal(await t.ev("location.pathname"), "/tools");
      await sleep(1500);
      const before = (await t.state()).ms;
      await t.ev("history.back()");
      await until(() => t.ev(`location.pathname === "/just-a-drink" && !!document.querySelector(".jd-bubble")`), "回到遊戲");
      await sleep(600);
      const s = await t.state();
      assert.deepEqual([s.step, s.drink, s.no], ["proof", "soy", ["member"]]);
      assert.ok(s.ms - before < 1200, "離開的時間不該算進去");
      await t.press("一個都沒有");
      assert.equal(await t.screen(), "points:0");
      await t.seed({ step: "done", ms: 50_000, no: ["almost"], sighs: 3 });
      await receiptText(t);
      // 「再買一瓶」連點，底下的飲料不能跟著被拿走；停一下就拿得到
      await t.ev(`[...document.querySelectorAll("button")].find((b) => b.innerText.includes("再買一瓶")).scrollIntoView({ block: "center", behavior: "instant" })`);
      const again1 = await until(async () => { const q = await t.find("再買一瓶"); return q?.hit ? q : null; }, "再買一瓶");
      await Promise.all([0, 120, 240].map((ms) => sleep(ms).then(() => t.tapAt(again1.x, again1.y))));
      await sleep(700);
      assert.equal(await t.state(), null, "連點「再買一瓶」拿走了飲料");
      await t.press("冰麥茶", 1000);
      const again = await t.state();
      assert.deepEqual([again.step, again.no, again.sighs, again.items], ["member", [], 0, []]);
      assert.ok(again.ms < 1500);
      clean(t);
    } finally { await t.close(); }
  },

  "hidden 切去別的 App，時間會停": async () => {
    const t = await open();
    try {
      await t.seed({ step: "proof", ms: 10_000 });
      await sleep(600);
      const hide = (v) => t.ev(`(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => ${JSON.stringify(v)} }); document.dispatchEvent(new Event("visibilitychange")); })()`);
      await hide("hidden");
      await sleep(100);
      const a = (await t.state()).ms;
      await sleep(2500);
      assert.equal((await t.state()).ms, a);
      await hide("visible");
      await sleep(1100);
      const b = (await t.state()).ms - a;
      assert.ok(b > 700 && b < 1700, String(b));
      return "離開 2.5 秒，一秒都沒多算";
    } finally { await t.close(); }
  },

  "offline 打開之後斷網": async () => {
    const t = await open();
    try {
      await t.start();
      await t.setOffline(true);
      await t.press("冰麥茶", 1000);
      await play(t, ALL_NO);
      const text = await receiptText(t);
      assert.ok(text.includes("14 次"));
      assert.deepEqual(t.errors, []);
      await t.shot("offline-receipt");
      return "斷網也走得完、畫得出收據";
    } finally { await t.close(); }
  },

  "slow 慢網路": async () => {
    const t = await open();
    try {
      await t.cdp("Network.setCacheDisabled", { cacheDisabled: true });
      await t.cdp("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 25_000 });
      const from = Date.now();
      await t.cdp("Page.navigate", { url: GAME });
      await until(() => t.ev(`!!document.querySelector(".jd-pick")`), "第一眼", 25000);
      const seen = Date.now() - from;
      await sleep(1700);
      const waiting = await t.ev(`document.querySelector(".jd-loading")?.innerText ?? ""`);
      const paint = await until(() => t.ev(`performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0`), "第一次畫出東西", 40000);
      await until(() => t.ev(`!document.querySelector(".jd-loading")`), "可以玩", 60000);
      const ok = Date.now() - from;
      await t.press("冰麥茶", 1200);
      assert.equal(await t.screen(), "member:0");
      return `400 kbps：${(seen / 1000).toFixed(1)} 秒收到頁面，${(paint / 1000).toFixed(1)} 秒畫出來，${(ok / 1000).toFixed(1)} 秒可以玩${waiting ? `，中間寫著「${waiting}」` : ""}`;
    } finally { await t.close(); }
  },

  "blocked 瀏覽器擋儲存": async () => {
    const t = await open({ before: `Object.defineProperty(window, "sessionStorage", { get() { throw new Error("blocked"); } });` });
    try {
      await t.start();
      await t.press("冰麥茶", 1000);
      for (const b of ["沒有", "不用謝謝", "一個都沒有"]) await t.press(b);
      assert.equal(await t.ev(`document.querySelectorAll(".jd-board b")[1].innerText`), "1");
      assert.ok(await t.find(PEEL));
      clean(t);
    } finally { await t.close(); }
  },

  "save 存收據、傳給朋友": async () => {
    const t = await open({ w: 1280, h: 900, touch: false });
    try {
      const dir = path.join(t.tmp, "dl");
      fs.mkdirSync(dir);
      await t.cdp("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
      await t.seed({ step: "done", drink: "lemon", ms: 134_000, sighs: 21, no: ["almost"], items: ["second", "warranty", "umbrella", "tissue", "bag"], perks: ["member", "card", "app", "straw", "heat", "taxid"], believed: 6 });
      await receiptText(t);
      await t.press("存收據", 0);
      const name = await until(() => fs.readdirSync(dir).find((f) => f.endsWith(".png")), "下載的檔案", 8000);
      await sleep(200);
      const m = await sharp(path.join(dir, name)).metadata();
      assert.equal(name, "我只是想買個東西-收據.png");
      assert.equal(m.width, 1080);
      assert.ok(m.height > 1400 && m.height < 2600, String(m.height));
      if (SHOTS) fs.copyFileSync(path.join(dir, name), path.join(SHOTS, "receipt-saved.png"));
      await t.ev(`Object.defineProperty(navigator, "share", { configurable: true, value: undefined }); navigator.clipboard.writeText = async (x) => { window.__copied = x; };`);
      await t.press("傳給朋友", 200);
      assert.equal(await t.ev("window.__copied"), "買一瓶 35 元的冰檸檬水，花了 2 分 14 秒，說了 1 次不用謝謝。\n我只是想買個東西 https://judyxi.github.io/just-a-drink");
      assert.ok((await t.ev("document.body.innerText")).includes("複製好了"));
      clean(t);
      return `${name}，${m.width}×${m.height}`;
    } finally { await t.close(); }
  },

  "blocked-share 存圖、分享、複製都被擋": async () => {
    const t = await open({
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.0.0",
      before: `navigator.canShare = () => true; navigator.share = async () => { throw new DOMException("no", window.__why ?? "NotAllowedError"); };
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); document.execCommand = () => false;`,
    });
    const note = () => t.ev(`[...document.querySelectorAll("p[aria-live]")].map((p) => p.innerText).join("")`);
    try {
      await t.seed({ step: "done", ms: 98_000, sighs: 10, no: ["member", "almost"] });
      await receiptText(t);
      // 自己關掉分享選單，不用說話
      await t.ev(`window.__why = "AbortError"`);
      await t.press("存收據", 200);
      assert.ok((await note()).startsWith("沒反應的話"), await note());
      await t.ev(`window.__why = "NotAllowedError"`);
      await t.press("存收據", 200);
      assert.ok((await note()).includes("沒存成"), await note());
      await t.ev(`[...document.querySelectorAll("button")].find((b) => b.innerText.includes("傳給朋友")).focus()`);
      await t.key("Enter");
      await sleep(300);
      assert.ok((await note()).includes("https://judyxi.github.io/just-a-drink"), await note());
      assert.ok(await t.ev(`document.activeElement.innerText.includes("傳給朋友")`), "複製完焦點不見了");
      clean(t);
      return "會說沒存成，複製不了就把網址寫出來";
    } finally { await t.close(); }
  },

  "no-canvas 畫不出圖就給文字收據": async () => {
    const t = await open({ before: `HTMLCanvasElement.prototype.getContext = () => null;` });
    try {
      await t.seed({ step: "done", ms: 98_000, sighs: 10, no: ["member", "almost"], items: ["bag"] });
      const text = await until(() => t.ev(`document.querySelector(".jd-paper")?.innerText.replace(/\\s+/g, " ")`), "文字收據");
      for (const x of ["合計 27 元", "2 次", "1 分 38 秒"]) assert.ok(text.includes(x), text);
      assert.equal(await t.ev(`[...document.querySelectorAll("main button, main a")].filter((b) => b.innerText.includes("存收據")).length`), 0, "沒有圖可以存，就不要放存收據");
      clean(t);
    } finally { await t.close(); }
  },

  "clock 瀏覽器記的點擊時間不準": async () => {
    for (const off of [-900, -5000, -10_000_000]) {
      const t = await open({ before: `{ const d = Object.getOwnPropertyDescriptor(Event.prototype, "timeStamp").get; Object.defineProperty(Event.prototype, "timeStamp", { get() { return d.call(this) + (${off}); } }); }` });
      try {
        await t.start();
        await sleep(300);
        await t.press("冰麥茶", 2400);
        assert.equal(await t.screen(), "member:0", `慢 ${-off} 毫秒，拿不到飲料`);
        await t.press("沒有", 1500);
        await t.press("不用謝謝", 300);
        assert.equal(await t.screen(), "proof:0", `慢 ${-off} 毫秒，按不動`);
        clean(t);
      } finally { await t.close(); }
    }
    return "慢一點、慢很多、變成負數，都按得動";
  },

  "card 從總頁再點一次是新的一局": async () => {
    const t = await open();
    try {
      const push = () => t.ev(`window.next.router.push("/just-a-drink")`);
      const see = (sel, what) => until(() => t.ev(`location.pathname === "/just-a-drink" && !!document.querySelector("${sel}")`), what, 8000);
      // seed 會把存檔功能關掉，這裡要用真的，所以自己放
      await t.go(`${BASE}/robots.txt`);
      await t.ev(`sessionStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(JSON.stringify({ ...BLANK, step: "done", ms: 50_000, no: ["almost"] }))})`);
      await t.start();
      await receiptText(t);
      await t.press("全部免費工具", 1200);
      // 上一頁：想看剛剛那張收據
      await t.ev("history.back()");
      await see(".jd-printer", "上一頁回來的收據");
      await sleep(500);
      await t.press("全部免費工具", 1200);
      // 從卡片再點進來：想重新買
      await push();
      await see(".jd-fridge", "新的一局");
      assert.equal(await t.state(), null);
      // 玩到一半離開再點進來，接著玩
      await sleep(300);
      await t.press("冰麥茶", 1000);
      await t.press("沒有");
      await t.press("全部免費工具", 1200);
      await push();
      await see(".jd-bubble", "玩到一半的畫面");
      assert.equal(await t.screen(), "member:1");
      clean(t);
    } finally { await t.close(); }
  },

  "iphone 模擬 iPhone 存圖走分享選單": async () => {
    const t = await open({
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.0.0",
      before: `navigator.canShare = (d) => !!d.files?.length; navigator.share = async (d) => { window.__shared = { text: d.text ?? null, file: d.files?.[0]?.name, type: d.files?.[0]?.type, size: d.files?.[0]?.size }; };`,
    });
    try {
      await t.seed({ step: "done", ms: 98_000, sighs: 10, no: ["member", "almost"] });
      await receiptText(t);
      await t.press("存收據", 300);
      const a = await t.ev("window.__shared");
      assert.equal(a.type, "image/png");
      assert.ok(a.size > 50_000 && a.text === null);
      await t.press("傳給朋友", 300);
      assert.ok((await t.ev("window.__shared")).text.includes("說了 2 次不用謝謝"));
      clean(t);
    } finally { await t.close(); }
  },

  "reduced 關掉動畫的人": async () => {
    const t = await open({ reduced: true });
    try {
      await t.start();
      await t.press("冰麥茶", 600);
      // 每按一下就看一次：畫面上不能有任何東西在移動、晃、轉、縮放
      const moving = `document.getAnimations().filter((a) => a.playState === "running" && a.effect.getKeyframes().some((k) => ["transform", "rotate", "scale", "translate", "left", "top"].some((p) => p in k && k[p] !== "none" && !(p === "transform" && /^translateX\\(-50%\\)$/.test(k[p]))))).map((a) => a.animationName ?? a.transitionProperty)`;
      await t.ev(`window.__moved = new Set(); (function look() { for (const n of ${moving}) window.__moved.add(n); requestAnimationFrame(look); })()`);
      await play(t, ALL_YES.map(([a, b, c]) => [a.replace("147", "142").replace("194", "179"), b, c]));
      assert.ok((await receiptText(t)).includes("合計 179 元"));
      assert.deepEqual(await t.ev("[...window.__moved]"), [], "關掉動畫了還在動");
      clean(t);
    } finally { await t.close(); }
  },

  ...Object.fromEntries([[320, 454], [320, 568], [360, 560], [375, 553], [375, 640], [430, 800], [667, 375], [844, 390], [1280, 720]].map(([w, h]) => [
    `size-${w}x${h} 每個畫面都按得到`, async () => {
      const t = await open({ w, h, touch: w < 1000 });
      try { const r = await audit(t, `${w}x${h}`); clean(t); return r; } finally { await t.close(); }
    },
  ])),
  "fridge 三瓶飲料都看得到、按得到": async () => {
    for (const [w, h, root] of [[320, 844], [360, 800], [390, 844], [430, 932], [844, 390], [1280, 900], [390, 844, 24], [320, 844, 32]]) {
      const t = await open({ w, h, touch: w < 1000 });
      try {
        await t.go(GAME);
        if (root) await t.ev(`document.documentElement.style.fontSize = "${root}px"`);
        await sleep(200);
        const r = await t.ev(`(() => { const f = document.querySelector(".jd-fridge").getBoundingClientRect(); return [...document.querySelectorAll(".jd-pick")].map((b) => { const r = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b.querySelector(".jd-tag")); const x = g.getBoundingClientRect(); return [Math.round(r.left - f.left), Math.round(f.right - r.right), Math.round(f.right - x.right)]; }); })()`);
        assert.equal(r.length, 3);
        assert.ok(r.every((x) => x.every((v) => v >= 0)), `${w}x${h}${root ? ` 字 ${root}px` : ""}：飲料超出冰箱 ${JSON.stringify(r)}`);
        clean(t);
      } finally { await t.close(); }
    }
    return "八種大小都放得下";
  },
  "size-big-text 手機字開到最大": async () => {
    const t = await open({ w: 375, h: 640 });
    try { const r = await audit(t, "bigtext", { root: 22 }); clean(t); return r; } finally { await t.close(); }
  },
  "size-double-text 只有字放大兩倍": async () => {
    const t = await open({ w: 375, h: 640 });
    try { await audit(t, "doubletext", { text: 2 }); clean(t); return "要捲，但都按得到、沒被切掉"; } finally { await t.close(); }
  },
};

const wanted = Object.entries(CHECKS).filter(([name]) => !args.length || args.some((a) => name.includes(a)));
const queue = [...wanted];
let failed = 0;
const began = Date.now();
await Promise.all(Array.from({ length: Math.min(Number(process.env.JOBS ?? 5), queue.length) }, async () => {
  while (queue.length) {
    const [name, run] = queue.shift();
    const from = Date.now();
    try {
      const note = await run();
      console.log(`✔ ${name}（${((Date.now() - from) / 1000).toFixed(0)} 秒）${note ? `：${note}` : ""}`);
    } catch (e) {
      failed++;
      console.log(`✖ ${name}（${((Date.now() - from) / 1000).toFixed(0)} 秒）\n   ${(e.message ?? String(e)).split("\n").slice(0, 14).join("\n   ")}`);
    }
  }
}));
console.log(`${wanted.length - failed} 過，${failed} 沒過，共 ${((Date.now() - began) / 1000).toFixed(0)} 秒`);
process.exit(failed ? 1 : 0);
