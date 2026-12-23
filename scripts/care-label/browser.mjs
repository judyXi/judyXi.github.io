// 洗標翻譯真的用瀏覽器跑一遍（要先 npm run build，再開預覽）：
//   node scripts/preview.mjs 4369
//   PLAYWRIGHT=<playwright 資料夾>/index.mjs node scripts/care-label/browser.mjs [chromium|webkit|firefox] [只跑名字含這幾個字的]
// 專案沒有裝 Playwright，所以路徑從外面給。一個瀏覽器、每個情境一個獨立分頁，Chromium 一次跑六個、其他兩種一次三個，全程靜音。
// 電腦很忙的時候，三種瀏覽器分開跑，不然開頁會逾時。
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { load } from "./ts.mjs";

if (!process.env.PLAYWRIGHT) throw new Error("請用環境變數 PLAYWRIGHT 指到 playwright/index.mjs");
const pw = await import(pathToFileURL(process.env.PLAYWRIGHT).href);
const { SYSTEMS, groupsOf, optionsOf } = await load("labels.ts");
const { EMPTY, choose, read, shareText } = await load("read.ts");
const engine = process.argv[2] ?? "chromium";
const only = process.argv[3];
const URL0 = process.env.CL_URL ?? "http://127.0.0.1:4369/care-label";
const LINE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.9.0";
const phone = (width = 390, height = 844) => ({ viewport: { width, height }, hasTouch: true, ...(engine === "firefox" ? {} : { isMobile: true }) });

const tests = [];
const t = (name, opt, fn) => tests.push({ name, opt, fn });
const open = (p) => p.goto(URL0, { waitUntil: "domcontentloaded" }).then(() => ready(p));
const ready = (p) => p.waitForFunction(() => Object.keys(document.querySelector(".cl-washer") ?? {}).some((k) => k.startsWith("__react")));
const sel = (g, v) => `input[name="cl-${g}"][value="${v}"]`;
const pick = (p, g, v) => p.locator(`label:has(${sel(g, v)})`).click();
const slotOf = (system, group) => SYSTEMS.find((s) => s.id === system).slots.find((x) => x.groups.some((g) => g.id === group)).id;
const level = (p) => p.locator(".cl-face").getAttribute("data-level");
const face = (p) => p.locator(".cl-face").innerText();
/** 先切到那一類，再點那一枚 */
async function tap(p, system, group, id) {
  await pick(p, "slot", slotOf(system, group));
  await pick(p, group, id);
}
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// ── 逐枚點 ─────────────────────────────────────────────

/** 在頁面裡照順序點，每點一下等畫面更新，記下那時候的字。比一下一下叫瀏覽器點快很多 */
const run = (p, steps) => p.evaluate(async (list) => {
  const out = [];
  for (const [name, value] of list) {
    const el = value === null ? [...document.querySelectorAll(`.cl-group:has(input[name="cl-${name}"]) .cl-unsure button`)][0] : document.querySelector(`input[name="cl-${name}"][value="${value}"]`);
    if (!el) throw new Error(`找不到 ${name} ${value}`);
    el.click();
    await new Promise((ok) => setTimeout(ok, 0));
    const text = (q) => document.querySelector(q)?.innerText.replace(/\s/g, "") ?? "";
    out.push({ name, value, level: document.querySelector(".cl-face").dataset.level, title: text(".cl-title"), sub: text(".cl-sub"), sheet: text(".cl-sheet ul") });
  }
  return out;
}, steps);

for (const system of SYSTEMS) {
  t(`${system.name}：逐枚點過，畫面上的話跟規定一致`, phone(), async (p) => {
    await open(p);
    const steps = [["system", system.id]];
    for (const g of groupsOf(system.id)) {
      steps.push(["slot", slotOf(system.id, g.id)], ...[...optionsOf(g).map((o) => o.id), "unclear", "absent"].map((id) => [g.id, id]), [g.id, null]);
    }
    let n = 0;
    for (const got of await run(p, steps)) {
      const g = groupsOf(system.id).find((x) => x.id === got.name);
      if (!g) continue;
      if (got.value === null) { assert.equal(got.level, "wait", "清掉後要回到不知道"); continue; }
      const want = read(choose({ ...EMPTY, system: system.id }, g.id, got.value));
      const o = optionsOf(g).find((x) => x.id === got.value);
      assert.ok(got.sheet.includes((o ? o.text : want.rows[0].text).replace(/\s/g, "")), `${got.value}：${got.sheet}`);
      assert.deepEqual([got.level, got.title, got.sub], [want.level, want.title, want.sub.replace(/\s/g, "")], got.value);
      if (g.id !== "wash") assert.equal(got.level, "wait", `${got.value} 跟能不能機洗無關`);
      if (o) n += 1;
    }
    assert.equal(n, { tw: 41, jp: 43, jpold: 22 }[system.id]);
  });
}

t("真的用手指點每一枚：沒有被別的東西擋住", phone(), async (p) => {
  await open(p);
  for (const system of SYSTEMS) {
    await pick(p, "system", system.id);
    for (const slot of system.slots) {
      await pick(p, "slot", slot.id);
      const hit = await p.evaluate(async () => {
        const out = [];
        for (const label of document.querySelectorAll(".cl-grid label, .cl-unsure label, .cl-slots label")) {
          label.scrollIntoView({ block: "center", behavior: "instant" });
          const r = label.getBoundingClientRect();
          for (const [x, y] of [[0.5, 0.5], [0.12, 0.15], [0.88, 0.85]]) {
            const el = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
            if (el?.closest("label") !== label) out.push(label.innerText);
          }
        }
        return out;
      });
      assert.deepEqual(hit, [], `${system.id} ${slot.id}`);
    }
  }
});

t("點下去，圖案留在手指底下；在同一個位置連點，不會變成別枚", phone(), async (p) => {
  await open(p);
  const top = (id) => p.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, sel("wash", id));
  for (const id of ["m40-1", "hand", "nowash", "unclear", "m60"]) {
    const at = p.locator(sel("wash", id));
    await at.scrollIntoViewIfNeeded();
    await p.waitForTimeout(80);
    const before = await top(id);
    const box = await at.boundingBox();
    await p.mouse.click(box.x + 20, box.y + 6);
    await p.waitForTimeout(60);
    assert.ok(Math.abs((await top(id)) - before) < 2, `${id} 移動了 ${(await top(id)) - before}`);
    await p.mouse.click(box.x + 20, box.y + 6);
    assert.equal(await at.isChecked(), true, id);
  }
});

t("只選圓形、再選方框裡的圓：不說可以；補上手洗：沒有留下洗程", phone(), async (p) => {
  await open(p);
  await tap(p, "tw", "dryclean", "d-P");
  assert.equal(await level(p), "wait");
  assert.doesNotMatch(await p.locator(".cl-say").innerText(), /可以丟/);
  await tap(p, "tw", "tumble", "t-2");
  assert.equal(await level(p), "wait");
  assert.doesNotMatch(await p.locator(".cl-say").innerText(), /可以丟|洗程/);
  assert.equal(await p.locator(".cl-spin").count(), 0, "圓窗不能先轉起來");
  await tap(p, "tw", "wash", "hand");
  assert.equal(await level(p), "hand");
  assert.doesNotMatch(await p.locator(".cl-washer").innerText(), /洗程/);
  assert.equal(await p.locator(".cl-spin").count(), 0);
  await pick(p, "wash", "m40-1");
  assert.match(await face(p), /可以丟洗衣機[\s\S]*40 度[\s\S]*溫和/);
  await pick(p, "wash", "hand");
  assert.doesNotMatch(await p.locator(".cl-washer").innerText(), /溫和|洗程/);
});

t("兩個水盆：機洗配手洗不亮綠燈；取消勾選回到第一枚", phone(), async (p) => {
  await open(p);
  await pick(p, "wash", "m40");
  await p.locator(".cl-two input").check();
  await pick(p, "wash", "hand");
  assert.equal(await level(p), "ask");
  assert.match(await face(p), /兩枚不一樣/);
  await p.locator(".cl-two input").uncheck();
  assert.equal(await level(p), "can");
});

t("兩個水盆：第二枚手快連點，不會選了又取消；過一下再點就拿得掉", phone(), async (p) => {
  await open(p);
  await pick(p, "wash", "m40");
  await p.locator(".cl-two input").check();
  const at = p.locator(`label:has(${sel("wash", "hand")})`);
  await at.scrollIntoViewIfNeeded();
  const r = await at.boundingBox();
  const tapOnce = () => p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await tapOnce();
  await p.waitForTimeout(180);
  await tapOnce();
  assert.equal(await level(p), "ask", "一個機洗、一個手洗，不能亮綠燈");
  await p.waitForTimeout(700);
  await tapOnce();
  assert.equal(await level(p), "can");
});

t("換國家：結論跟著變，日本才有的換回台灣會說要重新點", phone(), async (p) => {
  await open(p);
  await pick(p, "system", "jp");
  await pick(p, "wash", "hand-1");
  assert.match(await face(p), /30 度/);
  await pick(p, "system", "tw");
  assert.equal(await level(p), "wait");
  assert.match(await p.locator(".cl-help").innerText(), /請重新點：水洗/);
  await pick(p, "wash", "m30");
  await pick(p, "system", "jpold");
  assert.equal(await level(p), "wait");
  assert.equal(await p.locator('input[name="cl-slot"]').count(), 6);
  await pick(p, "slot", "wring");
  await pick(p, "system", "tw");
  assert.equal(await level(p), "can", "切回來，點過的還在");
  assert.equal(await p.locator(sel("slot", "wash")).isChecked(), true, "台灣沒有「擰乾」，要回到水洗");
});

t("一路按「下一枚」：五類點完，帶去看整張翻譯", phone(390, 664), async (p) => {
  await open(p);
  await pick(p, "wash", "m30-1");
  for (const [g, id] of [["bleach", "b-x"], ["tumble", "t-x"], ["iron", "i-1"], ["dryclean", "d-F"]]) {
    await p.locator(".cl-next").click();
    await pick(p, g, id);
  }
  await p.locator(".cl-next", { hasText: "看整張翻譯" }).click();
  await p.waitForFunction(() => { const y = document.querySelector(".cl-sheet").getBoundingClientRect().top; return y > 50 && y < 200; });
  assert.equal(await p.locator(".cl-sheet li").count(), 5);
  assert.match(await p.locator(".cl-left-over").innerText(), /晾乾[\s\S]*專業濕洗/);
  await p.getByRole("button", { name: "再翻一件" }).click();
  assert.equal(await level(p), "wait");
  assert.equal(await p.locator("input:checked").count(), 2, "只剩國家和水洗這兩格");
});

t("換國家的提示：沒點過就介紹圖案；點過的還在，就不叫人重新點", phone(), async (p) => {
  await open(p);
  const help = () => p.locator(".cl-help").innerText();
  await pick(p, "system", "jpold");
  assert.match(await help(), /圖案像洗衣機/);
  await pick(p, "system", "tw");
  assert.match(await help(), /就先選台灣/);
  await pick(p, "wash", "m40");
  await pick(p, "system", "jpold");
  assert.match(await help(), /要重新點。切回去，點過的還在/);
  await pick(p, "system", "tw");
  assert.equal(await level(p), "can");
  assert.match(await help(), /換回台灣，剛剛點過的還在/);
});

t("320 寬的「下一枚」：括號裡的字不會被拆成兩行", phone(320, 700), async (p) => {
  await open(p);
  for (const { id, slots } of SYSTEMS) {
    await pick(p, "system", id);
    for (const slot of slots) {
      await pick(p, "slot", slot.id);
      await pick(p, slot.groups[0].id, "unclear");
      const split = await p.evaluate(() => {
        const box = document.querySelector(".cl-next");
        const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
        const tops = [];
        let inside = false;
        for (let n = walk.nextNode(); n; n = walk.nextNode()) for (let i = 0; i < n.length; i += 1) {
          if (n.data[i] === "（") inside = true;
          const r = document.createRange();
          r.setStart(n, i);
          r.setEnd(n, i + 1);
          if (inside) tops.push(Math.round(r.getBoundingClientRect().top));
          if (n.data[i] === "）") inside = false;
        }
        return Math.max(0, ...tops) - Math.min(...tops, Infinity) > 6 ? box.innerText : "";
      });
      assert.equal(split, "", `${id} ${slot.id}`);
    }
  }
});

t("還有沒點的，就不說「點完了」", phone(), async (p) => {
  await open(p);
  const all = { wash: "m30", bleach: "b-x", tumble: "t-x", iron: "i-1", dryclean: "d-P" };
  for (const [g, id] of Object.entries(all)) await tap(p, "tw", g, id);
  assert.equal((await p.locator(".cl-next").innerText()).trim(), "看整張翻譯");
  await tap(p, "tw", "line", "l-v");
  await tap(p, "tw", "wetclean", "w-x");
  assert.equal((await p.locator(".cl-next").innerText()).trim(), "點完了，看整張翻譯");
});

// ── 亂按、連點、離開再回來 ─────────────────────────────

for (const seed of [7, 2027]) {
  t(`亂按 300 下（${seed}）：不壞，綠燈一定有機洗的水盆撐著`, phone(), async (p) => {
    await open(p);
    // 程式接上後，要再過幾毫秒才會第一次存檔。沒等到就讀，會讀到空的
    await p.waitForFunction(() => sessionStorage.getItem("care-label:v1"));
    let x = seed;
    const rnd = (n) => (x = (x * 48271) % 2147483647) % n;
    for (let i = 0; i < 300; i += 1) {
      // 按和讀分兩次問，讀的時候出錯才會馬上說，不會一直等
      await p.evaluate((r) => {
        const all = [...document.querySelectorAll(".cl input, .cl button, .cl summary")].filter((e) => !e.closest(".cl-mini") && !/傳給家人/.test(e.textContent));
        all[r % all.length].click();
      }, rnd(100000));
      const bad = await p.evaluate(() => {
        const lv = document.querySelector(".cl-face").dataset.level;
        const s = JSON.parse(sessionStorage.getItem("care-label:v1"));
        const m = s.sets[s.system === "jpold" ? "old" : "modern"];
        const machine = (id) => /^(m\d|o10[1-5]$)/.test(id ?? "");
        const green = machine(m.picks.wash) && (!m.wash2 || machine(m.wash2));
        return (lv === "can") !== green ? `${lv} ${JSON.stringify(s)}` : "";
      });
      assert.equal(bad, "", `第 ${i} 下`);
    }
    await p.reload();
    await ready(p);
    assert.ok(await p.locator(".cl-title").isVisible());
  });
}

t("連點同一枚：還是選著，不會變成別的", phone(), async (p) => {
  await open(p);
  const at = p.locator(`label:has(${sel("wash", "m40-1")})`);
  await at.click({ clickCount: 3, delay: 20 });
  await at.dblclick();
  assert.match(await face(p), /40 度[\s\S]*溫和/);
  await pick(p, "slot", "bleach");
  await p.locator(`label:has(${sel("bleach", "b-x")})`).dblclick();
  assert.match(await face(p), /不能漂白/);
});

for (const [w, h] of [[320, 568], [375, 667], [430, 932], [667, 375]]) for (const gap of [90, 250, 400]) {
  t(`手快連點「下一枚」「清掉」「再翻一件」和底下那條（${w}×${h}，隔 ${gap} 毫秒）：不會替人多選一枚`, phone(w, h), async (p) => {
    const saved = () => p.evaluate(() => JSON.parse(sessionStorage.getItem("care-label:v1")).sets.modern);
    const slot = () => p.evaluate(() => document.querySelector('input[name="cl-slot"]:checked').value);
    const tapTwice = async (at) => {
      await at.scrollIntoViewIfNeeded();
      await p.waitForTimeout(120);
      const r = await at.boundingBox();
      for (let i = 0; i < 3; i += 1) {
        await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
        await p.waitForTimeout(gap);
      }
      // 頁面把 0.6 秒內、同一個位置的再一下當成連點；真的要點下一枚的人會先看一眼
      await p.waitForTimeout(700);
    };
    await open(p);
    await pick(p, "wash", "m30");
    await tapTwice(p.locator(".cl-next"));
    assert.deepEqual([await saved(), await slot()], [{ picks: { wash: "m30" }, two: false, wash2: null }, "bleach"], "下一枚");
    await pick(p, "slot", "wash");
    await tapTwice(p.getByRole("button", { name: "清掉" }));
    assert.deepEqual(await saved(), { picks: {}, two: false, wash2: null }, "清掉");
    await pick(p, "wash", "nowash");
    await tapTwice(p.getByRole("button", { name: "再翻一件" }));
    assert.deepEqual(await saved(), { picks: {}, two: false, wash2: null }, "再翻一件");
    await pick(p, "wash", "m95");
    await p.evaluate(() => { document.querySelector(".cl-detail").scrollIntoView({ block: "start", behavior: "instant" }); });
    await p.locator(".cl-mini").waitFor();
    await tapTwice(p.locator(".cl-mini"));
    assert.deepEqual((await saved()).picks, { wash: "m95" }, "底下那條");
  });
}

t("重新整理、去別頁再按上一頁：點過的還在；新分頁是乾淨的", phone(), async (p, ctx) => {
  await open(p);
  await tap(p, "tw", "wash", "m30-2");
  await tap(p, "tw", "iron", "i-x");
  await p.reload();
  await ready(p);
  await p.locator('.cl-face[data-level="can"]').waitFor();
  assert.match(await face(p), /30 度[\s\S]*最輕柔[\s\S]*不能熨/);
  await p.getByRole("link", { name: "全部免費工具" }).click();
  await p.waitForURL(/\/tools/);
  await p.goBack();
  await p.locator('.cl-face[data-level="can"]').waitFor();
  const q = await ctx.newPage();
  await open(q);
  assert.equal(await level(q), "wait");
});

t("不給存資料、存檔壞掉：照樣能用", phone(), async (p, ctx) => {
  await ctx.addInitScript(() => Object.defineProperty(window, "sessionStorage", { get() { throw new Error("denied"); } }));
  await open(p);
  await pick(p, "wash", "hand");
  assert.equal(await level(p), "hand");
});
t("存檔是亂寫的：從頭開始，不當掉", phone(), async (p, ctx) => {
  await ctx.addInitScript(() => sessionStorage.setItem("care-label:v1", '{"system":"tw","sets":{"modern":{"picks":{"wash":"💥"}}}'));
  await open(p);
  assert.equal(await level(p), "wait");
});

t("網址後面亂加超長字、表情符號、空白：一樣打得開", phone(), async (p) => {
  await p.goto(`${URL0}?a=${"長".repeat(500)}&b=%20%20#${encodeURIComponent("🧺🐱<b>".repeat(50))}`, { waitUntil: "load" });
  await ready(p);
  await pick(p, "wash", "m30");
  assert.equal(await level(p), "can");
  assert.equal(await sideways(p), 0);
});

// ── 網路 ──────────────────────────────────────────────

t("程式晚 3 秒到：先看得到字和圖，先點的接上後還在", phone(), async (p) => {
  await p.route("**/*.js", async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue().catch(() => {}); });
  await p.goto(URL0, { waitUntil: "commit" });
  await p.locator(".cl-title").waitFor({ timeout: 2500 });
  await pick(p, "wash", "m40-1");
  assert.equal(await p.locator(sel("wash", "m40-1")).isChecked(), true);
  await p.locator('.cl-face[data-level="can"]').waitFor({ timeout: 9000 });
  assert.match(await face(p), /40 度[\s\S]*溫和/);
});

for (const width of [390, 1280]) {
  t(`程式還沒到就先點（${width} 寬）：馬上說收到了；先勾的「兩個水盆」接上後還在`, width < 1000 ? phone(width) : { viewport: { width, height: 800 } }, async (p) => {
    await p.route("**/*.js", async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue().catch(() => {}); });
    await p.goto(URL0, { waitUntil: "commit" });
    await p.locator(".cl-title").waitFor({ timeout: 2500 });
    const slow = p.locator(".cl-slow");
    assert.equal(await slow.isVisible(), false, "還沒點就不要跳出來");
    await pick(p, "wash", "m40");
    assert.equal(await slow.isVisible(), true);
    assert.match(await slow.innerText(), /點到了，答案還在下載/);
    await p.locator(".cl-two input").check();
    await p.locator('.cl-face[data-level="can"]').waitFor({ timeout: 9000 });
    assert.equal(await slow.count(), 0);
    assert.equal(await p.locator(".cl-two input").isChecked(), true);
    await pick(p, "wash", "hand");
    assert.match(await face(p), /兩枚不一樣/);
  });
}

t("打開後斷網：照樣點、照樣換國家", phone(), async (p, ctx) => {
  await open(p);
  await ctx.setOffline(true);
  await pick(p, "wash", "nowash");
  assert.equal(await level(p), "no");
  await pick(p, "system", "jpold");
  await pick(p, "wash", "o106");
  assert.equal(await level(p), "hand");
});

// ── 傳給家人 ──────────────────────────────────────────

t("LINE 大小和識別字串：叫出系統分享，內容跟畫面一樣", { ...phone(390, 664), userAgent: LINE }, async (p, ctx) => {
  await ctx.addInitScript(() => { navigator.share = (d) => { window.sent = d; return Promise.resolve(); }; });
  await open(p);
  assert.ok((await p.locator(".cl-slots").boundingBox()).y < 480, "五個外框要在第一眼看得到");
  await tap(p, "tw", "wash", "m30-1");
  await tap(p, "tw", "tumble", "t-x");
  await p.getByRole("button", { name: "傳給家人" }).click();
  const sent = await p.evaluate(() => window.sent.text);
  assert.equal(sent, shareText(choose(choose(EMPTY, "wash", "m30-1"), "tumble", "t-x")));
});

t("不給分享也不給複製：字直接放在畫面上，可以長按", phone(), async (p, ctx) => {
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => new Promise(() => {}) }, configurable: true });
    document.execCommand = () => false;
  });
  await open(p);
  await pick(p, "wash", "hand");
  await p.getByRole("button", { name: "傳給家人" }).click();
  assert.match(await p.locator(".cl-failed textarea").inputValue(), /用手洗[\s\S]*40 度/);
});

t("長按複製的那格開著時改選：裡面的字跟著換，不會把舊結論傳出去", phone(), async (p, ctx) => {
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("x")) }, configurable: true });
    document.execCommand = () => false;
  });
  await open(p);
  await pick(p, "wash", "m60");
  await p.getByRole("button", { name: "傳給家人" }).click();
  const box = p.locator(".cl-failed textarea");
  assert.match(await box.inputValue(), /可以丟洗衣機[\s\S]*60 度/);
  await pick(p, "wash", "nowash");
  assert.match(await box.inputValue(), /不能丟洗衣機，手洗也不行/);
  assert.doesNotMatch(await box.inputValue(), /可以丟|60 度/);
});

t("取消分享：什麼都不跳", phone(), async (p, ctx) => {
  await ctx.addInitScript(() => { navigator.share = () => Promise.reject(new DOMException("x", "AbortError")); });
  await open(p);
  await pick(p, "wash", "hand");
  await p.getByRole("button", { name: "傳給家人" }).click();
  await p.waitForTimeout(200);
  assert.equal(await p.locator(".cl-failed").count(), 0);
  assert.equal(await p.locator(".cl-said").innerText(), "");
});

// ── 版面 ──────────────────────────────────────────────

for (const [w, h, zoom] of [[320, 568, 1], [360, 740, 1], [390, 844, 1], [430, 932, 1], [568, 320, 1], [844, 390, 1], [820, 1180, 1], [1024, 700, 1], [1366, 768, 1], [1920, 1080, 1], [390, 844, 1.6], [320, 640, 2]]) {
  t(`版面 ${w}×${h}${zoom > 1 ? `，字放大 ${zoom} 倍` : ""}：三國每一類都不左右滑、字沒被切、按得到`, w < 1000 ? phone(w, h) : { viewport: { width: w, height: h } }, async (p) => {
    await open(p);
    if (zoom > 1) await p.addStyleTag({ content: `html { font-size: ${16 * zoom}px !important }` });
    for (const s of SYSTEMS) {
      await run(p, [["system", s.id]]);
      for (const slot of s.slots) {
        await run(p, [["slot", slot.id], ...slot.groups.map((g) => [g.id, optionsOf(g).at(-1).id])]);
        const bad = await p.evaluate(() => {
          const out = [];
          const side = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          if (side) out.push(`左右滑 ${side}px`);
          const box = document.querySelector(".cl").getBoundingClientRect();
          for (const e of document.querySelectorAll(".cl b, .cl small, .cl p, .cl h1, .cl h2, .cl h3, .cl-title span, .cl button, .cl-systems label > span, .cl-unsure label > span")) {
            const r = e.getBoundingClientRect();
            if (r.width && (r.right > box.right + 0.5 || r.left < box.left - 0.5 || e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline")) out.push(`字超出：${e.textContent.slice(0, 14)}`);
          }
          for (const e of document.querySelectorAll(".cl-grid label > span")) {
            const r = e.getBoundingClientRect();
            for (const k of e.querySelectorAll("b, small")) {
              const q = document.createRange(); q.selectNodeContents(k); const z = q.getBoundingClientRect();
              if (z.right > r.right + 0.5 || z.left < r.left - 0.5) out.push(`格子裡超出：${k.textContent}`);
            }
          }
          for (const e of document.querySelectorAll(".cl label, .cl button")) {
            const r = e.getBoundingClientRect();
            if (r.width && (r.height < 43.5 || r.width < 43.5)) out.push(`太小：${e.textContent.slice(0, 10)} ${Math.round(r.width)}×${Math.round(r.height)}`);
          }
          const cat = document.querySelector(".cl-cat").getBoundingClientRect();
          for (const e of document.querySelectorAll(".cl-head h1, .cl-head p")) {
            const q = document.createRange(); q.selectNodeContents(e);
            if ([...q.getClientRects()].some((r) => r.right > cat.left + 8 && r.left < cat.right && r.bottom > cat.top + 8 && r.top < cat.bottom)) out.push("貓蓋到標題");
          }
          return out;
        });
        assert.deepEqual(bad, [], `${s.id} ${slot.id}`);
      }
    }
  });
}

t("點到一半轉橫、再轉直：點過的還在", phone(), async (p) => {
  await open(p);
  await pick(p, "wash", "m40-2");
  await p.setViewportSize({ width: 844, height: 390 });
  assert.match(await face(p), /最輕柔/);
  assert.equal(await sideways(p), 0);
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(await level(p), "can");
});

t("往下滑看不到洗衣機時，底下那條有結論；按了回去；看出處時收起來", phone(390, 664), async (p) => {
  await open(p);
  await pick(p, "wash", "m30-2");
  await p.locator(`label:has(${sel("wash", "m95")})`).scrollIntoViewIfNeeded();
  await p.evaluate(() => scrollBy({ top: 260, behavior: "instant" }));
  await p.locator(".cl-mini").waitFor();
  assert.match(await p.locator(".cl-mini").innerText(), /可以丟洗衣機[\s\S]*30 度・最輕柔/);
  await pick(p, "wash", "m95");
  assert.match(await p.locator(".cl-mini").innerText(), /95 度/);
  await p.locator(".cl-mini").click();
  await p.locator(".cl-mini").waitFor({ state: "detached" });
  await p.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await p.waitForTimeout(250);
  assert.equal(await p.locator(".cl-mini").count(), 0);
});

// ── 鍵盤、對比、動畫 ───────────────────────────────────

t("只用鍵盤：選得到、換得了類別、看得到框", { viewport: { width: 1280, height: 800 } }, async (p) => {
  await open(p);
  await p.locator(sel("system", "tw")).focus();
  await p.keyboard.press("Tab");
  await p.keyboard.press("Tab");
  assert.equal(await p.evaluate(() => document.activeElement.name), "cl-wash");
  await p.keyboard.press("Space");
  assert.equal(await level(p), "can");
  await p.keyboard.press("ArrowRight");
  assert.match(await face(p), /溫和/);
  const ring = await p.evaluate(() => getComputedStyle(document.activeElement.nextElementSibling).outlineStyle);
  assert.equal(ring, "solid");
  await p.keyboard.press("Shift+Tab");
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator(sel("slot", "bleach")).isChecked(), true);
  assert.match(await p.locator(".cl-panel h2").innerText(), /三角形/);
});

t("用鍵盤按「下一枚」「清掉」「看整張翻譯」「再翻一件」：焦點跟著走，不會掉回網頁最上面", { viewport: { width: 1280, height: 800 } }, async (p) => {
  await open(p);
  const now = () => p.evaluate(() => { const a = document.activeElement; return `${a.tagName}:${a.name ?? ""}:${a.value ?? ""}`; });
  const press = async (at) => { await at.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(60); };
  await p.locator(sel("wash", "m30")).focus();
  await p.keyboard.press("Space");
  await press(p.locator(".cl-next"));
  assert.equal(await now(), "INPUT:cl-slot:bleach");
  await p.keyboard.press("Tab");
  assert.match(await now(), /cl-bleach/, "再按一次 Tab 就到新的圖案");
  await p.locator(sel("bleach", "b-x")).focus();
  await p.keyboard.press("Space");
  await press(p.getByRole("button", { name: "清掉，重新點" }));
  assert.match(await now(), /INPUT:cl-bleach/);
  for (const [g, id] of [["bleach", "b-x"], ["tumble", "t-x"], ["iron", "i-1"], ["dryclean", "d-P"]]) await tap(p, "tw", g, id);
  await press(p.locator(".cl-next"));
  assert.match(await now(), /^H2/);
  await press(p.getByRole("button", { name: "再翻一件" }));
  assert.equal(await now(), "INPUT:cl-slot:wash");
});

t("高對比模式（底色和陰影都被拿掉）：選了哪一枚還是看得出來", { ...phone(), forcedColors: "active" }, async (p) => {
  await open(p);
  await pick(p, "wash", "m30-1");
  if (!(await p.evaluate(() => matchMedia("(forced-colors: active)").matches))) return; // WebKit 沒有這個模式
  const ring = (id) => p.evaluate((q) => { const c = getComputedStyle(document.querySelector(q).nextElementSibling); return c.outlineStyle === "solid" ? parseFloat(c.outlineWidth) : 0; }, sel("wash", id));
  assert.ok((await ring("m30-1")) >= 3);
  assert.equal(await ring("m30"), 0);
});

t("頁面上沒有會讀成另一個意思的「重點」", phone(), async (p) => {
  await open(p);
  await pick(p, "wash", "m30");
  for (const s of ["jpold", "jp"]) { await pick(p, "system", s); assert.doesNotMatch(await p.locator("main").innerText(), /重點/); }
});

t("五種結論的字都夠清楚（對比 4.5 以上）", phone(), async (p) => {
  await open(p);
  for (const id of [null, "m30", "hand", "nowash", "unclear"]) {
    if (id) await pick(p, "wash", id);
    await p.waitForTimeout(260);
    const low = await p.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) ?? []).map(Number);
      const lum = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      const back = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > 0.99) return c; } return [255, 255, 255]; };
      const out = [];
      for (const e of document.querySelectorAll(".cl b, .cl small, .cl p, .cl h1, .cl h2, .cl h3, .cl button, .cl a, .cl span, .cl summary, .cl-src p, .cl-src a, .cl-src h3")) {
        if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !e.getClientRects().length || e.classList.contains("sr-only")) continue;
        const [a, b] = [lum(rgb(getComputedStyle(e).color)), lum(back(e))];
        const c = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (c < 4.5) out.push(`${e.textContent.slice(0, 12)} ${c.toFixed(2)}`);
      }
      return out;
    });
    assert.deepEqual(low, [], String(id));
  }
});

t("手機設定減少動態：圓窗不轉", { ...phone(), reducedMotion: "reduce" }, async (p) => {
  await open(p);
  await pick(p, "wash", "m30");
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector(".cl-spin")).animationName), "none");
});

t("洗程越輕，圓窗轉越慢；貓只在可以機洗時睡著", phone(), async (p) => {
  await open(p);
  const spin = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".cl-spin")).animationDuration));
  const asleep = () => p.evaluate(() => getComputedStyle(document.querySelector('.cl-cat[src*="asleep"]')).opacity === "1");
  assert.equal(await asleep(), false);
  const speeds = [];
  for (const id of ["m30", "m30-1", "m30-2"]) { await pick(p, "wash", id); speeds.push(await spin()); }
  assert.ok(speeds[0] < speeds[1] && speeds[1] < speeds[2], speeds.join());
  assert.equal(await asleep(), true);
  await pick(p, "wash", "nowash");
  assert.equal(await asleep(), false);
});

t("沒有聲音、沒有把點了什麼傳出去", phone(), async (p) => {
  const out = [];
  p.on("request", (r) => out.push(`${r.method()} ${r.url()}`));
  await open(p);
  out.length = 0;
  await pick(p, "wash", "m30");
  await tap(p, "tw", "iron", "i-2");
  await p.waitForTimeout(400);
  assert.deepEqual(out.filter((u) => !/fonts\.gstatic\.com|127\.0\.0\.1/.test(u) || /POST/.test(u)), []);
  assert.equal(await p.locator("audio, video").count(), 0);
});

// ── 開跑 ──────────────────────────────────────────────

const args = engine === "chromium" ? ["--mute-audio"] : [];
const browser = await pw[engine].launch({ args, ...(engine === "firefox" ? { firefoxUserPrefs: { "media.volume_scale": "0.0" } } : {}) });
const list = tests.filter((x) => !only || x.name.includes(only));
const start = Date.now();
let failed = 0;
await Promise.all(Array.from({ length: engine === "chromium" ? 6 : 3 }, async () => {
  for (let x = list.shift(); x; x = list.shift()) {
    const t0 = Date.now();
    const ctx = await browser.newContext(x.opt);
    const p = await ctx.newPage();
    p.setDefaultTimeout(engine === "chromium" ? 8000 : 15000);
    p.setDefaultNavigationTimeout(30000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    try {
      let bell;
      const late = new Promise((_, no) => { bell = setTimeout(() => no(new Error("超過 90 秒沒跑完")), 90000); });
      await Promise.race([x.fn(p, ctx), late]).finally(() => clearTimeout(bell));
      assert.deepEqual(errors, [], "頁面有錯誤");
      console.log(`✔ ${x.name}（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);
    } catch (e) {
      failed += 1;
      console.log(`✖ ${x.name}\n   ${String(e.message).replace(/%[0-9A-F]{2}/g, "").split("\n").slice(0, 14).join("\n   ")}`);
    }
    await ctx.close();
  }
}));
await browser.close();
console.log(`${engine}：${tests.filter((x) => !only || x.name.includes(only)).length - failed} 過、${failed} 沒過，${((Date.now() - start) / 1000).toFixed(0)} 秒`);
process.exitCode = failed ? 1 : 0;
