/**
 * 店家設定｜團購接單 —— 午後小烤箱（虛構店家，所有資料都是假的）
 * ------------------------------------------------------------
 * 換一家店：複製這個檔案、改內容就好，核心程式 formkit-core.js 不用動。
 * 標「★」的地方是換店最常改的。
 *
 * 和 Google 表單對應的規則（很重要）：
 *   - fields 每一題的 label ＝ Google 表單的題目名稱，要「一字不差」
 *   - type: 'items' 的那一題，在 Google 表單是「每個品項各一題」，題目＝品項 name，答案填數量
 *   - 星期用數字：0＝週日、1＝週一、2＝週二、3＝週三、4＝週四、5＝週五、6＝週六
 */
var FORMKIT_CONFIGS = FORMKIT_CONFIGS || {};

FORMKIT_CONFIGS.groupbuy = {
  id: 'groupbuy',
  scenario: '團購接單',

  // ★ 店名、收通知的信箱（示範用 example.com 假信箱）
  shop: { name: '午後小烤箱', email: 'shop@example.com', intro: '手作甜點・每週社區團購' },

  // 試算表分頁名稱：表單回覆的分頁、報表寫在哪一頁
  sheet: { name: '團購訂單', timeColumn: '時間戳記', reportName: '備貨表' },

  // true＝只寫執行紀錄、不真的寄信。用 3 筆測試資料驗收完，再改成 false
  run: { testMode: true },

  // ★ 品項、價格、分類、每輪限量（limit 不寫＝不限量）
  items: [
    { name: '6 吋草莓戚風', price: 520, category: '蛋糕', limit: 20 },
    { name: '巴斯克乳酪蛋糕', price: 480, category: '蛋糕', limit: 15 },
    { name: '檸檬塔（6 入）', price: 360, category: '塔派' },
    { name: '綜合手工餅乾禮盒', price: 350, category: '禮盒' },
    { name: '費南雪（10 入）', price: 400, category: '禮盒' }
  ],

  // ★ 表單題目（順序＝表單上的順序）
  fields: [
    { key: 'name', label: '姓名', type: 'text', required: true, placeholder: '例：林小姐' },
    { key: 'email', label: '電子郵件', type: 'email', required: true, placeholder: 'name@example.com' },
    { key: 'phone', label: '手機', type: 'tel', placeholder: '0900-000-000' },
    { key: 'items', label: '訂購數量', type: 'items', required: true },
    { key: 'point', label: '取貨點', type: 'select', required: true,
      options: ['門市自取', '河堤社區管理室', '學府路口（上午 9–11 點）'] },
    { key: 'paycode', label: '匯款後五碼', type: 'text', digits: 5, placeholder: '匯款後再填也可以' },
    { key: 'note', label: '備註', type: 'textarea', placeholder: '例：要附提袋、過敏原、需要收據…' }
  ],

  // ★ 自動規則
  rules: [
    // 每週三 22:00 截單，週六取貨；之後下的單自動排到下週六
    { type: 'weeklyRound', cutoffWeekday: 3, cutoffTime: '22:00', pickupWeekday: 6 },
    // 品項有 limit 的，這一輪加起來超過就改成「候補」
    { type: 'limit', label: '超過限量', status: '候補',
      customerNote: '提醒：{detail}，這張單先排「候補」，有人取消會優先通知你。',
      shopNote: '超過限量：{detail}' },
    // 有填匯款後五碼＝待對帳；沒填＝未付款
    { type: 'payment', field: 'paycode', filled: '待對帳', empty: '未付款', paid: '已入帳' },
    // 備註有這些字就提醒店家看
    { type: 'keywords', fields: ['note'], keywords: ['過敏', '堅果', '提袋', '收據', '少糖'], label: '備註要看',
      shopNote: '備註提到：{detail}' }
  ],

  // 處理狀態：新單先填 initial；options 是試算表下拉選單；released 裡的狀態不佔限量（改成「已取消」就釋出）
  status: { initial: '已接單', options: ['已接單', '已取貨', '候補', '已取消'], released: ['已取消', '候補'] },

  // ★ 信件文字：{大括號} 會換成實際內容，可用的變數見 README
  mail: {
    customerTo: 'email',
    customer: {
      subject: '【{shop}】訂單確認｜{pickupDate} 取貨',
      body: '{name} 你好：\n\n謝謝訂購！這次的訂單如下：\n\n{lines}\n合計：{total} 元\n\n取貨：{pickupDate}・{point}\n付款狀態：{pay}\n匯款帳號（示範用假帳號）：000-0000-0000-000，匯款後回信告訴我們後五碼就好。\n\n{customerNotes}\n\n每週三晚上 10 點截單，週六取貨；截單後下的單會排到下一週。\n要改數量直接回覆這封信。\n\n{shop}\n（這是系統自動寄出的確認信）'
    },
    shop: {
      subject: '{flagPrefix}新訂單：{name}／{total} 元／{pickupDate}',
      body: '有一筆新訂單：\n\n姓名：{name}\n手機：{phone}\n取貨：{pickupDate}・{point}\n付款：{pay}（後五碼：{paycode}）\n\n{lines}\n合計：{total} 元\n\n備註：{note}\n\n{shopNotes}\n\n試算表「團購訂單」分頁已自動記好；對完帳把「付款」改成「已入帳」。'
    }
  },

  // ★ 報表：每週三截單後自動整理「這週六要做多少、誰在哪裡取、誰還沒付」
  report: {
    title: '{shop} 備貨表｜{range}',
    subject: '【備貨表】{shop} {range}',
    range: { type: 'nextRound' },
    schedule: { weekday: 3, hour: 23 },   // 週三 23:00–24:00 之間自動寄（截單後）
    kpis: [
      { type: 'count', label: '訂單（張）' },
      { type: 'sum', label: '金額合計（元）' },
      { type: 'match', label: '還沒付款', when: { pay: '未付款' }, warn: true },
      { type: 'match', label: '候補', when: { status: '候補' }, warn: true }
    ],
    sections: [
      { type: 'byItem', title: '要準備的數量', unit: ' 份' },
      { type: 'groupBy', field: 'point', title: '各取貨點名單', line: '{name}｜{linesShort}｜{total} 元｜{pay}' },
      { type: 'list', title: '還沒付款（記得提醒）', when: { pay: '未付款' }, line: '{name}｜{phone}｜{total} 元', empty: '（全部都付了）' },
      { type: 'list', title: '候補名單', when: { status: '候補' }, line: '{name}｜{linesShort}', empty: '（沒有候補）' }
    ]
  }
};
