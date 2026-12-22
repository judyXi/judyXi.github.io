// FormKit 放進真 Google 帳號「會出事」的情況：node --test scripts/form-kit-google.test.mjs
// 想看修正前壞在哪：FORMKIT_DIR=<舊版 form-kit 資料夾> node --test scripts/form-kit-google.test.mjs
// ⚠️ 用的是 fake-google.mjs 的模擬環境，不代表真帳號已經通過。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fakeGoogle } from "./fake-google.mjs";

const KIT = process.env.FORMKIT_DIR || path.join(process.cwd(), "public", "demos", "form-kit");
const plain = (x) => JSON.parse(JSON.stringify(x));
const TUE = new Date(2026, 11, 22, 21, 0);  // 週二晚上
const THU = new Date(2026, 11, 24, 10, 0);  // 週四（截單後）

function project(config, opts = {}) {
  const g = fakeGoogle(opts);
  const ctx = vm.createContext({ console, ...g.globals });
  const run = (f) => vm.runInContext(fs.readFileSync(path.join(KIT, f), "utf8"), ctx, { filename: f });
  ["formkit-core.js", `configs/${config}.js`, "apps-script/Main.gs", ...(opts.files || [])].forEach(run);
  const cfg = Object.values(ctx.FORMKIT_CONFIGS)[0];
  return { ...g, ctx, cfg, FK: ctx.FormKit };
}
// 手動建好的回覆分頁（不經過 FormBuilder），兩個版本都能跑
function sheetFor(p, { typed = false, header } = {}) {
  const sh = p.ss.insertSheet(p.cfg.sheet.name);
  const cols = p.ctx.expectedColumns_(p.cfg);
  if (header) cols[0] = header;
  sh.getRange(1, 1, 1, cols.length).setValues([cols]);
  if (typed) cols.forEach((_, i) => sh.typed.add(i + 1));
  return sh;
}
function submit(p, sh, answers, { fromSheet = sh } = {}) {
  const hs = sh.data[0];
  const n = sh.getLastRow() + 1;
  sh.getRange(n, 1, 1, hs.length).setValues([hs.map((h) => answers[h] ?? "")]);
  p.ctx.onFormSubmitHandler({ range: { getRow: () => n, getSheet: () => fromSheet } });
  return { n, get row() { return sh.row(n); } };
}
const order = (time, name, extra = {}) => ({ 時間戳記: time, 姓名: name, 電子郵件: "a.demo@example.com", 取貨點: "門市自取", 匯款後五碼: "12345", ...extra });

// ───────────────────────────── 會卡住三筆測試的
test("卡測試｜回覆分頁欄位不夠：自動欄位要能自己加欄，不能丟錯", () => {
  const p = project("groupbuy", { maxColumns: 13 });
  const sh = sheetFor(p);
  assert.equal(submit(p, sh, order(TUE, "甲", { "檸檬塔（6 入）": 1 })).row["金額"], 360);
});
test("卡測試｜回覆分頁變成「表格」、欄位不給加下拉選單：這張單還是要處理完", () => {
  const p = project("groupbuy", { typedAutoColumns: true });
  const sh = sheetFor(p);
  for (let i = 1; i <= 40; i++) sh.typed.add(i);
  assert.equal(submit(p, sh, order(TUE, "甲", { "檸檬塔（6 入）": 1 })).row["處理狀態"], "已接單");
});
test("卡測試｜第一欄標題是英文 Timestamp：不能安靜地什麼都不做", () => {
  const p = project("groupbuy");
  const sh = sheetFor(p, { header: "Timestamp" });
  assert.equal(submit(p, sh, { ...order(TUE, "甲", { "檸檬塔（6 入）": 1 }), Timestamp: TUE }).row["金額"], 360);
});
test("卡測試｜週四到週六按報表：新單排下一輪，報表要講清楚為什麼是 0", () => {
  const p = project("groupbuy", { now: () => THU });
  const sh = sheetFor(p);
  submit(p, sh, order(THU, "甲", { "檸檬塔（6 入）": 1 }));
  const text = p.FK.reportToText(p.FK.buildReport(p.cfg, p.ctx.evaluatedRows_(p.cfg, sh), THU));
  assert.match(text, /另有 1 張/);
});

// ───────────────────────────── 金額、空值
test("算錯錢｜數量「1.5」不能變成 15 份；看不懂就請店家確認", () => {
  const p = project("groupbuy");
  const r = submit(p, sheetFor(p), order(TUE, "甲", { "檸檬塔（6 入）": "1.5" })).row;
  assert.notEqual(r["金額"], 360 * 15);
  assert.equal(r["處理狀態"], "待確認");
});
test("算錯錢｜全形「２」、「2 份」、「2.0」都要認得是 2", () => {
  const p = project("groupbuy");
  for (const v of ["２", "2 份", "2.0", 2]) {
    const res = p.FK.evaluate(p.cfg, { time: TUE, values: { items: { "檸檬塔（6 入）": v } } }, []);
    assert.equal(res.total, 720, String(v));
  }
});
test("空值｜一樣都沒填數量：不能當成接單成功", () => {
  const p = project("groupbuy");
  const r = submit(p, sheetFor(p), order(TUE, "甲")).row;
  assert.equal(r["處理狀態"], "待確認");
  assert.doesNotMatch(p.logs.join("\n"), /合計： 元/);
});
test("算錯錢｜品項有「拿鐵」和「拿鐵咖啡豆」：不能對到比較短的那個", () => {
  const p = project("groupbuy");
  const cfg = { items: [{ name: "拿鐵", price: 90 }, { name: "拿鐵咖啡豆", price: 450 }] };
  assert.equal(p.FK.findItem(cfg, "拿鐵咖啡豆（半磅）$450").price, 450);
});
test("空值｜後五碼 00789 被存成 789：要補回開頭的 0", () => {
  const p = project("groupbuy");
  const sh = sheetFor(p);
  submit(p, sh, order(TUE, "甲", { "檸檬塔（6 入）": 1, 匯款後五碼: 789, 手機: 911000001 }));
  const log = p.logs.join("\n");
  assert.match(log, /後五碼：00789/);
  assert.match(log, /手機：0911000001/);
});

// ───────────────────────────── 報表
test("報表｜店家手動改「已入帳」：不能再列在還沒付款名單", () => {
  const p = project("groupbuy");
  const sh = sheetFor(p);
  const { n } = submit(p, sh, order(TUE, "甲", { "檸檬塔（6 入）": 1, 匯款後五碼: "" }));
  sh.getRange(n, sh.data[0].indexOf("付款") + 1).setValue("已入帳");
  const rep = p.FK.buildReport(p.cfg, p.ctx.evaluatedRows_(p.cfg, sh), TUE);
  assert.equal(rep.kpis.find((k) => k.label === "還沒付款").value, 0);
});
test("報表｜之後漲價：舊訂單的金額不能跟著變", () => {
  const p = project("groupbuy");
  const sh = sheetFor(p);
  submit(p, sh, order(TUE, "甲", { "檸檬塔（6 入）": 1 }));
  p.cfg.items.find((i) => i.name === "檸檬塔（6 入）").price = 999;
  const rep = p.FK.buildReport(p.cfg, p.ctx.evaluatedRows_(p.cfg, sh), TUE);
  assert.equal(rep.kpis.find((k) => k.label === "金額合計（元）").value, "360");
});
test("報表｜客人姓名打「=…」：報表不能變成公式", () => {
  const p = project("groupbuy", { now: () => TUE });
  const sh = sheetFor(p);
  submit(p, sh, order(new Date(), "'=HYPERLINK(\"http://x\",\"點我\")", { "檸檬塔（6 入）": 1 }));
  p.ctx.runReport();
  assert.deepEqual(Object.keys(p.ss.getSheetByName("備貨表").formulas), []);
});

// ───────────────────────────── 寄信、重複、觸發條件
test("寄信｜客人信箱打錯：店家通知還是要寄到", () => {
  const p = project("groupbuy");
  p.cfg.run.testMode = false;
  p.state.failTo = (to) => to === "a.demo@example.com";
  const r = submit(p, sheetFor(p), order(TUE, "甲", { "檸檬塔（6 入）": 1 })).row;
  assert.deepEqual(p.sent.map((m) => m.to), ["shop@example.com"]);
  assert.match(r["確認信"], /客人沒寄到/);
});
test("寄信｜店家那封失敗後補處理：客人不能收到第二封", () => {
  const p = project("groupbuy");
  p.cfg.run.testMode = false;
  p.state.failTo = (to) => to === "shop@example.com";
  const sh = sheetFor(p);
  const { n } = submit(p, sh, order(TUE, "甲", { "檸檬塔（6 入）": 1 }));
  p.state.failTo = () => false;
  p.ctx.reprocessMissing();
  assert.deepEqual(p.sent.map((m) => m.to), ["a.demo@example.com", "shop@example.com"]);
  assert.equal(sh.row(n)["確認信"], "已寄出");
});
test("寄信｜額度用完：先標記、不寄，之後補寄一次就好", () => {
  const p = project("groupbuy", { quota: 1 });
  p.cfg.run.testMode = false;
  const sh = sheetFor(p);
  const { n } = submit(p, sh, order(TUE, "甲", { "檸檬塔（6 入）": 1 }));
  assert.equal(sh.row(n)["確認信"], "額度用完，待補寄");
  assert.equal(p.sent.length, 0);
  p.state.quota = 100;
  p.ctx.reprocessMissing();
  p.ctx.reprocessMissing();
  assert.equal(p.sent.length, 2);
});
test("寄信｜報表那封寄不出去：報表分頁還是要寫好，不能整個丟錯", () => {
  const p = project("groupbuy", { quota: 0 });
  p.cfg.run.testMode = false;
  sheetFor(p);
  p.ctx.runReport();
  assert.ok(p.ss.getSheetByName("備貨表").getLastRow() > 5);
});
test("寄信｜前一天提醒信寄失敗：下次還要再寄", () => {
  const p = project("booking");
  p.cfg.run.testMode = false;
  const sh = sheetFor(p);
  const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(0, 0, 0, 0);
  p.cfg.rules = p.cfg.rules.filter((r) => r.type !== "closedDay");
  submit(p, sh, { 時間戳記: new Date(), 姓名: "甲", 電子郵件: "a.demo@example.com", 手機: "0911-000-201", 服務項目: "手部保養", 預約日期: t, 時段: "13:00", 第一次來嗎: "是" });
  p.sent.length = 0;
  p.state.failTo = () => true;
  p.ctx.sendReminders();
  p.state.failTo = () => false;
  p.ctx.sendReminders();
  p.ctx.sendReminders();
  assert.equal(p.sent.length, 1);
});
test("觸發｜同一份試算表還有別張表單：不能拿別張的列號來處理", () => {
  const p = project("groupbuy");
  const sh = sheetFor(p);
  const other = p.ss.insertSheet("別的表單");
  const { row } = submit(p, sh, order(TUE, "甲", { "檸檬塔（6 入）": 1 }), { fromSheet: other });
  assert.equal(row["確認信"] ?? "", "");
});
test("觸發｜寫完先存檔（flush）再放鎖，下一張才看得到這張的數量", () => {
  const p = project("groupbuy");
  submit(p, sheetFor(p), order(TUE, "甲", { "檸檬塔（6 入）": 1 }));
  assert.ok(p.state.flushes > 0);
  assert.equal(p.state.locked, 0);
});
test("重複｜回覆分頁被店家改成新到舊排序：限量還是照送出時間算", () => {
  const p = project("groupbuy");
  const sh = sheetFor(p);
  // 上面那列比較晚送出、下面那列比較早（店家排序過），兩張都還沒處理
  const hs = sh.data[0];
  for (const o of [order(new Date(TUE.getTime() + 60000), "晚", { "6 吋草莓戚風": 15 }), order(TUE, "早", { "6 吋草莓戚風": 15 })]) {
    sh.getRange(sh.getLastRow() + 1, 1, 1, hs.length).setValues([hs.map((h) => o[h] ?? "")]);
  }
  p.ctx.reprocessMissing();
  assert.equal(sh.row(2)["處理狀態"], "候補");
  assert.equal(sh.row(3)["處理狀態"], "已接單");
});

export { project, plain, TUE, THU };
