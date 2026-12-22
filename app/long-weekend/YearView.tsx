"use client";

import { memo } from "react";
import { ChevronDown } from "lucide-react";
import { FIRST, LAST, dateOf, day, holidayName, isOff, isWorkday, label, monthOf, range, weekday, type Day } from "./calendar";
import { hold } from "./hooks";
import type { Break } from "./plan";

const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const from = day(`2027-${String(i + 1).padStart(2, "0")}-01`);
  const to = i === 11 ? LAST : day(`2027-${String(i + 2).padStart(2, "0")}-01`) - 1;
  return { month: i + 1, days: range(from, to) };
});
const SHORT: Record<string, string> = {
  開國紀念日: "元旦",
  農曆除夕: "除夕",
  和平紀念日: "228",
  "孔子誕辰紀念日/教師節": "教師節",
  臺灣光復暨金門古寧頭大捷紀念日: "光復節",
  行憲紀念日: "行憲",
};
const short = (d: Day) => {
  const n = holidayName(d);
  return n ? (SHORT[n] ?? n) : "";
};

type Props = {
  leaves: ReadonlySet<Day>;
  breaks: Break[];
  today: Day;
  open: number | null;
  onOpen: (month: number | null) => void;
  onToggle: (d: Day) => void;
};

/** 全年一張看完；點一個月會展開成月曆，點上班日就能自己加、自己拿掉 */
export const YearView = memo(function YearView({ leaves, breaks, today, open, onOpen, onToggle }: Props) {
  const inBreak = new Set(breaks.flatMap((b) => range(Math.max(b.start, FIRST), Math.min(b.end, LAST))));
  const kind = (d: Day) => (leaves.has(d) ? "lw-leave" : holidayName(d) ? "lw-off" : isOff(d) ? "lw-week" : "lw-work");
  return (
    <div className="lw-year">
      {MONTHS.map(({ month, days }) => {
        const mine = days.filter((d) => leaves.has(d));
        const isOpen = open === month;
        return (
          <div key={month} className={isOpen ? "lw-month lw-month-open" : "lw-month"}>
            <button type="button" className="lw-row" aria-expanded={isOpen} aria-controls={`lw-m${month}`} onClick={(e) => hold(e.currentTarget, () => onOpen(isOpen ? null : month))}>
              <span className="lw-row-name">{month} 月</span>
              <span className="lw-dots" aria-hidden="true">
                {days.map((d) => (
                  <i key={d} className={`${kind(d)}${inBreak.has(d) ? " lw-in" : ""}${d < today ? " lw-past" : ""}`} />
                ))}
              </span>
              <ChevronDown size={16} aria-hidden="true" className="lw-row-arrow" />
              <span className="sr-only">{mine.length ? `，要請 ${mine.map((d) => dateOf(d)).join("、")} 日` : "，沒有請假"}</span>
            </button>
            {isOpen && (
              <div id={`lw-m${month}`} className="lw-grid" role="group" aria-label={`${month} 月月曆`}>
                {"日一二三四五六".split("").map((w) => (
                  <span key={w} className="lw-head" aria-hidden="true">
                    {w}
                  </span>
                ))}
                {days.map((d, i) => {
                  const style = i === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined;
                  const cls = `lw-cell ${kind(d)}${inBreak.has(d) ? " lw-in" : ""}`;
                  const text = (
                    <>
                      <b>{dateOf(d)}</b>
                      <small>{leaves.has(d) ? "請" : short(d)}</small>
                    </>
                  );
                  return isWorkday(d) ? (
                    <button
                      key={d}
                      type="button"
                      style={style}
                      className={cls}
                      aria-pressed={leaves.has(d)}
                      aria-label={`${label(d)}${leaves.has(d) ? "，已排請假" : "，上班日"}`}
                      disabled={d <= today && !leaves.has(d)}
                      onClick={(e) => hold(e.currentTarget, () => onToggle(d))}
                    >
                      {text}
                    </button>
                  ) : (
                    <span key={d} style={style} className={cls} aria-label={`${label(d)}${holidayName(d) ?? "週末"}`} role="img">
                      {text}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});
export const monthOfFirst = (leaves: Day[]): number => (leaves.length ? monthOf(leaves[0]) : 2);
