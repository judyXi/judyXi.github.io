/**
 * FormKit｜Google Apps Script 主程式（讀寫試算表、寄信、排程）
 * ------------------------------------------------------------
 * 一個 Apps Script 專案放三個檔案：
 *   FormKit.gs ← 貼 formkit-core.js（核心計算，和示範網頁同一份）
 *   Config.gs  ← 貼一份店家設定（configs/groupbuy.js 或 configs/booking.js，改成這家店的內容）
 *   Main.gs    ← 貼這個檔案
 * 換店時只改 Config.gs；FormKit.gs 和 Main.gs 不用動。
 *
 * 第一次用：
 *   1. 重新整理試算表，上方會多一個「小幫手」選單
 *   2. 小幫手 →「檢查表單欄位」：確認表單題目和設定檔對得上
 *   3. 小幫手 →「第一次設定（建立自動執行）」：照畫面授權
 *   4. 用 3 筆測試資料填表單；設定檔 run.testMode 是 true 時只寫紀錄、不寄信
 *   5. 都對了，把 Config.gs 的 testMode 改成 false，正式上線
 */

var WEEKDAY_NAMES_ = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
var HANDLERS_ = ['onFormSubmitHandler', 'runReport', 'sendReminders'];

// ============================== 選單 ==============================
function onOpen() {
  var menu = SpreadsheetApp.getUi().createMenu('小幫手');
  menu.addItem('檢查表單欄位', 'checkSetup')
    .addItem('第一次設定（建立自動執行）', 'setupTriggers')
    .addSeparator()
    .addItem('補處理漏掉或寄信失敗的列', 'reprocessMissing')
    .addItem('現在產生報表', 'runReport');
  var cfg = null;
  try { cfg = cfg_(); } catch (err) { /* 設定還沒貼好，選單照樣出現，按「檢查」會看到原因 */ }
  if (cfg && cfg.reminder) menu.addItem('現在寄明天的提醒信', 'sendReminders');
  menu.addToUi();
}

// ============================== 設定 ==============================
function cfg_() {
  if (typeof FORMKIT_CONFIGS === 'undefined') throw new Error('找不到店家設定：請把 configs/ 裡的一份設定貼成 Config.gs');
  var ids = Object.keys(FORMKIT_CONFIGS);
  if (ids.length !== 1) throw new Error('Config.gs 只能放一家店的設定，現在有：' + ids.join('、'));
  return FORMKIT_CONFIGS[ids[0]];
}

function sheet_(cfg) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(cfg.sheet.name);
  if (!sh) throw new Error('找不到分頁「' + cfg.sheet.name + '」：請把表單回覆的分頁改成這個名字，或改設定檔的 sheet.name');
  return sh;
}

function headers_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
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

/** 檢查表單題目和設定檔有沒有對上；結果寫在執行紀錄，也跳視窗提示 */
function checkSetup() {
  var cfg = cfg_();
  var sh = sheet_(cfg);
  var have = headers_(sh);
  var missing = expectedColumns_(cfg).filter(function (c) { return have.indexOf(c) < 0; });
  var msg = missing.length
    ? '這些題目在試算表找不到（要和設定檔一字不差）：\n' + missing.join('\n')
    : '表單欄位都對上了。testMode 目前是 ' + (cfg.run && cfg.run.testMode ? 'true（不會真的寄信）' : 'false（會真的寄信）') + '。';
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (err) { /* 從編輯器執行時沒有畫面，看執行紀錄即可 */ }
  return missing;
}

// ============================== 自動執行 ==============================
/** 執行一次就好：建立「表單送出時」「定時報表」「前一天提醒」的自動執行。重複執行會先刪掉舊的。 */
function setupTriggers() {
  var cfg = cfg_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (HANDLERS_.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('onFormSubmitHandler').forSpreadsheet(ss).onFormSubmit().create();
  var sc = cfg.report && cfg.report.schedule;
  if (sc) {
    ScriptApp.newTrigger('runReport').timeBased()
      .onWeekDay(ScriptApp.WeekDay[WEEKDAY_NAMES_[sc.weekday]]).atHour(sc.hour).create();
  }
  if (cfg.reminder) {
    ScriptApp.newTrigger('sendReminders').timeBased().everyDays(1).atHour(cfg.reminder.hour).create();
  }
  ensureAutoColumns_(cfg, sheet_(cfg));
  Logger.log('自動執行設定完成：表單送出時自動處理' +
    (sc ? '、每週' + FormKit.WEEK[sc.weekday] + ' ' + sc.hour + ' 點產生報表' : '') +
    (cfg.reminder ? '、每天 ' + cfg.reminder.hour + ' 點寄提醒信' : '') + '。');
}

/** 表單送出時 Google 會呼叫這裡。e.range 是剛新增的那一列。 */
function onFormSubmitHandler(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);   // 兩個客人同時送出時排隊處理，名額才不會算錯
  try {
    var cfg = cfg_();
    var sh = sheet_(cfg);
    ensureAutoColumns_(cfg, sh);
    var row = e && e.range ? e.range.getRow() : sh.getLastRow();
    processRow_(cfg, sh, row);
  } finally {
    lock.releaseLock();
  }
}

// ============================== 處理一列 ==============================
function ensureAutoColumns_(cfg, sh) {
  var have = headers_(sh);
  FormKit.autoColumns(cfg).forEach(function (c) {
    if (have.indexOf(c.label) < 0) {
      var col = sh.getLastColumn() + 1;
      sh.getRange(1, col).setValue(c.label).setFontWeight('bold').setBackground('#e2f2e7');
      have.push(c.label);
    }
  });
  // 「處理狀態」「付款」加下拉選單，店家點一下就能改（允許其他文字，不會擋掉自動填的值）
  var pay = FormKit.findRule(cfg, 'payment');
  var lists = { status: (cfg.status && cfg.status.options) || null, pay: pay ? [pay.empty, pay.filled, pay.paid].filter(Boolean) : null };
  FormKit.autoColumns(cfg).forEach(function (c) {
    if (!lists[c.key] || sh.getMaxRows() < 2) return;
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(lists[c.key], true).setAllowInvalid(true).build();
    sh.getRange(2, have.indexOf(c.label) + 1, sh.getMaxRows() - 1, 1).setDataValidation(rule);
  });
}

/** 把試算表的一列轉成 { row, time, values, status, mail, reminded } */
function readRows_(cfg, sh) {
  var hs = headers_(sh);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var range = sh.getRange(2, 1, last - 1, hs.length);
  var data = range.getValues();
  // 畫面上看到的文字：時段「10:30」這類答案，試算表可能自動轉成時間格式，用顯示文字比較不會出錯
  var shown = range.getDisplayValues();
  var L = {};
  FormKit.autoColumns(cfg).forEach(function (c) { L[c.key] = hs.indexOf(c.label); });
  var timeCol = hs.indexOf(cfg.sheet.timeColumn || '時間戳記');
  return data.map(function (r, i) {
    var values = {};
    var d = shown[i];
    cfg.fields.forEach(function (f) {
      if (f.type === 'items') {
        values[f.key] = {};
        cfg.items.forEach(function (it) { var c = hs.indexOf(it.name); values[f.key][it.name] = c >= 0 ? d[c] : ''; });
      } else {
        var c = hs.indexOf(f.label);
        if (c < 0) values[f.key] = '';
        else values[f.key] = f.type === 'date' ? r[c] : d[c];   // 日期用原始值（Date），其他用顯示文字
      }
    });
    return {
      row: i + 2,
      time: timeCol >= 0 ? r[timeCol] : null,
      values: values,
      status: L.status >= 0 ? String(r[L.status]) : '',
      mail: L.mail >= 0 ? String(r[L.mail]) : '',
      reminded: L.reminder >= 0 ? String(r[L.reminder]) : ''
    };
  }).filter(function (x) { return x.time; });
}

function needsProcessing_(mail) {
  return !mail || mail.indexOf('寄信失敗') === 0 || mail.indexOf('額度用完') === 0;
}

function processRow_(cfg, sh, rowNumber) {
  var rows = readRows_(cfg, sh);
  var entry = rows.filter(function (r) { return r.row === rowNumber; })[0];
  if (!entry || !needsProcessing_(entry.mail)) return;   // 已經處理過就跳過，不會重複寄信
  var earlier = rows.filter(function (r) { return r.row < rowNumber; });
  var res = FormKit.evaluate(cfg, entry, earlier);
  if (entry.status) res.status = entry.status;            // 店家手動改過的狀態不覆蓋

  var mails = FormKit.buildMails(cfg, entry, res);
  var mailStatus = send_(cfg, [mails.customer, mails.shop]);
  writeAuto_(cfg, sh, rowNumber, FormKit.autoValues(cfg, res, mailStatus), ['reminder']);
  if (res.flags.some(function (f) { return f.level === 'warn'; })) {
    sh.getRange(rowNumber, 1, 1, sh.getLastColumn()).setBackground('#fde2e1');   // 要處理的整列標淡紅色
  }
}

function writeAuto_(cfg, sh, rowNumber, values, skip) {
  var hs = headers_(sh);
  FormKit.autoColumns(cfg).forEach(function (c) {
    if (skip && skip.indexOf(c.key) >= 0) return;
    var col = hs.indexOf(c.label);
    if (col >= 0) sh.getRange(rowNumber, col + 1).setValue(values[c.key]);
  });
}

// ============================== 寄信 ==============================
/** 寄一批信；testMode 只寫紀錄。回傳寫在「確認信」欄的文字。 */
function send_(cfg, list) {
  list = list.filter(function (m) { return m && m.to; });
  if (cfg.run && cfg.run.testMode) {
    list.forEach(function (m) { Logger.log('[測試模式・沒有寄出] 給 %s｜%s\n%s', m.to, m.subject, m.body); });
    return '測試模式（未寄出）';
  }
  if (MailApp.getRemainingDailyQuota() < list.length) return '額度用完，待補寄';
  try {
    list.forEach(function (m) {
      var opt = { to: m.to, subject: m.subject, body: m.body, name: cfg.shop.name };
      if (m.to !== cfg.shop.email) opt.replyTo = cfg.shop.email;   // 客人按「回覆」會回到店家信箱
      MailApp.sendEmail(opt);
    });
    return '已寄出';
  } catch (err) {
    Logger.log('寄信失敗：' + err);
    return '寄信失敗：' + err.message;
  }
}

// ============================== 補處理 ==============================
/** 「確認信」欄空白、寄信失敗或額度用完的列，全部補處理一次 */
function reprocessMissing() {
  var cfg = cfg_();
  var sh = sheet_(cfg);
  ensureAutoColumns_(cfg, sh);
  readRows_(cfg, sh).forEach(function (r) { if (needsProcessing_(r.mail)) processRow_(cfg, sh, r.row); });
}

// ============================== 報表 ==============================
function evaluatedRows_(cfg, sh) {
  var rows = readRows_(cfg, sh);
  rows.forEach(function (r, i) {
    r.res = FormKit.evaluate(cfg, r, rows.slice(0, i));
    if (!r.status) r.status = r.res.status;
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
  var table = FormKit.reportToRows(rep);
  out.getRange(1, 1, table.length, 2).setValues(table);
  out.getRange(1, 1).setFontWeight('bold').setFontSize(13);
  out.autoResizeColumns(1, 2);
  var text = FormKit.reportToText(rep);
  if (cfg.run && cfg.run.testMode) Logger.log('[測試模式・沒有寄出] 報表\n' + text);
  else MailApp.sendEmail(cfg.shop.email, rep.subject, text, { name: cfg.shop.name });
  return rep;
}

// ============================== 前一天提醒 ==============================
function sendReminders() {
  var cfg = cfg_();
  if (!cfg.reminder) return;
  var sh = sheet_(cfg);
  var rows = evaluatedRows_(cfg, sh);
  FormKit.dueReminders(cfg, rows, new Date()).forEach(function (r) {
    var status = send_(cfg, [FormKit.buildReminder(cfg, r, r.res)]);
    var label = status === '已寄出' ? '已提醒' : status;
    writeAuto_(cfg, sh, r.row, { reminder: label }, Object.keys(FormKit.autoValues(cfg, r.res, '')).filter(function (k) { return k !== 'reminder'; }));
  });
}
