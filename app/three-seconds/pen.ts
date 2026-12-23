// 畫圖的小工具。座標都是 360×440 那個格子的，外面多出來的地方由 view 告訴你有多大。
import type { ArtName } from "./art";

/** 頁面和卡片共用的字型，@font-face 在 font.css */
export const FONT_NAME = "Huninn Seconds";
export const FONT = `"${FONT_NAME}", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;

/** 畫面看得到的範圍 */
export type View = { x0: number; y0: number; x1: number; y1: number };
export type Pen = {
  c: CanvasRenderingContext2D;
  v: View;
  art: (n: ArtName) => HTMLImageElement | null;
  /** 一直在走的秒數，給飄動的東西用 */
  clock: number;
};

export const INK = "#2B2320";
export const CREAM = "#FFF6E3";
export const TAU = Math.PI * 2;
/** 0→1，先快後慢 */
export const ease = (k: number) => 1 - (1 - Math.max(0, Math.min(1, k))) ** 3;
export const unit = (k: number) => Math.max(0, Math.min(1, k));
/** 固定的假亂數：同一個號碼永遠一樣 */
export const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export function box(p: Pen, x: number, y: number, w: number, h: number, fill: string, r = 0) {
  // 寬高是負的，arcTo 會直接丟錯，整個畫面就停了
  if (w <= 0 || h <= 0) return;
  const c = p.c;
  c.fillStyle = fill;
  if (!r) return c.fillRect(x, y, w, h);
  const q = Math.min(r, w / 2, h / 2);
  c.beginPath();
  // 舊手機沒有 roundRect，自己畫圓角
  c.moveTo(x + q, y);
  c.arcTo(x + w, y, x + w, y + h, q);
  c.arcTo(x + w, y + h, x, y + h, q);
  c.arcTo(x, y + h, x, y, q);
  c.arcTo(x, y, x + w, y, q);
  c.closePath();
  c.fill();
}
/** 從左邊界到右邊界，y 到底 */
export const floor = (p: Pen, y: number, fill: string, h = p.v.y1 - y) => box(p, p.v.x0, y, p.v.x1 - p.v.x0, h, fill);
export const wall = (p: Pen, fill: string) => box(p, p.v.x0, p.v.y0, p.v.x1 - p.v.x0, p.v.y1 - p.v.y0, fill);
export function dot(p: Pen, x: number, y: number, r: number, fill: string, sy = 1) {
  p.c.fillStyle = fill;
  p.c.beginPath();
  p.c.ellipse(x, y, Math.max(0, r), Math.max(0, r * sy), 0, 0, TAU);
  p.c.fill();
}
export function line(p: Pen, pts: readonly (readonly [number, number])[], w: number, color: string) {
  p.c.strokeStyle = color;
  p.c.lineWidth = w;
  p.c.lineCap = "round";
  p.c.lineJoin = "round";
  p.c.beginPath();
  pts.forEach(([x, y], i) => (i ? p.c.lineTo(x, y) : p.c.moveTo(x, y)));
  p.c.stroke();
}
export function shape(p: Pen, pts: readonly (readonly [number, number])[], fill: string) {
  p.c.fillStyle = fill;
  p.c.beginPath();
  pts.forEach(([x, y], i) => (i ? p.c.lineTo(x, y) : p.c.moveTo(x, y)));
  p.c.closePath();
  p.c.fill();
}
type Pose = {
  r?: number; sx?: number; sy?: number; ax?: number; ay?: number; a?: number;
  /** 手臂、袖子的斷口在哪一邊：把最後一排像素一直拉長，螢幕再寬也看不到斷掉的地方 */
  tail?: "down" | "left";
};
const TAIL = 900;
/** 貼一張圖。(x, y) 對到圖上 ax、ay 那一點，寬 w */
export function pic(p: Pen, name: ArtName, x: number, y: number, w: number, o: Pose = {}) {
  const im = p.art(name);
  if (!im) return;
  const { r = 0, sx = 1, sy = 1, ax = 0.5, ay = 0.5, a = 1 } = o;
  const h = (w * im.naturalHeight) / im.naturalWidth;
  p.c.save();
  p.c.translate(x, y);
  if (r) p.c.rotate(r);
  if (sx !== 1 || sy !== 1) p.c.scale(sx, sy);
  if (a !== 1) p.c.globalAlpha = a;
  const [x0, y0, iw, ih] = [-w * ax, -h * ay, im.naturalWidth, im.naturalHeight];
  if (o.tail === "down") p.c.drawImage(im, 0, ih - 3, iw, 2, x0, y0 + h - 1, w, TAIL);
  if (o.tail === "left") p.c.drawImage(im, 1, 0, 2, ih, x0 - TAIL + 1, y0, TAIL, h);
  p.c.drawImage(im, x0, y0, w, h);
  p.c.restore();
}
type Letter = { align?: CanvasTextAlign; edge?: string; ew?: number; bold?: number };
/** 粉圓體只有一種粗細，大字用同色描邊加粗；edge 是外面那圈 */
export function say(p: Pen, text: string, x: number, y: number, size: number, fill: string, o: Letter = {}) {
  const c = p.c;
  c.font = `${size}px ${FONT}`;
  c.textAlign = o.align ?? "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  if (o.edge) {
    c.strokeStyle = o.edge;
    c.lineWidth = o.ew ?? size * 0.24;
    c.strokeText(text, x, y);
  }
  c.fillStyle = fill;
  c.fillText(text, x, y);
  c.strokeStyle = fill;
  c.lineWidth = o.bold ?? size * 0.035;
  c.strokeText(text, x, y);
  c.textBaseline = "alphabetic";
}
export function wide(p: Pen, text: string, size: number) {
  p.c.font = `${size}px ${FONT}`;
  return p.c.measureText(text).width;
}
/** 對話框。tail 是尾巴指的地方 */
export function bubble(p: Pen, text: string, x: number, y: number, size: number, tail?: readonly [number, number], fill = "#FFFFFF") {
  const w = wide(p, text, size) + size * 1.5;
  const h = size * 1.9;
  if (tail) {
    const at = Math.max(x - w / 2 + 22, Math.min(x + w / 2 - 22, tail[0]));
    shape(p, [[at - 9, y], [at + 9, y], tail], fill);
  }
  box(p, x - w / 2, y - h / 2, w, h, fill, h / 2);
  say(p, text, x, y + size * 0.04, size, INK);
}
/** 打到的那一下：一圈短線往外噴 */
export function burst(p: Pen, x: number, y: number, r: number, k: number, color: string, n = 9) {
  if (k <= 0 || k >= 1) return;
  const e = ease(k);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    line(p, [[x + c * r * (0.45 + e * 0.5), y + s * r * (0.45 + e * 0.5)], [x + c * r * (0.7 + e * 0.75), y + s * r * (0.7 + e * 0.75)]], 9 * (1 - k * 0.8), color);
  }
}
/** 水花 */
export function splash(p: Pen, x: number, y: number, size: number, k: number, color: string, n = 12) {
  if (k <= 0 || k > 1.4) return;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.12 + 0.76 * hash(i + 3));
    const v = size * (0.6 + hash(i + 40) * 0.9);
    const r = size * (0.05 + hash(i + 70) * 0.07);
    dot(p, x + Math.cos(a) * v * k * 1.3, y + Math.sin(a) * v * k * 1.9 + size * 2.1 * k * k, r * Math.max(0.2, 1.2 - k * 0.7), color, 1.15);
  }
}
