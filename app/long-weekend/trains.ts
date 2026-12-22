// 連假車票哪天開賣。只收官網已經公告的日期；沒公告的寫「還沒公告」，不推算。
// 改這裡之前先打開 source.url 對一次原文，再更新 checked。
import { day, label, taipeiMidnight, weekChar, type Day } from "./calendar";

export type LineId = "thsr" | "tra-west" | "tra-east";
export type Source = { name: string; url: string; checked: string; quote: string };
export type Line = {
  id: LineId;
  company: "高鐵" | "台鐵";
  /** 按鈕上的字 */
  name: string;
  /** 適用乘車區間 */
  area: string;
  book: { name: string; url: string };
  source: Source;
  /** 官方表只寫日期、沒寫幾點時，說明 0:00 是照往年推的 */
  clock?: { short: string; text: string; name: string; url: string };
};

const THSR_TABLE = "https://www.thsrc.com.tw/ArticleContent/60dbfb79-ac20-4280-8ffb-b09e7c94f043";
// 台鐵 2026-07-01 起用新網址，舊的 railway.gov.tw 預計 2027-01-01 停用，這裡一律寫新的
const TRC = "https://www.trc.com.tw/tra-tip-web/tip";
const TRA_TABLE = `${TRC}/tip00C/tipC21/view?proCode=8ae4cac3756b7b41017572e5974c178b&subCode=8ae4cac28d0e8e3d018d131085d908fe`;
export const TRA_PDF = `${TRC}/file/e59d224c-191f-4ee5-98fa-0191a45a82df`;
export const TRA_MOVED = {
  name: "臺鐵公司官網網址更新並行啟用說明",
  url: `${TRC}/tip009/tip911/newsDtl?newsNo=8ae4cac29e3c84cf019e43038d830c4e`,
  quote: "舊網址預計於 2027 年 1 月 1 日停止運作",
};
export const CHECKED = "2026-12-23";

const THSR_SOURCE: Source = {
  name: "台灣高鐵〈疏運期間及開放預售日期一覽表〉",
  url: THSR_TABLE,
  checked: CHECKED,
  quote: "若後續各假期之疏運期間或開放預售日期因應臨時性狀況而進行調整，將依各假期疏運計畫為準",
};
// 2026 春節（1/16）和 2027 元旦（12/3）的新聞稿都寫「凌晨零時起」；2027 春節的新聞稿還沒出
const THSR_CLOCK = {
  short: "高鐵官網只寫日期，0:00 是照往年推的。",
  text: "高鐵的年度表只寫日期，沒寫幾點。0:00 是照 2026 春節和 2027 元旦推的，開賣前再看一次高鐵官網。",
  name: "2027 元旦新聞稿",
  url: "https://www.thsrc.com.tw/ArticleContent/d9b22221-fd56-4d66-b05d-0d22e5b6b53c",
};
const TRA_SOURCE: Source = {
  name: "臺鐵〈116 年（西元 2027 年）各假期開放訂票期程一覽表〉",
  url: TRA_TABLE,
  checked: CHECKED,
  quote: "為應業務需要，變更開放訂票時間時，請依本公司各假期疏運計畫公告為準。春節訂票期程請依核定疏運計畫調整後公告",
};
const TRA_BOOK = { name: "台鐵訂票", url: `${TRC}/tip001/tip121/query` };

export const LINES: Line[] = [
  { id: "thsr", company: "高鐵", name: "高鐵", area: "全線，南港到左營", book: { name: "高鐵訂票", url: "https://irs.thsrc.com.tw/IMINT/?locale=tw" }, source: THSR_SOURCE, clock: THSR_CLOCK },
  { id: "tra-west", company: "台鐵", name: "台鐵・西部", area: "西部幹線", book: TRA_BOOK, source: TRA_SOURCE },
  { id: "tra-east", company: "台鐵", name: "台鐵・東部、跨線", area: "宜蘭線、北迴線、花東線、南迴線及跨線列車", book: TRA_BOOK, source: TRA_SOURCE },
];
export const lineOf = (id: LineId): Line => LINES.find((l) => l.id === id)!;

export type HolidayId =
  | "newyear" | "cny" | "peace" | "qingming" | "labor" | "mother" | "dragon" | "moon" | "teacher" | "national" | "retro" | "xmas" | "newyear28";
export const HOLIDAY_NAMES: Record<HolidayId, string> = {
  newyear: "元旦",
  cny: "春節",
  peace: "228",
  qingming: "清明",
  labor: "勞動節",
  mother: "母親節",
  dragon: "端午",
  moon: "中秋",
  teacher: "教師節",
  national: "國慶",
  retro: "光復節",
  xmas: "行憲紀念日",
  newyear28: "2028 元旦",
};
export const HOLIDAY_ORDER = Object.keys(HOLIDAY_NAMES) as HolidayId[];

export type Sale = {
  line: LineId;
  holiday: HolidayId;
  /** 台灣時間這天 0:00 開賣 */
  opens: Day;
  /** 可以買哪幾天的車票，頭尾都含 */
  from: Day;
  to: Day;
};
/** 還沒公告：沒有開賣日。from、to 是放假那幾天，不是買得到的車票 */
export type Unknown = { line: LineId; holiday: HolidayId; opens: null; from: Day; to: Day };
export type Row = Sale | Unknown;

type Raw = [HolidayId, string, string, string];
const rows = (line: LineId, list: Raw[]): Sale[] =>
  list.map(([holiday, opens, from, to]) => ({ line, holiday, opens: day(opens), from: day(from), to: day(to) }));

// 台鐵除了春節，東部和西部同一天開賣
const TRA_SAME: Raw[] = [
  ["peace", "2027-01-27", "2027-02-24", "2027-03-02"],
  ["qingming", "2027-03-03", "2027-03-31", "2027-04-07"],
  ["labor", "2027-03-30", "2027-04-27", "2027-05-03"],
  ["mother", "2027-04-09", "2027-05-07", "2027-05-10"],
  ["teacher", "2027-08-27", "2027-09-24", "2027-09-29"],
  ["national", "2027-09-08", "2027-10-06", "2027-10-12"],
  ["retro", "2027-09-22", "2027-10-20", "2027-10-26"],
  ["xmas", "2027-11-23", "2027-12-21", "2027-12-27"],
  ["newyear28", "2027-11-30", "2027-12-28", "2028-01-03"],
];
const TRA_NEWYEAR: Raw = ["newyear", "2026-12-01", "2026-12-29", "2027-01-04"];

export const SALES: Sale[] = [
  ...rows("thsr", [
    ["newyear", "2026-12-03", "2026-12-31", "2027-01-04"],
    ["cny", "2027-01-05", "2027-02-02", "2027-02-11"],
    ["peace", "2027-01-29", "2027-02-26", "2027-03-02"],
    ["qingming", "2027-03-05", "2027-04-02", "2027-04-07"],
    ["labor", "2027-04-01", "2027-04-29", "2027-05-03"],
    ["national", "2027-09-10", "2027-10-08", "2027-10-12"],
    ["retro", "2027-09-24", "2027-10-22", "2027-10-26"],
    ["xmas", "2027-11-25", "2027-12-23", "2027-12-27"],
    ["newyear28", "2027-12-02", "2027-12-30", "2028-01-03"],
  ]),
  ...rows("tra-west", [TRA_NEWYEAR, ["cny", "2027-01-05", "2027-02-02", "2027-02-11"], ...TRA_SAME]),
  ...rows("tra-east", [TRA_NEWYEAR, ["cny", "2027-01-04", "2027-02-01", "2027-02-11"], ...TRA_SAME]),
];
/** 年度表上找不到的。高鐵 2026 年的表有母親節、端午、中秋和教師節，2027 年的還沒列 */
const unknown = (holiday: HolidayId, from: string, to: string, lines: LineId[]): Unknown[] =>
  lines.map((line) => ({ line, holiday, opens: null, from: day(from), to: day(to) }));
const UNKNOWN: Unknown[] = [
  ...unknown("mother", "2027-05-08", "2027-05-09", ["thsr"]),
  ...unknown("dragon", "2027-06-09", "2027-06-09", ["thsr", "tra-west", "tra-east"]),
  ...unknown("moon", "2027-09-15", "2027-09-15", ["thsr", "tra-west", "tra-east"]),
  ...unknown("teacher", "2027-09-28", "2027-09-28", ["thsr"]),
];

export const rowsOf = (line: LineId): Row[] =>
  [...SALES, ...UNKNOWN].filter((r) => r.line === line).sort((a, b) => HOLIDAY_ORDER.indexOf(a.holiday) - HOLIDAY_ORDER.indexOf(b.holiday));
export const rowOf = (line: LineId, holiday: HolidayId): Row | undefined => rowsOf(line).find((r) => r.holiday === holiday);

export const opensAt = (s: Sale): number => taipeiMidnight(s.opens);
export type Status = "unknown" | "waiting" | "open" | "over";
export function statusOf(row: Row, now: number): Status {
  // 最後一天過完，這一檔就結束了
  if (now >= taipeiMidnight(row.to + 1)) return "over";
  if (row.opens === null) return "unknown";
  return now < opensAt(row) ? "waiting" : "open";
}

/** 離現在最近、還沒開賣的那一檔。同一天開賣的一起給 */
export function nextSales(now: number, lines: LineId[] = LINES.map((l) => l.id)): Sale[] {
  const waiting = SALES.filter((s) => lines.includes(s.line) && now < opensAt(s));
  const first = Math.min(...waiting.map((s) => s.opens));
  return waiting.filter((s) => s.opens === first);
}

/** 剛開賣 3 小時內的。只給 3 小時，因為 1/4 台鐵東部開賣的當天晚上，馬上接著 1/5 高鐵和台鐵西部 */
export const justOpened = (now: number): Sale[] => SALES.filter((s) => now >= opensAt(s) && now < opensAt(s) + 3 * 3_600_000);

/** 打開頁面時先選哪個連假：這一天內剛開賣的 → 下一個要開賣的 → 最近能買的。0:05 打開的人要看到的是春節，不是 228 */
export function firstHoliday(line: LineId, now: number): HolidayId {
  const list = rowsOf(line);
  const fresh = SALES.find((s) => s.line === line && now >= opensAt(s) && now < opensAt(s) + 86_400_000);
  return (fresh ?? nextSales(now, [line])[0] ?? list.find((r) => statusOf(r, now) === "open") ?? list[list.length - 1]).holiday;
}

/** 選了搭車日，找是哪一檔。還沒公告的連假，選到放假那天也要認得 */
export const rowForTrip = (line: LineId, trip: Day): Row | undefined => rowsOf(line).find((r) => trip >= r.from && trip <= r.to);

/** 傳給別人的連結要打開同一張：?sale=tra-east.cny */
export const saleQuery = (r: Row): string => `sale=${r.line}.${r.holiday}`;
export function fromSaleQuery(search: string): { line: LineId; holiday: HolidayId } | null {
  const [line, holiday] = (new URLSearchParams(search).get("sale") ?? "").split(".");
  const r = [...SALES, ...UNKNOWN].find((x) => x.line === line && x.holiday === holiday);
  return r ? { line: r.line, holiday: r.holiday } : null;
}

/** 「1/5（二）凌晨 0:00」最常被看成 1/5 晚上，所以一定要跟這句一起出現 */
export const nightBefore = (s: Sale): string => `${label(s.opens - 1)}晚上過 12 點`;
export const shortDay = (d: Day): string => `${label(d, false)}（${weekChar(d)}）`;

export type Left = { days: number; hours: number; minutes: number; seconds: number };
/** 還剩多久，不會是負的 */
export function timeLeft(to: number, now: number): Left {
  const s = Math.max(0, Math.ceil((to - now) / 1000));
  return { days: Math.floor(s / 86_400), hours: Math.floor((s % 86_400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}
export function leftText({ days, hours, minutes, seconds }: Left): string {
  if (days) return `${days} 天 ${hours} 小時`;
  if (hours) return `${hours} 小時 ${minutes} 分`;
  return `${minutes} 分 ${seconds} 秒`;
}
