/**
 * FormKit｜依設定檔建立 Google 表單（可以不貼）
 * ------------------------------------------------------------
 * 小幫手 →「依設定建立表單」：照 Config.gs 的 fields 和 items 建好整張表單、連到這份試算表、分頁改好名字。
 * 題目名稱直接從設定檔來，所以不會有「少一個字就對不上」的問題。
 * 會多要一個權限：管理你的 Google 表單。客人不想給這個權限，就別貼這個檔，照 README 手動建表單。
 */

/** 選單用：建好後跳視窗告訴你表單網址 */
function createFormFromConfig() {
  askAllPermissions_();
  var form;
  try { form = ensureForm_(cfg_()); } catch (err) { tell_(err.message); throw err; }
  tell_('表單建好了，也連到這份試算表了。\n\n給客人填的網址：\n' + form.getPublishedUrl() + '\n\n要改題目順序或說明：\n' + form.getEditUrl() +
    '\n\n題目名稱不要改；要改名字，設定檔要一起改。\n下一步：小幫手 →「第一次設定（建立自動執行）」。');
  return form;
}

/** 已經有連好的表單就沿用，沒有才新建；重複按不會變兩張 */
function ensureForm_(cfg) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var old = ss.getSheetByName(cfg.sheet.name);
  if (old) {
    if (old.getFormUrl()) return FormApp.openByUrl(old.getFormUrl());
    throw new Error('已經有一個叫「' + cfg.sheet.name + '」的分頁，但它沒有連到表單。請先把那個分頁改名或刪掉，再按一次。');
  }
  // 第二個參數 true＝建好就發布。Google 改版後，沒發布的表單客人打不開
  var form = FormApp.create(cfg.shop.name + '｜' + (cfg.formTitle || cfg.scenario || '訂購單'), true);
  if (form.supportsAdvancedResponderPermissions()) form.setPublished(true);
  form.setDescription(cfg.formDescription || '');
  form.setConfirmationMessage(cfg.formDone || '已收到，確認信會寄到你填的信箱。');
  form.setAllowResponseEdits(false);        // 送出後再改答案，金額不會重算，所以關掉
  form.setShowLinkToRespondAgain(false);    // 不放「再填一次」，少一點重複送出
  cfg.fields.forEach(function (f) { addQuestion_(cfg, form, f); });
  var before = ss.getSheets().map(function (s) { return s.getSheetId(); });
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  var sh = waitForSheet_(ss.getId(), before);
  sh.setName(cfg.sheet.name);
  SpreadsheetApp.flush();
  waitForHeaders_(cfg);
  return form;
}

function addQuestion_(cfg, form, f) {
  if (f.type === 'items') {
    form.addSectionHeaderItem().setTitle(f.label).setHelpText('要訂的填數字，不要的空著就好。至少填一樣。');
    cfg.items.forEach(function (it) {
      var help = [typeof it.price === 'number' ? FormKit.money(it.price) + ' 元' : '', it.limit ? '限量 ' + it.limit : ''].filter(Boolean).join('・');
      form.addTextItem().setTitle(it.name).setHelpText(help)
        .setValidation(FormApp.createTextValidation().setHelpText('請填 0 到 999 的整數，例如 2').requireTextMatchesPattern('^[0-9]{1,3}$').build());
    });
    return;
  }
  var q;
  if (f.type === 'item') {
    q = form.addMultipleChoiceItem().setChoiceValues(cfg.items.map(function (it) {
      return it.name + (it.minutes ? '（約 ' + it.minutes + ' 分鐘）' : '') + (typeof it.price === 'number' ? '$' + FormKit.money(it.price) : '');
    }));
  } else if ((f.type === 'select' || f.type === 'radio') && f.options && f.options.length) {
    q = form.addMultipleChoiceItem().setChoiceValues(f.options);
  } else if (f.type === 'date') {
    q = form.addDateItem();
  } else if (f.type === 'textarea') {
    q = form.addParagraphTextItem();
  } else {
    q = form.addTextItem();
    if (f.type === 'email') q.setValidation(FormApp.createTextValidation().setHelpText('請填正確的電子郵件，確認信會寄到這裡').requireTextIsEmail().build());
    if (f.digits) q.setValidation(FormApp.createTextValidation().setHelpText('請填 ' + f.digits + ' 個數字').requireTextMatchesPattern('^[0-9]{' + f.digits + '}$').build());
  }
  q.setTitle(f.label).setRequired(!!f.required);
  if (f.placeholder) q.setHelpText(f.placeholder);
}

/** 連結之後，新分頁要過一下才會出現：最多等 20 秒 */
function waitForSheet_(ssId, before) {
  for (var i = 0; i < 20; i++) {
    SpreadsheetApp.flush();
    var hit = SpreadsheetApp.openById(ssId).getSheets().filter(function (s) { return before.indexOf(s.getSheetId()) < 0 && s.getFormUrl(); })[0];
    if (hit) return hit;
    Utilities.sleep(1000);
  }
  throw new Error('表單建好了，但試算表還沒出現回覆分頁。重新整理試算表，把「表單回覆」那個分頁改名成設定檔的 sheet.name，再按一次。');
}
function waitForHeaders_(cfg) {
  for (var i = 0; i < 15; i++) {
    var sh = null;
    try { sh = sheet_(cfg); } catch (err) { /* 改名還沒生效，再等一下 */ }
    if (sh && sh.getLastColumn() > 0 && !missingColumns_(cfg, headers_(sh)).length) return;
    Utilities.sleep(1000);
    SpreadsheetApp.flush();
  }
  throw new Error('表單連好了，但題目還沒出現在試算表。等半分鐘，再按一次同一個選單就會接著做。');
}

/** 產生「已經填好答案」的表單網址；answers ＝ { 題目名稱: 答案 } */
function prefilledUrl_(form, answers) {
  var T = FormApp.ItemType, resp = form.createResponse();
  form.getItems().forEach(function (it) {
    var v = answers[it.getTitle()];
    if (v == null || v === '') return;
    var t = it.getType();
    var q = t === T.TEXT ? it.asTextItem() : t === T.PARAGRAPH_TEXT ? it.asParagraphTextItem() : t === T.MULTIPLE_CHOICE ? it.asMultipleChoiceItem() : t === T.LIST ? it.asListItem() : null;
    if (q) resp.withItemResponse(q.createResponse(String(v)));
  });
  return resp.toPrefilledUrl();
}
