// 「憑記憶畫台灣」的規則和計分。
// 沒有畫面也沒有計時器：給它一筆畫，回傳分數、像什麼、哪些縣市沒畫到，所以測試可以直接算。
// 分數永遠從網址裡的那串代碼算出來，朋友打開連結看到的數字才會跟你一樣。
import { COAST, COUNTY_SHAPES, ISLAND_SHAPES } from "./map-data";
import {
  along, around, boxOf, cut, dist, gap, hull, inside, knots, lengthOf, massOf, move, overlap, plainArea, simplify, slice, toRing, type Cut, type Place, type Ring,
} from "./shape";

export const GAME_TITLE = "憑記憶畫台灣";
export const GAME_URL = "https://judyxi.github.io/draw-taiwan";
/** 地圖的 1 單位是幾公里 */
export const KM = 0.0443;
/** 分數最高到這裡。手畫不可能真的 100 */
const TOP = 99.9;

// ── 一筆畫變成代碼 ───────────────────────────────────────

/** 圖形的長邊切成這麼多格 */
const GRID = 250;
const HALF = 31;
const MAX_POINTS = 130;
const MIN_POINTS = 5;
const ABC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";

/** 面積至少要有長邊平方的這個比例，不然只是一條線 */
const THIN = 0.014;
/** 畫的東西太小就不算，要至少有螢幕短邊的這個比例 */
export const MIN_SIDE = 0.3;
export type Stroke = readonly number[];
/** 夠不夠大 */
export function bigEnough(s: Stroke, shortSide: number): boolean {
  if (s.length < 12) return false;
  const b = boxOf(s);
  const long = Math.max(b.x1 - b.x0, b.y1 - b.y0);
  if (long < shortSide * MIN_SIDE) return false;
  const area = cut([s], Math.max(0.5, (b.y1 - b.y0) / 80)).area;
  return area > Math.max((shortSide * MIN_SIDE) ** 2 * 0.12, long ** 2 * THIN);
}

/** 格子有三種粗細。一般的畫用 1，線繞來繞去很長的才用 2 和 4，網址才放得下 */
const COARSE = [1, 2, 4] as const;
/** 收成一格一格的整數，順便算出怎麼從格子放回原本的位置 */
export function pack(s: Stroke): { ring: number[]; place: Place } {
  const b = boxOf(s);
  const k = Math.max(b.x1 - b.x0, b.y1 - b.y0) / GRID || 1;
  const fine = s.map((v, i) => (v - (i % 2 ? b.y0 : b.x0)) / k);
  const place = { k, x: b.x0, y: b.y0 };
  for (const g of COARSE) {
    for (let far = 0.8 * g; far < 5 * g; far *= 1.35) {
      const ring = split(simplify(fine, far).map((v) => Math.round(v / g)));
      if (ring.length / 2 <= MAX_POINTS) return { ring: ring.map((v) => v * g), place };
    }
  }
  // 真的太亂，就留下最前面放得進去的那一段
  const g = COARSE[2];
  return { ring: split(simplify(fine, 5 * g).map((v) => Math.round(v / g))).slice(0, MAX_POINTS * 2).map((v) => v * g), place };
}
/** 這一筆能不能當成一座島。太小、只有一條線、圍不出地方，都不行 */
export function toIsland(s: Stroke, shortSide: number): { ring: number[]; place: Place } | null {
  if (!bigEnough(s, shortSide)) return null;
  const p = pack(s);
  return decode(encode({ ring: p.ring, guess: null })) && p;
}
/** 太長的線段中間補點，每一步都不超過 HALF 格 */
function split(r: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < r.length; i += 2) {
    const [ax, ay, bx, by] = [r[i], r[i + 1], r[(i + 2) % r.length], r[(i + 3) % r.length]];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / HALF));
    for (let k = 0; k < n; k++) {
      const [x, y] = [Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n)];
      if (out.length && out[out.length - 2] === x && out[out.length - 1] === y) continue;
      out.push(x, y);
    }
  }
  while (out.length > 2 && out[0] === out[out.length - 2] && out[1] === out[out.length - 1]) out.length -= 2;
  return out;
}

export type IslandId = (typeof ISLANDS)[number]["n"];
/** 旗子的位置幾單位一格。一格大約 440 公尺 */
const PIN = 10;
/** 點的那個島在哪裡。座標是台灣地圖上的位置，每 PIN 單位一格 */
export type Guess = { island: number; x: number; y: number };
export type Drawing = { ring: readonly number[]; guess: Guess | null };
const two = (v: number) => ABC[v >> 6] + ABC[v & 63];
/** 旗子最遠放到哪裡。蘭嶼在 11144，很寬的電腦螢幕點到最左邊大約是 −20000，都要放得下 */
const FAR = 2047 * PIN;
/** 兩個字的檢查碼。網址被截斷或改到一個字，就不會冒出一張朋友沒畫過的圖 */
const check = (s: string) => {
  let n = 7;
  for (const ch of s) n = (n * 67 + ABC.indexOf(ch) + 1) % 4093;
  return two(n);
};

/** 代碼：格子粗細 1 到 3、檢查碼、哪個島（沒答是 -）、點在哪裡，後面兩個字一步，沿著海岸走一圈 */
export function encode(d: Drawing): string {
  const g = d.guess;
  const at = d.ring.every((v) => v % 4 === 0) ? 2 : d.ring.every((v) => v % 2 === 0) ? 1 : 0;
  const step = COARSE[at];
  let s = g ? ABC[g.island] + two(Math.round(g.x / PIN) + 2048) + two(Math.round(g.y / PIN) + 2048) : "-";
  for (let i = 2; i < d.ring.length; i += 2) s += ABC[(d.ring[i] - d.ring[i - 2]) / step + 32] + ABC[(d.ring[i + 1] - d.ring[i - 1]) / step + 32];
  return `${at + 1}${check(at + 1 + s)}${s}`;
}
export function decode(text: string | null | undefined): Drawing | null {
  // 貼網址的時候，後面常常黏到句號或空白
  const code = text?.replace(/[^\w-]+$/, "");
  if (!code || code.length > 10 + MAX_POINTS * 2 || !/^[1-3][\w-]{2}(-|[0-6][\w-]{4})([\w-]{2})+$/.test(code)) return null;
  if (check(code[0] + code.slice(3)) !== code.slice(1, 3)) return null;
  const n = (i: number) => ABC.indexOf(code[i]);
  let guess: Guess | null = null;
  let i = 4;
  if (code[3] !== "-") {
    guess = { island: n(3), x: (n(4) * 64 + n(5) - 2048) * PIN, y: (n(6) * 64 + n(7) - 2048) * PIN };
    i = 8;
  }
  const step = COARSE[n(0) - 1];
  const ring = [0, 0];
  for (; i < code.length; i += 2) {
    const [dx, dy] = [n(i) - 32, n(i + 1) - 32];
    if (Math.abs(dx) > HALF || Math.abs(dy) > HALF || (!dx && !dy)) return null;
    ring.push(ring[ring.length - 2] + dx * step, ring[ring.length - 1] + dy * step);
  }
  if (ring.length / 2 < MIN_POINTS) return null;
  const b = boxOf(ring);
  const long = Math.max(b.x1 - b.x0, b.y1 - b.y0);
  // 要真的圍得出一塊地，不然後面沒辦法算
  if (long < GRID * 0.8 || long > GRID * 1.05 || cut([ring], 2).area < GRID * GRID * THIN * 0.7) return null;
  return { ring, guess };
}
/** 點的地方太外面，拉回放得下的範圍 */
export const clampGuess = (g: Guess): Guess => ({
  island: g.island,
  x: Math.round(Math.max(-FAR, Math.min(FAR, g.x)) / PIN) * PIN,
  y: Math.round(Math.max(-FAR, Math.min(FAR, g.y)) / PIN) * PIN,
});

// ── 疊到真的台灣上面 ─────────────────────────────────────

/** 第一次用到才算，算過就記著 */
function lazy<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= make());
}
const ROUGH = 110;
const FINE = 24;
const roughReal = lazy(() => cut([COAST], ROUGH));
const real = lazy(() => cut([COAST], FINE));
const realMass = lazy(() => massOf(real()));
const counties = lazy(() => COUNTY_SHAPES.map((c) => cut(c.r, FINE)));
const coastDots = lazy(() => along(COAST, 260));

const iou = (a: Cut, b: Cut) => {
  const c = overlap(a, b);
  return c / (a.area + b.area - c);
};
/** 找出疊得最多的位置和大小。只移動和縮放，不旋轉：歪掉也是記憶的一部分 */
export function fit(ring: Ring): { place: Place; same: number } {
  const target = roughReal();
  const mass = massOf(cut([ring], 2));
  const m = realMass();
  const k0 = Math.sqrt(m.area / mass.area);
  // 用重心當中心縮放，三個數字比較不會互相拉扯
  const put = (k: number, x: number, y: number): Place => ({ k, x: x - mass.x * k, y: y - mass.y * k });
  const score = (v: number[]) => iou(cut([move(ring, put(k0 * v[0], v[1], v[2]))], ROUGH), target);
  let best = [1, m.x, m.y];
  let top = score(best);
  for (let step = 1; step > 0.012; step *= 0.55) {
    for (let again = true, n = 0; again && n < 6; n++) {
      again = false;
      for (const [i, d] of [[0, 0.16], [0, -0.16], [1, 700], [1, -700], [2, 700], [2, -700]] as const) {
        const v = [...best];
        v[i] += d * step;
        if (v[0] < 0.45 || v[0] > 1.8) continue;
        const s = score(v);
        if (s > top + 1e-6) [best, top, again] = [v, s, true];
      }
    }
  }
  return { place: put(k0 * best[0], best[1], best[2]), same: top };
}

export type ShapeId =
  | "taiwan" | "sweetpotato" | "roast" | "papaya" | "banana" | "eggplant" | "tempura" | "cutlet" | "ball" | "tofu" | "zongzi" | "durian" | "yarn" | "flip" | "lying";
export const SHAPE_IDS: readonly ShapeId[] = [
  "taiwan", "sweetpotato", "roast", "papaya", "banana", "eggplant", "tempura", "cutlet", "ball", "tofu", "zongzi", "durian", "yarn", "flip", "lying",
];

/** 一塊地的長軸朝哪邊：tall、lean 是兩倍角的餘弦和正弦。mid、off 是胖瘦，圓形的 off 接近 0 */
type Axis = { tall: number; lean: number; mid: number; off: number };
function axisOf(c: Cut): Axis {
  const m = massOf(c);
  let [xx, yy, xy] = [0, 0, 0];
  c.rows.forEach((s, i) => {
    const y = (i + c.from + 0.5) * c.step - m.y;
    for (let j = 0; j < s.length; j += 2) {
      const [l, r] = [s[j] - m.x, s[j + 1] - m.x];
      xx += (r * r * r - l * l * l) / 3;
      yy += (r - l) * y * y;
      xy += ((r * r - l * l) / 2) * y;
    }
  });
  const off = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
  return { tall: (xx - yy) / 2 / (off || 1), lean: xy / (off || 1), mid: (xx + yy) / 2, off };
}
const realAxis = lazy(() => axisOf(real()));
/** 要轉多少才會跟真的台灣站得一樣斜：餘弦和正弦，最多轉 90 度 */
function tiltOf(ring: Ring): { cos: number; sin: number } {
  const [a, b] = [axisOf(cut([ring], 2)), realAxis()];
  const cos2 = a.tall * b.tall + a.lean * b.lean;
  const sin2 = a.tall * b.lean - a.lean * b.tall;
  const cos = Math.sqrt(Math.max(0, (1 + cos2) / 2));
  return { cos, sin: cos > 1e-6 ? sin2 / (2 * cos) : 1 };
}
const spin = (r: Ring, cos: number, sin: number) => r.map((v, i) => (i % 2 ? r[i - 1] * sin + v * cos : v * cos - r[i + 1] * sin));

export type Look = { long: number; fill: number; box: number; round: number; bumpy: number; low: number; wide: number; knots: number };
/** 只看長相，不管像不像台灣 */
export function lookOf(ring: Ring): Look {
  const c = cut([ring], 1);
  const { mid, off } = axisOf(c);
  const b = boxOf(ring);
  let lower = 0;
  c.rows.forEach((s, i) => {
    if (i + c.from + 0.5 > (b.y0 + b.y1) / 2) lower += lengthOf(s);
  });
  const h = hull(ring);
  const [w, t] = [b.x1 - b.x0, b.y1 - b.y0];
  const edge = around(h);
  return {
    long: Math.sqrt((mid - off) / (mid + off)),
    fill: c.area / plainArea(h),
    box: c.area / (w * t),
    round: (4 * Math.PI * c.area) / (edge * edge),
    bumpy: around(ring) / edge,
    low: lower / c.area,
    wide: w / t,
    knots: knots(ring),
  };
}

export type County = { n: string; dry: number };
export type Report = {
  score: number;
  shape: ShapeId;
  /** 上下顛倒還是左右顛倒，沒有就是 null */
  flip: "mirror" | "over" | null;
  place: Place;
  /** 海岸線平均差幾公里 */
  off: number;
  /** 整座島歪了幾度。沒歪，或扶正也沒比較像，就是 0 */
  tilt: number;
  /** 線疊來疊去，分數打了折 */
  messy: boolean;
  /** 多填的海、少掉的陸地（平方公里） */
  extra: number;
  lost: number;
  counties: County[];
  guess: { island: number; x: number; y: number; km: number } | null;
};

/** 差得越遠分數掉得越慢，畫得爛也看得出進步 */
const marks = (off: number) => TOP * Math.exp(-((off / 21) ** 1.35));
/** 歪掉的台灣還是台灣：扶正再比一次，歪多少就加算幾公里。歪 20 度大約加 10 公里，躺平加 36 公里 */
const lean = (sin: number) => 28 * sin + 8 * sin * sin;
/** 線的長度最多是外圈的這麼多倍，再多就是在亂塗，越亂分數越低。亂塗的線到處都是，光看離海岸多遠會太高分 */
const TIDY = 2;
/** 兩邊海岸線平均差幾公里 */
const apart = (mine: Ring) => ((gap(along(mine, 260), COAST) + gap(coastDots(), mine)) / 2) * KM;

const cache = new Map<string, Report>();
export function judge(d: Drawing): Report {
  // 從網址讀回來的，起點一定是 0。剛畫完的也先歸零再算，玩家和朋友看到的分數才會一模一樣
  const [x, y] = d.ring;
  const r = judgeRing(d.ring.map((v, i) => v - (i % 2 ? y : x)));
  const { k } = r.place;
  const g = d.guess;
  return {
    ...r,
    place: { k, x: r.place.x - x * k, y: r.place.y - y * k },
    guess: g && { ...g, km: Math.round(kmTo(g.island, g.x, g.y)) },
  };
}
/** 形狀的部分比較花時間，同一張畫只算一次。ring 的起點要先歸零 */
function judgeRing(ring: Ring): Report {
  const key = ring.join();
  const old = cache.get(key);
  if (old) return old;
  const { place, same } = fit(ring);
  const mine = move(ring, place);
  const c = cut([mine], FINE);
  const both = overlap(c, real());
  const off = apart(mine);
  const look = lookOf(ring);
  const messy = look.bumpy > TIDY;
  // 歪掉的，扶正再比一次。歪不到 4 度的不用
  let [worth, tilt, upright] = [off, 0, 0];
  const t = tiltOf(ring);
  const sin = Math.abs(t.sin);
  if (!messy && sin > 0.07 && lean(sin) < off) {
    const up = spin(ring, t.cos, t.sin);
    const f = fit(up);
    const v = apart(move(up, f.place)) + lean(sin);
    upright = f.same;
    if (v < off) [worth, tilt] = [v, Math.round((Math.atan2(sin, t.cos) * 180) / Math.PI)];
  }
  const score = Math.round(marks(worth) * (messy ? TIDY / look.bumpy : 1) * 10) / 10;

  let flip: Report["flip"] = null;
  if (score < 74 && !messy) {
    // 只是歪掉的不算翻面：翻過來要比扶正還像
    let top = Math.max(same + 0.075, upright - 0.02);
    for (const [id, turn] of [["mirror", (x: number, y: number) => [-x, y]], ["over", (x: number, y: number) => [x, -y]], ["over", (x: number, y: number) => [-x, -y]]] as const) {
      const r: number[] = [];
      for (let i = 0; i < ring.length; i += 2) r.push(...turn(ring[i], ring[i + 1]));
      const s = fit(r).same;
      if (s > top && s > 0.74) [flip, top] = [id, s];
    }
  }

  const out: Report = {
    score,
    shape: shapeOf(look, score, flip),
    flip,
    place,
    off: Math.round(off * 10) / 10,
    tilt,
    messy,
    extra: Math.round((c.area - both) * KM * KM),
    lost: Math.round((real().area - both) * KM * KM),
    counties: counties().map((k, i) => ({ n: COUNTY_SHAPES[i].n, dry: Math.min(1, Math.max(0, overlap(k, c) / k.area)) })),
    guess: null,
  };
  if (cache.size > 40) cache.clear();
  cache.set(key, out);
  return out;
}

export function shapeOf(l: Look, score: number, flip: Report["flip"]): ShapeId {
  if (score >= 84) return "taiwan";
  // 手抖也會打幾個小結，線真的繞很多才算毛線球
  if (l.knots >= 4 && l.bumpy > TIDY) return "yarn";
  if (l.wide > 1.2 && l.long < 0.8) return "lying";
  if (l.bumpy > 1.22 && l.fill > 0.62) return "durian";
  if (flip) return "flip";
  if (l.long < 0.24) return "tempura";
  if (l.fill < 0.8 && l.long < 0.5) return "banana";
  if (l.long < 0.36) return "eggplant";
  if (l.box > 0.88) return "tofu";
  if (l.box < 0.62 && l.low > 0.62 && l.long > 0.45) return "zongzi";
  if (l.long > 0.72) return l.round > 0.9 && l.fill > 0.93 ? "ball" : "cutlet";
  if (l.low > 0.57) return "papaya";
  if (l.long > 0.56) return "roast";
  return "sweetpotato";
}

// ── 離島 ─────────────────────────────────────────────────

/** 大概在本島的哪一邊，提示用 */
export const ISLANDS = [
  { n: "澎湖" }, { n: "金門" }, { n: "馬祖" }, { n: "綠島" }, { n: "蘭嶼" }, { n: "小琉球" }, { n: "龜山島" },
] as const;
/** 差不到這麼遠就算找到，蓋一個章 */
export const FOUND_KM = 30;
/** 量距離用的島。金門只算大金門和小金門，不算半路上的烏坵 */
const targets = lazy(() => ISLAND_SHAPES.map((s) => (s.n === "金門" ? s.r.slice(0, 2) : s.r)));
export function kmTo(island: number, x: number, y: number): number {
  const rings = targets()[island];
  if (inside(rings, x, y)) return 0;
  return Math.min(...rings.map((r) => toRing(r, x, y))) * KM;
}
/** 島的中心，畫連線和名字用 */
export const islandAt = ISLAND_SHAPES.map((_, i) => {
  const rings = i === 1 ? ISLAND_SHAPES[i].r.slice(0, 2) : ISLAND_SHAPES[i].r;
  const big = [...rings].sort((a, b) => plainArea(b) - plainArea(a))[0];
  const b = boxOf(big);
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
});
/** 下一題問哪個島：還沒蓋章的先問，不會連續問同一個 */
export function nextIsland(found: readonly number[], last: number | null, roll: number): number {
  const all = ISLANDS.map((_, i) => i).filter((i) => i !== last);
  const rest = all.filter((i) => !found.includes(i));
  const pool = rest.length ? rest : all;
  return pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))];
}

// ── 說明用的小算式 ────────────────────────────────────────

/** 一半以上沒畫到，就算在海裡 */
export const wetOf = (r: Report) => r.counties.filter((c) => c.dry < 0.5).map((c) => c.n);
export { boxOf, dist, move, slice };
