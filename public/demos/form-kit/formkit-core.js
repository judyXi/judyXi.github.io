/**
 * FormKit 核心｜表單 → 試算表 → 自動分類與標記 → 確認信 → 報表
 * ------------------------------------------------------------
 * 同一份檔案給兩個地方用：
 *   1. 示範網頁（瀏覽器打開就能試，不連網、不寄信）
 *   2. Google Apps Script（貼成一個叫 FormKit 的檔案）
 *
 * 這裡只有「純計算」：判斷分類、套規則、組信件文字、整理報表。
 * 不碰畫面、不碰 Google 試算表、不寄信，所以兩邊算出來的結果一模一樣。
 *
 * 換店時「不用改這個檔案」，店名、品項、時段、規則、信件文字都在 configs/ 的設定檔。
 */
var FormKit = (function () {
  'use strict';

  var DAY = 86400000;
  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  // ---------------------------------------------------------------------------
  // 日期小工具（台灣沒有日光節約時間，用本地時間計算即可）
  // ---------------------------------------------------------------------------
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /** 把 Date、'2026-12-21'、'2026/12/21 10:30' 都轉成 Date；看不懂就回 null */
  function toDate(v) {
    if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? null : new Date(v.getTime());
    if (typeof v === 'number') return new Date(v);
    if (typeof v === 'string') {
      var m = v.trim().match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
      if (m) return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
    }
    return null;
  }
  function startOfDay(v) { var d = toDate(v); if (!d) return null; d.setHours(0, 0, 0, 0); return d; }
  function addDays(v, n) { var d = startOfDay(v); d.setDate(d.getDate() + n); return d; }
  function daysBetween(a, b) { return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY); }
  function dayKey(v) { var d = toDate(v); return d ? d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) : ''; }
  function fmtDate(v) { var d = toDate(v); return d ? d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) : ''; }
  function fmtDateW(v) { var d = toDate(v); return d ? fmtDate(d) + '（' + WEEK[d.getDay()] + '）' : ''; }
  function fmtShortW(v) { var d = toDate(v); return d ? (d.getMonth() + 1) + '/' + d.getDate() + '（' + WEEK[d.getDay()] + '）' : ''; }
  function fmtDateTime(v) { var d = toDate(v); return d ? fmtDate(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : ''; }
  function money(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function atTime(day, hhmm) {
    var d = startOfDay(day), p = String(hhmm || '00:00').split(':');
    d.setHours(+p[0] || 0, +p[1] || 0, 0, 0);
    return d;
  }

  function str(v) { return v == null ? '' : String(v).trim(); }
  /**
   * 數量：認得 2、２、2.0、1,000、「2 份」；空白和「不用」算 0。
   * 「1.5」「2-3」「兩份」這種看不懂的回 null，不亂猜（以前「1.5」會變成 15 份）。
   */
  function parseQty(v) {
    var s = str(v).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/，/g, ',');
    if (!s || /^(無|沒有|不用|不要|不需要|[-—xX])$/.test(s)) return 0;
    var m = s.match(/^(\d{1,3}(?:,\d{3})+|\d+)(?:\.0+)?\s*[份個盒包組入杯瓶袋顆片條支位]?$/);
    return m ? parseInt(m[1].replace(/,/g, ''), 10) : null;
  }
  function toQty(v) { return parseQty(v) || 0; }
  /**
   * 試算表有時會把「00789」存成 789、「0911000001」存成 911000001，這裡把開頭的 0 補回來。
   * 欄位寫 digits: 5 ＝固定 5 碼；type: 'tel' 只補「9 開頭、9 碼」的手機。
   */
  function restoreZeros(f, v) {
    var s = str(v);
    if (f.digits && /^\d+$/.test(s)) while (s.length < f.digits) s = '0' + s;
    if (f.type === 'tel' && /^9\d{8}$/.test(s)) s = '0' + s;
    return s;
  }
  function unique(arr) { var out = []; arr.forEach(function (x) { if (x && out.indexOf(x) < 0) out.push(x); }); return out; }

  // ---------------------------------------------------------------------------
  // 品項
  // ---------------------------------------------------------------------------
  /** 在設定的品項清單裡找品項；表單選項可以是「單色凝膠」或「單色凝膠（90 分鐘）$900」 */
  function findItem(config, value) {
    var v = str(value);
    if (!v) return null;
    var items = config.items || [];
    for (var i = 0; i < items.length; i++) if (items[i].name === v) return items[i];
    // 「拿鐵咖啡豆（半磅）」同時符合「拿鐵」和「拿鐵咖啡豆」，要選比較長的那個
    var best = null;
    items.forEach(function (it) { if (it.name && v.indexOf(it.name) === 0 && (!best || it.name.length > best.name.length)) best = it; });
    return best;
  }

  /** 這張單買了什麼：[{ name, qty, price, subtotal, category }] */
  function lineItems(config, values) {
    var lines = [];
    (config.fields || []).forEach(function (f) {
      if (f.type === 'items') {
        var q = values[f.key] || {};
        (config.items || []).forEach(function (it) {
          var n = toQty(q[it.name]);
          if (n > 0) lines.push(makeLine(it, n));
        });
      } else if (f.type === 'item') {
        var raw = str(values[f.key]);
        if (!raw) return;
        var it = findItem(config, raw);
        var qty = f.qtyField ? (toQty(values[f.qtyField]) || 1) : 1;
        lines.push(it ? makeLine(it, qty) : { name: raw, qty: qty, price: null, subtotal: null, category: config.otherCategory || '其他' });
      }
    });
    return lines;
  }
  function makeLine(it, qty) {
    var price = typeof it.price === 'number' ? it.price : null;
    return { name: it.name, qty: qty, price: price, subtotal: price == null ? null : price * qty, category: it.category || '其他',
      minutes: typeof it.minutes === 'number' ? it.minutes * qty : null };
  }
  function qtyOfItem(config, values, item) {
    var n = 0;
    lineItems(config, values).forEach(function (ln) { if (ln.name === item.name) n += ln.qty; });
    return n;
  }
  function linesText(lines, withPrice) {
    return lines.map(function (ln) {
      var t = '・' + ln.name + ' × ' + ln.qty;
      if (withPrice && ln.subtotal != null) t += '　' + money(ln.subtotal) + ' 元';
      return t;
    }).join('\n');
  }
  function linesShort(lines) {
    return lines.map(function (ln) { return ln.qty > 1 || lines.length > 1 ? ln.name + '×' + ln.qty : ln.name; }).join('、');
  }

  // ---------------------------------------------------------------------------
  // 表單檢查（示範網頁用；真的 Google 表單會自己檢查必填）
  // ---------------------------------------------------------------------------
  function validate(config, values) {
    var miss = [];
    (config.fields || []).forEach(function (f) {
      if (f.type === 'items') {
        if (f.required && lineItems({ fields: [f], items: config.items }, values).length === 0) miss.push('至少一樣' + (f.label || '品項'));
        return;
      }
      var v = str(values[f.key]);
      if (f.required && !v) { miss.push(f.label); return; }
      if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) miss.push('正確的' + f.label);
    });
    return miss;
  }

  // ---------------------------------------------------------------------------
  // 自動規則：設定檔 rules 裡寫 type，這裡負責實際判斷
  // ---------------------------------------------------------------------------
  function findRule(config, type) {
    var rs = config.rules || [];
    for (var i = 0; i < rs.length; i++) if (rs[i].type === type) return rs[i];
    return null;
  }
  function isReleased(config, status) {
    var list = (config.status && config.status.released) || [];
    return list.indexOf(str(status)) >= 0 || str(status) === incompleteStatus(config);
  }
  /** 資料不完整的單先標這個狀態：不佔限量、不算進報表，等店家問清楚 */
  function incompleteStatus(config) { return (config.status && config.status.incomplete) || '待確認'; }

  /** 每週固定截單：算出這張單是哪一天取貨 */
  function roundOf(rule, time) {
    var t = toDate(time);
    var cutoff = null;
    for (var i = 0; i <= 7 && !cutoff; i++) {
      var day = addDays(t, i);
      if (day.getDay() !== rule.cutoffWeekday) continue;
      var c = atTime(day, rule.cutoffTime);
      if (t.getTime() <= c.getTime()) cutoff = c;
    }
    var pickup = null;
    for (var j = 1; j <= 7 && !pickup; j++) {
      var p = addDays(cutoff, j);
      if (p.getDay() === rule.pickupWeekday) pickup = p;
    }
    return { cutoff: cutoff, pickup: pickup };
  }

  function addFlag(res, rule, extra) {
    var vars = {};
    var k;
    for (k in (extra || {})) vars[k] = extra[k];
    res.flags.push({
      type: rule.type,
      label: rule.label || rule.type,
      level: rule.level || (rule.status ? 'warn' : 'info'),
      status: rule.status || null,
      customerNote: rule.customerNote || '',
      shopNote: rule.shopNote || '',
      vars: vars
    });
  }

  var RULES = {
    // 每週幾點截單、星期幾取貨（團購）
    weeklyRound: function (r, config, entry, res) {
      var info = roundOf(r, entry.time);
      res.derived.pickupDate = info.pickup;
      res.derived.cutoff = info.cutoff;
    },
    // 每輪限量：品項設定 limit，超過就標記（例如改成「候補」）
    limit: function (r, config, entry, res, others) {
      var round = findRule(config, 'weeklyRound');
      var key = round ? dayKey(res.derived.pickupDate) : '';
      var over = [];
      res.lines.forEach(function (ln) {
        var it = findItem(config, ln.name);
        if (!it || !it.limit) return;
        var used = 0;
        others.forEach(function (o) {
          if (isReleased(config, o.status)) return;
          if (round && dayKey(roundOf(round, o.time).pickup) !== key) return;
          used += qtyOfItem(config, o.values, it);
        });
        if (used + ln.qty > it.limit) over.push(it.name + '（這輪只剩 ' + Math.max(0, it.limit - used) + '）');
      });
      if (over.length) addFlag(res, r, { detail: over.join('、') });
    },
    // 付款：有填匯款後五碼＝待對帳，沒填＝未付款
    payment: function (r, config, entry, res) {
      var v = str(entry.values[r.field]);
      res.pay = v ? r.filled : r.empty;
      if (!v && r.label) addFlag(res, r);
    },
    // 每個時段最多幾位（預約）
    capacity: function (r, config, entry, res, others) {
      var dk = dayKey(entry.values[r.dateField]);
      var slot = str(entry.values[r.slotField]);
      if (!dk || !slot) return;
      var used = 0;
      others.forEach(function (o) {
        if (isReleased(config, o.status)) return;
        if (dayKey(o.values[r.dateField]) === dk && str(o.values[r.slotField]) === slot) used++;
      });
      if (used >= r.perSlot) addFlag(res, r, { used: used });
    },
    // 公休日（0＝週日、1＝週一 … 6＝週六）
    closedDay: function (r, config, entry, res) {
      var d = toDate(entry.values[r.field]);
      if (d && (r.weekdays || []).indexOf(d.getDay()) >= 0) addFlag(res, r, { weekday: WEEK[d.getDay()] });
    },
    // 選到已經過去的日期
    pastDate: function (r, config, entry, res) {
      var d = toDate(entry.values[r.field]);
      if (d && daysBetween(entry.time, d) < 0) addFlag(res, r);
    },
    // 日期很近（例如取貨日 3 天內＝急件、明天的預約）
    soon: function (r, config, entry, res) {
      var d = toDate(entry.values[r.field]);
      if (!d) return;
      var diff = daysBetween(entry.time, d);
      if (diff >= 0 && diff <= r.withinDays) addFlag(res, r, { days: diff, when: diff === 0 ? '今天' : diff === 1 ? '明天' : diff + ' 天後' });
    },
    // 某一題選了某個答案（例如「第一次來嗎＝是」→ 新客）
    equals: function (r, config, entry, res) {
      if (str(entry.values[r.field]) === str(r.value)) addFlag(res, r);
    },
    // 同一個信箱、同樣內容，幾分鐘內又送一次（客人連按兩次、怕沒送出又填一次）
    duplicate: function (r, config, entry, res, others) {
      var who = str(entry.values[r.field || 'email']).toLowerCase(), what = linesShort(res.lines), t = toDate(entry.time);
      if (!who || !what || !t) return;
      var same = others.filter(function (o) {
        var ot = toDate(o.time);
        return !isReleased(config, o.status) && ot && Math.abs(t - ot) <= (r.withinMinutes || 30) * 60000 &&
          str(o.values[r.field || 'email']).toLowerCase() === who && linesShort(lineItems(config, o.values)) === what;
      });
      if (same.length) addFlag(res, r, { detail: '和 ' + fmtDateTime(same[same.length - 1].time) + ' 那張一樣' });
    },
    // 備註出現關鍵字（過敏、提袋、收據…）
    keywords: function (r, config, entry, res) {
      var text = (r.fields || []).map(function (k) { return str(entry.values[k]); }).join(' ');
      var hits = (r.keywords || []).filter(function (k) { return text.indexOf(k) >= 0; });
      if (hits.length) addFlag(res, r, { detail: hits.join('、') });
    }
  };

  function hasPrices(config) { return (config.items || []).some(function (it) { return typeof it.price === 'number'; }); }

  /** 這張單有沒有「算不出來」的地方：沒填數量、數量看不懂、品項對不到價格 */
  function whatIsMissing(config, values, lines) {
    var out = [], asksItems = false;
    (config.fields || []).forEach(function (f) {
      if (f.type !== 'items' && f.type !== 'item') return;
      if (f.required) asksItems = true;
      if (f.type !== 'items') return;
      var q = values[f.key] || {};
      (config.items || []).forEach(function (it) { if (parseQty(q[it.name]) === null) out.push(it.name + '的數量看不懂（填的是「' + str(q[it.name]) + '」）'); });
    });
    if (asksItems && !lines.length && !out.length) out.push('沒有填要訂什麼、訂幾份');
    if (hasPrices(config)) lines.forEach(function (ln) { if (ln.subtotal == null) out.push('「' + ln.name + '」對不到價格'); });
    return out;
  }

  /**
   * 判斷一張單：分類、金額、付款、標記、處理狀態。
   * entry  = { time: 送出時間, values: { 欄位 key: 答案 } }
   * others = 比這張「更早送出」的單（算名額、限量用），每筆 { time, values, status }
   */
  function evaluate(config, entry, others) {
    var lines = lineItems(config, entry.values || {});
    var priced = lines.filter(function (ln) { return ln.subtotal != null; });
    var missing = whatIsMissing(config, entry.values || {}, lines);
    var res = {
      lines: lines,
      // 只要有一樣算不出金額，整張就不給合計，免得少收
      total: priced.length && priced.length === lines.length && !missing.length ? priced.reduce(function (s, ln) { return s + ln.subtotal; }, 0) : null,
      qty: lines.reduce(function (s, ln) { return s + ln.qty; }, 0),
      category: unique(lines.map(function (ln) { return ln.category; })).join('、') || (config.otherCategory || '其他'),
      flags: [],
      derived: {},
      pay: null,
      status: null
    };
    if (missing.length) {
      addFlag(res, { type: 'incomplete', label: '資料不完整', level: 'warn', status: incompleteStatus(config),
        customerNote: '這張單有地方要再跟你確認：{detail}。確認好之前先不算成立，我們會再聯絡你。',
        shopNote: '要跟客人確認：{detail}' }, { detail: missing.join('、') });
    }
    (config.rules || []).forEach(function (r) {
      var fn = RULES[r.type];
      if (!fn) throw new Error('設定檔裡有不認得的規則 type：「' + r.type + '」');
      fn(r, config, entry, res, others || []);
    });
    var st = null;
    res.flags.forEach(function (f) { if (!st && f.status) st = f.status; });
    res.status = st || (config.status && config.status.initial) || '待處理';
    return res;
  }

  // ---------------------------------------------------------------------------
  // 信件文字：設定檔寫範本，{name}、{date} 這種大括號會換成實際內容
  // ---------------------------------------------------------------------------
  function fill(tpl, vars) {
    return String(tpl || '').replace(/\{(\w+)\}/g, function (m, k) {
      return Object.prototype.hasOwnProperty.call(vars, k) && vars[k] != null ? String(vars[k]) : m;
    });
  }
  function tidy(text) { return String(text).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); }

  function displayValue(config, f, values, res) {
    var v = values[f.key];
    if (f.type === 'items') return linesText(res.lines, false);
    if (f.type === 'date') return fmtDateW(v);
    if (f.type === 'item') { var it = findItem(config, v); return it ? it.name : str(v); }
    return str(v);
  }

  /**
   * 範本可以用的所有 {變數}：
   *   每一題的 key（例如 {name}、{date}、{note}；沒填會顯示「（未填）」）
   *   以及內建的 {shop} {payInfo} {lines} {linesShort} {total} {qty} {minutes} {category} {status} {pay}
   *   {pickupDate} {cutoff} {time} {flagLabels} {flagTail} {flagPrefix} {customerNotes} {shopNotes}
   *   題目 key 不要取跟內建變數一樣的名字（內建的會蓋過去）。
   */
  function vars(config, entry, res) {
    var v = {};
    (config.fields || []).forEach(function (f) {
      var shown = displayValue(config, f, entry.values || {}, res);
      v[f.key] = shown === '' ? '（未填）' : shown;
    });
    var builtIn = {
      shop: config.shop.name,
      shopEmail: config.shop.email || '',
      shopPhone: config.shop.phone || '',
      payInfo: config.shop.payInfo || '',
      time: fmtDateTime(entry.time),
      lines: linesText(res.lines, true) || '（沒有填到品項數量）',
      linesShort: linesShort(res.lines),
      total: res.total == null ? (hasPrices(config) ? '（待確認）' : '') : money(res.total),
      qty: res.qty,
      minutes: res.lines.reduce(function (s, ln) { return s + (ln.minutes || 0); }, 0) || '',
      category: res.category,
      status: res.status,
      pay: res.pay || '',
      pickupDate: res.derived.pickupDate ? fmtDateW(res.derived.pickupDate) : '',
      cutoff: res.derived.cutoff ? fmtShortW(res.derived.cutoff) + ' ' + pad(res.derived.cutoff.getHours()) + ':' + pad(res.derived.cutoff.getMinutes()) : ''
    };
    for (var k in builtIn) v[k] = builtIn[k];
    var warn = res.flags.filter(function (f) { return f.level === 'warn'; });
    v.flagLabels = res.flags.map(function (f) { return f.label; }).join('、') || '無';
    v.flagTail = res.flags.length ? '｜' + res.flags.map(function (f) { return f.label; }).join('、') : '';
    v.flagPrefix = warn.length ? '【' + warn.map(function (f) { return f.label; }).join('・') + '】' : '';
    // 標記附帶的說明（客人版／店家版）
    v.customerNotes = res.flags.map(function (f) { return f.customerNote ? fill(f.customerNote, merge(v, f.vars)) : ''; }).filter(Boolean).join('\n');
    v.shopNotes = res.flags.map(function (f) { return f.shopNote ? '・' + fill(f.shopNote, merge(v, f.vars)) : ''; }).filter(Boolean).join('\n');
    return v;
  }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in (b || {})) o[k] = b[k]; return o; }

  /** 這張單要寄的兩封信：給客人的確認信、給店家的通知 */
  function buildMails(config, entry, res) {
    var v = vars(config, entry, res);
    var m = config.mail || {};
    var to = str((entry.values || {})[m.customerTo || 'email']);
    return {
      customer: m.customer ? { to: to, subject: tidy(fill(m.customer.subject, v)), body: tidy(fill(m.customer.body, v)) } : null,
      shop: m.shop ? { to: config.shop.email, subject: tidy(fill(m.shop.subject, v)), body: tidy(fill(m.shop.body, v)) } : null
    };
  }

  // ---------------------------------------------------------------------------
  // 前一天提醒信（預約用）
  // ---------------------------------------------------------------------------
  /** 哪些單今天要寄提醒：日期＝今天＋daysBefore、沒取消、還沒寄過 */
  function dueReminders(config, rows, now) {
    var r = config.reminder;
    if (!r) return [];
    var target = dayKey(addDays(now, r.daysBefore || 1));
    return rows.filter(function (row) {
      return !row.reminded && !isReleased(config, row.status) && dayKey(row.values[r.dateField]) === target;
    });
  }
  function buildReminder(config, entry, res) {
    var v = vars(config, entry, res);
    var r = config.reminder;
    return { to: str(entry.values[(config.mail && config.mail.customerTo) || 'email']), subject: tidy(fill(r.subject, v)), body: tidy(fill(r.body, v)) };
  }

  // ---------------------------------------------------------------------------
  // 自動欄位：試算表最右邊由程式填的欄位
  // ---------------------------------------------------------------------------
  function autoColumns(config) {
    var L = merge({ category: '分類', total: '金額', pay: '付款', pickupDate: '取貨日', flags: '自動標記', status: '處理狀態', mail: '確認信', reminder: '提醒信' }, config.columns || {});
    var cols = [{ key: 'category', label: L.category }];
    if (hasPrices(config)) cols.push({ key: 'total', label: L.total });
    if (findRule(config, 'payment')) cols.push({ key: 'pay', label: L.pay });
    if (findRule(config, 'weeklyRound')) cols.push({ key: 'pickupDate', label: L.pickupDate });
    cols.push({ key: 'flags', label: L.flags }, { key: 'status', label: L.status }, { key: 'mail', label: L.mail });
    if (config.reminder) cols.push({ key: 'reminder', label: L.reminder });
    return cols;
  }
  /** 要寫進自動欄位的值；mailStatus 例如「已寄出」「測試模式（未寄出）」 */
  function autoValues(config, res, mailStatus) {
    return {
      category: res.category,
      total: res.total == null ? '' : res.total,
      pay: res.pay || '',
      pickupDate: res.derived.pickupDate ? fmtDateW(res.derived.pickupDate) : '',
      flags: res.flags.map(function (f) { return f.label; }).join('、'),
      status: res.status,
      mail: mailStatus || '',
      reminder: ''
    };
  }

  // ---------------------------------------------------------------------------
  // 報表：備貨表、預約週報…… 由設定檔的 report 決定要哪些區塊
  // ---------------------------------------------------------------------------
  function reportRange(config, range, now) {
    range = range || { type: 'lastWeek' };
    if (range.type === 'nextRound') {
      var rule = findRule(config, 'weeklyRound');
      var pickup = null;
      for (var i = 0; i <= 7 && !pickup; i++) { var d = addDays(now, i); if (d.getDay() === rule.pickupWeekday) pickup = d; }
      return {
        label: fmtDateW(pickup) + ' 取貨',
        test: function (row) { return row.res.derived.pickupDate && dayKey(row.res.derived.pickupDate) === dayKey(pickup); },
        // 截單後（例如週四到週六）收到的單是下一輪，不在這張表；講清楚，免得以為漏單
        later: function (row) { return row.res.derived.pickupDate && startOfDay(row.res.derived.pickupDate) > startOfDay(pickup); }
      };
    }
    // all：從第一張到現在，沒有固定取貨日的店、驗收測試用
    if (range.type === 'all') return { label: '全部訂單（到 ' + fmtDate(now) + '）', test: function () { return true; } };
    if (range.type === 'nextDays') {
      var from = startOfDay(now), to = addDays(now, range.days || 7);
      return {
        label: fmtShortW(from) + '～' + fmtShortW(addDays(now, (range.days || 7) - 1)),
        test: function (row) { var d = toDate(row.values[range.field]); return d && d >= from && d < to; }
      };
    }
    // lastWeek：上週一到上週日送出的單
    var today = startOfDay(now);
    var thisMon = addDays(today, -((today.getDay() + 6) % 7));
    var lastMon = addDays(thisMon, -7);
    return {
      label: fmtShortW(lastMon) + '～' + fmtShortW(addDays(thisMon, -1)),
      test: function (row) { var t = toDate(row.time); return t >= lastMon && t < thisMon; }
    };
  }

  function matches(row, when) {
    if (!when) return true;
    if (when.status && [].concat(when.status).indexOf(str(row.status)) < 0) return false;
    if (when.pay && str(row.res.pay) !== when.pay) return false;
    if (when.flag && !row.res.flags.some(function (f) { return f.label === when.flag; })) return false;
    return true;
  }

  function rowVars(config, row) {
    var v = vars(config, row, row.res);
    v.status = row.status;
    return v;
  }

  /**
   * 篩選要從哪一批單裡找：
   *   預設只看「有效」的單（不含已取消、候補、需改期這類 released 狀態）
   *   when 裡有指定 status（例如找「候補」）就看全部狀態
   *   scope: 'all' ＝ 不限報表期間（例如「需要改期」不管是哪一天都要列出來）
   */
  function pool(spec, rows, active, all) {
    var base = spec.scope === 'all' ? all : rows;
    if (spec.when && spec.when.status) return base;
    return base.filter(function (r) { return !r._released; });
  }

  var KPI = {
    count: function (k, rows, active) { return active.length; },
    sum: function (k, rows, active) { return money(active.reduce(function (s, r) { return s + (r.res.total || 0); }, 0)); },
    qty: function (k, rows, active) { return active.reduce(function (s, r) { return s + r.res.qty; }, 0); },
    match: function (k, rows, active, all) { return pool(k, rows, active, all).filter(function (r) { return matches(r, k.when); }).length; }
  };

  var SECTION = {
    byItem: function (s, rows, active, config) {
      var out = (config.items || []).map(function (it) {
        var n = 0;
        active.forEach(function (r) { r.res.lines.forEach(function (ln) { if (ln.name === it.name) n += ln.qty; }); });
        return { label: it.name, value: n, max: it.limit || null, unit: s.unit || '' };
      }).filter(function (x) { return x.value > 0 || s.showZero; });
      return { kind: 'bars', rows: out };
    },
    byCategory: function (s, rows, active) {
      var counts = {};
      active.forEach(function (r) { counts[r.res.category] = (counts[r.res.category] || 0) + 1; });
      return { kind: 'bars', rows: Object.keys(counts).map(function (k) { return { label: k, value: counts[k], unit: s.unit || '' }; }) };
    },
    groupBy: function (s, rows, active, config) {
      var f = (config.fields || []).filter(function (x) { return x.key === s.field; })[0] || {};
      var keys = (f.options || []).slice();
      active.forEach(function (r) { var k = str(r.values[s.field]); if (k && keys.indexOf(k) < 0) keys.push(k); });
      var groups = keys.map(function (k) {
        var list = active.filter(function (r) { return str(r.values[s.field]) === k; });
        return { title: k + '（' + list.length + '）', rows: list.map(function (r) { return fill(s.line, rowVars(config, r)); }) };
      }).filter(function (g) { return g.rows.length; });
      return { kind: 'groups', groups: groups };
    },
    list: function (s, rows, active, config, all) {
      var src = pool(s, rows, active, all).filter(function (r) { return matches(r, s.when); });
      return { kind: 'list', rows: src.map(function (r) { return fill(s.line, rowVars(config, r)); }) };
    },
    schedule: function (s, rows, active, config) {
      var sorted = active.slice().sort(function (a, b) {
        var ka = dayKey(a.values[s.dateField]) + ' ' + str(a.values[s.slotField]);
        var kb = dayKey(b.values[s.dateField]) + ' ' + str(b.values[s.slotField]);
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      });
      var groups = [];
      sorted.forEach(function (r) {
        var title = fmtDateW(r.values[s.dateField]);
        var g = groups[groups.length - 1];
        if (!g || g.title !== title) { g = { title: title, rows: [] }; groups.push(g); }
        g.rows.push(fill(s.line, rowVars(config, r)));
      });
      return { kind: 'groups', groups: groups };
    }
  };

  /**
   * rows = 全部的單，每筆 { time, values, status, res }（res 是 evaluate 的結果）
   * 回傳結構化報表，網頁和 Apps Script 各自決定怎麼顯示
   */
  function buildReport(config, rows, now) {
    var rc = config.report || {};
    var range = reportRange(config, rc.range, now);
    var picked = rows.filter(range.test);
    rows.forEach(function (r) { r._released = isReleased(config, r.status); });
    var active = picked.filter(function (r) { return !r._released; });
    var v = { shop: config.shop.name, range: range.label };
    var later = range.later ? rows.filter(function (r) { return !r._released && range.later(r); }) : [];
    var ask = rows.filter(function (r) { return str(r.status) === incompleteStatus(config); });
    var sections = (rc.sections || []).map(function (s) {
      var out = SECTION[s.type](s, picked, active, config, rows);
      out.title = s.title;
      out.empty = s.empty || '（沒有）';
      return out;
    });
    if (ask.length) sections.push({ kind: 'list', title: '要再問清楚的單（沒算進上面的數字）', empty: '', rows: ask.map(function (r) { return fill('{name}｜{time} 送出', rowVars(config, r)); }) });
    return {
      note: later.length ? '另有 ' + later.length + ' 張是下一輪以後的單（最近一輪 ' + fmtDateW(later.map(function (r) { return r.res.derived.pickupDate; }).sort(function (a, b) { return a - b; })[0]) + ' 取貨），沒算進這張表。' : '',
      title: fill(rc.title || '{shop} 報表｜{range}', v),
      subject: fill(rc.subject || '【報表】{shop} {range}', v),
      range: range.label,
      generatedAt: fmtDateTime(now),
      kpis: (rc.kpis || []).map(function (k) {
        return { label: k.label, value: KPI[k.type](k, picked, active, rows), warn: !!k.warn };
      }),
      sections: sections
    };
  }

  /** 報表轉成純文字（寄信、執行紀錄用） */
  function reportToText(rep) {
    var t = [rep.title, ''];
    if (rep.note) t.push(rep.note, '');
    rep.kpis.forEach(function (k) { t.push('・' + k.label + '：' + k.value); });
    rep.sections.forEach(function (s) {
      t.push('', '■ ' + s.title);
      if (s.kind === 'bars') {
        if (!s.rows.length) t.push(s.empty);
        s.rows.forEach(function (r) { t.push('　' + r.label + '：' + r.value + (r.unit || '') + (r.max ? '（限量 ' + r.max + '）' : '')); });
      } else if (s.kind === 'groups') {
        if (!s.groups.length) t.push(s.empty);
        s.groups.forEach(function (g) { t.push('　' + g.title); g.rows.forEach(function (x) { t.push('　　' + x); }); });
      } else {
        if (!s.rows.length) t.push(s.empty);
        s.rows.forEach(function (x) { t.push('　' + x); });
      }
    });
    t.push('', '（' + rep.generatedAt + ' 自動產生）');
    return t.join('\n');
  }

  /** 報表轉成表格（寫進試算表分頁用） */
  function reportToRows(rep) {
    var out = [[rep.title, ''], ['產生時間', rep.generatedAt], [rep.note || '', '']];
    rep.kpis.forEach(function (k) { out.push([k.label, k.value]); });
    rep.sections.forEach(function (s) {
      out.push(['', ''], ['■ ' + s.title, '']);
      if (s.kind === 'bars') {
        if (!s.rows.length) out.push([s.empty, '']);
        s.rows.forEach(function (r) { out.push([r.label, r.value + (r.unit || '') + (r.max ? ' / 限量 ' + r.max : '')]); });
      } else if (s.kind === 'groups') {
        if (!s.groups.length) out.push([s.empty, '']);
        s.groups.forEach(function (g) { g.rows.forEach(function (x, i) { out.push([i === 0 ? g.title : '', x]); }); });
      } else {
        if (!s.rows.length) out.push([s.empty, '']);
        s.rows.forEach(function (x) { out.push(['', x]); });
      }
    });
    return out;
  }

  // ---------------------------------------------------------------------------
  // 設定檔檢查：還沒填完的設定不能拿來接單（空白的價格不能變成 0 元訂單）
  // ---------------------------------------------------------------------------
  /** 整行都沒填的品項（品名、價格都空著）當作沒用到，直接拿掉 */
  function cleanConfig(config) {
    config.items = (config.items || []).filter(function (it) { return str(it.name) || (it.price != null && it.price !== ''); });
    config.items.forEach(function (it) { it.name = str(it.name); });
    return config;
  }
  /** 回傳還沒填好的地方（白話）；空陣列＝可以用。price: null＝還沒填；整個不寫 price＝這家店不標價 */
  function configProblems(config) {
    var out = [], shop = config.shop || {}, items = config.items || [], seen = {};
    var labels = (config.fields || []).map(function (f) { return f.label; });
    if (!str(shop.name)) out.push('店名還沒填（shop.name）');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(shop.email))) out.push('店家收通知的信箱還沒填，或格式不對（shop.email）');
    if (/\{payInfo\}/.test(JSON.stringify(config.mail || {})) && !str(shop.payInfo)) out.push('付款方式還沒填（shop.payInfo），客人的確認信會用到');
    var used = items.filter(function (it) { return str(it.name) || (it.price != null && it.price !== ''); });
    if (!used.length && (config.fields || []).some(function (f) { return f.type === 'items' || f.type === 'item'; })) out.push('還沒填任何品項（items 裡的 name 和 price）');
    used.forEach(function (it, i) {
      var who = str(it.name) ? '品項「' + str(it.name) + '」' : '第 ' + (i + 1) + ' 個有價格的品項';
      if (!str(it.name)) out.push(who + '還沒填品名');
      if (it.price === null || it.price === '') out.push(who + '還沒填價格');
      else if (it.price !== undefined && (typeof it.price !== 'number' || !isFinite(it.price))) out.push(who + '的價格要直接寫數字，不要加引號、逗號或「元」');
      else if (it.price <= 0) out.push(who + '的價格是 ' + it.price + '，先確認是不是忘了填');
      if (str(it.name) && seen[str(it.name)]) out.push(who + '重複了');
      seen[str(it.name)] = true;
      if (labels.indexOf(str(it.name)) >= 0) out.push(who + '和表單題目同名，會對錯欄');
    });
    return out;
  }

  return {
    version: '1.1.0',
    // 計算
    evaluate: evaluate, validate: validate, lineItems: lineItems, findItem: findItem, roundOf: roundOf,
    buildMails: buildMails, dueReminders: dueReminders, buildReminder: buildReminder,
    autoColumns: autoColumns, autoValues: autoValues,
    buildReport: buildReport, reportToText: reportToText, reportToRows: reportToRows,
    isReleased: isReleased, findRule: findRule, fill: fill, hasPrices: hasPrices, incompleteStatus: incompleteStatus,
    parseQty: parseQty, restoreZeros: restoreZeros, cleanConfig: cleanConfig, configProblems: configProblems,
    // 日期與格式
    toDate: toDate, startOfDay: startOfDay, addDays: addDays, dayKey: dayKey, daysBetween: daysBetween,
    fmtDate: fmtDate, fmtDateW: fmtDateW, fmtShortW: fmtShortW, fmtDateTime: fmtDateTime, money: money, WEEK: WEEK
  };
})();

// 讓 Node 測試也能載入（瀏覽器和 Apps Script 會略過這段）
if (typeof module !== 'undefined' && module.exports) module.exports = FormKit;
