"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause } from "lucide-react";
import { MOODS, QUEUE, artSrc, type Mood } from "./art";
import {
  BOX, CELLS, HURRY_MS, RECTS, TIME_MS, cellAt, close, drop, dropIn, foods, grab, hold, isFull, isStuffed, more, nextCell, putBack, queueOf, skip, step, widthOf, type Cell, type Cue, type Food, type Run,
} from "./box";
import { DISHES, type DishId } from "./dishes";
import { nameOf, priceOf, type FateId } from "./fate";
import {
  ASK_NONE, ASK_TEACH, BACK, BRIM, DISH_LINES, HEAVY, HELLO, HELLO_AGAIN, HURRY, JAM, LOOK, LOOK_NONE, PALACES, QUEUE_LINES, REMEMBER, SAME_AGAIN, SAUCE_MORE, SAUCE_SAY, SPILL, SPILL_AGAIN, TEACH_DROP, TEACH_HOLD, TEACH_MING,
} from "./lines";
import { paintBox } from "./pen";
import { Say as Phrases } from "./Say";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

/** 畫面停了這麼久沒動，一定是切走了 */
const GAP_MS = 900;
/** 手指移動不到這麼多，就當成用點的 */
const TAP_PX = 14;
/** 手指會擋住菜，夾到的那一把畫在手指上面一點 */
const LIFT = 34;
/** 第一口自己飛到飯上要多久 */
const FLY_MS = 300;
/** 剛開始這麼短的時間不收。連點「拿便當盒」，後面幾下才不會夾到菜或按到蓋子；還在連點就再等一下，最多等到 START_MAX_MS */
const START_MS = 450;
const START_MAX_MS = 1500;
/** 便當空空的就按蓋子，先問一聲；停這麼久再按，才是真的不夾 */
const ASK_MS = 700;

type PauseReason = "away" | "manual";
type Say = { text: string; mood: Mood; n: number };
/** coach 是還沒有自己放過菜的人。onDone 的 can 是這一盒有沒有自己放過 */
type Props = { run: Run; sound: GameSound; coach: boolean; before: FateId | null; onDone: (g: Run, can: boolean) => void; onQuit: () => void };
type Seen = { phase: Run["phase"]; held: Food | null; n: number; items: Run["items"]; queue: number; left: number; full: boolean };
const seenOf = (g: Run): Seen => ({
  phase: g.phase, held: g.held?.k ?? null, n: g.held?.n ?? 0, items: g.items, queue: queueOf(g.t), left: g.t >= TIME_MS - HURRY_MS ? Math.ceil((TIME_MS - g.t) / 1000) : 0, full: isFull(g),
});
const same = (a: Seen, b: Seen) => (Object.keys(a) as (keyof Seen)[]).every((k) => a[k] === b[k]);
const labelOf = (k: Food) => (k === "sauce" ? "滷汁" : DISHES[k].name);

export default function Play({ run, sound, coach, before, onDone, onQuit }: Props) {
  const live = useRef(run);
  const [seen, setSeen] = useState(() => seenOf(run));
  const [paused, setPaused] = useState<PauseReason | null>(null);
  const [hot, setHot] = useState<Cell | null>(null);
  const [talk, setTalk] = useState<Say>(() => ({
    text: coach ? TEACH_HOLD : !before ? HELLO : run.id % 2 ? REMEMBER.replace("{d}", nameOf(before)) : HELLO_AGAIN[run.id % HELLO_AGAIN.length], mood: "idle", n: 0,
  }));
  const canvas = useRef<HTMLCanvasElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const goOn = useRef<HTMLButtonElement>(null);
  /** 正按著的手指。用鍵盤按著的時候是 "key" */
  const finger = useRef<{ id: number | "key"; x: number; y: number; far: boolean; lift: number } | null>(null);
  const hotNow = useRef<Cell | null>(null);
  /** 按在「蓋起來」上面的手指 */
  const lidFinger = useRef<number | null>(null);
  /** 每一樣菜是什麼時候放下去的 */
  const lands = useRef<number[]>([]);
  /** 會自己把菜放進格子了。不會的人，菜會自己找位置，不會兩手空空 */
  const can = useRef(!coach);
  /** 正自己飛進便當的那一把 */
  const fly = useRef<{ x: number; y: number; at: number; cell: Cell } | null>(null);
  const born = useRef(0);
  const quiet = useRef(0);
  const asked = useRef(0);
  const fresh = useRef(false);

  /** again：同一句也要再跳出來一次，讓人知道有按到 */
  const speak = useCallback((text: string, mood: Mood = "idle", again = false) => setTalk((t) => (t.text === text && t.mood === mood && !again ? t : { text, mood, n: t.n + 1 })), []);
  const aim = useCallback((c: Cell | null) => {
    if (hotNow.current === c) return;
    hotNow.current = c;
    setHot(c);
  }, []);

  // ── 畫便當 ──
  const draw = useCallback(() => {
    const cv = canvas.current;
    const c = cv?.getContext("2d");
    if (!cv || !c || !cv.width) return;
    const g = live.current;
    const now = performance.now();
    const k = cv.width / BOX.w;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(k, 0, 0, k, 0, 0);
    paintBox(c, g.rice, g.items, { hot: hotNow.current, age: (i) => now - (lands.current[i] ?? 0) });
  }, []);
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const fit = () => {
      const k = Math.min(3, window.devicePixelRatio || 1);
      const w = Math.round(cv.clientWidth * k);
      const h = Math.round(cv.clientHeight * k);
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      draw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [draw]);

  /** 手上那一把要畫在哪裡、多大 */
  const carry = useCallback((x: number, y: number) => {
    const el = hand.current;
    const cv = canvas.current;
    const h = live.current.held;
    if (!el || !cv || !h) return;
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    el.style.setProperty("--w", `${(widthOf(h.k, hotNow.current ?? "guan", h.n) * cv.clientWidth) / BOX.w}px`);
  }, []);
  const where = useCallback((x: number, y: number) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((x - r.left) / r.width) * BOX.w, y: ((y - r.top) / r.height) * BOX.h };
  }, []);

  /** 手上這一把自己找位置放好 */
  const settle = useCallback(() => {
    const cell = fly.current?.cell ?? nextCell(live.current.items);
    fly.current = null;
    aim(null);
    dropIn(live.current, cell);
  }, [aim]);

  const pause = useCallback(
    (why: PauseReason) => {
      const g = live.current;
      if (g.phase !== "play") return;
      finger.current = null;
      aim(null);
      setPaused((p) => p ?? why);
      sound.pause();
    },
    [aim, sound],
  );
  const resume = useCallback(() => {
    sound.resume();
    setPaused(null);
  }, [sound]);

  /** 發生的每件事：響一聲，阿姨也講一句 */
  const react = useCallback(
    (cue: Cue, g: Run) => {
      const last = g.items[g.items.length - 1];
      if (cue === "more") sound.play(`more${g.held?.n ?? 2}`);
      else if (cue === "done") sound.end("reveal");
      else sound.play(cue);
      if (cue === "grab" && !can.current) speak(TEACH_DROP);
      else if (cue === "spill") speak(g.spills > 1 ? SPILL_AGAIN : SPILL, "shock");
      else if (cue === "back") speak(can.current ? BACK : TEACH_DROP, "side");
      else if (cue === "full") speak(BRIM, "shock");
      else if (cue === "soft" || cue === "crisp" || cue === "wet") {
        const got = foods(g.items);
        if (coach && (got.length === 1 || !got.some((i) => i.cell === "ming"))) speak(TEACH_MING, "ok");
        else if (isFull(g)) speak(BRIM, "shock");
        else if (got.length === 7) speak(HEAVY, "side");
        else if (got.some((i) => i !== last && i.k === last.k)) speak(SAME_AGAIN, "ok");
        else speak(DISH_LINES[last.k as DishId].hey, "ok");
      } else if (cue === "pour") speak(g.items.filter((i) => i.k === "sauce").length > 1 ? SAUCE_MORE : SAUCE_SAY, "ok");
      else if (cue === "queue") {
        // 還在學怎麼夾的人，提示先留著，不要被排隊的話蓋掉
        if (can.current || foods(g.items).length) speak(QUEUE_LINES[(g.id - 1) % QUEUE_LINES.length][queueOf(g.t) - 1], "side");
        sound.setTension(queueOf(g.t) >= 4 ? 2 : queueOf(g.t) >= 2 ? 1 : 0);
      } else if (cue === "tick" && TIME_MS - g.t > HURRY_MS - 1000) speak(HURRY, "side");
      else if (cue === "look") speak(foods(g.items).length ? LOOK[(g.id - 1) % LOOK.length] : LOOK_NONE);
      else if (cue === "jam") speak(JAM, "shock");
      else if (cue === "lid" || cue === "price") speak("……", "write");
      if ((cue === "spill" || cue === "jam") && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate(60);
        } catch {
          // 不能震就算了
        }
      }
    },
    [coach, sound, speak],
  );

  /** 剛剛發生的事都處理完，畫面跟上 */
  const flush = useCallback(() => {
    const g = live.current;
    while (lands.current.length < g.items.length) lands.current.push(performance.now());
    const cues = g.cues;
    g.cues = [];
    cues.forEach((c) => react(c, g));
    const next = seenOf(g);
    setSeen((old) => (same(old, next) ? old : next));
  }, [react]);

  // 全站唯一的計時器。暫停、離開都會先拆掉它
  useEffect(() => {
    if (paused) return;
    let id = 0;
    let before_ = performance.now();
    const frame = () => {
      const now = performance.now();
      const ms = now - before_;
      before_ = now;
      const g = live.current;
      if (ms > GAP_MS && g.phase === "play") return pause("away");
      if (finger.current && !finger.current.far) hold(g, Math.min(ms, 250));
      const a = fly.current;
      if (a && (!g.held || g.phase !== "play")) {
        fly.current = null;
        aim(null);
      } else if (a) {
        const k = Math.min(1, (now - a.at) / FLY_MS);
        const box = canvas.current!.getBoundingClientRect();
        const r = RECTS[a.cell];
        const [x, y] = [box.left + ((r.x + r.w / 2) / BOX.w) * box.width, box.top + ((r.y + r.h / 2) / BOX.w) * box.width];
        const e = 1 - (1 - k) ** 3;
        if (k < 1) carry(a.x + (x - a.x) * e, a.y + (y - a.y) * e);
        else settle();
      }
      step(g, Math.min(ms, 250));
      flush();
      const f = finger.current;
      if (f && f.id !== "key") carry(f.x, f.y - f.lift);
      draw();
      if (g.phase === "done") return onDone(g, can.current);
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [aim, carry, draw, flush, onDone, pause, paused, settle]);

  useEffect(() => {
    const away = () => pause("away");
    const hidden = () => {
      if (document.visibilityState === "hidden") away();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", away);
    window.addEventListener("blur", away);
    // 夾菜的時候蓋滿整個畫面，後面的選單、推薦和頁尾不能捲、也按不到
    const html = document.documentElement;
    const others = document.querySelectorAll<HTMLElement>("body > :is(header, aside, footer)");
    html.classList.add("bf-lock");
    others.forEach((el) => el.setAttribute("inert", ""));
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", away);
      window.removeEventListener("blur", away);
      html.classList.remove("bf-lock");
      others.forEach((el) => el.removeAttribute("inert"));
    };
  }, [pause]);

  // 先把網頁放大才按開始的人，要讓他用兩根手指縮回來
  useEffect(() => {
    const el = root.current;
    const view = window.visualViewport;
    if (!el || !view) return;
    const zoomed = () => el.toggleAttribute("data-zoomed", view.scale > 1.02);
    zoomed();
    view.addEventListener("resize", zoomed);
    return () => view.removeEventListener("resize", zoomed);
  }, []);

  // ── 手指 ──
  /** 夾起來以後停在菜盤上面，等他點要放哪一格 */
  const rest = useCallback((k: Food) => {
    const r = document.querySelector(`[data-food="${k}"]`)?.getBoundingClientRect();
    if (r) carry(r.left + r.width / 2, r.top + r.height * 0.3);
  }, [carry]);
  useEffect(() => {
    born.current = performance.now();
    quiet.current = born.current + START_MS;
    // 轉方向以後盤子換了位置，停在盤子上的夾子也要跟過去
    const again = () => {
      const h = live.current.held;
      if (h && !finger.current && !fly.current) rest(h.k);
    };
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [rest]);
  /** 還在連點「拿便當盒」的那幾下 */
  const early = () => {
    const now = performance.now();
    if (now >= quiet.current) return false;
    quiet.current = Math.min(now + START_MS, born.current + START_MAX_MS);
    return true;
  };
  const pick = (k: Food, e: React.PointerEvent) => {
    if (paused || seen.phase !== "play" || finger.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (early()) return;
    const g = live.current;
    // 飛到一半又點同一樣，是想再多夾一點；點別樣，先把飛的這把放好
    if (fly.current && g.held?.k === k) {
      fly.current = null;
      aim(null);
    }
    // 已經夾著同一樣，再點一下就是再多夾一點；點別樣就換一樣
    if (g.held?.k === k) more(g);
    else {
      if (g.held) {
        if (can.current && !fly.current) putBack(g);
        else settle();
      }
      if (!grab(g, k)) return flush();
    }
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, lift: e.pointerType === "mouse" ? 0 : LIFT };
    const el = e.target as HTMLElement;
    if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
    carry(e.clientX, e.clientY - finger.current.lift);
    flush();
  };
  useEffect(() => {
    let from: [number, number] | null = null;
    const move = (e: PointerEvent) => {
      const f = finger.current;
      if (!f) {
        // 滑鼠點一下夾起來以後，菜跟著滑鼠走
        if (e.pointerType === "mouse" && live.current.held) carry(e.clientX, e.clientY);
        return;
      }
      if (e.pointerId !== f.id) return;
      from ??= [f.x, f.y];
      f.x = e.clientX;
      f.y = e.clientY;
      if (Math.hypot(f.x - from[0], f.y - from[1]) > TAP_PX) f.far = true;
      const p = where(f.x, f.y - f.lift);
      aim(f.far ? cellAt(p.x, p.y) : null);
    };
    const up = (e: PointerEvent) => {
      const f = finger.current;
      if (!f || e.pointerId !== f.id) return;
      from = null;
      finger.current = null;
      const g = live.current;
      const cell = hotNow.current;
      aim(null);
      if (!g.held) return;
      if (cell) {
        const p = where(e.clientX, e.clientY - f.lift);
        drop(g, cell, p.x, p.y);
        can.current = true;
      } else if (!can.current && !foods(g.items).length) {
        // 第一口：在哪裡放開都算，自己飛到飯上
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        fly.current = { x: e.clientX, y: e.clientY - f.lift, at: performance.now() - (still ? FLY_MS : 0), cell: "ming" };
        aim("ming");
      } else if (f.far) putBack(g);
      else rest(g.held.k);
      flush();
    };
    // 來電、系統手勢把手指搶走：不是玩家放開的，菜先留在夾子上
    const lost = (e: PointerEvent) => {
      const f = finger.current;
      if (!f || e.pointerId !== f.id) return;
      from = null;
      finger.current = null;
      aim(null);
      if (live.current.held) rest(live.current.held.k);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", lost);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", lost);
    };
  }, [aim, carry, flush, rest, where]);

  const shut = () => {
    const g = live.current;
    if (g.phase === "play" && !g.items.length && !g.held) {
      if (early()) return;
      const now = performance.now();
      const sure = asked.current > 0 && now - asked.current > ASK_MS;
      asked.current = now;
      if (!sure) return speak(can.current ? ASK_NONE : ASK_TEACH, "side");
    }
    close(g);
    flush();
  };
  /** 剛甩完一把菜馬上按，有些瀏覽器以為還在滑，不會送出點擊。手指放開的時候還在按鈕上，就算按到 */
  const lidUp = (e: React.PointerEvent) => {
    if (lidFinger.current !== e.pointerId) return;
    lidFinger.current = null;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) shut();
  };

  /** 點格子放菜。鍵盤和報讀軟體點的沒有位置，就放中間偏一點 */
  const into = (cell: Cell, e: React.MouseEvent) => {
    const g = live.current;
    if (g.phase !== "play") return;
    const k = g.held?.k;
    if (!k) return speak(TEACH_HOLD, "idle", true);
    const r = RECTS[cell];
    const n = g.items.length;
    const p = e.detail ? where(e.clientX, e.clientY) : { x: r.x + r.w * (0.35 + ((n * 0.37) % 0.3)), y: r.y + r.h * (0.4 + ((n * 0.23) % 0.25)) };
    fly.current = null;
    aim(null);
    drop(g, cell, p.x, p.y);
    can.current = true;
    flush();
    if (!e.detail) document.querySelector<HTMLElement>(`[data-food="${k}"]`)?.focus();
  };

  // ── 鍵盤：按住空白鍵夾菜，放開以後選格子 ──
  const keyDown = (k: Food, e: React.KeyboardEvent) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat || paused || finger.current) return;
    const g = live.current;
    if (fly.current) settle();
    if (g.held && g.held.k !== k) putBack(g);
    if (!g.held && !grab(g, k)) return flush();
    finger.current = { id: "key", x: 0, y: 0, far: false, lift: 0 };
    rest(k);
    flush();
  };
  const keyUp = (e: React.KeyboardEvent) => {
    if ((e.key !== " " && e.key !== "Enter") || finger.current?.id !== "key") return;
    e.preventDefault();
    finger.current = null;
    if (live.current.held) document.querySelector<HTMLElement>('[data-cell="ming"]')?.focus();
  };
  /** 報讀軟體直接點，沒有按住這回事，就給它剛剛好的一把 */
  const click = (k: Food, e: React.MouseEvent) => {
    const g = live.current;
    if (e.detail || finger.current || g.held?.k === k) return;
    if (g.held) {
      if (can.current && !fly.current) putBack(g);
      else settle();
    }
    if (!grab(g, k)) return flush();
    more(g);
    more(g);
    rest(k);
    flush();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.repeat) return;
      if (paused) return resume();
      const g = live.current;
      if (!g.held) return pause("manual");
      const k = g.held.k;
      finger.current = null;
      fly.current = null;
      aim(null);
      putBack(g);
      flush();
      document.querySelector<HTMLElement>(`[data-food="${k}"]`)?.focus();
    };
    // 按著空白鍵的時候切走，放開的那一下收不到
    const drop_ = () => {
      if (finger.current?.id === "key") finger.current = null;
    };
    window.addEventListener("keydown", key);
    window.addEventListener("blur", drop_);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", drop_);
    };
  }, [aim, flush, pause, paused, resume]);
  useEffect(() => {
    if (!paused) return;
    fresh.current = false;
    goOn.current?.focus({ preventScroll: true });
  }, [paused]);
  /** 離開前就按著的手指，回來放開不算按到 */
  const really = (e: React.MouseEvent, f: () => void) => {
    if (e.detail === 0 || fresh.current) f();
  };

  const { phase, held, n, items, queue, left, full } = seen;
  const busy = phase !== "play";
  const tray = (k: Food) => ({
    "data-food": k, "data-held": held === k || undefined,
    onPointerDown: (e: React.PointerEvent) => pick(k, e), onKeyDown: (e: React.KeyboardEvent) => keyDown(k, e), onKeyUp: keyUp, onClick: (e: React.MouseEvent) => click(k, e),
  });
  const kinds = new Set(foods(items).map((i) => i.k)).size;
  const inCell = (c: Cell) => items.filter((i) => i.cell === c).map((i) => labelOf(i.k));

  return (
    <div className="bf-play" ref={root} data-phase={phase} data-held={!!held || undefined} data-full={full || undefined} onContextMenu={(e) => e.preventDefault()} onClick={busy ? () => { skip(live.current); flush(); } : undefined}>
      <div className="bf-stage" inert={!!paused}>
        {/* eslint-disable @next/next/no-img-element -- 去背插畫 */}
        <div className="bf-boss">
          <div className="bf-cat" key={`m${talk.mood}`} data-mood={talk.mood}>
            {MOODS.map((m) => <img key={m} src={artSrc(`boss-${m}`)} alt="" draggable={false} data-on={m === talk.mood || undefined} />)}
          </div>
          <p className="bf-say" key={talk.n} role="status"><Phrases text={talk.text} /></p>
          <p className="bf-queue" role="img" aria-label={queue ? `後面排了 ${queue} 個` : "後面沒有人"}>
            {QUEUE.map((q, i) => <img key={q} src={artSrc(q)} alt="" draggable={false} data-here={i < queue || undefined} />)}
          </p>
        </div>
        <div className="bf-hud">
          <SoundButton sound={sound} className="bf-round" />
          <button type="button" className="bf-round" onClick={() => pause("manual")} disabled={busy} aria-label="暫停">
            <Pause size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="bf-counter" role="group" aria-label="今天的菜，按住可以夾多一點">
          {run.menu.map((d) => (
            <button key={d} type="button" className="bf-tray" disabled={busy} {...tray(d)} aria-label={held === d ? `${DISHES[d].name}，夾著第 ${n} 級的份量` : `夾${DISHES[d].name}`}>
              <span className="bf-pan" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => <img key={i} src={artSrc(d)} alt="" draggable={false} />)}
              </span>
              <span className="bf-tag">{DISHES[d].name}</span>
            </button>
          ))}
        </div>

        <div className="bf-table">
          <div className="bf-box" data-jam={(phase === "lid" && isStuffed(items)) || undefined}>
            <canvas ref={canvas} aria-hidden="true" />
            {CELLS.map((c) => {
              const r = RECTS[c];
              const has = inCell(c);
              return (
                <button
                  key={c} type="button" data-cell={c} data-has={has.length > 0 || undefined} data-hot={hot === c || undefined} className="bf-cell" disabled={busy} onClick={(e) => into(c, e)}
                  aria-label={`${PALACES[c].name}，${PALACES[c].who}。${has.length ? `已經有${has.join("、")}` : "還空著"}${held ? `。把${labelOf(held)}放這裡` : ""}`}
                  style={{ left: `${(r.x / BOX.w) * 100}%`, top: `${(r.y / BOX.h) * 100}%`, width: `${(r.w / BOX.w) * 100}%`, height: `${(r.h / BOX.h) * 100}%` }}
                >
                  <b>{PALACES[c].name}</b>
                  <span>{PALACES[c].who}</span>
                </button>
              );
            })}
            <div className="bf-lid" aria-hidden="true">
              <i />
              {phase === "price" && <b>{priceOf({ rice: run.rice, seed: run.seed, saw: "none", num: 0, items })}</b>}
            </div>
          </div>
        </div>

        <div className="bf-foot">
          <button type="button" className="bf-pot" disabled={busy} {...tray("sauce")} aria-label={held === "sauce" ? `滷汁，舀了第 ${n} 級的份量` : "舀滷汁"}>
            <img src={artSrc("ladle")} alt="" draggable={false} />
            <span>滷汁</span>
          </button>
          <button type="button" className="bf-btn bf-btn-red bf-close" disabled={busy} onPointerDown={(e) => { if (e.pointerType !== "mouse" && !finger.current) lidFinger.current = e.pointerId; }} onPointerUp={lidUp} onClick={shut}>
            蓋起來{left > 0 && phase === "play" && <em aria-hidden="true">{left}</em>}
          </button>
        </div>

        {/* 放在舞台裡面，阿姨的話和兩顆按鈕才蓋得過夾子 */}
        <div className="bf-hand" ref={hand} data-on={(!!held && !paused) || undefined} data-n={n} data-sauce={held === "sauce" || undefined} aria-hidden="true">
          {held && held !== "sauce" && <img key={`${held}${n}`} className="bf-clump" src={artSrc(held)} alt="" draggable={false} />}
          <img className="bf-tool" src={artSrc(held === "sauce" ? "ladle" : "tongs")} alt="" draggable={false} />
        </div>
      </div>

      {phase === "look" && (
        <div className="bf-look" aria-hidden="true">
          <img src={artSrc("boss-look")} alt="" draggable={false} />
          <p>{foods(items).length ? LOOK[(run.id - 1) % LOOK.length] : LOOK_NONE}</p>
        </div>
      )}
      {/* eslint-enable @next/next/no-img-element */}

      {paused && (
        <div className="bf-paused" onPointerDown={() => (fresh.current = true)} role="dialog" aria-modal="true" aria-labelledby="bf-paused-title">
          <div>
            <h2 id="bf-paused-title">{paused === "away" ? "便當幫你留著" : "先想一下"}</h2>
            <p><Phrases text={kinds ? `已經夾了 ${kinds} 樣，後面的人也先不排了。` : "還沒夾菜，慢慢來。"} /></p>
            <button type="button" ref={goOn} className="bf-btn bf-btn-red" onClick={(e) => really(e, resume)}>繼續夾</button>
            <button type="button" className="bf-text" onClick={(e) => really(e, onQuit)}>不夾了</button>
          </div>
        </div>
      )}
    </div>
  );
}
