// 洗衣機的圓窗：可以機洗就轉，洗程越輕轉越慢；只能手洗就換成一盆水；不能洗就貼封條
import type { Level } from "./read";

const SHIRT = "M-9 -17Q0 -9 9 -17L20 -11L25 1L16 5L13 1V18H-13V1L-16 5L-25 1L-20 -11Z";

export function Drum({ level, cycle, className }: { level: Level; cycle: 0 | 1 | 2 | null; className?: string }) {
  if (level === "hand") {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
        <ellipse cx="60" cy="66" rx="52" ry="9" fill="#17383C" />
        <g className="cl-dip">
          <g transform="translate(60 56) scale(1.28)"><path d={SHIRT} fill="#F0725C" /></g>
          <path d="M47 -12L45 22Q44 34 46 44H74L76 28Q76 22 73 18L69 -12Z" fill="#F9D7BD" />
          <path d="M48 22Q39 28 38 41" stroke="#F9D7BD" strokeWidth="9" strokeLinecap="round" fill="none" />
          <path d="M53 34V44M60 35V45M67 34V44" stroke="#C98D6B" strokeWidth="2.4" strokeLinecap="round" />
        </g>
        <path d="M6 66Q60 82 114 66L102 109Q100 116 93 116H27Q20 116 18 109Z" fill="#2B7F95" />
        <path d="M6 66Q60 82 114 66" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
        <g fill="#fff"><circle cx="25" cy="66" r="7" /><circle cx="36" cy="70" r="5" /><circle cx="86" cy="70" r="7" /><circle cx="98" cy="66" r="5" /></g>
      </svg>
    );
  }
  const wet = level === "can";
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <circle cx="60" cy="60" r="57" fill="#EAF1F0" />
      <circle cx="60" cy="60" r="45" fill="#17383C" />
      <clipPath id="cl-glass"><circle cx="60" cy="60" r="45" /></clipPath>
      <g clipPath="url(#cl-glass)">
        {wet && <path d="M0 74Q15 66 30 74T60 74T90 74T120 74V120H0Z" fill="#5FB9CB" />}
        <g className={wet ? "cl-spin" : undefined} data-cycle={cycle ?? undefined}>
          <g transform="translate(60 60)">
            <g transform={wet ? "translate(-15 8) rotate(-18)" : "translate(-7 20) rotate(-12)"}><path d={SHIRT} fill="#F0725C" /></g>
            <g transform={wet ? "translate(17 -10) rotate(150) scale(.82)" : "translate(15 26) rotate(24) scale(.8)"}><path d={SHIRT} fill="#FFD56B" /></g>
          </g>
        </g>
        {wet && <g fill="#fff" fillOpacity=".9"><circle cx="38" cy="75" r="6" /><circle cx="48" cy="80" r="4" /><circle cx="80" cy="74" r="7" /><circle cx="70" cy="79" r="4" /></g>}
        <path d="M28 40Q38 24 56 22" stroke="#fff" strokeOpacity=".45" strokeWidth="6" strokeLinecap="round" fill="none" />
      </g>
      {level === "no" && (
        <g strokeWidth="15" stroke="#FFD56B">
          <path d="M20 26L100 94M100 26L20 94" />
          <path d="M20 26L100 94M100 26L20 94" stroke="#1D3336" strokeWidth="15" strokeDasharray="7 11" strokeOpacity=".82" />
        </g>
      )}
      {(level === "wait" || level === "ask") && (
        <path d="M47 44Q47 30 61 30T75 43Q75 52 66 56Q61 59 61 67M61 80V80.5" stroke="#fff" strokeWidth="8" strokeLinecap="round" fill="none" />
      )}
    </svg>
  );
}

/** 結論前面的小記號 */
export function Mark({ level, className }: { level: Level; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      {level === "can" && <path d="M4 12.5l5.5 5.5L20.5 6.5" />}
      {(level === "no" || level === "hand") && <path d="M5 5l14 14M19 5L5 19" />}
      {(level === "ask" || level === "wait") && <path d="M8 8.4c0-2.6 1.8-4 4-4s4 1.5 4 3.7c0 2.9-4 3.2-4 6.3M12 19.4v.1" />}
    </svg>
  );
}
