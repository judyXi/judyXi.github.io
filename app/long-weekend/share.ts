// 傳給同行的人：文字版。
import { label, spanText, type Day } from "./calendar";
import { PAGE_URL } from "./ics";
import { lengthOf, toQuery, type Break, type State } from "./plan";
import { PAY, payBy, payQuery, type Company, type Deadline } from "./pay";
import { HOLIDAY_NAMES, lineOf, nightBefore, saleQuery, shortDay, type Sale } from "./trains";

export const planUrl = (s: State): string => `${PAGE_URL}?${toQuery(s)}`;

export function planText(state: State, breaks: Break[], sales: Sale[]): string {
  const total = breaks.reduce((n, b) => n + lengthOf(b), 0);
  const used = breaks.reduce((n, b) => n + b.leaves.length, 0);
  const head = breaks.length > 1 ? `2027 請 ${used} 天，躺 ${breaks.length} 次共 ${total} 天` : `2027 請 ${used} 天，躺 ${total} 天`;
  return [
    head,
    ...breaks.flatMap((b, i) => [
      "",
      `${breaks.length > 1 ? `${i + 1}. ` : ""}${spanText(b.start, b.end)}，連休 ${lengthOf(b)} 天`,
      `要請：${b.leaves.map((d) => label(d)).join("、")}`,
    ]),
    ...(sales.length ? ["", ...sales.map(saleLine), ...guess(sales)] : []),
    "",
    "放假日照人事總處公告，請假日是推算的。",
    planUrl(state),
  ].join("\n");
}

const saleLine = (s: Sale) => `${lineOf(s.line).name}${HOLIDAY_NAMES[s.holiday]}票：${shortDay(s.opens)}凌晨 0:00 開賣`;

/** 官網沒寫幾點的，傳出去的字也要講 */
const guess = (sales: Sale[]) => [...new Set(sales.map((s) => lineOf(s.line).clock?.short))].filter((t): t is string => !!t);

export const saleText = (s: Sale): string =>
  [
    saleLine(s),
    `就是 ${nightBefore(s)}，不是 ${label(s.opens, false)} 晚上。`,
    `可以買 ${label(s.from)}到 ${label(s.to)}的車票（${lineOf(s.line).area}）。`,
    ...guess([s]),
    `${lineOf(s.line).source.checked} 查的，開賣前再看一次官網。`,
    `${PAGE_URL}?${saleQuery(s)}#sale`,
  ].join("\n");

export function payText(company: Company, booked: Day, trip: Day, d: Deadline): string {
  return `${payLine(company, booked, d)}\n沒付錢，座位會放掉。時間以訂票紀錄上寫的為準。\n${PAGE_URL}?${payQuery(company, booked, trip)}#pay`;
}
export function payLine(company: Company, booked: Day, d: Deadline): string {
  const r = PAY[company];
  if (d.kind === "wrong") return "";
  if (d.kind === "departure") return `${label(booked)}訂當天的${r.company}票，${r.sameDay}付完`;
  return `${label(booked)}訂的${r.company}票，${payBy(company, d.by)}`;
}
