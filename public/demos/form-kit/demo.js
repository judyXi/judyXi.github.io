/**
 * 示範網頁的畫面控制（只在瀏覽器跑，不連網、不寄信、不存資料）
 * 所有「判斷」都交給 formkit-core.js，和 Apps Script 用的是同一份。
 */
(function () {
  'use strict';
  var FK = window.FormKit;
  var CONFIGS = window.FORMKIT_CONFIGS;
  var DEMO = window.FORMKIT_DEMO;
  var $ = function (id) { return document.getElementById(id); };
  var qs = new URLSearchParams(location.search);

  var SCENARIOS = {
    groupbuy: { formTitle: '團購訂購單', formSub: '每週三晚上 10 點截單，週六取貨。* 為必填', summary: 'items' },
    booking: { formTitle: '線上預約', formSub: '送出後會收到確認信，前一天晚上再提醒一次。* 為必填', summary: 'booking' }
  };
  var WEEK_FULL = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // 示範時間：固定在「這週一 10:30」（網址加 ?today=2026-12-21 可指定週次）
  function demoMonday() {
    var base = (qs.get('today') && FK.toDate(qs.get('today'))) || new Date();
    var d = FK.startOfDay(base);
    d = FK.addDays(d, -((d.getDay() + 6) % 7));
    d.setHours(10, 30, 0, 0);
    return d;
  }
  var NOW = demoMonday();

  var state = {
    id: CONFIGS[qs.get('s')] ? qs.get('s') : 'groupbuy',
    config: null, original: null, rows: [], tick: 0,
    mailSel: -1, notifySel: -1, reminders: [], sampleIdx: 0, report: null, view: 'key'
  };

  // ---------- 換店設定改名時，讓示範資料跟著改 ----------
  function renameMaps() {
    var m = { items: {}, options: {} };
    state.original.items.forEach(function (it, i) { if (state.config.items[i]) m.items[it.name] = state.config.items[i].name; });
    state.original.fields.forEach(function (f, fi) {
      var nf = state.config.fields[fi];
      if (f.options && nf && nf.options && f.options.length === nf.options.length) {
        m.options[f.key] = {};
        f.options.forEach(function (o, i) { m.options[f.key][o] = nf.options[i]; });
      }
    });
    return m;
  }
  function convValues(vals) {
    var v = clone(vals), maps = renameMaps();
    state.config.fields.forEach(function (f) {
      if (f.type === 'date' && /^\+\d+$/.test(String(v[f.key] || ''))) v[f.key] = FK.dayKey(FK.addDays(NOW, +v[f.key]));
      if (f.type === 'items' && v[f.key]) {
        var q = {};
        Object.keys(v[f.key]).forEach(function (k) { q[maps.items[k] || k] = v[f.key][k]; });
        v[f.key] = q;
      }
      if (f.type === 'item' && maps.items[v[f.key]]) v[f.key] = maps.items[v[f.key]];
      if (maps.options[f.key] && maps.options[f.key][v[f.key]]) v[f.key] = maps.options[f.key][v[f.key]];
    });
    return v;
  }
  function seedTime(ago) { var t = FK.addDays(NOW, -ago[0]); var p = ago[1].split(':'); t.setHours(+p[0], +p[1], 0, 0); return t; }

  // ---------- 資料 ----------
  function addEntry(e, forcedStatus, mail) {
    e.res = FK.evaluate(state.config, e, state.rows.slice());
    e.status = forcedStatus || e.res.status;
    e.mail = mail;
    e.reminded = '';
    state.rows.push(e);
    return e;
  }
  function buildRows() {
    state.rows = []; state.reminders = []; state.report = null; state.tick = 0;
    DEMO[state.id].seed.forEach(function (s) { addEntry({ time: seedTime(s.ago), values: convValues(s.values), seeded: true }, s.status, '已寄出'); });
    state.mailSel = state.notifySel = state.rows.length - 1;
  }

  // ---------- 情境切換 ----------
  function loadScenario(id, keepConfig) {
    state.id = id;
    if (!keepConfig) { state.original = clone(CONFIGS[id]); state.config = clone(CONFIGS[id]); }
    state.sampleIdx = 0;
    document.querySelectorAll('.scn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.s === id)); });
    buildRows();
    renderForm(); renderSheet(); renderMails(); renderReport(); renderKit();
    lightFlow(0);
    $('sampleHint').classList.remove('show');
    var u = new URL(location.href); u.searchParams.set('s', id); history.replaceState(null, '', u);
  }

  // ---------- 表單 ----------
  function itemLabel(it) {
    var t = it.name;
    if (it.minutes) t += '（約 ' + it.minutes + ' 分鐘）';
    if (typeof it.price === 'number') t += ' $' + FK.money(it.price);
    return t;
  }
  function fieldHTML(f) {
    var cfg = state.config, id = 'f_' + f.key;
    var req = f.required ? ' <span class="req">*</span>' : '';
    var ph = f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '';
    if (f.type === 'items') {
      var h = '<div class="fld"><span class="lbl">' + esc(f.label) + req + '</span><div class="qty-list">';
      cfg.items.forEach(function (it, i) {
        h += '<div class="qty-row"><span class="nm">' + esc(it.name) + '<span class="pr">$' + FK.money(it.price) + (it.limit ? '・每輪限量 ' + it.limit : '') + '</span></span>' +
          '<span class="stepper"><button type="button" data-step="-1" data-i="' + i + '" aria-label="' + esc(it.name) + ' 減一">−</button>' +
          '<output id="q_' + i + '">0</output>' +
          '<button type="button" data-step="1" data-i="' + i + '" aria-label="' + esc(it.name) + ' 加一">＋</button></span></div>';
      });
      return h + '</div><div class="hint">真的 Google 表單裡，每個品項是一題「數量」。</div></div>';
    }
    if (f.type === 'item' || f.type === 'select') {
      var opts = f.type === 'item' ? cfg.items.map(function (it) { return { v: it.name, t: itemLabel(it) }; }) : f.options.map(function (o) { return { v: o, t: o }; });
      return '<div class="fld"><label for="' + id + '">' + esc(f.label) + req + '</label><select id="' + id + '"><option value="">請選擇</option>' +
        opts.map(function (o) { return '<option value="' + esc(o.v) + '">' + esc(o.t) + '</option>'; }).join('') + '</select></div>';
    }
    if (f.type === 'radio') {
      return '<div class="fld"><span class="lbl">' + esc(f.label) + req + '</span><div class="radios">' +
        f.options.map(function (o, i) { return '<label><input type="radio" name="' + id + '" value="' + esc(o) + '"' + (i === f.options.length - 1 ? ' checked' : '') + '>' + esc(o) + '</label>'; }).join('') + '</div></div>';
    }
    if (f.type === 'textarea') return '<div class="fld"><label for="' + id + '">' + esc(f.label) + req + '</label><textarea id="' + id + '"' + ph + '></textarea></div>';
    if (f.type === 'date') return '<div class="fld"><label for="' + id + '">' + esc(f.label) + req + '</label><input type="date" id="' + id + '" min="' + FK.dayKey(NOW) + '"></div>';
    var type = f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text';
    return '<div class="fld"><label for="' + id + '">' + esc(f.label) + req + '</label><input type="' + type + '" id="' + id + '"' + ph + ' autocomplete="off"></div>';
  }
  function renderForm() {
    var cfg = state.config, sc = SCENARIOS[state.id];
    $('formTitle').textContent = cfg.shop.name + ' ' + sc.formTitle;
    $('formSub').textContent = sc.formSub;
    $('fields').innerHTML = cfg.fields.map(fieldHTML).join('');
    $('fields').querySelectorAll('[data-step]').forEach(function (b) {
      b.onclick = function () {
        var o = $('q_' + b.dataset.i);
        o.value = o.textContent = String(Math.max(0, Math.min(99, (+o.textContent || 0) + (+b.dataset.step))));
      };
    });
    resetForm();
  }
  function readForm() {
    var v = {};
    state.config.fields.forEach(function (f) {
      var id = 'f_' + f.key;
      if (f.type === 'items') { v[f.key] = {}; state.config.items.forEach(function (it, i) { var n = +$('q_' + i).textContent || 0; if (n) v[f.key][it.name] = n; }); }
      else if (f.type === 'radio') { var c = document.querySelector('input[name="' + id + '"]:checked'); v[f.key] = c ? c.value : ''; }
      else v[f.key] = ($(id).value || '').trim();
    });
    return v;
  }
  function fillForm(v) {
    state.config.fields.forEach(function (f) {
      var id = 'f_' + f.key;
      if (f.type === 'items') state.config.items.forEach(function (it, i) { var o = $('q_' + i); o.textContent = String((v[f.key] || {})[it.name] || 0); });
      else if (f.type === 'radio') document.querySelectorAll('input[name="' + id + '"]').forEach(function (r) { r.checked = r.value === v[f.key]; });
      else if ($(id)) $(id).value = v[f.key] || '';
    });
  }
  function resetForm() {
    var v = {};
    state.config.fields.forEach(function (f) { if (f.type === 'date') v[f.key] = FK.dayKey(FK.addDays(NOW, 2)); });
    fillForm(v);
    var r = state.config.fields.filter(function (f) { return f.type === 'radio'; });
    r.forEach(function (f) { var all = document.querySelectorAll('input[name="f_' + f.key + '"]'); if (all.length) all[all.length - 1].checked = true; });
    $('err').textContent = '';
  }
  function fillSample() {
    var list = DEMO[state.id].samples;
    var s = list[state.sampleIdx++ % list.length];
    fillForm(convValues(s.values));
    $('sampleHint').innerHTML = '<b>這筆會發生什麼：</b>' + esc(s.hint);
    $('sampleHint').classList.add('show');
    $('err').textContent = '';
    lightFlow(1);
  }
  function submit(ev) {
    if (ev) ev.preventDefault();
    var values = readForm();
    var miss = FK.validate(state.config, values);
    if (miss.length) { $('err').textContent = '還差：' + miss.join('、'); return null; }
    state.tick += 1;
    var t = new Date(NOW.getTime() + state.tick * 3 * 60000);
    state.rows.forEach(function (r) { r.fresh = false; });
    var e = addEntry({ time: t, values: values, fresh: true }, null, '已寄出（模擬）');
    state.mailSel = state.notifySel = state.rows.length - 1;
    state.report = null;
    renderSheet(); renderMails(); renderReport();
    showTab('sheet');
    $('sheetWrap').scrollTop = $('sheetWrap').scrollHeight;
    addDot('mail'); addDot('notify');
    lightFlow(4);
    var warn = e.res.flags.filter(function (f) { return f.level === 'warn'; }).map(function (f) { return f.label; });
    toast('試算表新增第 ' + (state.rows.length + 1) + ' 列：' + (warn.length ? warn.join('、') + ' → 「' + e.status + '」' : '「' + e.status + '」') + '，確認信和店家通知已產生');
    resetForm();
    $('sampleHint').classList.remove('show');
    if (window.matchMedia('(max-width: 900px)').matches) $('backCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return e;
  }

  // ---------- 流程條、分頁、提示 ----------
  function lightFlow(n) { document.querySelectorAll('.flow li').forEach(function (el) { el.classList.toggle('on', +el.dataset.s <= n); }); }
  function showTab(t) {
    document.querySelectorAll('.tab').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.t === t)); });
    document.querySelectorAll('.pane').forEach(function (p) { p.classList.toggle('active', p.id === 'p-' + t); });
    var dot = document.querySelector('.tab[data-t="' + t + '"] .dot'); if (dot) dot.remove();
  }
  function addDot(t) {
    var b = document.querySelector('.tab[data-t="' + t + '"]');
    if (b.getAttribute('aria-selected') !== 'true' && !b.querySelector('.dot')) b.insertAdjacentHTML('beforeend', '<span class="dot">1</span>');
  }
  var toastTimer;
  function toast(msg) {
    var el = $('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  // ---------- 試算表 ----------
  function summaryOf(r) {
    if (SCENARIOS[state.id].summary === 'items') return r.res.lines.map(function (ln) { return ln.name + '×' + ln.qty; }).join('、');
    var f = state.config.fields;
    var get = function (k) { return r.values[k] || ''; };
    var it = f.filter(function (x) { return x.type === 'item'; })[0];
    var dt = f.filter(function (x) { return x.type === 'date'; })[0];
    var sl = f.filter(function (x) { return x.key === 'slot'; })[0];
    return (it ? get(it.key) : '') + '｜' + (dt ? FK.fmtShortW(get(dt.key)) : '') + ' ' + (sl ? get(sl.key) : '');
  }
  function statusOptions(r) {
    var st = state.config.status || {};
    var opts = (st.options || [st.initial].concat(st.released || [])).slice();
    if (opts.indexOf(r.status) < 0) opts.unshift(r.status);
    return opts;
  }
  function payOptions() {
    var r = FK.findRule(state.config, 'payment');
    return r ? [r.empty, r.filled, r.paid].filter(Boolean) : [];
  }
  function autoCell(c, r, i) {
    var a = FK.autoValues(state.config, r.res, r.mail);
    switch (c.key) {
      case 'category': return '<td><span class="tag tg-cat">' + esc(a.category) + '</span></td>';
      case 'total': return '<td class="num">' + (a.total === '' ? '' : FK.money(a.total)) + '</td>';
      case 'pay': return '<td><select data-pay="' + i + '" aria-label="付款狀態">' + payOptions().map(function (o) { return '<option' + (o === r.res.pay ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></td>';
      case 'pickupDate': return '<td>' + esc(r.res.derived.pickupDate ? FK.fmtShortW(r.res.derived.pickupDate) : '') + '</td>';
      case 'flags': return '<td>' + r.res.flags.map(function (f) { return '<span class="tag ' + (f.level === 'warn' ? 'tg-warn' : 'tg-info') + '">' + esc(f.label) + '</span>'; }).join('') + '</td>';
      case 'status': return '<td><select data-status="' + i + '" aria-label="處理狀態">' + statusOptions(r).map(function (o) { return '<option' + (o === r.status ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></td>';
      case 'mail': return '<td>' + esc(r.mail) + '</td>';
      case 'reminder': return '<td>' + esc(r.reminded) + '</td>';
    }
    return '<td></td>';
  }
  function renderFresh() {
    var p = $('freshPanel'), i = state.rows.length - 1, r = state.rows[i];
    if (!r || r.seeded) { p.classList.remove('show'); p.innerHTML = ''; return; }
    var a = FK.autoValues(state.config, r.res, r.mail);
    var dd = function (c) {
      if (c.key === 'total') return a.total === '' ? '' : FK.money(a.total) + ' 元';
      if (c.key === 'flags') return a.flags || '（沒有要注意的）';
      if (c.key === 'reminder') return r.reminded || '（前一天晚上才寄）';
      return a[c.key];
    };
    p.innerHTML = '<h3>剛剛新增：第 ' + (i + 2) + ' 列・' + esc(r.values.name) + '（' + esc(summaryOf(r)) + '）</h3><dl>' +
      FK.autoColumns(state.config).map(function (c) { return '<dt>' + esc(c.label) + '</dt><dd>' + esc(dd(c)) + '</dd>'; }).join('') +
      '</dl><p class="x">這幾格都是程式自動填的，店家不用動手；完整的一列在下面試算表的最後一行。</p>';
    p.classList.add('show');
  }
  function renderSheet() {
    var cfg = state.config, full = state.view === 'full';
    var auto = FK.autoColumns(cfg);
    var h = '<thead><tr><th class="rn"></th>';
    if (full) {
      h += '<th>' + esc(cfg.sheet.timeColumn) + '</th>';
      cfg.fields.forEach(function (f) {
        if (f.type === 'items') cfg.items.forEach(function (it) { h += '<th>' + esc(it.name) + '</th>'; });
        else h += '<th>' + esc(f.label) + '</th>';
      });
    } else {
      h += '<th class="nm">姓名</th><th>' + (SCENARIOS[state.id].summary === 'items' ? '訂購內容' : '服務｜日期 時段') + '</th>';
    }
    auto.forEach(function (c) { h += '<th class="auto">' + esc(c.label) + '</th>'; });
    h += '</tr></thead><tbody>';
    state.rows.forEach(function (r, i) {
      var warn = r.res.flags.some(function (f) { return f.level === 'warn'; });
      h += '<tr class="' + (warn ? 'warn ' : '') + (r.fresh ? 'fresh' : '') + '"><td class="rn">' + (i + 2) + '</td>';
      if (full) {
        h += '<td>' + FK.fmtDateTime(r.time) + '</td>';
        cfg.fields.forEach(function (f) {
          if (f.type === 'items') cfg.items.forEach(function (it) { var q = (r.values[f.key] || {})[it.name]; h += '<td class="num">' + (q ? q : '') + '</td>'; });
          else if (f.type === 'date') h += '<td>' + FK.fmtDate(r.values[f.key]) + '</td>';
          else h += '<td>' + esc(r.values[f.key]) + '</td>';
        });
      } else {
        h += '<td class="nm"><b>' + esc(r.values.name) + '</b></td><td class="wrap">' + esc(summaryOf(r)) + '</td>';
      }
      auto.forEach(function (c) { h += autoCell(c, r, i); });
      h += '</tr>';
    });
    $('sheet').innerHTML = h + '</tbody>';
    renderFresh();
    $('sheetName').textContent = cfg.sheet.name;
    $('countInfo').textContent = '共 ' + state.rows.length + ' 筆';
    $('viewToggle').textContent = full ? '只看重點欄位' : '看完整試算表欄位';
    $('sheet').querySelectorAll('[data-status]').forEach(function (s) {
      s.onchange = function () {
        var r = state.rows[+s.dataset.status]; r.status = s.value; state.report = null; renderReport();
        toast(FK.isReleased(state.config, s.value) ? '改成「' + s.value + '」：名額／限量會釋出，之後的新單照新的名額算' : '狀態改成「' + s.value + '」');
      };
    });
    $('sheet').querySelectorAll('[data-pay]').forEach(function (s) {
      s.onchange = function () { state.rows[+s.dataset.pay].res.pay = s.value; state.report = null; renderReport(); toast('付款改成「' + s.value + '」'); };
    });
  }

  // ---------- 信件 ----------
  function mailHTML(m, when, from) {
    if (!m) return '<div class="empty">這張單沒有這封信。</div>';
    return '<div class="mail"><div class="mail-head"><div class="subj">' + esc(m.subject) + '</div>' +
      '<div><span>寄件者</span>' + esc(from) + '</div><div><span>收件者</span>' + esc(m.to || '（沒填信箱，不寄）') + '</div>' +
      '<div><span>時間</span>' + esc(when) + '</div></div><div class="mail-body">' + esc(m.body) + '</div></div>';
  }
  function renderMails() {
    var cfg = state.config;
    var listFor = function (sel, includeReminders) {
      var h = '';
      if (includeReminders) state.reminders.forEach(function (rm, j) { h += '<button data-rm="' + j + '" class="' + (sel === 'rm' + j ? 'sel' : '') + '">提醒｜' + esc(rm.row.values.name) + '</button>'; });
      for (var i = state.rows.length - 1; i >= 0 && i >= state.rows.length - 14; i--) {
        var r = state.rows[i];
        h += '<button data-i="' + i + '" class="' + (sel === i ? 'sel' : '') + '">' + esc(r.values.name) + (!r.seeded ? '（新）' : '') + '</button>';
      }
      return h;
    };
    $('mailList').innerHTML = listFor(state.mailSel, true);
    $('notifyList').innerHTML = listFor(state.notifySel, false);
    var from = cfg.shop.name + ' <' + cfg.shop.email + '>';
    if (typeof state.mailSel === 'string') {
      var rm = state.reminders[+state.mailSel.slice(2)];
      $('mailView').innerHTML = mailHTML(rm.mail, rm.when, from);
    } else {
      var r = state.rows[state.mailSel];
      $('mailView').innerHTML = r ? mailHTML(FK.buildMails(cfg, r, r.res).customer, FK.fmtDateTime(r.time), from) : '';
    }
    var n = state.rows[state.notifySel];
    $('notifyView').innerHTML = n ? mailHTML(FK.buildMails(cfg, n, n.res).shop, FK.fmtDateTime(n.time), '自動通知 <' + cfg.shop.email + '>') : '';
    $('mailList').querySelectorAll('button').forEach(function (b) {
      b.onclick = function () { state.mailSel = b.dataset.rm != null ? 'rm' + b.dataset.rm : +b.dataset.i; renderMails(); };
    });
    $('notifyList').querySelectorAll('button').forEach(function (b) { b.onclick = function () { state.notifySel = +b.dataset.i; renderMails(); }; });
  }

  // ---------- 報表與提醒 ----------
  function scheduleText() {
    var sc = state.config.report.schedule;
    return sc ? '每' + WEEK_FULL[sc.weekday] + ' ' + sc.hour + ':00 後自動寄給店家' : '按選單隨時產生';
  }
  function renderReport() {
    var cfg = state.config;
    $('reportBtn').textContent = '模擬：產生' + (cfg.sheet.reportName || '報表');
    $('reportWhen').textContent = '實際：' + scheduleText() + '，也會寫進試算表「' + (cfg.sheet.reportName || '報表') + '」分頁。';
    $('remindBtn').style.display = cfg.reminder ? '' : 'none';
    if (cfg.reminder) $('remindBtn').textContent = '模擬：寄明天的提醒信（實際每天 ' + cfg.reminder.hour + ':00）';
    if (!state.report) { $('reportView').innerHTML = '<div class="empty">按上面的按鈕，看店家會收到什麼。</div>'; return; }
    var rep = state.report;
    var h = '<div class="mail"><div class="mail-head"><div class="subj">' + esc(rep.subject) + '</div><div><span>收件者</span>' + esc(cfg.shop.email) + '</div><div><span>時間</span>' + esc(rep.generatedAt) + '（模擬）</div></div><div class="mail-body" style="white-space:normal">';
    h += '<div class="kpis">' + rep.kpis.map(function (k) { return '<div class="kpi' + (k.warn && +String(k.value).replace(/,/g, '') > 0 ? ' warn' : '') + '"><div class="v">' + esc(k.value) + '</div><div class="l">' + esc(k.label) + '</div></div>'; }).join('') + '</div>';
    rep.sections.forEach(function (s) {
      h += '<div class="rsec"><h4>' + esc(s.title) + '</h4>';
      if (s.kind === 'bars') {
        if (!s.rows.length) h += '<p class="report-note">' + esc(s.empty) + '</p>';
        var max = Math.max.apply(null, s.rows.map(function (r) { return Math.max(r.value, r.max || 0); }).concat([1]));
        h += '<div class="bars">' + s.rows.map(function (r) {
          return '<div class="bar"><span>' + esc(r.label) + '</span><div class="track"><div class="fill" style="width:' + (r.value / max * 100) + '%"></div>' +
            (r.max ? '<div class="cap" style="left:calc(' + (r.max / max * 100) + '% - 1px)" title="限量 ' + r.max + '"></div>' : '') + '</div><span>' + r.value + esc(r.unit) + (r.max ? '/' + r.max : '') + '</span></div>';
        }).join('') + '</div>';
      } else if (s.kind === 'groups') {
        if (!s.groups.length) h += '<p class="report-note">' + esc(s.empty) + '</p>';
        s.groups.forEach(function (g) { h += '<div class="grp"><b>' + esc(g.title) + '</b><ul>' + g.rows.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; });
      } else {
        h += s.rows.length ? '<ul class="rlist">' + s.rows.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="report-note">' + esc(s.empty) + '</p>';
      }
      h += '</div>';
    });
    h += '<p class="report-note">圖表上的紅線＝限量。這份內容也會寫進試算表的「' + esc(cfg.sheet.reportName) + '」分頁。</p></div></div>';
    $('reportView').innerHTML = h;
  }
  function runReport() {
    state.report = FK.buildReport(state.config, state.rows, new Date(NOW.getTime() + (state.tick + 1) * 3 * 60000));
    renderReport(); showTab('report'); lightFlow(5);
    toast('報表已產生（模擬）：實際是' + scheduleText());
  }
  function runReminders() {
    var cfg = state.config;
    var due = FK.dueReminders(cfg, state.rows, NOW);
    var when = FK.fmtDate(NOW) + ' ' + pad(cfg.reminder.hour) + ':00（模擬）';
    state.reminders = due.map(function (r) { r.reminded = '已提醒（模擬）'; return { row: r, when: when, mail: FK.buildReminder(cfg, r, r.res) }; });
    renderSheet();
    if (!due.length) { toast('明天沒有要提醒的預約'); return; }
    state.mailSel = 'rm0';
    renderMails(); showTab('mail'); lightFlow(5);
    toast('寄出 ' + due.length + ' 封提醒信（模擬），試算表「' + FK.autoColumns(cfg).filter(function (c) { return c.key === 'reminder'; })[0].label + '」欄已標記');
  }

  // ---------- 換店設定 ----------
  function weekdaySelect(id, val) {
    return '<select id="' + id + '">' + WEEK_FULL.map(function (w, i) { return '<option value="' + i + '"' + (i === val ? ' selected' : '') + '>' + w + '</option>'; }).join('') + '</select>';
  }
  function renderKit() {
    var cfg = state.config, id = state.id, isGB = id === 'groupbuy';
    var h = '<p class="sub" style="font-size:14px">換一家店，只要改<b>一個設定檔</b>。下面改完按「套用」，左邊的表單和整個後台會用新設定重跑一次。</p>';
    h += '<div class="kit-files">' +
      '<div class="kit-file"><code>formkit-core.js</code><br>核心計算：分類、名額、限量、信件、報表。<b>換店不用動。</b></div>' +
      '<div class="kit-file hot"><code>configs/' + id + '.js</code><br>這家店的設定：店名、品項、時段、規則、信件文字。<b>換店改這裡。</b> <a href="configs/' + id + '.js" target="_blank" rel="noopener">看原始檔</a></div>' +
      '<div class="kit-file"><code>apps-script/Main.gs</code><br>接 Google 試算表、寄信、排程。<b>換店不用動。</b> <a href="apps-script/README.txt" target="_blank" rel="noopener">安裝說明</a></div></div>';
    h += '<h3 class="k">店家</h3><div class="cfg-row"><label for="k_name">店名</label><input id="k_name" value="' + esc(cfg.shop.name) + '"></div>';
    h += '<h3 class="k">' + (isGB ? '品項（名稱、價格、每輪限量）' : '服務項目（名稱、價格、分鐘）') + '</h3><table class="cfg-table"><thead><tr><th>名稱</th><th>價格</th><th>' + (isGB ? '限量' : '分鐘') + '</th></tr></thead><tbody>';
    cfg.items.forEach(function (it, i) {
      h += '<tr><td><input data-k="name" data-i="' + i + '" value="' + esc(it.name) + '" aria-label="名稱"></td><td><input class="n" type="number" min="0" data-k="price" data-i="' + i + '" value="' + it.price + '" aria-label="價格"></td>' +
        '<td><input class="n" type="number" min="0" data-k="' + (isGB ? 'limit' : 'minutes') + '" data-i="' + i + '" value="' + (isGB ? (it.limit || '') : it.minutes) + '" placeholder="不限" aria-label="' + (isGB ? '限量' : '分鐘') + '"></td></tr>';
    });
    h += '</tbody></table>';
    if (isGB) {
      var wr = FK.findRule(cfg, 'weeklyRound');
      var pt = cfg.fields.filter(function (f) { return f.key === 'point'; })[0];
      h += '<h3 class="k">截單與取貨</h3>' +
        '<div class="cfg-row"><label for="k_cw">每週截單</label><div style="display:flex;gap:6px">' + weekdaySelect('k_cw', wr.cutoffWeekday) + '<input id="k_ct" type="time" value="' + esc(wr.cutoffTime) + '"></div></div>' +
        '<div class="cfg-row"><label for="k_pw">取貨日</label>' + weekdaySelect('k_pw', wr.pickupWeekday) + '</div>' +
        '<div class="cfg-row"><label for="k_pts">取貨點（用逗號分開）</label><input id="k_pts" value="' + esc(pt.options.join('，')) + '"></div>';
    } else {
      var cap = FK.findRule(cfg, 'capacity'), cd = FK.findRule(cfg, 'closedDay');
      var sl = cfg.fields.filter(function (f) { return f.key === 'slot'; })[0];
      h += '<h3 class="k">時段與名額</h3>' +
        '<div class="cfg-row"><label for="k_slots">時段（用逗號分開）</label><input id="k_slots" value="' + esc(sl.options.join('，')) + '"></div>' +
        '<div class="cfg-row"><label for="k_cap">每個時段幾位</label><input id="k_cap" type="number" min="1" max="20" value="' + cap.perSlot + '"></div>' +
        '<div class="cfg-row"><span>公休日</span><div class="days">' + WEEK_FULL.map(function (w, i) { return '<label><input type="checkbox" data-day="' + i + '"' + (cd.weekdays.indexOf(i) >= 0 ? ' checked' : '') + '>' + w + '</label>'; }).join('') + '</div></div>';
    }
    h += '<div class="btns"><button type="button" class="btn primary" id="k_apply">套用到示範</button><button type="button" class="btn" id="k_reset">還原</button><button type="button" class="btn" id="k_dl">下載這份設定</button></div>';
    h += '<div class="diff" id="k_diff">' + esc(diffText()) + '</div>';
    h += '<p class="report-note">信件文字、規則細節、報表內容也在同一個設定檔，打開「看原始檔」就看得到，每一段都有中文註解。下載的設定是沒有註解的精簡版，正式用之前還要對過表單題目名稱。</p>';
    $('kitView').innerHTML = h;
    $('k_apply').onclick = applyKit;
    $('k_reset').onclick = function () { loadScenario(state.id); showTab('kit'); toast('已還原成原本的示範店設定'); };
    $('k_dl').onclick = downloadConfig;
  }
  function splitList(s) { return String(s).split(/[，,、]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function applyKit() {
    var draft = clone(state.config), isGB = state.id === 'groupbuy';
    draft.shop.name = $('k_name').value.trim() || draft.shop.name;
    var bad = '';
    document.querySelectorAll('#kitView [data-i]').forEach(function (inp) {
      var it = draft.items[+inp.dataset.i], k = inp.dataset.k, v = inp.value.trim();
      if (k === 'name') { if (!v) bad = '品項名稱不能空白'; it.name = v; }
      else if (k === 'limit') { if (v) it.limit = Math.max(1, +v); else delete it.limit; }
      else it[k] = Math.max(0, +v || 0);
    });
    var names = draft.items.map(function (it) { return it.name; });
    if (names.some(function (n, i) { return names.indexOf(n) !== i; })) bad = '品項名稱不能重複';
    if (isGB) {
      var wr = FK.findRule(draft, 'weeklyRound');
      wr.cutoffWeekday = +$('k_cw').value; wr.cutoffTime = $('k_ct').value || '22:00'; wr.pickupWeekday = +$('k_pw').value;
      var pts = splitList($('k_pts').value); if (!pts.length) bad = '至少要有一個取貨點';
      draft.fields.filter(function (f) { return f.key === 'point'; })[0].options = pts;
      draft.report.schedule.weekday = wr.cutoffWeekday;
    } else {
      var slots = splitList($('k_slots').value); if (!slots.length) bad = '至少要有一個時段';
      draft.fields.filter(function (f) { return f.key === 'slot'; })[0].options = slots;
      FK.findRule(draft, 'capacity').perSlot = Math.max(1, +$('k_cap').value || 1);
      var days = []; document.querySelectorAll('#kitView [data-day]').forEach(function (c) { if (c.checked) days.push(+c.dataset.day); });
      FK.findRule(draft, 'closedDay').weekdays = days;
    }
    if (bad) { toast(bad); return; }
    state.config = draft;
    loadScenario(state.id, true);
    showTab('kit');
    toast('已套用：表單、試算表、信件、報表都改用新設定（示範資料重新跑一次）');
  }
  function diffText() {
    var a = state.original, b = state.config, out = [];
    if (a.shop.name !== b.shop.name) out.push('店名：' + a.shop.name + ' → ' + b.shop.name);
    a.items.forEach(function (it, i) {
      var n = b.items[i];
      ['name', 'price', 'limit', 'minutes'].forEach(function (k) { if ((it[k] || '') !== (n[k] || '')) out.push('品項 ' + (i + 1) + ' ' + { name: '名稱', price: '價格', limit: '限量', minutes: '分鐘' }[k] + '：' + (it[k] || '不限') + ' → ' + (n[k] || '不限')); });
    });
    a.rules.forEach(function (r, i) { if (JSON.stringify(r) !== JSON.stringify(b.rules[i])) out.push('規則「' + (r.label || r.type) + '」有改'); });
    a.fields.forEach(function (f, i) { if (f.options && JSON.stringify(f.options) !== JSON.stringify(b.fields[i].options)) out.push(f.label + '選項：' + f.options.join('、') + ' → ' + b.fields[i].options.join('、')); });
    return out.length ? '和原本的示範店比，改了：\n' + out.join('\n') : '目前是原本的示範店設定。試著把店名或品項改成你的店，再按「套用」。';
  }
  function downloadConfig() {
    var cfg = state.config;
    var text = '// ' + cfg.shop.name + '｜' + cfg.scenario + ' 設定（由示範頁「換店設定」產生的精簡版，沒有註解）\n' +
      '// 正式使用前：對過 Google 表單題目名稱、改成店家自己的信箱、看過信件文字。\n' +
      'var FORMKIT_CONFIGS = FORMKIT_CONFIGS || {};\n\nFORMKIT_CONFIGS.' + cfg.id + ' = ' + JSON.stringify(cfg, null, 2) + ';\n';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/javascript;charset=utf-8' }));
    a.download = cfg.id + '-config.js';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  // ---------- 啟動 ----------
  document.querySelectorAll('.scn').forEach(function (b) { b.onclick = function () { loadScenario(b.dataset.s); showTab('sheet'); }; });
  document.querySelectorAll('.tab').forEach(function (b) { b.onclick = function () { showTab(b.dataset.t); }; });
  $('fill').onclick = fillSample;
  $('f').onsubmit = submit;
  $('reportBtn').onclick = runReport;
  $('remindBtn').onclick = runReminders;
  $('viewToggle').onclick = function () { state.view = state.view === 'full' ? 'key' : 'full'; renderSheet(); };
  $('clock').textContent = '示範時間固定在這週一 ' + FK.fmtDateW(NOW) + ' 10:30，截單、取貨日、預約日期都照這個時間算。';

  loadScenario(state.id);

  // 網址參數：?auto=2 先自動送出兩筆範例、?tab=mail 打開指定分頁（截圖和分享特定畫面用）
  var auto = Math.min(4, +qs.get('auto') || 0);
  for (var i = 0; i < auto; i++) { fillSample(); submit(); }
  if (auto) { state.rows.forEach(function (r) { r.fresh = false; }); renderSheet(); $('toast').classList.remove('show'); }
  if (qs.get('tab') === 'report') runReport();
  else if (qs.get('tab') === 'remind' && state.config.reminder) runReminders();
  else if (qs.get('tab')) showTab(qs.get('tab'));
  if (auto) { $('toast').classList.remove('show'); if (qs.get('tab')) window.scrollTo(0, 0); }

  window.__formkitDemo = state;   // 給自動測試讀狀態用
})();
