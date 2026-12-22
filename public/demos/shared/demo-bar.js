/**
 * 三個示範作品共用的頂端說明列：「這是示範」＋回服務頁＋詢問這個套餐
 * 用法：<script src="../shared/demo-bar.js" data-pkg="A" data-name="表單與試算表自動化" defer></script>
 * 連結都指回部落格的 /services，聯絡信箱只寫在部落格的 lib/site.ts 一個地方。
 */
(function () {
  var me = document.currentScript || document.querySelector('script[data-pkg]');
  var pkg = (me && me.getAttribute('data-pkg')) || '';
  var name = (me && me.getAttribute('data-name')) || '';
  var note = (me && me.getAttribute('data-note')) || '示範作品・虛構店家・資料全是假的';
  var css =
    '.jdb{position:sticky;top:0;z-index:50;background:#2D3A31;color:#F9F8F4;font:14px/1.5 system-ui,-apple-system,"PingFang TC","Microsoft JhengHei","Noto Sans TC",sans-serif}' +
    '.jdb-in{max-width:1240px;margin:0 auto;padding:7px 14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}' +
    '.jdb a{color:#F9F8F4;text-decoration:none;border-radius:999px;padding:5px 12px;white-space:nowrap}' +
    '.jdb a:focus-visible{outline:3px solid #E7B9A8;outline-offset:2px}' +
    '.jdb-back{border:1px solid rgba(249,248,244,.35)}' +
    '.jdb-back:hover{background:rgba(249,248,244,.12)}' +
    '.jdb-note{flex:1;min-width:150px;color:#D5DCCF;font-size:13px}' +
    '.jdb-note b{color:#F9F8F4;font-weight:700}' +
    '.jdb-cta{background:#C27B66;font-weight:700}' +
    '.jdb-cta:hover{background:#A9604B}' +
    '@media (max-width:560px){.jdb-in{gap:6px;padding:6px 10px}.jdb-note{order:3;flex-basis:100%;font-size:12.5px}.jdb a{padding:4px 10px;font-size:13.5px}}';
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  var bar = document.createElement('div');
  bar.className = 'jdb';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '示範作品說明');
  bar.innerHTML =
    '<div class="jdb-in">' +
    '<a class="jdb-back" href="/services' + (pkg ? '#pkg-' + pkg.toLowerCase() : '') + '">← 接案服務</a>' +
    '<span class="jdb-note">' + (pkg ? '<b>' + pkg + '｜' + name + '</b>　' : '') + note + '</span>' +
    '<a class="jdb-cta" href="/services' + (pkg ? '?pkg=' + pkg : '') + '#inquiry">我也想要這個</a>' +
    '</div>';
  document.body.insertBefore(bar, document.body.firstChild);
})();
