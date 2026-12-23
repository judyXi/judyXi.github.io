// 形狀的算術：多邊形、面積、重疊。只有加減乘除和開根號，在每支手機上算出來都一樣。

/** [x, y, x, y, …]，最後一點連回第一點 */
export type Ring = readonly number[];
/** 把一圈放到別的地方：先乘 k，再加 x、y */
export type Place = { k: number; x: number; y: number };

export const move = (r: Ring, p: Place): number[] => r.map((v, i) => v * p.k + (i % 2 ? p.y : p.x));
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

export type Box = { x0: number; y0: number; x1: number; y1: number };
export function boxOf(...rings: Ring[]): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const r of rings) {
    for (let i = 0; i < r.length; i += 2) {
      b.x0 = Math.min(b.x0, r[i]);
      b.x1 = Math.max(b.x1, r[i]);
      b.y0 = Math.min(b.y0, r[i + 1]);
      b.y1 = Math.max(b.y1, r[i + 1]);
    }
  }
  return b;
}

/** 在高度 y 橫切一刀，回傳切到的那幾段 [左, 右, 左, 右, …]。線有打結也算在裡面，跟畫面上填的顏色一致 */
export function slice(rings: readonly Ring[], y: number): number[] {
  const hits: [number, number][] = [];
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const [ya, yb] = [r[j + 1], r[i + 1]];
      if (ya > y === yb > y) continue;
      hits.push([r[j] + ((y - ya) / (yb - ya)) * (r[i] - r[j]), yb > ya ? 1 : -1]);
    }
  }
  hits.sort((a, b) => a[0] - b[0]);
  const out: number[] = [];
  let turn = 0;
  for (const [x, d] of hits) {
    if (turn === 0) out.push(x);
    turn += d;
    if (turn === 0) out.push(x);
  }
  return out;
}

export const lengthOf = (s: readonly number[]) => {
  let n = 0;
  for (let i = 0; i < s.length; i += 2) n += s[i + 1] - s[i];
  return n;
};
function common(a: readonly number[], b: readonly number[]): number {
  let n = 0;
  for (let i = 0; i < a.length; i += 2) {
    for (let j = 0; j < b.length; j += 2) n += Math.max(0, Math.min(a[i + 1], b[j + 1]) - Math.max(a[i], b[j]));
  }
  return n;
}

/** 事先切好的形狀，要比很多次時用 */
export type Cut = { step: number; from: number; rows: number[][]; area: number };
/** 每一刀都落在 step 的整數倍加一半，兩個形狀才對得齊 */
export function cut(rings: readonly Ring[], step: number): Cut {
  const b = boxOf(...rings);
  const from = Math.floor(b.y0 / step);
  const rows: number[][] = [];
  let area = 0;
  for (let i = from; (i + 0.5) * step < b.y1; i++) {
    const s = slice(rings, (i + 0.5) * step);
    rows.push(s);
    area += lengthOf(s) * step;
  }
  return { step, from, rows, area };
}
export function overlap(a: Cut, b: Cut): number {
  let n = 0;
  for (let i = 0; i < a.rows.length; i++) {
    const other = b.rows[i + a.from - b.from];
    if (other) n += common(a.rows[i], other);
  }
  return n * a.step;
}
export const inside = (rings: readonly Ring[], x: number, y: number) => {
  const s = slice(rings, y);
  for (let i = 0; i < s.length; i += 2) if (x >= s[i] && x <= s[i + 1]) return true;
  return false;
};

/** 面積和重心 */
export function massOf(c: Cut): { area: number; x: number; y: number } {
  let [a, mx, my] = [0, 0, 0];
  c.rows.forEach((s, i) => {
    for (let j = 0; j < s.length; j += 2) {
      const w = s[j + 1] - s[j];
      a += w;
      mx += (w * (s[j] + s[j + 1])) / 2;
      my += w * (i + c.from + 0.5) * c.step;
    }
  });
  return { area: a * c.step, x: mx / a, y: my / a };
}

/** 沿著邊線等距取 n 個點 */
export function along(r: Ring, n: number): number[] {
  const m = r.length / 2;
  const at = [0];
  for (let i = 0; i < m; i++) at.push(at[i] + dist(r[2 * i], r[2 * i + 1], r[(2 * i + 2) % r.length], r[(2 * i + 3) % r.length]));
  const out: number[] = [];
  let i = 0;
  for (let k = 0; k < n; k++) {
    const want = (at[m] * k) / n;
    while (at[i + 1] < want) i++;
    const t = (want - at[i]) / (at[i + 1] - at[i] || 1);
    const j = (i + 1) % m;
    out.push(r[2 * i] + (r[2 * j] - r[2 * i]) * t, r[2 * i + 1] + (r[2 * j + 1] - r[2 * i + 1]) * t);
  }
  return out;
}
/** a 的每一點到 b 最近的地方有多遠，取平均 */
export function gap(a: Ring, b: Ring): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 2) sum += toRing(b, a[i], a[i + 1]);
  return sum / (a.length / 2);
}
/** 一點到邊線最近的距離 */
export function toRing(r: Ring, x: number, y: number): number {
  let low = Infinity;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const [dx, dy] = [r[i] - r[j], r[i + 1] - r[j + 1]];
    const t = Math.max(0, Math.min(1, ((x - r[j]) * dx + (y - r[j + 1]) * dy) / (dx * dx + dy * dy || 1)));
    const [ex, ey] = [x - r[j] - dx * t, y - r[j + 1] - dy * t];
    low = Math.min(low, ex * ex + ey * ey);
  }
  return Math.sqrt(low);
}
export const around = (r: Ring) => {
  let n = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) n += dist(r[j], r[j + 1], r[i], r[i + 1]);
  return n;
};

/** 用一條橡皮筋把形狀圈起來 */
export function hull(r: Ring): number[] {
  const p: [number, number][] = [];
  for (let i = 0; i < r.length; i += 2) p.push([r[i], r[i + 1]]);
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => {
    const h: [number, number][] = [];
    for (const q of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())].flat();
}
export function plainArea(r: Ring): number {
  let s = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1];
  return Math.abs(s / 2);
}

/** 自己跟自己打結幾次 */
export function knots(r: Ring): number {
  const m = r.length / 2;
  const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const P = (i: number): [number, number] => [r[2 * (i % m)], r[2 * (i % m) + 1]];
  let n = 0;
  for (let i = 0; i < m; i++) {
    for (let j = i + 2; j < m; j++) {
      if (i === 0 && j === m - 1) continue;
      const [a, b, c, d] = [P(i), P(i + 1), P(j), P(j + 1)];
      const [s1, s2] = [side(...a, ...b, ...c), side(...a, ...b, ...d)];
      const [s3, s4] = [side(...c, ...d, ...a), side(...c, ...d, ...b)];
      if (s1 * s2 < 0 && s3 * s4 < 0) n++;
    }
  }
  return n;
}

/** 少畫幾個點，形狀看起來還是一樣。離直線不到 far 的點丟掉 */
export function simplify(r: Ring, far: number): number[] {
  const m = r.length / 2;
  if (m < 4) return [...r];
  // 先找離第一點最遠的那一點，分成兩半各自簡化
  let [far2, at] = [0, 0];
  for (let i = 1; i < m; i++) {
    const d = dist(r[0], r[1], r[2 * i], r[2 * i + 1]);
    if (d > far2) [far2, at] = [d, i];
  }
  const keep = new Set([0, at]);
  const jobs: [number, number][] = [[0, at], [at, m]];
  while (jobs.length) {
    const [a, b] = jobs.pop()!;
    const [bx, by] = [r[2 * (b % m)], r[2 * (b % m) + 1]];
    let [worst, w] = [far, -1];
    for (let i = a + 1; i < b; i++) {
      const d = toRing([r[2 * a], r[2 * a + 1], bx, by], r[2 * i], r[2 * i + 1]);
      if (d > worst) [worst, w] = [d, i];
    }
    if (w > 0) {
      keep.add(w);
      jobs.push([a, w], [w, b]);
    }
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [r[2 * i], r[2 * i + 1]]);
}
