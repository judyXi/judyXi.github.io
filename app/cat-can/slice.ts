// 切罐頭的幾何。全部用多邊形面積算，不看像素，所以每一刀前後加起來都是同一塊肉。
//
// 一塊肉＝一個外框，加上中間的洞（甜甜圈形狀）。外框逆時針、洞順時針，肉永遠在前進方向的左邊。
// 一刀是一條線段。線段和肉重疊的每一截，劃過一半以上才算切斷：
// 劃過凹口的時候，凹口那段是空的，左右兩截各算各的。

export type Pt = readonly [number, number];
export type Ring = readonly Pt[];
/** at：切開之後往旁邊挪了多少，只影響畫在哪裡，不影響大小 */
export type Piece = { id: number; outer: Ring; holes: readonly Ring[]; at: Pt };

/** 一截肉要被劃過這個比例，才算切斷 */
export const CUT_THROUGH = 0.5;
/** 切開之後，兩塊各往旁邊挪多少 */
const PART = 5;
/** 兩個交點這麼近就當成同一點 */
const SAME = 1e-6;

const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];

/** 有正負的面積，逆時針（畫面上看是順時針，因為 y 往下）為正 */
export function signedArea(r: Ring): number {
  let s = 0;
  // 以第一個點為原點，數字小，誤差也小
  const o = r[0];
  for (let i = 1; i + 1 < r.length; i++) s += cross([r[i][0] - o[0], r[i][1] - o[1]], [r[i + 1][0] - o[0], r[i + 1][1] - o[1]]);
  return s / 2;
}
export const areaOf = (p: { outer: Ring; holes: readonly Ring[] }) => p.holes.reduce((s, h) => s + signedArea(h), signedArea(p.outer));

/** 肉的重心，決定標籤放哪、離哪隻貓近 */
export function centerOf(p: { outer: Ring; holes: readonly Ring[] }): Pt {
  const o = p.outer[0];
  let [a, x, y] = [0, 0, 0];
  for (const r of [p.outer, ...p.holes]) {
    for (let i = 0; i < r.length; i++) {
      const [p1, p2] = [r[i], r[(i + 1) % r.length]];
      const [x1, y1, x2, y2] = [p1[0] - o[0], p1[1] - o[1], p2[0] - o[0], p2[1] - o[1]];
      const c = x1 * y2 - y1 * x2;
      a += c;
      x += (x1 + x2) * c;
      y += (y1 + y2) * c;
    }
  }
  return a ? [o[0] + x / (3 * a), o[1] + y / (3 * a)] : o;
}

export function inside(p: { outer: Ring; holes: readonly Ring[] }, [x, y]: Pt): boolean {
  let hit = false;
  for (const r of [p.outer, ...p.holes]) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit;
    }
  }
  return hit;
}

/** 標籤要放在肉上面。重心可能落在凹口或洞裡，就改找離邊最遠的點 */
export function labelSpot(p: { outer: Ring; holes: readonly Ring[] }): Pt {
  const xs = p.outer.map((q) => q[0]);
  const ys = p.outer.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const c = centerOf(p);
  const room = (q: Pt) => {
    let d = Infinity;
    for (const r of [p.outer, ...p.holes]) {
      for (let i = 0; i < r.length; i++) {
        const [a, b] = [r[i], r[(i + 1) % r.length]];
        const [vx, vy] = [b[0] - a[0], b[1] - a[1]];
        const len = vx * vx + vy * vy;
        const t = len ? Math.max(0, Math.min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / len)) : 0;
        d = Math.min(d, Math.hypot(q[0] - a[0] - t * vx, q[1] - a[1] - t * vy));
      }
    }
    return d;
  };
  let best = c;
  // 夠寬就放正中間，看起來最自然
  let score = inside(p, c) ? room(c) * 1.35 : -Infinity;
  const n = 14;
  for (let i = 1; i < n; i++) {
    for (let j = 1; j < n; j++) {
      const q: Pt = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n];
      if (!inside(p, q)) continue;
      const s = room(q);
      if (s > score) [best, score] = [q, s];
    }
  }
  return best;
}

// ── 一刀 ─────────────────────────────────────────────

/** 刀線穿過邊界的一個點。ring 0 是外框，其他是洞 */
type Hit = { ring: number; edge: number; t: number; p: Pt; into: boolean };
type Chord = { from: Hit; to: Hit };

const ringsOf = (p: Piece): Ring[] => [p.outer, ...p.holes];

/** 整條直線（不只手指劃的那段）和肉重疊的每一截 */
function chords(p: Piece, a: Pt, d: Pt): Chord[] {
  const n: Pt = [-d[1], d[0]];
  const side = (q: Pt, shift: number) => (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1] - shift;
  const rings = ringsOf(p);
  // 刀線剛好壓在轉角上、或貼著一條邊，會分不出算哪一邊。往旁邊挪萬分之一格，面積差看不出來
  let shift = 0;
  for (let i = 0; i < 40; i++) {
    const s = (i % 2 ? -1 : 1) * i * 1.37e-4;
    if (rings.every((r) => r.every((q) => Math.abs(side(q, s)) > 2e-5))) {
      shift = s;
      break;
    }
  }
  const hits: Hit[] = [];
  rings.forEach((r, ring) => {
    for (let i = 0; i < r.length; i++) {
      const [q1, q2] = [r[i], r[(i + 1) % r.length]];
      const [s1, s2] = [side(q1, shift), side(q2, shift)];
      if (s1 > 0 === s2 > 0) continue;
      const k = s1 / (s1 - s2);
      const pt: Pt = [q1[0] + (q2[0] - q1[0]) * k, q1[1] + (q2[1] - q1[1]) * k];
      hits.push({ ring, edge: i, t: (pt[0] - a[0]) * d[0] + (pt[1] - a[1]) * d[1], p: pt, into: s1 > 0 });
    }
  });
  // 同一點有出有進（剛好劃過之前的刀痕），先出再進
  hits.sort((u, v) => (Math.abs(u.t - v.t) < SAME ? Number(u.into) - Number(v.into) : u.t - v.t));
  const out: Chord[] = [];
  let open: Hit | null = null;
  for (const h of hits) {
    if (h.into) open = h;
    else if (open) {
      if (h.t - open.t > SAME) out.push({ from: open, to: h });
      open = null;
    }
  }
  return out;
}

/** 沿著一截刀線切開一塊肉。切到洞的那一刀只會切出缺口，還是同一塊 */
function split(p: Piece, c: Chord): Ring[] {
  const rings = ringsOf(p);
  type Node = { p: Pt; next: Node; jump?: Node; seen?: boolean };
  const all: Node[] = [];
  const at = new Map<Hit, Node>();
  rings.forEach((r, i) => {
    const mine = [c.from, c.to].filter((h) => h.ring === i);
    const nodes: Node[] = [];
    r.forEach((q, e) => {
      nodes.push({ p: q } as Node);
      const on = mine.filter((h) => h.edge === e);
      // 同一條邊上有兩個交點時，離這條邊起點近的先
      if (on.length === 2) on.sort((u, v) => Math.hypot(u.p[0] - q[0], u.p[1] - q[1]) - Math.hypot(v.p[0] - q[0], v.p[1] - q[1]));
      for (const h of on) {
        const node = { p: h.p } as Node;
        at.set(h, node);
        nodes.push(node);
      }
    });
    nodes.forEach((x, k) => (x.next = nodes[(k + 1) % nodes.length]));
    all.push(...nodes);
  });
  // 走到刀口就沿著刀線過去，到了對面再接回邊界
  const [f, t] = [at.get(c.from)!, at.get(c.to)!];
  const f2 = { p: f.p, next: f.next } as Node;
  const t2 = { p: t.p, next: t.next } as Node;
  f.next = t2;
  t.next = f2;
  all.push(f2, t2);
  const out: Ring[] = [];
  for (const start of all) {
    if (start.seen) continue;
    const ring: Pt[] = [];
    let x = start;
    while (!x.seen) {
      x.seen = true;
      const last = ring[ring.length - 1];
      if (!last || last[0] !== x.p[0] || last[1] !== x.p[1]) ring.push(x.p);
      x = x.next;
    }
    while (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
    if (ring.length > 2) out.push(ring);
  }
  return out;
}

/** 把切出來的框分成一塊一塊，洞歸給包住它的那一塊 */
function group(rings: Ring[]): { outer: Ring; holes: Ring[] }[] {
  const outers = rings.filter((r) => signedArea(r) > 0).map((outer) => ({ outer, holes: [] as Ring[] }));
  for (const h of rings.filter((r) => signedArea(r) <= 0)) {
    const home = outers.find((o) => inside({ outer: o.outer, holes: [] }, h[0]));
    home?.holes.push(h);
  }
  return outers;
}

export type CutResult = {
  pieces: Piece[];
  /** cut：切開了；short：沒劃到底；edge：只刮到邊；miss：沒碰到肉 */
  kind: "cut" | "short" | "edge" | "miss";
};

/** 劃一刀。minArea 以下的碎屑不切，肉原封不動 */
export function cut(pieces: readonly Piece[], a: Pt, b: Pt, minArea: number): CutResult {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(len > 0) || !Number.isFinite(len)) return { pieces: [...pieces], kind: "miss" };
  const d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  let id = Math.max(0, ...pieces.map((p) => p.id));
  let [cutAny, short, edge] = [false, false, false];
  const out: Piece[] = [];
  for (const start of pieces) {
    // 這塊肉已經挪開了，刀線也要跟著換算，看到哪裡就切到哪裡
    const from: Pt = [a[0] - start.at[0], a[1] - start.at[1]];
    const todo = chords(start, from, d);
    let mine: Piece[] = [start];
    for (const c of todo) {
      const [t0, t1] = [c.from.t, c.to.t];
      const cover = (Math.min(t1, len) - Math.max(t0, 0)) / (t1 - t0);
      if (cover <= 0) continue;
      if (cover < CUT_THROUGH) {
        short = true;
        continue;
      }
      // 前面的刀口可能已經改了邊的編號，所以在目前這幾塊裡重新找同一截
      const mid: Pt = [(c.from.p[0] + c.to.p[0]) / 2, (c.from.p[1] + c.to.p[1]) / 2];
      const i = mine.findIndex((m) => inside(m, mid));
      if (i < 0) continue;
      const now = chords(mine[i], from, d).find((x) => x.from.t - SAME * 10 <= (t0 + t1) / 2 && x.to.t + SAME * 10 >= (t0 + t1) / 2);
      if (!now) continue;
      const parts = group(split(mine[i], now));
      if (parts.length > 1 && parts.some((q) => areaOf(q) < minArea)) {
        edge = true;
        continue;
      }
      cutAny = true;
      mine = mine.flatMap((m, k) => (k === i ? parts.map((q) => ({ ...q, id: (id += 1), at: m.at })) : [m]));
    }
    if (mine.length > 1) {
      // 往刀的兩邊挪開，看得到切口
      const n: Pt = [-d[1], d[0]];
      mine = mine.map((m) => {
        const c = centerOf(m);
        const s = Math.sign((c[0] - from[0]) * n[0] + (c[1] - from[1]) * n[1]) || 1;
        return { ...m, at: [m.at[0] + n[0] * s * PART, m.at[1] + n[1] * s * PART] };
      });
    }
    out.push(...mine);
  }
  return { pieces: out, kind: cutAny ? "cut" : edge ? "edge" : short ? "short" : "miss" };
}

/** 幾個控制點連成圓滑的框（Catmull-Rom），每段切成 n 小段 */
export function smooth(points: readonly Pt[], n = 8): Pt[] {
  const out: Pt[] = [];
  const m = points.length;
  for (let i = 0; i < m; i++) {
    const [p0, p1, p2, p3] = [points[(i + m - 1) % m], points[i], points[(i + 1) % m], points[(i + 2) % m]];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

export function makePiece(outer: Ring, holes: readonly Ring[] = [], id = 1): Piece {
  const ccw = (r: Ring) => (signedArea(r) > 0 ? r : [...r].reverse());
  return { id, outer: ccw(outer), holes: holes.map((h) => [...ccw(h)].reverse()), at: [0, 0] };
}

/** 畫成 SVG 的 d */
export const pathOf = (p: { outer: Ring; holes: readonly Ring[] }) =>
  [p.outer, ...p.holes].map((r) => `M${r.map((q) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join("L")}Z`).join("");
