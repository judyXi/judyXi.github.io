"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BOWL_FLOOR, BOWL_SCALE, MeatPiece, Plate } from "./art";
import { toGrams, type Game } from "./game";
import { areaOf, labelSpot, type Pt } from "./slice";

type Stroke = { pointer: number; run: number; n: number; from: Pt; to: Pt };
/** 短到這樣就當作不小心碰到，不算一刀 */
const TAP = 22;
/** 鍵盤刀線的長度，一定橫跨整個盤子 */
const REACH = 290;

type Props = {
  game: Game;
  paused: boolean;
  /** 端上桌時，每隻貓的碗在哪裡（依座位順序） */
  bowls: React.RefObject<(HTMLElement | null)[]>;
  hint: boolean;
  onSwipe: (run: number, n: number, a: Pt, b: Pt) => void;
};

export default function Board({ game, paused, bowls, hint, onSwipe }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const [flash, setFlash] = useState<{ key: number; a: Pt; b: Pt } | null>(null);
  const [aim, setAim] = useState<{ angle: number; off: number } | null>(null);
  const live = useRef<Stroke | null>(null);
  const flies = useRef<(SVGGElement | null)[]>([]);
  const { phase, pieces, served, run, n } = game;
  const open = phase === "cut" && !paused;

  // 盤子不一定填滿這塊 SVG，要用它實際的位移和縮放換算
  const at = (e: { clientX: number; clientY: number }): Pt => {
    const m = svg.current!.getScreenCTM()!;
    return [(e.clientX - m.e) / m.a, (e.clientY - m.f) / m.d];
  };
  const drop = () => {
    live.current = null;
    setStroke(null);
  };

  function down(e: React.PointerEvent) {
    // 第二根手指、滑鼠右鍵都不算；上一盤還沒收走就按下去的，也不能切到下一盤
    if (!open || live.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    const p = at(e);
    live.current = { pointer: e.pointerId, run, n, from: p, to: p };
    setStroke(live.current);
    setAim(null);
    try {
      area.current?.setPointerCapture(e.pointerId);
    } catch {
      // 抓不住指標也能玩，只是劃出畫面外會停
    }
  }
  function move(e: React.PointerEvent) {
    const s = live.current;
    if (!s || s.pointer !== e.pointerId) return;
    live.current = { ...s, to: at(e) };
    setStroke(live.current);
  }
  function up(e: React.PointerEvent) {
    const s = live.current;
    if (!s || s.pointer !== e.pointerId) return;
    drop();
    const to = at(e);
    if (Math.hypot(to[0] - s.from[0], to[1] - s.from[1]) < TAP) return;
    slash(s.run, s.n, s.from, to);
  }
  function slash(r: number, plate: number, a: Pt, b: Pt) {
    if (!open || r !== run || plate !== n) return;
    setFlash({ key: performance.now(), a, b });
    onSwipe(r, plate, a, b);
  }

  // 不讓瀏覽器把劃刀當成捲動或雙擊。沒擋的話，連劃兩刀之後，下一次按按鈕會被它吃掉
  useEffect(() => {
    const el = area.current;
    const mine = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    el?.addEventListener("touchstart", mine, { passive: false });
    return () => el?.removeEventListener("touchstart", mine);
  }, []);

  // 暫停、換盤、時間到：手上那一刀作廢
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setStroke(null);
  }
  useEffect(() => {
    if (!open) live.current = null;
  }, [open]);

  // 鍵盤：方向鍵移刀、Enter 或空白鍵切下去
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!open || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLButtonElement && (e.key === " " || e.key === "Enter"))) return;
      const now = aim ?? { angle: 90, off: 0 };
      const big = e.shiftKey ? 3 : 1;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") setAim({ ...now, off: Math.max(-190, Math.min(190, now.off + (e.key === "ArrowRight" ? 6 : -6) * big)) });
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") setAim({ ...now, angle: (now.angle + (e.key === "ArrowUp" ? -5 : 5) * big + 180) % 180 });
      else if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        if (aim) {
          const [a, b] = ends(aim);
          slash(run, n, a, b);
        } else setAim(now);
      } else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // 端上桌：量好每個碗的位置，讓肉飛過去
  useLayoutEffect(() => {
    if (phase !== "serve" || !served || !svg.current) return;
    const m = svg.current.getScreenCTM();
    if (!m) return;
    const k = m.a;
    served.shares.forEach((s, i) => {
      const g = flies.current[i];
      const bowl = bowls.current[i]?.querySelector("svg")?.getBoundingClientRect();
      if (!g || !bowl) return;
      const pts = s.parts.flatMap((p) => p.outer.map((q) => [q[0] + p.at[0], q[1] + p.at[1]]));
      const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
      const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, Math.max(...ys)];
      const [bx, by] = [(bowl.left + bowl.width / 2 - m.e) / k, (bowl.top + (bowl.height * BOWL_FLOOR) / 74 - m.f) / k];
      // 碗裡的比例是「碗的 120 格」，換算回盤子的 400 格
      const size = (BOWL_SCALE * (bowl.width / 120)) / k;
      g.style.setProperty("--fly", `translate(${bx - cx * size}px, ${by - cy * size}px) scale(${size})`);
    });
  }, [phase, served, bowls]);

  const grams = pieces.length > 1 ? toGrams(pieces.map(areaOf)) : [];
  const line = stroke ? [stroke.from, stroke.to] : open && aim ? ends(aim) : null;

  return (
    <div className="cc-board" ref={area} data-open={open || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={drop} onContextMenu={(e) => e.preventDefault()}>
      <svg ref={svg} viewBox="0 0 400 400" className="cc-plate" role="img" aria-label={pieces.length > 1 ? `盤子上有 ${pieces.length} 塊，分別是 ${grams.join("、")} 公克` : "盤子上有一整塊罐頭肉"}>
        <Plate />
        {phase === "serve" && served
          ? served.shares.map((s, i) => (
              <g key={`${n}-${s.cat}`} ref={(el) => { flies.current[i] = el; }} className="cc-fly">
                {s.parts.map((p, j) => (
                  <g key={j} transform={`translate(${p.at[0]} ${p.at[1]})`}>
                    <MeatPiece meat={p} id={`cc-f${i}-${j}`} />
                  </g>
                ))}
              </g>
            ))
          : pieces.map((p) => (
              <g key={`${run}-${n}-${p.id}`} className={pieces.length === 1 && p.id === 1 ? "cc-meat cc-meat-new" : "cc-meat"} style={{ transform: `translate(${p.at[0]}px, ${p.at[1]}px)` }}>
                <MeatPiece meat={p} id={`cc-m${p.id}`} />
              </g>
            ))}
        {phase !== "serve" && pieces.length > 1 && pieces.map((p, i) => {
          const [x, y] = labelSpot(p);
          return (
            <text key={p.id} x={x + p.at[0]} y={y + p.at[1]} className="cc-grams" data-small={grams[i] < 14 || undefined}>
              {grams[i]}g
            </text>
          );
        })}
        {hint && !stroke && !aim && (
          <g className="cc-hint" aria-hidden="true">
            <path d="M200 34V366" pathLength="1" />
            <g className="cc-hand">
              <circle cx="200" cy="34" r="25" />
              <circle cx="200" cy="34" r="12" />
            </g>
          </g>
        )}
        {line && (
          <g className="cc-knife" data-keys={!stroke || undefined}>
            <line x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} className="cc-knife-edge" />
            <line x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} />
            {stroke && <circle cx={line[0][0]} cy={line[0][1]} r="7" />}
          </g>
        )}
        {flash && (
          <line key={flash.key} className="cc-slash" pathLength="1" x1={flash.a[0]} y1={flash.a[1]} x2={flash.b[0]} y2={flash.b[1]} />
        )}
      </svg>
    </div>
  );
}

function ends({ angle, off }: { angle: number; off: number }): [Pt, Pt] {
  const a = (angle * Math.PI) / 180;
  const [dx, dy] = [Math.cos(a), Math.sin(a)];
  // off 沿著刀的垂直方向移，往右按就往右走
  const s = dy >= 0 ? 1 : -1;
  const [cx, cy] = [200 + dy * off * s, 200 - dx * off * s];
  return [[cx - dx * REACH, cy - dy * REACH], [cx + dx * REACH, cy + dy * REACH]];
}
