"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AllToolsLink from "@/components/AllToolsLink";
import { Can, MeatPiece, Plate } from "./art";
import { CATS, COAT_NAME, MOODS, SEATS, catImage } from "./cats";
import { GAME_TITLE, SEED_MAX, decodeShared, fairness, newGame, plateOf, restore, swipe, tick, type Game, type Shared } from "./game";
import { loadCat } from "./images";
import { Phrases } from "./Phrases";
import Play, { type PauseReason } from "./Play";
import Result from "./Result";
import { SoundButton, useGameSound } from "./sound/SoundButton";
import { CAT_SOUNDS, as, reactionSounds } from "./sounds";
import { cut, type Pt } from "./slice";

// 玩到一半重新整理、按上一頁再回來，這一局還在；關掉分頁就清掉
const GAME_KEY = "cat-can:game:v1";
const RECORD_KEY = "cat-can:record:v1";
/** 肉飛進碗裡要多久，之後貓才有反應 */
const LAND_MS = 380;
/** 兩格畫面之間隔這麼久，代表手機去做別的事了：停下來，不扣時間 */
const GAP_MS = 1200;
/** 剛按「繼續」或「再切一局」，手指還沒離開，這段時間不收新的 */
const REPLAY_GUARD_MS = 700;

export type LastGame = { score: number; plates: number };
type Record_ = { last: LastGame | null; best: LastGame | null; games: number };

function read(store: "localStorage" | "sessionStorage", key: string): unknown {
  try {
    return JSON.parse(window[store].getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(store: "localStorage" | "sessionStorage", key: string, value: unknown) {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, JSON.stringify(value));
  } catch {
    // 無痕模式等情況存不了，不影響玩
  }
}
const isLast = (x: unknown): x is LastGame => {
  const g = x as LastGame | null;
  return !!g && Number.isInteger(g.score) && g.score >= 0 && g.score <= 100 && Number.isInteger(g.plates) && g.plates >= 0;
};
function readRecord(): Record_ {
  const d = read("localStorage", RECORD_KEY) as Partial<Record_> | null;
  return { last: isLast(d?.last) ? d.last : null, best: isLast(d?.best) ? d.best : null, games: Number.isInteger(d?.games) ? d!.games! : 0 };
}
const randomSeed = () => Math.floor(Math.random() * SEED_MAX);

export default function CatCan() {
  const [game, setGame] = useState<Game | null>(null);
  const [landed, setLanded] = useState(false);
  const [paused, setPaused] = useState<PauseReason | null>(null);
  const [friend, setFriend] = useState<Shared | null>(null);
  const [before, setBefore] = useState<LastGame | null>(null);
  const [best, setBest] = useState<LastGame | null>(null);
  const [ready, setReady] = useState(false);
  const sound = useGameSound(CAT_SOUNDS);

  // 目前這一局的最新狀態。畫面只在看得出差別時才重畫
  const live = useRef<Game | null>(null);
  const runs = useRef(0);
  const doneAt = useRef(-Infinity);
  const bar = useRef<HTMLElement>(null);

  const commit = useCallback(
    (g: Game | null) => {
      const old = live.current;
      if (old === g) return;
      live.current = g;
      if (g && bar.current) bar.current.style.transform = `scaleX(${g.left / 60_000})`;
      const land = !!g && g.phase === "serve" && g.t >= LAND_MS;
      const wasLand = !!old && old.phase === "serve" && old.t >= LAND_MS && old.run === g?.run && old.n === g?.n;
      if (g) {
        const same = old?.run === g.run;
        if (same && g.swipes !== old!.swipes) sound.play(as(g.last === "cut" ? "slice" : "nope"));
        if (land && !wasLand && g.served) {
          sound.play(as("serve"));
          reactionSounds(g.served).forEach((n) => sound.play(as(n)));
        }
        if (g.phase === "cut" || g.phase === "serve") sound.timeLeft(g.left);
        if (g.phase === "over" && old?.phase !== "over") sound.end(as("end"));
        if (g.phase === "done" && old?.phase !== "done") {
          doneAt.current = performance.now();
          const r = readRecord();
          const now = { score: fairness(g.log), plates: g.log.length };
          setBefore(r.last);
          const top = now.plates >= 3 && (!r.best || now.score > r.best.score || (now.score === r.best.score && now.plates > r.best.plates)) ? now : r.best;
          setBest(top);
          write("localStorage", RECORD_KEY, { last: now, best: top, games: r.games + 1 });
        }
      }
      const same =
        old && g && old.run === g.run && old.phase === g.phase && old.n === g.n && old.swipes === g.swipes && land === wasLand &&
        Math.ceil(old.left / 1000) === Math.ceil(g.left / 1000) && !(g.phase === "cut" && old.t < 400 && g.t >= 400);
      if (same) return;
      write("sessionStorage", GAME_KEY, g);
      setLanded(land);
      setGame(g);
    },
    [sound],
  );

  const pause = useCallback(
    (why: PauseReason) => {
      const g = live.current;
      if (!g || g.phase === "done") return;
      write("sessionStorage", GAME_KEY, g);
      sound.pause();
      setPaused((p) => p ?? why);
    },
    [sound],
  );

  // 第一次載入：接回沒玩完的局，或打開朋友傳來的那一組罐頭
  useEffect(() => {
    const shared = decodeShared(new URLSearchParams(window.location.search).get("c"));
    const g = restore(read("sessionStorage", GAME_KEY));
    /* eslint-disable react-hooks/set-state-in-effect -- 網址和瀏覽器儲存只能在載入後讀 */
    setBest(readRecord().best);
    // 已經玩完的那一局不擋路：朋友用同一組罐頭回敬，要看得到朋友的成績
    if (shared && (g?.seed !== shared.seed || g.phase === "done")) setFriend(shared);
    else if (g) {
      live.current = g;
      runs.current = g.run;
      setGame(g);
      setLanded(g.phase === "serve" && g.t >= LAND_MS);
      if (g.phase !== "done") setPaused("back");
    } else if (shared) setFriend(shared);
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // 表情先抓好，貓才不會慢半拍才生氣
    for (const c of SEATS) for (const m of MOODS) void loadCat(catImage(c, m));
  }, []);

  const playing = !!game && game.phase !== "done";
  const running = playing && !paused;
  const run = game?.run ?? 0;

  // 全站唯一的計時器。暫停、換局、離開頁面都會先拆掉它，再裝新的
  useEffect(() => {
    if (!running) return;
    let id = 0;
    let last = performance.now();
    const frame = () => {
      const now = performance.now();
      const ms = now - last;
      last = now;
      const g = live.current;
      if (!g || g.run !== run) return;
      if (ms > GAP_MS) return pause("away");
      commit(tick(g, run, ms));
      if (live.current?.phase !== "done") id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [running, run, commit, pause]);

  // 切去別的 App、換分頁、離開頁面：停住
  useEffect(() => {
    if (!playing) return;
    const away = () => pause("away");
    const hidden = () => {
      if (document.visibilityState === "hidden") away();
    };
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", away);
    if (mouse) window.addEventListener("blur", away);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", away);
      window.removeEventListener("blur", away);
      // 從站內連結離開時，把當下的時間存起來
      if (live.current && live.current.phase !== "done") write("sessionStorage", GAME_KEY, live.current);
    };
  }, [playing, pause]);

  // 玩的時候蓋滿整個畫面，後面的選單、推薦和頁尾不能捲、也不能按到
  useEffect(() => {
    if (!playing) return;
    const root = document.documentElement;
    const others = document.querySelectorAll<HTMLElement>("body > :is(header, aside, footer)");
    root.classList.add("cc-lock");
    others.forEach((el) => el.setAttribute("inert", ""));
    return () => {
      root.classList.remove("cc-lock");
      others.forEach((el) => el.removeAttribute("inert"));
    };
  }, [playing]);

  const start = useCallback(
    (seed?: number, rival: Shared | null = null) => {
      const now = live.current;
      if (now && now.phase !== "done") return;
      if (performance.now() - doneAt.current < REPLAY_GUARD_MS) return;
      if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
      runs.current += 1;
      setFriend(null);
      setPaused(null);
      sound.start();
      commit(newGame(runs.current, seed ?? randomSeed(), rival));
    },
    [commit, sound],
  );

  const onSwipe = useCallback(
    (r: number, n: number, a: Pt, b: Pt) => {
      const g = live.current;
      if (g && g.run === r && g.n === n) commit(swipe(g, r, a, b));
    },
    [commit],
  );
  const onPause = useCallback(() => pause("manual"), [pause]);
  const onResume = useCallback(() => {
    sound.resume();
    setPaused(null);
  }, [sound]);
  const onQuit = useCallback(() => {
    sound.stop();
    setPaused(null);
    // 朋友傳來的那一組罐頭還在，等一下還能再切
    setFriend(live.current?.rival ?? null);
    commit(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [commit, sound]);

  return (
    <div className="cc">
      {playing ? (
        <Play game={game} paused={paused} landed={landed} sound={sound} bar={bar} onSwipe={onSwipe} onPause={onPause} onResume={onResume} onQuit={onQuit} />
      ) : game ? (
        <Result key={game.run} game={game} before={before} best={best} sound={sound} onRestart={() => start()} onSame={() => start(game.seed, game.rival)} />
      ) : (
        <Intro ready={ready} friend={friend} sound={sound} onStart={() => start(friend?.seed, friend)} />
      )}
    </div>
  );
}

/** 開頭畫面示範的那一刀 */
const DEMO = cut([plateOf(4, 0).meat], [200, 0], [200, 400], 1).pieces;

function Intro({ ready, friend, sound, onStart }: { ready: boolean; friend: Shared | null; sound: ReturnType<typeof useGameSound>; onStart: () => void }) {
  return (
    <section className="cc-intro">
      <div className="cc-intro-top">
        <AllToolsLink className="cc-back" />
        <SoundButton sound={sound} className="cc-round" />
      </div>
      <h1>{GAME_TITLE}</h1>
      <p className="cc-lead">
        <Phrases text="手指劃一刀，分公平一點。少吃的那隻，會記仇。" />
      </p>
      <ul className="cc-cats cc-cats-intro" data-count="4" aria-label="等著吃罐頭的四隻貓">
        {SEATS.map((c) => (
          <li key={c} className="cc-cat">
            <span className="cc-face">
              {/* eslint-disable-next-line @next/next/no-img-element -- 去背的小圖 */}
              <img src={catImage(c, "watch")} alt={`${CATS[c].name}，${COAT_NAME[CATS[c].coat]}，盯著罐頭`} width={440} height={440} fetchPriority="high" draggable={false} />
            </span>
            <b className="cc-name">{CATS[c].name}</b>
          </li>
        ))}
      </ul>
      <div className="cc-intro-table">
        <svg viewBox="0 0 400 400" className="cc-plate" aria-hidden="true">
          <Plate />
          {DEMO.map((p) => (
            <g key={p.id} className="cc-demo" data-side={p.at[0] < 0 ? "left" : "right"}>
              <MeatPiece meat={p} id={`cc-demo${p.id}`} />
            </g>
          ))}
          <g className="cc-hint cc-hint-demo">
            <path d="M200 34V366" pathLength="1" />
            <g className="cc-hand">
              <circle cx="200" cy="34" r="25" />
              <circle cx="200" cy="34" r="12" />
            </g>
          </g>
        </svg>
        <Can className="cc-can" />
        <div className="cc-go">
          {friend && (
            <p className="cc-friend">
              {friend.plates === 0 ? (
                <Phrases text="朋友一盤都沒切出來。同一組罐頭，換你。" />
              ) : friend.cat ? (
                <Phrases text={`朋友端出 ${friend.plates} 盤，公平度 ${friend.score}，害${CATS[friend.cat].name}少吃 ${friend.short} 公克。同一組罐頭，換你切。`} />
              ) : (
                <Phrases text={`朋友端出 ${friend.plates} 盤，公平度 ${friend.score}，沒有貓抗議。同一組罐頭，換你切。`} />
              )}
            </p>
          )}
          <button type="button" className="cc-btn cc-btn-main cc-btn-start" onClick={onStart} disabled={!ready}>
            {ready ? "開罐" : "正在找開罐器…"}
          </button>
          <p className="cc-fine">一局一分鐘，有音樂，右上角可以關。</p>
          <p className="cc-fine cc-keys">電腦用滑鼠拖一刀，或按方向鍵對準、Enter 切下去。</p>
          <noscript>
            <p className="cc-fine">這個遊戲要打開 JavaScript 才能玩。</p>
          </noscript>
        </div>
      </div>
    </section>
  );
}
