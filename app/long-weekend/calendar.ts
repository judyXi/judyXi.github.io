// 2027 年的放假日。資料來自行政院人事行政總處「116 年政府行政機關辦公日曆表」。
// scripts/long-weekend/unit.test.mjs 會拿官方 CSV 逐日核對 365 天，改這裡之後要跑一次。

export const CHECKED_ON = "2026-12-23";

/** 一天用「從 1970-01-01 數來第幾天」表示，加減和比大小都不受時區影響 */
export type Day = number;

export const YEAR = 2027;
const MS = 86_400_000;
const TAIPEI = 8 * 3_600_000;
const WEEK = "日一二三四五六";

export const day = (iso: string): Day => Math.round(Date.parse(`${iso}T00:00:00Z`) / MS);
export const iso = (d: Day): string => new Date(d * MS).toISOString().slice(0, 10);
/** 別人給的日期字串。2/30 這種不存在的日子，電腦會自己進位成 3/2，要擋掉 */
export function realDay(text: string): Day | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const d = day(text);
  return Number.isFinite(d) && iso(d) === text ? d : null;
}
export const weekday = (d: Day): number => (((d + 4) % 7) + 7) % 7;
export const yearOf = (d: Day): number => Number(iso(d).slice(0, 4));
export const monthOf = (d: Day): number => Number(iso(d).slice(5, 7));
export const dateOf = (d: Day): number => Number(iso(d).slice(8, 10));
/** 手機在哪個時區都一樣，算的是台灣今天幾號 */
export const taipeiToday = (now: number): Day => Math.floor((now + TAIPEI) / MS);
/** 台灣時間某天 0:00 的時間點 */
export const taipeiMidnight = (d: Day): number => d * MS - TAIPEI;

export const FIRST: Day = day("2027-01-01");
export const LAST: Day = day("2027-12-31");
/** 日曆算到這天為止：2028 元旦連假的最後一天。再往後的 117 年日曆還沒公告 */
export const EDGE: Day = day("2028-01-02");

/** 2/4（四）。跨到 2026、2028 年時會把年份寫出來 */
export function label(d: Day, withWeek = true): string {
  const y = yearOf(d);
  return `${y === YEAR ? "" : `${y}/`}${monthOf(d)}/${dateOf(d)}${withWeek ? `（${WEEK[weekday(d)]}）` : ""}`;
}
/** 1/30（六）到 2/14（日）。只有一天就只寫那天 */
export const spanText = (a: Day, b: Day): string => (a === b ? label(a) : `${label(a)}到 ${label(b)}`);
export const weekChar = (d: Day): string => WEEK[weekday(d)];
export const range = (a: Day, b: Day): Day[] => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

/** 官方日曆表備註欄有寫名字的放假日，一字不改 */
const NAMED: Record<string, string> = {
  "2027-01-01": "開國紀念日",
  "2027-02-04": "小年夜",
  "2027-02-05": "農曆除夕",
  "2027-02-06": "春節",
  "2027-02-07": "春節",
  "2027-02-08": "春節",
  "2027-02-09": "補假",
  "2027-02-10": "補假",
  "2027-02-28": "和平紀念日",
  "2027-03-01": "補假",
  "2027-04-04": "兒童節",
  "2027-04-05": "清明節",
  "2027-04-06": "補假",
  "2027-04-30": "補假",
  "2027-05-01": "勞動節",
  "2027-06-09": "端午節",
  "2027-09-15": "中秋節",
  "2027-09-28": "孔子誕辰紀念日/教師節",
  "2027-10-10": "國慶日",
  "2027-10-11": "補假",
  "2027-10-25": "臺灣光復暨金門古寧頭大捷紀念日",
  "2027-12-24": "補假",
  "2027-12-25": "行憲紀念日",
  "2027-12-31": "補假",
  // 這天在 117 年，但人事總處 116 年的公告已經寫明 1/1 是星期六、提前到 12/31 補假
  "2028-01-01": "開國紀念日",
};
const HOLIDAYS = new Map(Object.entries(NAMED).map(([k, v]) => [day(k), v]));

export const holidayName = (d: Day): string | undefined => HOLIDAYS.get(d);
export const isWeekend = (d: Day): boolean => weekday(d) === 0 || weekday(d) === 6;
/** 照官方日曆放假。2027 年沒有任何補班日，所以週六週日都放 */
export const isOff = (d: Day): boolean => isWeekend(d) || HOLIDAYS.has(d);
/** 可以拿來請假的上班日 */
export const isWorkday = (d: Day): boolean => d >= FIRST && d <= LAST && !isOff(d);

export type Holiday = { id: string; name: string; start: Day; end: Day; note?: string };
const h = (id: string, name: string, start: string, end: string, note?: string): Holiday => ({ id, name, start: day(start), end: day(end), note });

/** 官方附表 1 列出的連續假期（3 天以上），起訖含週末 */
export const LONG_HOLIDAYS: Holiday[] = [
  h("newyear", "元旦", "2027-01-01", "2027-01-03"),
  h("cny", "春節", "2027-02-04", "2027-02-10", "初一、初二遇到週末，2/9、2/10 補假"),
  h("peace", "228", "2027-02-27", "2027-03-01", "2/28 是週日，3/1 補假"),
  h("qingming", "兒童節＋清明", "2027-04-03", "2027-04-06", "4/4 是週日，4/6 補假"),
  h("labor", "勞動節", "2027-04-30", "2027-05-02", "5/1 是週六，4/30 補假"),
  h("national", "國慶日", "2027-10-09", "2027-10-11", "10/10 是週日，10/11 補假"),
  h("retro", "光復節", "2027-10-23", "2027-10-25"),
  h("xmas", "行憲紀念日", "2027-12-24", "2027-12-26", "12/25 是週六，12/24 補假"),
  h("newyear28", "2028 元旦", "2027-12-31", "2028-01-02", "1/1 是週六，提前到 12/31 補假"),
];
/** 只放一天、卡在一週中間的 */
export const SINGLE_HOLIDAYS: Holiday[] = [
  h("dragon", "端午節", "2027-06-09", "2027-06-09"),
  h("moon", "中秋節", "2027-09-15", "2027-09-15"),
  h("teacher", "教師節", "2027-09-28", "2027-09-28"),
];
const ALL_HOLIDAYS = [...LONG_HOLIDAYS, ...SINGLE_HOLIDAYS].sort((a, b) => a.start - b.start);

/** 這段日子碰到哪幾個節日 */
export const holidaysIn = (start: Day, end: Day): Holiday[] => ALL_HOLIDAYS.filter((x) => x.start <= end && x.end >= start);

export const DGPA = {
  days: 121,
  makeUpDays: 0,
  announced: "2026-05-21",
  source: {
    name: "行政院人事行政總處〈中華民國一百一十六年政府行政機關辦公日曆表〉",
    url: "https://www.dgpa.gov.tw/information?uid=30&pid=12982",
  },
  press: {
    name: "人事總處新聞稿：核定 116 年政府行政機關辦公日曆表",
    url: "https://www.dgpa.gov.tw/information?uid=2&pid=12983",
  },
  csv: {
    name: "政府資料開放平臺：逐日 CSV",
    url: "https://data.gov.tw/dataset/14718",
  },
  scope: "政府行政機關辦公日曆表僅適用於政府行政機關公務人員，公營事業機構人員的放假，原則上比照辦理",
  school: "各級學校適用之學年度行事曆，由……各該主管教育行政機關等視需要調移之",
  labor: "民間企業人員放假涉及勞動基準法相關事項，應依該法主管機關勞動部規定辦理",
} as const;
