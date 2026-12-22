"use client";

import { useEffect, useRef } from "react";
import { Pause, Play as PlayIcon } from "lucide-react";
import { Bowl, BowlMeat, Tally } from "./art";
import Board from "./Board";
import { CATS, COAT_NAME, MOOD_NAME, SEATS, catImage, type CatId, type Mood } from "./cats";
import { ROUND_MS, fairShare, holdsGrudge, isFair, tallyOf, type Game } from "./game";
import { sayOf, verdictOf } from "./lines";
import { Phrases } from "./Phrases";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";
import type { Pt } from "./slice";

export type PauseReason = "away" | "back" | "manual";
const PAUSED: Record<PauseReason, [string, string]> = {
  away: ["貓還在等", "你一走，時間就停了。沒有貓偷吃，大概。"],
  back: ["罐頭還沒分完", "剛才那一局停在這裡，接著切就好。"],
  manual: ["刀先放下", "時間停住了，四雙眼睛沒有。"],
};
const COUNT = ["", "", "兩", "三", "四"];

type Props = {
  game: Game;
  paused: PauseReason | null;
  /** 肉已經落進碗裡，貓看到分量了 */
  landed: boolean;
  sound: GameSound;
  bar: React.RefObject<HTMLElement | null>;
  onSwipe: (run: number, n: number, a: Pt, b: Pt) => void;
  onPause: () => void;
  onResume: () => void;
  onQuit: () => void;
};

export default function Play({ game, paused, landed, sound, bar, onSwipe, onPause, onResume, onQuit }: Props) {
  const { phase, served, diners, log } = game;
  const root = useRef<HTMLDivElement>(null);
  const bowls = useRef<(HTMLElement | null)[]>([]);
  const resumeBtn = useRef<HTMLButtonElement>(null);
  const secs = Math.ceil(game.left / 1000);
  // 肉還在飛的時候，正字先不要多一筆，跟貓的反應一起出現
  const showing = phase === "serve" && landed ? served : null;
  const tally = tallyOf(phase === "serve" && !landed ? log.slice(0, -1) : log);
  const verdict = showing ? verdictOf(showing) : null;
  const flip = showing?.shares.some((s) => s.mood === "flip");
  const fair = showing ? isFair(showing) : false;

  /** 肉落進碗裡就看碗；平常盯著罐頭，但上一次被虧待的會繼續瞪你 */
  const moodNow = (c: CatId): Mood => {
    if (showing) return showing.shares.find((s) => s.cat === c)?.mood ?? "watch";
    if (phase === "serve") return "watch";
    const last = log.findLast((p) => p.shares.some((s) => s.cat === c))?.shares.find((s) => s.cat === c)?.mood;
    return last === "protest" || last === "flip" ? "glare" : "watch";
  };

  useEffect(() => {
    if (paused) resumeBtn.current?.focus({ preventScroll: true });
    else root.current?.focus({ preventScroll: true });
  }, [paused]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k !== "escape" && k !== "p") return;
      if (paused) onResume();
      else onPause();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, onPause, onResume]);

  const share = fairShare(diners.length);
  const note = game.last === "short" ? "沒切斷，要劃到底。" : game.last === "edge" ? "只刮到邊，再來。" : game.last === "miss" ? "沒碰到肉。" : null;

  return (
    <div className="cc-play" ref={root} tabIndex={-1} role="region" aria-label="分罐頭進行中" data-phase={phase} data-hurry={secs <= 10 || undefined} data-crash={flip || undefined}>
      <div className="cc-stage" inert={!!paused}>
        <div className="cc-hud">
          <p className="cc-secs">
            <span className="sr-only">還剩</span>
            <b>{secs}</b>秒
          </p>
          <span className="cc-bar" aria-hidden="true">
            <i ref={bar} style={{ transform: `scaleX(${game.left / ROUND_MS})` }} />
          </span>
          <SoundButton sound={sound} className="cc-round" />
          <button type="button" className="cc-round" onClick={onPause} aria-label="暫停">
            <Pause size={20} aria-hidden="true" />
          </button>
        </div>

        <ul className="cc-cats" data-count={diners.length}>
          {diners.map((c, i) => {
            const s = showing?.shares[i];
            const mood = moodNow(c);
            const say = showing ? sayOf(showing, c, game.seed) : "";
            return (
              <li key={c} className="cc-cat" data-cat={c} data-mood={mood} data-fresh={!!showing || undefined}>
                <span className="cc-face">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 去背的小圖，表情要立刻換 */}
                  <img src={catImage(c, mood)} alt={`${CATS[c].name}，${COAT_NAME[CATS[c].coat]}，${MOOD_NAME[mood]}`} width={440} height={440} draggable={false} />
                </span>
                {say && <span className="cc-say">{say}</span>}
                <span className="cc-bowl" ref={(el) => { bowls.current[i] = el; }}>
                  <Bowl>{phase === "serve" && served ? <g className="cc-inbowl"><BowlMeat parts={served.shares[i].parts} /></g> : null}</Bowl>
                  <b className="cc-name">{CATS[c].name}</b>
                </span>
                <span className="cc-under">
                  {s && showing ? (
                    <span className="cc-got" data-short={holdsGrudge(showing, s) || undefined}>
                      {s.grams}g
                    </span>
                  ) : null}
                  <Tally n={tally[SEATS.indexOf(c)].grudges} className="cc-tally" />
                </span>
              </li>
            );
          })}
        </ul>

        <div className="cc-table">
          <p className="cc-task" data-note={(phase === "cut" && !!note) || undefined}>
            {phase === "cut" && note ? <span key={game.swipes} className="cc-nope">{note}</span> : <>切成 <b>{diners.length} 份</b>，一隻 {share} 公克</>}
          </p>
          <Board game={game} paused={!!paused} bowls={bowls} hint={game.n === 0 && phase === "cut" && game.swipes === 0} onSwipe={onSwipe} />
          {verdict && (
            <p className="cc-verdict" data-fair={fair || undefined} data-flip={flip || undefined}>
              {flip && <em aria-hidden="true">匡啷！</em>}
              <b><Phrases text={verdict.big} /></b>
              <span><Phrases text={verdict.small} /></span>
            </p>
          )}
          {phase === "over" && (
            <p className="cc-verdict cc-timeup">
              <b>時間到！</b>
              <span>{log.length ? `端出 ${log.length} 盤` : "罐頭還是一整塊"}</span>
            </p>
          )}
        </div>
        <p className="sr-only" aria-live="polite">
          {verdict ? `${verdict.big}。${verdict.small}` : ""}
          {phase === "cut" && game.t < 400 ? `第 ${game.n + 1} 盤，${COUNT[diners.length]}隻貓分。` : ""}
        </p>
      </div>

      {paused && (
        <div className="cc-paused" role="dialog" aria-modal="true" aria-labelledby="cc-paused-title">
          <div>
            <h2 id="cc-paused-title">{PAUSED[paused][0]}</h2>
            <p><Phrases text={PAUSED[paused][1]} /></p>
            <button type="button" ref={resumeBtn} className="cc-btn cc-btn-main" onClick={onResume}>
              <PlayIcon size={19} aria-hidden="true" />
              繼續切
            </button>
            <button type="button" className="cc-btn-text" onClick={onQuit}>
              不切了，回開頭
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
