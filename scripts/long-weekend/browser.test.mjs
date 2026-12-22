// 真的打開頁面亂按一輪。先 npm run build，再開 node scripts/long-weekend/serve.mjs 4366
// PLAYWRIGHT=<playwright 的 index.mjs> node --test scripts/long-weekend/browser.test.mjs
// ENGINE=webkit 會改用 iPhone 的瀏覽器核心跑同一輪。假時間只在這裡用。
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

const lib = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");
const engine = process.env.ENGINE ?? "chromium";
const URL_ = process.env.PAGE ?? "http://127.0.0.1:4366/long-weekend";
const NOON = "2026-12-23T12:00:00+08:00";
const LINE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.10.0";
const THREADS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 390.0";

let browser;
before(async () => { browser = await lib[engine].launch({ args: engine === "chromium" ? ["--mute-audio"] : [], firefoxUserPrefs: { "media.volume_scale": "0.0" } }); });
after(async () => { await browser?.close(); });

/** 開一頁做事，做完檢查沒有錯誤訊息、沒有左右捲動 */
async function on(run, { w = 390, h = 844, q = "", at = NOON, ready = ".lw-next i", until = "load", setup, ...ctx } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: "Asia/Taipei", locale: "zh-TW", ...ctx });
  const p = await c.newPage();
  p.setDefaultTimeout(20000); // 機器忙的時候載入會慢，不要當成壞掉
  const errs = [];
  p.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_INTERNET|ERR_FAILED|Failed to load/.test(m.text()) && errs.push(m.text()));
  p.on("pageerror", (e) => errs.push(String(e)));
  try {
    if (at) await p.clock.install({ time: new Date(at) });
    await setup?.(p, c);
    await p.goto(URL_ + q, { waitUntil: until });
    // 頁面接手以後才會出現倒數
    if (ready) await p.waitForSelector(ready);
    await run(p, c);
    const [a, b] = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    assert.ok(a <= b, `左右捲動 ${a} > ${b}`);
    assert.deepEqual(errs, []);
  } finally {
    await c.close();
  }
}
const text = async (p, s) => (await p.locator(s).first().innerText()).replace(/\s+/g, " ").trim();
const result = (p) => text(p, ".lw-result");
/** 網站開了平滑捲動，要量位置得等它停 */
const still = (p) => p.evaluate(async () => {
  for (let y = NaN, same = 0; same < 5; ) {
    await new Promise((r) => requestAnimationFrame(r));
    same = scrollY === y ? same + 1 : 0;
    y = scrollY;
  }
});

describe("連假頁", { concurrency: engine === "firefox" ? 3 : 5 }, () => {
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [768, 1024], [844, 390], [1280, 860]])
    it(`${w}×${h}：不左右捲，按得到的東西都夠大`, () =>
      on(async (p) => {
        assert.match(await text(p, "h1"), /2027 請幾天，\s?躺幾天？/);
        const small = await p.$$eval(".lw button:not(.lw-link):not(.lw-all button), .lw .lw-btn, .lw input", (els) =>
          els.filter((e) => e.offsetParent && !e.matches(".lw-range, .lw-poke, .lw-all th button")).map((e) => [e.textContent.slice(0, 12), Math.round(e.getBoundingClientRect().height)]).filter(([, x]) => x < 43));
        assert.deepEqual(small, []);
        if (h > 800) {
          const y = await p.locator(".lw-days").first().boundingBox();
          assert.ok(y.y + y.height <= h, "第一眼要看得到貓和日期");
        }
      }, { w, h }));

  it("天數欄位亂打：0、30、全形、中文、表情、空白、超長", () =>
    on(async (p) => {
      const f = p.locator("#lw-n");
      for (const [v, want] of [["2", "請 2 天"], ["０５", "請 5 天"], ["-3", "一天都不請"], ["3.5", "請 3 天"], ["999999", "請 30 天"], ["十五", "請 15 天"], ["😀🎉", "請 15 天"], ["", "請 15 天"], ["<b>7</b>", "請 7 天"], ["9".repeat(300), "請 30 天"]]) {
        await f.fill(v);
        assert.ok((await result(p)).startsWith(want), `${v} → ${await result(p)}`);
      }
      await f.fill("😀");
      assert.match(await text(p, "#lw-n-note"), /填數字/);
      await f.blur();
      assert.equal(await f.inputValue(), "30");
    }));

  it("加減連點 80 下停在 30 和 0，換排法連點不壞", () =>
    on(async (p) => {
      await p.evaluate(async () => { for (let i = 0; i < 80; i++) { document.querySelector('[aria-label="多一天"]').click(); await null; await null; } });
      assert.equal(await p.locator("#lw-n").inputValue(), "30");
      await p.evaluate(() => { const b = [...document.querySelectorAll(".lw-styles button")]; for (let i = 0; i < 61; i++) b[i % 3].click(); });
      await p.waitForTimeout(50);
      assert.match(await result(p), /請 30 天/);
      await p.evaluate(async () => { for (let i = 0; i < 80; i++) { document.querySelector('[aria-label="少一天"]').click(); await null; await null; } });
      assert.match(await result(p), /一天都不請， ?也有 9 次連假/);
    }));

  it("鍵盤：Tab 進欄位、方向鍵加減、拉桿、Enter 換排法", () =>
    on(async (p) => {
      await p.locator("#lw-n").focus();
      await p.keyboard.press("ArrowUp");
      assert.match(await result(p), /請 6 天/);
      await p.locator(".lw-range").focus();
      await p.keyboard.press("End");
      assert.match(await result(p), /請 30 天/);
      await p.keyboard.press("Home");
      await p.locator(".lw-range").press("ArrowRight");
      assert.match(await result(p), /請 1 天/);
      await p.locator(".lw-styles button").nth(2).focus();
      await p.keyboard.press("Enter");
      assert.match(await result(p), /請 1 天/);
    }));

  it("天數不夠排：說最少幾天，按下去就排好", () =>
    on(async (p) => {
      assert.match(await result(p), /1 天還不夠這樣排/);
      await p.getByRole("button", { name: /用 \d+ 天排看看/ }).click();
      assert.match(await result(p), /請 2 天/);
    }, { q: "?n=1&m=trip" }));

  it("重新整理、去別頁再上一頁，天數都還在", () =>
    on(async (p) => {
      await p.locator("#lw-n").fill("12");
      await p.locator(".lw-styles button").nth(1).click();
      const was = await result(p);
      const same = () => p.waitForFunction((w) => document.querySelector(".lw-result")?.innerText.replace(/\s+/g, " ").trim() === w, was);
      await p.reload();
      await same();
      await p.locator(".lw-back").click();
      await p.waitForURL(/\/tools/);
      await p.goBack();
      await same();
    }));

  it("朋友傳來的網址：照他的顯示，不蓋掉我存的；改過以後網址乾淨", () =>
    on(async (p, c) => {
      await p.locator("#lw-n").fill("3");
      const q = await c.newPage();
      await q.goto(`${URL_}?n=8&m=mine&d=0211,0212,0230,9999`);
      await q.waitForFunction(() => /請 2 天/.test(document.querySelector(".lw-result").innerText));
      assert.match(await q.evaluate(() => localStorage.getItem("long-weekend:v1")), /"n":3/);
      await q.getByRole("button", { name: "多一天" }).click();
      assert.equal(new URL(q.url()).search, "");
      assert.match(await q.evaluate(() => localStorage.getItem("long-weekend:v1")), /"n":9/);
    }));

  it("自己加假：點月曆會跟著變，超過天數會說，清掉回到建議", () =>
    on(async (p) => {
      const cell = (n) => p.getByRole("button", { name: new RegExp(`^2/${n}（`) });
      await cell(11).click();
      assert.match(await result(p), /請 4 天/);
      // 連點兩下：月曆不能在手指下跑掉
      await still(p);
      const y = (await cell(11).boundingBox()).y;
      await cell(11).dblclick();
      assert.match(await result(p), /請 4 天/);
      assert.ok(Math.abs((await cell(11).boundingBox()).y - y) < 2);
      for (const n of [11, 17, 18]) await cell(n).click();
      assert.match(await text(p, ".lw-over"), /多了 2 天/);
      await p.getByRole("button", { name: /回到建議/ }).click();
      assert.match(await result(p), /請 5 天， ?躺 16 天/);
    }));

  it("沒公告的連假：沒有倒數、沒有行事曆按鈕", () =>
    on(async (p) => {
      for (const [line, names] of [["高鐵", ["母親節", "端午", "中秋", "教師節"]], ["台鐵・西部", ["端午", "中秋"]], ["台鐵・東部、跨線", ["端午", "中秋"]]]) {
        await p.locator("#sale").getByRole("button", { name: line, exact: true }).click();
        for (const n of names) {
          await p.locator(".lw-chips-small").getByRole("button", { name: n, exact: true }).click();
          assert.equal(await text(p, ".lw-when"), "還沒公告");
          assert.equal(await p.locator(".lw-ticket .lw-count, .lw-ticket .lw-cal").count(), 0);
        }
      }
    }));

  it("午夜開賣：前 3 秒在倒數，過 0:00 自己變成已開賣，行事曆按鈕收掉", () =>
    on(async (p) => {
      // 先停在前 3 秒，載入多慢都不會自己跨過去
      await p.clock.pauseAt(new Date("2027-01-04T23:59:57+08:00"));
      assert.match(await text(p, ".lw-when"), /1\/5 ?（二）凌晨 ?0:00/);
      assert.match(await text(p, ".lw-night"), /1\/4（一）晚上過 12 點/);
      assert.match(await text(p, ".lw-count"), /0 分 \d 秒/);
      await p.clock.runFor(5000);
      assert.match(await text(p, ".lw-ticket"), /高鐵 春節 已開賣/);
      assert.equal(await p.locator(".lw-ticket .lw-count, .lw-ticket .lw-cal").count(), 0);
      assert.equal(await p.locator(".lw-ticket").getByRole("link", { name: /去高鐵訂票/ }).count(), 1);
      assert.match(await text(p, ".lw-next"), /剛剛開賣了 高鐵、台鐵・西部春節票/);
    }, { at: "2027-01-04T23:50:00+08:00" }));

  it("手機時區在洛杉磯：日期一樣是台灣的", () =>
    on(async (p) => {
      assert.match(await text(p, ".lw-when"), /1\/5 ?（二）凌晨 ?0:00/);
      assert.match(await text(p, ".lw-count"), /12 天 1[12] 小時/);
      assert.match(await result(p), /請 5 天， ?躺 16 天/);
    }, { timezoneId: "America/Los_Angeles" }));

  it("用搭車日找：連假內、平常日、清空、台鐵換線", () =>
    on(async (p) => {
      const d = p.locator(".lw-trip input");
      await d.fill("2027-02-26");
      assert.match(await text(p, ".lw-when"), /1\/29/);
      await d.fill("2027-03-15");
      assert.match(await text(p, ".lw-ticket"), /不在高鐵的連假開賣表裡/);
      assert.equal(await p.locator(".lw-ticket .lw-cal, .lw-ticket .lw-count").count(), 0);
      await d.fill("2027-02-01");
      assert.match(await text(p, ".lw-ticket"), /不在高鐵/);
      await p.getByRole("button", { name: "台鐵・東部、跨線", exact: true }).click();
      assert.match(await text(p, ".lw-when"), /1\/4 ?（一）/);
      await d.fill("");
      assert.match(await text(p, ".lw-when"), /1\/4/);
    }));

  it("付款期限：兩家、跨月、當天、選反、清空", () =>
    on(async (p) => {
      const [a, b] = [p.locator(".lw-dates input").nth(0), p.locator(".lw-dates input").nth(1)];
      const due = () => text(p, ".lw-payline");
      await a.fill("2027-01-30");
      await b.fill("2027-02-05");
      assert.equal(await due(), "最晚 2/1（一）付完");
      await p.getByRole("button", { name: "我訂到台鐵" }).click();
      assert.equal(await due(), "1/31（日）晚上 12 點前付完");
      await a.fill("2027-02-04");
      assert.equal(await due(), "2/4（四）晚上 12 點前付完");
      await b.fill("2027-02-04");
      assert.equal(await due(), "開車前付完");
      await b.fill("2027-02-03");
      assert.match(await due(), /選反/);
      await b.fill("");
      assert.match(await due(), /兩格都選好/);
      await a.fill("2026-12-20");
      await b.fill("2027-01-02");
      assert.match(await text(p, ".lw-paybig"), /期限已經過了/);
      assert.equal(await p.locator(".lw-paybig .lw-cal").count(), 0);
    }));

  it("LINE：行事曆改用手機瀏覽器開，付款日期跟著網址走", () =>
    on(async (p, c) => {
      const link = p.locator(".lw-ticket").getByRole("link", { name: "加進手機行事曆" });
      await link.evaluate((e) => { e.addEventListener("click", (x) => x.preventDefault()); e.click(); });
      assert.match(await link.getAttribute("href"), /thsr-cny\.ics\?openExternalBrowser=1$/);
      await p.getByRole("button", { name: "我訂到台鐵" }).click();
      await p.locator(".lw-dates input").nth(0).fill("2027-01-05");
      const pay = p.locator(".lw-paybig").getByRole("link", { name: "換到手機瀏覽器再加" });
      await pay.evaluate((e) => { e.addEventListener("click", (x) => x.preventDefault()); e.click(); });
      const href = await pay.getAttribute("href");
      assert.match(href, /pay=tra\.2027-01-05\.\d{4}-\d\d-\d\d&openExternalBrowser=1#pay$/);
      const q = await c.newPage();
      await q.goto(href);
      await q.waitForFunction(() => /1\/6（三）晚上 12 點前/.test(document.querySelector(".lw-payline").innerText));
    }, { userAgent: LINE_UA, h: 664 }));

  it("Threads：告訴人怎麼換瀏覽器", () =>
    on(async (p) => { assert.match(await text(p, ".lw-ticket .lw-cal .lw-tip"), /用瀏覽器開啟/); }, { userAgent: THREADS_UA, h: 700 }));

  it("行事曆檔：下載的連休檔日期正確；網站上的檔案打得開", () =>
    on(async (p) => {
      await p.locator(".lw-more > summary").click();
      const [d] = await Promise.all([p.waitForEvent("download"), p.locator(".lw-more").getByRole("button", { name: "加進手機行事曆" }).click()]);
      const s = await d.createReadStream();
      let t = "";
      for await (const x of s) t += x;
      assert.match(t, /DTSTART;VALUE=DATE:20270130\r\nDTEND;VALUE=DATE:20270215/);
      const r = await p.request.get(`${URL_}/${await p.locator(".lw-ticket .lw-cal a").first().getAttribute("href").then((h) => h.split("/").pop())}`);
      assert.equal(r.status(), 200);
      assert.match(r.headers()["content-type"], /text\/calendar/);
      assert.match(await r.text(), /DTSTART;TZID=Asia\/Taipei:20270105T000000/);
    }));

  it("存成圖片：一段、很多段都畫得出來", () =>
    on(async (p) => {
      for (const n of [5, 30]) {
        await p.locator("#lw-n").fill(String(n));
        if (n === 30) await p.locator(".lw-styles button").nth(2).click();
        await p.getByRole("button", { name: "存成圖片" }).click();
        const img = p.locator(".lw-pic img");
        await img.waitFor();
        const [wide, high] = await img.evaluate((e) => e.decode().then(() => [e.naturalWidth, e.naturalHeight]));
        assert.equal(wide, 1080);
        assert.ok(n === 5 ? high === 1060 : high > 2000, `高 ${high}`);
        if (process.env.SHOTS) {
          const b64 = await img.evaluate((e) => fetch(e.src).then((r) => r.arrayBuffer()).then((b) => { let s = ""; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }));
          await (await import("node:fs/promises")).writeFile(`${process.env.SHOTS}/pic-${engine}-${n}.png`, Buffer.from(b64, "base64"));
        }
      }
    }));

  it("複製：成功會說；不給複製就把字攤開", () =>
    on(async (p) => {
      await p.evaluate(() => { window.__t = ""; Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__t = t; } }, configurable: true }); });
      const b = p.getByRole("button", { name: "複製，傳給旅伴" });
      await b.click();
      await p.getByRole("button", { name: "複製好了" }).waitFor();
      const t = await p.evaluate(() => window.__t);
      assert.match(t, /請 5 天，躺 16 天/);
      assert.match(t, /高鐵春節票：1\/5（二）凌晨 0:00 開賣/);
      await p.clock.runFor(3000);
      await p.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }); document.execCommand = () => false; });
      await b.click();
      assert.match(await p.locator(".lw-fallback textarea").inputValue(), /請 5 天，躺 16 天/);
    }));

  it("斷網以後照樣能算；圖片畫不出來會說", () =>
    on(async (p, c) => {
      await c.setOffline(true);
      await p.locator("#lw-n").fill("9");
      await p.locator(".lw-styles button").nth(1).click();
      assert.match(await result(p), /請 9 天， ?躺 3 次/);
      await p.locator("#sale").getByRole("button", { name: "台鐵・西部", exact: true }).click();
      assert.match(await text(p, ".lw-when"), /1\/5/);
      await p.getByRole("button", { name: "存成圖片" }).click();
      await p.locator(".lw-pic, .lw-actions .lw-tip.lw-wide").first().waitFor();
    }));

  it("JavaScript 還沒到（慢網路）：先看得到答案和開賣日", () =>
    on(async (p) => {
      assert.match(await result(p), /請 5 天， ?躺 16 天/);
      assert.match(await text(p, ".lw-when"), /1\/5/);
    }, { javaScriptEnabled: false, at: null, ready: "" }));

  it("程式還沒到就先打字、先拉、先選日期：接手後都算進去", async () => {
    for (const [sel, value, check] of [["#lw-n", "9", [".lw-result", /請 9 天/]], [".lw-range", "12", [".lw-result", /請 12 天/]], [".lw-trip input", "2027-02-26", [".lw-when", /1\/29/]], [".lw-dates input", "2027-01-20", [".lw-payline", /1\/22（五）/]]])
      await on(async (p) => {
        await p.locator(sel).first().fill(value);
        await p.waitForSelector(".lw-next i");
        await p.waitForTimeout(100);
        assert.match(await text(p, check[0]), check[1], sel);
      }, { ready: "", until: "commit", setup: (p) => p.route("**/*.js", async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); }) });
  });

  it("不給存東西、存的內容壞掉，都能用", async () => {
    await on(async (p) => { await p.locator("#lw-n").fill("4"); assert.match(await result(p), /請 4 天/); }, { setup: (p) => p.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }); }) });
    await on(async (p) => { assert.match(await result(p), /請 5 天/); }, { setup: (p) => p.addInitScript(() => localStorage.setItem("long-weekend:v1", '{"n":"💥","m":[],"d":{"a":1}}')) });
  });

  it("2027 年底、過完年：不倒數已開賣的，也不排過去的日子", async () => {
    const shows = (p, word) => p.waitForFunction((w) => document.querySelector(".lw-result").innerText.includes(w), word);
    await on(async (p) => { await shows(p, "3"); assert.equal(await p.locator(".lw-next").count(), 0); }, { at: "2027-12-27T09:00:00+08:00", ready: "" });
    await on(async (p) => { await shows(p, "排不出來"); assert.equal(await p.locator(".lw-next, .lw-ticket .lw-count").count(), 0); }, { at: "2028-02-10T09:00:00+08:00", ready: "" });
  });

  it("按「車票哪天開賣」會跳到那一檔；摸貓會講話", () =>
    on(async (p) => {
      // 2.6 秒後貓會換回原本那句，所以點完當下就讀
      const said = await p.evaluate(async () => {
        document.querySelector(".lw-poke").click();
        await new Promise((r) => setTimeout(r, 60));
        return document.querySelector(".lw-say").textContent;
      });
      assert.equal(said, "喵？");
      await p.locator(".lw-poke").first().click(); // 真的用滑鼠點也點得到
      await p.getByRole("button", { name: "春節車票哪天開賣" }).click();
      await p.waitForFunction(() => Math.abs(document.querySelector("#sale").getBoundingClientRect().top) < 140, null, { timeout: 5000 });
    }, { at: null }));

  // ── 給錯一天的都在這裡 ─────────────────────────────
  const ticket = (p) => text(p, ".lw-ticket-top").then(async (a) => `${a} ${await text(p, ".lw-when")}`);
  const line = (p, name) => p.locator("#sale").getByRole("button", { name, exact: true }).click();
  const copied = async (p, name) => {
    await p.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__t = t; } }, configurable: true }));
    await p.getByRole("button", { name }).click();
    return p.evaluate(() => window.__t);
  };
  const here = (t) => t.trim().split("\n").pop().replace("https://judyxi.github.io/long-weekend", URL_);

  it("上面說哪一波，點下去就是那一張：台鐵東部 1/4，不是高鐵 1/5", () =>
    on(async (p) => {
      assert.match(await text(p, ".lw-next"), /1\/3（日）晚上過 12 點 台鐵・東部、跨線春節票/);
      await p.locator(".lw-next").click();
      assert.match(await ticket(p), /台鐵・東部、跨線 春節 還沒開賣 1\/4 ?（一）凌晨 ?0:00/);
    }));

  it("先選過搭車日，再點上面的連假，看到的是剛點的那個", () =>
    on(async (p) => {
      await p.locator(".lw-trip input").fill("2027-02-26");
      assert.match(await ticket(p), /高鐵 228/);
      await p.getByRole("button", { name: "春節車票哪天開賣" }).click();
      assert.match(await ticket(p), /高鐵 春節/);
      assert.equal(await p.locator(".lw-trip input").inputValue(), "");
    }));

  it("把車票傳給朋友：打開是同一家、同一個連假；網址亂改就回到預設", () =>
    on(async (p, c) => {
      await line(p, "台鐵・東部、跨線");
      const q = await c.newPage();
      await q.goto(here(await copied(p, "複製這張，傳給同行的人")));
      await q.waitForFunction(() => /台鐵・東部、跨線/.test(document.querySelector(".lw-ticket-top").innerText));
      assert.match(await ticket(q), /1\/4 ?（一）/);
      // 朋友自己改選高鐵，重新整理不會跳回去
      await line(q, "高鐵");
      assert.equal(new URL(q.url()).search, "");
      await q.goto(`${URL_}?sale=tra-east.<b>#sale`);
      await q.waitForSelector(".lw-next i");
      assert.match(await ticket(q), /高鐵 春節/);
    }));

  it("把付款期限傳給朋友：朋友改上面的天數，下面還是同一家、同一天", () =>
    on(async (p, c) => {
      await p.getByRole("button", { name: "我訂到台鐵" }).click();
      await p.locator(".lw-dates input").nth(0).fill("2027-01-04");
      const q = await c.newPage();
      await q.goto(here(await copied(p, "複製這句，傳給訂票的人")));
      const due = () => text(q, ".lw-paybig");
      await q.waitForFunction(() => /台鐵票/.test(document.querySelector(".lw-payfrom").innerText));
      assert.match(await due(), /1\/4（一）訂的台鐵票 1\/5（二）晚上 12 點前付完/);
      await q.getByRole("button", { name: "多一天" }).click();
      await q.waitForTimeout(100);
      assert.match(await due(), /1\/4（一）訂的台鐵票 1\/5（二）晚上 12 點前付完/);
    }));

  it("高鐵沒寫幾點：車票、整年表、最上面、傳出去的字都說是推的；台鐵有寫就不說", async () => {
    await on(async (p) => {
      assert.match(await text(p, ".lw-when"), /0:00 ?官網只寫日期，0:00 是照往年推的/);
      await p.locator(".lw-all summary").click();
      assert.match(await text(p, ".lw-all"), /哪天開賣.*0:00 是照往年推的/);
      assert.match(await copied(p, "複製，傳給旅伴"), /0:00 是照往年推的/);
      assert.doesNotMatch(await text(p, ".lw-next"), /推的/);
      await line(p, "台鐵・西部");
      assert.doesNotMatch(await text(p, ".lw-ticket"), /推的/);
    });
    await on(async (p) => assert.match(await text(p, ".lw-next"), /1\/4（一）晚上過 12 點 高鐵、台鐵・西部春節票.*推的/), { at: "2027-01-04T10:00:00+08:00" });
    // 0:05 打開的人：先看到剛開賣的春節，不是 228
    await on(async (p) => assert.match(await text(p, ".lw-ticket"), /高鐵 春節 已開賣.*已經開賣了.*還不能訂的話/), { at: "2027-01-05T00:05:00+08:00", ready: ".lw-ticket-open" });
  });

  it("手機在國外：多講一次換成那邊幾點；台灣、新加坡同時區就不講", async () => {
    for (const [zone, sale, pay] of [["America/Los_Angeles", "1/4（一）08:00", "1/7（四）08:00"], ["Asia/Tokyo", "1/5（二）01:00", "1/8（五）01:00"], ["Europe/London", "1/4（一）16:00", "1/7（四）16:00"], ["Pacific/Auckland", "1/5（二）05:00", "1/8（五）05:00"]])
      await on(async (p) => {
        assert.ok((await text(p, ".lw-ticket")).includes(`換成你手機的時間，是 ${sale}`), `${zone} ${await text(p, ".lw-ticket")}`);
        assert.ok((await text(p, ".lw-paybig")).includes(`你手機的時間是 ${pay}`), `${zone} ${await text(p, ".lw-paybig")}`);
        assert.match(await ticket(p), /1\/5 ?（二）凌晨 ?0:00/);
        assert.match(await text(p, ".lw-payline"), /1\/7（四）/);
      }, { timezoneId: zone });
    for (const zone of ["Asia/Taipei", "Asia/Singapore"]) await on(async (p) => assert.equal(await p.getByText("你手機的時間").count(), 0), { timezoneId: zone });
  });

  it("切到別的 App 放著，跨過 0:00 再回來：馬上是已開賣，不用等", () =>
    on(async (p) => {
      assert.match(await ticket(p), /還沒開賣/);
      await p.clock.fastForward("00:30:00");
      await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      assert.match(await ticket(p), /高鐵 春節 已開賣/);
      assert.match(await text(p, ".lw-next"), /剛剛開賣了/);
    }, { at: "2027-01-04T23:45:00+08:00" }));

  it("搭車日：今年底的早就開賣、還沒公告的節日、過去的日子，都不說成平常日", async () => {
    await on(async (p) => {
      const d = p.locator(".lw-trip input");
      for (const [v, want, no] of [["2026-12-25", /2026 年的車票都已經開賣了/, /不在/], ["2026-12-05", /這天已經過了/, /不在/], ["2027-06-09", /端午 還沒公告/, /不在/], ["2027-03-15", /不在高鐵的連假開賣表裡.*29 天內/, /已經過了/]]) {
        await d.fill(v);
        assert.match(await text(p, ".lw-ticket"), want, v);
        assert.doesNotMatch(await text(p, ".lw-ticket"), no, v);
      }
    });
    // 夏天打開：端午過了就收起來，過完的連假不說「賣完」
    await on(async (p) => {
      assert.doesNotMatch(await text(p, ".lw-chips-small"), /母親節|端午/);
      await p.locator(".lw-trip input").fill("2027-02-05");
      assert.match(await text(p, ".lw-ticket"), /過了.*這個連假過完了/);
      assert.doesNotMatch(await text(p, ".lw-ticket"), /賣完/);
    }, { at: "2027-07-10T10:00:00+08:00" });
  });

  it("多躺幾次：請 1 天是春節前躺 8 天，請 5 天躺 5 次", () =>
    on(async (p) => {
      assert.match(await result(p), /請 1 天， ?躺 8 天/);
      await p.locator("#lw-n").fill("5");
      assert.match(await result(p), /請 5 天， ?躺 5 次 ?加起來 25 天/);
    }, { q: "?n=1&m=many" }));

  it("自己排的時候按加號：會說還可以再點幾天", () =>
    on(async (p) => {
      await p.getByRole("button", { name: /^2\/11（/ }).click();
      assert.match(await text(p, "#plan"), /還可以在下面的月曆再點 1 天/);
      await p.getByRole("button", { name: "多一天" }).click();
      assert.match(await text(p, "#plan"), /你填的是 6 天，還可以在下面的月曆再點 2 天/);
    }));

  it("付款日期選到範圍外：說只能算到哪，不說「兩格都選好」", () =>
    on(async (p) => {
      await p.locator(".lw-dates input").nth(0).fill("2026-11-28");
      assert.match(await text(p, ".lw-payline"), /只能算 2026\/12 到 2028\/1/);
    }));

  for (const [w, h] of [[320, 568], [375, 667], [430, 932]])
    it(`字放大兩倍（${w} 寬）：日期看得全，字不跑出框`, async () => {
      const c = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: "Asia/Taipei", locale: "zh-TW" });
      const p = await c.newPage();
      await p.clock.install({ time: new Date(NOON) });
      await p.goto(URL_);
      await p.waitForSelector(".lw-next i");
      await p.addStyleTag({ content: "html{font-size:200%!important}" });
      await p.locator(".lw-trip input").fill("2027-02-02");
      const bad = await p.evaluate(() => {
        const out = [];
        const edge = (box, list) => { const r = document.querySelector(box).getBoundingClientRect().right + 1; for (const e of document.querySelectorAll(list)) if (e.offsetParent && e.getBoundingClientRect().right > r) out.push(`${box} ${e.textContent.slice(0, 12)}`); };
        edge(".lw-ticket", ".lw-ticket dd, .lw-ticket .lw-stamp, .lw-ticket .lw-btn, .lw-ticket b");
        edge(".lw-hero .lw-wrap", ".lw-hero button, .lw-hero b, .lw-hero input");
        edge("#sale .lw-wrap", ".lw-trip input, .lw-chips button");
        edge("#pay", "#pay input, #pay .lw-btn, #pay .lw-payline");
        // 日期格裡的數字不能超出自己的格子
        for (const e of document.querySelectorAll(".lw-days b")) { const s = document.createRange(); s.selectNodeContents(e); if (s.getBoundingClientRect().width > e.parentElement.getBoundingClientRect().width + 1) out.push(`格子 ${e.textContent}`); }
        // 日期欄位要放得下 2027/02/02 和旁邊的圖示
        for (const e of document.querySelectorAll(".lw input[type=date]")) if (e.clientWidth < parseFloat(getComputedStyle(e).fontSize) * 6.5) out.push(`日期欄位只有 ${e.clientWidth}`);
        return out;
      });
      await c.close();
      assert.deepEqual(bad, []);
    });

  for (const [w, h] of [[390, 844], [1280, 720]])
    it(`鍵盤（${w} 寬）：Tab 走完整頁，每一站都有外框、不被頂欄蓋住`, { skip: engine !== "chromium" && "Tab 的規則每家不同，只在 Chromium 走" }, () =>
      on(async (p) => {
        await p.addStyleTag({ content: "*{scroll-behavior:auto!important}" });
        const bad = [];
        let stops = 0;
        for (let i = 0; i < 160; i++) {
          await p.keyboard.press("Tab");
          const r = await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => {
            const e = document.activeElement;
            if (!e || e === document.body) return ok(null);
            const [s, q] = [getComputedStyle(e), e.getBoundingClientRect()];
            const head = document.querySelector("header").getBoundingClientRect().bottom;
            ok({ name: (e.getAttribute("aria-label") || e.textContent || e.type).trim().slice(0, 20), mine: !!e.closest(".lw"), good: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2 && q.bottom > head && q.top < innerHeight });
          })));
          if (!r) break;
          if (r.mine) stops++;
          if (r.mine && !r.good) bad.push(r.name);
        }
        assert.ok(stops > 60, `只走了 ${stops} 站`);
        assert.deepEqual(bad, []);
      }, { w, h }));

  it("鍵盤：深綠底的外框看得見", () =>
    on(async (p) => {
      await p.locator(".lw-chips button").first().focus();
      await p.keyboard.press("Tab");
      const color = await p.evaluate(() => getComputedStyle(document.activeElement).outlineColor);
      if (engine === "chromium") assert.equal(color, "rgb(255, 217, 138)");
    }));

  it("LINE、Threads 不給存圖時：看得到圖，也說可以截圖；電腦才有下載", async () => {
    const note = async (p) => { await p.getByRole("button", { name: "存成圖片" }).click(); await p.locator(".lw-pic img").waitFor(); return text(p, ".lw-pic"); };
    for (const userAgent of [LINE_UA, THREADS_UA]) await on(async (p) => { const t = await note(p); assert.match(t, /截圖也可以/); assert.doesNotMatch(t, /下載/); }, { userAgent });
    await on(async (p) => assert.match(await note(p), /按下載/), { w: 1280, h: 860 });
  });
});
