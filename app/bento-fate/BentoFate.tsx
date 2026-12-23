"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AllToolsLink from "@/components/AllToolsLink";
import { FIRST, NEED, artSrc, hasDish, load, loadRest } from "./art";
import { dealMenus, firstMenus, newRun, sawOf, type Run } from "./box";
import { DISH_IDS, MENU_SIZE, POSTER, RICE_IDS, type DishId } from "./dishes";
import { FATE_IDS, GAME_TITLE, SEEDS, decode, encode, isDish, read, type Boxed, type FateId } from "./fate";
import { SAW_IDS, type SawId } from "./lines";
import Play from "./Play";
import { Guest, ResultView } from "./Result";
import { Say } from "./Say";
import { textScale } from "./screen";
import { SOUNDS } from "./sound/bento-fate";
import { SoundButton } from "./sound/SoundButton";
import { createGameSound } from "./sound/game-sound";

/** 剛包好的便當。去 LINE 傳給朋友再回來，結果還在 */
const LAST_KEY = "bento-fate:last:v1";
/** 坐過哪些命、接下來幾天的菜單 */
const RECORD_KEY = "bento-fate:record:v1";
/** 圖沒到齊最多等這麼久 */
const ART_MS = 20_000;

/** can 是已經會自己把菜放進格子了 */
type Record_ = { plays: number; can: boolean; got: FateId[]; menus: DishId[][]; prev: DishId[]; mains: DishId[]; saws: SawId[] };
type Last = { mine: Boxed; pal: Boxed | null; fresh: boolean };

function get(store: "localStorage" | "sessionStorage", key: string): unknown {
  try {
    return JSON.parse(window[store].getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function set(store: "localStorage" | "sessionStorage", key: string, value: unknown) {
  try {
    window[store].setItem(key, JSON.stringify(value));
  } catch {
    // 無痕模式存不了，不影響玩
  }
}
const only = <T extends string>(v: unknown, list: readonly T[]): T[] => (Array.isArray(v) ? v.filter((x): x is T => list.includes(x as T)) : []);
function readRecord(): Record_ {
  const d = (get("localStorage", RECORD_KEY) ?? {}) as Partial<Record<keyof Record_, unknown>>;
  const plays = Number.isInteger(d.plays) && (d.plays as number) >= 0 ? (d.plays as number) : 0;
  const got = only(d.got, FATE_IDS);
  const menus = (Array.isArray(d.menus) ? d.menus : []).map((m) => [...new Set(only(m, DISH_IDS))]).filter((m) => m.length === MENU_SIZE);
  return { plays, can: d.can === true, got: FATE_IDS.filter((id) => got.includes(id)), menus, prev: only(d.prev, DISH_IDS).slice(0, MENU_SIZE), mains: only(d.mains, DISH_IDS).slice(-2), saws: only(d.saws, SAW_IDS).slice(-3) };
}

export default function BentoFate() {
  const [sound] = useState(() => createGameSound(SOUNDS));
  const [run, setRun] = useState<Run | null>(null);
  /** 上一次坐命的菜，阿姨會記得 */
  const [before, setBefore] = useState<DishId | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [guest, setGuest] = useState<Boxed | null>(null);
  /** 網址有帶便當，可是讀不出來 */
  const [torn, setTorn] = useState(false);
  const [got, setGot] = useState<FateId[]>([]);
  /** 還沒有自己放過菜，要教 */
  const [coach, setCoach] = useState(true);
  /** 下一盒賣的菜 */
  const [next, setNext] = useState<DishId[]>([]);
  const record = useRef<Record_>({ plays: 0, can: false, got: [], menus: [], prev: [], mains: [], saws: [] });
  const pal = useRef<Boxed | null>(null);
  /** 程式和圖都到了，按鈕才按得動 */
  const [ready, setReady] = useState(false);
  const [k, setK] = useState(1);
  const playing = useRef(false);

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
    const rec = readRecord();
    record.current = rec;
    setGot(rec.got);
    setCoach(!rec.can);
    const code = new URLSearchParams(window.location.search).get("r");
    const theirs = decode(code);
    if (theirs) {
      pal.current = theirs;
      setGuest(theirs);
    } else if (code) setTorn(true);
    else {
      const d = get("sessionStorage", LAST_KEY) as { r?: unknown; f?: unknown } | null;
      const mine = typeof d?.r === "string" ? decode(d.r) : null;
      if (mine) {
        pal.current = typeof d!.f === "string" ? decode(d!.f) : null;
        setLast({ mine, pal: pal.current, fresh: false });
      }
    }
    if (!rec.menus.length) {
      const main = theirs ? read(theirs).id : null;
      rec.menus = rec.plays ? dealMenus(Math.random, rec.mains, DISH_IDS, rec.prev) : firstMenus(Math.random, main && isDish(main) ? main : null);
    }
    setNext(rec.menus[0]);
    let on = true;
    const go = () => on && setReady(true);
    const cap = setTimeout(go, ART_MS);
    void Promise.all([...NEED, ...rec.menus[0]].map(load)).then(() => {
      go();
      if (!on) return;
      void loadRest(rec.menus.flat());
      sound.warm();
    });
    return () => {
      on = false;
      clearTimeout(cap);
      sound.destroy();
    };
  }, [sound]);

  const begin = useCallback(() => {
    if (playing.current) return;
    playing.current = true;
    sound.start();
    sound.press();
    const rec = record.current;
    if (!rec.menus.length) rec.menus = dealMenus(Math.random, rec.mains, DISH_IDS, rec.prev);
    let menu = rec.menus[0];
    // 斷網的時候有些菜的圖沒抓到：先賣看得到的那幾樣
    if (!menu.every(hasDish)) {
      const spare = DISH_IDS.filter((d) => hasDish(d) && !menu.includes(d) && !rec.mains.includes(d));
      menu = menu.map((d) => (hasDish(d) ? d : (spare.shift() ?? d)));
    }
    // 剛剛沒抓到的圖再試一次
    void loadRest(rec.menus.flat());
    const g = newRun(rec.plays + 1, rec.plays % SEEDS, menu, RICE_IDS[rec.plays % RICE_IDS.length]);
    window.dispatchEvent(new CustomEvent("bento-fate:run", { detail: g }));
    // 上一張結果先留著，不小心按到再夾一個，按「不夾了」還回得去；包好這盒才換掉
    setBefore(rec.mains[rec.mains.length - 1] ?? null);
    setRun(g);
  }, [sound]);

  const done = useCallback((g: Run, can: boolean) => {
    playing.current = false;
    // 包好才把朋友的網址清掉。夾到一半重新整理，朋友的便當還在
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    setGuest(null);
    setTorn(false);
    const rec = record.current;
    rec.can ||= can;
    const mine: Boxed = { rice: g.rice, seed: g.seed, items: g.items, ...sawOf(g, rec.saws) };
    const { id } = read(mine);
    rec.plays += 1;
    rec.prev = g.menu;
    rec.menus = rec.menus.slice(1);
    rec.got = FATE_IDS.filter((f) => f === id || rec.got.includes(f));
    if (isDish(id)) rec.mains = [...rec.mains, id].slice(-2);
    rec.saws = [...rec.saws, mine.saw].slice(-3);
    if (!rec.menus.length) rec.menus = dealMenus(Math.random, rec.mains, DISH_IDS, rec.prev);
    set("localStorage", RECORD_KEY, rec);
    set("sessionStorage", LAST_KEY, { r: encode(mine), f: pal.current && encode(pal.current) });
    setGot(rec.got);
    setCoach(!rec.can);
    setNext(rec.menus[0]);
    setLast({ mine, pal: pal.current, fresh: true });
    setRun(null);
  }, []);

  const quit = useCallback(() => {
    playing.current = false;
    sound.stop();
    setRun(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [sound]);

  const scale = { "--k": (1 / k).toFixed(3) } as React.CSSProperties;
  if (run) {
    return (
      <div className="bf" style={scale}>
        <Play key={run.id} run={run} sound={sound} coach={coach} before={before} onDone={done} onQuit={quit} />
      </div>
    );
  }
  return (
    <div className="bf" style={scale}>
      {last ? (
        <ResultView key={encode(last.mine)} mine={last.mine} pal={last.pal} fresh={last.fresh} got={got} next={next} sound={sound} onRestart={begin} />
      ) : guest ? (
        <Guest pal={guest} ready={ready} sound={sound} onStart={begin} />
      ) : (
        <section className="bf-intro" data-torn={torn || undefined}>
          {/* 網頁一打開就先抓，不用等程式跑起來。寫在這裡，不寫在 page.tsx：
              寫在那邊的話，只是逛到工具總頁的人也會偷偷下載這一頁的圖 */}
          {FIRST.map((n) => <link key={n} rel="preload" as="image" href={artSrc(n)} />)}
          <div className="bf-intro-top">
            <div className="bf-row">
              <AllToolsLink className="bf-back" />
              <SoundButton sound={sound} className="bf-round" />
            </div>
            <h1>{GAME_TITLE}</h1>
            <p><Say text="夾幾樣菜，阿姨看一眼，就知道你是什麼命。" /></p>
          </div>
          <div className="bf-poster" aria-hidden="true">
            {/* eslint-disable @next/next/no-img-element -- 去背插畫，尺寸由版面決定 */}
            <img src={artSrc("boss-hero")} alt="" width={533} height={820} />
            {[POSTER.slice(0, 2), POSTER.slice(2)].map((side) => <i key={side[0]}>{side.map((d) => <img key={d} src={artSrc(d)} alt="" width={400} height={280} />)}</i>)}
            {/* eslint-enable @next/next/no-img-element */}
          </div>
          <div className="bf-intro-panel">
            {torn && (
              <p className="bf-torn" role="status">
                <Say text="朋友的便當沒有傳完整。請對方再傳一次，或者你先夾。" />
              </p>
            )}
            <button type="button" className="bf-btn bf-btn-red" onClick={begin} disabled={!ready}>
              {ready ? "拿便當盒" : "阿姨在補菜…"}
            </button>
            <p>好玩而已，不是算命。{got.length > 0 && <span>你坐過 {got.length} 種命，還有 {FATE_IDS.length - got.length} 種。</span>}</p>
            <noscript>
              <p>這個遊戲要打開 JavaScript 才能玩。</p>
            </noscript>
          </div>
        </section>
      )}
    </div>
  );
}
