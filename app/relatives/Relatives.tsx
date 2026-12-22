"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AllToolsLink from "@/components/AllToolsLink";
import {
  ENDING_IDS, FINAL_MS, GAME_TITLE, answer, decodeShare, endingOf, hasQuestion, heatOf, newGame, releaseCat, restore, resume, skip, tick,
  type EndingId, type Game, type Shared,
} from "./game";
import { announce } from "./cues";
import Play, { type PauseReason } from "./Play";
import { Guest, Result } from "./Result";
import { Phrases } from "./Phrases";
import { Stage } from "./Stage";
import { warmCats } from "./art/cats";
import { CAT_LINES, PEOPLE, type WhoId } from "./questions";
import { SoundButton } from "./sound/SoundButton";
import { relativesSound } from "./sound/connect";
import { MUSIC } from "./sound/version";

// 玩到一半重新整理、按上一頁再回來，這一局還在；關掉分頁就清掉
const GAME_KEY = "relatives:game:v1";
// 看過的題目和結局，下一局才不會重複
const RECORD_KEY = "relatives:record:v1";
/** 兩格畫面之間隔這麼久，代表手機去做別的事了：停下來，不扣時間 */
const GAP_MS = 1200;
/** 結果卡剛出現的瞬間不收「再玩一次」，免得剛才的連點直接開新局 */
const REPLAY_GUARD_MS = 700;

const INTRO_CAST: WhoId[] = ["wang", "uncle", "aunt", "kid", "ama"];

/** 每一題的時間剩這麼少，條會變紅 */
const HURRY = 0.35;

type Saved = { seen: string[]; ends: EndingId[]; best?: number };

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
function readRecord(): Saved {
  const d = read("localStorage", RECORD_KEY) as Partial<Saved> | null;
  return {
    seen: Array.isArray(d?.seen) ? [...new Set(d.seen.filter(hasQuestion))] : [],
    ends: Array.isArray(d?.ends) ? ENDING_IDS.filter((id) => d.ends!.includes(id)) : [],
    ...(Number.isInteger(d?.best) && d!.best! > 0 && d!.best! < 1000 ? { best: d!.best } : {}),
  };
}

export default function Relatives() {
  const [game, setGame] = useState<Game | null>(null);
  const [paused, setPaused] = useState<PauseReason | null>(null);
  const [guest, setGuest] = useState<Shared | null>(null);
  const [ends, setEnds] = useState<EndingId[]>([]);
  const [ready, setReady] = useState(false);
  // 這一局之前的最高連擊
  const [before, setBefore] = useState(0);
  // 按「坐下吃飯」之前不會出聲。之後靠 cues.ts 喊的事件自己接
  const [audio] = useState(() => relativesSound(MUSIC));
  useEffect(() => audio.listen(), [audio]);
  // 放貓和結果卡要用的圖，等第一個畫面忙完再抓
  useEffect(() => {
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(warmCats, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(warmCats, 1200);
    return () => clearTimeout(id);
  }, []);

  // 目前這一局的最新狀態。畫面只在看得出差別時才重畫
  const live = useRef<Game | null>(null);
  const runs = useRef(0);
  const record = useRef<Saved>({ seen: [], ends: [] });
  const doneAt = useRef(0);
  const patience = useRef<HTMLElement>(null);
  const nextBar = useRef<HTMLElement>(null);

  const commit = useCallback((g: Game | null) => {
    const old = live.current;
    live.current = g;
    announce(old, g);
    if (g && patience.current) {
      const rest = g.phase === "ask" || g.phase === "rush" ? 1 - g.t / g.limit : 0;
      patience.current.style.transform = `scaleX(${rest})`;
      patience.current.toggleAttribute("data-hurry", rest < HURRY);
    }
    if (g && nextBar.current) nextBar.current.style.transform = `scaleX(${g.phase === "react" ? g.t / g.limit : 0})`;
    const same =
      old && g && old.run === g.run && old.phase === g.phase && old.q === g.q && old.log === g.log && old.rush === g.rush &&
      Math.ceil(old.left / 1000) === Math.ceil(g.left / 1000);
    if (same || old === g) return;
    if (g && g.phase !== "done" && (old?.run !== g.run || old.q !== g.q)) {
      const r = record.current;
      r.seen = [...r.seen.filter((id) => id !== g.q), g.q];
      write("localStorage", RECORD_KEY, r);
    }
    if (g?.phase === "done" && old?.phase !== "done") {
      doneAt.current = performance.now();
      const r = record.current;
      const id = endingOf(g);
      if (!r.ends.includes(id)) r.ends = [...r.ends, id];
      setBefore(r.best ?? 0);
      if (g.best > (r.best ?? 0)) r.best = g.best;
      write("localStorage", RECORD_KEY, r);
      setEnds(r.ends);
    }
    write("sessionStorage", GAME_KEY, g);
    setGame(g);
  }, []);

  const pause = useCallback((why: PauseReason) => {
    const g = live.current;
    if (!g || g.phase === "over" || g.phase === "done") return;
    write("sessionStorage", GAME_KEY, g);
    audio.pause();
    setPaused((p) => p ?? why);
  }, [audio]);

  // 第一次載入：接回沒玩完的局，或打開朋友的結果
  useEffect(() => {
    record.current = readRecord();
    setEnds(record.current.ends);
    const shared = decodeShare(new URLSearchParams(window.location.search).get("r"));
    if (shared) setGuest(shared);
    else {
      const g = restore(read("sessionStorage", GAME_KEY));
      if (g) {
        live.current = g;
        runs.current = g.run;
        setGame(g);
        setBefore(record.current.best ?? 0);
        if (g.phase !== "done") setPaused("back");
      }
    }
    setReady(true);
    // 題庫的字先抓好，第一題才不會閃一下別的字型，之後斷網也還在
    document.fonts?.load('1em "Huninn Relatives"', PEOPLE.wang.note + PEOPLE.cousin.note + CAT_LINES.join("")).catch(() => {});
  }, []);

  const playing = !!game && game.phase !== "done";
  const running = playing && !paused;
  const run = game?.run ?? 0;

  // 全站唯一的計時器。暫停、換局、離開頁面都會先拆掉它，再裝新的
  useEffect(() => {
    if (!running) return;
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
        if (g.phase === "over") commit({ ...g, phase: "done" });
        return;
      }
      commit(tick(g, run, ms));
      id = requestAnimationFrame(frame);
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

  // 玩的時候蓋滿整個畫面，後面的選單和頁尾不能捲、也不能按到
  useEffect(() => {
    if (!playing) return;
    const root = document.documentElement;
    const others = document.querySelectorAll<HTMLElement>("body > :is(header, aside, footer)");
    root.classList.add("rl-lock");
    others.forEach((el) => el.setAttribute("inert", ""));
    return () => {
      root.classList.remove("rl-lock");
      others.forEach((el) => el.removeAttribute("inert"));
    };
  }, [playing]);

  const start = useCallback(() => {
    const now = live.current;
    if (now && now.phase !== "done") return;
    if (now && performance.now() - doneAt.current < REPLAY_GUARD_MS) return;
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    runs.current += 1;
    setGuest(null);
    setPaused(null);
    commit(newGame(runs.current, record.current.seen));
  }, [commit]);

  const act = useCallback(
    (f: (g: Game) => Game) => {
      if (live.current) commit(f(live.current));
    },
    [commit],
  );
  const onAnswer = useCallback((slot: number) => act((g) => answer(g, g.run, slot)), [act]);
  const onCat = useCallback(() => act((g) => releaseCat(g, g.run)), [act]);
  const onNext = useCallback(() => act((g) => skip(g, g.run)), [act]);
  const onPause = useCallback(() => pause("manual"), [pause]);
  const onResume = useCallback(() => {
    act(resume);
    if (live.current) audio.resume(heatOf(live.current), live.current.left <= FINAL_MS);
    setPaused(null);
  }, [act, audio]);
  const onQuit = useCallback(() => {
    setPaused(null);
    commit(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [commit]);

  return (
    <div className="rl">
      {playing ? (
        <Play
          game={game}
          paused={paused}
          patience={patience}
          nextBar={nextBar}
          onAnswer={onAnswer}
          onCat={onCat}
          onNext={onNext}
          onPause={onPause}
          onResume={onResume}
          onQuit={onQuit}
          mute={<SoundButton sound={audio.sound} className="rl-sound" />}
        />
      ) : game ? (
        <Result key={game.run} game={game} ends={ends} before={before} onRestart={start} />
      ) : guest ? (
        <Guest shared={guest} ready={ready} onStart={start} />
      ) : (
        <Intro ready={ready} onStart={start} />
      )}
      {!playing && <SoundButton sound={audio.sound} className="rl-sound rl-mute" />}
    </div>
  );
}

function Intro({ ready, onStart }: { ready: boolean; onStart: () => void }) {
  return (
    <section className="rl-intro">
      <div className="rl-intro-top">
        <AllToolsLink className="rl-back" />
        <h1>{GAME_TITLE}</h1>
        <p>除夕圍爐，撐過 90 秒。</p>
      </div>
      <Stage cast={INTRO_CAST} cat="peek">
        <ul className="rl-pops" aria-label="親戚會問的問題">
          <li>年終領幾個月啊？</li>
          <li>有對象了沒？</li>
          <li>怎麼還不買房？</li>
        </ul>
      </Stage>
      <div className="rl-intro-panel">
        <button type="button" className="rl-btn rl-btn-start" onClick={onStart} disabled={!ready}>
          {ready ? "坐下吃飯" : "正在上菜…"}
        </button>
        <p>
          <Phrases text="親戚一直問，三句裡選一句回他。" />
          <br />
          <span className="rl-ph">和氣用完，整桌安靜；</span>
          <span className="rl-ph">理智用完，去洗碗。</span>
        </p>
        <noscript>
          <p>這個遊戲要打開 JavaScript 才能玩。</p>
        </noscript>
      </div>
    </section>
  );
}
