/**
 * 示範用假資料｜美甲預約（只給示範網頁用，Apps Script 不需要這個檔案）
 * ago：示範週一往前幾天、幾點送出；date: '+2'＝示範週一往後 2 天（週三）。
 * 姓名都是常見姓氏＋稱謂，電話是 0911-000-xxx，信箱都是 example.com 假信箱。
 */
var FORMKIT_DEMO = FORMKIT_DEMO || {};

FORMKIT_DEMO.booking = {
  seed: [
    { ago: [6, '20:14'], status: '已預約', values: { name: '陳小姐', email: 'chen.demo@example.com', phone: '0911-000-201',
      service: '單色凝膠', date: '+1', slot: '10:30', first: '不是', note: '' } },
    { ago: [6, '22:31'], status: '已預約', values: { name: '林小姐', email: 'lin.demo@example.com', phone: '0911-000-202',
      service: '法式／漸層凝膠', date: '+1', slot: '13:00', first: '不是', note: '' } },
    { ago: [5, '12:05'], status: '已預約', values: { name: '王小姐', email: 'wang.demo@example.com', phone: '0911-000-203',
      service: '足部凝膠', date: '+1', slot: '13:00', first: '是', note: '' } },
    { ago: [5, '18:47'], status: '已預約', values: { name: '張小姐', email: 'chang.demo@example.com', phone: '0911-000-204',
      service: '手部保養', date: '+1', slot: '18:00', first: '不是', note: '' } },
    { ago: [4, '09:30'], status: '已預約', values: { name: '李小姐', email: 'lee.demo@example.com', phone: '0911-000-205',
      service: '卸甲＋基礎保養', date: '+2', slot: '15:30', first: '不是', note: '' } },
    { ago: [4, '21:12'], status: '已預約', values: { name: '黃小姐', email: 'huang.demo@example.com', phone: '0911-000-206',
      service: '單色凝膠', date: '+3', slot: '18:00', first: '是', note: '想做霧面' } },
    { ago: [3, '13:40'], status: '已預約', values: { name: '吳小姐', email: 'wu.demo@example.com', phone: '0911-000-207',
      service: '法式／漸層凝膠', date: '+3', slot: '18:00', first: '不是', note: '' } },
    { ago: [3, '19:03'], status: '已預約', values: { name: '劉小姐', email: 'liu.demo@example.com', phone: '0911-000-208',
      service: '足部凝膠', date: '+4', slot: '13:00', first: '不是', note: '' } },
    { ago: [2, '10:21'], status: '已預約', values: { name: '蔡小姐', email: 'tsai.demo@example.com', phone: '0911-000-209',
      service: '單色凝膠', date: '+5', slot: '10:30', first: '不是', note: '' } },
    { ago: [2, '23:16'], status: '已預約', values: { name: '鄭小姐', email: 'cheng.demo@example.com', phone: '0911-000-210',
      service: '法式／漸層凝膠', date: '+5', slot: '10:30', first: '是', note: '' } },
    { ago: [1, '15:55'], status: '已預約', values: { name: '謝小姐', email: 'hsieh.demo@example.com', phone: '0911-000-211',
      service: '手部保養', date: '+5', slot: '15:30', first: '不是', note: '' } },
    { ago: [1, '20:38'], status: '已取消', values: { name: '許小姐', email: 'hsu.demo@example.com', phone: '0911-000-212',
      service: '單色凝膠', date: '+6', slot: '13:00', first: '不是', note: '' } }
  ],

  samples: [
    { hint: '週六 10:30 已經有 2 位（滿了）→ 自動標「時段已滿、需改期」',
      values: { name: '周小姐', email: 'chou.demo@example.com', phone: '0911-000-213',
        service: '單色凝膠', date: '+5', slot: '10:30', first: '不是', note: '' } },
    { hint: '選到下週一（公休）→ 自動標「公休日、需改期」',
      values: { name: '楊小姐', email: 'yang.demo@example.com', phone: '0911-000-214',
        service: '足部凝膠', date: '+7', slot: '13:00', first: '不是', note: '' } },
    { hint: '第一次來 → 店家通知提醒「新客，多留 10 分鐘」',
      values: { name: '何小姐', email: 'ho.demo@example.com', phone: '0911-000-215',
        service: '法式／漸層凝膠', date: '+2', slot: '13:00', first: '是', note: '想做跟參考圖一樣的漸層' } },
    { hint: '明天的預約＋備註提到指甲會斷 → 店家通知一次列出要注意的事',
      values: { name: '鍾小姐', email: 'chung.demo@example.com', phone: '0911-000-216',
        service: '手部保養', date: '+1', slot: '18:00', first: '是', note: '指甲很容易斷' } }
  ]
};
