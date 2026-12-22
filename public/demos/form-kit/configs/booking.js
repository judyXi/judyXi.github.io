/**
 * 店家設定｜美甲預約 —— 初晴美甲工作室（虛構店家，所有資料都是假的）
 * ------------------------------------------------------------
 * 和「團購接單」用同一份核心程式 formkit-core.js，差別全部寫在這個檔案。
 * 換成髮廊、睫毛、瑜伽或手作課程，也是改這裡：服務項目、時段、名額、公休日、信件文字。
 * 標「★」的地方是換店最常改的。
 *
 * 和 Google 表單對應的規則：
 *   - fields 每一題的 label ＝ Google 表單的題目名稱，要「一字不差」
 *   - 「服務項目」的選項文字要用 items 的 name 開頭（後面可以加時間、價格說明）
 *   - 星期用數字：0＝週日、1＝週一 … 6＝週六
 */
var FORMKIT_CONFIGS = FORMKIT_CONFIGS || {};

FORMKIT_CONFIGS.booking = {
  id: 'booking',
  scenario: '美甲預約',

  // ★ 店名、收通知的信箱（示範用 example.com 假信箱）
  shop: { name: '初晴美甲工作室', email: 'nail@example.com', intro: '一對一美甲・預約制' },

  sheet: { name: '預約單', timeColumn: '時間戳記', reportName: '預約週報' },

  // true＝只寫執行紀錄、不真的寄信。用 3 筆測試資料驗收完，再改成 false
  run: { testMode: true },

  // ★ 服務項目、價格、分類、大約幾分鐘
  items: [
    { name: '單色凝膠', price: 900, category: '手部', minutes: 90 },
    { name: '法式／漸層凝膠', price: 1200, category: '手部', minutes: 120 },
    { name: '足部凝膠', price: 1100, category: '足部', minutes: 90 },
    { name: '手部保養', price: 600, category: '保養', minutes: 60 },
    { name: '卸甲＋基礎保養', price: 500, category: '保養', minutes: 60 }
  ],

  // ★ 表單題目
  fields: [
    { key: 'name', label: '姓名', type: 'text', required: true, placeholder: '例：林小姐' },
    { key: 'email', label: '電子郵件', type: 'email', required: true, placeholder: 'name@example.com' },
    { key: 'phone', label: '手機', type: 'tel', required: true, placeholder: '0900-000-000' },
    { key: 'service', label: '服務項目', type: 'item', required: true },
    { key: 'date', label: '預約日期', type: 'date', required: true },
    { key: 'slot', label: '時段', type: 'select', required: true, options: ['10:30', '13:00', '15:30', '18:00'] },
    { key: 'first', label: '第一次來嗎', type: 'radio', options: ['是', '不是'] },
    { key: 'note', label: '備註', type: 'textarea', placeholder: '例：指甲容易斷、想做的款式…' }
  ],

  // ★ 自動規則（由上往下判斷；第一個有「status」的標記決定處理狀態）
  rules: [
    { type: 'pastDate', field: 'date', label: '日期已過', status: '需改期',
      customerNote: '你選的日期已經過了，我們會再跟你約時間。' },
    // 每週一公休
    { type: 'closedDay', field: 'date', weekdays: [1], label: '公休日', status: '需改期',
      customerNote: '你選的 {date} 是公休日，我們會在 1 個工作天內跟你另約時間。',
      shopNote: '客人選到公休日（週{weekday}），請聯絡改期。' },
    // 同一時段最多 2 位（2 位美甲師）
    { type: 'capacity', dateField: 'date', slotField: 'slot', perSlot: 2, label: '時段已滿', status: '需改期',
      customerNote: '這個時段剛好額滿了，我們會在 1 個工作天內跟你另約時間。',
      shopNote: '{date} {slot} 已經有 {used} 位，請聯絡客人改期。' },
    // 明天以內的預約，提醒店家準備
    { type: 'soon', field: 'date', withinDays: 1, label: '今明兩天', shopNote: '預約就在{when}，記得確認材料。' },
    { type: 'equals', field: 'first', value: '是', label: '新客', shopNote: '新客：多留 10 分鐘溝通款式與指甲狀況。' },
    { type: 'keywords', fields: ['note'], keywords: ['斷', '過敏', '懷孕', '受傷', '指定'], label: '備註要看',
      shopNote: '備註提到：{detail}' }
  ],

  // 處理狀態：options 是試算表下拉選單；released 裡的狀態不佔時段名額（改成「已取消」就會釋出名額）
  status: { initial: '已預約', options: ['已預約', '已完成', '需改期', '已取消'], released: ['已取消', '需改期'] },

  // ★ 信件文字
  mail: {
    customerTo: 'email',
    customer: {
      subject: '【{shop}】收到你的預約｜{date} {slot}',
      body: '{name} 你好：\n\n收到你的預約了，內容如下：\n\n服務：{service}（約 {minutes} 分鐘，{total} 元）\n日期：{date} {slot}\n狀態：{status}\n\n{customerNotes}\n\n前一天晚上會再寄一封提醒信。要改期或取消，直接回覆這封信就可以。\n\n{shop}\n（這是系統自動寄出的確認信）'
    },
    shop: {
      subject: '{flagPrefix}新預約：{date} {slot}｜{name}／{service}',
      body: '有一筆新預約：\n\n姓名：{name}\n手機：{phone}\n服務：{service}（{total} 元）\n日期：{date} {slot}\n第一次來：{first}\n備註：{note}\n\n{shopNotes}\n\n試算表「預約單」分頁已自動記好；客人取消就把「處理狀態」改成「已取消」，名額會自動釋出。'
    }
  },

  // ★ 前一天提醒信：每天晚上 8 點，寄給「明天」有預約的客人
  reminder: {
    daysBefore: 1,
    hour: 20,
    dateField: 'date',
    subject: '【{shop}】明天見！{date} {slot}',
    body: '{name} 你好：\n\n提醒你明天的預約：\n\n服務：{service}\n時間：{date} {slot}\n\n如果臨時不能來，請直接回覆這封信，我們好把時段留給其他客人。\n\n{shop}'
  },

  // ★ 報表：每週一早上整理「接下來 7 天」的預約
  report: {
    title: '{shop} 預約週報｜{range}',
    subject: '【預約週報】{shop} {range}',
    range: { type: 'nextDays', field: 'date', days: 7 },
    schedule: { weekday: 1, hour: 8 },   // 週一 8:00–9:00 之間自動寄
    kpis: [
      { type: 'count', label: '預約（位）' },
      { type: 'sum', label: '預估營業額（元）' },
      { type: 'match', label: '新客', when: { flag: '新客' } },
      { type: 'match', label: '需要改期', when: { status: '需改期' }, scope: 'all', warn: true }
    ],
    sections: [
      { type: 'schedule', title: '接下來 7 天的預約表', dateField: 'date', slotField: 'slot', line: '{slot}　{name}｜{service}{flagTail}' },
      { type: 'byItem', title: '各服務項目', unit: ' 位' },
      { type: 'list', title: '需要聯絡改期（不限日期）', when: { status: '需改期' }, scope: 'all', line: '{name}｜{phone}｜原本選 {date} {slot}｜{flagLabels}', empty: '（沒有）' }
    ]
  }
};
