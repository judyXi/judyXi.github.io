// 比較像真 Google 的假環境：給 form-kit-google.test.mjs 用。
// 和 form-kit.test.mjs 裡那個簡單版差在這裡會模擬「真的會出事」的地方：
//   1. 分頁有欄數上限，寫超過就丟錯（真的 getRange 也會）
//   2. setValue 會像試算表一樣自動轉型：'007' 變 7、'=…' 變公式、開頭 ' 代表純文字
//   3. 表單回覆會變成「表格」：表格裡的欄位不能改格式、不能加下拉選單
//   4. FormApp：建表單、連結試算表、預先填好的網址、送出後真的呼叫觸發條件
//   5. 寄信可以指定失敗、額度可以設定
// ⚠️ 這仍然是模擬。它的行為是照官方文件和公開討論寫的，不能取代在真帳號跑一次。

const isDate = (v) => Object.prototype.toString.call(v) === "[object Date]";
const pad = (n) => String(n).padStart(2, "0");

export function fakeGoogle({
  ui = true,
  quota = 100,
  now = () => new Date(),
  maxColumns = 26,
  tableTyped = true,         // 表單回覆分頁是「表格」，裡面的欄位有類型
  typedAutoColumns = false,  // 最壞情況：表格自動擴大，把程式加的欄位也包進去
  timeHeader = "時間戳記",
  scriptTz = "Asia/Taipei",
  eatLeadingZeros = false,   // 表單把「00789」存成 789（公開討論兩種說法都有）
  sheetDelay = 0,            // 連結試算表後，要等幾次才看得到新分頁
  formPublishedDefault = true,
} = {}) {
  const logs = [], sent = [], triggers = [], alerts = [], forms = [], menus = [];
  const state = { quota, failTo: () => false, sleeps: 0, flushes: 0, locked: 0, active: null, scopesAsked: 0 };

  // 試算表的自動轉型
  const coerce = (v) => {
    if (typeof v !== "string") return { v };
    if (v.startsWith("'")) return { v: v.slice(1), text: true };
    if (/^[=+]/.test(v)) return { v: /^=HYPERLINK\(/.test(v) ? v.match(/,"([^"]*)"\)$/)?.[1] ?? "#ERROR!" : "#ERROR!", formula: v };
    if (/^-?\d+(\.\d+)?$/.test(v)) return { v: Number(v) };
    return { v };
  };
  const display = (v) => {
    if (isDate(v)) return v.getFullYear() === 1899 ? `${v.getHours()}:${pad(v.getMinutes())}` : `${v.getFullYear()}/${v.getMonth() + 1}/${v.getDate()}`;
    return v == null ? "" : String(v);
  };

  class Range {
    constructor(sh, r, c, nr, nc) {
      if (r < 1 || c < 1 || nr < 1 || nc < 1) throw new Error("範圍的列數或欄數至少要是 1");
      if (c + nc - 1 > sh.maxCols || r + nr - 1 > sh.maxRows) throw new Error("範圍的座標超出試算表的範圍（The coordinates of the range are outside the dimensions of the sheet.）");
      Object.assign(this, { sh, r, c, nr, nc });
    }
    each(fn) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) fn(this.r + i, this.c + j, i, j); return this; }
    grid(fn) { return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => fn(this.sh.get(this.r + i, this.c + j)))); }
    typedGuard() { if (this.r + this.nr - 1 >= 2) for (let j = 0; j < this.nc; j++) if (this.sh.typed.has(this.c + j)) throw new Error("This operation is not allowed on cells in typed columns."); }
    getRow() { return this.r; }
    getColumn() { return this.c; }
    getSheet() { return this.sh; }
    getValue() { return this.getValues()[0][0]; }
    getValues() { return this.grid((v) => (v === undefined ? "" : v)); }
    getDisplayValues() { return this.grid(display); }
    setValue(v) { const x = coerce(v); this.each((r, c) => this.sh.set(r, c, x.v, x.formula)); return this; }
    setValues(vals) {
      if (vals.length !== this.nr || vals.some((r) => r.length !== this.nc)) throw new Error("資料的列數或欄數和範圍不一致");
      return this.each((r, c, i, j) => { const x = coerce(vals[i][j]); this.sh.set(r, c, x.v, x.formula); });
    }
    setBackground(color) { return this.each((r) => { this.sh.bg[r] = color; }); }
    setDataValidation(rule) { this.typedGuard(); this.sh.validation[this.c] = rule; return this; }
    setNumberFormat() { this.typedGuard(); return this; }
    setFontWeight() { return this; }
    setFontSize() { return this; }
    setFontColor() { return this; }
    setWrap() { return this; }
    setVerticalAlignment() { return this; }
  }
  let sheetId = 1;
  class Sheet {
    constructor(name, maxCols = maxColumns) { Object.assign(this, { name, id: sheetId++, data: [], bg: {}, validation: {}, formulas: {}, typed: new Set(), maxCols, maxRows: 1000, formUrl: null }); }
    getName() { return this.name; }
    setName(n) { if (sheets.some((s) => s !== this && s.name === n)) throw new Error("已經有同名的分頁"); this.name = n; return this; }
    getSheetId() { return this.id; }
    getFormUrl() { return this.formUrl; }
    get(r, c) { return (this.data[r - 1] || [])[c - 1]; }
    set(r, c, v, formula) { while (this.data.length < r) this.data.push([]); this.data[r - 1][c - 1] = v; if (formula) this.formulas[`${r},${c}`] = formula; }
    getLastRow() { for (let i = this.data.length; i > 0; i--) if ((this.data[i - 1] || []).some((v) => v !== "" && v != null)) return i; return 0; }
    getLastColumn() { let n = 0; this.data.forEach((row) => row.forEach((v, j) => { if (v !== "" && v != null) n = Math.max(n, j + 1); })); return n; }
    getMaxRows() { return this.maxRows; }
    getMaxColumns() { return this.maxCols; }
    insertColumnsAfter(after, n) { if (after !== this.maxCols) throw new Error("模擬環境只支援加在最右邊"); this.maxCols += n; return this; }
    insertRowsAfter(after, n) { this.maxRows += n; return this; }
    getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
    appendRow(row) { this.getRange(this.getLastRow() + 1, 1, 1, row.length).setValues([row]); return this; }
    clear() { this.data = []; this.bg = {}; this.formulas = {}; return this; }
    autoResizeColumns() { return this; }
    setColumnWidth() { return this; }
    setFrozenRows() { return this; }
    // 測試用：把一列變成 { 標題: 值 }
    row(n) { return Object.fromEntries(this.data[0].map((h, i) => [h, this.get(n, i + 1) ?? ""])); }
  }
  const sheets = [new Sheet("工作表1")];
  let hidden = 0; // 還要等幾次才看得到新分頁
  const ss = {
    getId: () => "SS1",
    getUrl: () => "https://docs.google.com/spreadsheets/d/SS1/edit",
    getName: () => "套餐A驗證",
    getSheets: () => { if (hidden > 0) { hidden--; return sheets.filter((s) => !s.pending); } sheets.forEach((s) => delete s.pending); return sheets.slice(); },
    getSheetByName: (n) => sheets.find((s) => s.name === n && !s.pending) || null,
    insertSheet: (n) => { if (sheets.some((s) => s.name === n)) throw new Error("已經有同名的分頁"); const s = new Sheet(n); sheets.push(s); return s; },
    setActiveSheet: (s) => { state.active = s.getName(); return s; },
    getSpreadsheetTimeZone: () => ss.tz,
    setSpreadsheetTimeZone: (z) => { ss.tz = z; return ss; },
    tz: "Asia/Taipei",
  };

  // ---------------------------------------------------------------- 表單
  const PATTERNS = { email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ };
  class Item {
    constructor(kind) { Object.assign(this, { kind, id: 1000 + Math.floor(Math.random() * 1e6), title: "", help: "", required: false, choices: null, check: null }); }
    setTitle(t) { this.title = t; return this; }
    getTitle() { return this.title; }
    getType() { return this.kind; }
    setHelpText(t) { this.help = t; return this; }
    setRequired(b) { this.required = b; return this; }
    setChoiceValues(a) { if (!a.length) throw new Error("選項不能是空的"); this.choices = a; return this; }
    setValidation(v) { this.check = v; return this; }
    asTextItem() { return this.as("TEXT"); }
    asParagraphTextItem() { return this.as("PARAGRAPH_TEXT"); }
    asMultipleChoiceItem() { return this.as("MULTIPLE_CHOICE"); }
    asListItem() { return this.as("LIST"); }
    asDateItem() { return this.as("DATE"); }
    as(kind) { if (kind !== this.kind) throw new Error(`題型不符：${this.kind} 不能當 ${kind}`); return this; }
    createResponse(v) {
      if (this.choices && !this.choices.includes(v)) throw new Error(`「${this.title}」沒有「${v}」這個選項`);
      return { item: this, value: v };
    }
  }
  class Form {
    constructor(title, published) { Object.assign(this, { title, id: `F${forms.length + 1}`, items: [], published, accepting: true, dest: null, sheet: null, settings: {} }); forms.push(this); }
    getId() { return this.id; }
    getEditUrl() { return `https://docs.google.com/forms/d/${this.id}/edit`; }
    getPublishedUrl() { return `https://docs.google.com/forms/d/e/${this.id}/viewform`; }
    getItems() { return this.items.slice(); }
    add(kind) { const it = new Item(kind); this.items.push(it); return it; }
    addTextItem() { return this.add("TEXT"); }
    addParagraphTextItem() { return this.add("PARAGRAPH_TEXT"); }
    addMultipleChoiceItem() { return this.add("MULTIPLE_CHOICE"); }
    addListItem() { return this.add("LIST"); }
    addDateItem() { return this.add("DATE"); }
    addSectionHeaderItem() { return this.add("SECTION_HEADER"); }
    set(k, v) { this.settings[k] = v; return this; }
    setDescription(v) { return this.set("description", v); }
    setConfirmationMessage(v) { return this.set("confirmation", v); }
    setAllowResponseEdits(v) { return this.set("edits", v); }
    setCollectEmail(v) { return this.set("collectEmail", v); }
    setLimitOneResponsePerUser(v) { return this.set("limitOne", v); }
    setShowLinkToRespondAgain(v) { return this.set("again", v); }
    supportsAdvancedResponderPermissions() { return true; }
    isPublished() { return this.published; }
    setPublished(v) { this.published = v; this.accepting = v; return this; }
    isAcceptingResponses() { return this.accepting; }
    setAcceptingResponses(v) { this.accepting = v; return this; }
    setDestination(type, id) {
      if (id !== ss.getId()) throw new Error("找不到試算表");
      const cols = [timeHeader, ...this.items.filter((i) => i.kind !== "SECTION_HEADER").map((i) => i.title)];
      const s = new Sheet(`表單回覆 ${sheets.length}`, Math.min(maxColumns, cols.length + 1)); // 故意給很少欄
      s.data = [cols]; s.formUrl = this.getEditUrl(); s.pending = true; hidden = sheetDelay;
      if (tableTyped) cols.forEach((_, i) => s.typed.add(i + 1));
      if (typedAutoColumns) for (let i = 1; i <= 40; i++) s.typed.add(i);
      sheets.push(s); this.sheet = s;
      return this;
    }
    createResponse() {
      const answers = [];
      const r = { withItemResponse: (a) => (answers.push(a), r), toPrefilledUrl: () => `${this.getPublishedUrl()}?usp=pp_url&` + answers.map((a) => `entry.${a.item.id}=${encodeURIComponent(a.value)}`).join("&") };
      return r;
    }
    // 測試用：像客人一樣打開預先填好的網址按「提交」
    async openAndSubmit(url, ctx, at = now(), override = {}) {
      if (!this.published || !this.accepting) throw new Error("表單沒有開放");
      const q = new URL(url).searchParams;
      const row = this.items.filter((i) => i.kind !== "SECTION_HEADER").map((it) => {
        let v = override[it.title] ?? q.get(`entry.${it.id}`) ?? "";
        if (it.required && !v) throw new Error(`必填：${it.title}`);
        if (v && it.check && !it.check.test(v)) throw new Error(`「${it.title}」格式不對：${v}`);
        if (v && it.choices && !it.choices.includes(v)) throw new Error(`「${it.title}」沒有這個選項：${v}`);
        if (/^\d+$/.test(v)) return v.startsWith("0") && !eatLeadingZeros ? "'" + v : v; // 開頭是 0：當文字，或被吃掉
        return v && /^[=+]/.test(v) ? "'" + v : v; // 表單答案當文字存，不會變公式
      });
      const n = this.sheet.getLastRow() + 1;
      this.sheet.getRange(n, 1, 1, row.length + 1).setValues([[at, ...row]]);
      for (const t of triggers.filter((x) => x.kind === "formSubmit")) ctx[t.getHandlerFunction()]({ range: this.sheet.getRange(n, 1, 1, row.length + 1) });
      return n;
    }
  }
  const validation = () => {
    const v = { test: () => true };
    const b = {
      setHelpText: () => b, build: () => v,
      requireTextIsEmail: () => ((v.test = (s) => PATTERNS.email.test(s)), b),
      requireTextMatchesPattern: (p) => ((v.test = (s) => new RegExp(p).test(s)), b),
    };
    return b;
  };

  // ---------------------------------------------------------------- 觸發條件
  const newTrigger = (name) => {
    const t = { handler: name, getHandlerFunction: () => name };
    const chain = {
      forSpreadsheet: () => chain, onFormSubmit: () => ((t.kind = "formSubmit"), chain),
      timeBased: () => chain, onWeekDay: (d) => ((t.weekday = d), chain), everyDays: (n) => ((t.everyDays = n), chain),
      atHour: (h) => ((t.hour = h), chain), create: () => (triggers.push(t), t),
    };
    return chain;
  };

  const lock = { waitLock() { if (state.locked) throw new Error("鎖被佔用"); state.locked = 1; }, releaseLock() { state.locked = 0; } };
  const globals = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
      flush: () => { state.flushes++; },
      newDataValidation: () => { const r = {}; const b = { requireValueInList: (l) => ((r.list = l), b), setAllowInvalid: (x) => ((r.allowInvalid = x), b), build: () => r }; return b; },
      getUi: () => {
        if (!ui) throw new Error("Cannot call SpreadsheetApp.getUi() from this context.");
        return { alert: (m) => { alerts.push(String(m)); }, createMenu: (t) => { const m = { title: t, items: [] }; menus.push(m); const b = { addItem: (l, f) => (m.items.push([l, f]), b), addSeparator: () => (m.items.push(null), b), addToUi() {} }; return b; } };
      },
    },
    FormApp: {
      DestinationType: { SPREADSHEET: "SPREADSHEET" },
      ItemType: Object.fromEntries(["TEXT", "PARAGRAPH_TEXT", "MULTIPLE_CHOICE", "LIST", "DATE", "SECTION_HEADER"].map((x) => [x, x])),
      create: (title, pub) => new Form(title, pub === undefined ? formPublishedDefault : pub),
      openByUrl: (u) => { const f = forms.find((x) => x.getEditUrl() === u); if (!f) throw new Error("找不到表單"); return f; },
      createTextValidation: validation,
    },
    ScriptApp: {
      AuthMode: { FULL: "FULL" },
      requireAllScopes: () => { state.scopesAsked++; },
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger,
      WeekDay: Object.fromEntries(["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].map((d) => [d, d])),
    },
    MailApp: {
      sendEmail: (a, b, c, d) => {
        const m = typeof a === "object" ? a : { to: a, subject: b, body: c, ...(d || {}) };
        if (state.failTo(m.to)) throw new Error("無效的電子郵件：" + m.to);
        if (state.quota < 1) throw new Error("Service invoked too many times for one day: email.");
        state.quota--; sent.push(m);
      },
      getRemainingDailyQuota: () => state.quota,
    },
    LockService: { getScriptLock: () => lock },
    Session: { getScriptTimeZone: () => scriptTz },
    Utilities: {
      sleep: () => { state.sleeps++; },
      formatDate: (d, tz, f) => { if (f !== "Z") throw new Error("模擬環境只支援 Z"); return { "Asia/Taipei": "+0800", "America/New_York": "-0500", "Asia/Hong_Kong": "+0800" }[tz]; },
    },
    Logger: { log: (...a) => logs.push(a.join(" ")) },
  };
  return { globals, ss, Sheet, sheets, logs, sent, triggers, alerts, forms, menus, state };
}
