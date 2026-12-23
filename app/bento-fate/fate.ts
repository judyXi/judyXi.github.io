// 把一盒便當唸成一張命盤，還有朋友網址的編碼。純函式。
import { CELLS, GRID, LEVELS, MAX_ITEMS, foods, type Cell, type Item } from "./box";
import { DISHES, DISH_IDS, ELEMENTS, RICES, RICE_IDS, type DishId, type Element_, type RiceId } from "./dishes";
import {
  DISH_LINES, EMPTY_LINES, FEED_LINES, FULL_LINES, LACK_LINES, NONE_LINE, ONLY_LINES, PALACES, PRICE_LINES, RICE_LINES, RICH_LINES, SAME_LINES, SAUCE_LINES, SAW_IDS, SAW_LINES,
  SWAP_FULL, TAME_LINES, TWIN_LINE, type SawId,
} from "./lines";

export const GAME_TITLE = "便當命盤";
export const GAME_URL = "https://judyxi.github.io/bento-fate";

/** 一盒包好的便當。有這些就能把整張命盤重新唸一次，朋友的網址裡就是這些 */
export type Boxed = { rice: RiceId; seed: number; saw: SawId; num: number; items: Item[] };
/** 坐命的是哪一樣菜。沒放菜就是飯 */
export type FateId = DishId | RiceId;
export const FATE_IDS: readonly FateId[] = [...DISH_IDS, ...RICE_IDS];
export const isDish = (id: FateId): id is DishId => id in DISHES;
export const nameOf = (id: FateId) => (isDish(id) ? DISHES[id].name : RICES[id].name);
export const wuOf = (id: FateId): Element_ => (isDish(id) ? DISHES[id].wu[0] : RICES[id].wu);

export type Palace = { cell: Cell; dishes: DishId[]; line: string; sauce: boolean };
export type Fate = {
  id: FateId; name: string; title: string; say: string; line: string;
  /** 命宮裡的另外幾樣 */
  with: DishId[]; sauced: boolean;
  palaces: Palace[];
  wu: Record<Element_, number>;
  /** 「缺木」「火很旺」「五行俱全」 */
  wuTitle: string; wuLine: string;
  saw: string; price: number; priceLine: string;
};

const put = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w)\}/g, (_, k: string) => String(v[k] ?? ""));
const at = <T,>(list: readonly T[], n: number) => list[n % list.length];
/** 份量多的排前面，一樣多就先夾的在前面 */
const stars = (b: Boxed, cell: Cell) => {
  const sum = new Map<DishId, number>();
  foods(b.items).filter((i) => i.cell === cell).forEach((i) => sum.set(i.k, (sum.get(i.k) ?? 0) + i.n));
  return [...sum].sort((p, q) => q[1] - p[1]).map(([k]) => k);
};
const sauced = (b: Boxed, cell: Cell) => b.items.some((i) => i.k === "sauce" && i.cell === cell);

export function countWu(b: Boxed): Record<Element_, number> {
  const n: Record<Element_, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  foods(b.items).forEach((i) => DISHES[i.k].wu.forEach((e) => (n[e] += 1)));
  return n;
}
function readWu(b: Boxed, n: Record<Element_, number>): [string, string] {
  const f = foods(b.items).length;
  if (!f) return ["五行空空", NONE_LINE];
  const lack = ELEMENTS.filter((e) => !n[e]);
  if (!lack.length) return ["五行俱全", at(FULL_LINES, b.seed)];
  const top = [...ELEMENTS].sort((p, q) => n[q] - n[p])[0];
  if (n[top] >= 3 && n[top] / f >= 0.6) return [`${top}很旺`, at(RICH_LINES[top], b.seed)];
  if (lack.length === 4) return [`只有${top}`, at(ONLY_LINES, b.seed)];
  // 每一行都有三句，照號碼輪流，連玩三次就不會重複；缺好幾行的時候也輪流講
  const e = at(lack, Math.floor(b.seed / 3));
  return [`缺${lack.join("、")}`, at(LACK_LINES[e], b.seed)];
}
function readSaw(b: Boxed): string {
  const f = foods(b.items);
  let d = f[0]?.k;
  if (b.saw === "again") {
    const n = new Map<DishId, number>();
    f.forEach((i) => n.set(i.k, (n.get(i.k) ?? 0) + 1));
    d = [...n].sort((p, q) => q[1] - p[1])[0]?.[0];
  } else if (b.saw === "greedy") d = [...f].sort((p, q) => q.n - p.n)[0]?.k;
  const says = SAW_LINES[b.saw];
  return put(typeof says === "string" ? says : at(says, b.num), { n: b.num, d: d ? DISHES[d].name : "" });
}
/** 阿姨的價錢。大致照份量，最後五塊十塊看心情 */
export function priceOf(b: Boxed): number {
  const sum = foods(b.items).reduce((s, i) => s + (DISHES[i.k].big ? 14 + i.n * 5 : 5 + i.n * 2.6), 10);
  return Math.max(10, Math.round((sum + ((b.seed * 7) % 4) * 5 - 5) / 5) * 5);
}

export function read(b: Boxed): Fate {
  const [main, ...rest] = stars(b, "ming") as [DishId | undefined, ...DishId[]];
  const id: FateId = main ?? b.rice;
  const wu = countWu(b);
  const [wuTitle, wuLine] = readWu(b, wu);
  const price = priceOf(b);
  return {
    id, name: nameOf(id), title: `${nameOf(id)}坐命`,
    say: isDish(id) ? DISH_LINES[id].say : RICE_LINES[id].say,
    line: isDish(id) ? DISH_LINES[id].ming : RICE_LINES[id].ming,
    with: rest, sauced: sauced(b, "ming"),
    palaces: CELLS.filter((c): c is Exclude<Cell, "ming"> => c !== "ming").map((cell, i) => {
      const dishes = stars(b, cell);
      return { cell, dishes, sauce: sauced(b, cell), line: dishes.length ? DISH_LINES[dishes[0]][cell] : at(EMPTY_LINES[cell], b.seed + i) };
    }),
    wu, wuTitle, wuLine, saw: readSaw(b), price, priceLine: put(at(PRICE_LINES, b.seed), { p: price }),
  };
}
/** 「滷蛋、海帶同宮」「空宮」 */
export const starsOf = (p: Palace) => (p.dishes.length ? p.dishes.map((d) => DISHES[d].name).join("、") + (p.dishes.length > 1 ? "同宮" : "") : "空宮");
export const palaceOf = (c: Cell) => PALACES[c];
export const sauceLine = (c: Cell) => SAUCE_LINES[c];

// ── 併桌 ─────────────────────────────────────────────
/** 木生火、火生土、土生金、金生水、水生木 */
const FEEDS: Record<Element_, Element_> = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
/** 木剋土、土剋水、水剋火、火剋金、金剋木 */
const TAMES: Record<Element_, Element_> = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
export type Pair = { title: string; line: string; swap: string };
/** me 和 pal 併桌。合不合都是好笑的事，不說兩個人會怎樣 */
export function pairUp(me: Boxed, pal: Boxed): Pair {
  const [m, p] = [read(me), read(pal)];
  const [a, b] = [wuOf(m.id), wuOf(p.id)];
  const swap = swapOf(me, pal);
  if (m.id === p.id) return { title: "同一個命", line: put(TWIN_LINE, { d: m.name }), swap };
  if (a === b) return { title: `兩個都屬${a}`, line: SAME_LINES[a], swap };
  if (FEEDS[a] === b) return { title: `${a}生${b}`, line: put(FEED_LINES[a], { a: "你", b: "朋友" }), swap };
  if (FEEDS[b] === a) return { title: `${b}生${a}`, line: put(FEED_LINES[b], { a: "朋友", b: "你" }), swap };
  if (TAMES[a] === b) return { title: `${a}剋${b}`, line: put(TAME_LINES[a], { a: "你", b: "朋友" }), swap };
  return { title: `${b}剋${a}`, line: put(TAME_LINES[b], { a: "朋友", b: "你" }), swap };
}
/** 誰有對方缺的那一行，就分一口 */
function swapOf(me: Boxed, pal: Boxed): string {
  const [m, p] = [countWu(me), countWu(pal)];
  const has = (b: Boxed, e: Element_) => foods(b.items).find((i) => DISHES[i.k].wu.includes(e));
  const give = ELEMENTS.find((e) => !p[e] && m[e]);
  const take = ELEMENTS.find((e) => !m[e] && p[e]);
  const g = give && has(me, give);
  const t = take && has(pal, take);
  if (g && t) return `朋友缺${give}，你有${DISHES[g.k].name}；你缺${take}，朋友有${DISHES[t.k].name}。換一口剛好。`;
  if (g) return `朋友缺${give}，你剛好有${DISHES[g.k].name}。分一口過去。`;
  if (t) return `你缺${take}，朋友剛好有${DISHES[t.k].name}。去要一口。`;
  if (ELEMENTS.every((e) => m[e])) return SWAP_FULL;
  return "兩個人缺的都一樣，再去夾一樣回來分。";
}

// ── 朋友的網址 ────────────────────────────────────────
// 1、檢查碼兩個字、飯、號碼、看到什麼、數字，後面每四個字一樣菜。全部用 0-9a-z。
// 數字超過 35 的時候，進位記在「飯」那一格。
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const FOODS = [...DISH_IDS, "sauce"] as const;
const HEAD = 4;
function checkOf(body: string): string {
  let h = 17;
  for (const ch of body) h = (h * 31 + DIGITS.indexOf(ch) + 1) % 1296;
  return DIGITS[Math.floor(h / 36)] + DIGITS[h % 36];
}
export function encode(b: Boxed): string {
  const body = [
    RICE_IDS.indexOf(b.rice) + RICE_IDS.length * Math.floor(b.num / DIGITS.length), b.seed, SAW_IDS.indexOf(b.saw), b.num % DIGITS.length,
    ...b.items.flatMap((i) => [FOODS.indexOf(i.k), CELLS.indexOf(i.cell) * LEVELS + i.n - 1, i.x, i.y]),
  ].map((n) => DIGITS[n]).join("");
  return `1${checkOf(body)}${body}`;
}
/** 讀不懂就回 null。有些 App 會在網址後面多黏一個標點、中間斷行，去掉再讀 */
export function decode(code: string | null | undefined): Boxed | null {
  const s = (code ?? "").replace(/\s+/g, "").replace(/[^0-9a-zA-Z]+$/, "").toLowerCase();
  if (!/^1[0-9a-z]+$/.test(s)) return null;
  const body = s.slice(3);
  if (body.length < HEAD || (body.length - HEAD) % 4 || checkOf(body) !== s.slice(1, 3)) return null;
  const n = [...body].map((ch) => DIGITS.indexOf(ch));
  const rice = RICE_IDS[n[0] % RICE_IDS.length];
  const saw = SAW_IDS[n[2]];
  const items: Item[] = [];
  for (let i = HEAD; i < n.length; i += 4) {
    const k = FOODS[n[i]];
    const cell = CELLS[Math.floor(n[i + 1] / LEVELS)];
    if (!k || !cell || n[i + 2] > GRID || n[i + 3] > GRID) return null;
    items.push({ k, cell, n: (n[i + 1] % LEVELS) + 1, x: n[i + 2], y: n[i + 3] });
  }
  if (!rice || !saw || items.length > MAX_ITEMS || (saw === "none") !== !foods(items).length) return null;
  return { rice, seed: n[1], saw, num: n[3] + DIGITS.length * Math.floor(n[0] / RICE_IDS.length), items };
}
export const SEEDS = DIGITS.length;
