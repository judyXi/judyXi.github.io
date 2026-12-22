"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { pill } from "./pill";

/** 蓋住結果的銀漆。手指劃過就掉，刮掉大半就整片掀開 */
type Props = {
  /** 換一張票就換一個值，銀漆會重新塗滿 */
  seal: string;
  /** 已經刮開了（自己刮完，或按了直接翻開） */
  open: boolean;
  label: string;
  /** 還沒按開始，先不給刮 */
  locked?: boolean;
  onTouch?: () => void;
  /** 每刮一下：在銀漆上的位置、速度（每秒像素）、這一下新刮掉幾格 */
  onRub?: (at: { x: number; y: number; vx: number; vy: number; fresh: number; width: number }) => void;
  onDone?: () => void;
};

const COLS = 28, ROWS = 14;
/** 刮掉這麼多就算刮開 */
const ENOUGH = 0.6;
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

function paint(c: CanvasRenderingContext2D, w: number, h: number, label: string, font: string) {
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 1;
  const g = c.createLinearGradient(0, 0, w, h);
  [["#C3C7CF", 0], ["#E9EBEF", 0.22], ["#BFC3CC", 0.42], ["#D9DCE2", 0.6], ["#B4B9C3", 0.8], ["#DDE0E6", 1]].forEach(([k, at]) => g.addColorStop(at as number, k as string));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // 小肉球花紋，一排錯開一排
  c.fillStyle = "rgba(112,118,132,.2)";
  const s = 34;
  for (let j = 0, y = 12; y < h + s; j++, y += s * 0.82)
    for (let x = j % 2 ? 0 : s / 2; x < w + s; x += s) {
      c.beginPath();
      c.ellipse(x, y + 3, 5, 4.2, 0, 0, 7);
      for (const [dx, dy] of [[-6, -2], [-2.2, -5.6], [2.2, -5.6], [6, -2]]) {
        c.moveTo(x + dx + 1.9, y + dy);
        c.ellipse(x + dx, y + dy, 1.9, 2.4, 0, 0, 7);
      }
      c.fill();
    }
  if (!label) return;
  const size = Math.min(26, w / 13);
  c.font = `900 ${size}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const tw = c.measureText(label).width + size * 1.7;
  c.fillStyle = "rgba(74,80,94,.9)";
  pill(c, w / 2 - tw / 2, h / 2 - size * 1.02, tw, size * 2.04, size * 1.02);
  c.fill();
  c.fillStyle = "#fff";
  c.fillText(label, w / 2, h / 2 + 1);
}

export default function Coat({ seal, open, label, locked, onTouch, onRub, onDone }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const grid = useRef(new Uint8Array(COLS * ROWS));
  const cleared = useRef(0);
  const from = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const done = useRef(false);

  useIso(() => {
    const el = ref.current;
    if (!el) return;
    let size = "";
    const fill = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h || size === `${w}x${h}`) return;
      size = `${w}x${h}`;
      const k = Math.min(2.5, window.devicePixelRatio || 1);
      el.width = Math.round(w * k);
      el.height = Math.round(h * k);
      const c = el.getContext("2d");
      if (!c) return;
      c.setTransform(k, 0, 0, k, 0, 0);
      paint(c, w, h, label, getComputedStyle(el).fontFamily);
      grid.current.fill(0);
      cleared.current = 0;
    };
    done.current = false;
    from.current = null;
    fill();
    // 字型晚一點才到，還沒開始刮就補畫一次
    let live = true;
    document.fonts?.load(`900 20px ${getComputedStyle(el).fontFamily}`, label).then(() => {
      if (live && cleared.current === 0 && !done.current) {
        size = "";
        fill();
      }
    }).catch(() => {});
    // 轉橫或改大小：重新塗滿。結果早就定了，不會重抽
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => !done.current && fill());
    watch?.observe(el);
    return () => {
      live = false;
      watch?.disconnect();
    };
  }, [seal, label]);

  useEffect(() => {
    if (open) done.current = true;
  }, [open]);

  function scratch(x: number, y: number, t: number) {
    const el = ref.current;
    const c = el?.getContext("2d");
    if (!el || !c || !from.current) return;
    const w = el.clientWidth, h = el.clientHeight;
    const a = from.current;
    const r = Math.max(17, w * 0.062);
    const dx = x - a.x, dy = y - a.y, dist = Math.hypot(dx, dy);
    c.globalCompositeOperation = "destination-out";
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = r * 2;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(x + 0.01, y);
    c.stroke();
    // 邊緣一點一點的，才像真的刮出來
    const steps = Math.max(1, Math.ceil(dist / 5));
    let fresh = 0;
    for (let i = 1; i <= steps; i++) {
      const px = a.x + (dx * i) / steps, py = a.y + (dy * i) / steps;
      for (let k = 0; k < 3; k++) {
        const turn = Math.random() * 6.283;
        c.beginPath();
        c.arc(px + Math.cos(turn) * r * 1.02, py + Math.sin(turn) * r * 1.02, 1.5 + Math.random() * 3.6, 0, 7);
        c.fill();
      }
      const cw = w / COLS, ch = h / ROWS;
      for (let gx = Math.max(0, Math.floor((px - r) / cw)); gx <= Math.min(COLS - 1, Math.floor((px + r) / cw)); gx++)
        for (let gy = Math.max(0, Math.floor((py - r) / ch)); gy <= Math.min(ROWS - 1, Math.floor((py + r) / ch)); gy++) {
          const n = gy * COLS + gx;
          if (grid.current[n] || Math.hypot((gx + 0.5) * cw - px, (gy + 0.5) * ch - py) > r) continue;
          grid.current[n] = 1;
          fresh++;
        }
    }
    cleared.current += fresh;
    const dt = Math.max(8, t - a.t) / 1000;
    from.current = { ...a, x, y, t };
    onRub?.({ x, y, vx: dx / dt, vy: dy / dt, fresh, width: w });
    if (cleared.current / (COLS * ROWS) >= ENOUGH) {
      done.current = true;
      from.current = null;
      onDone?.();
    }
  }

  const at = (e: { clientX: number; clientY: number }) => {
    const box = ref.current!.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top] as const;
  };

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`sc-coat${open ? " is-open" : ""}${locked ? " is-locked" : ""}`}
      onPointerDown={(e) => {
        if (done.current || locked || from.current || (e.pointerType === "mouse" && e.button !== 0)) return;
        onTouch?.();
        const [x, y] = at(e);
        from.current = { x, y, t: e.timeStamp, id: e.pointerId };
        try {
          ref.current?.setPointerCapture(e.pointerId);
        } catch {
          // 抓不到指標就算了，照樣能刮
        }
        scratch(x, y, e.timeStamp);
      }}
      onPointerMove={(e) => {
        if (from.current?.id !== e.pointerId) return;
        const list = e.nativeEvent.getCoalescedEvents?.() ?? [];
        for (const p of list.length ? list : [e.nativeEvent]) {
          if (!from.current) break;
          const [x, y] = at(p);
          scratch(x, y, p.timeStamp);
        }
      }}
      onPointerUp={(e) => {
        if (from.current?.id !== e.pointerId) return;
        from.current = null;
        onTouch?.();
      }}
      onPointerCancel={(e) => {
        if (from.current?.id === e.pointerId) from.current = null;
      }}
    />
  );
}
