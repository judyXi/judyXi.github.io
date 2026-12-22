// A 套餐「表單與試算表自動化」的回歸測試：node --test scripts/
// 1) 核心規則（團購、預約兩個情境）  2) 用假的 Google 環境跑 Apps Script 主程式 Main.gs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const KIT = path.join(process.cwd(), "public", "demos", "form-kit");
// vm 裡建立的陣列和這邊的原型不同，比對前先轉成一般的值
const plain = (x) => JSON.parse(JSON.stringify(x));
const read = (f) => fs.readFileSync(path.join(KIT, f), "utf8");

function load(files, extra = {}) {
  const ctx = vm.createContext({ console, ...extra });
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
const coreCtx = () => load(["formkit-core.js", "configs/groupbuy.js", "configs/booking.js", "demo-data/groupbuy.js", "demo-data/booking.js"]);

// 示範週一 2026-12-21 10:30（和截圖用的同一週）
const MONDAY = new Date(2026, 11, 21, 10, 30);

function simulate(ctx, id) {
  const FK = ctx.FormKit, cfg = ctx.FORMKIT_CONFIGS[id], demo = ctx.FORMKIT_DEMO[id];
  const conv = (vals) => {
    const v = JSON.parse(JSON.stringify(vals));
    for (const f of cfg.fields) if (f.type === "date" && /^\+\d+$/.test(v[f.key] || "")) v[f.key] = FK.dayKey(FK.addDays(MONDAY, +v[f.key]));
    return v;
  };
  const rows = [];
  const add = (time, values, status) => {
    const e = { time, values: conv(values) };
    e.res = FK.evaluate(cfg, e, rows.slice());
    e.status = status || e.res.status;
    rows.push(e);
    return e;
  };
  for (const s of demo.seed) {
    const t = FK.addDays(MONDAY, -s.ago[0]);
    const [h, m] = s.ago[1].split(":");
    t.setHours(+h, +m);
    add(t, s.values, s.status);
  }
  const samples = demo.samples.map((s, i) => add(new Date(MONDAY.getTime() + (i + 1) * 180000), s.values));
  return { FK, cfg, rows, samples, add };
}

test("設定檔：規則、欄位、品項都合法", () => {
  const ctx = coreCtx();
  for (const id of ["groupbuy", "booking"]) {
    const cfg = ctx.FORMKIT_CONFIGS[id];
    const keys = cfg.fields.map((f) => f.key);
    assert.equal(new Set(keys).size, keys.length, `${id} 欄位 key 不可重複`);
    const names = cfg.items.map((i) => i.name);
    assert.equal(new Set(names).size, names.length, `${id} 品項名稱不可重複`);
    assert.match(cfg.shop.email, /@example\.com$/, "示範設定只能用 example.com 假信箱");
    assert.equal(cfg.run.testMode, true, "範例設定預設要是測試模式");
    // 每個規則都認得（evaluate 遇到不認得的 type 會丟錯）
    ctx.FormKit.evaluate(cfg, { time: MONDAY, values: {} }, []);
  }
});

test("示範資料：信箱、電話全是假的", () => {
  const ctx = coreCtx();
  for (const id of ["groupbuy", "booking"]) {
    const d = ctx.FORMKIT_DEMO[id];
    for (const s of [...d.seed, ...d.samples]) {
      assert.match(s.values.email, /^[a-z]+\.demo@example\.com$/);
      assert.match(s.values.phone, /^0911-000-\d{3}$/);
    }
  }
});

test("團購：週三 22:00 截單，週六取貨", () => {
  const { FK, cfg } = simulate(coreCtx(), "groupbuy");
  const rule = FK.findRule(cfg, "weeklyRound");
  const pick = (d) => FK.dayKey(FK.roundOf(rule, d).pickup);
  assert.equal(pick(new Date(2026, 11, 21, 10, 30)), "2026-12-26"); // 週一
  assert.equal(pick(new Date(2026, 11, 23, 21, 59)), "2026-12-26"); // 週三截單前
  assert.equal(pick(new Date(2026, 11, 23, 22, 0)), "2026-12-26");  // 剛好 22:00 還算
  assert.equal(pick(new Date(2026, 11, 23, 22, 1)), "2027-01-02");  // 截單後排下週
  assert.equal(pick(new Date(2026, 11, 26, 9, 0)), "2027-01-02");   // 週六當天下單
});

test("團購：限量、付款、備註關鍵字", () => {
  const ctx = coreCtx();
  const { samples, rows, FK, cfg, add } = simulate(ctx, "groupbuy");
  const [over, keyword, unpaid, normal] = samples;
  assert.equal(over.res.status, "候補");
  assert.deepEqual(plain(over.res.flags.map((f) => f.label)), ["超過限量"]);
  assert.equal(keyword.res.flags[0].label, "備註要看");
  assert.equal(unpaid.res.pay, "未付款");
  assert.equal(normal.res.pay, "待對帳");
  assert.equal(normal.res.total, 480 * 2 + 360);
  // 店家把一張草莓戚風訂單改成「已取消」→ 名額釋出，同樣的單就不會再候補
  rows.find((r) => r.values.name === "鄭小姐").status = "已取消";
  const again = add(new Date(MONDAY.getTime() + 3600000), { ...over.values, name: "周小姐" });
  assert.equal(again.res.status, "已接單");
  // 「候補」本身不佔限量
  assert.ok(FK.isReleased(cfg, "候補"));
});

test("預約：額滿、公休、新客、很快就到、備註", () => {
  const { samples } = simulate(coreCtx(), "booking");
  const [full, closed, fresh, soon] = samples;
  assert.equal(full.res.status, "需改期");
  assert.equal(full.res.flags[0].label, "時段已滿");
  assert.equal(closed.res.status, "需改期");
  assert.equal(closed.res.flags[0].label, "公休日");
  assert.equal(fresh.res.status, "已預約");
  assert.deepEqual(plain(fresh.res.flags.map((f) => f.label)), ["新客"]);
  assert.deepEqual(plain(soon.res.flags.map((f) => f.label)), ["今明兩天", "新客", "備註要看"]);
  assert.equal(soon.res.total, 600);
});

test("預約：已取消的預約不佔名額；過去的日期要改期", () => {
  const { add } = simulate(coreCtx(), "booking");
  // 週日 13:00 那筆已取消 → 還有 2 個位子
  const a = add(new Date(MONDAY.getTime() + 7200000), { name: "甲", email: "a.demo@example.com", phone: "0911-000-301", service: "單色凝膠", date: "+6", slot: "13:00", first: "不是", note: "" });
  const b = add(new Date(MONDAY.getTime() + 7300000), { name: "乙", email: "b.demo@example.com", phone: "0911-000-302", service: "單色凝膠", date: "+6", slot: "13:00", first: "不是", note: "" });
  const c = add(new Date(MONDAY.getTime() + 7400000), { name: "丙", email: "c.demo@example.com", phone: "0911-000-303", service: "單色凝膠", date: "+6", slot: "13:00", first: "不是", note: "" });
  assert.equal(a.res.status, "已預約");
  assert.equal(b.res.status, "已預約");
  assert.equal(c.res.status, "需改期");
  const past = add(MONDAY, { name: "丁", email: "d.demo@example.com", phone: "0911-000-304", service: "手部保養", date: "2026-12-19", slot: "13:00", first: "不是", note: "" });
  assert.equal(past.res.flags[0].label, "日期已過");
});

test("信件：每一封都沒有漏換的 {大括號}", () => {
  const ctx = coreCtx();
  for (const id of ["groupbuy", "booking"]) {
    const { FK, cfg, rows } = simulate(ctx, id);
    for (const r of rows) {
      const m = FK.buildMails(cfg, r, r.res);
      for (const mail of [m.customer, m.shop]) {
        assert.ok(mail.subject.length > 5);
        assert.doesNotMatch(mail.subject + mail.body, /\{\w+\}/, `${id} ${r.values.name} 有沒換到的變數`);
        assert.doesNotMatch(mail.body, /undefined|null|NaN/);
      }
      assert.equal(m.customer.to, r.values.email);
    }
    if (cfg.reminder) {
      const due = FK.dueReminders(cfg, rows, MONDAY);
      assert.deepEqual(plain(due.map((r) => r.values.name)), ["陳小姐", "林小姐", "王小姐", "張小姐", "鍾小姐"]);
      for (const r of due) assert.doesNotMatch(FK.buildReminder(cfg, r, r.res).body, /\{\w+\}/);
    }
  }
});

test("報表：團購備貨表只算有效訂單", () => {
  const { FK, cfg, rows } = simulate(coreCtx(), "groupbuy");
  const rep = FK.buildReport(cfg, rows, MONDAY);
  assert.equal(rep.range, "2026/12/26（六） 取貨");
  const kp = Object.fromEntries(rep.kpis.map((k) => [k.label, k.value]));
  assert.equal(kp["訂單（張）"], 12);
  assert.equal(kp["還沒付款"], 4);
  assert.equal(kp["候補"], 1);
  const items = Object.fromEntries(rep.sections[0].rows.map((r) => [r.label, r.value]));
  assert.equal(items["6 吋草莓戚風"], 18); // 候補的 3 份不算
  assert.equal(items["巴斯克乳酪蛋糕"], 5); // 已取消的 1 份不算
  const unpaid = rep.sections[2].rows.join("\n");
  assert.doesNotMatch(unpaid, /何小姐|周小姐/); // 已取消、候補不列在催款名單
  assert.match(FK.reportToText(rep), /要準備的數量/);
  assert.ok(FK.reportToRows(rep).every((r) => r.length === 2));
});

test("報表：預約週報排好日期、需要改期不限日期", () => {
  const { FK, cfg, rows } = simulate(coreCtx(), "booking");
  const rep = FK.buildReport(cfg, rows, MONDAY);
  const days = plain(rep.sections[0].groups.map((g) => g.title));
  assert.deepEqual(days, [...days].sort());
  assert.equal(days[0], "2026/12/22（二）");
  const resched = rep.sections[2].rows.join("\n");
  assert.match(resched, /周小姐.*時段已滿/);
  assert.match(resched, /楊小姐.*公休日/); // 下週一的單也要列
});

// ---------------------------------------------------------------------------
// 假的 Google 環境：只模擬 Main.gs 用到的部分
// ---------------------------------------------------------------------------
function fakeGoogle({ uiAvailable = false } = {}) {
  const logs = [], sent = [], triggers = [];
  const display = (v) => {
    if (Object.prototype.toString.call(v) === "[object Date]") {
      if (v.getFullYear() === 1899) return `${v.getHours()}:${String(v.getMinutes()).padStart(2, "0")}`;
      return `${v.getFullYear()}/${v.getMonth() + 1}/${v.getDate()}`;
    }
    return v == null ? "" : String(v);
  };
  class Range {
    constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
    cells(fn) { const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(fn(this.sh.get(this.r + i, this.c + j))); out.push(row); } return out; }
    getValues() { return this.cells((v) => (v === undefined ? "" : v)); }
    getDisplayValues() { return this.cells(display); }
    setValue(v) { this.sh.set(this.r, this.c, v); return this; }
    setValues(vals) { vals.forEach((row, i) => row.forEach((v, j) => this.sh.set(this.r + i, this.c + j, v))); return this; }
    setBackground(c) { for (let i = 0; i < this.nr; i++) this.sh.bg[this.r + i] = c; return this; }
    setFontWeight() { return this; }
    setFontSize() { return this; }
    setDataValidation(rule) { this.sh.validation[this.c] = rule; return this; }
  }
  class Sheet {
    constructor(name) { this.name = name; this.data = []; this.bg = {}; this.validation = {}; }
    get(r, c) { return (this.data[r - 1] || [])[c - 1]; }
    set(r, c, v) { while (this.data.length < r) this.data.push([]); this.data[r - 1][c - 1] = v; }
    getLastRow() { return this.data.length; }
    getLastColumn() { return Math.max(0, ...this.data.map((r) => r.length)); }
    getMaxRows() { return Math.max(1000, this.data.length); }
    getMaxColumns() { return 100; }
    getName() { return this.name; }
    getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
    appendRow(row) { this.data.push(row.slice()); }
    clear() { this.data = []; }
    autoResizeColumns() {}
  }
  const sheets = {};
  const ss = {
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = new Sheet(n)),
  };
  const builder = (name) => {
    const t = { handler: name };
    const chain = {
      forSpreadsheet: () => chain, onFormSubmit: () => ((t.kind = "formSubmit"), chain),
      timeBased: () => chain, onWeekDay: (d) => ((t.weekday = d), chain), everyDays: (n) => ((t.everyDays = n), chain),
      atHour: (h) => ((t.hour = h), chain), create: () => (triggers.push({ ...t, getHandlerFunction: () => name }), t),
    };
    return chain;
  };
  const globals = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      flush() {},
      newDataValidation: () => { const r = {}; const b = { requireValueInList: (l) => ((r.list = l), b), setAllowInvalid: (x) => ((r.allowInvalid = x), b), build: () => r }; return b; },
      getUi: () => { if (!uiAvailable) throw new Error("no ui"); return { alert: (m) => logs.push("ALERT " + m), createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) }; },
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: builder,
      WeekDay: Object.fromEntries(["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].map((d) => [d, d])),
    },
    MailApp: {
      sendEmail: (a, b, c, d) => sent.push(typeof a === "object" ? a : { to: a, subject: b, body: c, ...(d || {}) }),
      getRemainingDailyQuota: () => 100,
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Logger: { log: (...a) => logs.push(a.join(" ")) },
  };
  return { globals, sheets, ss, Sheet, logs, sent, triggers };
}

function gasProject(id, opts) {
  const g = fakeGoogle(opts);
  const ctx = load(["formkit-core.js", `configs/${id}.js`, "apps-script/Main.gs"], g.globals);
  return { ...g, ctx, cfg: ctx.FORMKIT_CONFIGS[id] };
}

function formSheet(p) {
  const sh = p.ss.insertSheet(p.cfg.sheet.name);
  sh.appendRow(p.ctx.expectedColumns_(p.cfg));
  return sh;
}
function submitRow(p, sh, answers) {
  const hs = sh.data[0];
  sh.appendRow(hs.map((h) => (h in answers ? answers[h] : "")));
  p.ctx.onFormSubmitHandler({ range: { getRow: () => sh.getLastRow(), getSheet: () => sh } });
  const row = sh.data[sh.data.length - 1];
  const all = sh.data[0];
  return Object.fromEntries(all.map((h, i) => [h, row[i]]));
}

test("Apps Script：團購送出 → 自動欄位、測試模式不寄信、不重複處理", () => {
  const p = gasProject("groupbuy");
  const sh = formSheet(p);
  const t = new Date(2026, 11, 21, 10, 30);
  const r1 = submitRow(p, sh, { 時間戳記: t, 姓名: "陳小姐", 電子郵件: "chen.demo@example.com", 手機: "0911-000-101", "6 吋草莓戚風": 18, 取貨點: "門市自取", 匯款後五碼: "12345" });
  assert.equal(r1["金額"], 520 * 18);
  assert.equal(r1["付款"], "待對帳");
  assert.equal(r1["取貨日"], "2026/12/26（六）");
  assert.equal(r1["處理狀態"], "已接單");
  assert.equal(r1["確認信"], "測試模式（未寄出）");
  assert.equal(p.sent.length, 0, "測試模式不能寄信");
  assert.ok(p.logs.some((l) => l.includes("測試模式・沒有寄出")));
  const r2 = submitRow(p, sh, { 時間戳記: new Date(t.getTime() + 60000), 姓名: "周小姐", 電子郵件: "chou.demo@example.com", "6 吋草莓戚風": "3", 取貨點: "河堤社區管理室" });
  assert.equal(r2["處理狀態"], "候補");
  assert.equal(r2["自動標記"], "超過限量");
  assert.equal(r2["付款"], "未付款");
  assert.equal(sh.bg[3], "#fde2e1", "要處理的列標淡紅色");
  // 下拉選單
  const statusCol = sh.data[0].indexOf("處理狀態") + 1;
  assert.deepEqual(plain(sh.validation[statusCol].list), plain(p.cfg.status.options));
  // 再跑一次補處理：已處理的列不會重算、不會重寄
  const logCount = p.logs.length;
  p.ctx.reprocessMissing();
  assert.equal(p.logs.length, logCount);
});

test("Apps Script：正式模式會寄兩封信，客人信的回覆地址是店家", () => {
  const p = gasProject("groupbuy");
  p.cfg.run.testMode = false;
  const sh = formSheet(p);
  const r = submitRow(p, sh, { 時間戳記: new Date(2026, 11, 22, 9, 0), 姓名: "王先生", 電子郵件: "wang.demo@example.com", 綜合手工餅乾禮盒: 2, 取貨點: "門市自取", 備註: "要附提袋" });
  assert.equal(r["確認信"], "已寄出");
  assert.equal(p.sent.length, 2);
  assert.equal(p.sent[0].to, "wang.demo@example.com");
  assert.equal(p.sent[0].replyTo, "shop@example.com");
  assert.equal(p.sent[1].to, "shop@example.com");
  assert.equal(p.sent[1].replyTo, undefined);
  // 「備註要看」是提醒（不是要處理的問題），標題不加前綴，內文會列出來
  assert.match(p.sent[1].subject, /^新訂單：王先生／700 元／2026\/12\/26（六）$/);
  assert.match(p.sent[1].body, /備註提到：提袋/);
});

test("Apps Script：預約的時段「10:30」被試算表轉成時間格式也算得對", () => {
  const p = gasProject("booking");
  const sh = formSheet(p);
  const slot = new Date(1899, 11, 30, 10, 30); // 試算表把「10:30」自動轉成時間
  const base = { 電子郵件: "x.demo@example.com", 手機: "0911-000-201", 服務項目: "單色凝膠（約 90 分鐘）$900", 預約日期: new Date(2026, 11, 26), 時段: slot, 第一次來嗎: "不是" };
  submitRow(p, sh, { ...base, 時間戳記: new Date(2026, 11, 20, 9, 0), 姓名: "甲" });
  submitRow(p, sh, { ...base, 時間戳記: new Date(2026, 11, 20, 9, 5), 姓名: "乙" });
  const third = submitRow(p, sh, { ...base, 時間戳記: new Date(2026, 11, 20, 9, 9), 姓名: "丙" });
  assert.equal(third["處理狀態"], "需改期");
  assert.equal(third["自動標記"], "時段已滿");
  assert.equal(third["金額"], 900);
  assert.ok(p.logs.some((l) => l.includes("2026/12/26（六） 10:30")), "信裡的時段要是 10:30，不是一串日期");
});

test("Apps Script：報表寫進分頁、提醒信只寄一次、觸發器照設定建立", () => {
  const p = gasProject("booking");
  const sh = formSheet(p);
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(0, 0, 0, 0);
  submitRow(p, sh, { 時間戳記: new Date(), 姓名: "陳小姐", 電子郵件: "chen.demo@example.com", 手機: "0911-000-201", 服務項目: "手部保養", 預約日期: tomorrow, 時段: "13:00", 第一次來嗎: "是" });
  const rep = p.ctx.runReport();
  assert.ok(p.sheets["預約週報"].data.length > 5);
  assert.equal(p.sheets["預約週報"].data[0][0], rep.title);
  p.ctx.sendReminders();
  const remCol = sh.data[0].indexOf("提醒信");
  const wasClosed = tomorrow.getDay() === 1; // 明天剛好是公休日（週一）就不會提醒
  if (!wasClosed) {
    assert.equal(sh.data[1][remCol], "測試模式（未寄出）");
    const before = p.logs.length;
    p.ctx.sendReminders();
    assert.equal(p.logs.length, before, "已提醒過的不再寄");
  }
  p.ctx.setupTriggers();
  p.ctx.setupTriggers(); // 重複執行不會變兩份
  const kinds = p.triggers.map((t) => `${t.handler}:${t.kind || ""}${t.weekday || ""}${t.everyDays ? "daily" : ""}@${t.hour ?? ""}`).sort();
  assert.deepEqual(kinds, ["onFormSubmitHandler:formSubmit@", "runReport:MONDAY@8", "sendReminders:daily@20"]);
});

test("Apps Script：檢查表單欄位會列出對不上的題目", () => {
  const p = gasProject("groupbuy", { uiAvailable: true });
  const sh = p.ss.insertSheet(p.cfg.sheet.name);
  sh.appendRow(["時間戳記", "姓名", "Email", "手機"]);
  const missing = p.ctx.checkSetup();
  assert.ok(missing.includes("電子郵件"));
  assert.ok(missing.includes("6 吋草莓戚風"));
  assert.ok(p.logs.some((l) => l.startsWith("ALERT")));
});
