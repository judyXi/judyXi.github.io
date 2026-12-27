// 「破損鈔票計算機」真的用瀏覽器跑一遍（要先 npm run build，再開預覽）：
//   node scripts/preview.mjs 4361
//   PLAYWRIGHT=<playwright 資料夾>/index.mjs node scripts/banknote-browser.mjs [chromium|webkit|firefox] [只跑名字含這幾個字的]
// 專案沒有裝 Playwright，所以路徑從外面給。BN_URL 可以換成別的網址，SHOT 給資料夾就順便截圖。
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

if (!process.env.PLAYWRIGHT) throw new Error("請用環境變數 PLAYWRIGHT 指到 playwright/index.mjs");
const pw = await import(pathToFileURL(process.env.PLAYWRIGHT).href);
const engine = process.argv[2] ?? "chromium";
const only = process.argv[3];
const URL0 = process.env.BN_URL ?? "http://127.0.0.1:4361/banknote";
const SHOT = process.env.SHOT;
const phone = (width, height) => ({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, ...(engine === "firefox" ? {} : { isMobile: true }) });
const desk = { viewport: { width: 1440, height: 900 } };
const SIZES = [["手機 375", phone(375, 667)], ["手機 402", phone(402, 874)], ["手機 430", phone(430, 932)], ["電腦 1440", desk]];

const tests = [];
const t = (name, opt, fn) => tests.push({ name, opt, fn });
const open = (p) => p.goto(URL0, { waitUntil: "networkidle" });
const id = (p, x) => p.getByTestId(x).innerText();
const pick = (p, group, text) => p.locator("fieldset", { hasText: group }).locator("label", { hasText: text }).click();
const denom = (p, d) => p.locator(`input[name="哪一張鈔票"][value="${d}"]`).locator("..").click();
const button = (p, name) => p.getByRole("button", { name, exact: true }).click();
const money = (n) => `${n.toLocaleString("en-US")} 元`;
const pull = (p, k) => p.locator("#kept").fill(String(k));
async function is(p, amount, kind, why) {
  assert.equal(await id(p, "amount"), amount, why);
  assert.equal(await p.getByTestId("result").getAttribute("data-kind"), kind, why);
}
const wide = (p) => p.evaluate(() => {
  const w = document.documentElement.clientWidth;
  const out = [...document.querySelectorAll("main *, header *, footer *, [data-testid=bar] *")].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && (r.right > w + 1 || r.left < -1) && !e.closest("svg") && getComputedStyle(e).visibility !== "hidden";
  });
  return { scroll: document.documentElement.scrollWidth - w, out: out.slice(0, 3).map((e) => `${e.tagName} ${e.textContent.trim().slice(0, 16)}`) };
});
const fits = async (p, why) => assert.deepEqual(await wide(p), { scroll: 0, out: [] }, `${why}：往旁邊超出`);

// 一筆畫過去。手機用真的手指事件，其他用滑鼠；點的位置用鈔票的比例（0～1）
async function stroke(p, points, touch) {
  const note = p.getByTestId("note");
  await note.scrollIntoViewIfNeeded();
  const b = await note.boundingBox();
  const at = points.map(([x, y]) => ({ x: b.x + b.width * x, y: b.y + b.height * y }));
  if (touch && engine === "chromium") {
    const cdp = await p.context().newCDPSession(p);
    const send = (type, q) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: q ? [q] : [] });
    await send("touchStart", at[0]);
    for (const q of at.slice(1)) await send("touchMove", q);
    await send("touchEnd");
    await cdp.detach();
  } else {
    await p.mouse.move(at[0].x, at[0].y);
    await p.mouse.down();
    for (const q of at.slice(1)) await p.mouse.move(q.x, q.y, { steps: 3 });
    await p.mouse.up();
  }
  // 等畫面畫完再讀數字
  await p.waitForTimeout(250);
}
// 從 x0 到 x1 上下來回塗
const zigzag = (x0, x1) => {
  const pts = [];
  const n = Math.ceil(Math.abs(x1 - x0) / 0.05);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    pts.push(...(i % 2 ? [[x, 0.97], [x, 0.03]] : [[x, 0.03], [x, 0.97]]));
  }
  return pts;
};
const left = async (p) => parseFloat(await id(p, "percent"));
const expected = (pct, d) => (pct >= 75 ? [money(d), "full"] : pct >= 50 ? [money(d / 2), "half"] : ["0 元", "none"]);

for (const [name, opt] of SIZES) {
  const touch = !!opt.hasTouch;
  t(`${name}：版面沒有超出，第一眼就看得到鈔票`, opt, async (p) => {
    await open(p);
    await fits(p, "一打開");
    const b = await p.getByTestId("note").boundingBox();
    const bar = touch ? await p.getByTestId("bar").boundingBox() : { y: opt.viewport.height };
    assert.ok(b.y + b.height <= bar.y, `鈔票被切到：${b.y + b.height} > ${bar.y}`);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, `${engine}-${opt.viewport.width}-open.png`) });
    for (const s of await p.locator("details summary").all()) await s.click();
    await fits(p, "問答全部打開");
    const small = await p.evaluate(() => [...document.querySelectorAll("main button, main summary, main label")].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && !e.classList.contains("sr-only") && r.height < 27; }).map((e) => e.textContent));
    assert.deepEqual(small, [], "太小、不好按");
  });

  t(`${name}：塗掉、補回來、重畫，金額跟著變`, opt, async (p) => {
    await open(p);
    const y0 = await p.evaluate(() => scrollY);
    await stroke(p, zigzag(0.97, 0.88), touch);
    const a = await left(p);
    assert.ok(a < 95 && a >= 78, `塗一小塊剩 ${a}%`);
    await is(p, "1,000 元", "full", `剩 ${a}%`);
    if (touch) assert.ok(Math.abs((await p.evaluate(() => scrollY)) - y0) < 400, "塗的時候畫面不能跟著滑走");
    await stroke(p, zigzag(0.88, 0.68), touch);
    const b = await left(p);
    assert.ok(b < 75 && b >= 50, `再塗剩 ${b}%`);
    await is(p, "500 元", "half", `剩 ${b}%`);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, `${engine}-${opt.viewport.width}-paint.png`) });
    for (const d of [100, 200, 500, 2000, 1000]) {
      await denom(p, d);
      assert.equal(await left(p), b, "換面額時，塗掉的地方要留著");
      await is(p, ...expected(b, d), `${d} 元剩 ${b}%`);
    }
    await stroke(p, zigzag(0.68, 0.4), touch);
    const c = await left(p);
    assert.ok(c < 50, `塗過頭剩 ${c}%`);
    await is(p, "0 元", "none", `剩 ${c}%`);
    await button(p, "補回來");
    await stroke(p, zigzag(0.4, 0.72), touch);
    const d = await left(p);
    assert.ok(d > c, "補回來要變多");
    await is(p, ...expected(d, 1000), `補到 ${d}%`);
    await button(p, "重畫");
    assert.equal(await left(p), 100);
    await is(p, "1,000 元", "full", "重畫");
    await fits(p, "塗完");
  });

  t(`${name}：五種面額，兩條線的上下一格都對`, opt, async (p) => {
    await open(p);
    for (const d of [100, 200, 500, 1000, 2000]) {
      await denom(p, d);
      for (const k of [200, 151, 150, 149, 101, 100, 99, 0]) {
        await pull(p, k);
        assert.equal(await id(p, "percent"), `${k / 2}%`);
        await is(p, ...expected(k / 2, d), `${d} 元剩 ${k / 2}%`);
        if (touch) assert.ok((await p.getByTestId("bar").textContent()).includes(expected(k / 2, d)[0]), "下面的金額條要一樣");
      }
    }
    await fits(p, "切面額");
  });

  t(`${name}：切破法、看不看得清楚、怎麼壞的`, opt, async (p) => {
    await open(p);
    await button(p, "四成");
    await is(p, "0 元", "none", "四成");
    await pick(p, "破成什麼樣", "全都在");
    await is(p, "1,000 元", "full", "每一片都在");
    assert.equal(await p.locator("#kept").count(), 0, "每一片都在，不用問剩多少");
    await fits(p, "全都在");
    await pick(p, "破成什麼樣", "拼不起來");
    await is(p, "0 元", "none", "拼不起來");
    await fits(p, "拼不起來");
    await pick(p, "破成什麼樣", "少了一些");
    await is(p, "0 元", "none", "少了一些，剩四成");
    await button(p, "四分之三");
    await is(p, "1,000 元", "full", "少了一些，剩四分之三");
    await button(p, "一半");
    await is(p, "500 元", "half", "少了一些，剩一半");
    await button(p, "九成");
    await pick(p, "看得清楚嗎", "認得出來");
    await is(p, "1,000 元", "full", "髒了但認得出來");
    await pick(p, "看得清楚嗎", "燒焦");
    await is(p, "最多 1,000 元", "appraisal", "看不出真假");
    const r = await id(p, "result");
    for (const w of ["中央印製廠", "手續費", "第 5 條", "第 9 條", "臺灣銀行"]) assert.ok(r.includes(w), `送鑑定要講到${w}`);
    await fits(p, "送鑑定");
    await pick(p, "看得清楚嗎", "看得清楚");
    await p.getByText("看不出剩多少").first().click();
    await is(p, "最多 1,000 元", "appraisal", "黏成一團");
    await p.getByText("看不出剩多少").first().click();
    await pick(p, "怎麼壞的", "小孩剪的");
    await is(p, "最多 1,000 元", "depends", "不確定算不算故意");
    await pick(p, "怎麼壞的", "故意剪");
    await is(p, "0 元", "none", "故意弄壞");
    await fits(p, "故意弄壞");
    await pick(p, "怎麼壞的", "不小心");
    await p.getByText("這是樣本券").click();
    await is(p, "0 元", "none", "樣本券、作廢");
    await button(p, "全部重來");
    await is(p, "1,000 元", "full", "全部重來");
    assert.equal(await left(p), 100);
  });

  t(`${name}：8 種常見情況點了就填好`, opt, async (p) => {
    await open(p);
    const want = ["1,000 元", "1,000 元", "250 元", "100 元", "0 元", "最多 2,000 元", "最多 500 元", "最多 1,000 元"];
    assert.equal(await p.getByTestId("case").count(), want.length);
    for (let i = 0; i < want.length; i++) {
      const c = p.getByTestId("case").nth(i);
      assert.ok((await c.innerText()).includes(want[i]), "卡片上的金額");
      await c.click();
      assert.equal(await id(p, "amount"), want[i], `第 ${i + 1} 種`);
    }
    await fits(p, "點完");
  });

  if (touch) t(`${name}：下面的金額條按了會到結果，到了就收起來`, opt, async (p) => {
    await open(p);
    const bar = p.getByTestId("bar");
    await bar.waitFor({ state: "visible" });
    await bar.getByRole("button", { name: "看下一步" }).click();
    await bar.waitFor({ state: "hidden" });
    // 等滑動停下來：結果要停在上面的選單下方，沒被蓋住
    await p.waitForTimeout(1200);
    const at = await p.evaluate(() => ({ head: document.querySelector("header").getBoundingClientRect(), box: document.querySelector("[data-testid=result]").getBoundingClientRect().top }));
    assert.equal(at.head.top, 0, "上面的選單要貼齊");
    assert.ok(at.box >= at.head.bottom && at.box < at.head.bottom + 60, `結果停在 ${at.box}`);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, `${engine}-${opt.viewport.width}-result.png`) });
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await p.waitForTimeout(300);
    assert.equal(await bar.isVisible(), false, "滑到頁尾不能擋住字");
  });
}

t("鍵盤：左右鍵一格 0.5%", desk, async (p) => {
  await open(p);
  await pull(p, 150);
  await p.locator("#kept").focus();
  await p.keyboard.press("ArrowLeft");
  await is(p, "500 元", "half", "少一格");
  await p.keyboard.press("ArrowRight");
  await is(p, "1,000 元", "full", "多一格");
});

t("網路慢：程式還沒到就先點，點過的要留著", phone(402, 874), async (p) => {
  let go;
  const wait = new Promise((r) => (go = r));
  await p.route(/\.js(\?|$)/, async (r) => { await wait; await r.continue(); });
  await p.goto(URL0, { waitUntil: "commit" });
  await p.locator('input[name="哪一張鈔票"][value="500"]').waitFor({ state: "attached" });
  await denom(p, 500);
  await pick(p, "破成什麼樣", "少了一些");
  await p.locator("#kept").evaluate((e) => { e.value = "120"; });
  go();
  await p.waitForFunction(() => document.querySelector("[data-testid=amount]").textContent === "250 元", null, { timeout: 8000 });
  assert.equal(await id(p, "percent"), "60%");
});

t("連結都是官方原文，日期是核對那天，分享圖打得開", desk, async (p) => {
  await open(p);
  assert.match(await id(p, "result"), /核對日期：2026\/12\/27/);
  const links = await p.locator("main a[target=_blank]").evaluateAll((a) => a.map((x) => x.href));
  assert.ok(links.length >= 7);
  for (const h of links) assert.match(h, /^https:\/\/((law\.moj|www\.cbc)\.gov\.tw\/|(www\.)?youtube\.com\/@)/);
  const og = await p.locator('meta[property="og:image"]').getAttribute("content");
  const r = await p.request.get(new URL(new URL(og).pathname, URL0).href);
  assert.equal(r.status(), 200);
});

const b = await pw[engine].launch(engine === "chromium" ? { args: ["--mute-audio"] } : {});
let bad = 0;
const list = tests.filter((x) => !only || x.name.includes(only));
for (const { name, opt, fn } of list) {
  const c = await b.newContext(opt);
  const p = await c.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && errors.push(m.text()));
  try {
    await fn(p);
    assert.deepEqual(errors, [], "頁面有錯誤");
    console.log("✔", name);
  } catch (e) {
    bad++;
    console.log("✘", name, "\n  ", String(e.message).slice(0, 600));
  }
  await c.close();
}
await b.close();
console.log(`${engine}：${list.length - bad}／${list.length} 通過`);
process.exit(bad ? 1 : 0);
