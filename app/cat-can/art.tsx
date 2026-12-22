// 盤子、碗、罐頭、記仇的正字。貓不在這裡，貓是圖片。
import { memo } from "react";
import { dice } from "./game";
import { pathOf, type Pt, type Ring } from "./slice";

export const MEAT = { top: "#B9674C", side: "#86402E", light: "#CC8265", bits: ["#E39A4E", "#8FA95B", "#D99A7C", "#9A4F3A"] } as const;

type Meat = { outer: Ring; holes: readonly Ring[] };

const FLECKS = (() => {
  const r = dice(20);
  return Array.from({ length: 46 }, (_, i) => ({ x: 34 + r() * 332, y: 34 + r() * 332, w: 3.5 + r() * 5, h: 2.5 + r() * 2.5, a: Math.round(r() * 180), c: MEAT.bits[i % MEAT.bits.length] }));
})();

/** 一塊肉：下面是厚度，上面是平的切面加幾顆料。料的位置跟著盤子固定，切開後兩邊對得起來 */
export const MeatPiece = memo(function MeatPiece({ meat, id }: { meat: Meat; id: string }) {
  const d = pathOf(meat);
  return (
    <>
      <path d={d} fill={MEAT.side} fillRule="evenodd" transform="translate(0 9)" />
      <path d={d} fill={MEAT.top} fillRule="evenodd" />
      <clipPath id={id}>
        <path d={d} clipRule="evenodd" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M30 150C90 60 200 30 330 70C240 70 130 110 70 220Z" fill={MEAT.light} opacity=".55" />
        {FLECKS.map((f, i) => (
          <ellipse key={i} cx={f.x} cy={f.y} rx={f.w} ry={f.h} fill={f.c} transform={`rotate(${f.a} ${f.x} ${f.y})`} />
        ))}
      </g>
    </>
  );
});

export function Plate() {
  return (
    <>
      <ellipse cx="200" cy="209" rx="196" ry="191" fill="#C98F4C" opacity=".55" />
      <circle cx="200" cy="200" r="194" fill="#FFFDF6" />
      <circle cx="200" cy="200" r="194" fill="none" stroke="#D8E5DE" strokeWidth="7" />
      <circle cx="200" cy="200" r="172" fill="none" stroke="#E9F0EB" strokeWidth="5" />
    </>
  );
}

/** 碗裡的肉跟盤子上同一個比例，所以誰多誰少看得出來 */
export function BowlMeat({ parts }: { parts: { outer: Ring; holes: readonly Ring[]; at: Pt }[] }) {
  const xs = parts.flatMap((p) => p.outer.map((q) => q[0] + p.at[0]));
  const ys = parts.flatMap((p) => p.outer.map((q) => q[1] + p.at[1]));
  if (!xs.length) return null;
  const [x0, x1, y1] = [Math.min(...xs), Math.max(...xs), Math.max(...ys)];
  return (
    <g transform={`translate(60 ${BOWL_FLOOR}) scale(${BOWL_SCALE}) translate(${-(x0 + x1) / 2} ${-y1})`}>
      {parts.map((p, i) => (
        <g key={i} transform={`translate(${p.at[0]} ${p.at[1]})`}>
          <path d={pathOf(p)} fill={MEAT.side} transform="translate(0 12)" fillRule="evenodd" />
          <path d={pathOf(p)} fill={MEAT.top} fillRule="evenodd" />
        </g>
      ))}
    </g>
  );
}
/** 碗的 120×74 格裡，肉縮多小、底放在哪個高度。飛過去的動畫也用這兩個數字 */
export const BOWL_SCALE = 0.27;
export const BOWL_FLOOR = 46;

export function Bowl({ children, color = "#3C7FA6" }: { children?: React.ReactNode; color?: string }) {
  return (
    <svg viewBox="0 0 120 74" className="cc-bowl-svg" aria-hidden="true" overflow="visible">
      <ellipse cx="60" cy="24" rx="56" ry="15" fill="#F9F3E4" />
      <ellipse cx="60" cy="25" rx="48" ry="11" fill="#D9CDB4" />
      {children}
      <path d="M4 24C5 52 22 71 60 71S115 52 116 24C112 36 90 40 60 40S8 36 4 24Z" fill={color} />
      <path d="M4 24C5 52 22 71 60 71C30 66 16 52 13 32C8 29 5 27 4 24Z" fill="#000" opacity=".12" />
    </svg>
  );
}

/** 正字的五筆 */
const STROKES = ["M4 5H28", "M16 5V29", "M16 16H27", "M8 15V29", "M2 29H30"];
export function Tally({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  const marks = Array.from({ length: Math.ceil(n / 5) }, (_, i) => Math.min(5, n - i * 5));
  return (
    <span className={className} role="img" aria-label={`記了 ${n} 筆`}>
      {marks.map((k, i) => (
        <svg key={i} viewBox="0 0 32 34" aria-hidden="true">
          {STROKES.slice(0, k).map((d, j) => (
            <path key={j} d={d} fill="none" stroke="currentColor" strokeWidth="4.4" strokeLinecap="round" />
          ))}
        </svg>
      ))}
    </span>
  );
}
export const TALLY_STROKES = STROKES;

export function Can({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 150 120" className={className} aria-hidden="true">
      <path d="M12 34V88C12 104 40 114 75 114S138 104 138 88V34Z" fill="#D5402B" />
      <path d="M12 34V88C12 104 40 114 75 114C52 108 34 100 30 84V34Z" fill="#000" opacity=".12" />
      <path d="M12 50C30 62 120 62 138 50V80C120 92 30 92 12 80Z" fill="#FFF3D6" />
      <path d="M52 72C60 60 80 60 92 70L104 62V84L92 77C80 86 60 85 52 72Z" fill="#2F6B52" />
      <circle cx="64" cy="71" r="2.6" fill="#FFF3D6" />
      <ellipse cx="75" cy="34" rx="63" ry="20" fill="#E9E4D6" />
      <ellipse cx="75" cy="34" rx="54" ry="15.500" fill="#CFC8B6" />
      <path d="M75 27C84 14 104 10 112 15C116 20 104 30 84 34Z" fill="none" stroke="#9B9482" strokeWidth="6" strokeLinejoin="round" />
    </svg>
  );
}
