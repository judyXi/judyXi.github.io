/**
 * FormKit｜Google Apps Script 主程式（讀寫試算表、寄信、排程）
 * ------------------------------------------------------------
 * 一個 Apps Script 專案放這幾個檔案：
 *   FormKit.gs     ← 貼 formkit-core.js（核心計算，和示範網頁同一份）
 *   Config.gs      ← 貼一份店家設定（configs/ 裡挑一份，改成這家店的內容）
 *   Main.gs        ← 貼這個檔案
 *   FormBuilder.gs ← 可以不貼。貼了，選單會多一個「依設定建立表單」，不用手動一題一題打
 * 換店時只改 Config.gs，其他檔案不用動。
 *
 * 第一次用：
 *   1. 重新整理試算表，上方會多一個「小幫手」選單
 *   2. 小幫手 →「檢查表單欄位」：確認表單題目和設定檔對得上
 *   3. 小幫手 →「第一次設定（建立自動執行）」：照畫面授權
 *      ⚠️ 誰按這個，信就從誰的 Gmail 寄出、用誰的額度。交給客人時，要用客人自己的帳號按
 *   4. 用 3 筆測試資料填表單；設定檔 run.testMode 是 true 時不寄信，信的內容寫在「信件預覽」分頁
 *   5. 都對了，把 Config.gs 的 testMode 改成 false，正式上線
 */

var WEEKDAY_NAMES_ = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
var HANDLERS_ = ['onFormSubmitHandler', 'runReport', 'sendReminders'];
// 第一欄的標題跟著帳號語言走，這幾種都認得
var TIME_HEADERS_ = ['時間戳記', 'Timestamp', '时间戳记', 'タイムスタンプ'];
var PREVIEW_HEAD_ = ['產生時間', '訂單在第幾列', '怎麼觸發的', '給誰', '寄到', '主旨', '內文'];

// ============================== 選單 ==============================
function onOpen() {
  var menu = SpreadsheetApp.getUi().createMenu('小幫手');
  if (typeof TESTKIT_MENU_ !== 'undefined') {   // 有貼驗證用的 TestKit.gs 才會出現
    TESTKIT_MENU_.forEach(function (m) { menu.addItem(m[0], m[1]); });
    menu.addSeparator();
  }
  if (typeof createFormFromConfig === 'function') menu.addItem('依設定建立表單', 'createFormFromConfig');
  menu.addItem('檢查表單欄位', 'checkSetup')
    .addItem('第一次設定（建立自動執行）', 'setupTriggers')
    .addSeparator()
    .addItem('補處理漏掉或寄信失敗的列', 'reprocessMissing')
    .addItem('現在產生報表', 'runReport');
  var cfg = null;
  try { cfg = cfg_(); } catch (err) { /* 設定還沒貼好，選單照樣出現，按「檢查」會看到原因 */ }
  if (cfg && cfg.reminder) menu.addItem('現在寄明天的提醒信', 'sendReminders');
  menu.addSeparator().addItem('停用自動執行', 'stopTriggers').addToUi();
}

// ============================== 小工具 ==============================
/** 跳視窗告訴使用者；排程自己跑的時候沒有畫面，就略過 */
function tell_(msg) { try { SpreadsheetApp.getUi().alert(msg); } catch (err) { /* 沒有畫面 */ } }
/** 顏色、欄寬、下拉選單這種「好看用」的動作：做不到就算了，不能讓一張訂單卡住 */
function soft_(fn) { try { fn(); } catch (err) { Logger.log('略過外觀設定：' + err); } }
/** 客人打的字如果開頭是 = + - @，試算表會當成公式；前面加 ' 就只是文字 */
function cell_(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }
/** 需要的權限少勾一個，後面會一直出錯；先在這裡要齊 */
function askAllPermissions_() { if (ScriptApp.requireAllScopes) ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL); }
/** 處理訂單時排隊，寫完存檔再放下一個進來，限量和名額才不會算錯 */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    fn();
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

// ============================== 設定 ==============================
function cfg_() {
  if (typeof FORMKIT_CONFIGS === 'undefined') throw new Error('找不到店家設定：請把 configs/ 裡的一份設定貼成 Config.gs');
  var ids = Object.keys(FORMKIT_CONFIGS);
  if (ids.length !== 1) throw new Error('Config.gs 只能放一家店的設定，現在有：' + ids.join('、'));
  var cfg = FormKit.cleanConfig(FORMKIT_CONFIGS[ids[0]]);
  var problems = FormKit.configProblems(cfg);
  if (problems.length) throw new Error('店家設定還沒填好，所以先不啟動：\n・' + problems.join('\n・'));
  return cfg;
}

function sheet_(cfg) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(cfg.sheet.name) || SpreadsheetApp.openById(ss.getId()).getSheetByName(cfg.sheet.name);   // 剛連好表單時，前面那個可能還是舊的清單
  if (!sh) throw new Error('找不到分頁「' + cfg.sheet.name + '」：請把表單回覆的分頁改成這個名字，或改設定檔的 sheet.name');
  return sh;
}

function headers_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
}

/** 送出時間在第幾欄（從 0 開始）；找不到回 -1 */
function timeCol_(cfg, hs) {
  var names = [cfg.sheet.timeColumn].concat(TIME_HEADERS_);
  for (var i = 0; i < names.length; i++) if (names[i] && hs.indexOf(names[i]) >= 0) return hs.indexOf(names[i]);
  return -1;
}

/** 表單題目要對到的欄位名稱（items 類型是每個品項各一欄） */
function expectedColumns_(cfg) {
  var cols = [cfg.sheet.timeColumn || '時間戳記'];
  cfg.fields.forEach(function (f) {
    if (f.type === 'items') cfg.items.forEach(function (it) { cols.push(it.name); });
    else cols.push(f.label);
  });
  return cols;
}
function missingColumns_(cfg, hs) {
  return expectedColumns_(cfg).filter(function (c, i) { return i === 0 ? timeCol_(cfg, hs) < 0 : hs.indexOf(c) < 0; });
}

/** 時區不是台灣（+8）的話，截單、取貨日、預約日期都會差一天 */
function timezoneProblems_() {
  var out = [], tz = Session.getScriptTimeZone(), sheetTz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  if (Utilities.formatDate(new Date(), tz, 'Z') !== '+0800') out.push('程式的時區是 ' + tz + '：到 Apps Script 左邊的「專案設定」改成「(GMT+08:00) 台北」');
  if (Utilities.formatDate(new Date(), sheetTz, 'Z') !== '+0800') out.push('試算表的時區是 ' + sheetTz + '：在試算表「檔案 → 設定」改成「(GMT+08:00) 台北」');
  return out;
}

/** 檢查表單題目和設定檔有沒有對上；結果寫在執行紀錄，也跳視窗提示 */
function checkSetup() {
  var cfg, sh;
  try { cfg = cfg_(); sh = sheet_(cfg); } catch (err) { tell_(err.message); throw err; }
  var missing = missingColumns_(cfg, headers_(sh));
  var live = !(cfg.run && cfg.run.testMode);
  var lines = missing.length
    ? ['這些題目在試算表找不到（要和設定檔一字不差）：\n' + missing.join('\n')]
    : ['表單欄位都對上了。testMode 目前是 ' + (live ? 'false（會真的寄信）' : 'true（不會真的寄信）') + '。'];
  soft_(function () { lines = lines.concat(timezoneProblems_()); });
  if (live && /@example\.(com|org|net)$/i.test(cfg.shop.email)) lines.push('店家信箱還是示範用的 ' + cfg.shop.email + '，店家會收不到通知。');
  var msg = lines.join('\n\n');
  Logger.log(msg);
  tell_(msg);
  return missing;
}

// ============================== 自動執行 ==============================
/** 執行一次就好：建立「表單送出時」「定時報表」「前一天提醒」的自動執行。重複執行會先刪掉舊的。 */
function setupTriggers() {
  askAllPermissions_();
  var msg;
  try { msg = installTriggers_(cfg_()); } catch (err) { tell_(err.message); throw err; }
  Logger.log(msg);
  tell_(msg);
}

function installTriggers_(cfg) {
  var sh = sheet_(cfg);   // 分頁名稱不對就先停，不要留下跑不動的排程
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  removeTriggers_();
  ScriptApp.newTrigger('onFormSubmitHandler').forSpreadsheet(ss).onFormSubmit().create();
  var sc = cfg.report && cfg.report.schedule;
  if (sc) {
    ScriptApp.newTrigger('runReport').timeBased()
      .onWeekDay(ScriptApp.WeekDay[WEEKDAY_NAMES_[sc.weekday]]).atHour(sc.hour).create();
  }
  if (cfg.reminder) {
    ScriptApp.newTrigger('sendReminders').timeBased().everyDays(1).atHour(cfg.reminder.hour).create();
  }
  ensureAutoColumns_(cfg, sh, true);
  return '自動執行設定完成：表單送出時自動處理' +
    (sc ? '、每週' + FormKit.WEEK[sc.weekday] + ' ' + sc.hour + ' 點產生報表' : '') +
    (cfg.reminder ? '、每天 ' + cfg.reminder.hour + ' 點寄提醒信' : '') + '。';
}

/** 刪掉這套程式建立的排程，回傳刪了幾個（只刪得到「自己這個帳號」建立的） */
function removeTriggers_() {
  var n = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (HANDLERS_.indexOf(t.getHandlerFunction()) >= 0) { ScriptApp.deleteTrigger(t); n++; }
  });
  return n;
}

/** 停用：之後表單送出不會再自動處理，也不會定時產生報表。要恢復就再按一次「第一次設定」 */
function stopTriggers() {
  var n = removeTriggers_();
  tell_('已停用 ' + n + ' 個自動執行。表單送出後不會再自動處理；要恢復，再按一次「第一次設定（建立自動執行）」。');
  return n;
}

/** 表單送出時 Google 會呼叫這裡。e.range 是剛新增的那一列。 */
function onFormSubmitHandler(e) {
  var cfg = cfg_();
  if (e && e.range && e.range.getSheet().getName() !== cfg.sheet.name) {
    Logger.log('這筆是「' + e.range.getSheet().getName() + '」分頁的表單，不處理');   // 同一份試算表還連了別張表單
    return;
  }
  withLock_(function () {
    var sh = sheet_(cfg);
    ensureAutoColumns_(cfg, sh);
    processRow_(cfg, sh, e && e.range ? e.range.getRow() : sh.getLastRow(), '自動（表單送出）');
  });
}

// ============================== 處理一列 ==============================
/** 右邊沒有自動欄位就補上。refresh＝true 時順便重設下拉選單 */
function ensureAutoColumns_(cfg, sh, refresh) {
  var have = headers_(sh);
  var add = FormKit.autoColumns(cfg).filter(function (c) { return have.indexOf(c.label) < 0; });
  if (add.length) {
    var start = sh.getLastColumn() + 1;
    var lack = start + add.length - 1 - sh.getMaxColumns();
    if (lack > 0) sh.insertColumnsAfter(sh.getMaxColumns(), lack);   // 表單回覆分頁的欄數不一定夠
    add.forEach(function (c, i) {
      var cell = sh.getRange(1, start + i);
      cell.setValue(c.label);
      soft_(function () { cell.setFontWeight('bold').setBackground('#e2f2e7'); });
      have[start + i - 1] = c.label;
    });
  }
  if (!add.length && !refresh) return;
  // 「處理狀態」「付款」加下拉選單，店家點一下就能改（允許其他文字，不會擋掉自動填的值）
  // 表單回覆現在會自動變成「表格」，表格欄位可能不給加；加不上去就自己打字，不影響計算
  var pay = FormKit.findRule(cfg, 'payment');
  var lists = { status: (cfg.status && cfg.status.options) || null, pay: pay ? [pay.empty, pay.filled, pay.paid].filter(Boolean) : null };
  FormKit.autoColumns(cfg).forEach(function (c) {
    if (!lists[c.key] || sh.getMaxRows() < 2) return;
    soft_(function () {
      var rule = SpreadsheetApp.newDataValidation().requireValueInList(lists[c.key], true).setAllowInvalid(true).build();
      sh.getRange(2, have.indexOf(c.label) + 1, sh.getMaxRows() - 1, 1).setDataValidation(rule);
    });
  });
}

/** 把試算表的每一列轉成 { row, time, values, status, pay, total, mail, reminded, fixes } */
function readRows_(cfg, sh) {
  var hs = headers_(sh);
  var timeCol = timeCol_(cfg, hs);
  if (timeCol < 0) throw new Error('找不到送出時間那一欄（通常是第一欄「時間戳記」）。請把設定檔的 sheet.timeColumn 改成試算表第一欄的標題');
  var last = sh.getLastRow();
  if (last < 2) return [];
  var range = sh.getRange(2, 1, last - 1, hs.length);
  var data = range.getValues();
  // 畫面上看到的文字：時段「10:30」這類答案，試算表可能自動轉成時間格式，用顯示文字比較不會出錯
  var shown = range.getDisplayValues();
  var L = {};
  FormKit.autoColumns(cfg).forEach(function (c) { L[c.key] = hs.indexOf(c.label); });
  var text = function (r, key) { return L[key] >= 0 ? String(r[L[key]]).trim() : ''; };
  return data.map(function (r, i) {
    var values = {}, fixes = [];
    var d = shown[i];
    cfg.fields.forEach(function (f) {
      if (f.type === 'items') {
        values[f.key] = {};
        cfg.items.forEach(function (it) { var c = hs.indexOf(it.name); values[f.key][it.name] = c >= 0 ? d[c] : ''; });
        return;
      }
      var c = hs.indexOf(f.label);
      if (c < 0) { values[f.key] = ''; return; }
      if (f.type === 'date') { values[f.key] = r[c]; return; }   // 日期用原始值（Date），其他用顯示文字
      values[f.key] = FormKit.restoreZeros(f, d[c]);             // 後五碼、手機開頭的 0 被吃掉就補回來
      if (values[f.key] !== String(d[c]).trim()) fixes.push({ col: c + 1, text: values[f.key] });
    });
    return {
      row: i + 2,
      time: FormKit.toDate(r[timeCol]),
      values: values,
      fixes: fixes,
      status: text(r, 'status'),
      pay: text(r, 'pay'),
      total: L.total >= 0 && typeof r[L.total] === 'number' ? r[L.total] : null,
      mail: text(r, 'mail'),
      reminded: reminded_(cfg, text(r, 'reminder'))
    };
  }).filter(function (x) { return x.time; });
}

/** 提醒信寄失敗或額度用完，要算「還沒提醒」，下次才會再寄 */
function reminded_(cfg, mark) {
  if (cfg.run && cfg.run.testMode) return mark;
  return mark === '已提醒' ? mark : '';
}
function needsProcessing_(mail) {
  return !mail || /^(寄信失敗|額度用完|部分寄出)/.test(mail);
}
/** 比這張更早送出的單（看送出時間，不看上下順序：店家可能把分頁重新排序過） */
function earlierThan_(rows, entry) {
  return rows.filter(function (r) {
    return r.row !== entry.row && (r.time < entry.time || (r.time.getTime() === entry.time.getTime() && r.row < entry.row));
  });
}

function processRow_(cfg, sh, rowNumber, how) {
  var rows = readRows_(cfg, sh);
  var entry = rows.filter(function (r) { return r.row === rowNumber; })[0];
  if (!entry || !needsProcessing_(entry.mail)) return false;   // 已經處理過就跳過，不會重複寄信
  var res = FormKit.evaluate(cfg, entry, earlierThan_(rows, entry));
  if (entry.status) res.status = entry.status;                 // 店家手動改過的狀態、付款不覆蓋
  if (entry.pay) res.pay = entry.pay;
  entry.fixes.forEach(function (x) {
    Logger.log('第 ' + rowNumber + ' 列補回開頭的 0：' + x.text);
    soft_(function () { sh.getRange(rowNumber, x.col).setValue("'" + x.text); });
  });

  // 先把判斷結果寫好、標「寄送中」，再寄信：寫不進去就不寄，才不會補處理時又寄一次
  writeAuto_(cfg, sh, rowNumber, FormKit.autoValues(cfg, res, '寄送中'), ['reminder']);
  if (res.flags.some(function (f) { return f.level === 'warn'; })) {
    soft_(function () { sh.getRange(rowNumber, 1, 1, sh.getLastColumn()).setBackground('#fde2e1'); });   // 要處理的整列標淡紅色
  }
  var status = send_(cfg, FormKit.buildMails(cfg, entry, res), { row: rowNumber, how: how, before: entry.mail });
  writeAuto_(cfg, sh, rowNumber, { mail: status }, null, ['mail']);
  return true;
}

function writeAuto_(cfg, sh, rowNumber, values, skip, only) {
  var hs = headers_(sh);
  FormKit.autoColumns(cfg).forEach(function (c) {
    if (skip && skip.indexOf(c.key) >= 0) return;
    if (only && only.indexOf(c.key) < 0) return;
    var col = hs.indexOf(c.label);
    if (col >= 0) sh.getRange(rowNumber, col + 1).setValue(cell_(values[c.key]));
  });
}

// ============================== 寄信 ==============================
var WHO_ = { customer: '客人', shop: '店家', reminder: '客人', report: '店家' };

/**
 * 寄一批信 { customer, shop }；testMode 只寫進「信件預覽」分頁和執行紀錄。回傳寫在「確認信」欄的文字。
 * 一封一封寄：客人信箱打錯時，店家還是收得到通知；補寄時只寄沒寄到的那一封。
 */
function send_(cfg, mails, info) {
  info = info || {};
  var onlyMissed = /^部分寄出/.test(info.before || '');
  var noAddress = mails.customer && !mails.customer.to;
  var list = Object.keys(mails).filter(function (k) {
    if (!mails[k] || !mails[k].to) return false;
    return !onlyMissed || info.before.indexOf(WHO_[k] + '沒寄到') >= 0;
  });
  if (cfg.run && cfg.run.testMode) {
    list.forEach(function (k) { Logger.log('[測試模式・沒有寄出] 給 %s｜%s\n%s', mails[k].to, mails[k].subject, mails[k].body); });
    preview_(cfg, list.map(function (k) { return [new Date(), info.row || '', info.how || '手動', WHO_[k], mails[k].to, mails[k].subject, mails[k].body]; }));
    return '測試模式（未寄出）';
  }
  if (MailApp.getRemainingDailyQuota() < list.length) return onlyMissed ? info.before : '額度用完，待補寄';
  var failed = [];
  list.forEach(function (k) {
    var m = mails[k];
    try {
      var opt = { to: m.to, subject: m.subject, body: m.body, name: cfg.shop.name };
      if (m.to !== cfg.shop.email) opt.replyTo = cfg.shop.email;   // 客人按「回覆」會回到店家信箱
      MailApp.sendEmail(opt);
    } catch (err) {
      Logger.log(WHO_[k] + '那封寄信失敗：' + err);
      failed.push(WHO_[k] + '沒寄到：' + err.message);
    }
  });
  if (!failed.length) return noAddress ? '已寄出（客人沒填信箱）' : '已寄出';
  return (failed.length === list.length && !onlyMissed ? '寄信失敗｜' : '部分寄出｜') + failed.join('；');
}

/** 測試模式：把「本來會寄出去的信」寫進一個分頁，不用去翻執行紀錄 */
function preview_(cfg, rows) {
  if (!rows.length) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var name = cfg.sheet.previewName || '信件預覽';
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, PREVIEW_HEAD_.length).setValues([PREVIEW_HEAD_]);
    soft_(function () { sh.getRange(1, 1, 1, PREVIEW_HEAD_.length).setFontWeight('bold').setBackground('#fff2cc'); sh.setFrozenRows(1); });
    soft_(function () { sh.setColumnWidth(6, 260); sh.setColumnWidth(7, 420); });
  }
  var start = sh.getLastRow() + 1;
  if (start + rows.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 50);
  var range = sh.getRange(start, 1, rows.length, PREVIEW_HEAD_.length);
  range.setValues(rows.map(function (r) { return r.map(cell_); }));
  soft_(function () { range.setWrap(true).setVerticalAlignment('top'); });
}

// ============================== 補處理 ==============================
/** 「確認信」欄空白、寄信失敗或額度用完的列，全部補處理一次 */
function reprocessMissing() {
  var cfg = cfg_(), n = 0;
  withLock_(function () {
    var sh = sheet_(cfg);
    ensureAutoColumns_(cfg, sh);
    readRows_(cfg, sh)
      .filter(function (r) { return needsProcessing_(r.mail); })
      .sort(function (a, b) { return a.time - b.time; })          // 先送出的先處理，限量才公平
      .forEach(function (r) { if (processRow_(cfg, sh, r.row, '手動補處理')) n++; });
  });
  tell_(n ? '補處理了 ' + n + ' 列。' : '沒有漏掉的列，每一列都處理過了。');
  return n;
}

// ============================== 報表 ==============================
/** 重新判斷每一張單；試算表上已經寫好的狀態、付款、金額優先（店家可能手動改過，或之後漲過價） */
function evaluatedRows_(cfg, sh) {
  var rows = readRows_(cfg, sh);
  rows.forEach(function (r) {
    r.res = FormKit.evaluate(cfg, r, earlierThan_(rows, r));
    if (!r.status) r.status = r.res.status;
    if (r.pay) r.res.pay = r.pay;
    if (r.total != null) r.res.total = r.total;
  });
  return rows;
}

/** 產生報表：寫進報表分頁（整頁覆蓋成最新），並寄給店家 */
function runReport() {
  var cfg = cfg_();
  var sh = sheet_(cfg);
  var rep = FormKit.buildReport(cfg, evaluatedRows_(cfg, sh), new Date());
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var name = cfg.sheet.reportName || '報表';
  var out = ss.getSheetByName(name) || ss.insertSheet(name);
  out.clear();
  var table = FormKit.reportToRows(rep).map(function (r) { return r.map(cell_); });
  if (table.length > out.getMaxRows()) out.insertRowsAfter(out.getMaxRows(), table.length - out.getMaxRows());
  out.getRange(1, 1, table.length, 2).setValues(table);
  soft_(function () { out.getRange(1, 1).setFontWeight('bold').setFontSize(13); out.autoResizeColumns(1, 2); });
  soft_(function () { ss.setActiveSheet(out); });
  var status = send_(cfg, { report: { to: cfg.shop.email, subject: rep.subject, body: FormKit.reportToText(rep) } }, { how: '報表' });
  if (/^(寄信失敗|額度用完)/.test(status)) tell_('報表已經寫在「' + name + '」分頁，但寄給店家的信沒寄出去：' + status);
  return rep;
}

// ============================== 前一天提醒 ==============================
function sendReminders() {
  var cfg = cfg_();
  if (!cfg.reminder) return;
  var sh = sheet_(cfg);
  FormKit.dueReminders(cfg, evaluatedRows_(cfg, sh), new Date()).forEach(function (r) {
    var status = send_(cfg, { reminder: FormKit.buildReminder(cfg, r, r.res) }, { row: r.row, how: '前一天提醒' });
    writeAuto_(cfg, sh, r.row, { reminder: status === '已寄出' ? '已提醒' : status }, null, ['reminder']);
  });
}
