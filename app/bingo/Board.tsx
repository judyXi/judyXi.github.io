"use client";

import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { LINE, STAMPS, burst, tilt, type Shape } from "./art";
import { CELLS, SIDE, faceOf, has, linesOf, plain, type Card, type Talk } from "./rules";
import { LINE_WIDTH, lineEnds } from "./card";
import type { DeckId } from "./decks";
import { LEADING, fitCell } from "./text";

/** 網頁上一格的高 ÷ 寬。跟 bingo.css 的 .bn-cell 一樣 */
export const CELL_RATIO = 0.94;

export function Shapes({ list }: { list: Shape[] }) {
  return list.map((s, i) => (
    <path key={i} d={s.d} opacity={s.alpha} {...(s.line ? { fill: "none", stroke: "currentColor", strokeWidth: s.line, strokeLinecap: "round" as const, strokeLinejoin: "round" as const } : { fill: "currentColor" })} />
  ));
}

/** 一格裡的字。跟存出來的圖用同一套斷行 */
export function CellText({ text, own, ratio = CELL_RATIO }: { text: string; own: boolean; ratio?: number }) {
  const fit = fitCell(text, own, ratio);
  return (
    <span className="bn-text" style={{ fontSize: `calc(var(--cw) * ${fit.size.toFixed(4)} / var(--bn-tz, 1))`, lineHeight: LEADING }} aria-hidden="true">
      {fit.lines.map((l, i) => (
        <span key={i}>{l}</span>
      ))}
    </span>
  );
}

const spark = burst(12);
export function Burst({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 100 100" aria-hidden="true">
      <path d={spark.lines} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
      <path d={spark.dots} fill="currentColor" />
    </svg>
  );
}

type Props = {
  deck: DeckId;
  card: Card;
  talk: Talk;
  /** 差這一格就連線 */
  near: number | null;
  editing: boolean;
  /** 朋友出的題目，只能蓋不能寫 */
  apart: boolean;
  ready: boolean;
  onPress: (i: number) => void;
};

export default function Board({ deck, card, talk, near, editing, apart, ready, onPress }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const lit = linesOf(card.marks);
  const ends = lineEnds(card.marks);

  /** 鍵盤：方向鍵在格子之間走 */
  function walk(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: SIDE, ArrowUp: -SIDE }[e.key];
    const cells = [...(box.current?.querySelectorAll<HTMLButtonElement>(".bn-cell") ?? [])];
    const at = cells.indexOf(document.activeElement as HTMLButtonElement);
    if (!step || at < 0) return;
    const to = at + step;
    e.preventDefault();
    if (to < 0 || to >= CELLS || (Math.abs(step) === 1 && Math.floor(to / SIDE) !== Math.floor(at / SIDE))) return;
    cells[to].focus();
  }

  return (
    <div ref={box} className="bn-grid" role="group" aria-label="五乘五的賓果格子" data-editing={editing || undefined} onKeyDown={walk}>
      {Array.from({ length: CELLS }, (_, i) => {
        const face = faceOf(deck, card.edits, i);
        const on = has(card.marks, i);
        const words = plain(face);
        const { turn, dx, dy } = tilt(i);
        const hit = talk.cell === i;
        return (
          <button
            key={i}
            type="button"
            className="bn-cell"
            data-on={on || undefined}
            data-near={(near === i && talk.kind === "stamp") || undefined}
            data-empty={!words || undefined}
            aria-pressed={editing ? undefined : on}
            aria-label={editing ? `改第 ${i + 1} 格：${words || "空白"}` : words || `第 ${i + 1} 格，${apart ? "朋友沒有寫" : "還沒寫"}`}
            disabled={!ready}
            onClick={() => onPress(i)}
          >
            {on && (
              // key 換掉，章才會重新蓋一次；一打開就有的章不演
              <svg key={hit ? talk.id : "old"} className={`bn-stamp ${hit ? "bn-slam" : ""}`} viewBox="0 0 100 100" style={{ "--turn": `${turn}deg`, "--dx": `${dx * 100}%`, "--dy": `${dy * 100}%` } as CSSProperties} aria-hidden="true">
                <Shapes list={STAMPS[deck]} />
              </svg>
            )}
            {words ? <CellText text={face.text} own={face.own} /> : !apart && <span className="bn-plus" aria-hidden="true">＋</span>}
            {editing && words && (
              <svg className="bn-pen" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 20l1-4.5L16 4.5a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z" fill="currentColor" />
              </svg>
            )}
          </button>
        );
      })}
      <svg className="bn-lines" viewBox={`0 0 ${SIDE} ${SIDE * CELL_RATIO}`} preserveAspectRatio="none" aria-hidden="true">
        {ends.map(([a, b], k) => {
          const fresh = talk.fresh.includes(lit[k]);
          return (
            <path
              key={`${lit[k]}-${fresh ? talk.id : 0}`}
              className={fresh ? "bn-draw" : undefined}
              d={`M${a[0]} ${a[1] * CELL_RATIO}L${b[0]} ${b[1] * CELL_RATIO}`}
              pathLength={1}
              fill="none"
              stroke={LINE}
              strokeWidth={LINE_WIDTH}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      {talk.fresh.length > 0 && talk.cell !== null && (
        <span key={talk.id} className="bn-boom" data-big={talk.fresh.length > 1 || undefined} style={{ left: `${((talk.cell % SIDE) + 0.5) * 20}%`, top: `${(Math.floor(talk.cell / SIDE) + 0.5) * 20}%` }} aria-hidden="true">
          <Burst />
          {talk.fresh.length > 1 && <Burst />}
          {talk.fresh.length > 1 && <Burst />}
        </span>
      )}
    </div>
  );
}
