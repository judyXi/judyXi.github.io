// 勾選、改份數、加一樣、傳給家人用的純函式。畫面、列印、測試共用這一份。
import { ALL_TABLES, DAYS, TOOL_URL, dayOf, shortDate, type Day, type DayId, type Item, type Table } from "./days";

export const STORAGE_KEY = "baibai:2027:v1";
export const MAX_NAME = 20;
export const MAX_QTY = 99;
export const MAX_OWN = 12;

/** 自己加的一樣 */
export type Own = { id: string; table: string; name: string; qty: number };

export type State = {
  day: DayId;
  /** 每一天上次看到哪一桌 */
  at: Partial<Record<DayId, string>>;
  /** 勾起來的，寫成「桌/品項」，所以兩桌都有飯也不會互相影響 */
  done: string[];
  qty: Record<string, number>;
  /** 我家不擺的 */
  off: string[];
  own: Own[];
  /** 我家有沒有拜這桌，沒動過就照預設 */
  use: Record<string, boolean>;
  /** 收到別人的初一、初五時，對方前幾天擺了幾個。有寫就照這個，不看自己的除夕 */
  got: Record<string, number>;
};

export const EMPTY: State = { day: "eve", at: {}, done: [], qty: {}, off: [], own: [], use: {}, got: {} };

export const keyOf = (table: string, item: string) => `${table}/${item}`;

const TABLES = new Map(ALL_TABLES.map((t) => [t.id, t]));
const ITEMS = new Map(ALL_TABLES.flatMap((t) => t.items.map((i) => [keyOf(t.id, i.id), i] as const)));
const DAY_BY_TABLE = new Map(DAYS.flatMap((d) => d.tables.map((t) => [t.id, d.id] as const)));

// 清單照買菜的順序排，跟桌上的位置無關
const LIST_ORDER = ["meat", "meat5", "rice", "leg", "dish", "bowl", "veg", "noodle", "tangyuan", "soup", "fruit", "nian", "fa", "candy", "turtle", "ginger", "orange", "spring", "flower", "candle", "cane", "tea", "chop", "set"];
const rank = (id: string) => LIST_ORDER.indexOf(id) + 1 || LIST_ORDER.length + 1;

export type Row = Item & {
  /** 桌上同一排的先後 */
  slot: number;
  key: string;
  done: boolean;
  off: boolean;
  mine: boolean;
  changed: boolean;
  /** 要買幾個。不用買的是 0 */
  need: number;
};

export const uses = (s: State, t: Table): boolean => s.use[t.id] ?? !t.optional;

/** 前面那幾桌實際擺了幾個。同一組是同一張供桌的前後兩天，取多的；不同組是不同桌，加起來 */
function have(s: State, key: string): number {
  if (s.got[key] !== undefined) return s.got[key];
  const one = (k: string) => {
    const t = TABLES.get(k.split("/")[0])!;
    return uses(s, t) && !s.off.includes(k) ? amount(s, k) : 0;
  };
  return ITEMS.get(key)!.from!.reduce((n, group) => n + Math.max(...group.map(one)), 0);
}
/** 沒改過的話是幾個 */
function base(s: State, key: string): number {
  const i = ITEMS.get(key)!;
  return i.from && !i.part ? have(s, key) || i.qty : i.qty;
}
const amount = (s: State, key: string): number => s.qty[key] ?? Math.min(MAX_QTY, base(s, key));

/** 這桌的每一樣，套上自己改過的份數；withOff 會連「我家不擺」的一起列出來 */
export function rowsOf(s: State, t: Table, withOff = false): Row[] {
  const done = new Set(s.done);
  const off = new Set(s.off);
  const last = Math.max(...t.items.map((i) => i.row));
  const list = t.items.flatMap((i, slot): Row[] => {
    const key = keyOf(t.id, i.id);
    const qty = amount(s, key);
    const row = { ...i, slot, key, qty, done: done.has(key), off: off.has(key), mine: false, changed: s.qty[key] !== undefined && qty !== base(s, key), need: i.keep ? 0 : qty };
    if (!i.from) return [row];
    const n = have(s, key);
    // 收桌那天：前面沒擺的就不用收
    if (t.clear) return n ? [row] : [];
    // 從別桌端來、前一天留著的：真的有才寫不用買，不夠就寫還要買幾個
    if (n >= qty) return [{ ...row, keep: true, tip: i.keepTip, need: 0 }];
    return [n ? { ...row, tip: `已經有 ${n} ${i.unit}，再買 ${qty - n} ${i.unit}`, need: qty - n } : row];
  });
  const own = s.own.filter((o) => o.table === t.id).map((o, n): Row => {
    const key = keyOf(t.id, o.id);
    return { id: o.id, name: o.name, qty: o.qty, unit: "份", art: "mine", row: last, slot: 100 + n, basis: "most", src: [], key, done: done.has(key), off: false, mine: true, changed: false, need: o.qty };
  });
  list.sort((a, b) => rank(a.id) - rank(b.id));
  return [...list.filter((r) => withOff || !r.off), ...own];
}

export const usedTables = (s: State, d: Day): Table[] => d.tables.filter((t) => uses(s, t));
/** 要準備供品的桌子，初五收桌不算 */
export const setTables = (s: State, d: Day): Table[] => usedTables(s, d).filter((t) => !t.clear);

/** 整天要買的：不含家裡有的、留著的、從別桌端過來的 */
export function toBuy(s: State, d: Day): Row[] {
  return setTables(s, d).flatMap((t) => rowsOf(s, t)).filter((r) => !r.keep);
}

/** 加起來有意義的單位。幾種、幾杯、幾樣加起來沒意思，只寫幾桌都要 */
const COUNTABLE = new Set(["個", "對", "束", "隻", "盤", "副", "碗"]);
/** 同一天好幾桌都要的東西，右邊那句話。只有一桌要就沒有 */
export function daySum(s: State, d: Day): Map<string, string> {
  const by = new Map<string, Row[]>();
  for (const r of toBuy(s, d)) if (!r.mine) by.set(r.id, [...(by.get(r.id) ?? []), r]);
  const out = new Map<string, string>();
  for (const [id, rows] of by) {
    if (rows.length < 2) continue;
    const { unit } = rows[0];
    out.set(id, COUNTABLE.has(unit) && rows.every((r) => r.unit === unit) ? `整天共 ${rows.reduce((n, r) => n + r.need, 0)} ${unit}` : `${rows.length} 桌都要`);
  }
  return out;
}
export const sumFor = (sum: Map<string, string>, r: Row) => (r.keep || r.mine ? undefined : sum.get(r.id));

// ── 改狀態 ────────────────────────────────────────────

const without = (list: string[], v: string) => list.filter((x) => x !== v);

export function toggle(s: State, table: string, item: string, on?: boolean): State {
  const key = keyOf(table, item);
  const has = s.done.includes(key);
  const next = on ?? !has;
  if (next === has) return s;
  const t = TABLES.get(table);
  // 在「有些人家才拜」的那桌動手勾了，就當作我家有拜
  const use = next && t && !uses(s, t) ? { ...s.use, [table]: true } : s.use;
  return { ...s, use, done: next ? [...s.done, key] : without(s.done, key) };
}

export function setQty(s: State, table: string, item: string, qty: number): State {
  const n = Math.min(MAX_QTY, Math.max(1, Math.round(qty) || 1));
  if (s.own.some((o) => o.table === table && o.id === item)) {
    return { ...s, own: s.own.map((o) => (o.table === table && o.id === item ? { ...o, qty: n } : o)) };
  }
  const key = keyOf(table, item);
  if (!ITEMS.has(key)) return s;
  const qtys = { ...s.qty };
  if (n === base(s, key)) delete qtys[key];
  else qtys[key] = n;
  return { ...s, qty: qtys };
}

export function setOff(s: State, table: string, item: string, off: boolean): State {
  const key = keyOf(table, item);
  if (s.own.some((o) => o.table === table && o.id === item)) {
    return off ? { ...s, own: s.own.filter((o) => !(o.table === table && o.id === item)), done: without(s.done, key) } : s;
  }
  return { ...s, off: off ? [...without(s.off, key), key] : without(s.off, key), done: off ? without(s.done, key) : s.done };
}

/** 換行、連續空白、看不見的字元都收掉；太長就截斷，不會把表情符號切成兩半 */
export function cleanName(raw: string): string {
  // 後面那幾個是韓文填充字和點字空格：看起來是空白，程式卻當成字
  const flat = raw.replace(/[\p{Cc}\u115f\u1160\u2800\u3164\uffa0\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!/[^\p{Cf}\p{Mn}\s]/u.test(flat)) return "";
  const parts = typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter("zh-TW").segment(flat)].map((x) => x.segment) : [...flat];
  let out = "";
  for (const p of parts.slice(0, MAX_NAME)) if (out.length + p.length <= 80) out += p;
  return out.trim();
}

export function addOwn(s: State, table: string, raw: string): State {
  const name = cleanName(raw);
  const here = s.own.filter((o) => o.table === table);
  if (!name || !TABLES.has(table) || here.length >= MAX_OWN) return s;
  let n = 1;
  while (here.some((o) => o.id === `own${n}`)) n += 1;
  return { ...s, own: [...s.own, { id: `own${n}`, table, name, qty: 1 }] };
}

/** 這一天的勾全部拿掉，份數和自己加的都留著 */
export function clearChecks(s: State, d: Day): State {
  return { ...s, done: s.done.filter((k) => DAY_BY_TABLE.get(k.split("/")[0]) !== d.id) };
}
const inDay = (d: Day) => (k: string) => DAY_BY_TABLE.get(k.split("/")[0]) === d.id;
const pick = <T,>(o: Record<string, T>, f: (k: string) => boolean): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => f(k)));

/** 這一天全部回到一開始的樣子 */
export function resetDay(s: State, d: Day): State {
  const mine = inDay(d);
  const rest = (k: string) => !mine(k);
  return { ...s, done: s.done.filter(rest), off: s.off.filter(rest), qty: pick(s.qty, rest), own: s.own.filter((o) => rest(o.table)), use: pick(s.use, rest), got: pick(s.got, rest) };
}
const only = (s: State, d: Day) => {
  const mine = inDay(d);
  return { done: s.done.filter(mine), off: s.off.filter(mine), qty: pick(s.qty, mine), own: s.own.filter((o) => mine(o.table)), use: pick(s.use, mine), got: pick(s.got, mine) };
};
type Part = ReturnType<typeof only>;
/** 要傳給別人的那一天。前幾天擺了幾個會影響這天，跟預設不同的就一起帶著 */
function pack(s: State, d: Day): Part {
  const got: State["got"] = {};
  for (const [key, i] of ITEMS) if (i.from && inDay(d)(key) && have(s, key) !== have(EMPTY, key)) got[key] = have(s, key);
  return { ...only(s, d), got };
}
const flat = (p: Part) => JSON.stringify([[...p.done].sort(), [...p.off].sort(), Object.entries(p.qty).sort(), p.own, Object.entries(p.use).sort(), Object.entries(p.got).sort()]);
export const touched = (s: State, d: Day): boolean => flat(only(s, d)) !== flat(only(EMPTY, d));
export const sameDay = (a: State, b: State, d: Day): boolean => flat(pack(a, d)) === flat(pack(b, d));

// ── 讀回存檔、收到的連結 ─────────────────────────────

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, 400) : []);
const okHave = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_QTY * 2;
const okQty = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_QTY;

/** 不管讀到什麼，都整理成能用的樣子；看不懂的就丟掉 */
export function sanitize(raw: unknown): State {
  const d = obj(raw);
  const own: Own[] = [];
  for (const o of arr(d.own).map(obj)) {
    const name = typeof o.name === "string" ? cleanName(o.name) : "";
    const table = String(o.table);
    const id = String(o.id);
    if (!name || !TABLES.has(table) || !/^own\d{1,3}$/.test(id)) continue;
    if (own.some((x) => x.table === table && x.id === id) || own.filter((x) => x.table === table).length >= MAX_OWN) continue;
    own.push({ id, table, name, qty: okQty(o.qty) ? o.qty : 1 });
  }
  const known = new Set([...ITEMS.keys(), ...own.map((o) => keyOf(o.table, o.id))]);
  const keys = (v: unknown, set: Set<string>) => [...new Set(arr(v).filter((k): k is string => typeof k === "string" && set.has(k)))];
  const at: State["at"] = {};
  for (const day of DAYS) {
    const t = obj(d.at)[day.id];
    if (day.tables.some((x) => x.id === t)) at[day.id] = t as string;
  }
  return {
    day: DAYS.some((x) => x.id === d.day) ? (d.day as DayId) : EMPTY.day,
    at,
    done: keys(d.done, known),
    qty: Object.fromEntries(Object.entries(obj(d.qty)).filter(([k, v]) => ITEMS.has(k) && okQty(v))) as Record<string, number>,
    off: keys(d.off, new Set(ITEMS.keys())),
    own,
    use: Object.fromEntries(Object.entries(obj(d.use)).filter(([k, v]) => TABLES.has(k) && typeof v === "boolean")) as Record<string, boolean>,
    got: Object.fromEntries(Object.entries(obj(d.got)).filter(([k, v]) => ITEMS.get(k)?.from && okHave(v))) as Record<string, number>,
  };
}

export function parseSaved(text: string | null): State | null {
  if (!text) return null;
  try {
    const d = JSON.parse(text);
    return d && typeof d === "object" ? sanitize(d) : null;
  } catch {
    return null;
  }
}

const b64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (text: string) => new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

/** 網址 # 後面那一段：哪天、哪桌；有勾過或改過才帶清單 */
export function toHash(s: State, d: Day, table: string): string {
  const here = pack(s, d);
  return `#d=${d.id}&t=${table}${flat(here) === flat(only(EMPTY, d)) ? "" : `&s=${b64(JSON.stringify(here))}`}`;
}
/** 換瀏覽器時用的：六天都帶走 */
export function toHashAll(s: State, d: Day, table: string): string {
  const { done, off, qty, own, use, got } = s;
  return `#d=${d.id}&t=${table}${DAYS.some((x) => touched(s, x)) ? `&all=1&s=${b64(JSON.stringify({ done, off, qty, own, use, got }))}` : ""}`;
}

/** days 是連結裡真的有帶東西的那幾天 */
export type Incoming = { day: DayId; table: string; state: State | null; days: DayId[] };

export function fromHash(hash: string): Incoming | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const day = DAYS.find((d) => d.id === q.get("d"));
  if (!day) return null;
  const table = day.tables.find((t) => t.id === q.get("t"))?.id ?? day.tables[0].id;
  const packed = q.get("s");
  // 每桌都加滿長名字也不到 12 萬字
  if (packed && packed.length < 120_000) {
    try {
      const got = sanitize(JSON.parse(unb64(packed)));
      const days = (q.get("all") ? DAYS : [day]).filter((d) => touched(got, d)).map((d) => d.id);
      if (days.length) return { day: day.id, table, state: { ...got, day: day.id }, days };
    } catch {}
  }
  return { day: day.id, table, state: null, days: [] };
}

/** 收到的那幾天裡，有沒有哪天我自己也改過、而且不一樣 */
export const clashes = (mine: State, got: Incoming): boolean => got.days.some((id) => touched(mine, dayOf(id)) && !sameDay(mine, got.state!, dayOf(id)));

/** 把收到的那幾天放進自己的清單，其他天不動 */
export function adopt(mine: State, got: Incoming): State {
  let s: State = { ...mine, day: got.day, at: { ...mine.at, [got.day]: got.table } };
  for (const id of got.days) {
    const p = only(got.state!, dayOf(id));
    s = resetDay(s, dayOf(id));
    s = { ...s, done: [...s.done, ...p.done], off: [...s.off, ...p.off], qty: { ...s.qty, ...p.qty }, own: [...s.own, ...p.own], use: { ...s.use, ...p.use }, got: { ...s.got, ...p.got } };
    // 對方前幾天擺的跟我不一樣，這天就照對方的，畫面才會跟對方看到的一樣
    for (const [key, i] of ITEMS) if (i.from && inDay(dayOf(id))(key) && have(s, key) !== have(got.state!, key)) s = { ...s, got: { ...s.got, [key]: have(got.state!, key) } };
  }
  return s;
}

// ── 文字版清單 ────────────────────────────────────────

export function headline(s: State, d: Day): string {
  const n = setTables(s, d).length;
  const clear = usedTables(s, d).some((t) => t.clear && rowsOf(s, t).length > 0);
  if (n === 0) return clear ? "收桌，不用買菜" : "這天沒有要拜的";
  return clear ? `收桌，另外準備 ${n} 桌` : `要準備 ${n} 桌`;
}

/** 貼進家族群也看得懂的純文字 */
export function plainText(s: State, d: Day, url = TOOL_URL): string {
  const sum = daySum(s, d);
  const lines = [`${d.name} ${shortDate(d.date)}${headline(s, d)}`];
  for (const t of usedTables(s, d)) {
    lines.push("", `【${t.who}】${t.when.text}`);
    for (const r of rowsOf(s, t)) {
      const all = sumFor(sum, r);
      lines.push(`${r.done ? "✓" : "□"} ${r.name}　${r.qty} ${r.unit}${r.keep ? `（不用買${r.from && r.tip ? `，${r.tip}` : ""}）` : r.need < r.qty ? `（${r.tip}）` : ""}${all ? `（${all}）` : ""}`);
    }
  }
  lines.push("", "家裡長輩說的優先。", `打開可以勾：${url}`);
  return lines.join("\n");
}
