"use client";

import { useRef, useState } from "react";
import { Minus, Plus, Settings2, Undo2 } from "lucide-react";
import Sheet from "../Sheet";
import { Fit } from "../Fit";
import { sound } from "../sound";
import { PUZZLES } from "./bank";
import { change, useGameKeys, type GameProps } from "./Games";
import { MAX_TABLES, addScore, buzz, clearScores, judge, leaders, nextPuzzle, openAnswer, renameTable, setTableCount, undoScore } from "./rules";

export default function QuizGame({ data }: GameProps) {
  const q = data.quiz;
  const puzzle = PUZZLES.find((x) => x.id === q.puzzleId)!;
  const [board, setBoard] = useState(false);
  const at = useRef(0);
  const top = leaders(data);
  const first = q.first !== null ? data.tables[q.first] : null;

  function take(i: number) {
    if (q.open || first || q.wrong.includes(i) || !data.tables[i]) return;
    sound.start();
    sound.hit();
    at.current = Date.now();
    change((g) => buzz(g, i));
  }
  function say(right: boolean) {
    // 搶到的那一下連點，不要直接變成答對
    if (Date.now() - at.current < 400) return;
    at.current = Date.now();
    if (right) sound.good();
    else sound.bad();
    change((g) => judge(g, right));
  }
  function show() {
    at.current = Date.now();
    sound.start();
    sound.press();
    change(openAnswer);
  }
  function next() {
    if (Date.now() - at.current < 400) return;
    sound.start();
    sound.press();
    change((g) => nextPuzzle(g));
  }
  useGameKeys((e) => {
    const go = e.code === "Space" || e.key === "Enter" || e.key === "PageDown";
    if (board) return false;
    if (/^[0-9]$/.test(e.key)) take(e.key === "0" ? 9 : Number(e.key) - 1);
    else if (first && (go || e.code === "KeyO")) say(true);
    else if (first && (e.code === "KeyX" || e.key === "Backspace")) say(false);
    else if (q.open && go) next();
    else if (!q.open && !first && e.code === "KeyA") show();
    else if (e.code === "KeyZ") change(undoScore);
    // 還沒有人搶的時候按空白鍵，不要手滑把答案打開
    else if (!go) return false;
  });

  return (
    <div className="ld-qz">
      <div className="ld-qz-top" data-open={q.open ? "" : undefined}>
        <p className="ld-qz-kind">
          {puzzle.kind}・{[...puzzle.answer].length} 個字
        </p>
        <div className="ld-qz-emoji" role="img" aria-label="用小圖拼成的題目">
          <Fit text={puzzle.emoji} className="ld-fill" />
        </div>
        <div className="ld-qz-say" aria-live="polite">
          {q.open ? (
            <>
              <Fit text={puzzle.answer} className="ld-fill" />
              <p>{puzzle.why}</p>
            </>
          ) : first ? (
            <Fit text={`${first.name}先！`} className="ld-fill" />
          ) : (
            <Fit text={q.wrong.length ? "答錯了，換別桌搶" : "想到就舉手"} className="ld-fill" cap={90} />
          )}
        </div>
        <div className="ld-qz-btns">
          {first && !q.open ? (
            <>
              <button type="button" onClick={() => say(false)}>
                答錯
              </button>
              <button type="button" className="ld-go" onClick={() => say(true)}>
                答對，加 1 分
              </button>
            </>
          ) : q.open ? (
            <button type="button" className="ld-go" onClick={next}>
              下一題
            </button>
          ) : (
            <button type="button" onClick={show}>
              沒人會，看答案
            </button>
          )}
        </div>
      </div>
      <div className="ld-qz-side">
        <p className="ld-qz-tip">{q.open ? "計分板" : first ? "等主持人判對錯" : "誰先舉手，就點那一桌"}</p>
        <ul className="ld-tables" data-n={data.tables.length > 12 ? "many" : data.tables.length > 6 ? "some" : "few"}>
          {data.tables.map((t, i) => (
            <li key={i}>
              <button type="button" onClick={() => take(i)} disabled={q.open || (!!first && q.first !== i) || q.wrong.includes(i)} data-first={q.first === i ? "" : undefined} data-top={top.includes(i) ? "" : undefined}>
                <span>{t.name}</span>
                <b>{t.score}</b>
                {top.includes(i) && <small>領先</small>}
              </button>
            </li>
          ))}
        </ul>
        <div className="ld-qz-tools">
          <button type="button" onClick={() => setBoard(true)}>
            <Settings2 size={18} aria-hidden="true" />
            桌數和分數
          </button>
          <button type="button" onClick={() => change(undoScore)} disabled={!data.undo.length}>
            <Undo2 size={18} aria-hidden="true" />
            復原上一次加分
          </button>
        </div>
      </div>
      {board && <Board data={data} onClose={() => setBoard(false)} />}
    </div>
  );
}

function Board({ data, onClose }: GameProps & { onClose: () => void }) {
  const [sure, setSure] = useState(false);
  const n = data.tables.length;
  return (
    <Sheet title="桌數和分數" onClose={onClose}>
      <div className="ld-stepper">
        <button type="button" onClick={() => change((g) => setTableCount(g, n - 1))} disabled={n <= 1} aria-label="少一桌">
          <Minus size={20} aria-hidden="true" />
        </button>
        <b>{n} 桌</b>
        <button type="button" onClick={() => change((g) => setTableCount(g, n + 1))} disabled={n >= MAX_TABLES} aria-label="多一桌">
          <Plus size={20} aria-hidden="true" />
        </button>
      </div>
      <ul className="ld-board">
        {data.tables.map((t, i) => (
          <li key={i}>
            <input value={t.name} onChange={(e) => change((g) => renameTable(g, i, e.target.value))} onBlur={(e) => !e.target.value.trim() && change((g) => renameTable(g, i, `第 ${i + 1} 桌`))} aria-label={`第 ${i + 1} 桌的名字`} maxLength={20} />
            <b>{t.score}</b>
            {[-1, 1, 5].map((by) => (
              <button key={by} type="button" onClick={() => change((g) => addScore(g, i, by))} disabled={by < 0 && t.score < 1} aria-label={`${t.name}${by > 0 ? "加" : "減"} ${Math.abs(by)} 分`}>
                {by > 0 ? `+${by}` : "−1"}
              </button>
            ))}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="ld-wide"
        onClick={() => {
          if (sure) change(clearScores);
          setSure(!sure);
        }}
      >
        {sure ? "再按一次，全部歸零" : "分數歸零"}
      </button>
    </Sheet>
  );
}
