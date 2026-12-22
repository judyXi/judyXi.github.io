"use client";

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import AllToolsLink from "@/components/AllToolsLink";
import { Bottle, CAT_PICS, Hand } from "./Art";
import { drinkSound } from "./audio/connect";
import { SoundButton } from "./audio/SoundButton";
import Gate from "./Gates";
import { CREDITS, MUSIC } from "./music";
import ReceiptView from "./ReceiptView";
import Scene, { warmOf, type SceneProps } from "./Scene";
import { cue } from "./sound";
import {
  ADDONS, APP_OPEN, DRINKS, GAME_PATH, GAME_TITLE, OPENING, PUT_BACK, QUICK, WANDERED,
  askOf, calmOf, clock, heatOf, isPlaying, offered, parseSaved, play, popsicleOf, pushOf, queueOf, screenOf, secondsOf,
  type DrinkId, type State,
} from "./game";

// 玩到一半重新整理、或點去別頁再按上一頁，都接得回來；關掉分頁就清掉
const STORAGE_KEY = "just-a-drink:v1";
const NAV_HEIGHT = 64;
/** 剛換畫面的一瞬間不收按鈕，連點的第二下才不會幫你回答還沒看到的下一題 */
const PAUSE = { gate: 420, same: 400, run: 340, peel: 0 };
/** 還在連點就再等一下，等手停下來；但最多等這麼久，不會一直按不到 */
const REST = 260;
const LONGEST = 1100;
/** 按鍵上記的時間，比現在早超過這麼久就不採信 */
const STALE = 3000;

// 結完帳離開，再從總頁的卡片點進來，是想重新買一次；按上一頁回來，才是想看剛剛那張收據
let left = false;
let wentBack = false;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    wentBack = window.location.pathname.startsWith(GAME_PATH);
  });
}

function sceneOf(s: State): Omit<SceneProps, "queue" | "melt" | "sighs" | "heat" | "push"> {
  const goods = (s.step === "addon" ? [...s.items, ...offered(s)] : s.items).join(",");
  const base = { drink: s.drink, goods, hot: s.perks.includes("heat") };
  switch (s.step) {
    case "member":
      return { ...base, machine: s.n ? "sell" : "hello", me: s.n ? "flat" : "smile" };
    case "phone":
      return { ...base, machine: "calm", cat: false, me: s.n ? "shock" : "flat" };
    case "proof":
      return { ...base, machine: "think", me: "flat" };
    case "points":
      return { ...base, machine: "sell", me: "bored" };
    case "addon":
      return { ...base, machine: s.n > 2 ? "sad" : "sell", me: s.n ? "bored" : "shock" };
    case "almost":
      return { ...base, machine: s.n ? "sell" : "calm", me: s.n === WANDERED ? "bored" : s.n ? "shock" : "flat" };
    case "app":
      return { ...base, machine: s.n === APP_OPEN ? "hello" : s.n === 1 ? "sad" : s.n === 2 ? "think" : "sell", me: s.n === APP_OPEN ? "shock" : "bored" };
    case "quick":
      return { ...base, machine: "calm", drinkHere: s.n !== PUT_BACK, me: s.n === PUT_BACK ? "shock" : "flat" };
    case "last":
      return { ...base, machine: s.n > 1 ? "sad" : s.n ? "think" : "hello", clerk: s.n ? "flat" : "bored", whisper: s.n === 1, me: s.n > 1 ? "shock" : s.n ? "flat" : "bored" };
    default:
      return { ...base, machine: "off", clerk: "smile", me: "closed" };
  }
}

function pauseFor(s: State): number {
  if (s.step === "points" && s.n > 0) return PAUSE.peel;
  if (s.step === "almost" && s.n > 0 && s.n < WANDERED) return PAUSE.run;
  // 退掉的那一樣留在原位、按不到第二次，所以可以一口氣連著退
  if (s.step === "addon" && s.n > 0 && s.n < ADDONS.length) return PAUSE.peel;
  if (s.step === "last" && s.n > 1) return PAUSE.peel;
  if (s.step === "quick" && s.n > 0 && s.n < QUICK.length) return PAUSE.same;
  return PAUSE.gate;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 剛剛按的那顆在哪裡，字就從那裡飄起來。用鍵盤按也一樣 */
function spotOf(box: HTMLElement | null): [number, number] | undefined {
  const e = window.event?.target;
  const b = e instanceof Element ? e.closest("button")?.getBoundingClientRect() : null;
  if (!box || !b) return undefined;
  const all = box.getBoundingClientRect();
  return [Math.min(84, Math.max(16, ((b.left + b.width / 2 - all.left) / all.width) * 100)), b.top - all.top];
}

/** 按鈕不在看得到的範圍裡，就捲到剛好看得到 */
function keepInView(el: Element | null | undefined) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const below = r.bottom + 36 - window.innerHeight;
  const above = r.top - NAV_HEIGHT - 44;
  if (below > 0) window.scrollBy({ top: below, behavior: "instant" });
  else if (above < 0 && r.top < NAV_HEIGHT + 8) window.scrollBy({ top: above, behavior: "instant" });
}

/** 每一題都回到同一個位置：櫃檯貼著選單。放不下就再往下捲到按鈕露出來，但問題不能被選單蓋住 */
function settle(box: HTMLElement | null) {
  const card = box?.querySelector(".jd-bubble")?.getBoundingClientRect();
  if (!box || !card) return;
  const view = box.getBoundingClientRect();
  const counter = box.querySelector(".jd-scene")?.getBoundingClientRect().bottom ?? 0;
  if (view.top >= NAV_HEIGHT && Math.max(card.bottom + 8, counter) <= window.innerHeight) return;
  const up = view.top - NAV_HEIGHT;
  const over = Math.max(0, card.bottom - up + 10 - window.innerHeight);
  // 直的畫面裡，計分列固定在選單下面，也會蓋住問題
  const board = card.left < view.left + view.width / 4 ? (box.querySelector(".jd-board")?.clientHeight ?? 0) : 0;
  window.scrollBy({ top: up + Math.min(over, card.top - up - NAV_HEIGHT - board - 6), behavior: "instant" });
}

export default function JustADrink() {
  const [{ s, hit }, dispatch] = useReducer(play, OPENING);
  const [loaded, setLoaded] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const now = useRef(s);
  const last = useRef<number | null>(null);
  const openAt = useRef(0);
  const changedAt = useRef(0);
  const moved = useRef(false);
  const restored = useRef(false);

  // 拿飲料之前不會出聲。之後都靠下面喊的 cue 自己接；離開這一頁就整個關掉。要寫在喊 cue 的那幾段前面
  const [audio] = useState(() => drinkSound(MUSIC));
  useEffect(() => audio.listen(), [audio]);

  useLayoutEffect(() => {
    now.current = s;
  });

  useEffect(() => {
    let saved: State | null = null;
    try {
      saved = parseSaved(window.sessionStorage.getItem(STORAGE_KEY));
    } catch {
      // 有些瀏覽器會擋儲存，擋了就從頭玩
    }
    if (saved?.step === "done" && left && !wentBack) saved = null;
    /* eslint-disable react-hooks/set-state-in-effect -- 瀏覽器儲存只能在載入後讀 */
    if (saved) dispatch({ type: "load", state: saved });
    setLoaded(true);
    restored.current = !!saved && isPlaying(saved);
    /* eslint-enable react-hooks/set-state-in-effect */
    return () => {
      left = true;
      wentBack = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (s.step === "shop") window.sessionStorage.removeItem(STORAGE_KEY);
      else window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // 存不了不影響玩
    }
  }, [s, loaded]);

  // 計時：只算看著這一頁的時間。切去別的 App、鎖螢幕都不算
  const flush = useCallback(() => {
    const t = performance.now();
    if (last.current !== null) dispatch({ type: "tick", ms: Math.min(t - last.current, 5000) });
    last.current = document.visibilityState === "visible" ? t : null;
  }, []);
  const playing = isPlaying(s);
  useEffect(() => {
    if (!playing) return;
    last.current = document.visibilityState === "visible" ? performance.now() : null;
    const id = window.setInterval(flush, 250);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", flush);
      last.current = null;
    };
  }, [playing, flush]);

  /** 剛換畫面、或還在連點，這一下就不算 */
  const tooSoon = useCallback(() => {
    // 用手指按下去的時間，不用程式輪到它的時間：手機卡住的時候，早就按完的那幾下會晚一點才送到
    // 有些瀏覽器記的時間不準（負數，或休眠過就一直慢），差太多就改用現在的時間，不然會永遠按不動
    const real = performance.now();
    const stamp = window.event?.timeStamp ?? 0;
    const t = stamp > 0 && stamp <= real && real - stamp < STALE ? stamp : real;
    if (t >= openAt.current) return false;
    // 會跑的按鈕要追著按，不加時間
    if (pauseFor(now.current) >= PAUSE.same) openAt.current = Math.min(Math.max(openAt.current, t + REST), changedAt.current + LONGEST);
    return true;
  }, []);

  const act = useCallback(
    (choice: string, value?: number) => {
      if (tooSoon()) return;
      audio.touch();
      const at = screenOf(now.current);
      flush();
      moved.current = true;
      dispatch({ type: "pick", at, choice, value, spot: spotOf(stage.current) });
    },
    [flush, tooSoon, audio],
  );

  const grab = useCallback((drink: DrinkId) => {
    moved.current = true;
    dispatch({ type: "grab", drink });
  }, []);

  const restart = useCallback(() => {
    if (tooSoon()) return;
    moved.current = true;
    dispatch({ type: "reset" });
  }, [tooSoon]);

  // 換畫面之後：先擋一下連點，再把焦點和捲動位置帶過去
  const screen = screenOf(s);
  const shown = useRef(screen);
  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = screen;
    if (from === screen) return;
    changedAt.current = performance.now();
    // 重新整理接回來的畫面不是按出來的，不用擋
    // 撕貼紙、拔插頭可以狂按：手指比畫面快的那幾下也要算
    const pause = pauseFor(now.current);
    openAt.current = moved.current && pause ? changedAt.current + pause : 0;
    if (restored.current) settle(stage.current);
    restored.current = false;
    if (!moved.current) return;
    moved.current = false;

    const box = stage.current;
    const [step] = screen.split(":");
    if (step === "shop" || step === "done") {
      top.current?.scrollIntoView({ block: "start", behavior: "instant" });
      top.current?.querySelector<HTMLElement>("[data-say]")?.focus({ preventScroll: true });
      return;
    }
    if (!box) return;

    // 問題換了，焦點回到問題；只是按鈕變了，焦點留在原地，原地沒了才往下一顆移
    const newQuestion = pauseFor(now.current) === PAUSE.gate;
    const active = document.activeElement;
    const lost = !active || active === document.body || !box.contains(active) || active.matches(":disabled");
    const target = box.querySelector<HTMLElement>(newQuestion ? "[data-say]" : "[data-next]");
    if (newQuestion || lost) target?.focus({ preventScroll: true });

    if (newQuestion) settle(box);
  }, [screen]);

  // 重新整理、轉橫、網址列讓畫面變矮：等畫面定下來，再確認這一題和會跑的按鈕都還看得到
  const running = s.step === "almost";
  const spot = running ? s.n : -1;
  useEffect(() => {
    if (!loaded || !playing) return;
    let id = 0;
    let width = window.innerWidth;
    const later = (turned: boolean) => {
      window.clearTimeout(id);
      id = window.setTimeout(() => {
        if (turned) settle(stage.current);
        if (running) keepInView(stage.current?.querySelector("[data-run]"));
      }, 360);
    };
    const resized = () => {
      later(window.innerWidth !== width);
      width = window.innerWidth;
    };
    later(false);
    window.addEventListener("resize", resized);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("resize", resized);
    };
  }, [loaded, playing, running, spot]);

  // 聲音的觸發點。這裡只負責喊，沒有聲音也照玩
  const heat = heatOf(s);
  const push = pushOf(s);
  const queue = queueOf(s);
  const calm = calmOf(s);
  const edge = playing && calm < 0.35;
  const ask = askOf(s);
  const mood = s.step === "shop" || s.step === "done" ? s.step : s.step === "pay" ? "quiet" : heat;
  const small = !!hit && ["peel", "dodge", "tug", "pet"].includes(hit.kind);
  const heard = useRef({ sighs: 0, queue: 1 });
  useEffect(() => {
    if (!hit) return;
    const { kind, streak } = hit;
    const heat = heatOf(now.current);
    // 拉完第一下，畫面走到第 2 句
    cue(kind === "tug" ? { name: kind, pull: now.current.n - 1, streak, heat } : { name: kind, streak, heat });
  }, [hit]);
  useEffect(() => {
    if (loaded) cue({ name: "scene", scene: mood, push });
  }, [loaded, mood, push]);
  // 插頭拔掉以後，機器不會再嗶
  const asking = playing && s.step !== "pay";
  useEffect(() => {
    if (asking) cue({ name: "ask", from: now.current.step === "quick" ? "clerk" : "machine", heat: heatOf(now.current) });
  }, [asking, ask]);
  useEffect(() => {
    if (edge) cue({ name: "edge", heat: heatOf(now.current) });
  }, [edge]);
  useEffect(() => {
    const was = heard.current;
    heard.current = { sighs: s.sighs, queue };
    if (!playing || !hit) return; // 重新整理接回來的，不用把之前的再演一次
    if (s.sighs > was.sighs) cue({ name: "sigh", heat });
    if (queue > was.queue) cue({ name: "join", heat });
  }, [s.sighs, queue, heat, playing, hit]);

  if (s.step === "done") {
    return (
      <div ref={top} className="scroll-mt-16">
        {hit?.kind === "paid" && <Hooray />}
        <ReceiptView s={s} onRestart={restart} mute={<SoundButton sound={audio.sound} className="jd-sound" />} />
      </div>
    );
  }

  return (
    <div ref={top} className="scroll-mt-16">
      <section className={`jd-page ${s.step === "shop" ? "jd-page-shop" : ""}`}>
        <div className="mx-auto max-w-[40rem] px-4 pt-3 sm:pt-6">
          <div className="flex items-start justify-between">
            <AllToolsLink className="-mt-1 py-1" />
            {s.step === "shop" && <SoundButton sound={audio.sound} className="jd-sound" />}
          </div>
          <h1 data-say={s.step === "shop" ? "" : undefined} tabIndex={-1} className="text-[1.75rem] font-bold leading-snug outline-none sm:text-[2.25rem]">
            {GAME_TITLE}
          </h1>
        </div>
        {s.step === "shop" ? (
          <Shop ready={loaded} tooSoon={tooSoon} onReach={audio.start} onGrab={grab} />
        ) : (
          <div
            ref={stage}
            className={`jd-stage ${s.step === "pay" ? "is-quiet" : `jd-heat-${heat}`} ${edge ? "is-edge" : ""}`}
            // 按鈕跑掉之後點到空白的地方，焦點不要跟著不見
            onMouseDown={(e) => {
              if (!(e.target as Element).closest("button, a")) e.preventDefault();
            }}
            // 按住 Enter 或空白鍵不放，只算一下
            onKeyDownCapture={(e) => {
              if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
            }}
          >
            <div className={`jd-top ${s.step === "pay" ? "is-off" : ""}`} style={{ ["--warm" as string]: warmOf(heat, push) }}>
              <p className="jd-board">
                <span>
                  <span className="sr-only">結帳花了</span>
                  <b className="tabular-nums">{clock(secondsOf(s))}</b>
                </span>
                <span>
                  不用謝謝 <b key={s.no.length} className="jd-tick">{s.no.length}</b> 次
                </span>
                <span>
                  後面嘆氣 <b key={s.sighs} className="jd-tick">{s.sighs}</b> 次
                </span>
                {/* 後面的耐心：滿了一題，用完就有人嘆氣 */}
                <i aria-hidden="true" className="jd-fuse">
                  <i key={ask} style={{ transform: `scaleX(${s.step === "pay" ? 0 : calm})`, background: calm > 0.6 ? "#8CBF93" : calm > 0.3 ? "#F3BA4D" : "#EC7352" }} />
                </i>
                {hit?.text && !small && (
                  <strong key={hit.id} aria-hidden="true" className={`jd-shout jd-shout-${hit.kind} ${hit.streak > 4 ? "is-big" : ""}`}>
                    {hit.text}
                  </strong>
                )}
                <SoundButton sound={audio.sound} className="jd-sound" />
              </p>
              {s.step === "member" && s.n === 0 && (
                <p aria-hidden="true" className="jd-tip">
                  <span>↑ 後面的人的耐心</span>
                </p>
              )}
              <Scene {...sceneOf(s)} queue={queue} melt={popsicleOf(s)} sighs={s.sighs} heat={heat} push={push} edge={edge} hit={hit?.kind} hitId={hit?.id} />
            </div>
            <div className={`jd-counter ${hit && (hit.kind === "lured" || hit.kind === "oops") ? `jd-jolt-${hit.id % 2 ? "a" : "b"}` : ""}`}>
              <Gate s={s} act={act} />
            </div>
            {/* 還在同一題的小動作，字從手指那裡飄；換了一題的，字放在店裡，不擋新的問題 */}
            {hit?.text && small && hit.spot && (
              <b key={hit.id} aria-hidden="true" className="jd-fly" style={{ left: `${hit.spot[0]}%`, top: hit.spot[1] }}>
                {hit.text}
              </b>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

const PAPER = ["#EC7352", "#F3BA4D", "#8FBFD6", "#F0A6AE", "#8CBF93"];

/** 終於！蓋在收據印出來的那一秒上面，不擋按鈕，演完就不見 */
function Hooray() {
  return (
    <div className="jd-hooray" aria-hidden="true">
      {Array.from({ length: 26 }, (_, i) => (
        <i
          key={i}
          style={{
            background: PAPER[i % PAPER.length],
            // 往四面八方灑，每一片的方向和遠近都固定，不用亂數
            ["--x" as string]: `${Math.round(Math.cos(i * 2.4) * (24 + (i % 5) * 6))}vmin`,
            ["--y" as string]: `${Math.round(Math.sin(i * 2.4) * (20 + (i % 4) * 7) - 12)}vmin`,
            ["--r" as string]: `${(i % 2 ? 1 : -1) * (160 + i * 13)}deg`,
          }}
        />
      ))}
      <b>終於！</b>
    </div>
  );
}

function Shop({ ready, tooSoon, onReach, onGrab }: { ready: boolean; tooSoon: () => boolean; onReach: () => void; onGrab: (d: DrinkId) => void }) {
  const [aim, setAim] = useState(1);
  const [taken, setTaken] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // 這一頁先畫好，有空再抓後面要用的貓
  useEffect(() => {
    const id = window.setTimeout(() => CAT_PICS.forEach((src) => (new Image().src = src)), 700);
    return () => window.clearTimeout(id);
  }, []);

  function take(i: number) {
    if (taken !== null || tooSoon()) return;
    onReach(); // 音樂要在按下去的這一刻打開，瀏覽器才准出聲
    setAim(i);
    setTaken(i);
    timer.current = window.setTimeout(() => onGrab(DRINKS[i].id), reducedMotion() ? 0 : 520);
  }

  return (
    <div className="mx-auto max-w-[40rem] px-4 pb-10">
      <p className="text-[1.0625rem] leading-relaxed sm:text-lg">伸手拿一瓶飲料去結帳。就這樣，應該很快。</p>
      <div className="jd-fridge">
        <ul>
          {DRINKS.map((d, i) => (
            <li key={d.id}>
              <button
                type="button"
                className={`jd-pick ${taken === i ? "is-taken" : ""}`}
                onClick={() => take(i)}
                onFocus={() => taken === null && setAim(i)}
                onPointerEnter={(e) => e.pointerType === "mouse" && taken === null && setAim(i)}
              >
                <span className="jd-tag">
                  <b>{d.name}</b>
                  <span>{d.price} 元</span>
                </span>
                <svg viewBox="-30 -100 60 102" aria-hidden="true">
                  <Bottle id={d.id} />
                </svg>
              </button>
            </li>
          ))}
        </ul>
        <span className={`jd-hand ${taken === null ? "" : "is-grabbing"}`} style={{ left: `${((aim + 0.5) / DRINKS.length) * 100}%` }}>
          <Hand />
        </span>
      </div>
      {!ready && <p className="jd-loading">冰箱門有點重，再等一下…</p>}
      <noscript>
        <p className="mt-3 font-bold">這個小遊戲要打開 JavaScript 才能玩。</p>
      </noscript>
      <p className="mt-4 text-[0.9375rem] leading-relaxed">
        約 1 分半，不用登入。店、機器和優惠都是編的，過程中不會要你填任何資料。拿了飲料就有聲音，右上角可以關。
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[#44524A]">
        {CREDITS.map((c) => (
          <span key={c.what}>
            {c.what}
            {c.url && (
              <>
                <a href={c.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                  {c.name}
                </a>
                （{c.by}，CC0）
              </>
            )}
            。
          </span>
        ))}
        其他音效是用程式做的。
      </p>
    </div>
  );
}
