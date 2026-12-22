"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AllToolsLink from "@/components/AllToolsLink";
import { EYES, FIRST, LATER, amaSrc, catSrc, dishSrc, load } from "./art";
import {
  ENDING_IDS, GAME_TITLE, bestQuote, decodeShare, endingOf, isOver, isReaching, newGame, resultOf, step, tensionOf,
  NO_INPUT, type EndingId, type Game, type Input, type Quote, type Shared,
} from "./game";
import Play from "./Play";
import { Guest, ResultView } from "./Result";
import { Say } from "./Say";
import { textScale, useArrived } from "./screen";
import { SoundButton } from "./sound/SoundButton";
import { createGameSound } from "./sound/game-sound";
import { CUE_SOUND, SOUNDS } from "./sound/offering-cat";

/** 剛玩完的結果。去 LINE 傳給朋友再回來，結果還在 */
const LAST_KEY = "offering-cat:last:v1";
/** 最高紀錄、看過的結局、聽過的話 */
const RECORD_KEY = "offering-cat:record:v1";
/** 圖沒到齊最多等這麼久。太早放行，阿嬤還沒到就開始了 */
const ART_MS = 12_000;
/** 兩格畫面隔這麼久，代表手機去做別的事了 */
const GAP_MS = 1200;

export type PauseReason = "manual" | "away";
type Record_ = { best: number; plays: number; ends: EndingId[]; said: string[] };
type Last = { shared: Shared; quotes: Quote[]; before: number };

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
    // 無痕模式存不了，不影響玩
  }
}
const whole = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : 0);
function readRecord(): Record_ {
  const d = (read("localStorage", RECORD_KEY) ?? {}) as Partial<Record_>;
  return {
    best: whole(d.best, 400),
    plays: whole(d.plays, 1e6),
    ends: Array.isArray(d.ends) ? ENDING_IDS.filter((id) => d.ends!.includes(id)) : [],
    said: Array.isArray(d.said) ? d.said.filter((s) => typeof s === "string").slice(-40) : [],
  };
}

export default function OfferingCat() {
  const [sound] = useState(() => createGameSound(SOUNDS));
  const [game, setGame] = useState<Game | null>(null);
  const [paused, setPaused] = useState<PauseReason | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [guest, setGuest] = useState<Shared | null>(null);
  const [ready, setReady] = useState(false);
  const [ends, setEnds] = useState<EndingId[]>([]);
  const [coach, setCoach] = useState(true);
  const [k, setK] = useState(1);
  const [faceHere, lookArt] = useArrived();

  /** 目前這一局的最新狀態。每一格畫面都在變，看得出差別時才叫 React 重畫 */
  const live = useRef<Game | null>(null);
  const input = useRef<Input>(NO_INPUT);
  const paint = useRef<(g: Game) => void>(() => {});
  const runs = useRef(0);
  const record = useRef<Record_>({ best: 0, plays: 0, ends: [], said: [] });

  useEffect(() => {
    const measure = () => setK(textScale());
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("pageshow", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("pageshow", measure);
    };
  }, []);

  useEffect(() => {
    record.current = readRecord();
    setEnds(record.current.ends);
    setCoach(record.current.plays < 2);
    const shared = decodeShare(new URLSearchParams(window.location.search).get("r"));
    if (shared) setGuest(shared);
    else {
      const d = read("sessionStorage", LAST_KEY) as { r?: unknown; q?: unknown; b?: unknown } | null;
      const back = typeof d?.r === "string" ? decodeShare(d.r) : null;
      if (back) {
        const quotes = (Array.isArray(d!.q) ? d!.q : []).map((s) => (typeof s === "string" ? decodeShare(s)?.quote : null)).filter((q): q is Quote => !!q);
        setLast({ shared: back, quotes, before: whole(d!.b, 400) });
      }
    }
    let on = true;
    const go = () => on && setReady(true);
    const cap = setTimeout(go, ART_MS);
    Promise.all(FIRST.map(load)).then(() => {
      go();
      LATER.forEach((s) => void load(s));
      if (on) sound.warm();
    });
    return () => {
      on = false;
      clearTimeout(cap);
      sound.destroy();
    };
  }, [sound]);

  const finish = useCallback((g: Game) => {
    const r = resultOf(g);
    const rec = record.current;
    const id = endingOf(r);
    const before = rec.best;
    rec.plays += 1;
    rec.said = g.said.slice(-40);
    if (!rec.ends.includes(id)) rec.ends = [...rec.ends, id];
    rec.best = Math.max(rec.best, r.bites);
    write("localStorage", RECORD_KEY, rec);
    setEnds(rec.ends);
    setCoach(rec.plays < 2);
    // 同一句話只留一次
    const quotes = g.quotes.filter((q, i) => g.quotes.findIndex((p) => p.dish === q.dish && p.i === q.i) === i);
    const best = bestQuote(quotes);
    setLast({ shared: { ...r, quote: best < 0 ? null : quotes[best] }, quotes, before });
  }, []);

  const commit = useCallback(
    (g: Game) => {
      const old = live.current;
      live.current = g;
      for (const c of g.cues) {
        const name = CUE_SOUND[c];
        if (name) sound.play(name);
        if (c === "end") sound.end("end");
        if (c === "out") sound.end(null);
        if (c === "caught" && typeof navigator.vibrate === "function") {
          try {
            navigator.vibrate(90);
          } catch {
            // 不能震就算了
          }
        }
      }
      if (!isOver(g)) {
        sound.setTension(tensionOf(g));
        const secs = Math.ceil((60_000 - g.t) / 1000);
        if (old && secs !== Math.ceil((60_000 - old.t) / 1000) && secs <= 5 && secs > 0) sound.play(secs <= 2 ? "tick-last" : "tick");
      }
      paint.current(g);
      if (g.phase === "done") {
        live.current = null;
        finish(g);
        setGame(null);
        return;
      }
      const same =
        old && old.run === g.run && old.phase === g.phase && old.line === g.line && old.slots === g.slots && old.carry === g.carry && old.bites === g.bites &&
        old.caught === g.caught && old.charm === g.charm && old.judged === g.judged && old.agong > 0 === g.agong > 0 && isReaching(old) === isReaching(g) && !g.cues.length;
      if (!same) setGame(g);
    },
    [finish, sound],
  );

  const playing = !!game;
  const run = game?.run ?? 0;
  const pause = useCallback(
    (why: PauseReason) => {
      input.current = NO_INPUT;
      const g = live.current;
      if (!g || isOver(g)) return;
      setPaused((p) => p ?? why);
      sound.pause();
    },
    [sound],
  );

  // 全站唯一的計時器。暫停、換局、離開頁面都會先拆掉它
  useEffect(() => {
    if (!playing || paused) return;
    let id = 0;
    let before = performance.now();
    const frame = () => {
      const now = performance.now();
      const ms = now - before;
      before = now;
      const g = live.current;
      if (!g || g.run !== run) return;
      if (ms > GAP_MS) {
        pause("away");
        if (!isOver(g)) return;
      }
      commit(step(g, Math.min(ms, 250), input.current));
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing, paused, run, commit, pause]);

  useEffect(() => {
    if (!playing) return;
    const away = () => pause("away");
    const hidden = () => {
      if (document.visibilityState === "hidden") away();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", away);
    window.addEventListener("blur", away);
    // 玩的時候蓋滿整個畫面，後面的選單和頁尾不能捲、也按不到
    const root = document.documentElement;
    const others = document.querySelectorAll<HTMLElement>("body > :is(header, aside, footer)");
    root.classList.add("oc-lock");
    others.forEach((el) => el.setAttribute("inert", ""));
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", away);
      window.removeEventListener("blur", away);
      root.classList.remove("oc-lock");
      others.forEach((el) => el.removeAttribute("inert"));
    };
  }, [playing, pause]);

  const start = useCallback(() => {
    if (live.current) return;
    sound.start();
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    input.current = NO_INPUT;
    runs.current += 1;
    const g = newGame(runs.current, Math.floor(Math.random() * 2 ** 31), record.current.said);
    live.current = g;
    setGuest(null);
    // 上一張結果先留著，不小心按到再偷一次，按「不偷了」還回得去；玩完這局才換掉
    setPaused(null);
    setGame(g);
  }, [sound]);

  const resume = useCallback(() => {
    input.current = NO_INPUT;
    sound.resume();
    setPaused(null);
  }, [sound]);
  const quit = useCallback(() => {
    live.current = null;
    sound.stop();
    setPaused(null);
    setGame(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [sound]);

  const scale = { "--k": (1 / k).toFixed(3) } as React.CSSProperties;
  if (game) {
    return (
      <div className="oc" style={scale}>
        <Play game={game} liveRef={live} inputRef={input} paintRef={paint} paused={paused} coach={coach} sound={sound} onPause={pause} onResume={resume} onQuit={quit} />
      </div>
    );
  }
  return (
    <div className="oc" style={scale}>
      {last ? (
        <ResultView last={last} ends={ends} sound={sound} onRestart={start} store={(r, q, b) => write("sessionStorage", LAST_KEY, { r, q, b })} />
      ) : guest ? (
        <Guest shared={guest} ready={ready} sound={sound} onStart={start} />
      ) : (
        <section className="oc-intro">
          <div className="oc-intro-top">
            <div className="oc-row">
              <AllToolsLink className="oc-back" />
              <SoundButton sound={sound} className="oc-round" />
            </div>
            <h1>{GAME_TITLE}</h1>
            <p><Say text="阿嬤在拜拜，桌上有雞。" /></p>
          </div>
          <div className="oc-poster" aria-hidden="true">
            {/* eslint-disable @next/next/no-img-element -- 去背插畫，尺寸由版面決定 */}
            <div className="oc-door"><i>大家平安</i><i>貓也平安</i></div>
            <div className="oc-ama">
              <img src={amaSrc("look")} alt="" data-on {...lookArt} />
              <div className="oc-eyes" data-on={faceHere || undefined} style={{ "--ex": 0.72, "--ey": 0.55 } as React.CSSProperties}>
                {EYES.x.map((x) => <i key={x} style={{ left: `${x * 100}%`, top: `${EYES.y * 100}%` }} />)}
              </div>
            </div>
            <div className="oc-table" />
            <img className="oc-poster-d1" src={dishSrc("chicken")} alt="" />
            <img className="oc-poster-d2" src={dishSrc("orange")} alt="" />
            <div className="oc-poster-cat">
              <img src={dishSrc("fish")} alt="" />
              <img src={catSrc("lucky")} alt="" />
            </div>
            {/* eslint-enable @next/next/no-img-element */}
            <p className="oc-poster-say">這隻招財貓，<br />怎麼拿著一條魚？</p>
          </div>
          <div className="oc-intro-panel">
            <button type="button" className="oc-btn oc-btn-gold" onClick={start} disabled={!ready}>
              {ready ? "伸手" : "貓在暖身…"}
            </button>
            <p>
              <span className="oc-rule"><Say text="按住一盤，手就伸過去。" /></span>
              <span className="oc-rule"><Say text="阿嬤睜眼前放開，你就是招財貓。" /></span>
            </p>
            <noscript>
              <p>這個遊戲要打開 JavaScript 才能玩。</p>
            </noscript>
          </div>
        </section>
      )}
    </div>
  );
}
