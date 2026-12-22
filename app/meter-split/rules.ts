// 房東跟房客收電費的上限：官方原文、出處、查證日。
// 重新核對：node scripts/meter-split/rules-check.mjs（會抓官方網頁，確認這裡引用的每一句都還在）。

/** 實際打開官方網頁逐字核對的日子 */
export const CHECKED = "2026-12-23";

export const SOURCES = {
  law: { name: "內政部主管法規：住宅租賃定型化契約應記載及不得記載事項", url: "https://glrs.moi.gov.tw/LawContent.aspx?id=GL000907" },
  history: { name: "內政部主管法規：歷次修正和生效日", url: "https://glrs.moi.gov.tw/LawContentSource.aspx?id=GL000907" },
  news: { name: "內政部公告：租屋電費新制 7 月 15 日正式上路", url: "https://www.moi.gov.tw/News_Content.aspx?n=2&s=317872&sms=9009" },
  sublease: { name: "內政部公告：住宅轉租定型化契約部分規定修正", url: "https://www.moi.gov.tw/News_Content.aspx?n=145&s=323309" },
  act: { name: "全國法規資料庫：租賃住宅市場發展及管理條例第 4 條", url: "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0060125&flno=4" },
  qa: { name: "內政部地政司：租屋電費新制常見問題（房東篇）", url: "https://www.land.moi.gov.tw/upload/d1-20240807092641.pdf" },
} as const;

export type Quote = { text: string; from: keyof typeof SOURCES; where: string };

/** 一字不改的原文 */
export const QUOTES = {
  perKwh: {
    text: "以用電度數計費者，每度電費不得超過該租賃標的電費單「當期每度平均電價」；如公共設施電費未向台灣電力股份有限公司申辦分攤併入租賃標的電費內者，出租人不得額外收取。",
    from: "law", where: "應記載事項第 6 點（三）",
  },
  flat: {
    text: "非以用電度數計費者，出租人所收取之每期電費總金額，不得超過該租賃標的電費單之每期電費總額。",
    from: "law", where: "應記載事項第 6 點（三）",
  },
  info: {
    text: "依第六點規定約定電費由承租人負擔者，出租人應提供承租人租賃標的之電費資訊。承租人亦得逕向台灣電力股份有限公司申辦查詢租賃期間之有關電費資訊。",
    from: "law", where: "應記載事項第 11 點",
  },
  start: {
    text: "自該日起，新簽訂的住宅租賃契約都將全面適用新制規定，已簽訂的舊約則不會溯及適用，但如果經過租賃雙方同意，仍然可以重新約定適用新制。",
    from: "news", where: "2024/7/14 發布，「該日」是 7 月 15 日",
  },
  latest: {
    text: "中華民國 114 年 4 月 18 日內政部台內地字第 1140113583 號公告修正應記載事項第 18 點，自即日生效",
    from: "history", where: "最近一次修正",
  },
  sublease: {
    text: "113年7月8日公告修正應記載事項第6點、第11點，促進租屋電費計收合理公平及電費資訊透明，為使包租業與承租人間之住宅轉租定型化契約配合一致性修正，爰修正「住宅轉租定型化契約應記載及不得記載事項」部分規定。",
    from: "sublease", where: "2024/11/21 公告，附件公文寫「自即日生效」。電費那段寫法相同，只把「出租人」換成「包租業」",
  },
  scope: {
    text: "租賃住宅有下列情形之一者，不適用本條例規定：一、供休閒或旅遊為目的。二、由政府或其設立之專責法人或機構經營管理。三、由合作社經營管理。四、租賃期間未達三十日。",
    from: "act", where: "租賃條例第 4 條",
  },
  indoor: {
    text: "因屋內公用電費已包含於電費單的總電費並計入每度平均電價，故在符合電費計價原則下，可另行協議該部分電費分攤方式後計收。",
    from: "qa", where: "Q9",
  },
} as const satisfies Record<string, Quote>;
