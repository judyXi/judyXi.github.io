/**
 * 驗證用設定｜三筆測試 —— 午後小烤箱（虛構店家，資料都是假的）
 * ------------------------------------------------------------
 * 只給「放進真 Google 帳號跑三筆」用，和 apps-script/TestKit.gs 一對。
 * 從 groupbuy.js 縮小來的：品項剩 3 樣、草莓戚風限量改成 3，三筆就能看到「超過限量」。
 * 這裡的品名、價格、限量改了，TestKit.gs 的答案就會對不上，所以不要改。
 */
var FORMKIT_CONFIGS = FORMKIT_CONFIGS || {};

FORMKIT_CONFIGS.verify3 = {
  id: 'verify3',
  scenario: '測試訂購單',
  formDescription: '這是測試用表單，店家和資料都是假的，不會寄信。答案已經填好，拉到最下面按「提交」。',
  formDone: '測試送出成功。回到試算表，看「測試步驟」分頁的下一筆。',

  shop: { name: '午後小烤箱', email: 'shop@example.com' },
  sheet: { name: '測試訂單', timeColumn: '時間戳記', reportName: '備貨表', previewName: '信件預覽' },
  run: { testMode: true },

  items: [
    { name: '6 吋草莓戚風', price: 520, category: '蛋糕', limit: 3 },
    { name: '巴斯克乳酪蛋糕', price: 480, category: '蛋糕' },
    { name: '綜合手工餅乾禮盒', price: 350, category: '禮盒' }
  ],

  fields: [
    { key: 'name', label: '姓名', type: 'text', required: true },
    { key: 'email', label: '電子郵件', type: 'email', required: true },
    { key: 'phone', label: '手機', type: 'tel' },
    { key: 'items', label: '訂購數量', type: 'items', required: true },
    { key: 'point', label: '取貨點', type: 'select', required: true, options: ['門市自取', '河堤社區管理室'] },
    { key: 'paycode', label: '匯款後五碼', type: 'text', digits: 5, placeholder: '還沒匯款就空著' },
    { key: 'note', label: '備註', type: 'textarea' }
  ],

  rules: [
    { type: 'weeklyRound', cutoffWeekday: 3, cutoffTime: '22:00', pickupWeekday: 6 },
    { type: 'limit', label: '超過限量', status: '候補',
      customerNote: '提醒：{detail}，這張單先排「候補」，有人取消會優先通知你。',
      shopNote: '超過限量：{detail}' },
    { type: 'payment', field: 'paycode', filled: '待對帳', empty: '未付款', paid: '已入帳' },
    { type: 'duplicate', withinMinutes: 30, label: '可能重複', level: 'warn', shopNote: '可能重複送出：{detail}' },
    { type: 'keywords', fields: ['note'], keywords: ['過敏', '堅果', '提袋', '收據', '少糖'], label: '備註要看', shopNote: '備註提到：{detail}' }
  ],

  status: { initial: '已接單', options: ['已接單', '已取貨', '候補', '待確認', '已取消'], released: ['已取消', '候補'] },

  mail: {
    customerTo: 'email',
    customer: {
      subject: '【{shop}】訂單確認｜{pickupDate} 取貨',
      body: '{name} 你好：\n\n謝謝訂購！這次的訂單如下：\n\n{lines}\n合計：{total} 元\n\n取貨：{pickupDate}・{point}\n付款狀態：{pay}\n\n{customerNotes}\n\n每週三晚上 10 點截單，週六取貨；截單後下的單會排到下一週。\n\n{shop}\n（這是系統自動寄出的確認信）'
    },
    shop: {
      subject: '{flagPrefix}新訂單：{name}／{total} 元／{pickupDate}',
      body: '有一筆新訂單：\n\n姓名：{name}\n手機：{phone}\n取貨：{pickupDate}・{point}\n付款：{pay}（後五碼：{paycode}）\n\n{lines}\n合計：{total} 元\n\n備註：{note}\n\n{shopNotes}'
    }
  },

  report: {
    title: '{shop} 備貨表｜{range}',
    subject: '【備貨表】{shop} {range}',
    range: { type: 'all' },                 // 哪一天測都看得到三筆；正式的團購用 nextRound（最近一次取貨）
    schedule: { weekday: 3, hour: 23 },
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
