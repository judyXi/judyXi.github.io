"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { CAT_SIZE, catSrc, type CatLook } from "./art";
import { ISLANDS, clampGuess, judge, toIsland, wetOf, type Drawing, type Guess, type Report } from "./game";
import { CAT, TOO_SMALL, islandLine, verdict, wetLine } from "./lines";
import { Say } from "./Say";
import {
  COLOR, camFor, ease, layLabels, mixCam, nearBox, paintGuess, paintIslandNames, paintLabels, paintMap, paintSea, placed, softPath, wideBox, type Cam, type Rect,
} from "./scene";
import { FONT } from "./card";
import type { Place } from "./shape";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

/** 畫、找離島、揭曉 */
export type Stage = "draw" | "where" | "show";

/** 揭曉的時間表（毫秒） */
const AT = { coast: 550, coastEnd: 1750, drop: 1900, gap: 92, wide: 4000, isles: 4500, isleGap: 80, line: 5150, lineEnd: 5700, verdict: 5900 } as const;
const DROP_MS = 260;
const N = 19;
/** 有找離島的話，先說差幾公里，再說分數 */
const verdictAt = (s: { guess: Guess | null }) => AT.verdict + (s.guess ? 1300 : 0);
const doneAt = (s: { guess: Guess | null }) => verdictAt(s) + 2600;
/** 剛換一幕的時候，手指可能還在動，先不收 */
const SETTLE_MS = 450;

type Mine = { ring: number[]; path: Path2D; from: Cam; report: Report; mine: number[]; order: number[] };
type Live = {
  stage: Stage;
  /** 這一幕開始後過了多久 */
  t: number;
  /** 進來之後總共過了多久，海浪用 */
  all: number;
  stroke: number[];
  pointer: number | null;
  walked: number;
  pen: number;
  mine: Mine | null;
  guess: Guess | null;
  pin: { x: number; y: number } | null;
  fast: boolean;
  fired: Set<string>;
  /** 用鍵盤畫的筆 */
  key: { x: number; y: number; down: boolean; held: Set<string>; seen: boolean };
  size: { w: number; h: number };
  /** 地圖可以用的地方 */
  rect: Rect;
  /** 現在畫在哪裡。貓的話變長變短的時候，慢慢追上 rect */
  view: Rect;
  small: number;
};

type Props = { island: number; sound: GameSound; onDone: (d: Drawing) => void; onQuit: () => void };

export default function Play({ island, sound, onDone, onQuit }: Props) {
  const [stage, setStage] = useState<Stage>("draw");
  const [drawing, setDrawing] = useState(false);
  const [say, setSay] = useState<string>(CAT.draw);
  const [cat, setCat] = useState<CatLook>("float");
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const score = useRef<HTMLElement>(null);
  const live = useRef<Live>({
    stage: "draw", t: 0, all: 0, stroke: [], pointer: null, walked: 0, pen: 0, mine: null, guess: null, pin: null, fast: false, fired: new Set(),
    key: { x: 0, y: 0, down: false, held: new Set(), seen: false }, size: { w: 0, h: 0 }, rect: { x: 0, y: 0, w: 1, h: 1 }, view: { x: 0, y: 0, w: 1, h: 1 }, small: 0,
  });

  const go = useCallback((next: Stage) => {
    const s = live.current;
    s.stage = next;
    s.t = 0;
    s.fast = false;
    s.fired.clear();
    setStage(next);
  }, []);

  const forget = useCallback((why: string) => {
    const s = live.current;
    s.stroke = [];
    s.pointer = null;
    s.key.down = false;
    setDrawing(false);
    setSay(why);
  }, []);

  /** 放手：太小就重來，夠大就變成一座島 */
  const lift = useCallback(() => {
    const s = live.current;
    s.pointer = null;
    s.key.down = false;
    setDrawing(false);
    const isle = toIsland(s.stroke, Math.min(s.size.w, s.size.h));
    if (!isle) {
      sound.play("small");
      forget(TOO_SMALL[s.small++ % TOO_SMALL.length]);
      return;
    }
    const { ring, place } = isle;
    const report = judge({ ring, guess: null });
    const at = report.place;
    const mine = placed(ring, report);
    // 畫面上的位置 ＝ 格子 × place；地圖上的位置 ＝ 格子 × at。兩個一除就是鏡頭
    const cam = (p: Place): Cam => ({ k: p.k / at.k, x: p.x - (at.x * p.k) / at.k, y: p.y - (at.y * p.k) / at.k });
    s.mine = { ring, path: softPath(mine), from: cam(place), report, mine, order: report.counties.map((_, i) => i) };
    sound.play("close");
    setSay(CAT.where);
    go("where");
  }, [forget, go, sound]);

  const answer = useCallback((g: Guess | null) => {
    const s = live.current;
    if (s.stage !== "where" || !s.mine) return;
    s.guess = g;
    s.pin = null;
    s.key.seen = false;
    s.mine.report = judge({ ring: s.mine.ring, guess: g });
    if (g) sound.play("island");
    setSay(CAT.coast);
    go("show");
  }, [go, sound]);

  const drop = useCallback((x: number, y: number) => {
    const s = live.current;
    if (!s.mine) return;
    const c = camFor(wideBox(s.mine.mine), s.rect);
    answer(clampGuess({ island, x: (x - c.x) / c.k, y: (y - c.y) / c.k }));
  }, [answer, island]);

  /** 揭曉的時候再點一下就快轉，最後再點一下就看結果 */
  const hurry = useCallback(() => {
    const s = live.current;
    if (s.stage !== "show" || s.t < SETTLE_MS) return;
    if (s.t >= verdictAt(s) + 200) s.t = doneAt(s);
    else s.fast = true;
  }, []);

  // 畫面大小：地圖放在標題和貓中間，橫的時候放右邊
  useEffect(() => {
    const el = canvas.current!;
    const fit = () => {
      const s = live.current;
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (!w || !h) return;
      if (s.stage === "draw" && s.stroke.length && (Math.abs(w - s.size.w) > 1 || Math.abs(h - s.size.h) > 80)) forget(CAT.turned);
      const d = Math.min(2, window.devicePixelRatio || 1);
      // 大小沒變就不能動它：一設定就會清空，貓換一句話整座島就閃一下
      const [cw, ch] = [Math.round(w * d), Math.round(h * d)];
      if (el.width !== cw) el.width = cw;
      if (el.height !== ch) el.height = ch;
      const turned = w !== s.size.w || h !== s.size.h;
      s.size = { w, h };
      const [top, low] = [head.current!.getBoundingClientRect(), foot.current!.getBoundingClientRect()];
      if (w > h * 1.1) s.rect = { x: top.right + 12, y: 12, w: Math.max(120, w - top.right - 28), h: h - 24 };
      else s.rect = { x: 10, y: top.bottom + 6, w: w - 20, h: Math.max(120, low.top - top.bottom - 10) };
      if (turned) s.view = s.rect;
      if (!s.key.seen) [s.key.x, s.key.y] = [w / 2, h * 0.3];
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    watch.observe(head.current!);
    watch.observe(foot.current!);
    fit();
    return () => watch.disconnect();
  }, [forget]);

  // 先把網頁放大才按開始的人，要讓他用兩根手指縮回來。平常不開，免得手掌碰到就被當成縮放
  useEffect(() => {
    const el = canvas.current!;
    const view = window.visualViewport;
    if (!view) return;
    const zoomed = () => {
      el.style.touchAction = view.scale > 1.02 ? "pinch-zoom" : "";
    };
    zoomed();
    view.addEventListener("resize", zoomed);
    return () => view.removeEventListener("resize", zoomed);
  }, []);

  // 唯一的計時器：每一格畫一次
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id = 0;
    let before = performance.now();
    let over = false;

    const once = (name: string, when: boolean, f: () => void) => {
      const s = live.current;
      if (!when || s.fired.has(name)) return;
      s.fired.add(name);
      f();
    };
    const add = (s: Live, x: number, y: number) => {
      const n = s.stroke.length;
      const d = n ? Math.sqrt((x - s.stroke[n - 2]) ** 2 + (y - s.stroke[n - 1]) ** 2) : 9;
      if (d < 2.5) return;
      s.stroke.push(x, y);
      s.walked += d;
      if (s.walked > 30) {
        s.walked = 0;
        s.pen = (s.pen + 1) % 3;
        sound.play(`pen-${s.pen + 1}`);
      }
    };

    const frame = () => {
      const now = performance.now();
      const ms = Math.min(now - before, 60);
      before = now;
      const s = live.current;
      s.all += ms;
      s.t += ms * (s.fast && s.t < verdictAt(s) ? 5 : calm && s.stage === "show" ? 1.6 : 1);
      const { w, h } = s.size;
      const d = el.width / (w || 1);

      // 鍵盤的筆：方向鍵按著就一直走
      const k = s.key;
      if (k.held.size && s.stage !== "show") {
        const [dx, dy] = [Number(k.held.has("ArrowRight")) - Number(k.held.has("ArrowLeft")), Number(k.held.has("ArrowDown")) - Number(k.held.has("ArrowUp"))];
        const v = (ms * 0.2) / (dx && dy ? 1.414 : 1);
        k.x = Math.max(4, Math.min(w - 4, k.x + dx * v));
        k.y = Math.max(4, Math.min(h - 4, k.y + dy * v));
        if (k.down) add(s, k.x, k.y);
      }

      c.setTransform(d, 0, 0, d, 0, 0);
      paintSea(c, w, h, calm ? 0 : s.all);

      if (s.stage === "draw") {
        if (s.stroke.length) {
          c.strokeStyle = COLOR.foam;
          c.fillStyle = COLOR.foam;
          c.lineWidth = 7;
          c.lineJoin = c.lineCap = "round";
          c.beginPath();
          const p = s.stroke;
          c.moveTo(p[0], p[1]);
          for (let i = 2; i < p.length - 2; i += 2) c.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
          c.lineTo(p[p.length - 2] + 0.01, p[p.length - 1]);
          c.stroke();
          // 起點留一個圈，知道要回到哪裡
          if (p.length > 40) {
            c.beginPath();
            c.arc(p[0], p[1], 10, 0, Math.PI * 2);
            c.fillStyle = COLOR.sun;
            c.fill();
          }
        }
      } else if (s.mine) {
        const m = s.mine;
        // 揭曉的時候貓一直換話，地圖一格就跳過去會晃眼；找離島的時候要馬上到位，才點得準
        const catch_ = s.stage === "show" ? 1 - Math.exp(-ms / 110) : 1;
        const [v, r] = [s.view, s.rect];
        s.view = { x: v.x + (r.x - v.x) * catch_, y: v.y + (r.y - v.y) * catch_, w: v.w + (r.w - v.w) * catch_, h: v.h + (r.h - v.h) * catch_ };
        const near = camFor(nearBox(m.mine), s.view);
        const wide = camFor(wideBox(m.mine), s.view);
        const turn = (from: number, long: number) => (calm ? Number(s.t >= from) : ease((s.t - from) / long));
        let cam = wide;
        if (s.stage === "where") cam = mixCam(m.from, wide, turn(160, 620));
        else if (s.t < AT.wide) cam = mixCam(wide, near, turn(0, 500));
        else cam = mixCam(near, wide, turn(AT.wide, 480));
        const show = s.stage === "show";
        const dropAt = (i: number) => AT.drop + i * AT.gap;
        const isleAt = (i: number) => AT.isles + i * AT.isleGap;
        paintMap(c, {
          cam, mine: m.mine, minePath: m.path,
          land: show ? 1 : ease(s.t / 260),
          coast: show ? (s.t - AT.coast) / (AT.coastEnd - AT.coast) : 0,
          county: (i) => (show ? (s.t - dropAt(i)) / DROP_MS : 0),
          island: (i) => (show ? (s.t - isleAt(i)) / DROP_MS : 0),
        });
        if (show) {
          const wet = m.report.counties.flatMap((v, i) => (v.dry < 0.5 && s.t > dropAt(i) + DROP_MS * 0.6 ? [i] : []));
          const size = Math.max(14, Math.min(20, near.k * 330));
          const fade = 1 - turn(AT.wide - 120, 320);
          if (fade > 0 && wet.length) paintLabels(c, layLabels(wet, cam, m.mine, size, s.view), size, FONT, s.all, 1, () => fade);
          const word = Math.max(13, Math.min(20, wide.k * 430));
          if (s.guess) {
            // 拉近看本島的時候，插在遠方的旗子會被畫面邊邊切掉，先收起來
            const [fx, fy] = [s.guess.x * near.k + near.x, s.guess.y * near.k + near.y];
            const far = fx < 14 || fx > w - 30 || fy < s.view.y + 34 || fy > h - 10;
            const a = far ? (s.t < AT.wide ? 1 - turn(0, 220) : turn(AT.wide + 160, 320)) : 1;
            if (a > 0) paintGuess(c, cam, s.guess, ease((s.t - AT.line) / (AT.lineEnd - AT.line)), 1, a);
          }
          paintIslandNames(c, cam, word, FONT, (i) => (s.t - isleAt(i) - 120) / 160, s.guess ? island : null);

          // 聲音和貓的話，跟著畫面走
          m.report.counties.forEach((v, i) => once(`c${i}`, s.t >= dropAt(i) + 170, () => sound.play(v.dry < 0.12 ? "splash-big" : v.dry < 0.5 ? "splash" : "dry")));
          once("line", s.t >= AT.coast, () => sound.play("line"));
          once("drop", s.t >= AT.drop, () => setSay(CAT.drop));
          once("count", s.t >= AT.drop + N * AT.gap, () => sound.play("count"));
          once("wet", s.t >= AT.drop + N * AT.gap + 100, () => setSay(wetLine(wetOf(m.report))));
          once("zoom", s.t >= AT.wide, () => sound.play("zoom"));
          once("isles", s.t >= AT.isles + 200, () => !s.guess && setSay(CAT.islands));
          once("island", s.t >= AT.isles, () => sound.play("island"));
          once("guess", !!s.guess && s.t >= AT.lineEnd - 200, () => {
            const km = m.report.guess!.km;
            if (km <= 30) sound.play("near");
            setSay(islandLine(ISLANDS[s.guess!.island].n, km));
          });
          once("verdict", s.t >= verdictAt(s), () => {
            const v = m.report.score;
            setSay(verdict(v));
            setCat(v >= 65 ? "proud" : v >= 40 ? "float" : "shock");
            sound.end(null);
            sound.play(v >= 65 ? "good" : v >= 40 ? "ok" : "bad");
          });
          if (score.current) score.current.textContent = (m.report.score * ease((s.t - AT.drop) / (N * AT.gap))).toFixed(1);
          if (s.t >= doneAt(s) && !over) {
            over = true;
            onDone({ ring: m.ring, guess: s.guess });
            return;
          }
        } else {
          el.dataset.cam = `${wide.k},${wide.x},${wide.y}`;
          const pin = s.pin ?? (k.seen ? k : null);
          if (pin) paintGuess(c, { k: 1, x: 0, y: 0 }, { island, x: pin.x, y: pin.y }, 0);
        }
      }
      if (s.stage === "draw" && k.seen) {
        c.strokeStyle = COLOR.ink;
        c.fillStyle = k.down ? COLOR.red : COLOR.sun;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(k.x, k.y, 9, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);

    // ── 手指和滑鼠 ──
    const at = (e: PointerEvent): [number, number] => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const down = (e: PointerEvent) => {
      const s = live.current;
      if (e.button !== 0 || s.pointer !== null) return;
      if (s.stage === "show") return hurry();
      if (s.stage === "where" && s.t < SETTLE_MS) return;
      s.pointer = e.pointerId;
      s.key.seen = false;
      s.key.down = false;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // 抓不住也沒關係，手指沒離開畫面就畫得到
      }
      const [x, y] = at(e);
      if (s.stage === "where") {
        s.pin = { x, y };
        return;
      }
      s.stroke = [];
      s.walked = 0;
      add(s, x, y);
      setDrawing(true);
      setSay(CAT.drawing);
    };
    const over_ = (e: PointerEvent) => {
      const s = live.current;
      if (e.pointerId !== s.pointer) return;
      // 手指很快的時候，瀏覽器會把中間幾點一起補送
      const all = e.getCoalescedEvents?.() ?? [];
      for (const v of all.length ? all : [e]) {
        const [x, y] = at(v);
        if (s.stage === "draw") add(s, x, y);
        else if (s.stage === "where" && s.pin) s.pin = { x, y };
      }
    };
    const up = (e: PointerEvent) => {
      const s = live.current;
      if (e.pointerId !== s.pointer) return;
      s.pointer = null;
      if (s.stage === "draw") lift();
      else if (s.stage === "where" && s.pin) drop(s.pin.x, s.pin.y);
    };
    const cancel = (e: PointerEvent) => {
      const s = live.current;
      if (e.pointerId !== s.pointer) return;
      s.pointer = null;
      s.pin = null;
      if (s.stage === "draw") forget(CAT.slip);
    };
    /** 畫到一半跳去別的地方，這一筆不算 */
    const away = () => {
      const s = live.current;
      s.key.held.clear();
      if (s.stage === "draw" && (s.pointer !== null || s.key.down)) forget(CAT.slip);
      s.pointer = null;
      s.pin = null;
    };
    const hidden = () => document.visibilityState === "hidden" && away();

    const arrows = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    const keydown = (e: KeyboardEvent) => {
      const s = live.current;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (arrows.includes(e.key)) {
        e.preventDefault();
        if (s.pointer !== null) return;
        s.key.seen = true;
        s.key.held.add(e.key);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (e.repeat || s.pointer !== null) return;
        if (s.stage === "show") return hurry();
        if (!s.key.seen) {
          s.key.seen = true;
          return;
        }
        if (s.stage === "where") {
          if (s.t > SETTLE_MS) drop(s.key.x, s.key.y);
        } else if (s.key.down) lift();
        else {
          s.stroke = [];
          s.key.down = true;
          add(s, s.key.x, s.key.y);
          setDrawing(true);
          setSay(CAT.drawing);
        }
      }
    };
    const keyup = (e: KeyboardEvent) => live.current.key.held.delete(e.key);

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", over_);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelAnimationFrame(id);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", over_);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [drop, forget, hurry, island, lift, onDone, sound]);

  // 玩的時候蓋滿整個畫面，後面的選單和頁尾不能捲、也按不到
  useEffect(() => {
    const root = document.documentElement;
    const others = document.querySelectorAll<HTMLElement>("body > :is(header, aside, footer)");
    root.classList.add("dt-lock");
    others.forEach((el) => el.setAttribute("inert", ""));
    canvas.current?.focus({ preventScroll: true });
    return () => {
      root.classList.remove("dt-lock");
      others.forEach((el) => el.removeAttribute("inert"));
    };
  }, []);

  const name = ISLANDS[island].n;
  return (
    <div className="dt-play" data-stage={stage} data-drawing={drawing || undefined}>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={stage === "where" ? `${name}在哪裡？方向鍵移動旗子，Enter 插下去。` : "畫布。用手指或滑鼠一筆畫一個台灣。用鍵盤的話，方向鍵移動，Enter 下筆，再按一次放手。"}
      />
      <div className="dt-head" ref={head}>
        <div className="dt-bar">
          <button type="button" className="dt-round" onClick={onQuit} aria-label="不畫了，回到開頭">
            <X size={22} aria-hidden="true" />
          </button>
          <SoundButton sound={sound} className="dt-round" />
        </div>
        <div className="dt-title">
          {stage === "draw" && (
            <>
              <h1>畫一個台灣</h1>
              <p><Say text="一筆畫完，放手就算分。" /></p>
            </>
          )}
          {stage === "where" && (
            <>
              <h1>{name}在哪裡？</h1>
              <p><Say text="這是你畫的台灣，憑感覺點一下。" /></p>
            </>
          )}
          {stage === "show" && (
            <h1 className="dt-score">
              <b ref={score}>0.0</b> 分
            </h1>
          )}
        </div>
      </div>
      <div className="dt-foot" ref={foot}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 去背插畫，尺寸由版面決定 */}
        <img src={catSrc(cat)} alt="" width={CAT_SIZE.w} height={CAT_SIZE.h} data-look={cat} />
        <div className="dt-side">
          <p className="dt-bubble" key={say} role="status">
            <Say text={say} />
          </p>
          {stage === "where" && (
            <button type="button" className="dt-btn dt-skip" onClick={() => answer(null)}>
              不知道，先看分數
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
