// 測試用的畫：有人這樣畫台灣的話，會長什麼樣子。
import "./mini-game/ts.mjs";
const S = await import("../app/draw-taiwan/shape.ts");
const M = await import("../app/draw-taiwan/map-data.ts");

export const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const round = (f, n = 96) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * Math.PI)).flat();
const corners = (...a) => S.along(a, 96);
const turn = (r, a) => r.map((v, i) => (i % 2 ? r[i - 1] * Math.sin(a) + v * Math.cos(a) : v * Math.cos(a) - r[i + 1] * Math.sin(a)));
const coast = S.along(M.COAST, 160).map((v) => v / 14);
/** 照著真的描，但是手一直抖。size 越大越歪 */
export function shaky(size, seed) {
  const rand = seeded(seed);
  const waves = Array.from({ length: 6 }, () => [rand() * 2 - 1, rand() * 2 - 1, rand() * 7]);
  return coast.map((v, i) => {
    const t = (Math.floor(i / 2) / (coast.length / 2)) * 2 * Math.PI;
    return v + size * waves.reduce((sum, w, k) => sum + (w[i % 2] * Math.sin(t * (k + 1) + w[2])) / (1 + k * 0.6), 0);
  });
}
export const DRAWN = {
  taiwan: coast,
  sweetpotato: corners(90, 0, 130, 30, 120, 90, 95, 150, 70, 230, 45, 180, 20, 120, 40, 50),
  roast: round((t) => [80 * Math.cos(t), 125 * Math.sin(t)]),
  papaya: corners(100, 0, 125, 20, 130, 80, 160, 150, 150, 210, 100, 235, 50, 210, 40, 150, 70, 80, 75, 20),
  banana: corners(80, 0, 110, 10, 60, 60, 50, 120, 70, 190, 110, 230, 80, 240, 30, 190, 10, 120, 30, 40),
  eggplant: turn(round((t) => [38 * Math.cos(t), 130 * Math.sin(t)]), 0.2),
  tempura: turn(round((t) => [18 * Math.cos(t), 130 * Math.sin(t)]), 0.2),
  cutlet: corners(30, 20, 110, 0, 210, 30, 200, 110, 150, 170, 90, 210, 0, 190, 0, 90),
  ball: round((t) => [100 * Math.cos(t), 100 * Math.sin(t)]),
  tofu: corners(0, 0, 100, 0, 100, 200, 0, 200),
  zongzi: corners(100, 0, 190, 200, 0, 200),
  durian: round((t) => [(70 + 20 * Math.sin(t * 14)) * Math.cos(t), (110 + 20 * Math.sin(t * 14)) * Math.sin(t)], 200),
  yarn: Array.from({ length: 40 }, (_, i) => [(i * 73) % 200, (i * 131) % 250]).flat(),
  flip: coast.map((v, i) => (i % 2 ? v : -v)),
  lying: round((t) => [130 * Math.cos(t), 60 * Math.sin(t)]),
};
/** 放進畫面上的一塊地方，回傳一點一點的位置 */
export function into(r, x, y, w, h) {
  const b = S.boxOf(r);
  const k = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
  const [ox, oy] = [x + (w - (b.x1 - b.x0) * k) / 2, y + (h - (b.y1 - b.y0) * k) / 2];
  const out = [];
  for (let i = 0; i < r.length; i += 2) out.push([(r[i] - b.x0) * k + ox, (r[i + 1] - b.y0) * k + oy]);
  return out;
}
