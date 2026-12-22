/**
 * 空白設定｜一般訂購單（現貨、預購都能用，沒有固定截單日）
 * ------------------------------------------------------------
 * 照 ★1 到 ★6 填。★1 到 ★4 沒填完，程式不會啟動，會跳視窗說還缺什麼 ——
 * 空白的價格不會變成 0 元訂單。
 *
 * 只改引號 ' ' 裡面的字、和 price、limit 後面的數字。逗號、括號不要刪。
 */
var FORMKIT_CONFIGS = FORMKIT_CONFIGS || {};

FORMKIT_CONFIGS.order = {
  id: 'order',
  scenario: '訂購單',

  shop: {
    name: '',                       // ★1 店名。會出現在表單標題、信件標題、寄件人名稱
    email: 'shop@example.com',      // ★2 店家收通知的信箱。測試時可以先不改，正式用之前一定要換
    payInfo: ''                     // ★3 付款方式，例如 '匯款：銀行代碼 000，帳號 …' 或 '面交付現'。會出現在客人的確認信
  },

  // ★4 品項。一行一樣，品名和價格都要填；用不到的行整行空著就好，不夠就複製一行
  //    name     品名 → 表單上會變成一題，客人在那一題填數量
  //    price    單價，直接寫數字：price: 350（不要加引號、逗號、「元」）
  //    category 分類，報表用，可以空著
  //    limit    總共限量幾份；null＝不限量
  items: [
    { name: '', price: null, category: '', limit: null },
    { name: '', price: null, category: '', limit: null },
    { name: '', price: null, category: '', limit: null }
  ],

  // ★5 表單題目。最常改的是「取貨方式」的選項
  fields: [
    { key: 'name', label: '姓名', type: 'text', required: true },
    { key: 'email', label: '電子郵件', type: 'email', required: true, placeholder: '確認信會寄到這裡' },
    { key: 'phone', label: '手機', type: 'tel', required: true, placeholder: '例：0911000000' },
    { key: 'items', label: '訂購數量', type: 'items', required: true },
    { key: 'way', label: '取貨方式', type: 'select', required: true, options: ['面交自取', '超商取貨', '宅配'] },
    { key: 'address', label: '超商門市或收件地址', type: 'text', placeholder: '面交自取不用填' },
    { key: 'paycode', label: '匯款後五碼', type: 'text', digits: 5, placeholder: '還沒匯款就空著' },
    { key: 'note', label: '備註', type: 'textarea' }
  ],

  // 試算表分頁名稱
  sheet: { name: '訂單', timeColumn: '時間戳記', reportName: '出貨表', previewName: '信件預覽' },

  // ★6 先保持 true（不寄信，信的內容寫在「信件預覽」分頁）。自己試填過、看過信，再改成 false
  run: { testMode: true },

  formDescription: '填完會收到確認信。沒收到請看一下垃圾郵件匣。',

  rules: [
    { type: 'limit', label: '超過庫存', status: '候補',
      customerNote: '提醒：{detail}，這張單先排「候補」，有貨會再通知你，先不用付款。',
      shopNote: '超過庫存：{detail}' },
    { type: 'payment', field: 'paycode', filled: '待對帳', empty: '未付款', paid: '已入帳' },
    { type: 'duplicate', withinMinutes: 30, label: '可能重複', level: 'warn', shopNote: '可能重複送出：{detail}' },
    { type: 'keywords', fields: ['note'], keywords: ['收據', '發票', '送禮', '過敏', '急'], label: '備註要看', shopNote: '備註提到：{detail}' }
  ],

  status: { initial: '已接單', options: ['已接單', '已出貨', '候補', '待確認', '已取消'], released: ['已取消', '候補'] },

  mail: {
    customerTo: 'email',
    customer: {
      subject: '【{shop}】收到你的訂單',
      body: '{name} 你好：\n\n謝謝訂購！這次的訂單如下：\n\n{lines}\n合計：{total} 元（不含運費）\n\n取貨方式：{way}\n付款狀態：{pay}\n付款方式：{payInfo}\n\n{customerNotes}\n\n要改內容，直接回覆這封信。\n\n{shop}\n（這是系統自動寄出的確認信）'
    },
    shop: {
      subject: '{flagPrefix}新訂單：{name}／{total} 元',
      body: '有一筆新訂單：\n\n姓名：{name}\n手機：{phone}\n取貨：{way}／{address}\n付款：{pay}（後五碼：{paycode}）\n\n{lines}\n合計：{total} 元\n\n備註：{note}\n\n{shopNotes}\n\n對完帳把試算表的「付款」改成「已入帳」；客人取消就把「處理狀態」改成「已取消」。'
    }
  },

  report: {
    title: '{shop} 出貨表｜{range}',
    subject: '【出貨表】{shop} {range}',
    range: { type: 'all' },
    schedule: { weekday: 1, hour: 9 },     // 每週一早上 9 點多自動產生一次；平常要看就按「現在產生報表」
    kpis: [
      { type: 'count', label: '訂單（張）' },
      { type: 'sum', label: '金額合計（元）' },
      { type: 'match', label: '還沒付款', when: { pay: '未付款' }, warn: true },
      { type: 'match', label: '候補', when: { status: '候補' }, warn: true }
    ],
    sections: [
      { type: 'byItem', title: '各品項訂了多少', unit: ' 份' },
      { type: 'list', title: '還沒出貨', when: { status: '已接單' }, line: '{name}｜{linesShort}｜{way}｜{address}｜{pay}', empty: '（都出貨了）' },
      { type: 'list', title: '還沒付款（記得提醒）', when: { pay: '未付款' }, line: '{name}｜{phone}｜{total} 元', empty: '（全部都付了）' },
      { type: 'list', title: '候補名單', when: { status: '候補' }, line: '{name}｜{phone}｜{linesShort}', empty: '（沒有候補）' }
    ]
  }
};
