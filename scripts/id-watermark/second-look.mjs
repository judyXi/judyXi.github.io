// 第二輪挑錯：另一個沒看過製作過程的人寫的檢查，跟 e2e.mjs 分開，兩邊都要過。
//   先開預覽：npm run build，再 node scripts/preview.mjs 4354
//   再跑：    node scripts/id-watermark/second-look.mjs <cover|rough|trace> <chromium|firefox|webkit>
// cover 塗黑和輸出、rough 亂用、trace 關掉瀏覽器後翻整個使用者資料夾。三組可以同時跑。Playwright 的裝法見 e2e.mjs。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import sharp from "sharp";
import { findLeftovers } from "../../app/id-watermark/jpeg.ts";

const [group = "rough", engine = "chromium", only = ""] = process.argv.slice(2);
const URL_ = process.env.TARGET ?? "http://127.0.0.1:4354/id-watermark";
const PW = process.env.PLAYWRIGHT_DIR ?? process.cwd();
const { [engine]: launcher } = createRequire(path.join(PW, "x.js"))("playwright");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let failed = 0;

/** 每項各開自己的頁面，一次跑幾項 */
async function run(tests, lanes = Number(process.env.LANES ?? (engine === "chromium" ? 4 : 2))) {
  const queue = Object.entries(tests).filter(([n]) => only.split(",").some((k) => n.includes(k)));
  await Promise.all(Array.from({ length: lanes }, async () => {
    while (queue.length) {
      const [name, fn] = queue.shift();
      let timer;
      try {
        const note = await Promise.race([fn(), new Promise((_, no) => { timer = setTimeout(() => no(new Error("超過 50 秒")), 50000); })]);
        passed++;
        console.log(`✓ ${name}${note ? `：${note}` : ""}`);
      } catch (e) {
        failed++;
        console.log(`✗ ${name}\n    ${String(e.message).split("\n").slice(0, 5).join("\n    ")}`);
      } finally {
        clearTimeout(timer);
      }
    }
  }));
}

// ─── 假卡：玩具圖書館借書證，機密欄位是洋紅色，剩一點就數得到 ───
const CARD = { w: 1500, h: 1000, f: [[620, 420, 520, 60], [620, 560, 640, 110], [1380, 910, 120, 90]] };
const svg = ({ w, h, f }, bg = "#CFC7B8") => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${bg && `<rect width="${w}" height="${h}" fill="${bg}"/>`}
<rect x="${w * 0.05}" y="${h * 0.12}" width="${w * 0.9}" height="${h * 0.74}" rx="40" fill="#EAF2F7"/><rect x="${w * 0.05}" y="${h * 0.12}" width="${w * 0.9}" height="${h * 0.13}" fill="#5E7F6B"/>
<text x="${w * 0.08}" y="${h * 0.21}" font-size="${h * 0.06}" fill="#fff">TOY LIBRARY / NOT AN ID</text><rect width="${w * 0.06}" height="${h * 0.05}" fill="#22AA55"/>
${f.map(([x, y, a, b]) => `<rect x="${x}" y="${y}" width="${a}" height="${b}" fill="#FF00FF"/>`).join("")}</svg>`);
/** 相機的八種方向：存進檔案的像素先反著轉，再寫上方向 */
async function photo(card = CARD, { turn: o = 1, type = "jpeg", bg } = {}) {
  let i = sharp(await sharp(svg(card, bg)).png().toBuffer());
  const bake = async (x) => sharp(await x.png().toBuffer());
  if (o === 2) i = await bake(i.flop());
  if (o === 3) i = await bake(i.rotate(180));
  if (o === 4) i = await bake(i.flip());
  if (o === 5) i = await bake((await bake(i.rotate(90))).flop());
  if (o === 6) i = await bake(i.rotate(270));
  if (o === 7) i = await bake((await bake(i.rotate(270))).flop());
  if (o === 8) i = await bake(i.rotate(90));
  if (o > 1) i = i.withMetadata({ orientation: o });
  return type === "jpeg" ? i.jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer() : i[type]({ quality: 95 }).toBuffer();
}
async function raw(b) {
  const { data, info } = await sharp(b).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { d: data, w: info.width, h: info.height };
}
const secret = (d, i) => d[i] > 130 && d[i + 2] > 110 && d[i + 1] < 135 && d[i + 2] - d[i + 1] > 45 && d[i] - d[i + 1] > 45;
const leaks = ({ d }) => { let n = 0; for (let i = 0; i < d.length; i += 3) n += secret(d, i); return n; };
/** 螢幕上的機密欄位在哪裡：把靠近的洋紅像素圈成一塊 */
function blobs({ d, w, h }) {
  const S = 4, W = Math.ceil(w / S), H = Math.ceil(h / S), on = new Uint8Array(W * H), out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (secret(d, (y * w + x) * 3)) on[((y / S) | 0) * W + ((x / S) | 0)] = 1;
  for (let k = 0; k < on.length; k++) {
    if (on[k] !== 1) continue;
    const q = [k];
    on[k] = 2;
    let [l, r, t, b] = [W, 0, H, 0];
    while (q.length) {
      const c = q.pop(), cx = c % W, cy = (c / W) | 0;
      [l, r, t, b] = [Math.min(l, cx), Math.max(r, cx), Math.min(t, cy), Math.max(b, cy)];
      for (let y = Math.max(0, cy - 3); y <= Math.min(H - 1, cy + 3); y++) for (let x = Math.max(0, cx - 3); x <= Math.min(W - 1, cx + 3); x++) if (on[y * W + x] === 1) { on[y * W + x] = 2; q.push(y * W + x); }
    }
    const e = { l: 1e9, t: 1e9, r: 0, b: 0 };
    for (let y = t * S; y < Math.min(h, (b + 1) * S); y++) for (let x = l * S; x < Math.min(w, (r + 1) * S); x++) if (secret(d, (y * w + x) * 3)) { e.l = Math.min(e.l, x); e.r = Math.max(e.r, x + 1); e.t = Math.min(e.t, y); e.b = Math.max(e.b, y + 1); }
    out.push(e);
  }
  return out;
}

// ─── 操作 ───
const PHONE = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, ...(engine === "firefox" ? {} : { isMobile: true }) };
const DESK = { viewport: { width: 1280, height: 800 } };
let browser;
const errors = [];
async function open(opts = PHONE, { before, url = URL_, wait = "networkidle" } = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, locale: "zh-TW", ...opts });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/ERR_INTERNET_DISCONNECTED|Failed to load resource|NetworkError|access control/i.test(m.text()) && errors.push(m.text()));
  // WebKit（Windows 測試版）打開照片後偶爾不再送「畫面更新」通知，跟這頁無關，陽春頁也會。
  // Playwright 要等那個通知才肯點，所以讓它一直有事做。頁面自己碰到時的退路，另外有一項在測
  if (engine === "webkit") await page.addInitScript(() => { const go = () => requestAnimationFrame(go); go(); });
  await before?.(page, ctx);
  await page.goto(url, { waitUntil: wait });
  return { ctx, page };
}
const btn = (p, name) => p.getByRole("button", { name });
const put = (p, buffer, name = "假卡.jpg", mimeType = "image/jpeg") => p.locator("#iw-file").setInputFiles({ name, mimeType, buffer });
const title = (p) => p.locator("section.iw h1, section.iw h2").first();
/** 捲到畫面下緣再按。矮螢幕加大字時，全站的頂列會蓋住剛捲進來的按鈕 */
const press = async (p, name) => { const b = btn(p, name); await b.evaluate((e) => e.scrollIntoView({ block: "end", behavior: "instant" })); await b.click(); };
const home = (p) => p.getByRole("heading", { name: /寫上用途再給/ });
const alerts = (p) => p.locator("section.iw [role=alert]").allInnerTexts();
async function toCover(p, buf, ...rest) {
  await put(p, buf, ...rest);
  await p.locator("#iw-to").fill("測試收件人");
  await p.locator("#iw-purpose").fill("測試用途");
  await press(p, "下一步，遮欄位");
  await p.locator(".iw-canvas[data-tool]").waitFor();
}
async function finish(p) {
  await press(p, /看成品/);
  await p.locator(".iw-final img").waitFor({ timeout: 40000 });
}
async function save(p) {
  const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: /存圖片/ }).click()]);
  return fs.readFileSync(await d.path());
}
async function look(p) {
  const c = p.locator(".iw-canvas");
  await c.evaluate(async (el) => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    // 用計時器等捲動停好：WebKit 偶爾不送「畫面更新」通知，會等到天荒地老
    for (let y = NaN, n = 0; n < 4; ) { await new Promise((r) => setTimeout(r, 17)); const t = el.getBoundingClientRect().top; n = t === y ? n + 1 : 0; y = t; }
  });
  const box = await c.boundingBox();
  const img = await raw(await p.screenshot({ clip: box }));
  const k = img.w / box.width;
  return { box, img, at: blobs(img).map((r) => ({ l: box.x + r.l / k, t: box.y + r.t / k, r: box.x + r.r / k, b: box.y + r.b / k })) };
}
async function drag(p, x0, y0, x1, y1, steps = 6) {
  await p.mouse.move(x0, y0);
  await p.mouse.down();
  await p.mouse.move(x1, y1, { steps });
  await p.mouse.up();
}
const tool = async (p, name) => { const b = p.getByRole("radio", { name }); await b.evaluate((e) => e.scrollIntoView({ block: "end", behavior: "instant" })); await b.click(); };
/** 像人一樣：看到哪裡有機密就遮哪裡，遮到看不見為止 */
async function coverAll(p, how) {
  for (let round = 0; round < 3; round++) {
    await tool(p, how === "box" ? "拉框" : "塗黑");
    const { at } = await look(p);
    if (!at.length) return;
    for (const { l, t, r, b } of at) {
      if (how === "box") await drag(p, l - 1, t - 1, r + 1, b + 1);
      else for (let y = t; ; y = Math.min(b, y + 12)) { await drag(p, l, y, r, y, 3); if (y >= b) break; }
    }
  }
}
/** 存檔、重新解碼，整張找機密像素，順便看檔案結構 */
async function exportClean(p) {
  assert.equal(leaks((await look(p)).img), 0, "預覽還看得到機密，測試自己沒塗好");
  await finish(p);
  const bytes = await save(p);
  const img = await raw(bytes);
  assert.equal(leaks(img), 0, "成品露出機密像素");
  assert.deepEqual(findLeftovers(bytes), []);
  return img;
}

// ═══ 塗黑和輸出 ═══════════════════════════════════════
const cover = {};
for (const turn of [1, 2, 3, 4, 5, 6, 7, 8]) {
  cover[`相機方向 ${turn}：塗好後輸出 0 個機密像素，轉一下再存也一樣`] = async () => {
    const { ctx, page: p } = await open();
    await toCover(p, await photo(CARD, { turn }));
    if (turn % 2) await btn(p, "轉一下").click();
    await coverAll(p, turn % 3 ? "box" : "brush");
    const a = await exportClean(p);
    assert.deepEqual([a.w, a.h], turn % 2 ? [1000, 1500] : [1500, 1000]);
    await btn(p, "回去修改").click();
    await btn(p, "轉一下").click();
    const b = await exportClean(p);
    assert.deepEqual([b.w, b.h], [a.h, a.w]);
    await ctx.close();
  };
}
Object.assign(cover, {
  "放大、拖移、轉向之後再塗，三種混著來": async () => {
    const { ctx, page: p } = await open(DESK);
    await toCover(p, await photo(CARD, { turn: 6 }));
    for (let i = 0; i < 3; i++) {
      const { at } = await look(p);
      if (!at.length) break;
      await p.mouse.move((at[0].l + at[0].r) / 2, (at[0].t + at[0].b) / 2);
      await p.keyboard.down("Control");
      for (let n = 0; n < 2 + i; n++) await p.mouse.wheel(0, -60);
      await p.keyboard.up("Control");
      await sleep(120);
      await tool(p, "移動");
      const { box } = await look(p);
      await drag(p, box.x + box.width / 2, box.y + box.height / 2, box.x + box.width / 2 + 41, box.y + box.height / 2 - 27);
      await tool(p, i % 2 ? "塗黑" : "拉框"); // 換工具會捲動畫面，換完再看位置
      const seen = (await look(p)).at;
      for (const { l, t, r, b } of seen) for (let y = i % 2 ? t : b + 1; ; y = Math.min(b, y + 12)) { await drag(p, l - 1, i % 2 ? y : t - 1, r + 1, y, 3); if (y >= b) break; }
      await btn(p, "轉一下").click();
    }
    await coverAll(p, "box");
    await exportClean(p);
    await ctx.close();
  },
  "塗到一半把手機轉橫、再轉回來": async () => {
    const { ctx, page: p } = await open();
    await toCover(p, await photo(CARD, { turn: 8 }));
    await tool(p, "拉框");
    const { l, t, r, b } = (await look(p)).at[0];
    await drag(p, l - 1, t - 1, r + 1, b + 1);
    await p.setViewportSize({ width: 667, height: 375 });
    await sleep(250);
    await coverAll(p, "brush");
    await p.setViewportSize({ width: 375, height: 667 });
    await sleep(250);
    await exportClean(p);
    await ctx.close();
  },
  "復原後機密真的回來，重塗、存過再改，成品都跟著變": async () => {
    const { ctx, page: p } = await open();
    await toCover(p, await photo());
    await coverAll(p, "box");
    await exportClean(p);
    await btn(p, "回去修改").click();
    await btn(p, "復原").click();
    assert.ok(leaks((await look(p)).img) > 200, "復原後預覽應該看得到");
    await finish(p);
    assert.ok(leaks(await raw(await save(p))) > 200, "復原後的成品不能還是舊的那張");
    await btn(p, "回去修改").click();
    await coverAll(p, "brush");
    await btn(p, "全部擦掉").click();
    assert.ok(leaks((await look(p)).img) > 5000);
    await btn(p, "復原").click();
    await exportClean(p);
    await ctx.close();
  },
  "換一張尺寸和方向都不同的照片，舊黑框不留、新的重塗": async () => {
    const { ctx, page: p } = await open();
    await toCover(p, await photo());
    await coverAll(p, "box");
    await put(p, await photo({ w: 1000, h: 1400, f: [[120, 900, 500, 70], [300, 1100, 600, 90], [0, 1320, 160, 80]] }, { turn: 5 }));
    await btn(p, "復原").and(p.locator(":disabled")).waitFor();
    assert.equal((await look(p)).at.length, 3);
    await btn(p, "轉一下").click();
    await coverAll(p, "brush");
    await exportClean(p);
    await ctx.close();
  },
  "透明 PNG、帶方向的 WebP": async () => {
    for (const [type, turn, bg] of [["png", 1, ""], ["webp", 6]]) {
      const { ctx, page: p } = await open();
      await toCover(p, await photo(CARD, { type, turn, bg }), `t.${type}`, `image/${type}`);
      await coverAll(p, "box");
      const o = await exportClean(p);
      if (type === "png") assert.ok(o.d[(500 * o.w + 8) * 3] > 100, "透明的地方要是白底，不能變黑");
      await ctx.close();
    }
  },
  "很細長和很小的圖": async () => {
    for (const [w, h] of [[4000, 300], [240, 3000], [60, 40]]) {
      const { ctx, page: p } = await open();
      await toCover(p, await photo({ w, h, f: [[(w * 0.4) | 0, (h * 0.4) | 0, (w * 0.3) | 0, (h * 0.2) | 0], [w - ((w * 0.1) | 0), h - ((h * 0.1) | 0), (w * 0.1) | 0, (h * 0.1) | 0]] }));
      await coverAll(p, "box");
      await exportClean(p);
      await ctx.close();
    }
  },
  "4,800 萬和 1 億 800 萬像素的照片": async () => {
    const base = await sharp(svg({ w: 3000, h: 2250, f: [[1240, 950, 1100, 130], [1240, 1250, 1300, 240], [2760, 2050, 240, 200]] })).png().toBuffer();
    const { ctx, page: p } = await open();
    for (const [w, h] of [[8000, 6000], [12000, 9000]]) {
      const big = await sharp(base).resize(w, h, { kernel: "nearest" }).jpeg({ quality: 85 }).toBuffer();
      await put(p, big);
      await p.getByText(/照片很大，存出來會縮成/).or(p.locator(".iw-canvas[data-tool]")).first().waitFor({ timeout: 30000 });
      if (await p.locator("#iw-to").count()) { await p.locator("#iw-to").fill("甲"); await p.locator("#iw-purpose").fill("乙"); await btn(p, "下一步，遮欄位").click(); }
      await btn(p, "復原").and(p.locator(":disabled")).waitFor();
      await coverAll(p, "box");
      const o = await exportClean(p);
      assert.deepEqual([o.w, o.h], [4096, 3072]);
    }
    await ctx.close();
  },
});

// ═══ 亂用 ═════════════════════════════════════════════
const strokes = async (p) => { let n = 0; for (; n < 40 && (await btn(p, "復原").isEnabled()); n++) await btn(p, "復原").click(); return n; };
/** 有沒有左右捲動、字有沒有被切掉或擠出按鈕 */
const squeezed = (p) => p.evaluate(() => {
  // 只看這個工具自己的範圍。全站選單在電腦上放大兩倍會超出，那是共用元件
  const W = document.documentElement.clientWidth, bad = [];
  for (const e of document.querySelectorAll("section.iw button, section.iw label, section.iw a, section.iw input, section.iw p, section.iw li")) {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || e.id === "iw-file") continue;
    const size = parseFloat(getComputedStyle(e).fontSize), words = e.textContent.trim();
    if (words.length > 5 && e.tagName !== "INPUT" && !e.classList.contains("sr-only") && r.width < size * 5.5) bad.push(`被擠成直排：${words.slice(0, 14)}`);
    if (r.right > W + 1) bad.push(`超出畫面：${e.textContent.slice(0, 14) || e.id}`);
    if (e.tagName !== "INPUT" && e.scrollWidth > e.clientWidth + 2) bad.push(`字被擠出去：${e.textContent.slice(0, 14)}`);
  }
  return bad;
});
const rough = {
  "全選整頁、或從旁邊拖過來反白之後，還塗得上去": async () => {
    for (const how of ["all", "drag"]) {
      const { ctx, page: p } = await open(DESK);
      await toCover(p, await photo());
      const { box } = await look(p);
      if (how === "all") { await p.mouse.click(box.x + box.width / 2, box.y + box.height + 24); await p.keyboard.press("Control+a"); }
      else { const h = await title(p).boundingBox(); await drag(p, h.x + 40, h.y + 8, box.x + 300, box.y + box.height + 30); }
      for (let i = 0; i < 5; i++) await drag(p, box.x + 150, box.y + 60 + i * 50, box.x + 350, box.y + 60 + i * 50);
      assert.equal(await strokes(p), 5, how);
      await ctx.close();
    }
  },
  "瀏覽器漏送「放開滑鼠」時，沒按著就不會繼續塗；漏送「按下」也塗得到": async () => {
    const { ctx, page: p } = await open(DESK);
    await toCover(p, await photo());
    const { box } = await look(p);
    const eat = (type) => p.evaluate((t) => window.addEventListener(t, (e) => { e.stopImmediatePropagation(); }, { capture: true, once: true }), type);
    await eat("pointerup");
    await drag(p, box.x + 100, box.y + 80, box.x + 200, box.y + 80);
    await p.mouse.move(box.x + 500, box.y + 400, { steps: 8 });
    const dark = async () => { const { img } = await look(p); let n = 0; for (let i = 0; i < img.d.length; i += 3) n += img.d[i] + img.d[i + 1] + img.d[i + 2] < 10; return n; };
    const one = await dark();
    assert.ok(one > 1500 && one < 6000, `只該有一短條，實際 ${one}`);
    await p.mouse.move(box.x + 100, box.y + 300);
    await eat("pointerdown");
    await drag(p, box.x + 100, box.y + 300, box.x + 200, box.y + 300);
    assert.equal(await strokes(p), 2);
    await ctx.close();
  },
  "假證件改了一格再換真照片：沒改的那格清空，並回到「寫用途」": async () => {
    const { ctx, page: p } = await open();
    await btn(p, "先拿假證件試試").click();
    await btn(p, "申辦門號").click();
    await btn(p, "下一步，遮欄位").click();
    await finish(p);
    await put(p, await photo());
    await p.getByRole("heading", { name: "這張要給誰、做什麼用？" }).waitFor();
    assert.deepEqual([await p.locator("#iw-to").inputValue(), await p.locator("#iw-purpose").inputValue()], ["", "申辦門號"]);
    await btn(p, /存下來/).click();
    await p.getByText("「交給誰」還沒填").waitFor();
    await ctx.close();
  },
  "用途只打「使用」不會印出「（做什麼）」；自己多打「僅供」不會印兩次": async () => {
    const { ctx, page: p } = await open();
    await put(p, await photo());
    await p.locator("#iw-to").fill("僅供 甲公司");
    await p.locator("#iw-purpose").fill("使用");
    await btn(p, "下一步，遮欄位").click();
    await p.getByText("「拿去做什麼」還沒填").waitFor();
    await p.locator("#iw-purpose").fill("僅供租屋使用");
    await btn(p, "下一步，遮欄位").click();
    await finish(p);
    assert.match(await p.locator(".iw-final img").getAttribute("alt"), /「僅供 甲公司 租屋使用 \d{4}\/\d\d\/\d\d」/);
    await ctx.close();
  },
  "別人傳來帶 #cover 的網址：直接從頭開始，不會說「重新整理過」；真的重新整理才說": async () => {
    const { ctx, page: p } = await open(PHONE, { url: `${URL_}#cover` });
    await home(p).waitFor();
    assert.deepEqual(await alerts(p), []);
    await put(p, await photo());
    await p.locator("#iw-to").waitFor();
    await p.reload({ waitUntil: "networkidle" });
    await p.locator("section.iw [role=alert]", { hasText: "重新整理過" }).waitFor();
    await ctx.close();
  },
  "第一格按 Enter 會到第二格，不會先跳紅字": async () => {
    const { ctx, page: p } = await open();
    await put(p, await photo());
    await p.locator("#iw-to").fill("王小明");
    await p.keyboard.press("Enter");
    assert.equal(await p.evaluate(() => document.activeElement.id), "iw-purpose");
    assert.equal(await p.locator("#iw-missing").count(), 0);
    await p.keyboard.type("租屋");
    await p.keyboard.press("Enter");
    await p.getByRole("heading", { name: "不用給的欄位，塗掉" }).waitFor();
    await ctx.close();
  },
  "分享選單開著時再點一下，不會冒出「打不開」": async () => {
    const { ctx, page: p } = await open(PHONE, { before: (q) => q.addInitScript(() => { window.shares = 0; navigator.canShare = () => true; navigator.share = () => (window.shares++ ? Promise.reject(new DOMException("already", "InvalidStateError")) : new Promise((r) => setTimeout(r, 800))); }) });
    await toCover(p, await photo());
    await finish(p);
    await btn(p, "傳出去").evaluate((b) => { b.click(); b.click(); b.click(); });
    await sleep(300);
    assert.equal(await p.evaluate(() => window.shares), 1);
    assert.equal(await p.getByText("分享選單打不開").count(), 0);
    await ctx.close();
  },
  "瀏覽器把「退後」吃掉也不通知：回去修改、清掉都照樣有反應，還能重來": async () => {
    const { ctx, page: p } = await open();
    const jpg = await photo();
    await toCover(p, jpg);
    await finish(p);
    await p.evaluate(() => { history.go = () => {}; });
    await btn(p, "回去修改").click();
    await p.getByRole("heading", { name: "不用給的欄位，塗掉" }).waitFor({ timeout: 1500 });
    await sleep(1100);
    await finish(p);
    await btn(p, /清掉/).click();
    await home(p).waitFor({ timeout: 1500 });
    await put(p, jpg);
    await p.locator("#iw-to").waitFor({ timeout: 5000 });
    assert.equal(await p.locator("#iw-to").inputValue(), "");
    await ctx.close();
  },
  "瀏覽器不准再改網址（按太快時 Safari 會這樣）：流程照走": async () => {
    const { ctx, page: p } = await open();
    await p.evaluate(() => { history.pushState = history.replaceState = () => { throw new DOMException("too many", "SecurityError"); }; });
    await toCover(p, await photo());
    await finish(p);
    await btn(p, "回去修改").click();
    await p.getByRole("heading", { name: "不用給的欄位，塗掉" }).waitFor();
    await btn(p, /寫用途/).click();
    await p.getByRole("heading", { name: "這張要給誰、做什麼用？" }).waitFor();
    await ctx.close();
  },
  "瀏覽器不送「畫面更新」通知：照片打得開、存得出來，不會卡在「打開中」": async () => {
    const { ctx, page: p } = await open();
    await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
    await p.locator("#iw-file").setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: await photo() });
    const hit = (re) => p.evaluate((s) => [...document.querySelectorAll("section.iw button")].find((b) => new RegExp(s).test(b.textContent)).click(), re);
    await p.waitForFunction(() => document.querySelector("#iw-to"), null, { polling: 50 });
    await p.locator("#iw-to").fill("甲");
    await p.locator("#iw-purpose").fill("乙");
    await hit("存下來");
    await p.waitForFunction(() => document.querySelector(".iw-final img"), null, { polling: 50 });
    await ctx.close();
  },
  "離開後按上一頁，瀏覽器把整頁從記憶體叫回來：照片和字已經清掉": async () => {
    const { ctx, page: p } = await open();
    await toCover(p, await photo());
    await finish(p);
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await home(p).waitFor();
    assert.match((await alerts(p)).join(), /照片沒有留著/);
    assert.ok(!(await p.content()).includes("測試收件人"));
    assert.equal(await btn(p, "繼續弄剛才那張").count(), 0);
    await ctx.close();
  },
  "斷網後從選圖做到存檔，再連回來：0 個請求": async () => {
    const { ctx, page: p } = await open();
    await p.locator("[role=status]", { hasText: "載好了" }).waitFor();
    const seen = [];
    ctx.on("request", (r) => /^https?:/.test(r.url()) && seen.push(r.url()));
    await ctx.setOffline(true);
    await toCover(p, await photo());
    await coverAll(p, "box");
    await exportClean(p);
    assert.deepEqual(seen, []);
    await ctx.setOffline(false);
    await sleep(800);
    assert.deepEqual(seen.filter((u) => !u.startsWith(new URL(URL_).origin)), []);
    await ctx.close();
  },
  "網路很慢，程式還沒到就先選好照片：到了會自己接著做": async () => {
    const { ctx, page: p } = await open(PHONE, { wait: "commit", before: (q) => q.route(/\.js(\?|$)/, async (r) => { await sleep(1500); await r.continue().catch(() => {}); }) });
    await p.locator("#iw-file").setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: await photo() });
    await p.locator("#iw-to").waitFor({ timeout: 20000 });
    await ctx.close();
  },
  "不給用 localStorage、關閉動態效果、深色模式：整套做得完": async () => {
    const { ctx, page: p } = await open({ ...PHONE, colorScheme: "dark", reducedMotion: "reduce" }, { before: (q) => q.addInitScript(() => { for (const k of ["localStorage", "sessionStorage", "indexedDB"]) Object.defineProperty(window, k, { get() { throw new DOMException("denied", "SecurityError"); } }); }) });
    await toCover(p, await photo());
    await coverAll(p, "box");
    await exportClean(p);
    await ctx.close();
  },
  "LINE 裡打開：有換瀏覽器的連結；存圖沒反應時有退路，也不會當成已經存好": async () => {
    const { ctx, page: p } = await open({ ...PHONE, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Line/15.20.0/IAB" }, { before: (q) => q.addInitScript(() => { delete Navigator.prototype.share; delete Navigator.prototype.canShare; }) });
    assert.equal(await p.getByRole("link", { name: /換到瀏覽器/ }).getAttribute("href"), "?openExternalBrowser=1");
    await toCover(p, await photo());
    await finish(p);
    await p.getByRole("link", { name: /存圖片/ }).click();
    await p.getByText("長按這張成品圖").waitFor();
    assert.equal(await p.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; }), true, "還沒存到就要離開，應該先問");
    await ctx.close();
  },
  "只用鍵盤：填字、選工具、加框、移動、存檔": async () => {
    const { ctx, page: p } = await open(DESK);
    await put(p, await photo());
    await p.locator("#iw-to").focus();
    await p.keyboard.type("甲");
    await p.keyboard.press("Enter");
    await p.keyboard.type("乙");
    await p.keyboard.press("Enter");
    await p.getByRole("heading", { name: "不用給的欄位，塗掉" }).waitFor();
    const tab = async (re) => { for (let i = 0; i < 25; i++) { await p.keyboard.press(engine === "webkit" ? "Alt+Tab" : "Tab"); if (re.test(await p.evaluate(() => document.activeElement.textContent + (document.activeElement.getAttribute("aria-label") ?? "")))) return; } throw new Error(`Tab 走不到 ${re}`); };
    await tab(/^塗黑/);
    await p.keyboard.press("ArrowRight");
    assert.equal(await p.getByRole("radio", { name: "拉框" }).getAttribute("aria-checked"), "true");
    await tab(/直接加一個框/);
    await p.keyboard.press("Enter");
    const before = (await look(p)).img;
    for (let i = 0; i < 12; i++) await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Shift+ArrowRight");
    assert.ok(Buffer.compare(before.d, (await look(p)).img.d), "方向鍵要能移動黑框");
    await tab(/看成品/);
    await p.keyboard.press("Enter");
    await p.locator(".iw-final img").waitFor();
    await ctx.close();
  },
  "打字欄位不送雲端拼字檢查": async () => {
    const { ctx, page: p } = await open();
    await put(p, await photo());
    for (const id of ["#iw-to", "#iw-purpose"]) assert.equal(await p.locator(id).evaluate((e) => e.spellcheck), false);
    await ctx.close();
  },
  "切到別的分頁再回來，做到一半的還在": async () => {
    const { ctx, page: p } = await open();
    await toCover(p, await photo());
    await coverAll(p, "box");
    const other = await ctx.newPage();
    await other.goto("about:blank");
    await sleep(400);
    await p.bringToFront();
    await exportClean(p);
    await ctx.close();
  },
  "亂按 12 秒：不會壞、不會退出這一頁，最後還能清掉重來": async () => {
    const { ctx, page: p } = await open();
    p.on("dialog", (d) => d.dismiss());
    const jpg = await photo();
    let seed = 7;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    await put(p, jpg);
    await p.locator("#iw-to").fill("甲");
    await p.locator("#iw-purpose").fill("乙");
    for (const until = Date.now() + 12000; Date.now() < until; ) {
      const act = rnd(10);
      if (act < 7) await p.evaluate((n) => { const b = [...document.querySelectorAll("section.iw button")].filter((x) => !x.disabled && !/複製|清掉/.test(x.textContent)); b[n % b.length]?.click(); b[(n * 7) % b.length]?.click(); }, rnd(1000));
      else if (act === 7) await p.mouse.click(60 + rnd(250), 200 + rnd(200)).catch(() => {});
      else if (act === 8) await p.evaluate(() => { if (location.hash) history.back(); });
      else await put(p, jpg).catch(() => {});
      assert.ok(p.url().startsWith(URL_), p.url());
      await sleep(rnd(60));
    }
    await sleep(1300);
    assert.ok((await title(p).innerText()).length > 3);
    if (await home(p).count()) await btn(p, /繼續弄剛才那張/).click();
    await btn(p, /寫用途/).click().catch(() => {});
    await btn(p, /存下來/).click();
    await p.locator(".iw-final img").waitFor();
    await btn(p, /清掉/).click();
    await home(p).waitFor();
    await ctx.close();
  },
};
for (const [w, h] of [[320, 568], [375, 667], [430, 932], [667, 375], [568, 250], [1024, 700], [1280, 800]]) {
  rough[`${w}×${h}，一般和放大兩倍的字：每一步都沒破版、字沒被切掉`] = async () => {
    for (const fs of w < 1000 ? [16, 32] : [16, 20, 24, 32]) {
      const { ctx, page: p } = await open({ ...(w < 1000 ? PHONE : {}), viewport: { width: w, height: h } }, { before: (q) => q.addInitScript((n) => document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = `${n}px`; }), fs) });
      const bad = [];
      const check = async (s) => { for (const b of await squeezed(p)) bad.push(`${fs}px ${s} ${b}`); };
      await check("開頭");
      if (w > h && fs === 16) assert.ok(await p.locator("label[for=iw-file]").first().evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight || innerHeight < 300), "橫放第一眼要看得到選照片");
      await put(p, await photo());
      await p.locator("#iw-to").fill("🐱👨‍👩‍👧‍👦房東王大明太太與她的好朋友共同出租人代理人甲乙丙");
      await p.locator("#iw-purpose").fill("SupercalifragilisticRentalAgre");
      await p.locator("details summary").first().click();
      await check("寫用途");
      await press(p, "下一步，遮欄位");
      for (const t of ["塗黑", "拉框", "移動"]) { await tool(p, t); await check(t); }
      await finish(p);
      await check("成品");
      assert.deepEqual(bad, []);
      await ctx.close();
    }
  };
}

// ═══ 關掉之後，電腦裡還找不找得到 ═══════════════════════
async function trace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `iw-trace-${engine}-`));
  const [TO, WHY, INSIDE, NAME] = ["龘靐齉收件暗號", "麤鱻用途暗號", "PLANTED-IN-PHOTO-9Z", "PLANTED-FILENAME"];
  const clean = await photo(CARD, { turn: 6 });
  const jpg = Buffer.concat([clean.subarray(0, 2), Buffer.from([0xff, 0xfe, 0, INSIDE.length + 2]), Buffer.from(INSIDE), clean.subarray(2)]);
  const opts = {
    acceptDownloads: true, viewport: { width: 390, height: 700 },
    ...(engine === "chromium" ? { channel: "chromium" } : {}),
    ...(engine === "firefox" ? { firefoxUserPrefs: { "browser.sessionstore.resume_from_crash": true, "browser.sessionstore.interval": 1000, "browser.cache.disk.enable": true, "browser.formfill.enable": true } } : {}),
  };
  let ctx = await launcher.launchPersistentContext(dir, opts);
  let p = ctx.pages()[0] ?? (await ctx.newPage());
  const sent = [];
  let phase = "載入";
  ctx.on("request", (r) => /^https?:/.test(r.url()) && sent.push({ phase, url: r.url(), method: r.method(), body: r.postData() ?? "" }));
  p.on("websocket", (w) => sent.push({ phase, url: w.url(), method: "WS", body: "" }));
  p.on("dialog", (d) => d.accept());
  const stored = () => p.evaluate(async () => [Object.keys(localStorage), Object.keys(sessionStorage), (await indexedDB.databases?.())?.map((d) => d.name) ?? [], "caches" in window ? await caches.keys() : [], (await navigator.serviceWorker?.getRegistrations?.()) ?? [], document.cookie ? [document.cookie] : []].flat());
  await run({
    "選圖到存檔 0 個請求，瀏覽器裡沒存任何東西，清掉後頁面上也沒有": async () => {
      await p.goto(URL_, { waitUntil: "networkidle" });
      // 網站會先偷跑選單上的其他頁面（只有頁面網址），等它跑完再開始算
      for (let n = -1; n !== sent.length; await sleep(1500)) n = sent.length;
      phase = "使用中";
      await put(p, jpg, `${NAME}.jpg`);
      await p.locator("#iw-to").pressSequentially(TO, { delay: 20 });
      await p.locator("#iw-purpose").pressSequentially(WHY, { delay: 20 });
      await btn(p, "下一步，遮欄位").click();
      await coverAll(p, "box");
      await exportClean(p);
      assert.deepEqual(sent.filter((r) => r.phase === "使用中"), []);
      assert.deepEqual(await stored(), []);
      phase = "清掉後";
      await btn(p, /清掉/).click();
      await home(p).waitFor();
      assert.ok(!(await p.content()).includes(TO));
      assert.deepEqual(await stored(), []);
    },
    "再做一張、不清就重新整理：字和照片都沒回來": async () => {
      await put(p, jpg, `${NAME}.jpg`);
      await p.locator("#iw-to").fill(TO);
      await p.locator("#iw-purpose").fill(WHY);
      await sleep(1500);
      await p.reload({ waitUntil: "networkidle" });
      assert.ok(!(await p.content()).includes(TO));
      await put(p, jpg, `${NAME}.jpg`);
      await p.locator("#iw-to").fill(TO);
      await sleep(1500);
    },
  }, 1);
  await ctx.close();
  await run({
    "關掉瀏覽器，翻整個使用者資料夾：照片、檔名、填的字都找不到": async () => {
      const found = [];
      let files = 0;
      let control = false;
      for (const f of fs.readdirSync(dir, { recursive: true })) {
        const full = path.join(dir, f);
        let b;
        try { if (!fs.statSync(full).isFile()) continue; b = fs.readFileSync(full); } catch { continue; }
        files++;
        control ||= b.includes("id-watermark");
        for (const s of [TO, WHY, INSIDE, NAME]) if (b.includes(s) || b.includes(Buffer.from(s, "utf16le")) || b.includes(encodeURIComponent(s))) found.push(`${s} 在 ${f}`);
      }
      assert.deepEqual(found, []);
      // 對照：連網址都找不到，代表這個瀏覽器根本沒寫進磁碟，這項就沒有說服力，要講清楚
      return `${files} 個檔案，${control ? "同一個資料夾裡找得到這頁的網址，代表搜尋有效" : "這個瀏覽器沒把瀏覽紀錄寫進磁碟"}`;
    },
    "重開瀏覽器再進來：是全新的一頁": async () => {
      ctx = await launcher.launchPersistentContext(dir, opts);
      p = ctx.pages()[0] ?? (await ctx.newPage());
      await p.goto(URL_, { waitUntil: "networkidle" });
      await home(p).waitFor();
      assert.deepEqual(await alerts(p), []);
      assert.ok(!(await p.content()).includes(TO));
      await ctx.close();
    },
    "全程沒有任何請求帶著檔名、填的字或上傳內容": async () => {
      const own = new URL(URL_).origin;
      for (const r of sent) {
        assert.ok(["GET", "HEAD"].includes(r.method) && !r.body, `${r.method} ${r.url}`);
        assert.ok(r.url.startsWith(own) || /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(r.url), r.url);
        for (const s of [TO, WHY, NAME]) assert.ok(!decodeURIComponent(r.url).includes(s), r.url);
      }
      return `${sent.length} 個請求，都是載入頁面用的`;
    },
  }, 1);
}

if (group === "trace") await trace();
else {
  browser = await launcher.launch({ args: engine === "chromium" ? ["--mute-audio"] : [], firefoxUserPrefs: { "media.volume_scale": "0.0" } });
  await run(group === "cover" ? cover : rough);
  await run({ "過程中主控台沒有錯誤": async () => assert.deepEqual([...new Set(errors)], []) });
  await Promise.race([browser.close(), sleep(3000)]);
}
console.log(`${group} ${engine}：過 ${passed}，沒過 ${failed}`);
process.exit(failed ? 1 : 0);
