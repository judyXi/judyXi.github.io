// 行事曆檔（.ics）和 Google 日曆連結。
// 開賣提醒用「台灣時間 0:00 開始」的行程，鬧鐘落在前一天晚上；連休用全天行程，結束日照規格寫「最後一天的隔天」。
import { iso, label, taipeiMidnight, type Day } from "./calendar";
import { HOLIDAY_NAMES, lineOf, nightBefore, opensAt, SALES, shortDay, type LineId, type Sale } from "./trains";
import { lengthOf, type Break } from "./plan";
import { PAY, payBy, type Company } from "./pay";

export const SITE = "https://judyxi.github.io";
export const PAGE_URL = `${SITE}/long-weekend`;

/** 前一天晚上 9 點、11 點 50 分各響一次（離 0:00 幾分鐘） */
export const ALARMS = [180, 10] as const;
const SALE_MINUTES = 30;

type Item = {
  uid: string;
  title: string;
  note: string;
  url?: string;
  /** 全天行程：頭尾都含 */
  days?: [Day, Day];
  /** 台灣時間這天的第 from 分鐘開始，長 minutes 分鐘 */
  at?: { day: Day; from: number; minutes: number };
  alarms?: { minutes: number; text: string }[];
};

export const saleTitle = (s: Sale): string => {
  const line = lineOf(s.line);
  const where = s.line === "thsr" ? "高鐵" : s.holiday === "cny" ? (s.line === "tra-east" ? "台鐵東部、跨線" : "台鐵西部") : "台鐵";
  return `${where}${HOLIDAY_NAMES[s.holiday]}車票 0:00 開賣（先登入 ${line.company === "高鐵" ? "T-EX" : "e訂通"}）`;
};
export const saleNote = (s: Sale): string => {
  const line = lineOf(s.line);
  return [
    `台灣時間 ${shortDay(s.opens)}凌晨 0:00 開賣，就是 ${nightBefore(s)}。`,
    `可以買 ${label(s.from)}到 ${label(s.to)}的車票。適用：${line.area}。`,
    ...(line.clock ? ["高鐵年度表只寫日期，零時是照 2026 春節和 2027 元旦的做法。"] : []),
    `日期可能調整，開賣前再看一次官網：${line.source.url}`,
    `${line.source.name}，${line.source.checked} 查證。`,
  ].join("\n");
};

const saleItem = (s: Sale): Item => ({
  uid: `sale-${s.line}-${s.holiday}-${iso(s.opens)}`,
  title: saleTitle(s),
  note: saleNote(s),
  url: PAGE_URL,
  at: { day: s.opens, from: 0, minutes: SALE_MINUTES },
  alarms: ALARMS.map((m) => ({ minutes: m, text: m > 60 ? `今晚 12 點，${saleTitle(s)}` : `再 ${m} 分鐘，${saleTitle(s)}` })),
});
export const breakTitle = (b: Break): string => `連休 ${lengthOf(b)} 天（請假 ${b.leaves.length} 天）`;
export const breakNote = (b: Break): string => `要請：${b.leaves.map((d) => label(d)).join("、")}\n放假日照人事總處 116 年辦公日曆，請假日是推算的建議，記得先跟公司確認。\n${PAGE_URL}`;
const breakItem = (b: Break): Item => ({ uid: `break-${iso(b.start)}-${iso(b.end)}`, title: breakTitle(b), note: breakNote(b), url: PAGE_URL, days: [b.start, b.end] });


/** 付款期限那天晚上 8 點，中午 12 點先提醒一次 */
export const PAY_AT = 20 * 60;
const PAY_EARLY = 8 * 60;
export const payTitle = (c: Company): string => `今天要付${PAY[c].company}車票的錢`;
export const payNote = (c: Company, booked: Day, by: Day): string =>
  [`${label(booked)}訂的${PAY[c].company}票，${payBy(c, by)}。沒付錢，座位就會放掉。`, `查訂票紀錄：${PAY[c].record.url}`, "時間以訂票紀錄上寫的付款期限為準。", PAGE_URL].join("\n");
const payItem = (c: Company, booked: Day, by: Day): Item => ({
  uid: `pay-${c}-${iso(booked)}-${iso(by)}`,
  title: payTitle(c),
  note: payNote(c, booked, by),
  url: PAGE_URL,
  at: { day: by, from: PAY_AT, minutes: 30 },
  alarms: [
    { minutes: PAY_EARLY, text: payTitle(c) },
    { minutes: 0, text: `還沒付的話現在付：${payTitle(c)}` },
  ],
});

const compact = (d: Day) => iso(d).replaceAll("-", "");
const local = (d: Day, minutes: number) => {
  const t = new Date(d * 86_400_000 + minutes * 60_000).toISOString();
  return `${t.slice(0, 10).replaceAll("-", "")}T${t.slice(11, 19).replaceAll(":", "")}`;
};
const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** 規格規定一行最多 75 個位元組（中文字一個算 3），超過要折行，而且不能把一個字切成兩半 */
export function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let now = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 75) {
      out.push(now);
      now = " ";
      size = 1;
    }
    now += ch;
    size += n;
  }
  out.push(now);
  return out.join("\r\n");
}

function event(x: Item, stamp: string): string[] {
  const when = x.days
    ? [`DTSTART;VALUE=DATE:${compact(x.days[0])}`, `DTEND;VALUE=DATE:${compact(x.days[1] + 1)}`]
    : [`DTSTART;TZID=Asia/Taipei:${local(x.at!.day, x.at!.from)}`, `DTEND;TZID=Asia/Taipei:${local(x.at!.day, x.at!.from + x.at!.minutes)}`];
  return [
    "BEGIN:VEVENT",
    `UID:${x.uid}@judyxi.github.io`,
    `DTSTAMP:${stamp}`,
    ...when,
    `SUMMARY:${esc(x.title)}`,
    `DESCRIPTION:${esc(x.note)}`,
    ...(x.url ? [`URL:${x.url}`] : []),
    "TRANSP:TRANSPARENT",
    ...(x.alarms ?? []).flatMap((a) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(a.text)}`, `TRIGGER:${a.minutes ? `-PT${a.minutes}M` : "PT0S"}`, "END:VALARM"]),
    "END:VEVENT",
  ];
}

export function calendarFile(items: Item[], name: string, stamp = "20261223T000000Z"): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//judyxi.github.io//long-weekend//ZH-TW",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`,
    ...(items.some((x) => x.at)
      ? ["BEGIN:VTIMEZONE", "TZID:Asia/Taipei", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0800", "TZOFFSETTO:+0800", "TZNAME:CST", "END:STANDARD", "END:VTIMEZONE"]
      : []),
    ...items.flatMap((x) => event(x, stamp)),
    "END:VCALENDAR",
  ]
    .map(fold)
    .join("\r\n")
    .concat("\r\n");
}

// ── 放在網站上的檔案。固定網址，LINE 換到 Safari 也打得開 ──
export const saleFile = (s: Sale): string => `${s.line}-${s.holiday}.ics`;
/** 從這一檔開始，後面每一檔都放進去 */
export const restFile = (s: Sale): string => `${s.line}-${s.holiday}-all.ics`;

/** 網站上所有的檔案。已經開賣的不做 */
export function files(now: number): Map<string, string> {
  const out = new Map<string, string>();
  const ids: LineId[] = ["thsr", "tra-west", "tra-east"];
  for (const id of ids) {
    const list = SALES.filter((s) => s.line === id && opensAt(s) > now).sort((a, b) => a.opens - b.opens);
    list.forEach((s, i) => {
      out.set(saleFile(s), calendarFile([saleItem(s)], saleTitle(s)));
      out.set(restFile(s), calendarFile(list.slice(i).map(saleItem), `2027 ${lineOf(id).company}連假開賣`));
    });
  }
  return out;
}
/** 自己排的連休，在手機上當場做出來 */
export const breaksFile = (breaks: Break[]): string => calendarFile(breaks.map(breakItem), "2027 連休");

export const payFile = (c: Company, booked: Day, by: Day): string => calendarFile([payItem(c, booked, by)], payTitle(c));

// ── Google 日曆 ────────────────────────────────────────
const google = (title: string, dates: string, note: string) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: title, dates, details: note, ctz: "Asia/Taipei" })}`;
export const googleSale = (s: Sale): string => google(saleTitle(s), `${local(s.opens, 0)}/${local(s.opens, SALE_MINUTES)}`, saleNote(s));
export const googleBreak = (b: Break): string => google(breakTitle(b), `${compact(b.start)}/${compact(b.end + 1)}`, breakNote(b));

export const googlePay = (c: Company, booked: Day, by: Day): string => google(payTitle(c), `${local(by, PAY_AT)}/${local(by, PAY_AT + 30)}`, payNote(c, booked, by));
/** 提醒響的時間已經過了，就不用再給行事曆按鈕 */
export const payRemindAt = (by: Day): number => taipeiMidnight(by) + PAY_AT * 60_000;
