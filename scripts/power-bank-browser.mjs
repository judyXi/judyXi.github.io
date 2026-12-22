// 「行動電源能不能上飛機？」真的用瀏覽器跑一遍（要先 npm run build，再開預覽）：
//   node scripts/preview.mjs 4355
//   PLAYWRIGHT=<playwright 資料夾>/index.mjs node scripts/power-bank-browser.mjs [chromium|webkit|firefox] [只跑名字含這幾個字的]
// 專案沒有裝 Playwright，所以路徑從外面給。每個情境一個獨立分頁，全部同時跑。
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

if (!process.env.PLAYWRIGHT) throw new Error("請用環境變數 PLAYWRIGHT 指到 playwright/index.mjs");
const pw = await import(pathToFileURL(process.env.PLAYWRIGHT).href);
const engine = process.argv[2] ?? "chromium";
const only = process.argv[3];
const URL0 = process.env.PB_URL ?? "http://127.0.0.1:4355/power-bank";
const LINE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.9.0";
const phone = (width = 390, height = 844) => ({ viewport: { width, height }, hasTouch: true, ...(engine === "firefox" ? {} : { isMobile: true }) });

const tests = [];
const t = (name, opt, fn) => tests.push({ name, opt, fn });
const open = (p) => p.goto(URL0, { waitUntil: "networkidle" });
const input = (p, n = 0) => p.locator(".pb-input").nth(n);
const pick = (p, group, value) => p.locator(`label:has(input[name="pb-${group}"][value="${value}"])`).click();
const level = (p) => p.locator(".pb-verdict").getAttribute("data-level");
const verdict = (p) => p.locator(".pb-verdict").innerText();
const panel = (p) => p.locator(".pb-result").innerText();
async function trip(p, { wh = "74", dest = "jp", airline = "br" } = {}) {
  await open(p);
  await input(p).fill(wh);
  await pick(p, "shell", "good");
  await pick(p, "dest", dest);
  await pick(p, "airline", airline);
}
const hide = (key, value) => `Object.defineProperty(navigator, "${key}", { value: ${value}, configurable: true });`;
const clock = (iso) => `(() => { const D = Date, off = D.parse("${iso}") - D.now(); globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } }; })();`;

// ── 版面 ──────────────────────────────────────────────

for (const [w, h, zoom] of [[320, 640, 1], [360, 740, 1], [375, 667, 1], [430, 932, 1], [844, 390, 1], [568, 320, 1], [820, 1180, 1], [390, 844, 1.6], [320, 640, 2]]) {
  t(`版面 ${w}×${h}${zoom > 1 ? `，字放大 ${zoom} 倍` : ""}：數字看得完整、沒有左右捲、貓沒蓋到字`, phone(w, h), async (p) => {
    await open(p);
    if (zoom > 1) await p.addStyleTag({ content: `html { font-size: ${16 * zoom}px !important }` });
    const hit = await p.evaluate(() => {
      const cat = document.querySelector(".pb-cat").getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(".pb-sub"));
      return [...range.getClientRects()].some((r) => r.right > cat.left + 6 && r.bottom > cat.top + 6 && r.top < cat.bottom);
    });
    assert.equal(hit, false, "貓蓋到說明文字");
    await pick(p, "mode", "mah");
    await input(p, 0).fill("26800");
    await input(p, 1).fill("3.85");
    const m = await p.evaluate(() => ({
      side: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      cut: [...document.querySelectorAll(".pb-input")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${e.value} ${e.scrollWidth}>${e.clientWidth}`),
      out: [...document.querySelectorAll(".pb-plate *")].filter((e) => e.getBoundingClientRect().right > document.querySelector(".pb-plate").getBoundingClientRect().right + 1).length,
      ticks: (() => { const r = [...document.querySelectorAll(".pb-ticks span")].map((e) => e.getBoundingClientRect()); return r.some((x, i) => i && x.left < r[i - 1].right - 1); })(),
    }));
    assert.deepEqual(m, { side: 0, cut: [], out: 0, ticks: false });
  });
}

// ── 答案 ──────────────────────────────────────────────

t("120 Wh 搭長榮：會問哪天飛；明年飛就寫「先當作不能帶」", phone(), async (p) => {
  await trip(p, { wh: "120" });
  assert.match(await verdict(p), /哪天飛/);
  await pick(p, "when", "before");
  assert.match(await verdict(p), /先問航空公司/);
  await pick(p, "when", "both");
  assert.match(await verdict(p), /先當作不能帶[\s\S]*IATA 新版規則禁止/);
});
t("去大陸、沒有 3C、只飛台灣來回：不會是綠燈", phone(), async (p) => {
  await open(p);
  await input(p).fill("37");
  await pick(p, "shell", "good");
  await pick(p, "dest", "cn");
  await pick(p, "ccc", "no");
  await pick(p, "inland", "no");
  await pick(p, "airline", "ci");
  assert.equal(await level(p), "ask");
  assert.match(await verdict(p), /隨時可能公布/);
});
t("泰國、韓亞沒直接讀到原文：結果裡看得到，也請使用者再問", phone(), async (p) => {
  await trip(p, { dest: "th", airline: "ci" });
  assert.equal(await level(p), "ask");
  assert.match(await panel(p), /沒直接讀到官方原文[\s\S]*泰國民航局（沒直接讀到）/);
  await pick(p, "dest", "kr");
  await pick(p, "airline", "oz");
  assert.match(await panel(p), /韓亞航空[^\n]*沒直接讀到官方原文/);
});
t("規定總表：元旦後沒寫清楚的航空公司，都寫「問到同意前別帶」，跟查詢結果一致", phone(), async (p) => {
  await open(p);
  await p.getByText("航空公司收不收超過 100 Wh").click();
  for (const name of ["國泰", "長榮", "新航"]) assert.match(await p.locator(".pb-table tr", { has: p.getByRole("rowheader", { name, exact: true }) }).innerText(), /2027\/1\/1 起：[^\n]*問到同意前別帶/, name);
  await trip(p, { wh: "120", dest: "hk", airline: "cx" });
  await pick(p, "when", "after");
  assert.match(await verdict(p), /先當作不能帶/);
});
t("只有 mAh：缺電壓就說電壓，缺容量就說容量；點下面那條會停在缺的那格", phone(), async (p) => {
  await open(p);
  await pick(p, "mode", "mah");
  await input(p, 0).fill("20000");
  assert.match(await verdict(p), /再告訴我：外殼上的電壓（多半是 3\.6 到 3\.9 V 那個）、外殼狀況/);
  assert.match(await p.locator(".pb-mini").innerText(), /接著填：外殼上的電壓/);
  await p.locator(".pb-mini").click();
  assert.ok(await input(p, 1).evaluate((e) => e === document.activeElement), "游標要停在電壓那格");
  await input(p, 0).fill("");
  await input(p, 1).fill("3.7");
  assert.match(await verdict(p), /再告訴我：外殼上的容量（mAh 前面的數字）/);
  await p.locator(".pb-mini").click();
  assert.ok(await input(p, 0).evaluate((e) => e === document.activeElement), "游標要停在容量那格");
  await input(p, 0).fill("20000");
  assert.doesNotMatch(await verdict(p), /外殼上的(電壓|容量|數字)/);
});

t("只填 65：提醒 W 不是 Wh；整行抄下來一鍵改好", phone(), async (p) => {
  await open(p);
  await input(p).fill("65");
  assert.match(await p.locator(".pb-plate").innerText(), /不是 65 W 吧/);
  await input(p).fill("65W");
  assert.match(await p.locator(".pb-err").innerText(), /充電速度/);
  await input(p).fill("20000mAh 3.7V（74Wh）");
  await p.getByRole("button", { name: "改成 74" }).click();
  assert.equal(await input(p).inputValue(), "74");
});
t("過了元旦：不再問哪天飛，直接照明年的規則", phone(), async (p) => {
  await p.addInitScript(clock("2027-01-01T00:30:00+08:00"));
  await trip(p, { wh: "120" });
  assert.match(await verdict(p), /先當作不能帶/);
  await pick(p, "airline", "jl");
  assert.equal(await level(p), "no");
  assert.equal(await p.getByText("哪天飛？").count(), 0);
});

// ── 亂用 ──────────────────────────────────────────────

t("重新整理、去別頁按上一頁，填過的都還在", phone(), async (p) => {
  await trip(p);
  await p.reload({ waitUntil: "networkidle" });
  assert.equal(await input(p).inputValue(), "74");
  assert.equal(await level(p), "can");
  await p.getByText("全部免費工具").first().click();
  await p.waitForURL(/\/tools/);
  await p.goBack();
  await p.waitForFunction(() => document.querySelector(".pb-verdict")?.dataset.level === "can");
  assert.equal(await input(p).inputValue(), "74");
});
t("切到背景再回來、轉橫再轉直，答案不變", phone(), async (p) => {
  await trip(p);
  await p.evaluate(() => { for (const e of ["visibilitychange", "pagehide", "pageshow", "focus"]) (e === "visibilitychange" ? document : window).dispatchEvent(new Event(e)); });
  await p.setViewportSize({ width: 844, height: 390 });
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(await input(p).inputValue(), "74");
  assert.equal(await level(p), "can");
});
t("斷網後還能填完", phone(), async (p, c) => {
  await open(p);
  await c.setOffline(true);
  await input(p).fill("74");
  for (const x of [["shell", "good"], ["dest", "jp"], ["airline", "ci"]]) await pick(p, ...x);
  assert.equal(await level(p), "can");
});
t("不給存資料，照樣能用", phone(), async (p) => {
  await p.addInitScript(() => { for (const k of ["sessionStorage", "localStorage"]) Object.defineProperty(window, k, { get() { throw new DOMException("denied", "SecurityError"); } }); });
  await trip(p);
  assert.equal(await level(p), "can");
});
t("存的資料壞掉，不會整頁掛掉", phone(), async (p) => {
  await p.addInitScript(() => { try { sessionStorage.setItem("power-bank:v1", '{"mode":"x","wh":{"a":1},"people":-3,"units":1e9,"dest":"<b>","airline":["br"]}'); } catch {} });
  await open(p);
  assert.deepEqual(await p.locator(".pb-step output").allInnerTexts(), ["1", "1"]);
});
t("LINE：分享和複製都不給用，會留下可以手動抄的網址", { ...phone(), userAgent: LINE }, async (p) => {
  await p.addInitScript(`${hide("share", "undefined")} ${hide("clipboard", "undefined")} document.execCommand = () => false;`);
  await trip(p, { dest: "th" });
  await p.getByRole("button", { name: "傳給旅伴" }).click();
  await p.getByText(/複製不了，請手動複製網址：https:\/\/judyxi\.github\.io\/power-bank/).waitFor();
  await p.getByRole("button", { name: "複製這段話" }).click();
  await p.getByText("複製不了，請長按上面的字").waitFor();
});
t("剪貼簿一直不回應，一秒後改走別的辦法", { ...phone(), userAgent: LINE }, async (p) => {
  await p.addInitScript(`${hide("share", "undefined")} ${hide("clipboard", "{ writeText: () => new Promise(() => {}) }")}`);
  await trip(p);
  await p.getByRole("button", { name: "傳給旅伴" }).click();
  await p.locator(".pb-result").getByText(/複製好了|複製不了/).waitFor({ timeout: 4000 });
});
t("分享選單被拒絕，改成複製；連點也只回一句", phone(), async (p) => {
  await p.addInitScript(hide("share", `() => Promise.reject(Object.assign(new Error("x"), { name: "NotAllowedError" }))`));
  await trip(p);
  for (let i = 0; i < 6; i++) await p.getByRole("button", { name: "傳給旅伴" }).click();
  await p.locator(".pb-result").getByText(/複製好了|複製不了/).waitFor();
  assert.equal((await panel(p)).match(/複製好了|複製不了/g).length, 1);
});
t("只用鍵盤填完", { viewport: { width: 1280, height: 900 } }, async (p) => {
  await open(p);
  await input(p).focus();
  await p.keyboard.type("74");
  await p.keyboard.press("Enter");
  for (const g of ["shell", "dest", "airline"]) {
    await p.locator(`input[name="pb-${g}"]`).first().focus();
    await p.keyboard.press("Space");
  }
  assert.equal(await level(p), "can");
  await p.locator('input[name="pb-dest"]').first().focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator('input[name="pb-dest"]:checked').getAttribute("value"), "kr");
});
t("亂按 300 下，不會壞", phone(), async (p) => {
  await open(p);
  await p.evaluate(() => {
    let seed = 7;
    for (let i = 0; i < 300; i++) {
      const all = [...document.querySelectorAll(".pb input[type=radio], .pb input[type=checkbox], .pb-step button:not(:disabled), .pb-more")];
      all[(seed = (seed * 48271) % 2147483647) % all.length].click();
    }
  });
  assert.ok(["wait", "can", "ask", "no"].includes(await level(p)));
});
if (engine === "chromium") {
  t("慢網路：先打的字、先點的選項會留著", phone(), async (p, c) => {
    const s = await c.newCDPSession(p);
    await s.send("Network.enable");
    await s.send("Network.emulateNetworkConditions", { offline: false, latency: 300, downloadThroughput: 100_000, uploadThroughput: 50_000 });
    await p.goto(URL0, { waitUntil: "commit" });
    await input(p).fill("74");
    await pick(p, "shell", "good");
    await p.waitForFunction(() => sessionStorage.getItem("power-bank:v1"), undefined, { timeout: 40000 });
    assert.equal(await input(p).inputValue(), "74");
    assert.equal(await p.locator('input[name="pb-shell"][value="good"]').isChecked(), true);
  });
}
t("關閉動態效果、深色模式：字和底色不變，沒有動畫", { ...phone(), reducedMotion: "reduce", colorScheme: "dark" }, async (p) => {
  await trip(p);
  const s = await p.evaluate(() => { const v = getComputedStyle(document.querySelector(".pb-pop")); const r = getComputedStyle(document.querySelector(".pb-result")); return [v.animationName, r.backgroundColor]; });
  assert.deepEqual(s, ["none", "rgb(255, 255, 255)"]);
});

// ── 跑 ────────────────────────────────────────────────

const browser = await pw[engine].launch({ args: engine === "chromium" ? ["--mute-audio"] : [], firefoxUserPrefs: { "media.volume_scale": "0.0" } });
const list = tests.filter((x) => !only || x.name.includes(only));
const queue = [...list];
let bad = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let x; (x = queue.shift()); ) {
    const c = await browser.newContext(x.opt);
    const p = await c.newPage();
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && !/net::|Failed to (load|fetch)|Could not connect|NetworkError/i.test(m.text()) && errors.push(m.text()));
    try {
      await x.fn(p, c);
      assert.deepEqual(errors, [], "主控台有錯誤");
      console.log("✔", x.name);
    } catch (e) {
      bad++;
      console.log("✖", x.name, "→", String(e.message).slice(0, 500));
    }
    await c.close();
  }
}));
await browser.close();
console.log(`${engine}：${list.length - bad}/${list.length} 過`);
process.exitCode = bad ? 1 : 0;
