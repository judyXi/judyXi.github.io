// 便當盒和夾菜的規則。全部是純函式，不碰畫面，測試可以直接跑。
import { DISHES, DISH_IDS, ELEMENTS, KNOWN, KNOWN_MIN, MENU_SIZE, type DishId, type RiceId } from "./dishes";
import { SAW_LINES, type SawId } from "./lines";

export const CELLS = ["guan", "jiao", "qian", "fu", "ming"] as const;
export type Cell = (typeof CELLS)[number];
type Rect = { x: number; y: number; w: number; h: number };
/** 便當盒的大小。畫面和結果卡都照這個比例放大 */
export const BOX = { w: 360, h: 240 } as const;
/** 上面四格配菜，下面一大格飯，跟真的自助餐便當一樣 */
export const RECTS: Record<Cell, Rect> = {
  guan: { x: 12, y: 12, w: 79, h: 96 },
  jiao: { x: 97.7, y: 12, w: 79, h: 96 },
  qian: { x: 183.3, y: 12, w: 79, h: 96 },
  fu: { x: 269, y: 12, w: 79, h: 96 },
  ming: { x: 12, y: 114, w: 336, h: 114 },
};

export type Food = DishId | "sauce";
/** x、y 是在那一格裡的位置，0～35；n 是第幾級份量，1～5。都是整數，才能原封不動放進網址 */
export type Item = { k: Food; cell: Cell; x: number; y: number; n: number };
export const GRID = 35;
export const LEVELS = 5;
/** 便當最多放幾樣，滷汁也算 */
export const MAX_ITEMS = 10;

/** 按住多久多一級 */
export const LEVEL_MS = 250;
/** 夾到最大把還不放，再多久會掉。長輩看到變大把以後，要一秒多才會動，所以留兩秒 */
export const SPILL_MS = 2000;
export const TIME_MS = 60_000;
/** 每隔這麼久，後面多一個人排隊 */
export const QUEUE_MS = 12_000;
/** 最後幾秒 */
export const HURRY_MS = 5_000;

/** 一把有多寬（便當盒的單位）。飯那一格大，放上去也大一點 */
export function widthOf(k: Food, cell: Cell, n: number): number {
  const size = k === "sauce" ? 1.1 : (DISHES[k].size ?? 1);
  return (cell === "ming" ? 64 + n * 12.5 : 43 + n * 8) * size;
}
/** 圖的寬高比，抓個大概，用來把菜留在格子裡 */
const TALL = 0.66;
/** 上面四格的底下留給宮名，菜不會被名字擋住 */
const roomOf = (c: Cell) => (c === "ming" ? RECTS[c].h : RECTS[c].h - 17);
/** 這樣菜的正中間在便當盒的哪裡。會往格子裡推一點，不會掉出盒子 */
export function spot(i: Item): { x: number; y: number; w: number } {
  const r = RECTS[i.cell];
  const w = widthOf(i.k, i.cell, i.n);
  const room = (size: number, half: number, k: number) => {
    const edge = Math.min(half * 0.8, size / 2);
    return edge + ((size - edge * 2) * k) / GRID;
  };
  return { x: r.x + room(r.w, w / 2, i.x), y: r.y + room(roomOf(i.cell), (w * TALL) / 2, i.y), w };
}
/** 手放開的地方是哪一格。放在格線上算最近的那格，離便當盒太遠就不算 */
export function cellAt(x: number, y: number, slack = 22): Cell | null {
  let best: Cell | null = null;
  let near = slack;
  for (const c of CELLS) {
    const r = RECTS[c];
    const d = Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
    if (d < near) [best, near] = [c, d];
  }
  return best;
}
/** 便當盒上的一個點，換成格子裡的 0～35。跟 spot 剛好相反，所以菜會停在手放開的地方 */
export function place(k: Food, cell: Cell, n: number, x: number, y: number): Item {
  const r = RECTS[cell];
  const w = widthOf(k, cell, n);
  const back = (at: number, size: number, half: number) => {
    const edge = Math.min(half * 0.8, size / 2);
    const len = size - edge * 2;
    return len <= 0 ? Math.round(GRID / 2) : Math.round((Math.max(0, Math.min(1, (at - edge) / len))) * GRID);
  };
  return { k, cell, n, x: back(x - r.x, r.w, w / 2), y: back(y - r.y, roomOf(cell), (w * TALL) / 2) };
}

// ── 菜單 ─────────────────────────────────────────────
export type Rnd = () => number;
/** 固定的假亂數，同一個號碼抽出來都一樣 */
export function seeded(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(list: readonly T[], rnd: Rnd): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** 五行都要有，主菜至少一樣，才不會怎麼夾都缺同一行 */
export const isFair = (menu: readonly DishId[]) => ELEMENTS.every((e) => menu.some((d) => DISHES[d].wu[0] === e)) && menu.some((d) => DISHES[d].big);

/**
 * 一次發三天的菜單，24 樣剛好分成三份。連玩三次，菜完全不會重複，坐命的也就不會重複。
 * recent 是最近兩次坐命的，由舊到新：跨到下一輪的時候也要隔開。
 * prev 是上一次那八樣，新的第一天不賣，才不會剛看過的話又出現。
 * known 是第一天至少要有幾樣大家熟的。
 */
export function dealMenus(rnd: Rnd, recent: readonly DishId[] = [], pool: readonly DishId[] = DISH_IDS, prev: readonly DishId[] = [], known = 0): DishId[][] {
  const days = Math.floor(pool.length / MENU_SIZE);
  const newest = recent[recent.length - 1];
  const older = recent[recent.length - 2];
  // 某一行（或主菜）沒看過的只剩剛坐過命的那幾樣：上次那一行的准一樣再賣，不然怎麼抽都會坐到同一個命
  const needs: ((d: DishId) => boolean)[] = [...ELEMENTS.map((e) => (d: DishId) => DISHES[d].wu[0] === e), (d) => !!DISHES[d].big];
  const again = needs.filter((yes) => !pool.some((d) => yes(d) && !prev.includes(d) && !recent.includes(d))).map((yes) => shuffle(prev.filter((d) => yes(d) && !recent.includes(d)), rnd)[0]);
  const old = prev.filter((d) => !again.includes(d));
  let spare: DishId[][] | null = null;
  for (let i = 0; i < 3000; i++) {
    const other = shuffle(pool.filter((d) => !old.includes(d)), rnd);
    const all = [...other.slice(0, MENU_SIZE), ...shuffle([...other.slice(MENU_SIZE), ...pool.filter((d) => old.includes(d))], rnd)];
    const menus = Array.from({ length: days }, (_, d) => all.slice(d * MENU_SIZE, (d + 1) * MENU_SIZE));
    if (!menus.every(isFair) || menus[0].filter((d) => KNOWN.includes(d)).length < known) continue;
    spare ??= menus;
    if (menus.slice(0, 2).some((m) => newest && m.includes(newest)) || (older && menus[0].includes(older))) continue;
    return menus;
  }
  return spare ?? Array.from({ length: days }, (_, d) => pool.slice(d * MENU_SIZE, (d + 1) * MENU_SIZE));
}
/** 第一次來：每個人看到的八樣都不一樣，裡面有幾樣熟的。從朋友的網址來的，就不給朋友坐命的那一樣，兩個人才不會抽到一樣的命 */
export const firstMenus = (rnd: Rnd, friend: DishId | null): DishId[][] => dealMenus(rnd, friend ? [friend] : [], DISH_IDS, [], KNOWN_MIN);

// ── 夾菜 ─────────────────────────────────────────────
export type Cue = "grab" | "more" | "spill" | "back" | "soft" | "crisp" | "wet" | "pour" | "queue" | "tick" | "full" | "lid" | "jam" | "look" | "price" | "done";
export type Phase = "play" | "look" | "lid" | "price" | "done";
export type Run = {
  id: number; seed: number; menu: DishId[]; rice: RiceId; items: Item[];
  /** 夾在手上的 */
  held: { k: Food; n: number; ms: number; spilt?: boolean } | null;
  /** 開始到現在，暫停不算 */
  t: number;
  phase: Phase;
  /** 這個階段過了多久 */
  since: number;
  /** 夾第一樣的時間 */
  first: number | null;
  spills: number; backs: number;
  /** 時間到，阿姨幫忙蓋的 */
  forced: boolean;
  /** 最後幾秒才放進去 */
  late: boolean;
  /** 按下蓋子的時間 */
  end: number;
  cues: Cue[];
};
export function newRun(id: number, seed: number, menu: DishId[], rice: RiceId): Run {
  return { id, seed, menu, rice, items: [], held: null, t: 0, phase: "play", since: 0, first: null, spills: 0, backs: 0, forced: false, late: false, end: 0, cues: [] };
}
export const isFull = (g: Run) => g.items.length >= MAX_ITEMS;
export const foods = (items: readonly Item[]) => items.filter((i): i is Item & { k: DishId } => i.k !== "sauce");
/** 排在後面的有幾個 */
export const queueOf = (t: number) => Math.min(4, Math.floor(t / QUEUE_MS));
/** 滿到蓋不起來：份量加起來太多 */
export const isStuffed = (items: readonly Item[]) => foods(items).reduce((s, i) => s + i.n, 0) >= 24;

export function grab(g: Run, k: Food): boolean {
  if (g.phase !== "play" || g.held) return false;
  if (isFull(g)) {
    g.cues.push("full");
    return false;
  }
  g.held = { k, n: 1, ms: 0 };
  g.first ??= g.t;
  g.cues.push("grab");
  return true;
}
/** 手上的再多夾一點。按住會自己變多，用點的就點一下多一級 */
export function more(g: Run) {
  const h = g.held;
  if (!h) return;
  if (h.n >= LEVELS) return spill(g);
  h.n += 1;
  h.ms = 0;
  g.cues.push("more");
}
function spill(g: Run) {
  // 便當還空著就不會掉：第一口一定要放得進去
  if (!g.held || !foods(g.items).length) return;
  g.held.spilt = true;
  g.held.n = 2;
  g.held.ms = 0;
  g.spills += 1;
  g.cues.push("spill");
}
/** 放進便當。x、y 是便當盒上的位置 */
export function drop(g: Run, cell: Cell, x: number, y: number): Item | null {
  const h = g.held;
  if (!h || g.phase !== "play") return null;
  const item = place(h.k, cell, h.n, x, y);
  g.items = [...g.items, item];
  g.held = null;
  if (h.k !== "sauce" && g.t > TIME_MS - HURRY_MS) g.late = true;
  g.cues.push(h.k === "sauce" ? "pour" : DISHES[h.k].feel);
  return item;
}
/** 沒有放進便當，放回去了 */
export function putBack(g: Run) {
  if (!g.held) return;
  if (g.held.k !== "sauce") g.backs += 1;
  g.held = null;
  g.cues.push("back");
}
/** 沒說要放哪一格的時候：命宮先，再來是最空的那一格 */
export function nextCell(items: readonly Item[]): Cell {
  const n = (c: Cell) => foods(items).filter((i) => i.cell === c).length;
  if (!n("ming")) return "ming";
  return CELLS.filter((c) => c !== "ming").reduce((a, c) => (n(c) < n(a) ? c : a));
}
/** 手上這一把直接放進某一格的正中間 */
export function dropIn(g: Run, cell: Cell) {
  const r = RECTS[cell];
  return drop(g, cell, r.x + r.w / 2, r.y + r.h / 2);
}
/** 蓋起來 */
export function close(g: Run, forced = false) {
  if (g.phase !== "play") return;
  // 手上那一把也算你的
  if (g.held && !isFull(g)) dropIn(g, nextCell(g.items));
  g.held = null;
  g.forced = forced;
  g.end = g.t;
  go(g, "look");
}

const LONG: Record<Exclude<Phase, "play" | "done">, number> = { look: 1500, lid: 900, price: 1250 };
/** 蓋不起來的那次，多壓兩下 */
const JAM_MS = 1100;
export const lengthOf = (g: Run) => (g.phase === "play" || g.phase === "done" ? 0 : LONG[g.phase] + (g.phase === "lid" && isStuffed(g.items) ? JAM_MS : 0));
const AFTER = { look: "lid", lid: "price", price: "done" } as const;
function go(g: Run, phase: Phase) {
  g.phase = phase;
  g.since = 0;
  if (phase === "lid") g.cues.push(isStuffed(g.items) ? "jam" : "lid");
  else if (phase !== "play") g.cues.push(phase);
}
/** 想快一點：點一下就跳下一段 */
export function skip(g: Run) {
  if (g.phase !== "play" && g.phase !== "done" && g.since > 260) go(g, AFTER[g.phase]);
}

export function step(g: Run, ms: number) {
  if (g.phase === "done") return;
  g.since += ms;
  if (g.phase !== "play") {
    if (g.since >= lengthOf(g)) go(g, AFTER[g.phase]);
    return;
  }
  const was = g.t;
  g.t = Math.min(TIME_MS, g.t + ms);
  if (queueOf(g.t) > queueOf(was)) g.cues.push("queue");
  const left = (t: number) => Math.ceil((TIME_MS - t) / 1000);
  if (left(g.t) !== left(was) && left(g.t) <= HURRY_MS / 1000 && left(g.t) > 0) g.cues.push("tick");
  if (g.t >= TIME_MS) close(g, true);
}
/** 手指還按著，份量一直長 */
export function hold(g: Run, ms: number) {
  const h = g.held;
  if (!h || g.phase !== "play") return;
  h.ms += ms;
  if (h.n < LEVELS) {
    if (h.ms >= LEVEL_MS) more(g);
  } else if (h.ms >= SPILL_MS && !h.spilt) spill(g); // 按著不放，只掉一次
}

// ── 阿姨看到了什麼 ───────────────────────────────────
/**
 * 照特別的程度排，最近講過的先跳過。每一句都是真的有做的事，最後四句是誰都會做的。
 * 有好幾種說法的，抽到第幾種就記在 num，朋友打開網址看到的才是同一句。
 */
export function sawOf(g: Run, recent: readonly SawId[] = [], rnd: Rnd = Math.random): { saw: SawId; num: number } {
  const f = foods(g.items);
  const sec = (ms: number) => Math.max(1, Math.round(ms / 1000));
  const count = new Map<DishId, number>();
  f.forEach((i) => count.set(i.k, (count.get(i.k) ?? 0) + 1));
  const most = Math.max(0, ...count.values());
  const cells = new Set(f.map((i) => i.cell)).size;
  const sauce = g.items.filter((i) => i.k === "sauce" && i.cell === "ming").reduce((s, i) => s + i.n, 0);
  if (!f.length) return { saw: "none", num: sec(g.end) };
  const all: [SawId, boolean, number?][] = [
    ["again", most >= 3, most],
    ["spill", g.spills >= 1, Math.min(99, g.spills)],
    ["stuffed", isStuffed(g.items)],
    ["onecell", f.length >= 3 && cells === 1],
    ["back", g.backs >= 2, Math.min(99, g.backs)],
    ["closed", g.forced],
    ["late", g.late],
    ["slow", (g.first ?? 0) >= 7000, sec(g.first ?? 0)],
    ["quick", f.length >= 3 && g.end <= 12_000, sec(g.end)],
    ["sauce", sauce >= 5],
    ["many", count.size >= 7, count.size],
    ["few", f.length <= 2, count.size],
    ["again", most === 2, most],
    ["tiny", f.length >= 3 && f.every((i) => i.n <= 2)],
    ["neat", f.length === CELLS.length && cells === CELLS.length],
    ["greedy", f.some((i) => i.n === LEVELS)],
    ["green", DISHES[f[0].k].wu[0] === "木"],
    ["meat", !!DISHES[f[0].k].big],
  ];
  const real = all.filter(([, yes]) => yes);
  const fresh = real.find(([id]) => !recent.includes(id));
  if (fresh) {
    const [saw, , num = 0] = fresh;
    const says = SAW_LINES[saw];
    return { saw, num: typeof says === "string" ? num : Math.floor(rnd() * says.length) };
  }
  const anyone: SawId[] = ["peek", "price", "check", "polite"];
  return { saw: anyone.find((id) => !recent.includes(id)) ?? anyone[g.seed % 4], num: 0 };
}
