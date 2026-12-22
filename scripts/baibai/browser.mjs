// 用真的瀏覽器走一遍過年拜拜小抄。先 npm run build，開 node scripts/preview.mjs 4368，再跑：
// node scripts/baibai/browser.mjs [http://127.0.0.1:4368] [chromium|webkit|firefox] [只跑名字含這個字的，用逗號隔開]
// Playwright 不在這個專案裡，用 PLAYWRIGHT_PATH 指到裝好的 playwright/index.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const [base = "http://127.0.0.1:4368", engine = "chromium", only = ""] = process.argv.slice(2);
const pw = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : "playwright");
const AXE = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const URL_ = `${base}/baibai`;
const KEY = "baibai:2027:v1";
const LANES = Number(process.env.LANES ?? 3);
/** 一次開太多分頁會把電腦塞爆，分批做 */
const inTurns = async (items, f, size = LANES) => { for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(f)); };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const LINE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.20.0";

// 測試一律靜音。WebKit 沒有這個開關，這頁本身也沒有聲音
const MUTE = { chromium: { args: ["--mute-audio"] }, firefox: { firefoxUserPrefs: { "media.volume_scale": "0" } } };
const browser = await pw[engine].launch(MUTE[engine]);
let pass = 0;
const bad = [];
const check = (ok, name, extra = "") => { if (ok) pass += 1; else { bad.push(name); console.log(`✖ ${name} ${extra}`); } };

async function open(opts = {}, hash = "", before) {
  const c = await browser.newContext({ locale: "zh-TW", timezoneId: "Asia/Taipei", ...PHONE, ...opts });
  c.setDefaultTimeout(15_000);
  const p = await c.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_INTERNET|ERR_FAILED|downloadable font/.test(m.text()) && p.errors.push(m.text()));
  await p.addInitScript(() => { window.print = () => { window.printed = (window.printed ?? 0) + 1; }; });
  await before?.(p, c);
  // 等到能用就開始，不等外面的字型；整台電腦很忙的時候才不會誤判
  await p.goto(URL_ + hash, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await p.waitForSelector(".bb[data-ready]", { timeout: 20_000 });
  return p;
}
const done = async (p, name) => { check(p.errors.length === 0, `${name}：沒有程式錯誤`, p.errors.join(" | ").slice(0, 400)); await p.context().close(); };
const day = (p, name) => p.locator(".bb-day", { hasText: name }).first().click();
const tab = (p, name) => p.locator(".bb-tab", { hasText: name }).click();
const item = (p, name) => p.locator(".bb-one .bb-item").filter({ has: p.locator("b", { hasText: new RegExp(`^${name}$`) }) });
const isOn = (p, name) => item(p, name).locator("input").isChecked();
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

const jobs = {
  async 主流程() {
    const p = await open();
    check((await p.locator(".bb-first").innerText()).startsWith("家裡長輩說的優先"), "頁首第一句是家裡長輩說的優先");
    const dates = await p.locator(".bb-day input").evaluateAll((l) => l.map((i) => i.getAttribute("aria-label")));
    check(JSON.stringify(dates) === JSON.stringify(["送神，1 月 31 日星期日，農曆十二月廿四", "除夕，2 月 5 日星期五，農曆十二月廿九", "初一，2 月 6 日星期六，農曆正月初一", "初四接神，2 月 9 日星期二，農曆正月初四", "初五，2 月 10 日星期三，農曆正月初五", "天公生，2 月 14 日星期日，農曆正月初九"]), "六個日子的日期", JSON.stringify(dates));
    await day(p, "送神");
    check((await p.locator(".bb-title").innerText()).includes("1/31（日）"), "選送神看到 1/31");
    await day(p, "除夕");
    check((await p.locator("h2").first().innerText()) === "要準備 3 桌", "除夕寫三桌");
    await tab(p, "地基主");
    const facts = await p.locator(".bb-facts").innerText();
    check(/中午過後，下午 5 點前/.test(facts) && /多數說法/.test(facts), "地基主看得到時段和標示", facts);
    check((await item(p, "白飯").innerText()).includes("2"), "地基主白飯 2 碗");
    await item(p, "白飯").click();
    check(await isOn(p, "白飯"), "地基主的飯勾起來");
    check(await p.locator(".bb-tool .bb-piece[data-done]").count() === 1, "桌面圖上那碗飯也打勾");
    await tab(p, "祖先");
    check(!(await isOn(p, "白飯")), "切到祖先桌，飯沒有跟著勾");
    await item(p, "白飯").click();
    await tab(p, "地基主");
    await item(p, "白飯").click();
    await tab(p, "祖先");
    check(await isOn(p, "白飯"), "地基主取消，祖先那碗還勾著");
    await tab(p, "地基主");
    check(!(await isOn(p, "白飯")), "切回來狀態是對的");
    await p.locator(".bb-tool .bb-piece", { hasText: "雞腿" }).click();
    check(await isOn(p, "雞腿"), "點桌面圖，清單也勾");
    await p.click(".bb-bar-main");
    check(await p.locator(".bb-group").count() === 3, "買菜清單分三桌");
    check((await p.locator(".bb-whole-top").innerText()).includes("還差 20 樣"), "還差幾樣有算對", await p.locator(".bb-whole-top").innerText());
    await p.click(".bb-bar-main");
    check(await isOn(p, "雞腿"), "看完買菜清單回來，停在同一桌");
    await p.reload(); await p.waitForSelector(".bb[data-ready]");
    check(await isOn(p, "雞腿"), "重新整理還在");
    await p.click(".bb-bar button:has-text('列印')");
    await p.click("text=印除夕");
    check(await p.evaluate(() => window.printed) === 1, "按了有叫出列印");
    await p.goto(`${base}/tools`); await p.goBack(); await p.waitForSelector(".bb[data-ready]");
    check(await isOn(p, "雞腿"), "上一頁回來還在");
    await done(p, "主流程");
  },

  async 每桌同名都不互相影響() {
    const p = await open({}, "", (x) => x.clock.install({ time: new Date("2027-02-05T10:00:00+08:00") }));
    for (const name of ["送神", "除夕", "初一", "初四接神", "初五", "天公生"]) {
      await day(p, name);
      const tabs = await p.locator(".bb-tab").count();
      for (let i = 0; i < Math.max(1, tabs); i++) {
        if (tabs) await p.locator(".bb-tab").nth(i).click();
        await p.locator(".bb-one .bb-item label").first().click();
        const s = await saved(p);
        check(new Set(s.done).size === s.done.length, `${name} 第 ${i + 1} 桌沒有重複記`);
      }
    }
    const s = await saved(p);
    check(s.done.length === 13, "六天 13 桌各勾一樣，剛好 13 個", s.done.join());
    check((await p.locator(".bb-away").innerText()) === "還有 9 天", "除夕當天看天公生，還有 9 天");
    await day(p, "除夕");
    check((await p.locator(".bb-away").innerText()) === "就是今天", "除夕當天寫就是今天");
    await done(p, "同名");
  },

  async 照我家的改() {
    const p = await open({}, "#d=eve&t=eve-ground");
    await p.click("text=照我家的改");
    await p.click("[aria-label='白飯少一碗']");
    await p.click("[aria-label='家常菜多一樣']");
    await p.click("[aria-label='湯不擺']");
    const add = async (v) => { await p.fill("#bb-own", v); await p.press("#bb-own", "Enter"); };
    await add("   ");
    check((await p.locator("#bb-own-bad").innerText()) === "先打名字，例如：滷蛋", "空白名字有提醒");
    await add("滷蛋🥚");
    await add("阿嬤".repeat(200));
    check((await p.locator(".bb-toast").innerText()).includes("只留前面 20 個字"), "超長名字有說只留 20 個字");
    await add("A".repeat(300));
    await add("👨‍👩‍👧‍👦".repeat(40));
    await add("<script>alert(1)</script>");
    check(await wide(p) <= 0, "超長名字沒有撐破畫面", String(await wide(p)));
    await p.click("text=改好了");
    check(await item(p, "湯").count() === 0, "不擺的從清單拿掉");
    check((await item(p, "白飯").locator(".bb-qty").innerText()).includes("1"), "白飯改成 1 碗");
    check(await p.locator(".bb-item", { hasText: "滷蛋🥚" }).count() === 1, "自己加的有出現");
    check(await wide(p) <= 0, "改完沒有撐破畫面");
    for (let i = 0; i < 12; i++) await p.locator(".bb-item label").first().click({ delay: 0 });
    check(!(await p.locator(".bb-item input").first().isChecked()), "連點 12 下，剛好回到沒勾");
    await p.locator(".bb-item label").first().click();
    await p.click("text=除夕的勾全部拿掉");
    check(await p.locator(".bb-item[data-done]").count() === 0, "清掉勾");
    await p.click("text=復原");
    check(await p.locator(".bb-item[data-done]").count() === 1, "復原回得來");
    await p.click("text=除夕改回一開始的樣子");
    check(await item(p, "湯").count() === 1 && await p.locator(".bb-item", { hasText: "滷蛋" }).count() === 0, "還原成一開始");
    await p.click("text=復原");
    check(await p.locator(".bb-item", { hasText: "滷蛋" }).count() === 1, "還原也能復原");
    await done(p, "照我家的改");
  },

  async 有些人家才拜的那桌() {
    const p = await open({}, "#d=eve");
    await tab(p, "天公");
    check(!(await p.locator(".bb-use input").isChecked()), "天公預設沒開");
    await item(p, "麵線").click();
    check(await p.locator(".bb-use input").isChecked(), "動手勾了就自動算有拜");
    check((await p.locator("h2").first().innerText()) === "要準備 4 桌", "桌數變四桌");
    await tab(p, "祖先");
    await p.locator(".bb-use").click();
    check((await p.locator("h2").first().innerText()) === "要準備 3 桌", "關掉祖先，桌數少一桌");
    check(!(await p.locator(".bb-paper h3").allInnerTexts()).includes("拜祖先"), "關掉的那桌不印");
    for (const t of ["神明", "地基主", "天公"]) { await tab(p, t); await p.locator(".bb-use").click(); }
    check((await p.locator("h2").first().innerText()) === "這天沒有要拜的", "全關也有話說");
    await p.click(".bb-bar-main");
    check((await p.locator(".bb-whole-top").innerText()) === "今天沒有要買的。", "全關時買菜清單是空的");
    await done(p, "有些人家");
  },

  async 關掉一桌別桌跟著變() {
    const p = await open({}, "#d=eve&t=eve-elder");
    const meat = "三牲（雞、豬肉、魚）";
    check((await item(p, meat).innerText()).includes("神明那桌拜完，煮熟切好端過來"), "祖先的三牲，平常從神明那桌端過來");
    await tab(p, "神明"); await p.locator(".bb-use").click(); await tab(p, "祖先");
    check(!/不用買|端過來/.test(await item(p, meat).innerText()), "神明那桌不拜，祖先的三牲就不寫不用買", await item(p, meat).innerText());
    await p.click(".bb-bar-main");
    const shop = await p.locator(".bb-group", { hasText: "祖先" }).locator(".bb-list").first().innerText();
    check(shop.includes("三牲"), "買菜清單裡有祖先的三牲", shop.replace(/\s+/g, " "));
    await p.click(".bb-bar-main");
    await tab(p, "祖先"); await p.locator(".bb-use").click();
    await day(p, "初一");
    check(!(await item(p, "春飯").innerText()).includes("不用買"), "除夕沒擺，初一的春飯要自己準備");
    for (const x of ["神明", "祖先"]) { await tab(p, x); await p.locator(".bb-use").click(); }
    await day(p, "初五");
    check((await p.locator(".bb-none").innerText()) === "除夕和初一都沒擺這幾樣，今天不用收。", "都沒擺，初五就沒東西收");
    await p.reload(); await p.waitForSelector(".bb[data-ready]");
    check(await p.locator(".bb-none").count() === 1, "重新整理還是一樣");
    await done(p, "關掉一桌");
  },

  async 用火的提醒() {
    const p = await open();
    for (const name of ["送神", "除夕", "初一", "初四接神", "初五", "天公生"]) {
      await day(p, name);
      const tabs = await p.locator(".bb-tab").count();
      for (let i = 0; i < Math.max(1, tabs); i++) {
        if (tabs) await p.locator(".bb-tab").nth(i).click();
        const fire = await p.locator(".bb-others li", { hasText: "用火" }).count();
        const clear = (await p.locator(".bb-who").innerText()) === "把供品收下來";
        check(fire === (clear ? 0 : 1), `${name} 第 ${i + 1} 桌${clear ? "收桌，不用寫" : "有"}用火提醒`);
        // 開頭那句也要看得到誰說的
        if (await p.locator(".bb-lead").count()) check(await p.locator(".bb-lead a").count() > 0, `${name} 第 ${i + 1} 桌開頭那句有出處`);
      }
      const paper = await p.locator(".bb-paper").innerText();
      check(paper.includes("香和蠟燭放穩") === (name !== "初五"), `${name}的紙本${name === "初五" ? "只有收桌，不用寫" : "也有"}用火提醒`);
    }
    await day(p, "除夕");
    await p.click("text=燒金紙、爐火看這裡");
    await p.waitForTimeout(900);
    const y = await p.locator("#bb-fire").evaluate((e) => [e.getBoundingClientRect().top, document.querySelector("body > header").getBoundingClientRect().bottom, innerHeight]);
    check(y[0] >= y[1] - 1 && y[0] < y[2] / 2, "點了會捲到用火那段，標題沒被頁首蓋住", y.join());
    const foot = await p.locator(".bb-foot dl").innerText();
    for (const x of ["用金爐", "一桶水", "管委會", "1,200 元到 10 萬元", "離開廚房前先關火", "環保局或清潔隊"]) check(foot.includes(x), `用火那段有「${x}」`);
    await done(p, "用火");
  },

  async 列印內容() {
    const p = await open({}, "#d=eve&t=eve-ground");
    await item(p, "白飯").click();
    await p.emulateMedia({ media: "print", colorScheme: "light" });
    const seen = await p.evaluate(() => {
      const vis = (q) => [...document.querySelectorAll(q)].some((e) => e.getClientRects().length > 0);
      return { header: vis("body > header"), footer: vis("body > footer"), tool: vis(".bb-tool"), foot: vis(".bb-foot"), paper: vis(".bb-paper"), text: document.querySelector(".bb-paper").innerText };
    });
    check(seen.paper && !seen.header && !seen.footer && !seen.tool && !seen.foot, "只印那一張，選單和按鈕不印", JSON.stringify({ ...seen, text: 0 }));
    for (const x of ["除夕", "2027/2/5（五）", "農曆十二月廿九", "要準備 3 桌", "拜神明", "拜地基主", "拜祖先", "中午過後，下午 5 點前", "2 碗", "多數說法", "沒有共識", "也有人這樣", "中央氣象署", "人事行政總處", "香港天文台", "家裡長輩說的優先", "不用買，神明那桌拜完，煮熟切好端過來", "整天共 2 碗", "3 桌都要"]) check(seen.text.includes(x), `紙上有「${x}」`);
    const ticks = await p.evaluate(() => {
      const li = [...document.querySelectorAll(".bb-paper .bb-pside li")];
      const rice = li.filter((x) => x.innerText.startsWith("白飯")).map((x) => !!x.querySelector(".bb-tick path"));
      return { rice, n: li.filter((x) => x.querySelector(".bb-tick path")).length };
    });
    check(JSON.stringify(ticks) === JSON.stringify({ rice: [true, false], n: 1 }), "紙上只有地基主的飯打勾", JSON.stringify(ticks));
    await p.emulateMedia({ media: "screen" });
    if (engine === "chromium") {
      const pages = async (name, hash, act) => {
        const q = await open({}, hash); await act?.(q);
        const pdf = (await q.pdf({ preferCSSPageSize: true })).toString("latin1");
        const n = (pdf.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
        await q.context().close(); return [name, n];
      };
      const got = Object.fromEntries(await Promise.all([
        ...["send", "eve", "first", "fourth", "fifth", "sky"].map((d) => pages(d, `#d=${d}`)),
        ...[1, 8].map((n) => pages(`own${n}`, "#d=eve&t=eve-ground", async (q) => {
          await q.click("text=照我家的改");
          for (let i = 0; i < n; i++) { await q.fill("#bb-own", `滷蛋${i}`); await q.press("#bb-own", "Enter"); }
        })),
        pages("all", "", async (q) => { await q.click(".bb-bar button:has-text('列印')"); await q.click("text=六天都印"); }),
      ]));
      check(JSON.stringify(got) === JSON.stringify({ send: 1, eve: 1, first: 1, fourth: 1, fifth: 1, sky: 1, own1: 1, own8: 2, all: 6 }), "每天印一張，六天六張；除夕多加一樣還是一張", JSON.stringify(got));
    }
    await done(p, "列印");
  },

  async 傳給家人() {
    const p = await open({}, "#d=eve&t=eve-ground", async (x) => x.addInitScript(() => {
      window.shared = []; delete Navigator.prototype.share;
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.shared.push(t); } }, configurable: true });
    }));
    await item(p, "白飯").click();
    await p.click(".bb-bar button:has-text('傳給家人')");
    await p.click("text=傳除夕的清單");
    await p.waitForSelector("text=清單複製好了");
    const text = await p.evaluate(() => window.shared[0]);
    check(text.includes("除夕 2/5（五）") && text.includes("✓ 白飯　2 碗") && text.includes("□ 雞腿"), "傳出去的字看得懂");
    const hash = text.match(/baibai(#\S+)/)?.[1];
    check(!!hash, "有帶連結");
    const q = await open({}, hash);
    check(await isOn(q, "白飯") && new URL(q.url()).hash === "", "家人打開就是同一份，網址收乾淨");
    await item(q, "雞腿").click();
    await q.goto(URL_ + hash); await q.reload(); await q.waitForSelector(".bb[data-ready]");
    check(await q.locator("text=收到一份除夕的清單").count() === 1, "自己也改過時先問");
    check(await isOn(q, "雞腿"), "還沒選之前，自己的先留著");
    await q.click("text=留我的");
    check(await isOn(q, "雞腿"), "留我的");
    await q.evaluate((h) => { location.hash = h; }, hash);
    await q.click("text=用收到的");
    check(!(await isOn(q, "雞腿")) && await isOn(q, "白飯"), "用收到的");
    await q.click("text=復原");
    check(await isOn(q, "雞腿"), "用了也能復原");
    await done(p, "傳出"); await done(q, "收到");
    const r = await open({}, "#d=eve&t=eve-ground", async (x) => x.addInitScript(() => {
      delete Navigator.prototype.share;
      Object.defineProperty(navigator, "clipboard", { value: { writeText: () => new Promise(() => {}) }, configurable: true });
      document.execCommand = () => false;
    }));
    await r.click(".bb-bar button:has-text('傳給家人')"); await r.click("text=傳除夕的清單");
    await r.waitForSelector("text=這裡複製不了", { timeout: 8000 });
    for (const [width, height] of [[320, 568], [568, 320]]) {
      await r.setViewportSize({ width, height });
      const top = await r.evaluate(() => [document.querySelector(".bb-pop").getBoundingClientRect().top, document.querySelector("body > header").getBoundingClientRect().bottom]);
      check(top[0] >= top[1], `${width}×${height} 小視窗沒有頂出畫面`, top.join());
    }
    const box = await r.locator(".bb-pop textarea").inputValue();
    check(box.includes("【地基主】") && box.includes("/baibai"), "複製被擋住，整段字攤開來可以自己選");
    await r.locator(".bb-pop textarea").focus();
    check(await r.evaluate(() => { const e = document.querySelector(".bb-pop textarea"); return e.selectionEnd - e.selectionStart === e.value.length; }), "點一下就全選");
    await r.click("text=關掉");
    check(await r.locator(".bb-pop").count() === 0, "看完可以關掉");
    await done(r, "複製被擋");
  },

  async LINE裡面() {
    const p = await open({ userAgent: LINE_UA, viewport: { width: 375, height: 620 } }, "#d=eve&t=eve-ground");
    const h2 = await p.locator("h2").first().boundingBox();
    const bar = await p.locator(".bb-bar-in").boundingBox();
    check(h2.y + h2.height <= bar.y + 4, "矮畫面第一眼就看到要準備幾桌", `${h2.y + h2.height} / ${bar.y}`);
    await item(p, "白飯").click();
    await day(p, "天公生"); await item(p, "麵線").click(); await day(p, "除夕");
    await p.click(".bb-bar button:has-text('列印')");
    const href = await p.locator("text=用瀏覽器打開").getAttribute("href");
    check(/^\?openExternalBrowser=1#d=eve&t=eve-ground&all=1&s=/.test(href), "LINE 裡給一個用瀏覽器打開的連結，勾好的帶著走", href);
    const q = await open({}, ""); await q.goto(`${URL_}${href}`); await q.waitForSelector(".bb[data-ready]");
    check(await isOn(q, "白飯"), "換到瀏覽器，勾還在");
    await day(q, "天公生");
    check(await isOn(q, "麵線"), "別天勾的也一起帶過去，六天都印才不會漏");
    await q.context().close();
    await done(p, "LINE");
  },

  async 存不進去和壞掉的存檔() {
    const p = await open({}, "", (x) => x.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error("full"); }; Storage.prototype.getItem = () => { throw new Error("no"); }; }));
    check(await p.locator("text=這個瀏覽器不讓網頁存東西").count() === 1, "存不了有說");
    await p.locator(".bb-item label").first().click();
    check(await p.locator(".bb-item[data-done]").count() === 1, "存不了還是能勾");
    await done(p, "存不了");
    // 本來存得進去，後來滿了：切到背景再回來，不能被舊存檔蓋掉
    const f = await open();
    await f.locator(".bb-item label").nth(0).click();
    await f.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("full"); }; });
    await f.locator(".bb-item label").nth(1).click();
    await f.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await f.waitForTimeout(100);
    check(await f.locator(".bb-item[data-done]").count() === 2, "存檔滿了，切出去再回來，剛勾的還在", String(await f.locator(".bb-item[data-done]").count()));
    await done(f, "存檔滿了");
    for (const junk of ["{", "[]", '{"day":"x","done":"y","own":{"a":1}}', '{"day":"sky","at":{"sky":"eve-god"}}']) {
      const q = await open({}, "", (x) => x.addInitScript(([k, v]) => { if (!sessionStorage.seen) { localStorage.setItem(k, v); sessionStorage.seen = 1; } }, [KEY, junk]));
      check(await q.locator(".bb-item").count() > 3, `壞存檔 ${junk.slice(0, 20)} 照樣打得開`);
      await done(q, "壞存檔");
    }
  },

  async 兩個分頁() {
    const p = await open({}, "#d=eve&t=eve-ground");
    const q = await p.context().newPage();
    await q.goto(URL_); await q.waitForSelector(".bb[data-ready]");
    await day(q, "天公生");
    await item(p, "白飯").click();
    await q.waitForTimeout(200);
    check((await q.locator(".bb-when").innerText()).startsWith("天公生"), "另一個分頁沒有被帶走");
    await day(q, "除夕");
    check(await isOn(q, "白飯"), "另一個分頁的勾有同步");
    await done(p, "兩個分頁");
  },

  async 慢網路和斷網() {
    // 程式晚 4 秒才到，人已經開始點了
    const c = await browser.newContext({ locale: "zh-TW", ...PHONE });
    const p = await c.newPage();
    await p.route(/_next\/static\/.*\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); await r.continue(); });
    await p.goto(URL_, { waitUntil: "commit" });
    await p.waitForSelector(".bb-item");
    await p.locator(".bb-item label", { hasText: "發糕" }).click();
    check(await p.locator(".bb[data-ready]").count() === 0, "（這時程式真的還沒到）");
    await p.waitForSelector(".bb[data-ready]", { timeout: 15000 });
    check(await isOn(p, "發糕"), "還沒載完就點的，載完還在");
    await c.setOffline(true);
    await day(p, "初一"); await tab(p, "祖先");
    await p.locator(".bb-one .bb-item label").first().click();
    check((await p.locator(".bb-title").innerText()).includes("2/6（六）") && await p.locator(".bb-item[data-done]").count() === 1, "斷網後照樣能換天、換桌、勾");
    check(await p.locator(".bb-cat img").first().evaluate((i) => i.naturalWidth > 0), "貓有載到");
    await c.close();
    const c2 = await browser.newContext({ locale: "zh-TW", ...PHONE });
    const q = await c2.newPage();
    await q.route(/_next\/static\/.*\.js/, async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); await r.continue(); });
    await q.goto(URL_, { waitUntil: "commit" }); await q.waitForSelector(".bb-day");
    await q.locator(".bb-day", { hasText: "天公生" }).click();
    await q.waitForSelector(".bb[data-ready]", { timeout: 15000 });
    check((await q.locator(".bb-title").innerText()).includes("2/14（日）"), "還沒載完就選的日子，載完會照選的");
    await c2.close();
    const c3 = await browser.newContext({ javaScriptEnabled: false, ...PHONE });
    const r = await c3.newPage(); await r.goto(URL_);
    const t = await r.locator("body").innerText();
    check(["2027/1/31（日）", "2027/2/14（日）", "要準備 3 桌", "拜神明"].every((x) => t.includes(x)), "沒有 JavaScript 也看得到日期和除夕第一桌");
    await c3.close();
  },

  async 鍵盤() {
    const p = await open({ viewport: { width: 1280, height: 800 }, hasTouch: false }, "#d=eve");
    await p.locator(".bb-day input").nth(1).focus();
    await p.keyboard.press("ArrowRight");
    check((await p.locator(".bb-title").innerText()).includes("初一"), "方向鍵換天");
    await p.keyboard.press("ArrowLeft");
    await p.keyboard.press("Tab"); await p.keyboard.press("ArrowRight");
    check((await p.locator(".bb-who").innerText()) === "拜地基主", "方向鍵換桌", await p.locator(".bb-who").innerText());
    await p.locator(".bb-item input").first().focus(); await p.keyboard.press("Space");
    check(await p.locator(".bb-item input").first().isChecked(), "空白鍵打勾");
    const line = await p.locator(".bb-item .bb-box").first().evaluate((e) => getComputedStyle(e).outlineStyle);
    check(line === "solid", "鍵盤停在哪看得到");
    const hidden = await p.evaluate(() => [...document.querySelectorAll("[aria-hidden=true] a, [aria-hidden=true] button, [aria-hidden=true] input")].filter((e) => e.tabIndex >= 0).length);
    check(hidden === 0, "桌面圖不會多出一堆 Tab");
    await p.locator(".bb-bar button", { hasText: "列印" }).click(); await p.keyboard.press("Escape");
    check(await p.locator(".bb-pop").count() === 0, "Esc 關掉小視窗");
    await p.locator(".bb-bar button", { hasText: "列印" }).click();
    if (engine !== "webkit") { await p.keyboard.press("Tab"); check(await p.evaluate(() => document.activeElement.textContent) === "印除夕", "打開小視窗，按 Tab 就到裡面的按鈕"); }
    await p.locator(".bb-title h2").click();
    check(await p.locator(".bb-pop").count() === 0, "點外面也會關掉小視窗");
    await done(p, "鍵盤");
    // 一路按 Tab，停到的東西不能整個躲在頁首或底下那條後面
    await inTurns([[375, 740], [1280, 800], [740, 360]], async ([width, height]) => {
      const q = await open({ viewport: { width, height }, hasTouch: false }, "#d=eve&t=eve-god");
      await q.addStyleTag({ content: "html{scroll-behavior:auto !important}" });
      const lost = new Set();
      for (const key of ["Tab", "Shift+Tab"]) for (let i = 0; i < 45; i++) {
        await q.keyboard.press(key);
        // 電腦很忙時瀏覽器可能一直不畫下一格，最多等 0.1 秒就量
        await q.evaluate(() => Promise.race([new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), new Promise((ok) => setTimeout(ok, 100))]));
        const r = await q.evaluate(() => {
          const e = document.activeElement;
          if (!e?.closest(".bb") || e.closest(".bb-bar")) return "";
          const box = (e.matches(".bb-hide") ? e.closest("label") : e).getBoundingClientRect();
          const bar = document.querySelector(".bb-bar-in").getBoundingClientRect(); const head = document.querySelector("body > header").getBoundingClientRect();
          const under = box.top >= bar.top - 2 && box.bottom <= bar.bottom + 12;
          return under || box.bottom <= head.bottom + 2 || box.top > innerHeight ? (e.getAttribute("aria-label") ?? e.innerText ?? "").slice(0, 16) || e.className : "";
        });
        if (r) lost.add(`${key} ${r}`);
      }
      check(lost.size === 0, `${width}×${height} 鍵盤停到的地方都看得到`, [...lost].slice(0, 6).join("；"));
      await done(q, `鍵盤 ${width}×${height}`);
    });
  },

  async 各種大小() {
    const sizes = [[320, 568], [360, 640], [375, 620], [390, 844], [430, 932], [568, 320], [844, 390], [768, 1024], [1024, 768], [1280, 800], [1920, 1080]];
    await inTurns(sizes, async ([width, height]) => {
      const p = await open({ viewport: { width, height }, hasTouch: width < 1000 });
      const bads = [];
      for (const d of ["送神", "除夕", "初一", "初四接神", "初五", "天公生"]) {
        await day(p, d);
        const tabs = Math.max(1, await p.locator(".bb-tab").count());
        for (let i = 0; i < tabs; i++) {
          if (tabs > 1) await p.locator(".bb-tab").nth(i).click();
          bads.push(...await p.evaluate((where) => {
            const out = [];
            if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push(`${where} 左右會滑動`);
            const box = document.querySelector(".bb-tool .bb-cloth").getBoundingClientRect();
            const tags = [...document.querySelectorAll(".bb-tool .bb-tag")].map((e) => [e.innerText.replace(/\s+/g, ""), e.getBoundingClientRect()]);
            tags.forEach(([a, x], i) => {
              if (x.left < box.left - 1 || x.right > box.right + 1) out.push(`${where} ${a} 跑出桌子`);
              tags.slice(i + 1).forEach(([b, y]) => { if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) out.push(`${where} ${a} 蓋到 ${b}`); });
            });
            const when = document.querySelector(".bb-when").getBoundingClientRect(); const away = document.querySelector(".bb-away")?.getBoundingClientRect();
            if (away && away.top > when.top + 12 && Math.abs(away.left - when.left) > 1) out.push(`${where} 還有幾天換行後沒對齊`);
            for (const e of document.querySelectorAll(".bb-tool button:not(.bb-piece), .bb-tool .bb-item label, .bb-tool .bb-day, .bb-tool .bb-tab, .bb-tool .bb-use")) {
              const r = e.getBoundingClientRect(); if (r.height < 43.5) out.push(`${where} 太矮 ${e.innerText.slice(0, 8)} ${r.height}`);
            }
            for (const e of document.querySelectorAll(".bb-bar button span, .bb-day-name, .bb-tab-face b, .bb-tab-face small, .bb-day-date")) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") out.push(`${where} 字被切 ${e.innerText}`);
            const small = [...document.querySelectorAll(".bb-tool *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className);
            if (small.length) out.push(`${where} 字太小 ${small[0]}`);
            return out;
          }, `${width}×${height} ${d}${i}`));
        }
      }
      check(bads.length === 0, `${width}×${height} 版面`, [...new Set(bads)].slice(0, 6).join("；"));
      await done(p, `${width}×${height}`);
    });
  },

  async 手機字放大() {
    await inTurns([[125, 390], [150, 390], [200, 390], [200, 360]], async ([zoom, width]) => {
      const p = await open({ viewport: { width, height: 760 } }, "#d=eve&t=eve-elder");
      await p.addStyleTag({ content: `html{font-size:${zoom}% !important}` });
      const out = [];
      for (const d of ["送神", "除夕", "初五", "天公生"]) {
        await day(p, d);
        out.push(...await p.evaluate((where) => [...document.querySelectorAll(".bb-tool *, .bb-foot *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && !e.closest(".bb-hide") && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => `${where} ${e.className?.baseVal ?? e.className}`), d));
      }
      await p.click("text=照我家的改");
      out.push(...await p.evaluate(() => [...document.querySelectorAll(".bb-item-edit *, .bb-add *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => `改份數 ${e.className}`)));
      check(out.length === 0, `字放大 ${zoom}%（寬 ${width}）沒有東西跑出畫面`, [...new Set(out)].slice(0, 5).join("；"));
      await done(p, `字放大 ${zoom}%`);
    });
  },

  async 轉橫() {
    const p = await open({}, "#d=eve&t=eve-elder");
    await item(p, "白飯").click();
    await p.setViewportSize({ width: 844, height: 390 });
    check(await isOn(p, "白飯") && await wide(p) <= 0, "轉橫，勾還在，沒有撐破");
    await p.setViewportSize({ width: 390, height: 844 });
    check((await p.locator(".bb-who").innerText()) === "拜祖先", "轉回來還在同一桌");
    await done(p, "轉橫");
  },

  async 無障礙() {
    const p = await open({}, "#d=eve&t=eve-ground");
    await p.evaluate(AXE);
    // 底下那條和頁首是浮著的，捲到哪就蓋到哪。掃描時先放回原位，才不會把「剛好被蓋到」當成按鈕太小
    await p.addStyleTag({ content: ".bb-bar, body > header { position: static !important }" });
    const scan = async (name) => {
      const v = await p.evaluate(() => window.axe.run(".bb", { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }).then((r) => r.violations.map((x) => `${x.id}×${x.nodes.length} ${x.nodes[0].target} ${x.nodes[0].failureSummary?.split("\n")[1] ?? ""}`)));
      check(v.length === 0, `${name}：axe 沒有問題`, v.join("；").slice(0, 700));
    };
    await item(p, "白飯").click(); await scan("地基主");
    await tab(p, "天公"); await scan("天公沒開");
    await p.click("text=照我家的改"); await p.press("#bb-own", "Enter"); await scan("改份數");
    await p.click(".bb-bar-main"); await scan("買菜清單");
    await p.click(".bb-bar button:has-text('列印')"); await scan("列印選單");
    const name = await p.evaluate(() => { const i = document.querySelector(".bb-item input"); return i.getAttribute("aria-labelledby").split(" ").map((x) => document.getElementById(x)?.innerText).join(" "); });
    check(/\d/.test(name), "報讀時會念名字和份數", name);
    await done(p, "無障礙");
  },

  async 亂按() {
    await inTurns([1, 2, 3], async (seed) => {
      const p = await open(seed === 3 ? { viewport: { width: 844, height: 390 } } : {});
      await p.evaluate((n) => {
        let x = n * 7919; const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
        const words = ["", " ", "🥚🥚", "滷蛋", "a".repeat(500), "\u202e壞", "'\"<b>"];
        for (let i = 0; i < 500; i++) {
          const list = [...document.querySelectorAll(".bb-tool button, .bb-tool input")].filter((e) => !e.disabled);
          const e = list[Math.floor(rand() * list.length)];
          if (e.type === "text") { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(e, words[Math.floor(rand() * words.length)]); e.dispatchEvent(new Event("input", { bubbles: true })); } else e.click();
        }
      }, seed);
      await p.waitForTimeout(300);
      check(await p.locator(".bb-day input:checked").count() === 1 && await wide(p) <= 0, `亂按 500 下（第 ${seed} 輪）還是好的`);
      await p.reload(); await p.waitForSelector(".bb[data-ready]");
      check(await p.locator(".bb-title h2").count() === 1, `亂按完重新整理打得開（第 ${seed} 輪）`);
      await done(p, `亂按 ${seed}`);
    });
  },

  async 日期過了() {
    const p = await open({}, "", (x) => x.clock.install({ time: new Date("2027-02-15T09:00:00+08:00") }));
    check(await p.locator("text=2027 年這幾天都過了").count() === 1, "過了有說要重查");
    check(await p.locator(".bb-away").count() === 0, "過了就不倒數");
    await done(p, "日期過了");
    const q = await open({}, "", (x) => x.clock.install({ time: new Date("2027-01-28T09:00:00+08:00") }));
    check((await q.locator(".bb-title").innerText()).includes("送神"), "送神前幾天打開，先看送神");
    await done(q, "送神前");
  },

  async 離開這頁() {
    const p = await open({ viewport: { width: 1280, height: 800 }, hasTouch: false });
    await p.click("text=全部免費工具"); await p.waitForURL("**/tools");
    await p.emulateMedia({ media: "print" });
    await p.waitForFunction(() => !document.querySelector(".bb") && !("baibai" in document.documentElement.dataset), null, { timeout: 5000 });
    const ok = await p.evaluate(() => !("baibai" in document.documentElement.dataset) && [...document.querySelectorAll("body > header, main")].some((e) => e.getClientRects().length));
    check(ok, "離開後，別頁的列印不受影響");
    await p.emulateMedia({ media: "screen" });
    await p.goBack(); await p.waitForSelector(".bb[data-ready]");
    await done(p, "離開再回來");
    // 從家人傳的連結進來、在頁面上跳過段、開著時又點一次連結：去別頁再按上一頁，都要回得來
    const link = `#d=eve&t=eve-ground&s=${Buffer.from(JSON.stringify({ done: ["eve-ground/rice"] })).toString("base64url")}`;
    await inTurns([["連結進來", link], ["跳到用火那段", "", (q) => q.click("text=燒金紙、爐火看這裡")], ["開著又點連結", "", (q) => q.evaluate((h) => { location.hash = h; }, link)]], async ([name, hash, act]) => {
      const q = await open({}, hash); await act?.(q); await q.waitForTimeout(300);
      await q.evaluate(() => [...document.querySelectorAll(".bb a")].find((a) => a.textContent.includes("全部免費工具")).click());
      await q.waitForURL("**/tools"); await q.waitForFunction(() => !document.querySelector(".bb"));
      await q.goBack();
      check(await q.waitForSelector(".bb[data-ready]", { timeout: 5000 }).then(() => true, () => false), `${name}，去別頁再按上一頁回得來`);
      await done(q, name);
    });
  },
};

const t0 = Date.now();
// 同時做幾組。電腦很忙時用 LANES=1 慢慢跑，免得逾時被當成壞掉
const list = Object.entries(jobs).filter(([k]) => only.split(",").some((x) => k.includes(x)));
const run = async () => { for (let j; (j = list.shift());) { try { await j[1](); } catch (e) { bad.push(j[0]); console.log(`✖ ${j[0]} 中斷：${e.message.slice(0, 500)}`); } } };
await Promise.all(Array.from({ length: LANES }, run));
await browser.close();
console.log(`${engine}：${pass} 項過，${bad.length} 項沒過（${Math.round((Date.now() - t0) / 1000)} 秒）`);
process.exitCode = bad.length ? 1 : 0;
