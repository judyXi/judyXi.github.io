"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { dateOf, holidayName, isWeekend, label, range, weekChar } from "./calendar";
import { lengthOf, type Break } from "./plan";
import { copyText } from "./hooks";

export const IMG = "/images/long-weekend";

/** 連休越長，貓躺得越長。頭和尾巴是圖，中間那段會跟著拉長 */
export function LongCat({ days, say, quiet = false, onPoke }: { days: number; say?: string; quiet?: boolean; onPoke?: () => void }) {
  const body = (
    <span className="lw-cat" aria-hidden="true">
      {/* eslint-disable @next/next/no-img-element -- 高度跟著天數變，不需要多種尺寸 */}
      <img src={`${IMG}/cat-head.webp`} width={497} height={300} alt="" draggable={false} />
      <i style={{ backgroundImage: `url(${IMG}/cat-body.webp)` }} />
      <img src={`${IMG}/cat-tail.webp`} width={487} height={300} alt="" draggable={false} />
      {/* eslint-enable @next/next/no-img-element */}
    </span>
  );
  return (
    <span className={quiet ? "lw-catbox lw-quiet" : "lw-catbox"} style={{ "--n": days } as React.CSSProperties}>
      {say && (
        <span className="lw-say" aria-hidden="true">
          {say}
        </span>
      )}
      {onPoke ? (
        <button type="button" className="lw-poke" onClick={onPoke} aria-label={`躺了 ${days} 天的貓，摸一下`}>
          {body}
        </button>
      ) : (
        body
      )}
    </span>
  );
}

/** 貓底下那排日期：綠色公告放假、米色週末、紅色是要請的 */
export function DayStrip({ b }: { b: Break }) {
  const n = lengthOf(b);
  const size = n <= 18 ? "" : n <= 34 ? " lw-tight" : " lw-tiny";
  return (
    <span className={`lw-days${size}`} style={{ "--n": n } as React.CSSProperties} aria-hidden="true">
      {range(b.start, b.end).map((d) => {
        const leave = b.leaves.includes(d);
        return (
          <span key={d} className={`lw-day ${leave ? "lw-leave" : holidayName(d) ? "lw-off" : "lw-week"}`}>
            <small>{leave ? "請" : weekChar(d)}</small>
            <b>{dateOf(d)}</b>
          </span>
        );
      })}
    </span>
  );
}

const POKES = ["喵？", "再請一天嘛", "別吵，在躺", "呼嚕呼嚕", "主管來了叫我"];
export function quip(days: number): string {
  if (days <= 3) return "翻個身就沒了";
  if (days <= 5) return "剛躺熱";
  if (days <= 8) return "可以睡到自然醒";
  if (days <= 10) return "出國都夠了";
  if (days <= 13) return "躺到忘記密碼";
  if (days <= 20) return "同事會想我嗎";
  return "我還有工作嗎";
}

/** quiet：好幾段一起列的時候，貓小一點、摸了才講話 */
export function CatStrip({ b, quiet = false }: { b: Break; quiet?: boolean }) {
  const [said, setSaid] = useState(-1);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const days = lengthOf(b);
  return (
    <div className="lw-strip">
      <LongCat
        days={days}
        quiet={quiet}
        say={said >= 0 ? POKES[said % POKES.length] : quiet ? undefined : quip(days)}
        onPoke={() => {
          setSaid((x) => x + 1);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setSaid(-1), 2600);
        }}
      />
      <DayStrip b={b} />
      <span className="sr-only">
        {range(b.start, b.end)
          .map((d) => `${label(d)}${b.leaves.includes(d) ? "請假" : (holidayName(d) ?? (isWeekend(d) ? "週末" : ""))}`)
          .join("、")}
      </span>
    </div>
  );
}

/** 複製按鈕。連點、換內容都不會卡在「複製好了」 */
export function CopyButton({ text, name, className = "lw-btn" }: { text: () => string; name: string; className?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const [plain, setPlain] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={async () => {
          const t = text();
          const ok = await copyText(t);
          setState(ok ? "ok" : "fail");
          setPlain(ok ? "" : t);
          window.clearTimeout(timer.current);
          if (ok) timer.current = window.setTimeout(() => setState("idle"), 2200);
        }}
      >
        {state === "ok" ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
        <span aria-live="polite">{state === "ok" ? "複製好了" : name}</span>
      </button>
      {state === "fail" && (
        <label className="lw-fallback">
          這個瀏覽器不給複製，長按下面的字自己選：
          <textarea readOnly value={plain} rows={6} onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
    </>
  );
}
