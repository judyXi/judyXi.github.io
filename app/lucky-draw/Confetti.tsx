"use client";

import { useEffect, useRef } from "react";
import { isCalm } from "./device";

const COLORS = ["#D7263D", "#FFF6E3", "#2F7D4F", "#F47B3B", "#F7A6A0", "#4F86A6"];

/** 揭曉的彩帶：紅包紙屑從兩邊噴上來，落完就停 */
export default function Confetti({ big }: { big: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    const pen = el?.getContext("2d");
    if (!el || !pen || isCalm()) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = (el.width = el.clientWidth * dpr);
    const h = (el.height = el.clientHeight * dpr);
    const unit = Math.min(w, h) / 100;
    const bits = Array.from({ length: big ? 170 : 110 }, (_, i) => {
      const left = i % 2 === 0;
      const up = 0.9 + Math.random() * 1.1;
      return {
        x: left ? -2 * unit : w + 2 * unit, y: h * (0.55 + Math.random() * 0.4), vx: (left ? 1 : -1) * w * (0.15 + Math.random() * 0.6), vy: -h * up,
        a: Math.random() * 6.28, va: (Math.random() - 0.5) * 9, s: unit * (1.5 + Math.random() * 1.9), c: COLORS[i % COLORS.length], round: i % 5 === 0, late: Math.random() * 0.35,
      };
    });
    let raf = 0;
    let start = 0;
    let last = 0;
    const draw = (t: number) => {
      start ||= t;
      const dt = Math.min(0.04, (t - (last || t)) / 1000);
      last = t;
      pen.clearRect(0, 0, w, h);
      let alive = false;
      for (const b of bits) {
        if ((t - start) / 1000 < b.late) {
          alive = true;
          continue;
        }
        b.vy += h * 1.5 * dt;
        b.vx *= 1 - 1.4 * dt;
        b.vy = Math.min(b.vy, h * 0.42);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.a += b.va * dt;
        if (b.y > h + 20) continue;
        alive = true;
        pen.save();
        pen.translate(b.x, b.y);
        pen.rotate(b.a);
        pen.scale(1, 0.35 + Math.abs(Math.cos(b.a * 1.7)) * 0.65);
        pen.fillStyle = b.c;
        if (b.round) {
          pen.beginPath();
          pen.arc(0, 0, b.s * 0.6, 0, 6.3);
          pen.fill();
        } else pen.fillRect(-b.s * 0.45, -b.s * 0.8, b.s * 0.9, b.s * 1.6);
        pen.restore();
      }
      if (alive) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [big]);
  return <canvas ref={ref} className="ld-confetti" aria-hidden="true" />;
}
