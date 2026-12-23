"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause } from "lucide-react";
import { art, artSrc } from "./art";
import { LIVES, limitOf, release, tensionOf, tick, type News, type Phase, type Run } from "./game";
import { BOX, WIN, type Act, type Key, type LevelId } from "./levels";
import { LINES } from "./lines";
import type { View } from "./pen";
import { Say } from "./Say";
import { paint } from "./scenes";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

export type PauseReason = "manual" | "away";
/** 兩格畫面隔這麼久，代表手機去做別的事了 */
const GAP_MS = 1200;
/** 按「繼續」以後，先看一下畫面再開始 */
const HOLD_MS = 900;

/** 畫面上看得出差別的東西。變了才叫 React 重畫，中間的動畫都在畫布上 */
type Seen = { turn: number; phase: Phase; level: LevelId; n: number; lives: number; news: News; end: number | null; missed: boolean; hold: boolean };
const seenOf = (g: Run): Seen => ({ turn: g.turn, phase: g.phase, level: g.level, n: g.n, lives: g.lives, news: g.news, end: g.s.end, missed: g.missed, hold: g.hold > 0 });
const same = (a: Seen, b: Seen) => a.turn === b.turn && a.phase === b.phase && a.n === b.n && a.lives === b.lives && a.news === b.news && a.end === b.end && a.hold === b.hold;

const NEWS: Record<NonNullable<News>, string> = { faster: "變快！", life: "撿回一隻拖鞋！", rival: "超過朋友了！" };
const KEYS: Record<string, Key> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "up", " ": "go", Enter: "go" };

type Props = { run: Run; sound: GameSound; onDone: (g: Run) => void; onQuit: () => void };
export default function Play({ run, sound, onDone, onQuit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fuse = useRef<HTMLElement>(null);
  const live = useRef(run);
  const acts = useRef<Act[]>([]);
  /** 格子畫在畫面上的哪裡、多大 */
  const fit = useRef({ k: 1, x: 0, y: 0, dpr: 1, w: 1, h: 1 });
  const [seen, setSeen] = useState<Seen>(() => seenOf(run));
  const [paused, setPaused] = useState<PauseReason | null>(null);
  const finger = useRef<number | null>(null);
  const goOn = useRef<HTMLButtonElement>(null);
  /** 暫停跳出來時手指還按著，放開會剛好按到底下的按鈕。要在這個畫面上重新按才算；鍵盤按的 detail 是 0 */
  const fresh = useRef(false);
  const really = (e: React.MouseEvent, act: () => void) => {
    if (fresh.current || e.detail === 0) act();
  };

  const draw = useCallback(() => {
    const cv = canvas.current;
    const c = cv?.getContext("2d");
    if (!cv || !c) return;
    const g = live.current;
    const { k, x, y, dpr, w, h } = fit.current;
    const v: View = { x0: -x / k, y0: -y / k, x1: (w - x) / k, y1: (h - y) / k };
    c.setTransform(k * dpr, 0, 0, k * dpr, x * dpr, y * dpr);
    if (g.phase === "cue" || g.phase === "play" || g.phase === "after") paint({ c, v, art, clock: performance.now() / 1000 }, g.level, g.s);
    if (fuse.current) fuse.current.style.transform = `scaleX(${g.phase === "play" || g.phase === "after" ? Math.max(0, 1 - g.s.t / g.s.limit).toFixed(4) : 1})`;
  }, []);

  // 量畫面：直的時候指令在上面，橫的時候指令在左邊
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const measure = () => {
      const [w, h] = [cv.clientWidth, cv.clientHeight];
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const flat = w > h * 1.1;
      const top = flat ? 0 : Math.min(170, Math.max(112, h * 0.19));
      const k = Math.min(w / BOX.w, (h - top) / (BOX.h + (flat ? 12 : 26)));
      const spare = h - top - BOX.h * k;
      fit.current = { k, dpr, w, h, x: flat ? Math.max((w - BOX.w * k) / 2, Math.min(w - BOX.w * k - 8, w * 0.34)) : (w - BOX.w * k) / 2, y: top + spare * (flat ? 0.5 : 0.42) };
      // 大小沒變就不要重設，一重設整張會閃一格空白
      const [cw, ch] = [Math.round(w * dpr), Math.round(h * dpr)];
      if (cv.width !== cw) cv.width = cw;
      if (cv.height !== ch) cv.height = ch;
      draw();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [draw]);

  const pause = useCallback(
    (why: PauseReason) => {
      const g = live.current;
      if (g.phase === "done" || (g.phase === "after" && !g.lives)) return;
      acts.current = [];
      finger.current = null;
      release(g);
      setPaused((p) => p ?? why);
      sound.pause();
    },
    [sound],
  );
  const resume = useCallback(() => {
    const g = live.current;
    acts.current = [];
    g.hold = HOLD_MS;
    sound.resume();
    setSeen(seenOf(g));
    setPaused(null);
  }, [sound]);

  // 全站唯一的計時器。暫停、離開都會先拆掉它
  useEffect(() => {
    if (paused) return;
    let id = 0;
    let before = performance.now();
    const frame = () => {
      const now = performance.now();
      const ms = now - before;
      before = now;
      const g = live.current;
      if (ms > GAP_MS && !(g.phase === "after" && !g.lives)) return pause("away");
      const mine = acts.current;
      acts.current = [];
      tick(g, ms, mine);
      for (const c of g.cues) {
        if (c === "over") sound.end("over");
        else sound.play(c);
      }
      if ((g.cues.includes("fail") || g.cues.includes("over")) && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate(80);
        } catch {
          // 不能震就算了
        }
      }
      if (g.phase === "card") sound.setTension(tensionOf(g.n));
      draw();
      if (g.phase === "done") return onDone(g);
      const next = seenOf(g);
      setSeen((old) => (same(old, next) ? old : next));
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [draw, onDone, pause, paused, sound]);

  useEffect(() => {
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
    root.classList.add("ts-lock");
    others.forEach((el) => el.setAttribute("inert", ""));
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", away);
      window.removeEventListener("blur", away);
      root.classList.remove("ts-lock");
      others.forEach((el) => el.removeAttribute("inert"));
    };
  }, [pause]);

  // 先把網頁放大才按開始的人，要讓他用兩根手指縮回來。平常不開，免得兩根拇指輪流點被當成縮放
  useEffect(() => {
    const el = canvas.current;
    const view = window.visualViewport;
    if (!el || !view) return;
    const zoomed = () => {
      el.style.touchAction = view.scale > 1.02 ? "pinch-zoom" : "";
    };
    zoomed();
    view.addEventListener("resize", zoomed);
    return () => view.removeEventListener("resize", zoomed);
  }, []);

  // 手指。最後放上來的那一根算數，兩根拇指輪流點才不會漏
  const spot = (e: PointerEvent | React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const f = fit.current;
    return { x: (e.clientX - r.left - f.x) / f.k, y: (e.clientY - r.top - f.y) / f.k };
  };
  const down = (e: React.PointerEvent) => {
    if (paused || (e.pointerType === "mouse" && e.button !== 0)) return;
    finger.current = e.pointerId;
    acts.current.push({ k: "down", ...spot(e) });
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerId === finger.current) acts.current.push({ k: "move", ...spot(e) });
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== finger.current) return;
      finger.current = null;
      acts.current.push({ k: "up", ...spot(e) });
    };
    // 來電、系統手勢把手指搶走：不是玩家放開的，當成沒碰過，垃圾不會自己飛出去
    const lost = (e: PointerEvent) => {
      if (e.pointerId !== finger.current) return;
      finger.current = null;
      acts.current = [];
      release(live.current);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", lost);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", lost);
    };
  }, []);

  // 鍵盤
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.repeat) return paused ? resume() : pause("manual");
      const k = KEYS[e.key];
      if (!k || paused || (e.target as HTMLElement).closest?.("button, a")) return;
      e.preventDefault();
      if (!e.repeat) acts.current.push({ k: "key", key: k });
    };
    const off = (e: KeyboardEvent) => {
      const k = KEYS[e.key];
      if (k && !paused) acts.current.push({ k: "off", key: k });
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", off);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", off);
    };
  }, [pause, paused, resume]);
  useEffect(() => {
    if (!paused) return;
    fresh.current = false;
    goOn.current?.focus({ preventScroll: true });
  }, [paused]);

  const { phase, level, n, lives, end, news, missed } = seen;
  const lines = LINES[level];
  const inLevel = phase === "cue" || phase === "play" || phase === "after";
  const failed = phase === "after" && end !== null && end !== WIN;
  const mood = phase === "ready" ? "idle" : missed ? "oops" : "yay";

  return (
    <div className="ts-play" data-phase={phase} data-level={inLevel ? level : undefined} data-out={failed || undefined} onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvas} tabIndex={0} inert={!!paused} onPointerDown={down} aria-label={inLevel ? `${lines.cmd}時間很短，用手指、滑鼠或空白鍵玩` : "準備下一關"} role="img" />

      {!inLevel && (
        <div className="ts-between" key={`b${seen.turn}`} data-news={news ?? undefined}>
          <p className="ts-news">{phase === "ready" ? "一關三秒" : news ? NEWS[news] : "\u00a0"}</p>
          <p className="ts-count">{phase === "ready" ? "準備" : n}</p>
          {/* eslint-disable @next/next/no-img-element -- 去背插畫 */}
          <img className="ts-cat" src={artSrc(`cat-${mood}`)} alt="" draggable={false} />
          <p className="ts-lives" role="img" aria-label={`還有 ${lives} 隻拖鞋`}>
            {Array.from({ length: LIVES }, (_, i) => (
              <img key={i} src={artSrc("slipper")} alt="" draggable={false} data-gone={i >= lives || undefined} data-now={(missed && i === lives) || (news === "life" && i === lives - 1) || undefined} />
            ))}
          </p>
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      )}

      {inLevel && (
        <p className="ts-cmd" key={`c${seen.turn}${failed}${seen.hold}`} data-small={failed || undefined} style={{ "--n": [...lines.cmd].length } as React.CSSProperties} role="status">
          {failed ? <Say text={lines.why[end!] ?? ""} /> : end === WIN ? "過！" : lines.cmd}
        </p>
      )}

      <div className="ts-hud" inert={!!paused}>
        <p className="ts-n" aria-label={`過了 ${n} 關`}>{inLevel && n}</p>
        <SoundButton sound={sound} className="ts-round" />
        <button type="button" className="ts-round" onClick={() => pause("manual")} aria-label="暫停">
          <Pause size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="ts-fuse" data-on={inLevel || undefined} data-short={limitOf(n) < 2 || undefined} aria-hidden="true"><i ref={fuse} /></div>

      {paused && (
        <div className="ts-paused" onPointerDown={() => (fresh.current = true)} role="dialog" aria-modal="true" aria-labelledby="ts-paused-title">
          <div>
            <h2 id="ts-paused-title">{paused === "away" ? "貓在原地等你" : "先喘一口氣"}</h2>
            <p>過了 {n} 關，還有 {lives} 隻拖鞋。</p>
            <button type="button" ref={goOn} className="ts-btn ts-btn-gold" onClick={(e) => really(e, resume)}>繼續</button>
            <button type="button" className="ts-text" onClick={(e) => really(e, onQuit)}>不玩了</button>
          </div>
        </div>
      )}
    </div>
  );
}
