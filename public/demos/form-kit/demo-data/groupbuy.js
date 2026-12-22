/**
 * 示範用假資料｜團購接單（只給示範網頁用，Apps Script 不需要這個檔案）
 * 時間寫成「示範週一往前幾天、幾點」，打開網頁時才換算成日期，畫面才不會過期。
 * 姓名都是常見姓氏＋稱謂，電話是 0911-000-xxx，信箱都是 example.com 假信箱。
 */
var FORMKIT_DEMO = FORMKIT_DEMO || {};

FORMKIT_DEMO.groupbuy = {
  seed: [
    { ago: [4, '09:12'], status: '已接單', values: { name: '陳小姐', email: 'chen.demo@example.com', phone: '0911-000-101',
      items: { '6 吋草莓戚風': 2, '檸檬塔（6 入）': 1 }, point: '門市自取', paycode: '10101', note: '' } },
    { ago: [4, '21:40'], status: '已接單', values: { name: '王先生', email: 'wang.demo@example.com', phone: '0911-000-102',
      items: { '綜合手工餅乾禮盒': 4 }, point: '河堤社區管理室', paycode: '', note: '公司聚餐用，要附提袋' } },
    { ago: [3, '10:02'], status: '已取消', values: { name: '何小姐', email: 'ho.demo@example.com', phone: '0911-000-103',
      items: { '巴斯克乳酪蛋糕': 1 }, point: '門市自取', paycode: '', note: '' } },
    { ago: [3, '13:05'], status: '已接單', values: { name: '李小姐', email: 'lee.demo@example.com', phone: '0911-000-104',
      items: { '6 吋草莓戚風': 3 }, point: '學府路口（上午 9–11 點）', paycode: '20202', note: '' } },
    { ago: [3, '19:22'], status: '已接單', values: { name: '張媽媽', email: 'chang.demo@example.com', phone: '0911-000-105',
      items: { '6 吋草莓戚風': 4, '費南雪（10 入）': 2 }, point: '河堤社區管理室', paycode: '30303', note: '其中一個可以少糖嗎' } },
    { ago: [2, '08:30'], status: '已接單', values: { name: '黃先生', email: 'huang.demo@example.com', phone: '0911-000-106',
      items: { '巴斯克乳酪蛋糕': 1 }, point: '門市自取', paycode: '', note: '' } },
    { ago: [2, '11:48'], status: '已接單', values: { name: '吳小姐', email: 'wu.demo@example.com', phone: '0911-000-107',
      items: { '6 吋草莓戚風': 2, '巴斯克乳酪蛋糕': 2 }, point: '河堤社區管理室', paycode: '40404', note: '' } },
    { ago: [1, '16:02'], status: '已接單', values: { name: '劉小姐', email: 'liu.demo@example.com', phone: '0911-000-108',
      items: { '6 吋草莓戚風': 3 }, point: '學府路口（上午 9–11 點）', paycode: '', note: '' } },
    { ago: [1, '22:50'], status: '已接單', values: { name: '蔡先生', email: 'tsai.demo@example.com', phone: '0911-000-109',
      items: { '費南雪（10 入）': 3 }, point: '門市自取', paycode: '50505', note: '需要收據' } },
    { ago: [0, '08:15'], status: '已接單', values: { name: '鄭小姐', email: 'cheng.demo@example.com', phone: '0911-000-110',
      items: { '6 吋草莓戚風': 4, '檸檬塔（6 入）': 2 }, point: '學府路口（上午 9–11 點）', paycode: '60606', note: '' } }
  ],

  // 「帶入一筆假資料」會輪流用這幾筆，每一筆會觸發不同的自動規則
  samples: [
    { hint: '草莓戚風這輪已經 18 份、限量 20 → 會變「候補」',
      values: { name: '周小姐', email: 'chou.demo@example.com', phone: '0911-000-111',
        items: { '6 吋草莓戚風': 3 }, point: '門市自取', paycode: '', note: '' } },
    { hint: '備註提到收據和提袋 → 店家通知會特別提醒',
      values: { name: '許先生', email: 'hsu.demo@example.com', phone: '0911-000-112',
        items: { '綜合手工餅乾禮盒': 6, '費南雪（10 入）': 2 }, point: '河堤社區管理室', paycode: '70707', note: '年終送客戶，需要收據和提袋' } },
    { hint: '沒填匯款後五碼 → 付款標「未付款」，會出現在備貨表的提醒名單',
      values: { name: '楊小姐', email: 'yang.demo@example.com', phone: '0911-000-113',
        items: { '檸檬塔（6 入）': 1 }, point: '學府路口（上午 9–11 點）', paycode: '', note: '' } },
    { hint: '一般訂單 → 自動算金額、排取貨日、寄確認信',
      values: { name: '鍾先生', email: 'chung.demo@example.com', phone: '0911-000-114',
        items: { '巴斯克乳酪蛋糕': 2, '檸檬塔（6 入）': 1 }, point: '門市自取', paycode: '80808', note: '' } }
  ]
};
