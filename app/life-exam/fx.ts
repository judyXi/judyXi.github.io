// 蓋章的震動、飛走的錢、連對的小花。全部是裝飾，關閉動態效果的人什麼都不會動。
// 不做整頁閃光：章落下時只有位移，亮度不變。
import type { Weight } from "./exam";

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** 紙和桌面震一下，越重晃越大、晃越久 */
const SHAKE: Record<Weight, [px: number, ms: number]> = { 0: [1.5, 130], 1: [3, 190], 2: [5, 280], 3: [8, 400], 4: [12, 560] };
export function shake(el: Element | null, weight: Weight) {
  if (!el || calm() || typeof el.animate !== "function") return;
  const [px, ms] = SHAKE[weight];
  const steps = Math.round(ms / 45);
  const frames = Array.from({ length: steps + 1 }, (_, i) => {
    const left = (1 - i / steps) ** 1.6 * px;
    const way = i % 2 ? -1 : 1;
    return { transform: i === steps ? "none" : `translate(${(left * way * 0.55).toFixed(1)}px, ${(left * (i % 3 ? -0.5 : 1)).toFixed(1)}px) rotate(${(left * way * 0.035).toFixed(2)}deg)` };
  });
  el.animate(frames, { duration: ms, easing: "linear" });
}

/** 手機跟著震，罰越多震越久。iPhone 的瀏覽器不支援，沒反應是正常的 */
export function buzz(weight: Weight) {
  if (calm()) return;
  navigator.vibrate?.([[12], [22], [38], [60, 40, 40], [95, 45, 70]][weight]);
}

type Kind = "bill" | "dust" | "flower";
type Path = { x: number; y: number; dx: number; dy: number; rise?: number; spin?: number; size?: number; delay?: number; ms: number };
function toss(layer: HTMLElement, kind: Kind, p: Path) {
  const el = document.createElement("i");
  el.className = `lx-bit lx-${kind}`;
  layer.append(el);
  const at = (x: number, y: number, r: number, s: number) => `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%) rotate(${r.toFixed(0)}deg) scale(${s.toFixed(2)})`;
  const { x, y, dx, dy, rise = 0, spin = 0, size = 1 } = p;
  el.animate(
    [
      { transform: at(x, y, 0, size * 0.4), opacity: 0 },
      { transform: at(x + dx * 0.15, y + dy * 0.2 - rise * 0.5, spin * 0.2, size), opacity: 1, offset: 0.14 },
      { transform: at(x + dx * 0.6, y + dy * 0.6 - rise, spin * 0.65, size), opacity: 1, offset: 0.62 },
      { transform: at(x + dx, y + dy, spin, size * 0.9), opacity: 0 },
    ],
    { duration: p.ms, delay: p.delay ?? 0, easing: "ease-out", fill: "both" },
  ).finished.then(() => el.remove(), () => el.remove());
}
const middle = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
};
const ready = (layer: HTMLElement | null): layer is HTMLElement => !!layer && !calm() && typeof layer.animate === "function";

/** 章落地揚起的紙屑 */
export function dust(layer: HTMLElement | null, from: Element | null, weight: Weight) {
  if (!ready(layer) || !from) return;
  const { x, y, w, h } = middle(from);
  const n = [3, 5, 8, 14, 22][weight];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + between(-0.3, 0.3);
    const far = between(26, 44) + weight * 13;
    toss(layer, "dust", { x: x + Math.cos(a) * w * 0.45, y: y + Math.sin(a) * h * 0.45, dx: Math.cos(a) * far, dy: Math.sin(a) * far + 10, spin: between(-120, 120), size: between(0.5, 1) + weight * 0.12, ms: between(380, 620) });
  }
}

/** 鈔票從罰款那一格一張接一張飛走 */
export function bills(layer: HTMLElement | null, from: Element | null, n: number, spread: number) {
  if (!ready(layer) || !from) return;
  const { x, y } = middle(from);
  const wide = window.innerWidth;
  for (let i = 0; i < n; i += 1) {
    const side = between(-0.35, 1) * Math.min(wide * 0.75, 520);
    toss(layer, "bill", { x: x + between(-24, 24), y, dx: side, dy: -between(0.5, 0.95) * window.innerHeight, rise: between(10, 50), spin: between(-400, 400), size: between(0.8, 1.25), delay: (i / n) * spread, ms: between(1000, 1600) });
  }
}

/** 連對的小紅花，老師的章蓋出來那種 */
export function flowers(layer: HTMLElement | null, from: Element | null, n: number) {
  if (!ready(layer) || !from) return;
  const { x, y } = middle(from);
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + between(-1.25, 1.25);
    const far = between(90, 210);
    toss(layer, "flower", { x, y, dx: Math.cos(a) * far, dy: Math.sin(a) * far + 70, rise: between(20, 60), spin: between(-160, 160), size: between(0.6, 1.2), delay: i * 22, ms: between(850, 1300) });
  }
}
