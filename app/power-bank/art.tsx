// 這頁的圖：布偶貓安檢員和規則小圖示。貓是插圖，頁面和分享縮圖共用。
import type { Level } from "./check";

// 布偶貓插圖（786×731，趴的那條線在 y=529，線以下只留兩隻前腳）。四種心情各一張。
const MOODS: Level[] = ["wait", "can", "ask", "no"];
export const CAT_SRC = (mood: Level) => `/images/power-bank/cat-${mood}.webp`;

/** 趴在行動電源上緣的貓。四張一起載入，換心情時不會閃一下 */
export function Cat({ mood, className, src = CAT_SRC }: { mood: Level; className?: string; src?: (mood: Level) => string }) {
  return (
    <svg viewBox="0 0 786 731" className={className} aria-hidden="true">
      {MOODS.map((m) => (
        <image key={m} href={src(m)} width="786" height="731" visibility={m === mood ? "visible" : "hidden"} />
      ))}
    </svg>
  );
}

const pic = { fill: "none", stroke: "currentColor", strokeWidth: 3.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** 四條一定要記的規則 */
export function RuleIcon({ kind, className }: { kind: "carry" | "check" | "plug" | "two"; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {kind === "carry" && (
        <g {...pic}>
          <path d="M12 22c0-8 5-12 12-12s12 4 12 12v18H12z" />
          <path d="M19 10c0-4 2-6 5-6s5 2 5 6M18 28h12v7H18z" />
        </g>
      )}
      {kind === "check" && (
        <g {...pic}>
          <path d="M13 15h22v25H13zM19 15V7h10v8M20 22v11M28 22v11M17 40v3M31 40v3" />
          <path d="M6 6l36 36" stroke="#C4361F" strokeWidth="4.5" />
        </g>
      )}
      {kind === "plug" && (
        <g {...pic}>
          <path d="M27 5L15 26h9l-3 17 13-22h-9z" />
          <path d="M6 6l36 36" stroke="#C4361F" strokeWidth="4.5" />
        </g>
      )}
      {kind === "two" && (
        <g {...pic}>
          <rect x="7" y="12" width="14" height="26" rx="3.5" />
          <rect x="27" y="12" width="14" height="26" rx="3.5" />
          <path d="M12 7h4M32 7h4M14 21v8M34 21v8" />
        </g>
      )}
    </svg>
  );
}

/** 通過／等一下／停 */
export function Mark({ level, className }: { level: Exclude<Level, "wait">; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {level === "can" && <path d="M4.5 12.5l5 5 10-11" />}
      {level === "ask" && <path d="M8 8.5c0-2.6 1.8-4 4-4s4 1.5 4 3.7c0 2.9-4 3.2-4 6.3M12 19.4v.1" />}
      {level === "no" && <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" />}
    </svg>
  );
}
