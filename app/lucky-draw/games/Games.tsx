"use client";

import { useEffect, useRef, useState } from "react";
import { House, Maximize, Minimize, RotateCw, Volume2, VolumeX } from "lucide-react";
import { toggleFullscreen, useCanFullscreen, useFullscreen, useTakeover } from "../device";
import type { View } from "../LuckyDraw";
import { sound, useSound } from "../sound";
import { gamesStore, useGames } from "../store";
import BingoGame from "./BingoGame";
import CharadesGame from "./CharadesGame";
import PasswordGame from "./PasswordGame";
import QuizGame from "./QuizGame";
import { addScore, type Games as Data } from "./rules";

export type GameId = "password" | "charades" | "quiz" | "bingo";
export const GAMES: { id: GameId; name: string; short: string; rule: string; use: string; pic: React.ReactNode }[] = [
  { id: "password", name: "終極密碼", short: "密碼", rule: "輪流喊一個數字，範圍越縮越小，看誰踩到。", use: "全場一起喊", pic: <>23<i>～</i>67</> },
  { id: "charades", name: "比手畫腳", short: "比畫", rule: "一個人背對螢幕猜，同桌的坐著比給他看。", use: "一桌一桌來", pic: <>珍珠<br />奶茶</> },
  { id: "quiz", name: "看圖搶答", short: "搶答", rule: "幾個小圖湊成一個詞，先舉手的那桌先答。", use: "各桌比分數", pic: <>🍠⚽</> },
  { id: "bingo", name: "致詞賓果", short: "賓果", rule: "台上講到哪句就蓋哪格，連成一線就贏。", use: "各玩各的手機", pic: <>共體<br />時艱</> },
];

export type GameProps = { data: Data };
export const change = (f: (g: Data) => Data) => gamesStore.update(f);

/** 四個遊戲共用的外框：上面一排換遊戲、回抽獎 */
export default function Games({ id, drawing, onGo }: { id: GameId; drawing: boolean; onGo: (v: View) => void }) {
  useTakeover();
  const data = useGames();
  const { muted } = useSound();
  const full = useFullscreen();
  const canFull = useCanFullscreen();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sound.warm();
    return () => sound.stop();
  }, []);
  useEffect(() => root.current?.focus({ preventScroll: true }), [id]);
  useGameKeys((e) => {
    if (e.code === "KeyM") sound.toggle();
    else if (e.code === "KeyF") void toggleFullscreen();
    else if (e.code === "KeyG" && drawing) onGo("draw");
    else return false;
    return true;
  });
  if (!data) return <div className="ld-game" data-game={id} />;
  const Game = { password: PasswordGame, charades: CharadesGame, quiz: QuizGame, bingo: BingoGame }[id];
  return (
    <div
      ref={root}
      tabIndex={-1}
      className="ld-game"
      data-game={id}
      onClickCapture={(e) => {
        if (e.detail > 0 && !(e.target as HTMLElement).closest("input, dialog")) (document.activeElement as HTMLElement | null)?.blur?.();
      }}
    >
      <nav className="ld-tabs" aria-label="小遊戲">
        <button type="button" className="ld-back" onClick={() => onGo(drawing ? "draw" : "home")} aria-label={drawing ? "回抽獎" : "離開"}>
          {drawing ? <RotateCw size={20} aria-hidden="true" /> : <House size={20} aria-hidden="true" />}
          <b>{drawing ? "回抽獎" : "離開"}</b>
        </button>
        <div>
          {GAMES.map((g) => (
            <button key={g.id} type="button" aria-current={g.id === id ? "page" : undefined} aria-label={g.name} onClick={() => onGo(g.id)}>
              <span>{g.name}</span>
              <i>{g.short}</i>
            </button>
          ))}
        </div>
        {id !== "bingo" && (
          <button type="button" onClick={sound.toggle} aria-pressed={!muted} aria-label={muted ? "聲音關著，按一下打開" : "聲音開著，按一下關掉"}>
            {muted ? <VolumeX size={22} aria-hidden="true" /> : <Volume2 size={22} aria-hidden="true" />}
          </button>
        )}
        {canFull && (
          <button type="button" className="ld-fullbtn" onClick={() => void toggleFullscreen()} aria-label={full ? "離開全螢幕" : "全螢幕"}>
            {full ? <Minimize size={22} aria-hidden="true" /> : <Maximize size={22} aria-hidden="true" />}
          </button>
        )}
      </nav>
      <Game data={data} />
    </div>
  );
}

/** 遊戲用的鍵盤。在輸入框、對話框裡，或用 Tab 走到別顆按鈕上時不搶。回傳 false 代表這個鍵沒用到 */
export function useGameKeys(f: (e: KeyboardEvent) => boolean | void) {
  const ref = useRef(f);
  useEffect(() => {
    ref.current = f;
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.repeat) {
        // 按住空白鍵不要讓頁面捲動
        if (e.repeat && e.code === "Space" && !(e.target as HTMLElement).closest("input, textarea, dialog")) e.preventDefault();
        return;
      }
      const at = e.target as HTMLElement | null;
      if (at?.closest("input, textarea, select, dialog")) return;
      if (at?.closest("button") && (e.code === "Space" || e.key === "Enter")) return;
      if (ref.current(e) !== false) e.preventDefault();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
}

/** 這一回合的分數記給哪一桌 */
export function Award({ data, points, text }: { data: Data; points: number; text: string }) {
  const [given, setGiven] = useState<number | null>(null);
  if (points < 1) return null;
  return (
    <div className="ld-award">
      <p aria-live="polite">{given === null ? text : `${data.tables[given]?.name} ＋${points} 分，記好了。`}</p>
      {given === null && (
        <div>
          {data.tables.map((t, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                change((g) => addScore(g, i, points));
                setGiven(i);
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
