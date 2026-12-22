// 五種面額的獎項和張數，照台灣彩券的上市公告逐項抄下來。名稱是這個模擬器自己取的，跟真的彩券無關。
//
// 來源：台灣彩券官網「新聞與公告」的立即型彩券上市公告，看每一期的「獎金結構」和「售價及包裝」。
// 查證日：2026-12-23。選 2026 年過年那一批，都已經下市。
// 要換成新的一批：改下面的數字，再跑 node --test scripts/scratch-card.test.mjs，中獎率對不上公告會報錯。

export const CHECKED_ON = "2026-12-23";

const NOTICE_JAN20 = { url: "https://www.taiwanlottery.com/news/news/2bfd12cf4ee14885b1d4784dfb527f96", date: "2026-01-19" };
const NOTICE_JAN06 = { url: "https://www.taiwanlottery.com/news/news/9fda9673aa7b495599c0f438e279cab0", date: "2025-12-31" };

export const LAW = {
  url: "https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode=G0380187",
  text: "公益彩券獎金支出不得超過發行彩券券面總金額之百分之七十五。但經主管機關核准者，不在此限。",
};
export const HELP = { url: "https://www.taiwanlottery.com/restrict_over_betting/info", phone: "0800-366-176" };

export type TicketId = "p100" | "p200" | "p500" | "p1000" | "p2000";
/** 一種獎：[獎金, 中獎張數] */
export type Tier = readonly [prize: number, count: number];
export type Ticket = {
  id: TicketId;
  price: number;
  /** 模擬器自己取的名字 */
  name: string;
  /** 一本幾張 */
  pack: number;
  /** 發行張數 */
  issued: number;
  /** 公告寫的「本期整體中獎率」，用來對答案 */
  officialRate: number;
  /** 公告裡的遊戲期數 */
  issue: string;
  notice: { url: string; date: string };
  tiers: readonly Tier[];
};

export const TICKETS: readonly Ticket[] = [
  {
    id: "p100", price: 100, name: "零錢掰掰", pack: 100, issued: 8_160_000, officialRate: 33.0, issue: "5130", notice: NOTICE_JAN20,
    tiers: [[300_000, 7], [10_000, 80], [3_000, 1_394], [1_500, 11_917], [1_000, 31_008], [800, 29_420], [500, 181_100], [300, 179_536], [200, 642_828], [100, 1_615_664]],
  },
  {
    id: "p200", price: 200, name: "試試就逝逝", pack: 100, issued: 7_510_000, officialRate: 34.5, issue: "5128", notice: NOTICE_JAN20,
    tiers: [[2_000_000, 8], [100_000, 150], [10_000, 491], [5_000, 6_009], [3_000, 12_000], [2_000, 23_994], [1_500, 48_119], [1_000, 150_180], [500, 156_187], [300, 1_021_418], [200, 1_172_094]],
  },
  {
    id: "p500", price: 500, name: "有中等於沒中", pack: 50, issued: 7_500_000, officialRate: 100.0, issue: "5127", notice: NOTICE_JAN20,
    tiers: [[3_000_000, 14], [50_000, 50], [10_000, 150], [5_000, 3_746], [2_000, 46_500], [1_500, 84_000], [1_000, 705_390], [800, 90_000], [600, 153_000], [500, 1_800_000], [300, 57_000], [200, 240_000], [100, 4_320_150]],
  },
  {
    id: "p1000", price: 1_000, name: "小朋友不回家", pack: 25, issued: 9_500_000, officialRate: 70.0, issue: "5121", notice: NOTICE_JAN06,
    tiers: [[12_000_000, 8], [1_000_000, 200], [100_000, 700], [50_000, 608], [10_000, 3_800], [5_000, 76_000], [2_000, 840_940], [1_500, 577_600], [1_200, 311_600], [1_000, 1_748_000], [500, 3_090_920]],
  },
  {
    id: "p2000", price: 2_000, name: "年終蒸發中", pack: 19, issued: 11_500_092, officialRate: 69.33, issue: "5126", notice: NOTICE_JAN20,
    tiers: [[20_000_000, 10], [1_000_000, 1_200], [100_000, 5_474], [30_000, 4_830], [10_000, 63_710], [5_000, 1_108_370], [2_000, 2_189_140], [1_000, 4_600_000]],
  },
];

export const TICKET_IDS = TICKETS.map((t) => t.id);
const BY_ID = Object.fromEntries(TICKETS.map((t) => [t.id, t])) as Record<TicketId, Ticket>;
export const ticketOf = (id: TicketId): Ticket => BY_ID[id];

/** 一張票的下場 */
export type Kind = "blank" | "less" | "even" | "more";
export function kindOf(price: number, prize: number): Kind {
  if (prize === 0) return "blank";
  return prize < price ? "less" : prize === price ? "even" : "more";
}

export type Odds = Record<Kind, number> & {
  /** 中獎率（官方算法：有領到錢就算中，不管有沒有回本） */
  win: number;
  /** 平均一張拿回多少錢 */
  back: number;
  /** 平均拿回票價的幾成 */
  rate: number;
};
/** 從獎項張數直接算，不抽樣。機率都是 0 到 1 */
export function oddsOf(t: Ticket): Odds {
  const n = { blank: t.issued, less: 0, even: 0, more: 0 };
  let paid = 0;
  for (const [prize, count] of t.tiers) {
    n[kindOf(t.price, prize)] += count;
    n.blank -= count;
    paid += prize * count;
  }
  return {
    blank: n.blank / t.issued, less: n.less / t.issued, even: n.even / t.issued, more: n.more / t.issued,
    win: 1 - n.blank / t.issued, back: paid / t.issued, rate: paid / t.issued / t.price,
  };
}
