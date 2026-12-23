// 三筆測試包的演練：在模擬環境把「貼上 → 測試① → 送三筆 → 測試② → 測試③」整個走一遍，
// 再故意弄壞，確認測試② 真的抓得到。node --test scripts/form-kit-verify3.test.mjs
// ⚠️ 模擬環境通過，不等於真的 Google 帳號通過；真機結果由人確認。
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { fakeGoogle } from "./fake-google.mjs";
import { build } from "./form-kit-bundle.mjs";

const VERIFY = build("驗證用程式-整份貼上.txt");
const SHOP = build("換店用程式-整份貼上.txt");
const BLANK = build("換店用設定-空白訂購單.txt");
const TUE = new Date(2026, 11, 22, 21, 0);

function open(sources, opts) {
  const g = fakeGoogle(opts);
  const ctx = vm.createContext({ console, ...g.globals });
  [].concat(sources).forEach((s) => vm.runInContext(s, ctx));
  return { ...g, ctx, tab: (n) => g.ss.getSheetByName(n) };
}
const links = (p) => [3, 4, 5].map((r) => p.tab("測試步驟").get(r, 8));
async function three(p, at = TUE, sequence = [0, 1, 2]) {
  for (const i of sequence) await p.forms[0].openAndSubmit(links(p)[i], p.ctx, new Date(at.getTime() + i * 60000));
}
const bad = (list) => Array.from(list).filter((x) => !x.ok).map((x) => `${x.who}｜${x.what}｜要 ${x.want}｜得 ${x.got}`);
const setStatus = (p, row, v) => { const sh = p.tab("測試訂單"); sh.getRange(row, sh.data[0].indexOf("處理狀態") + 1).setValue(v); };

test("選單：貼上後重新整理，三個測試按鈕在最上面", () => {
  const p = open(VERIFY);
  p.ctx.onOpen();
  assert.equal(p.menus[0].title, "小幫手");
  assert.deepEqual(p.menus[0].items.slice(0, 3).map((x) => x[0]), ["測試① 建立測試表單", "測試② 核對三筆結果", "測試③ 停用排程並關閉表單"]);
  for (const it of p.menus[0].items.filter(Boolean)) assert.equal(typeof p.ctx[it[1]], "function", it[0]);
});

const worlds = {
  "一般情況": {},
  "帳號是英文介面（第一欄叫 Timestamp）": { timeHeader: "Timestamp" },
  "回覆分頁是表格，連程式加的欄位也被鎖格式": { typedAutoColumns: true },
  "回覆分頁不是表格（舊行為）": { tableTyped: false },
  "開頭的 0 被吃掉": { eatLeadingZeros: true },
  "新分頁慢 5 秒才出現": { sheetDelay: 5 },
  "回覆分頁欄位很少": { maxColumns: 12 },
  "建表單預設變成沒發布": { formPublishedDefault: false },
};
for (const [name, opts] of Object.entries(worlds)) {
  test(`整段走一遍｜${name}`, async () => {
    const p = open(VERIFY, opts);
    p.ctx.testSetup();
    assert.match(p.alerts.at(-1), /準備好了/);
    assert.deepEqual(Array.from(p.triggers, (t) => t.handler).sort(), ["onFormSubmitHandler", "runReport"]);
    await three(p);
    const list = p.ctx.testCheck();
    assert.deepEqual(bad(list), []);
    assert.ok(list.length >= 40, `核對項目 ${list.length}`);
    assert.match(p.tab("核對結果").get(1, 1), /^✓/);
    p.ctx.testStop();
    assert.equal(p.triggers.length, 0);
    await assert.rejects(p.forms[0].openAndSubmit(links(p)[0], p.ctx), /沒有開放/);
    assert.equal(p.sent.length, 0, "整段測試一封信都不能寄");
  });
}

const days = { "週日": [2026, 11, 27, 9, 0, "2027/01/02（六）"], "週三 21:50": [2026, 11, 23, 21, 50, "2026/12/26（六）"], "週三 22:01": [2026, 11, 23, 22, 1, "2027/01/02（六）"], "週四": [2026, 11, 24, 10, 0, "2027/01/02（六）"], "週六": [2026, 11, 26, 10, 0, "2027/01/02（六）"] };
for (const [name, [y, m, d, h, mi, pickup]] of Object.entries(days)) {
  test(`哪天測都一樣｜${name} → 取貨日 ${pickup}`, async () => {
    const p = open(VERIFY);
    p.ctx.testSetup();
    await three(p, new Date(y, m, d, h, mi));
    assert.deepEqual(bad(p.ctx.testCheck()), []);
    assert.equal(p.tab("測試訂單").row(2)["取貨日"], pickup);
  });
}

// ───────────────────────────── 故意弄壞，測試② 要抓得到、照指示要救得回來
test("抓得到｜只送兩筆", async () => {
  const p = open(VERIFY); p.ctx.testSetup(); await three(p, TUE, [0, 1]);
  assert.ok(bad(p.ctx.testCheck()).some((x) => x.startsWith("第 3 筆｜有沒有進到試算表")));
});
test("抓得到｜排程沒有跑（只有客人的答案，右邊空白）", async () => {
  const p = open(VERIFY); p.ctx.testSetup();
  const kept = p.triggers.splice(0); await three(p);
  assert.equal(bad(p.ctx.testCheck()).filter((x) => /送出後有沒有自動處理/.test(x)).length, 3);
  // 就算按「補處理」把欄位補齊，也不能算自動處理有通過
  p.ctx.reprocessMissing();
  assert.deepEqual(bad(p.ctx.testCheck()).map((x) => x.split("｜")[1]), Array(3).fill("送出後有沒有自動處理"));
  // 照指示：改成已取消、重開排程、重送三筆
  [2, 3, 4].forEach((r) => setStatus(p, r, "已取消")); p.triggers.push(...kept);
  await three(p, new Date(TUE.getTime() + 600000));
  assert.deepEqual(bad(p.ctx.testCheck()), []);
});
test("抓得到｜第 1、2 筆順序反了；照指示重送就會過", async () => {
  const p = open(VERIFY); p.ctx.testSetup();
  await p.forms[0].openAndSubmit(links(p)[1], p.ctx, TUE);
  await p.forms[0].openAndSubmit(links(p)[0], p.ctx, new Date(TUE.getTime() + 60000));
  await p.forms[0].openAndSubmit(links(p)[2], p.ctx, new Date(TUE.getTime() + 120000));
  assert.ok(bad(p.ctx.testCheck()).some((x) => /第 1 筆｜處理狀態/.test(x)));
  setStatus(p, 2, "已取消"); setStatus(p, 3, "已取消");
  await three(p, new Date(TUE.getTime() + 300000), [0, 1]);
  assert.deepEqual(bad(p.ctx.testCheck()), []);
});
test("抓得到｜第 1 筆按了兩次：標「可能重複」；多的改成已取消就會過", async () => {
  const p = open(VERIFY); p.ctx.testSetup();
  await three(p, TUE, [0]); await three(p, new Date(TUE.getTime() + 60000), [0]); await three(p, new Date(TUE.getTime() + 120000), [1, 2]);
  assert.match(p.tab("測試訂單").row(3)["自動標記"], /可能重複/);
  assert.ok(bad(p.ctx.testCheck()).some((x) => /第 1 筆｜送出幾次/.test(x)));
  setStatus(p, 3, "已取消");
  assert.deepEqual(bad(p.ctx.testCheck()), []);
});
test("抓得到｜價格被改過：答案是人工算的，不會跟著程式一起錯", async () => {
  const p = open(VERIFY.replace("price: 520", "price: 530")); p.ctx.testSetup(); await three(p);
  const b = bad(p.ctx.testCheck());
  assert.ok(b.some((x) => x === "第 1 筆｜金額｜要 1390｜得 1410"));
  assert.ok(b.some((x) => /^備貨表｜金額合計/.test(x)));
});
test("擋得住｜時區不是台北：不建表單，說要去哪裡改", () => {
  const p = open(VERIFY, { scriptTz: "America/New_York" });
  assert.throws(() => p.ctx.testSetup(), /專案設定/);
  assert.equal(p.forms.length, 0);
  assert.match(p.alerts.at(-1), /再按一次/);
});
test("擋得住｜測試模式被關掉：不能跑三筆測試", () => {
  const p = open(VERIFY.replace("run: { testMode: true }", "run: { testMode: false }"));
  assert.throws(() => p.ctx.testSetup(), /測試模式/);
  assert.equal(p.triggers.length, 0);
});
test("重按測試①：沿用同一張表單，排程不會變兩份；測試③ 後也能重開", async () => {
  const p = open(VERIFY); p.ctx.testSetup(); p.ctx.testSetup();
  assert.equal(p.forms.length, 1); assert.equal(p.triggers.length, 2);
  p.ctx.testStop(); p.ctx.testSetup(); await three(p);
  assert.deepEqual(bad(p.ctx.testCheck()), []);
});
test("表單擋得住｜數量填 1.5、信箱打錯、後五碼只有 4 碼，根本送不出去", async () => {
  const p = open(VERIFY); p.ctx.testSetup();
  const u = links(p)[0], go = (o) => p.forms[0].openAndSubmit(u, p.ctx, TUE, o);
  await assert.rejects(go({ "6 吋草莓戚風": "1.5" }), /格式不對/);
  await assert.rejects(go({ 電子郵件: "abc" }), /格式不對/);
  await assert.rejects(go({ 匯款後五碼: "1234" }), /格式不對/);
});

// ───────────────────────────── 換店用的空白訂購單
const fillIn = (o = {}) => {
  let s = BLANK.replace("name: '',                       // ★1", `name: '${o.shop ?? "小試身手選物"}', // ★1`).replace("payInfo: ''", `payInfo: '${o.pay ?? "面交付現"}'`);
  for (const line of o.items ?? ["{ name: '測試品 A', price: 250, category: '', limit: null }", "{ name: '測試品 B', price: 90, category: '', limit: 2 }"]) s = s.replace("{ name: '', price: null, category: '', limit: null }", line);
  return s;
};
test("空白設定｜什麼都沒填：建不了表單、開不了排程，單子進來也不會變 0 元", () => {
  const p = open([SHOP, BLANK]);
  p.ctx.onOpen();
  assert.equal(p.menus[0].items[0][0], "依設定建立表單");
  assert.equal(p.menus[0].items.some((x) => x && /測試①/.test(x[0])), false, "換店版不能有測試按鈕");
  for (const fn of ["createFormFromConfig", "setupTriggers", "checkSetup"]) {
    assert.throws(() => p.ctx[fn](), /還沒填/);
    for (const w of ["店名還沒填", "付款方式還沒填", "還沒填任何品項"]) assert.ok(p.alerts.at(-1).includes(w), `${fn} 要說「${w}」`);
  }
  assert.equal(p.forms.length + p.triggers.length, 0);
  const sh = p.ss.insertSheet("訂單"); sh.appendRow(["時間戳記", "姓名"]); sh.appendRow([TUE, "甲"]);
  assert.throws(() => p.ctx.onFormSubmitHandler({ range: sh.getRange(2, 1) }), /還沒填/);
  assert.deepEqual(sh.data[1].slice(2), []);
});
test("空白設定｜填一半：說得出是哪一個品項缺什麼", () => {
  const say = (items) => { const p = open([SHOP, fillIn({ items })]); try { p.ctx.cfg_(); return ""; } catch (e) { return e.message; } };
  assert.match(say(["{ name: '測試品 A', price: null, category: '', limit: null }"]), /「測試品 A」還沒填價格/);
  assert.match(say(["{ name: '', price: 250, category: '', limit: null }"]), /還沒填品名/);
  assert.match(say(["{ name: '測試品 A', price: 0, category: '', limit: null }"]), /價格是 0/);
  assert.match(say(["{ name: '測試品 A', price: '250元', category: '', limit: null }"]), /直接寫數字/);
  assert.match(say(["{ name: '測試品 A', price: 250, category: '', limit: null }"]), /^$/); // 其他兩行空著沒關係
});
test("空白設定｜填好就能用：表單題目自動對上、金額對、庫存 2 份超過變候補", async () => {
  const p = open([SHOP, fillIn()]);
  p.ctx.createFormFromConfig();
  p.ctx.setupTriggers();
  const f = p.forms[0];
  assert.ok(f.isPublished());
  assert.equal(p.ctx.checkSetup().length, 0);
  const url = (a) => p.ctx.prefilledUrl_(f, a);
  const base = { 姓名: "甲", 電子郵件: "a@example.com", 手機: "0911000001", 取貨方式: "面交自取" };
  await f.openAndSubmit(url({ ...base, "測試品 A": "2", "測試品 B": "2" }), p.ctx, TUE);
  await f.openAndSubmit(url({ ...base, 姓名: "乙", 電子郵件: "b@example.com", "測試品 B": "1" }), p.ctx, new Date(TUE.getTime() + 60000));
  const sh = p.tab("訂單");
  assert.equal(sh.row(2)["金額"], 680);
  assert.equal(sh.row(3)["處理狀態"], "候補");
  p.ctx.runReport();
  assert.equal(p.sent.length, 0);
  assert.match(p.tab("信件預覽").get(2, 7), /付款方式：面交付現/);
  assert.doesNotMatch(p.tab("信件預覽").data.flat().join("\n"), /\{\w+\}|undefined|NaN/);
});
