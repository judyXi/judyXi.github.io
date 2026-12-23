// 這頁的圖：紅包、色塊鈔票、換鈔櫃台。鈔票只畫顏色和面額，不照真鈔畫。貓是插圖。
import { NOTES, sheets, type Counts, type Note } from "./money";

/** 三種鈔票的顏色：底色、深色字。頁面、存圖、縮圖共用 */
export const NOTE_COLOR: Record<Note, { bg: string; ink: string; edge: string }> = {
  1000: { bg: "#C4DAF0", ink: "#1E4A80", edge: "#7FA8D3" },
  500: { bg: "#EED7AE", ink: "#6B4312", edge: "#C79B58" },
  100: { bg: "#F9C3C6", ink: "#96202F", edge: "#DE8089" },
};

/** 布偶貓插圖，786×731。趴的那條線在 y=529，線以下只留兩隻前腳 */
export type Mood = "calm" | "glad" | "worry";
const MOODS: Mood[] = ["calm", "glad", "worry"];
export const CAT = { w: 786, h: 731, edge: 529, src: (m: Mood) => `/images/red-envelope/cat-${m}.webp` };

/** 趴在卡片上緣的貓，跟著預算換表情。三張一起載入，換的時候不會閃 */
export function Cat({ mood, className }: { mood: Mood; className?: string }) {
  return (
    <svg viewBox={`0 0 ${CAT.w} ${CAT.h}`} className={className} data-mood={mood} aria-hidden="true">
      {MOODS.map((m) => <image key={m} href={CAT.src(m)} width={CAT.w} height={CAT.h} visibility={m === mood ? "visible" : "hidden"} />)}
    </svg>
  );
}

/** 一張色塊鈔票 */
export const NoteTag = ({ note, className = "" }: { note: Note; className?: string }) => (
  <span className={`re-note ${className}`} data-n={note} aria-hidden="true">{note}</span>
);

const LAYERS = 12;
/** 袋口露出來的那幾張，由後到前。張數多就挑幾張代表，每種至少留一張 */
export function layers(c: Counts): Note[] {
  const n = sheets(c);
  if (n <= LAYERS) return NOTES.flatMap((k) => Array<Note>(c[k]).fill(k));
  const share = NOTES.map((k) => (c[k] ? Math.max(1, Math.round((c[k] / n) * LAYERS)) : 0));
  while (share.reduce((a, b) => a + b, 0) > LAYERS) share[share.indexOf(Math.max(...share))]--;
  return NOTES.flatMap((k, i) => Array<Note>(share[i]).fill(k));
}

/** 一個紅包，裝了幾張就露出幾張。塞很多會鼓起來 */
export function Envelope({ counts, className }: { counts: Counts; className?: string }) {
  const list = layers(counts);
  const n = sheets(counts);
  const step = list.length > 1 ? Math.min(3.2, 17 / (list.length - 1)) : 0;
  const fat = n > 30 ? 5 : n > LAYERS ? 3 : 0;
  return (
    <svg viewBox="0 0 64 84" className={className} aria-hidden="true">
      {list.map((k, i) => (
        <rect key={i} className="re-peek" x={11 + (i % 2)} y={24 - 9 - (list.length - 1 - i) * step} width="40" height="34" rx="1.6" fill={NOTE_COLOR[k].bg} stroke={NOTE_COLOR[k].edge} strokeWidth="1" />
      ))}
      {fat > 0 && <rect x="8" y="25" width={48 + fat} height="56" rx="4" fill="#7E1B17" />}
      <rect x="7" y="24" width="49" height="57" rx="4" fill="#CF3A30" />
      <path d="M7 28a4 4 0 0 1 4-4h41a4 4 0 0 1 4 4c-6 11-15 15-24.5 15S13 39 7 28z" fill="#A92820" />
      <circle cx="31.5" cy="43" r="7.5" fill="#F6C055" />
      <path d="M31.5 38.2l4.8 4.8-4.8 4.8-4.8-4.8z" fill="#A92820" />
      <path d="M13 74h37" stroke="#E8685C" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** 一疊綁好的新鈔 */
function Stack({ x, y, note, n }: { x: number; y: number; note: Note; n: number }) {
  const c = NOTE_COLOR[note];
  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`translate(${i % 2 ? 3 : 0} ${-13 * (i + 1)})`}>
          <rect width="66" height="13" rx="2" fill={c.bg} stroke={c.edge} strokeWidth="1.5" />
          <path d="M2 5h62M2 9h62" stroke={c.edge} strokeWidth="1" opacity=".6" />
          <rect x="24" y="-.5" width="18" height="14" fill="#FFFDF6" stroke={c.edge} strokeWidth="1" />
        </g>
      ))}
    </g>
  );
}

/** 換鈔櫃台：貓行員趴在桌邊，旁邊是綁好的新鈔。桌面在 y=236，圖的下半段會疊在櫃台上 */
export function Teller({ className, cat = CAT.src("calm") }: { className?: string; cat?: string }) {
  return (
    <svg viewBox="0 0 360 300" className={className} aria-hidden="true">
      <path d="M118 236V120a106 106 0 0 1 212 0v116z" fill="#FCEADF" />
      <path d="M118 236V120a106 106 0 0 1 212 0v116" fill="none" stroke="#E9A48F" strokeWidth="7" />
      <g stroke="#E9A48F" strokeWidth="3"><path d="M190 14v22M258 14v22" /></g>
      <rect x="170" y="34" width="108" height="42" rx="7" fill="#A92820" />
      <rect x="174.5" y="38.5" width="99" height="33" rx="4.5" fill="none" stroke="#F6C055" strokeWidth="1.8" />
      <text x="224" y="64" textAnchor="middle" fontSize="25" fontWeight="700" letterSpacing="5" fill="#FFF1D2" fontFamily="'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif" dx="2.5">換鈔</text>
      <Stack x={14} y={236} note={1000} n={4} />
      <Stack x={60} y={236} note={100} n={2} />
      <image href={cat} x="112" y={236 - 224 * (CAT.edge / CAT.w)} width="224" height={(224 * CAT.h) / CAT.w} />
    </svg>
  );
}

/** 空白時的說明圖：同樣拿 1,200 元，左邊拆錯，兩包都不對；右邊剛好各 600 */
export function PairOf600({ good }: { good: boolean }) {
  const c = (a: number, b: number, d: number): Counts => ({ 1000: a, 500: b, 100: d });
  const pair: [Counts, string][] = good ? [[c(0, 1, 1), "600"], [c(0, 1, 1), "600"]] : [[c(1, 0, 0), "1,000"], [c(0, 0, 2), "200"]];
  return (
    <span className="re-pair" data-good={good} aria-hidden="true">
      {pair.map(([counts, say], i) => <span key={i}><Envelope counts={counts} /><b>{say}</b></span>)}
    </span>
  );
}
