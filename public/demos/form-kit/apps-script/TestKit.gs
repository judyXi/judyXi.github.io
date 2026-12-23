/**
 * FormKit｜三筆測試（只在驗證時貼，交給客人的正式版不要放）
 * ------------------------------------------------------------
 * 要和 configs/verify3.js（驗證用的假店家）一起用。
 *   測試① 建表單、連試算表、開排程，列出三個「已經填好」的表單連結
 *   （人）三個連結各打開一次，按「提交」── 一定要人按：程式自己送出的回覆不會觸發自動處理（Google 官方限制）
 *   測試② 產生備貨表，把試算表上的結果和答案逐項比對，寫在「核對結果」分頁
 *   測試③ 刪掉排程、關閉表單
 * 下面的 expect 是人工算好的答案，不是用程式算的。
 */
var TESTKIT_MENU_ = [
  ['測試① 建立測試表單', 'testSetup'],
  ['測試② 核對三筆結果', 'testCheck'],
  ['測試③ 停用排程並關閉表單', 'testStop']
];

var TEST_CASES_ = [
  { no: '第 1 筆', name: '測試甲', about: '正常訂單，兩種品項；手機和後五碼都是 0 開頭',
    answers: { '姓名': '測試甲', '電子郵件': 'test-a@example.com', '手機': '0911000001', '6 吋草莓戚風': '2', '綜合手工餅乾禮盒': '1', '取貨點': '門市自取', '匯款後五碼': '01234' },
    // 2 × 520 ＋ 1 × 350 ＝ 1,390
    expect: { '手機': '0911000001', '匯款後五碼': '01234', '分類': '蛋糕、禮盒', '金額': '1390', '付款': '待對帳', '自動標記': '', '處理狀態': '已接單' },
    mail: '合計：1,390 元' },
  { no: '第 2 筆', name: '測試乙', about: '超過限量（草莓戚風只剩 1 份，訂 2 份）；手機、備註空白',
    answers: { '姓名': '測試乙', '電子郵件': 'test-b@example.com', '6 吋草莓戚風': '2', '取貨點': '河堤社區管理室', '匯款後五碼': '54321' },
    // 2 × 520 ＝ 1,040，但排候補，不算進備貨表
    expect: { '手機': '', '匯款後五碼': '54321', '分類': '蛋糕', '金額': '1040', '付款': '待對帳', '自動標記': '超過限量', '處理狀態': '候補' },
    mail: '這輪只剩 1' },
  { no: '第 3 筆', name: '測試丙', about: '沒填後五碼；備註有「過敏」和「收據」',
    answers: { '姓名': '測試丙', '電子郵件': 'test-c@example.com', '手機': '0911-000-003', '巴斯克乳酪蛋糕': '1', '取貨點': '門市自取', '備註': '對堅果過敏，需要收據' },
    // 1 × 480 ＝ 480
    expect: { '手機': '0911-000-003', '匯款後五碼': '', '分類': '蛋糕', '金額': '480', '付款': '未付款', '自動標記': '備註要看', '處理狀態': '已接單' },
    mail: '合計：480 元' }
];
// 備貨表：甲＋丙＝2 張，1,390 ＋ 480 ＝ 1,870；乙是候補，不算
var TEST_REPORT_ = [['訂單（張）', '2'], ['金額合計（元）', '1870'], ['還沒付款', '1'], ['候補', '1'], ['6 吋草莓戚風', '2 份 / 限量 3'], ['巴斯克乳酪蛋糕', '1 份'], ['綜合手工餅乾禮盒', '1 份']];

function testCfg_() {
  var cfg = cfg_();
  if (cfg.id !== 'verify3') throw new Error('三筆測試只能配驗證用的設定（verify3），現在貼的是「' + cfg.id + '」。');
  if (!cfg.run || cfg.run.testMode !== true) throw new Error('測試一定要在測試模式：設定裡的 testMode 要是 true。');
  return cfg;
}

// ============================== 測試① ==============================
function testSetup() {
  askAllPermissions_();
  try {
    var cfg = testCfg_();
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'Z') !== '+0800') ss.setSpreadsheetTimeZone('Asia/Taipei');
    var tz = timezoneProblems_();
    if (tz.length) throw new Error('時區要先改好，不然取貨日會差一天：\n' + tz.join('\n') + '\n\n改好、儲存後，回來再按一次「測試① 建立測試表單」。');
    soft_(function () { ss.toast('正在建立表單，大約要半分鐘，先不要關掉這一頁。', '測試①', 40); });
    var form = ensureForm_(cfg);
    if (!form.isAcceptingResponses()) form.setAcceptingResponses(true);   // 之前按過測試③，重開
    installTriggers_(cfg);
    writeSteps_(ss, form);
  } catch (err) { tell_('還沒完成：\n' + err.message); throw err; }
  tell_('準備好了。\n\n現在看「測試步驟」分頁，由上往下打開三個連結，每一個都已經填好，直接按「提交」。\n三筆都送出後，按「小幫手 → 測試② 核對三筆結果」。');
}

function writeSteps_(ss, form) {
  var name = '測試步驟';
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear();
  var rows = [
    ['三筆測試：由上往下，一筆送出後再開下一筆', '', '', '', '', '', '', ''],
    ['順序', '點這裡打開表單', '這筆在測什麼', '處理狀態應該是', '金額應該是', '付款應該是', '自動標記應該是', '連結點不開時，複製這個網址']
  ];
  TEST_CASES_.forEach(function (c) {
    var url = prefilledUrl_(form, c.answers);
    rows.push([c.no, '=HYPERLINK("' + url + '","打開' + c.no + '")', c.about, c.expect['處理狀態'], Number(c.expect['金額']), c.expect['付款'], c.expect['自動標記'] || '（空白）', url]);
  });
  rows.push(['', '', '', '', '', '', '', ''], ['三筆都送出後：小幫手 → 測試② 核對三筆結果', '', '', '', '', '', '', ''], ['全部看完後：小幫手 → 測試③ 停用排程並關閉表單', '', '', '', '', '', '', '']);
  sh.getRange(1, 1, rows.length, 8).setValues(rows);
  soft_(function () {
    sh.getRange(1, 1).setFontWeight('bold').setFontSize(13);
    sh.getRange(2, 1, 1, 8).setFontWeight('bold').setBackground('#fff2cc');
    sh.setColumnWidth(2, 130); sh.setColumnWidth(3, 330); sh.setColumnWidth(8, 220);
  });
  soft_(function () { ss.setActiveSheet(sh); });
}

// ============================== 測試② ==============================
/** 取貨日另外算一次，不用 FormKit 的算法：週三 22:00（含）以前排這週六，之後排下週六 */
function testPickup_(t) {
  var day = t.getDay(), late = day > 3 || (day === 3 && t.getHours() * 60 + t.getMinutes() + t.getSeconds() / 60 > 22 * 60);
  var d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + (6 - day) + (late ? 7 : 0));
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '/' + two(d.getMonth() + 1) + '/' + two(d.getDate()) + '（六）';
}
/** 比對前先把千分位、全形空白這種「看起來一樣」的差別拿掉 */
function plain_(v) { var s = String(v == null ? '' : v).trim(); return /^[\d,]+(\.0+)?$/.test(s) ? s.replace(/,/g, '').replace(/\.0+$/, '') : s; }

function testCheck() {
  var list = [];
  try { list = testResults_(testCfg_()); } catch (err) { tell_('還不能核對：\n' + err.message); throw err; }
  var bad = list.filter(function (x) { return !x.ok; });
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('核對結果') || ss.insertSheet('核對結果');
  sh.clear();
  var head = bad.length ? '✗ ' + list.length + ' 項裡有 ' + bad.length + ' 項不對，看紅色那幾列' : '✓ ' + list.length + ' 項全部符合';
  var rows = [[head, '', '', '', '', ''],
    ['核對時間 ' + FormKit.fmtDateTime(new Date()) + '｜FormKit ' + FormKit.version + '｜測試模式，沒有寄出任何信', '', '', '', '', ''],
    ['結果', '哪一筆', '看什麼', '應該是', '實際是', '不對的話怎麼做']];
  list.forEach(function (x) { rows.push([x.ok ? '✓' : '✗', x.who, x.what, x.want === '' ? '（空白）' : x.want, x.got === '' ? '（空白）' : x.got, x.ok ? '' : x.fix]); });
  sh.getRange(1, 1, rows.length, 6).setValues(rows.map(function (r) { return r.map(function (v) { return typeof v === 'string' && v ? "'" + v : v; }); }));
  soft_(function () {
    sh.getRange(1, 1).setFontWeight('bold').setFontSize(14);
    sh.getRange(1, 1, 1, 6).setBackground(bad.length ? '#fde2e1' : '#d9ead3');
    sh.getRange(3, 1, 1, 6).setFontWeight('bold').setBackground('#fff2cc');
    list.forEach(function (x, i) { if (!x.ok) sh.getRange(i + 4, 1, 1, 6).setBackground('#fde2e1'); });
    [50, 80, 170, 210, 210, 380].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  });
  soft_(function () { ss.setActiveSheet(sh); });
  tell_(head + '。\n\n' + (bad.length ? bad.slice(0, 5).map(function (x) { return x.who + '｜' + x.what + '：應該是「' + x.want + '」，實際是「' + x.got + '」'; }).join('\n') + '\n\n' : '') +
    '細節在「核對結果」分頁。也請親眼看一下「' + testCfg_().sheet.name + '」「信件預覽」「' + testCfg_().sheet.reportName + '」三個分頁。');
  return list;
}

function testResults_(cfg) {
  var list = [];
  var add = function (who, what, want, got, fix) { list.push({ who: who, what: what, want: String(want), got: String(got), ok: plain_(want) === plain_(got), fix: fix || '' }); };
  var redo = '把這筆的「處理狀態」改成「已取消」，回「測試步驟」重送這一筆，再按一次測試②';

  runReport();   // 先產生最新的備貨表
  SpreadsheetApp.flush();
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = sheet_(cfg);
  var hs = headers_(sh), n = Math.max(sh.getLastRow() - 1, 0);
  var shown = n ? sh.getRange(2, 1, n, hs.length).getDisplayValues() : [];
  var times = {};
  readRows_(cfg, sh).forEach(function (r) { times[r.row] = r.time; });
  var cell = function (i, label) { var c = hs.indexOf(label); return c < 0 ? '' : String(shown[i][c]).trim(); };
  var mails = testSheet_(ss, cfg.sheet.previewName || '信件預覽');

  TEST_CASES_.forEach(function (c, k) {
    var hit = [];
    shown.forEach(function (r, i) { if (cell(i, '姓名') === c.name && cell(i, '處理狀態') !== '已取消') hit.push(i); });
    if (!hit.length) { add(c.no, '有沒有進到試算表', '有', '找不到', '回「測試步驟」分頁打開' + c.no + '，按「提交」，等 10 秒再按一次測試②'); return; }
    add(c.no, '有沒有進到試算表', '有', '有');
    if (hit.length > 1) add(c.no, '送出幾次', '1 次', hit.length + ' 次', '留最上面那一列，其他列的「處理狀態」改成「已取消」，再按一次測試②');
    var i = hit[0], row = i + 2;
    var mine = mails.filter(function (m) { return m[1] === String(row); });
    add(c.no, '送出後有沒有自動處理', '自動（表單送出）', mine.length ? mine[0][2] : '沒有跑', '等 30 秒再按一次測試②。還是沒有：看圖解「卡住了」第 5 條');
    if (!mine.length) return;
    Object.keys(c.expect).forEach(function (label) {
      var fix = redo;
      if (label === '處理狀態' || label === '自動標記') fix = k < 2 ? '多半是第 1、2 筆順序反了：兩列的「處理狀態」都改成「已取消」，依序重送第 1、2 筆' : redo;
      add(c.no, label, c.expect[label], cell(i, label), fix);
    });
    add(c.no, '取貨日', testPickup_(times[row]), cell(i, '取貨日'), '看圖解「卡住了」第 4 條（時區）');
    add(c.no, '確認信', '測試模式（未寄出）', cell(i, '確認信'), '停下來，不要再送。先按測試③，再找人看');
    add(c.no, '信件預覽（客人、店家各一封）', '客人、店家', mine.map(function (m) { return m[3]; }).join('、'), redo);
    var body = mine.filter(function (m) { return m[3] === '客人'; }).map(function (m) { return m[6]; }).join('');
    add(c.no, '給客人的信裡有寫', c.mail, body.indexOf(c.mail) >= 0 ? c.mail : '沒有這句', redo);
  });

  var report = testSheet_(ss, cfg.sheet.reportName);
  TEST_REPORT_.forEach(function (x) {
    var line = report.filter(function (r) { return r[0] === x[0]; })[0];
    add('備貨表', x[0], x[1], line ? line[1] : '找不到這一行', '先把上面三筆的 ✗ 處理好，再按一次測試②');
  });
  return list;
}
function testSheet_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh || !sh.getLastRow()) return [];
  return sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues().map(function (r) { return r.map(function (v) { return String(v).trim(); }); });
}

// ============================== 測試③ ==============================
function testStop() {
  var cfg = testCfg_(), n = removeTriggers_(), closed = '找不到表單，請到 Google 表單自己關';
  try {
    ensureForm_(cfg).setAcceptingResponses(false);
    closed = '測試表單已關閉，連結打開會顯示不再接受回應';
  } catch (err) { Logger.log(err); }
  var left = ScriptApp.getProjectTriggers().length;
  tell_('已停用 ' + n + ' 個排程，現在剩 ' + left + ' 個。\n' + closed + '。\n\n想再測一次：按「測試① 建立測試表單」會重新打開。');
  return { removed: n, left: left };
}
