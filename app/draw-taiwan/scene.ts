// 把地圖畫到 canvas 上。遊戲中和結果卡用同一套，畫出來才會一樣。
import { COUNTY_SHAPES, COAST, ISLAND_SHAPES } from "./map-data";
import { ISLANDS, boxOf, islandAt, type Report } from "./game";
import { cut, massOf, move, slice, type Box, type Ring } from "./shape";

export const COLOR = {
  sea: "#3E9DB3", deep: "#2B7F96", shallow: "#6CC0CE", wave: "#58B0C3", foam: "#FFF6E3", sand: "#F4D48A", red: "#D8402B", ink: "#20343A", sun: "#FFD45E",
  green: ["#86B968", "#9FC878", "#73A95C"],
} as const;

/** 地圖座標換成畫面座標：先乘 k，再加 x、y */
export type Cam = { k: number; x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

export function camFor(b: Box, r: Rect): Cam {
  const k = Math.min(r.w / (b.x1 - b.x0), r.h / (b.y1 - b.y0));
  return { k, x: r.x + r.w / 2 - ((b.x0 + b.x1) / 2) * k, y: r.y + r.h / 2 - ((b.y0 + b.y1) / 2) * k };
}
/** 兩個鏡頭之間。大小用倍數走，拉遠拉近才會等速 */
export function mixCam(a: Cam, b: Cam, t: number): Cam {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const k = a.k * (b.k / a.k) ** t;
  const s = Math.abs(b.k - a.k) < 1e-9 ? t : (k - a.k) / (b.k - a.k);
  return { k, x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s };
}
export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 掉下來彈一下 */
const bounce = (t: number) => (t >= 1 ? 1 : t <= 0 ? 0 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);

/** 看得到本島和你畫的 */
export function nearBox(mine: Ring): Box {
  const b = boxOf(mine, COAST);
  return { x0: b.x0 - 500, y0: b.y0 - 300, x1: b.x1 + 500, y1: b.y1 + 400 };
}
/** 連金門、馬祖、蘭嶼都看得到，旁邊留位置寫名字 */
export function wideBox(mine: Ring): Box {
  const b = boxOf(mine);
  return { x0: Math.min(-4900, b.x0), y0: Math.min(-150, b.y0), x1: Math.max(5700, b.x1), y1: Math.max(11900, b.y1) };
}

function trace(p: Path2D, r: Ring) {
  for (let i = 0; i < r.length; i += 2) {
    if (i) p.lineTo(r[i], r[i + 1]);
    else p.moveTo(r[i], r[i + 1]);
  }
  p.closePath();
}
export function pathOf(rings: readonly Ring[]): Path2D {
  const p = new Path2D();
  rings.forEach((r) => trace(p, r));
  return p;
}
/** 手畫的線：轉角磨圓一點，看起來像筆畫的 */
export function softPath(r: Ring): Path2D {
  const p = new Path2D();
  const n = r.length;
  p.moveTo((r[n - 2] + r[0]) / 2, (r[n - 1] + r[1]) / 2);
  for (let i = 0; i < n; i += 2) {
    const [nx, ny] = [r[(i + 2) % n], r[(i + 3) % n]];
    p.quadraticCurveTo(r[i], r[i + 1], (r[i] + nx) / 2, (r[i + 1] + ny) / 2);
  }
  p.closePath();
  return p;
}

type Shapes = { counties: Path2D[]; islands: Path2D[]; coastAt: number[] };
let shapes: Shapes | null = null;
/** 第一次要畫才建，伺服器上沒有 Path2D */
function ready(): Shapes {
  if (shapes) return shapes;
  const at = [0];
  for (let i = 0; i < COAST.length; i += 2) {
    const [ax, ay, bx, by] = [COAST[i], COAST[i + 1], COAST[(i + 2) % COAST.length], COAST[(i + 3) % COAST.length]];
    at.push(at[at.length - 1] + Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2));
  }
  shapes = {
    counties: COUNTY_SHAPES.map((c) => pathOf(c.r)),
    islands: ISLAND_SHAPES.map((s) => pathOf(s.r)),
    coastAt: at,
  };
  return shapes;
}

/** 海浪：位置固定，只有輕輕上下動 */
export function paintSea(c: CanvasRenderingContext2D, w: number, h: number, t: number, u = 1) {
  c.fillStyle = COLOR.sea;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = COLOR.wave;
  c.lineWidth = 3 * u;
  c.lineCap = "round";
  c.beginPath();
  const [gx, gy] = [118 * u, 84 * u];
  for (let j = 0; j * gy < h + gy; j++) {
    for (let i = 0; i * gx < w + gx; i++) {
      const roll = Math.sin(i * 12.9 + j * 78.2) * 43758.5;
      const f = roll - Math.floor(roll);
      if (f < 0.35) continue;
      const x = (i + (j % 2) * 0.5) * gx + (f - 0.6) * 50 * u;
      const y = j * gy + 30 * u + (f - 0.5) * 40 * u + Math.sin(t / 900 + f * 9) * 3 * u;
      c.moveTo(x - 20 * u, y);
      c.quadraticCurveTo(x - 10 * u, y - 8 * u, x, y);
      c.quadraticCurveTo(x + 10 * u, y + 8 * u, x + 20 * u, y);
    }
  }
  c.stroke();
}

export type MapState = {
  cam: Cam;
  /** 你畫的，已經放到地圖上 */
  mine: Ring;
  minePath: Path2D;
  /** 陸地冒出來的程度，0 到 1 */
  land: number;
  /** 紅線畫到哪裡 */
  coast: number;
  county: (i: number) => number;
  island: (i: number) => number;
};

function inMap(c: CanvasRenderingContext2D, m: Cam, draw: (px: number) => void) {
  c.save();
  c.translate(m.x, m.y);
  c.scale(m.k, m.k);
  draw(1 / m.k);
  c.restore();
}

/** u 是筆畫粗細的倍數，結果卡比較大張要粗一點 */
export function paintMap(c: CanvasRenderingContext2D, s: MapState, u = 1) {
  const g = ready();
  c.lineJoin = "round";
  c.lineCap = "round";
  inMap(c, s.cam, (px) => {
    const w = px * u;
    // 淺灘、側面、沙灘
    if (s.land > 0) {
      c.globalAlpha = Math.min(1, s.land * 1.4);
      c.strokeStyle = COLOR.shallow;
      c.lineWidth = 30 * w * s.land;
      c.stroke(s.minePath);
      c.save();
      c.translate(0, 9 * w);
      c.strokeStyle = COLOR.deep;
      c.fillStyle = COLOR.deep;
      c.lineWidth = 7 * w;
      c.stroke(s.minePath);
      c.fill(s.minePath);
      c.restore();
      c.fillStyle = COLOR.sand;
      c.fill(s.minePath);
      c.globalAlpha = 1;
    }
    // 縣市：掉在海裡的只剩淡淡的影子，在岸上的是綠的
    const drops = COUNTY_SHAPES.map((_, i) => s.county(i));
    if (drops.some((d) => d > 0)) {
      const each = (draw: (p: Path2D, i: number) => void) =>
        drops.forEach((d, i) => {
          if (d <= 0) return;
          c.save();
          c.translate(0, -(1 - bounce(d)) * 46 * w);
          c.globalAlpha = Math.min(1, d * 2.2);
          draw(g.counties[i], i);
          c.restore();
        });
      each((p) => {
        c.fillStyle = "rgba(255, 246, 227, .34)";
        c.fill(p);
      });
      c.save();
      c.clip(s.minePath);
      each((p, i) => {
        c.fillStyle = COLOR.green[(i * 2) % 3];
        c.fill(p);
      });
      c.restore();
      each((p) => {
        c.strokeStyle = "rgba(255, 246, 227, .8)";
        c.lineWidth = 1.5 * w;
        c.stroke(p);
      });
    }
    if (s.land > 0) {
      c.strokeStyle = COLOR.foam;
      c.lineWidth = 6 * w;
      c.stroke(s.minePath);
    }
    // 真的海岸線
    if (s.coast > 0) {
      const all = g.coastAt[g.coastAt.length - 1];
      const line = new Path2D();
      line.moveTo(COAST[0], COAST[1]);
      for (let i = 1; i < g.coastAt.length && g.coastAt[i] <= all * s.coast; i++) line.lineTo(COAST[(2 * i) % COAST.length], COAST[(2 * i + 1) % COAST.length]);
      c.strokeStyle = COLOR.red;
      c.lineWidth = 3.4 * w;
      c.setLineDash([0.1 * w, 6.6 * w]);
      c.stroke(line);
      c.setLineDash([]);
    }
    ISLANDS.forEach((_, i) => {
      const d = s.island(i);
      if (d <= 0) return;
      c.save();
      c.globalAlpha = Math.min(1, d * 2);
      c.translate(0, -(1 - bounce(d)) * 40 * w);
      c.strokeStyle = COLOR.shallow;
      c.lineWidth = 9 * w;
      c.stroke(g.islands[i]);
      c.fillStyle = c.strokeStyle = COLOR.green[i % 3];
      c.lineWidth = 3.2 * w;
      c.stroke(g.islands[i]);
      c.fill(g.islands[i]);
      c.restore();
    });
  });
}

/** 描了邊的字，放在什麼顏色上面都看得清楚 */
export function word(c: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, align: CanvasTextAlign, font: string, fill: string = COLOR.foam) {
  c.font = `${size}px ${font}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.strokeStyle = "#1F6277";
  c.lineWidth = size * 0.3;
  c.strokeText(t, x, y);
  c.fillStyle = fill;
  c.fillText(t, x, y);
  c.textBaseline = "alphabetic";
}

let middles: { x: number; y: number }[] | null = null;
/** 每個縣市的中間 */
const middle = () => (middles ??= COUNTY_SHAPES.map((c) => massOf(cut(c.r, 40))));

export type Label = { i: number; x: number; y: number; tx: number; ty: number; side: "left" | "right" };
/** 名字佔的那一塊 */
export function labelBox(l: Label, size: number): Rect {
  const w = size * COUNTY_SHAPES[l.i].n.length;
  return { x: l.side === "left" ? l.tx - w : l.tx, y: l.ty - size * 0.6, w, h: size * 1.2 };
}
export const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** 名字壓到不能蓋的東西，先往外讓，外面沒位置再往裡面讓 */
function dodge(l: Label, size: number, r: Rect, keep: readonly Rect[]): number {
  const w = size * COUNTY_SHAPES[l.i].n.length;
  const pad = size * 0.25;
  const blocked = (tx: number) => keep.find((k) => hits(labelBox({ ...l, tx }, size), k));
  for (const way of l.side === "left" ? [-1, 1] : [1, -1]) {
    let tx = l.tx;
    for (let n = 0; n <= keep.length; n++) {
      const k = blocked(tx);
      const x = l.side === "left" ? tx - w : tx;
      if (x < r.x || x + w > r.x + r.w) break;
      if (!k) return tx;
      const next = way < 0 ? k.x - pad - w : k.x + k.w + pad;
      tx = l.side === "left" ? next + w : next;
    }
  }
  return l.tx;
}
/** 掉進海裡的縣市，名字排在島的兩邊，不會疊在一起。keep 是不能蓋到的東西 */
export function layLabels(which: readonly number[], cam: Cam, mine: Ring, size: number, r: Rect, keep: readonly Rect[] = []): Label[] {
  const out: Label[] = [];
  for (const side of ["left", "right"] as const) {
    const list = which
      .map((i) => {
        const m = middle()[i];
        const s = slice([COAST], m.y);
        return { i, m, left: m.x < (s[0] + s[s.length - 1]) / 2 };
      })
      .filter((v) => v.left === (side === "left"))
      .sort((a, b) => a.m.y - b.m.y);
    const gapY = size * 1.28;
    const ys = list.map((v) => v.m.y * cam.k + cam.y);
    for (let n = 0; n < 40; n++) {
      let moved = false;
      for (let i = 1; i < ys.length; i++) {
        const over = gapY - (ys[i] - ys[i - 1]);
        if (over > 0.5) {
          ys[i - 1] -= over / 2;
          ys[i] += over / 2;
          moved = true;
        }
      }
      if (!moved) break;
    }
    // 頂到上面或下面，整排一起推回來
    for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], i ? ys[i - 1] + gapY : r.y + size * 0.6);
    for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], i < ys.length - 1 ? ys[i + 1] - gapY : r.y + r.h - size * 0.6);
    list.forEach((v, n) => {
      const ty = ys[n];
      // 這個高度上，陸地最外面到哪裡
      const s = [-0.7, -0.35, 0, 0.35, 0.7].flatMap((d) => slice([COAST, mine], (ty + d * size - cam.y) / cam.k));
      const edge = s.length ? (side === "left" ? Math.min(...s) : Math.max(...s)) : v.m.x;
      const wide = size * COUNTY_SHAPES[v.i].n.length;
      const gapX = size * 0.9;
      const tx = side === "left" ? Math.max(r.x + wide, edge * cam.k + cam.x - gapX) : Math.min(r.x + r.w - wide, edge * cam.k + cam.x + gapX);
      const label: Label = { i: v.i, x: v.m.x * cam.k + cam.x, y: v.m.y * cam.k + cam.y, tx, ty, side };
      out.push({ ...label, tx: dodge(label, size, r, keep) });
    });
  }
  return out;
}
export function paintLabels(c: CanvasRenderingContext2D, labels: readonly Label[], size: number, font: string, t: number, u = 1, show: (i: number) => number = () => 1) {
  for (const l of labels) {
    const a = show(l.i);
    if (a <= 0) continue;
    c.save();
    c.globalAlpha = Math.min(1, a);
    c.strokeStyle = COLOR.foam;
    c.lineWidth = 2 * u;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(l.x, l.y);
    c.lineTo(l.tx + (l.side === "left" ? 1 : -1) * size * 0.2, l.ty);
    c.stroke();
    c.beginPath();
    c.ellipse(l.x, l.y + 2 * u, (7 + Math.sin(t / 260 + l.i) * 2) * u, 3.2 * u, 0, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(l.x, l.y, 3 * u, 0, Math.PI * 2);
    c.fillStyle = COLOR.foam;
    c.fill();
    word(c, COUNTY_SHAPES[l.i].n, l.tx, l.ty, size, l.side === "left" ? "right" : "left", font);
    c.restore();
  }
}

/** 離島在畫面上佔的位置，外面多留 pad */
export function islandBox(i: number, cam: Cam, pad = 0): Rect {
  const b = boxOf(...ISLAND_SHAPES[i].r);
  return { x: b.x0 * cam.k + cam.x - pad, y: b.y0 * cam.k + cam.y - pad, w: (b.x1 - b.x0) * cam.k + pad * 2, h: (b.y1 - b.y0) * cam.k + pad * 2 };
}
/** 太遠放不進來的離島，框起來畫在旁邊，跟課本的地圖一樣。形狀照真的，大小另外放大 */
export function paintInset(c: CanvasRenderingContext2D, i: number, r: Rect, size: number, font: string) {
  // 金門只畫大金門和小金門，烏坵離得很遠，一起放進來會小到看不見
  const rings = ISLANDS[i].n === "金門" ? ISLAND_SHAPES[i].r.slice(0, 2) : ISLAND_SHAPES[i].r;
  const word_ = size * ISLANDS[i].n.length;
  c.save();
  c.fillStyle = COLOR.sea;
  c.strokeStyle = COLOR.foam;
  c.lineWidth = 3;
  c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeRect(r.x, r.y, r.w, r.h);
  const cam = camFor(boxOf(...rings), { x: r.x + 16, y: r.y + 16, w: r.w - word_ - 44, h: r.h - 32 });
  const p = pathOf(rings);
  c.lineJoin = "round";
  inMap(c, cam, (px) => {
    c.strokeStyle = COLOR.shallow;
    c.lineWidth = 13 * px;
    c.stroke(p);
    c.fillStyle = c.strokeStyle = COLOR.green[i % 3];
    c.lineWidth = 4 * px;
    c.stroke(p);
    c.fill(p);
  });
  word(c, ISLANDS[i].n, r.x + r.w - 14, r.y + r.h / 2, size, "right", font);
  c.restore();
}

/** 離島的名字放在島的哪一邊：[左右, 上下]，單位是字的大小 */
const NAME_AT: readonly (readonly [number, number, CanvasTextAlign])[] = [
  [0, 1.7, "center"], [0, 1.35, "center"], [1.0, 0.1, "left"], [0.75, 0, "left"], [0.75, 0.1, "left"], [-0.7, 0.5, "right"], [0.6, 0, "left"],
];
export function paintIslandNames(c: CanvasRenderingContext2D, cam: Cam, size: number, font: string, show: (i: number) => number, hot: number | null = null) {
  ISLANDS.forEach((s, i) => {
    const a = show(i);
    if (a <= 0) return;
    c.save();
    c.globalAlpha = Math.min(1, a);
    const [dx, dy, align] = NAME_AT[i];
    word(c, s.n, islandAt[i].x * cam.k + cam.x + dx * size, islandAt[i].y * cam.k + cam.y + dy * size, size, align, font, i === hot ? COLOR.sun : COLOR.foam);
    c.restore();
  });
}

/** 你點的地方插一支旗子，拉一條線到真的那個島 */
export function paintGuess(c: CanvasRenderingContext2D, cam: Cam, g: { island: number; x: number; y: number }, line: number, u = 1, alpha = 1) {
  const [x, y] = [g.x * cam.k + cam.x, g.y * cam.k + cam.y];
  const to = islandAt[g.island];
  c.save();
  c.globalAlpha = Math.min(1, alpha);
  c.lineCap = "round";
  c.lineJoin = "round";
  if (line > 0) {
    c.strokeStyle = COLOR.sun;
    c.lineWidth = 3.5 * u;
    c.setLineDash([1 * u, 7 * u]);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (to.x * cam.k + cam.x - x) * line, y + (to.y * cam.k + cam.y - y) * line);
    c.stroke();
    c.setLineDash([]);
  }
  c.strokeStyle = COLOR.ink;
  c.lineWidth = 3.4 * u;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - 30 * u);
  c.stroke();
  c.fillStyle = COLOR.red;
  c.beginPath();
  c.moveTo(x + 1.5 * u, y - 31 * u);
  c.lineTo(x + 23 * u, y - 24 * u);
  c.lineTo(x + 1.5 * u, y - 16 * u);
  c.closePath();
  c.fill();
  c.fillStyle = COLOR.ink;
  c.beginPath();
  c.ellipse(x, y, 5 * u, 2.6 * u, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export const placed = (ring: Ring, r: Report) => move(ring, r.place);
export { boxOf };
