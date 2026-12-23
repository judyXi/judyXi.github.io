// 「紅包要換幾張新鈔？」的實際操作檢查：真的打開網頁點、打字、連點、重整、上一頁、斷線。
// 先 npm run build，再 node scripts/preview.mjs 4374，然後：
//   PLAYWRIGHT=<playwright 的 index.mjs> node scripts/red-envelope/browser.mjs [chromium|webkit|firefox] [只跑名稱含這幾個字的]
// 部落格本身沒有裝 Playwright，用別處裝好的就行。每一項都是全新的瀏覽器環境，四項同時跑，Chromium 約 20 秒（JOBS=6 可以改成六項同時跑）。
// 電腦很忙、Firefox 等到逾時的話：JOBS=2 PATIENCE=60000
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const pw = await import(process.env.PLAYWRIGHT ? pathToFileURL(path.resolve(process.env.PLAYWRIGHT)).href : pathToFileURL(createRequire(import.meta.url).resolve("playwright")).href);
const BASE = process.env.BASE ?? "http://127.0.0.1:4374";
const URL_ = `${BASE}/red-envelope`;
const KEY = "red-envelope:v1";
const which = process.argv[2] ?? "chromium";
const only = process.argv[3] ?? "";
const LINE = {
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.9.0",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/137.0.0.0 Mobile Safari/537.36 Line/15.9.0/IAB",
};
const PHONE = { width: 390, height: 720 };

class Miss extends Error {}
const eq = (got, want, what) => { const [a, b] = [got, want].map((x) => JSON.stringify(x)); if (a !== b) throw new Miss(`${what}：應該是 ${b}，實際 ${a}`); };
const ok = (v, what) => { if (!v) throw new Miss(what); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 畫面上的動作 ──────────────────────────────────────

const open = async (p, url = URL_) => { await p.goto(url, { waitUntil: "domcontentloaded" }); await ready(p); };
const ready = (p) => p.waitForFunction(() => window.__reReady === true);
const who = (p, name) => p.locator(`[data-who="${name}"]`);
const row = (p, i) => p.locator("li.re-pack").nth(i);
const amount = (p, i) => row(p, i).locator(".re-money input");
const thick = (p, i) => row(p, i).getByRole("button", { name: "百元鈔包厚一點" });
const pick = (p, i, v) => row(p, i).locator(".re-picks").getByRole("button", { name: v, exact: true }).click();
/** 照順序加，最後加的在最上面 */
async function add(p, list) {
  for (const [name, v] of list) {
    await who(p, name).click();
    if (v !== undefined) { await amount(p, 0).fill(String(v)); await amount(p, 0).blur(); }
    await wait(20);
  }
}
/** 畫面上看得到的所有數字：每包、下緣、紙上，一次讀回來 */
const read = (p) => p.evaluate(() => {
  const num = (s) => Number((s.match(/[\d,]+/g) ?? ["0"]).at(-1).replaceAll(",", ""));
  const notes = (list) => { const o = { 1000: 0, 500: 0, 100: 0 }; list.forEach((el) => { const n = el.querySelector(".re-note")?.dataset.n; if (n) o[n] = num(el.textContent.replace(n, "")); }); return [o[1000], o[500], o[100]]; };
  const $ = (s, r = document) => [...r.querySelectorAll(s)];
  return {
    packs: $("li.re-pack").map((li) => ({ name: li.querySelector(".re-name").value, amount: li.querySelector(".re-money input").value, notes: notes($(".re-tags > span", li)), say: li.querySelector(".re-say")?.textContent ?? "" })),
    dock: notes($(".re-dock > div > span")), dockText: document.querySelector(".re-dock p")?.textContent ?? "",
    paper: notes($(".re-paper li")), paperSum: document.querySelector(".re-paper-sum")?.textContent ?? "",
    total: document.querySelector(".re-total b")?.textContent ?? "", bags: document.querySelector(".re-bags b")?.textContent ?? "",
    left: document.querySelector(".re-left")?.textContent ?? "", mood: document.querySelector(".re-cat")?.dataset.mood,
  };
});
const sum = (list) => list.reduce((t, n) => t.map((x, i) => x + n[i]), [0, 0, 0]);
/** 每包加起來＝下緣＝紙上 */
async function agree(p) {
  const r = await read(p);
  const all = sum(r.packs.map((x) => x.notes));
  eq(r.paper, all, "紙上的張數要等於每包加起來");
  if (r.dockText) eq(r.dock, all, "下緣的張數要等於每包加起來");
  return r;
}
/** 打開小抄，回傳圖上真的畫了哪些字 */
async function slip(p) {
  await p.getByRole("button", { name: "打開給櫃台看的小抄" }).click();
  await p.locator(".re-view img").waitFor();
  const words = await p.evaluate(() => window.__drawn);
  const alt = await p.locator(".re-view img").getAttribute("alt");
  return { words, alt };
}
const closeSlip = async (p) => { await p.getByRole("button", { name: "回名單" }).click(); await p.locator(".re-view").waitFor({ state: "detached" }); };
const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const side = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// ── 每一項 ────────────────────────────────────────────

const CASES = [
  ["6,000／3,600／600 驗算，切百元鈔、刪一包，每包、畫面、存圖都一樣", async (p) => {
    await who(p, "媽媽").click(); await pick(p, 0, "6,000");
    await who(p, "阿公").click(); await pick(p, 0, "3,600");
    await who(p, "小孩").click(); await pick(p, 0, "600");
    let r = await agree(p);
    eq(r.packs.map((x) => [x.name, x.amount, x.notes]), [["小孩", "600", [0, 1, 1]], ["阿公", "3,600", [3, 1, 1]], ["媽媽", "6,000", [6, 0, 0]]], "每包");
    eq([r.paper, r.total, r.bags], [[9, 2, 2], "10,200", "3"], "合計");
    let s = await slip(p);
    eq(s.words.filter((w) => /[\d,]+/.test(w) && !w.includes("judyxi")), ["1000", "9", "500", "2", "100", "2", "一共 13 張", "10,200 元"], "圖上的字");
    await closeSlip(p);
    await thick(p, 1).click(); // 阿公改百元鈔
    r = await agree(p);
    eq(r.packs.map((x) => x.notes), [[0, 1, 1], [0, 0, 36], [6, 0, 0]], "切百元鈔後每包");
    eq([r.paper, r.total], [[6, 1, 37], "10,200"], "切百元鈔後合計");
    s = await slip(p);
    eq(s.words.filter((w) => /^[\d,]+$/.test(w)), ["1000", "6", "500", "1", "100", "37"], "切百元鈔後的圖");
    await closeSlip(p);
    await row(p, 2).getByRole("button", { name: "刪掉媽媽" }).click();
    r = await agree(p);
    eq([r.paper, r.total, r.bags], [[0, 1, 37], "4,200", "2"], "刪一包後合計");
    s = await slip(p);
    eq(s.words.filter((w) => /[\d,]+/.test(w) && !w.includes("judyxi")), ["500", "1", "100", "37", "一共 38 張", "4,200 元"], "刪一包後的圖");
    return "9／2／2 → 6／1／37 → 0／1／37";
  }],
  ["兩包各 600：只改一包，另一包不變；清空、重開，舊名單不回來", async (p, c) => {
    await add(p, [["爸爸", 600], ["媽媽", 600]]);
    eq((await agree(p)).paper, [0, 2, 2], "五百和百元");
    ok((await p.locator(".re-tip").innerText()).includes("千元 1 張、百元 2 張"), "沒說為什麼不是 1 張千元");
    await thick(p, 0).click();
    const r = await agree(p);
    eq(r.packs.map((x) => [x.name, x.notes]), [["媽媽", [0, 0, 6]], ["爸爸", [0, 1, 1]]], "只有媽媽變");
    eq(await thick(p, 1).getAttribute("aria-pressed"), "false", "爸爸的按鈕");
    await p.getByRole("button", { name: "清空" }).click();
    await p.locator(".re-why").waitFor();
    eq(await p.evaluate(() => localStorage.length), 0, "瀏覽器裡還留著東西");
    await p.reload(); await ready(p); await wait(100);
    eq((await read(p)).packs.length, 0, "重新整理後");
    const p2 = await c.newPage(); await open(p2); await wait(100);
    ok(await p2.locator(".re-why").isVisible(), "另開一頁不是空白的");
    ok(!(await p2.content()).includes('value="媽媽"'), "舊名單又出現了");
  }],
  ["重新整理、另開分頁，名單和選項都接得上", async (p, c) => {
    await add(p, [["阿嬤", 2000], ["小孩", 600], ["小孩", 600]]);
    await thick(p, 2).click();
    await p.locator("#re-budget").fill("5000"); await p.locator("#re-budget").blur();
    const before = await agree(p);
    eq(before.packs.map((x) => x.name), ["小孩 2", "小孩", "阿嬤"], "名字");
    await p.reload(); await ready(p);
    await p.locator("li.re-pack").first().waitFor();
    eq(await agree(p), before, "重新整理後");
    const p2 = await c.newPage(); await open(p2);
    await p2.locator("li.re-pack").first().waitFor();
    eq((await read(p2)).packs, before.packs, "另開分頁");
  }],
  ["兩個分頁：一頁清空，另一頁不會把舊名單寫回來", async (p, c) => {
    await add(p, [["岳父", 3600]]);
    const p2 = await c.newPage(); await open(p2);
    await p2.locator("li.re-pack").first().waitFor();
    await p2.getByRole("button", { name: "清空" }).click();
    await p.locator(".re-why").waitFor();
    await who(p, "岳母").click();
    await wait(100);
    eq((await saved(p)).packs.map((x) => x.name), ["岳母"], "存檔裡只該有新的");
  }],
  ["兩個分頁都開著：另一頁慢半拍，也不會把打到一半的舊金額寫回來", async (p, c) => {
    const q = await c.newPage();
    await q.addInitScript(() => {
      const post = MessagePort.prototype.postMessage, set = Storage.prototype.setItem;
      MessagePort.prototype.postMessage = function (...a) { setTimeout(() => post.apply(this, a), 90); };
      window.__wrote = 0; Storage.prototype.setItem = function (...a) { window.__wrote++; return set.apply(this, a); };
    });
    await open(q); await p.bringToFront();
    for (let i = 0; i < 4; i++) {
      await who(p, "小孩").click(); await amount(p, 0).focus();
      await p.keyboard.type("1200", { delay: 60 });
      await amount(p, 0).blur(); await wait(350);
    }
    await wait(500);
    const r = await agree(p);
    eq(r.packs.map((x) => x.amount), Array(4).fill("1,200"), "打好的金額");
    eq(await q.evaluate(() => window.__wrote), 0, "另一頁沒有人動，不該寫存檔");
    eq((await read(q)).packs.map((x) => x.amount), Array(4).fill("1,200"), "另一頁也跟上");
    await q.bringToFront(); await who(q, "爸爸").click(); await amount(q, 0).fill("600"); await amount(q, 0).blur(); await wait(500);
    eq((await agree(p)).total, "5,400", "換另一頁改，這頁也跟上");
  }],
  ["網址、網路請求、存檔名稱、圖檔裡都沒有名字和每包金額", async (p, c) => {
    const secret = ["獨一無二阿姨", "%E7%8D%A8%E4%B8%80%E7%84%A1", "7,700", "7700", "8,300", "8300"];
    const sent = [];
    const posted = [];
    c.on("request", (r) => { if (!/^(GET|HEAD)$/.test(r.method()) || r.postData()) posted.push(`${r.method()} ${r.url()}`); });
    c.on("request", (r) => sent.push([r.method(), r.url(), r.postData() ?? "", JSON.stringify(r.headers())].join(" ")));
    await who(p, "").click();
    await p.keyboard.type("獨一無二阿姨");
    await amount(p, 0).fill("7700"); await amount(p, 0).blur();
    await add(p, [["小孩", 8300]]);
    await p.locator("#re-budget").fill("20000"); await p.locator("#re-budget").blur();
    const s = await slip(p);
    for (const w of secret) ok(!s.words.join("|").includes(w) && !s.alt.includes(w), `圖上有 ${w}`);
    eq(s.words.filter((w) => /^[\d,]+$/.test(w)), ["1000", "15", "500", "1", "100", "5"], "圖上的張數");
    const file = await p.evaluate(() => fetch(document.querySelector(".re-view img").src).then((r) => r.arrayBuffer()).then((b) => [...new Uint8Array(b)]));
    const png = Buffer.from(file);
    eq([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1350], "圖的大小");
    ok(!/tEXt|iTXt|eXIf/.test(png.toString("latin1")), "圖檔裡夾了別的資料");
    if (which !== "webkit") {
      const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "存成圖" }).click()]);
      eq(d.suggestedFilename(), "換鈔小抄.png", "檔名");
      eq(fs.readFileSync(await d.path()).equals(png), true, "存下來的圖要跟畫面上的一樣");
    }
    await closeSlip(p);
    await p.reload(); await ready(p);
    eq(await p.evaluate(() => location.search + location.hash), "", "網址");
    ok(!secret.some((w) => (p.url() + "").includes(w)), "網址裡有名單");
    const state = await p.evaluate(() => JSON.stringify(history.state) + document.title + document.cookie);
    for (const w of secret) {
      ok(!state.includes(w), `瀏覽紀錄裡有 ${w}`);
      ok(!sent.some((x) => x.includes(w)), `網路請求裡有 ${w}`);
    }
    const hosts = new Set(sent.filter((x) => !/^\w+ (data|blob):/.test(x)).map((x) => new URL(x.split(" ")[1]).hostname));
    for (const h of hosts) ok(["127.0.0.1", "fonts.googleapis.com", "fonts.gstatic.com"].includes(h), `連到 ${h}`);
    ok(!posted.length, `有送資料出去：${posted}`);
    return `${sent.length} 個請求都沒有夾資料，只連自己和 Google 字型`;
  }],
  ["面額湊不出來：說哪一包差多少，不改金額", async (p) => {
    await add(p, [["公公", 1250], ["婆婆", 50], ["小孩", 600]]);
    const r = await agree(p);
    eq(r.packs.map((x) => x.amount), ["600", "50", "1,250"], "金額被改了");
    ok(/湊得到 1,200 元，還差 50 元/.test(r.packs[2].say), r.packs[2].say);
    ok(/湊得到 0 元，還差 50 元/.test(r.packs[1].say), r.packs[1].say);
    eq(r.packs[0].say, "", "湊得出來的不該有話");
    const card = await p.locator(".re-card").innerText();
    ok(card.includes("公公這包 1,250 元，鈔票還差 50 元") && card.includes("婆婆這包 50 元，鈔票還差 50 元"), card);
    eq(r.total, "1,900", "總額照填的算");
    ok(r.paperSum.includes("1,800 元"), `換鈔合計 ${r.paperSum}`);
  }],
  ["亂填：說得出哪裡不對，算得出來的照算", async (p) => {
    await add(p, [["媽媽", 600], ["小孩"]]);
    for (const [v, say] of [["abc", "看不懂"], ["-600", "負的"], ["600.5", "整數"], ["0", "0 元"], ["1000000", "多打了 0"], ["🧧🧧", "看不懂"], ["六百", "看不懂"]]) {
      await amount(p, 0).fill(v); await amount(p, 0).blur();
      await p.waitForFunction((t) => document.querySelector("li.re-pack .re-say")?.textContent.includes(t), say).catch(() => ok(false, `${v} 沒有說「${say}」`));
      eq(await amount(p, 0).inputValue(), v, "打的字被改了");
      const r = await agree(p);
      eq([r.total, r.bags], ["600", "1"], `${v} 不該算進去`);
      ok(r.dockText.includes("1 包還沒算進去"), r.dockText);
    }
    for (const [v, shown] of [["６０００", "6,000"], ["3，600元", "3,600"], [" 1200 ", "1,200"]]) {
      await amount(p, 0).fill(v); await amount(p, 0).blur();
      await wait(30);
      eq(await amount(p, 0).inputValue(), shown, v);
    }
    await amount(p, 0).fill("   "); await amount(p, 0).blur();
    ok(await row(p, 0).locator(".re-picks").isVisible(), "空白的時候要給金額選");
    await p.getByRole("button", { name: "1 包還沒算進去" }).click();
    await p.waitForFunction(() => document.activeElement?.id === "p2-amount");
  }],
  ["預算：剩多少、剛好、超過、亂填，貓的表情跟著變", async (p) => {
    await add(p, [["爸爸", 6000]]);
    eq((await read(p)).mood, "calm", "還沒填預算");
    const set = async (v) => { await p.locator("#re-budget").fill(v); await p.locator("#re-budget").blur(); await wait(30); return read(p); };
    let r = await set("10000"); eq([r.left, r.mood], ["預算還剩 4,000 元", "glad"], "還有剩"); ok(r.dockText.includes("還剩 4,000"), r.dockText);
    r = await set("6000"); eq([r.left, r.mood], ["預算剛好用完", "glad"], "剛好");
    r = await set("5000"); eq([r.left, r.mood], ["超過預算 1,000 元", "worry"], "超過");
    r = await set("一點點"); eq([r.left, r.mood], ["", "calm"], "看不懂"); ok((await p.locator("#re-left").innerText()).includes("看不懂"), "沒說看不懂");
    r = await set("0"); ok((await p.locator("#re-left").innerText()).includes("預算要大於 0"), "0 元預算");
    r = await set(""); eq(r.left, "", "清掉");
    await p.getByRole("button", { name: "填預算" }).click();
    await p.waitForFunction(() => document.activeElement?.id === "re-budget");
  }],
  ["連點：金額點兩下不會誤開百元鈔，刪除點三下只刪一包", async (p) => {
    await add(p, [["爸爸", 600], ["媽媽", 600], ["阿公", 600], ["小孩"]]);
    await row(p, 0).locator(".re-picks").getByRole("button", { name: "3,600" }).dblclick();
    let r = await agree(p);
    eq(r.packs[0].notes, [3, 1, 1], "點兩下金額");
    eq(await thick(p, 0).getAttribute("aria-pressed"), "false", "點兩下金額，百元鈔被打開了");
    const box = await row(p, 0).locator(".re-x").boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount: 3, delay: 20 });
    await wait(50);
    eq((await read(p)).packs.length, 3, "點三下叉叉");
    await p.getByRole("button", { name: "清空" }).dblclick();
    await wait(50);
    eq((await read(p)).packs.length, 0, "清空點兩下");
    ok(await p.locator(".re-why").isVisible(), "清空點兩下，又按到別的");
    await p.getByRole("button", { name: "復原" }).click();
    eq((await read(p)).packs.length, 3, "復原");
    for (let i = 0; i < 5; i++) await who(p, "小孩").click({ delay: 5 });
    eq((await read(p)).packs.filter((x) => x.name.startsWith("小孩")).length, 5, "連點小孩五下就是五包");
  }],
  ["復原：刪掉和清空都救得回來，重新整理後不留", async (p) => {
    await add(p, [["爸爸", 600], ["媽媽", 1200]]);
    const before = (await read(p)).packs;
    await row(p, 1).getByRole("button", { name: "刪掉爸爸" }).click();
    eq((await read(p)).packs.length, 1, "刪掉");
    await p.getByRole("button", { name: "復原" }).click();
    eq((await read(p)).packs, before, "復原刪除");
    await p.getByRole("button", { name: "清空" }).click();
    await p.getByRole("button", { name: "復原" }).click();
    eq((await read(p)).packs, before, "復原清空");
    eq((await saved(p)).packs.length, 2, "復原後有存");
    await p.getByRole("button", { name: "清空" }).click();
    await p.reload(); await ready(p);
    eq(await p.getByRole("button", { name: "復原" }).count(), 0, "重新整理後不該還能復原");
  }],
  ["再一包：接在同一包下面，金額和百元鈔都一樣", async (p) => {
    await add(p, [["小孩", 1000], ["爸爸", 6000]]);
    await thick(p, 1).click();
    await row(p, 1).getByRole("button", { name: /再加一包/ }).click();
    const r = await agree(p);
    eq(r.packs.map((x) => [x.name, x.notes]), [["爸爸", [6, 0, 0]], ["小孩", [0, 0, 10]], ["小孩 2", [0, 0, 10]]], "再一包");
    eq(await who(p, "小孩").locator("b").innerText(), "2", "小孩按鈕上的數字");
  }],
  ["上一頁：從小抄回名單；再按一次才離開；下一頁又回到小抄", async (p) => {
    await p.goto(`${BASE}/tools`);
    await open(p);
    await add(p, [["媽媽", 6000]]);
    await p.getByRole("button", { name: "打開給櫃台看的小抄" }).dblclick();
    await p.locator(".re-view img").waitFor();
    await p.goBack();
    await p.locator(".re-view").waitFor({ state: "detached" });
    eq((await read(p)).packs.length, 1, "名單還在");
    await p.goForward();
    await p.locator(".re-view img").waitFor();
    await p.reload(); await ready(p);
    await p.locator(".re-view img").waitFor();
    await closeSlip(p);
    ok(p.url().endsWith("/red-envelope"), p.url());
    await wait(150);
    await p.goBack();
    await p.waitForURL(/\/tools/);
    await p.goForward();
    await p.waitForURL(/red-envelope/); await ready(p);
    await p.locator("li.re-pack").first().waitFor();
    eq((await read(p)).packs.map((x) => x.name), ["媽媽"], "離開再回來");
  }],
  ["站內換頁再回來，名單在、按鈕能用", async (p) => {
    await add(p, [["阿公", 3600]]);
    await p.getByRole("link", { name: "全部免費工具" }).first().click();
    await p.waitForURL(/\/tools/);
    await p.goBack();
    await p.locator("li.re-pack").first().waitFor();
    await who(p, "阿嬤").click(); await pick(p, 0, "2,000");
    eq((await agree(p)).paper, [5, 1, 1], "回來後照算");
  }],
  ["超長名字、表情符號、空白、程式碼：不撐破，也不會被執行", async (p) => {
    const names = ["很".repeat(50), "👨‍👩‍👧‍👦🧧🐱", "   ", "<img src=x onerror=window.__hit=1>", "W".repeat(20)];
    for (const n of names) {
      await who(p, "").click();
      await row(p, 0).locator(".re-name").fill(n);
      await amount(p, 0).fill("999999"); await amount(p, 0).blur();
    }
    for (const w of [320, 390, 768, 1280]) {
      await p.setViewportSize({ width: w, height: 720 });
      eq(await side(p), 0, `${w} 寬左右會滑`);
    }
    const r = await agree(p);
    ok([...r.packs[4].name].length <= 20, "名字太長");
    ok(await p.getByRole("button", { name: "刪掉第 3 包" }).isVisible(), "空白名字要叫第幾包");
    ok(!(await p.evaluate(() => window.__hit)), "名字裡的程式碼被執行了");
    await row(p, 4).locator(".re-x").click();
    ok((await p.locator(".re-toast").innerText()).includes("刪掉「很"), "復原的話");
    eq(await side(p), 0, "復原的話撐破了");
  }],
  ["最多 60 包：按鈕停住，算得快，圖也畫得出來", async (p) => {
    await p.evaluate(([k]) => localStorage.setItem(k, JSON.stringify({ budget: "", packs: Array.from({ length: 59 }, (_, i) => ({ id: `p${i + 1}`, name: `第${i}位`, amount: "999,900", thick: i % 2 === 0 })) })), [KEY]);
    await p.reload(); await ready(p);
    await who(p, "小孩").click();
    await wait(50);
    ok(await who(p, "爸爸").isDisabled(), "滿了還能加");
    ok(await p.getByText("最多 60 包").isVisible(), "沒說最多幾包");
    const ms = await p.evaluate(async () => {
      const t = performance.now();
      document.querySelector("li.re-pack .re-picks button").click();
      while (document.querySelector("li.re-pack .re-picks")) await new Promise((r) => setTimeout(r));
      return Math.round(performance.now() - t);
    });
    ok(ms < 400, `改一個金額要 ${ms} 毫秒`);
    const r = await agree(p);
    eq(await side(p), 0, "左右會滑");
    const s = await slip(p);
    ok(s.words.includes(r.paper[2].toLocaleString("en-US")), "圖上的張數");
    return `改一個金額 ${ms} 毫秒，百元鈔 ${r.paper[2].toLocaleString("en-US")} 張`;
  }],
  ["網路慢：程式還沒到就先點，載好後人都還在", async (p) => {
    let go;
    const gate = new Promise((r) => { go = r; });
    await p.route(/\/_next\/static\/.*\.js/, async (r) => { await gate; await r.continue(); });
    await p.goto(URL_, { waitUntil: "commit" });
    await who(p, "媽媽").click();
    await who(p, "小孩").click();
    await who(p, "小孩").click();
    eq(await p.evaluate(() => window.__reReady), false, "還沒載好才算數");
    go();
    await ready(p);
    await p.locator("li.re-pack").first().waitFor();
    eq((await read(p)).packs.map((x) => x.name), ["小孩 2", "小孩", "媽媽"], "先點的");
    // 畫出來之後才存，電腦忙的時候會晚一點點（量過最多 0.2 秒）
    for (let i = 0; i < 20 && !(await saved(p)); i++) await wait(50);
    eq((await saved(p))?.packs.length, 3, "有存");
  }, { fresh: true }],
  ["載完就斷網：照樣加、算、打開小抄", async (p, c) => {
    await add(p, [["爸爸", 600]]);
    await wait(400);
    await c.setOffline(true);
    await add(p, [["媽媽", 600]]);
    const s = await slip(p);
    eq(s.words.filter((w) => /^[\d,]+$/.test(w)), ["500", "2", "100", "2"], "斷網的圖");
  }],
  ["貓的圖和字型都載不到：小抄還是出得來", async (p) => {
    await p.route(/cat-|fonts\.g/, (r) => r.abort());
    await open(p);
    await add(p, [["爸爸", 600]]);
    const s = await slip(p);
    ok(s.words.includes("麻煩換新鈔"), "沒畫出來");
  }, { fresh: true }],
  ["瀏覽器不給存：照樣能用，而且說清楚", async (p) => {
    await p.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("no", "SecurityError"); } }); });
    await open(p);
    await add(p, [["爸爸", 6000]]);
    eq((await agree(p)).paper, [6, 0, 0], "照算");
    ok(await p.getByText("這個瀏覽器不讓網頁存東西").isVisible(), "沒說不能存");
  }, { fresh: true }],
  ["存檔壞掉：打得開，也能重新用", async (p) => {
    for (const bad of ["{", "null", '{"packs":[{"id":"p1","name":9}]}', '{"packs":"x","budget":{}}']) {
      await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, bad]);
      await p.reload(); await ready(p);
      await who(p, "爸爸").click();
      await wait(400); // 測試工具會自己捲動，下一下可能剛好落在同一點，被當成連點
      await pick(p, 0, "600");
      eq((await agree(p)).paper, [0, 1, 1], bad);
    }
  }],
  ["只用鍵盤：加、填、換下一格、開關小抄；按住 Enter 不會一路刪", async (p) => {
    await who(p, "媽媽").focus(); await p.keyboard.press("Enter");
    await who(p, "阿公").focus(); await p.keyboard.press("Enter");
    await amount(p, 0).focus(); await p.keyboard.type("3600"); await p.keyboard.press("Enter");
    eq(await p.evaluate(() => document.activeElement.id), "p1-amount", "Enter 到下一包還沒填的金額");
    await p.keyboard.type("6000"); await p.keyboard.press("Enter");
    eq(await p.evaluate(() => document.activeElement.id), "re-budget", "最後到預算");
    await p.keyboard.type("12000"); await p.keyboard.press("Enter");
    eq((await agree(p)).left, "預算還剩 2,400 元", "預算");
    const btn = p.getByRole("button", { name: "打開給櫃台看的小抄" });
    await btn.focus(); await p.keyboard.press("Enter");
    await p.locator(".re-view img").waitFor();
    for (let i = 0; i < 4; i++) { await p.keyboard.press("Tab"); ok(await p.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest(".re-view")), "游標跑到小抄後面"); }
    await p.keyboard.press("Escape");
    await p.locator(".re-view").waitFor({ state: "detached" });
    ok(await btn.evaluate((el) => el === document.activeElement), "關掉後游標沒回來");
    await add(p, [["小孩", 600], ["小孩", 600], ["小孩", 600]]);
    await row(p, 0).locator(".re-x").focus();
    await p.keyboard.down("Enter"); for (let i = 0; i < 6; i++) await p.keyboard.down("Enter"); await p.keyboard.up("Enter");
    await wait(80);
    eq((await read(p)).packs.length, 4, "按住 Enter 只刪一包");
    ok(await p.evaluate(() => !!document.activeElement.closest(".re-pack")), "刪完游標要留在名單裡");
  }, { desktop: true }],
  ["LINE（iPhone）：存圖走分享選單；沒有分享就教長按", async (p) => {
    await add(p, [["媽媽", 6000]]);
    await slip(p);
    ok((await p.locator(".re-view img").getAttribute("src")).startsWith("data:image/png"), "長按要存得到，圖要是 data 網址");
    await p.evaluate(() => { window.__shared = []; navigator.canShare = () => true; navigator.share = async (d) => { window.__shared.push([Object.keys(d), d.files[0].name, d.files[0].type, d.files[0].size > 1000]); }; });
    await p.getByRole("button", { name: "存成圖" }).click();
    eq(await p.evaluate(() => window.__shared), [[["files"], "換鈔小抄.png", "image/png", true]], "分享出去的");
    await p.evaluate(() => { navigator.canShare = () => false; });
    await p.getByRole("button", { name: "存成圖" }).click();
    await p.getByText("長按圖片試試").waitFor();
  }, { ua: LINE.ios }],
  ["LINE（Android）：畫面不撐破，點得到", async (p) => {
    await add(p, [["媽媽", 6000], ["小孩", 600]]);
    eq(await side(p), 0, "左右會滑");
    await p.getByRole("button", { name: "看小抄" }).click();
    await p.locator(".re-view img").waitFor();
    await p.evaluate(() => { navigator.canShare = undefined; });
    await p.getByRole("button", { name: "存成圖" }).click();
    await p.getByText("長按圖片試試").waitFor();
  }, { ua: LINE.android }],
  ["剛加一包：金額按鈕不會被下緣蓋住（390×720、375×667、360×640）", async (p) => {
    await who(p, "爸爸").click(); await pick(p, 0, "600");
    for (const [w, h] of [[390, 720], [375, 667], [360, 640]]) {
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await who(p, "媽媽").click();
      await wait(350);
      const [a, b] = await p.evaluate(() => [document.querySelector(".re-picks").getBoundingClientRect().bottom, document.querySelector(".re-dock").getBoundingClientRect().top]);
      ok(a <= b + 1, `${w}×${h} 金額按鈕底 ${Math.round(a)}，下緣頂 ${Math.round(b)}`);
      ok(await p.evaluate(() => scrollY) === 0, "畫面自己捲走了");
      await row(p, 0).locator(".re-x").click();
      await wait(400);
    }
  }],
  ["11 種寬度＋橫的：不左右滑，按鈕夠大，小抄整張看得到", async (p) => {
    await add(p, [["岳母", 12300], ["小孩", 99900], ["爸爸", 1250], ["媽媽"]]);
    await thick(p, 2).click();
    await p.locator("#re-budget").fill("99999999"); await p.locator("#re-budget").blur();
    for (const [w, h] of [[320, 568], [360, 640], [375, 667], [390, 720], [430, 860], [600, 900], [768, 1024], [844, 390], [932, 430], [1024, 768], [1280, 720], [1920, 1080]]) {
      await p.setViewportSize({ width: w, height: h });
      await wait(60);
      eq(await side(p), 0, `${w}×${h} 左右會滑`);
      const bad = await p.evaluate(() => [...document.querySelectorAll(".re button")].filter((b) => b.offsetParent && !b.closest("p")).map((b) => [b.textContent || b.getAttribute("aria-label"), b.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 35 || r.left < -0.5 || r.right > innerWidth + 0.5).map(([t, r]) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`));
      eq(bad, [], `${w}×${h} 太小或跑出去的按鈕`);
      const cut = await p.evaluate(() => [...document.querySelectorAll(".re-chip, .re-who button:not(:has(b)), .re-btn, .re-dock span, .re-total, .re-left, .re-tags span")].filter((b) => b.offsetParent && !b.closest(".sr-only") && !b.classList.contains("sr-only") && b.scrollWidth > b.clientWidth + 1 && b.clientWidth).map((b) => b.textContent));
      eq(cut, [], `${w}×${h} 字被切掉`);
      await slip(p);
      const r = await p.evaluate(() => { const a = document.querySelector(".re-view img").getBoundingClientRect(), b = document.querySelector(".re-view-bar").getBoundingClientRect(); return { top: a.top, left: a.left, right: a.right, bottom: a.bottom, w: innerWidth, h: innerHeight, bar: b.bottom, over: !(a.bottom <= b.top + 1 || a.right <= b.left + 1), ratio: a.width / a.height }; });
      ok(r.top >= 0 && r.left >= 0 && r.right <= r.w && r.bottom <= r.h && r.bar <= r.h + 1 && !r.over, `${w}×${h} 小抄被切到 ${JSON.stringify(r)}`);
      ok(Math.abs(r.ratio - 0.8) < 0.01, `${w}×${h} 小抄變形 ${r.ratio}`);
      await closeSlip(p);
    }
  }, { desktop: true }],
  ["手機字放大到 200%：不衝出畫面", async (p) => {
    await add(p, [["爸爸", 1250], ["媽媽"]]);
    for (const [z, w, h] of [[125, 390, 720], [150, 390, 720], [200, 390, 720], [200, 320, 568], [200, 844, 390]]) {
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate((v) => { document.documentElement.style.fontSize = `${v}%`; }, z);
      await wait(80);
      const out = await p.evaluate(() => [...document.querySelectorAll(".re *, .re-notes *")].filter((e) => e.offsetParent && !e.closest(".sr-only, .re-teller, svg") && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.className || e.tagName).slice(0, 5));
      eq(out, [], `${z}% ${w} 寬跑出去`);
      eq(await side(p), 0, `${z}% ${w} 寬左右會滑`);
      const dock = await p.evaluate(() => document.querySelector(".re-dock").offsetHeight / innerHeight);
      ok(dock < 0.31, `${z}% ${w}×${h} 下緣那條佔了畫面 ${Math.round(dock * 100)}%`);
    }
  }],
  ["亂點 250 下：每包、下緣、紙上一直對得起來，重開也一樣", async (p) => {
    let seed = 42;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 250; i++) {
      await p.evaluate(([a, b, c]) => {
        const list = [...document.querySelectorAll(".re button:not(:disabled)")].filter((x) => x.offsetParent);
        const el = list[a % list.length];
        if (b % 5 === 0) { const inp = [...document.querySelectorAll(".re input")]; const t = inp[a % inp.length]; if (t) { t.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(t, ["600", "", "abc", "1250", "36,000", "🐱", "9".repeat(9)][c % 7]); t.dispatchEvent(new Event("input", { bubbles: true })); t.blur(); } }
        else if (!/清空/.test(el.textContent) || b % 7 === 0) el.click();
      }, [rnd(9999), rnd(9999), rnd(9999)]);
      if (i % 25 === 0) { await wait(10); if (await p.locator(".re-view").count()) await p.keyboard.press("Escape"); if (await p.locator(".re-card").count()) await agree(p); }
    }
    await wait(300);
    if (await p.locator(".re-view").count()) await closeSlip(p);
    await wait(200);
    const before = await read(p);
    ok(p.url().includes("/red-envelope"), `跑到別頁：${p.url()}`);
    await p.reload(); await ready(p); await wait(150);
    eq((await read(p)).packs.map((x) => [x.name, x.amount, x.notes]), before.packs.map((x) => [x.name, x.amount, x.notes]), "重開後");
    return `最後 ${before.packs.length} 包`;
  }],
  ["按過下一頁、別的分頁清空之後，再加人，小抄不會自己跳出來", async (p, c) => {
    const none = async (why) => { await wait(250); eq(await p.locator(".re-view").count(), 0, why); };
    await add(p, [["爸爸", 600]]);
    await slip(p);
    await p.goBack(); await p.locator(".re-view").waitFor({ state: "detached" });
    await p.getByRole("button", { name: "清空" }).click();
    await wait(400);
    await p.goForward();
    await none("名單是空的，下一頁不該有小抄");
    await who(p, "媽媽").click(); await amount(p, 0).focus(); await p.keyboard.type("600");
    await none("填金額填到一半，小抄自己跳出來");
    eq(await amount(p, 0).inputValue(), "600", "打的字都在");
    await slip(p);
    const q = await c.newPage(); await open(q);
    await q.getByRole("button", { name: "清空" }).click();
    await p.locator(".re-view").waitFor({ state: "detached" });
    await add(p, [["阿公", 1200]]);
    await none("別的分頁清空後，小抄又自己跳出來");
    await slip(p); await closeSlip(p);
  }],
  ["貼上很長的金額：不會被剪成別的數字", async (p) => {
    const paste = (el, s) => el.evaluate((e, v) => { e.focus(); e.select(); document.execCommand("insertText", false, v); e.blur(); }, s);
    await who(p, "爸爸").click();
    for (const [s, shown, say] of [["NT$ 1,000,000", "NT$ 1,000,000", "最多填到 999,999"], ["              3,600", "3,600", ""], ["NT$ 100,000 元", "100,000", ""]]) {
      await paste(amount(p, 0), s); await wait(30);
      const r = (await agree(p)).packs[0];
      eq(r.amount, shown, `貼「${s}」`); ok(r.say.includes(say), r.say);
    }
    await paste(p.locator("#re-budget"), "NT$ 1,000,000,000 元"); await wait(30);
    ok((await p.locator("#re-left").innerText()).includes("最多填到"), "預算太大要說，不能變成別的數字");
  }],
  ["摘要說得對：填錯不說成沒填，金額只寫一個「元」", async (p) => {
    await add(p, [["爸爸", "-600"], ["媽媽"]]);
    await amount(p, 0).fill("1250元");
    const t = await p.locator(".re-card").innerText();
    ok(t.includes("爸爸的金額還沒填好") && !t.includes("沒有金額"), t);
    ok(t.includes("媽媽這包 1,250 元，鈔票還差 50 元"), t);
  }],
  ["兩個人同名：改一包、刪一包，另一包都不動", async (p) => {
    for (const v of ["600", "1200"]) { await who(p, "").click(); await p.keyboard.type("小明"); await p.keyboard.press("Enter"); await p.keyboard.type(v); await p.evaluate(() => document.activeElement.blur()); }
    await thick(p, 1).click();
    let r = await agree(p);
    eq(r.packs.map((x) => [x.name, x.notes]), [["小明", [1, 0, 2]], ["小明", [0, 0, 6]]], "只改下面那個小明");
    await row(p, 0).locator(".re-x").click();
    r = await agree(p);
    eq(r.packs.map((x) => x.notes), [[0, 0, 6]], "只刪上面那個小明");
    await p.getByRole("button", { name: "復原" }).click();
    eq((await agree(p)).packs.map((x) => x.notes), [[1, 0, 2], [0, 0, 6]], "復原後位置和拆法都一樣");
  }],
  ["4 和單數：小聲提醒，不擋、不用紅字，小抄照出", async (p) => {
    await add(p, [["爸爸", 1500], ["媽媽", 4000], ["小孩", 600]]);
    const r = await agree(p);
    eq([/雙數/.test(r.packs[2].say), /有 4/.test(r.packs[1].say), r.packs[0].say], [true, true, ""], "提醒");
    eq(r.paper, [5, 2, 1], "照樣算");
    eq(await p.locator(".re-say:not([data-soft]), [data-bad], [aria-invalid]").count(), 0, "提醒不能長得像錯誤");
    const s = await slip(p);
    ok(!/雙數|避開/.test(s.words.join("") + s.alt), "提醒不該寫到小抄上");
  }],
  ["三包從頭到尾點六下，畫面不用捲（390×720、375×667、360×640）", async (p) => {
    for (const [w, h] of [[390, 720], [375, 667], [360, 640]]) {
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      const tap = async (el, what) => {
        await wait(420);
        const seen = await el.evaluate((e) => { const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; return e.contains(document.elementFromPoint(x, y)) ? [x, y] : null; });
        ok(seen, `${w}×${h} 看不到「${what}」`);
        await p.mouse.click(...seen);
      };
      for (const [n, v] of [["爸爸", "6,000"], ["媽媽", "3,600"], ["小孩", "600"]]) {
        await tap(who(p, n), n);
        await tap(row(p, 0).locator(".re-picks").getByRole("button", { name: v, exact: true }), `${n} ${v}`);
      }
      eq((await agree(p)).dock, [9, 2, 2], `${w}×${h} 點完六下`);
      eq(await p.evaluate(() => scrollY), 0, "畫面自己捲走了");
      await p.getByRole("button", { name: "清空" }).click();
    }
  }],
  ["手機打完金額按 Enter：到下一包沒填的，都填了就收鍵盤，不會被帶走", async (p) => {
    await add(p, [["爸爸"], ["媽媽", 600], ["小孩"]]);
    await p.evaluate(() => { const m = matchMedia.bind(window); window.matchMedia = (q) => (q === "(hover: hover)" ? { matches: false } : m(q)); });
    await amount(p, 0).focus(); await p.keyboard.type("600"); await p.keyboard.press("Enter");
    eq(await p.evaluate(() => document.activeElement.id), "p1-amount", "跳過已經填好的媽媽");
    await p.keyboard.type("6000"); await p.keyboard.press("Enter");
    eq(await p.evaluate(() => document.activeElement === document.body), true, "都填好了就放開");
    // Safari 選字時按的 Enter：isComposing 是 false，keyCode 是 229
    await row(p, 0).locator(".re-name").focus();
    await p.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true, cancelable: true })));
    eq(await p.evaluate(() => document.activeElement.className), "re-name", "選字按 Enter 就跳走了");
  }],
  ["手機鍵盤跳出來：下緣那條不會蓋住正在打的那格", async (p) => {
    await add(p, [["爸爸", 6000], ["媽媽", 3600], ["小孩", 600]]);
    await wait(400);
    await p.setViewportSize({ width: 390, height: 390 });
    for (const i of [0, 1, 2]) {
      await amount(p, i).focus();
      await wait(80);
      const [a, d] = await amount(p, i).evaluate((e) => [e, document.querySelector(".re-dock")].map((x) => { const b = x.getBoundingClientRect(); return [b.top, b.bottom]; }));
      ok(a[1] <= d[0] || a[0] >= d[1], `第 ${i + 1} 包的金額被蓋住：${a.map(Math.round)}，下緣 ${d.map(Math.round)}`);
      await p.evaluate(() => document.activeElement.blur());
    }
  }],
  ["復原那條：整句看得到，也不會蓋到叉叉", async (p) => {
    for (const w of [320, 390]) {
      await p.setViewportSize({ width: w, height: 720 });
      await add(p, [["爸爸", 600], ["媽媽", 600], ["阿公", 600]]);
      for (const name of ["小孩", "姪子的女朋友的弟弟的同學小明第二位那個"]) {
        await who(p, "").click(); await row(p, 0).locator(".re-name").fill(name);
        await wait(420); await row(p, 0).locator(".re-x").click(); await wait(60);
        const r = await p.evaluate(() => { const s = document.querySelector(".re-toast span"), b = document.querySelector(".re-toast").getBoundingClientRect(), x = document.querySelector(".re-x").getBoundingClientRect(); return { cut: s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1, right: b.right, left: b.left, x: x.left, text: s.textContent }; });
        ok(!r.cut && r.text.includes(name), `${w} 寬：「${r.text}」被切掉`);
        ok(r.left >= 0 && r.right <= r.x + 1, `${w} 寬：蓋到叉叉，${Math.round(r.right)} > ${Math.round(r.x)}`);
      }
      await p.getByRole("button", { name: "清空" }).click(); await wait(420);
    }
  }],
  ["320 寬：最大的金額也整個看得到", async (p) => {
    await p.setViewportSize({ width: 320, height: 568 });
    await add(p, [["媽媽", 999999], ["爸爸", 100000]]);
    eq(await p.locator(".re-money input").evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.value)), [], "被剪掉的金額");
  }],
  ["電腦上用滑鼠刪：畫面不跳；範例會說是範例，按復原就回到空白", async (p) => {
    await p.getByRole("button", { name: "放三包範例看看" }).click();
    await p.getByText("這三包是範例").waitFor();
    await p.getByRole("button", { name: "復原" }).click();
    ok(await p.locator(".re-why").isVisible(), "復原後要回到空白");
    await add(p, Array.from({ length: 12 }, () => ["小孩", 600]));
    await p.evaluate(() => scrollTo({ top: 500, behavior: "instant" }));
    const box = await row(p, 2).locator(".re-x").boundingBox();
    await p.mouse.click(box.x + 10, box.y + 10);
    await wait(700);
    eq((await read(p)).packs.length, 11, "刪一包");
    eq(await p.evaluate(() => scrollY), 500, "畫面跳走了");
  }, { desktop: true }],
  ["存成圖連點五下只下載一張；過一會兒再按，還可以再存", async (p) => {
    await add(p, [["爸爸", 600]]);
    await slip(p);
    const got = []; p.on("download", (d) => got.push(d.suggestedFilename()));
    const save = p.getByRole("button", { name: "存成圖" });
    for (let i = 0; i < 5; i++) await save.dispatchEvent("click");
    await p.getByText("圖開始下載了").waitFor();
    await wait(1700);
    eq(got, ["換鈔小抄.png"], "連點五下");
    await save.click(); await wait(500);
    eq(got.length, 2, "再存一次");
  }, { desktop: true }],
  ["公告和過年日期：寫還沒公告、有查證日和來源，初一是 2/6", async (p) => {
    const t = await p.locator(".re-notes").innerText();
    for (const s of ["還沒公告", "2026/12/23 查的", "除夕 2/5（五）", "初一 2/6（六）", "十二月廿九", "正月初一"]) ok(t.includes(s), `沒有「${s}」`);
    for (const s of ["455", "2/9", "2/13", "100 張"]) ok(!t.includes(s), `出現往年的「${s}」`);
    const links = await p.locator(".re-notes a").evaluateAll((l) => l.map((a) => a.href));
    eq(links, ["https://www.cbc.gov.tw/tw/lp-302-1.html", "https://www.cwa.gov.tw/Data/astronomy/2027cal.pdf", "https://www.hko.gov.hk/en/gts/astron2027/files/2027cal02.pdf"], "來源");
  }],
];

// ── 跑 ────────────────────────────────────────────────

const browser = await pw[which].launch(which === "chromium" ? { args: ["--mute-audio"] } : which === "firefox" ? { firefoxUserPrefs: { "media.volume_scale": "0.0" } } : {});
const list = CASES.filter(([n]) => n.includes(only));
let bad = 0;
async function one([name, fn, o = {}]) {
  const c = await browser.newContext({ viewport: o.desktop ? { width: 1280, height: 900 } : PHONE, locale: "zh-TW", timezoneId: "Asia/Taipei", ...(o.ua && { userAgent: o.ua }), ...(!o.desktop && { hasTouch: true, ...(which !== "firefox" && { isMobile: true }) }) });
  c.setDefaultTimeout(Number(process.env.PATIENCE ?? (which === "chromium" ? 8000 : 20_000)));
  const errors = [];
  const watch = (p) => { p.on("pageerror", (e) => errors.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_|NetworkError|downloadable font|Cross-Origin Request|due to access control/i.test(m.text())) errors.push(m.text().slice(0, 200)); }); };
  c.on("page", watch);
  await c.addInitScript(() => {
    const was = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { if (s === "麻煩換新鈔") window.__drawn = []; window.__drawn?.push(s); return was.call(this, s, ...a); };
  });
  const t = Date.now();
  try {
    const p = await c.newPage();
    if (!o.fresh) await open(p);
    const more = await fn(p, c);
    if (errors.length) throw new Miss(`瀏覽器報錯：${[...new Set(errors)].join("｜")}`);
    console.log(`✔ ${name}${more ? `：${more}` : ""}（${((Date.now() - t) / 1000).toFixed(1)}s）`);
  } catch (e) {
    bad++;
    console.log(`✖ ${name}\n    ${e instanceof Miss ? e.message : String(e.message).split("\n").slice(0, 4).join("\n    ")}`);
  } finally {
    await c.close().catch(() => {});
  }
}
// 瀏覽器剛開很慢，先暖身，不然頭幾項會等到逾時。這一頁留著不關：Firefox 關掉最後一個視窗會整個結束
await (await browser.newPage()).goto(URL_, { timeout: 60_000 });
const queue = [...list];
await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, async () => { while (queue.length) await one(queue.shift()); }));
await browser.close();
console.log(`${which}：${list.length - bad}／${list.length} 通過`);
process.exitCode = bad ? 1 : 0;
