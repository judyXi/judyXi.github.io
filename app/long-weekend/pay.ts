// 訂到票之後，幾號前要付錢。
// 只放親眼對過官網原文的規則；沒對過的 checked 寫 null，畫面就只會請大家看訂位紀錄上的期限。
import { iso, label, type Day } from "./calendar";

export type Company = "thsr" | "tra";
export type PayRule = {
  company: "高鐵" | "台鐵";
  /** 訂票那天算第 1 天，總共有幾天可以付 */
  days: number;
  /** 當天訂、當天搭 */
  sameDay: string;
  source: { name: string; url: string; quotes: string[] };
  record: { name: string; url: string };
  checked: string | null;
};

const TRC = "https://www.trc.com.tw/tra-tip-web/tip";
const TRA_INFO = `${TRC}/tip00C/tipC21/view`;

export const PAY: Record<Company, PayRule> = {
  thsr: {
    company: "高鐵",
    days: 3,
    sameDay: "開車前 30 分鐘",
    source: {
      name: "台灣高鐵〈網路訂票〉",
      url: "https://www.thsrc.com.tw/ArticleContent/dea241a9-fe69-4e9d-b9a5-6caed6e486d6",
      quotes: [
        "預訂之行程為訂位日起（含）3 日後發車者，應於訂位日起（含）3 日內完成付款",
        "預訂之行程為訂位日起（含）3 日內發車者，至遲應於乘車日之前 1 日完成付款",
        "預訂當日乘車票者，最遲應於列車出發前 30 分鐘前完成付款",
      ],
    },
    record: { name: "高鐵訂位紀錄", url: "https://irs.thsrc.com.tw/IMINT/?wicket:bookmarkablePage=:tw.com.mitac.webapp.thsr.viewer.History" },
    checked: "2026-12-23",
  },
  tra: {
    company: "台鐵",
    days: 2,
    sameDay: "開車前",
    source: {
      name: "臺鐵〈網路購票〉",
      url: `${TRA_INFO}?proCode=8ae4cac3756b7b41017572e5974c178b&subCode=8ae4cac3756b7b41017573dba4e4186f`,
      quotes: [
        "自訂票日起至次日24:00前於付款網站完成付款並於表定發車前完成取票",
        "如於乘車日前一日訂票，須於乘車日前1日(訂票當日)24時時於付款網站完成付款並於表定發車前完成取票",
        "如於乘車當日訂票，須於開車前完成付款並於表定發車前完成取票",
      ],
    },
    record: { name: "台鐵訂票紀錄", url: `${TRC}/tip001/tip115/query` },
    checked: "2026-12-23",
  },
};

/** 換瀏覽器、傳給別人都打開同一組日期：?pay=tra.2027-01-04.2027-02-02 */
export const payQuery = (c: Company, booked: Day, trip: Day): string => `pay=${c}.${iso(booked)}.${iso(trip)}`;

export type Deadline = { kind: "day"; by: Day } | { kind: "departure" } | { kind: "wrong" };

/** 訂票日 booked、搭車日 trip。一般是「訂票當天算第 1 天，第 days 天付完」，但最晚要在搭車前一天付 */
export function deadline(company: Company, booked: Day, trip: Day): Deadline {
  if (trip < booked) return { kind: "wrong" };
  if (trip === booked) return { kind: "departure" };
  return { kind: "day", by: Math.min(booked + PAY[company].days - 1, trip - 1) };
}

/** 期限那天怎麼說。台鐵原文寫到 24:00；高鐵只寫哪一天，就不替它加鐘點 */
export const payBy = (company: Company, by: Day): string => (company === "tra" ? `${label(by)}晚上 12 點前付完` : `最晚 ${label(by)}付完`);
/** 為什麼是這一天 */
export function payWhy(company: Company, booked: Day, trip: Day, by: Day): string {
  if (by < booked + PAY[company].days - 1) return `${label(trip)}就要搭車，所以要提早到搭車前一天付。`;
  return company === "tra" ? "台鐵是訂票隔天的晚上 12 點前。" : `訂票那天算第 1 天，第 3 天是期限。`;
}

export type Help = { q: string; a: string; quote?: string; link?: { name: string; url: string } };
export const TRA_CARD_PAGE = `${TRA_INFO}?proCode=8ae4cac3756b7b41017572e79f36178e&subCode=8ae4cac3756b7b41017573e0cbaa18e2`;

export const STUCK: Record<Company, { source: { name: string; url: string } | null; list: Help[] }> = {
  tra: {
    source: { name: "臺鐵〈信用卡付款說明〉", url: TRA_CARD_PAGE },
    list: [
      {
        q: "畫面變白，不知道有沒有訂到",
        a: "先別急著重訂。打開訂票紀錄，輸入身分證字號，查詢方式選「乘車資訊」，填搭車日和起訖站就能查，不用訂票代碼。查得到就是訂到了。",
        quote: "付款前、後請務必重新回到「個人訂票紀錄查詢」頁面確認您的訂票資訊",
        link: { name: "查台鐵訂票紀錄", url: PAY.tra.record.url },
      },
      {
        q: "訂到了，但付不了錢",
        a: "可以晚點再付，票會留到付款期限。也能拿訂票代碼去車站窗口、自動售票機或超商付。",
        quote: "系統繁忙時可先完成訂票，並於稍後辦理付款，毋須一次完成，惟仍須於付款期限內完成付款",
      },
      {
        q: "銀行傳簡訊來了，畫面卻說失敗",
        a: "簡訊只代表銀行給了授權，不代表票付好了。回訂票紀錄看是不是「已付款」，再決定要不要重刷。",
        quote: "該通知僅表示銀行已提供交易授權，並不代表交易已成功或本公司已完成扣款",
      },
      {
        q: "手滑付了兩次，會收兩次錢嗎？",
        a: "台鐵寫明同一筆訂票只請款一次。帳上可能先扣住兩筆額度（圈存），銀行會自己解開，要多久看各家銀行。",
        quote: "惟本公司僅就劃位成功之訂單請款一次，不會重複收費",
      },
      {
        q: "多搶了幾張，不付錢放著可以嗎？",
        a: "不要的記得在期限內取消。一個月內累積 6 次訂了沒付，會被停權 1 個月。",
        quote: "旅客在於一個月內累積6次訂票未付款紀錄，將被停權1個月",
        link: { name: "看台鐵〈網路購票〉原文", url: PAY.tra.source.url },
      },
    ],
  },
  thsr: {
    source: { name: "台灣高鐵〈網路訂票〉", url: PAY.thsr.source.url },
    list: [
      {
        q: "畫面變白，不知道有沒有訂到",
        a: "先別急著重訂。沒看到訂位代號也能查：打開高鐵的 T-EX App，用「查詢訂位代號」找，查得到就是訂到了。有代號的話，直接去訂位紀錄看。",
        quote: "【查詢訂位代號】：可查詢 T-EX 或其他適用通路 / 專案尚未取票的訂位紀錄",
        link: { name: "看 T-EX 操作流程", url: "https://www.thsrc.com.tw/ArticleContent/58764cad-504a-486c-b1dc-f42aaa4f3552" },
      },
      {
        q: "訂到了，但付不了錢",
        a: "只要還在期限內，可以晚點回訂位紀錄再付，也可以把訂位加進 T-EX 付，或帶訂位代號和身分證去車站、便利商店付。",
        quote: "旅客可透過本系統或將訂位紀錄載入 T-EX 行動購票 App 進行線上付款，亦可至本公司合作之便利商店或車站付款/取票",
      },
      {
        q: "過了期限才想到要付",
        a: "座位不會留，只能重訂。",
        quote: "未於期限內完成付款，訂位紀錄將不予保留",
      },
    ],
  },
};
