// 算請假：給幾天假，挑哪幾天請、能連休多久。全部是純計算，不碰畫面。
import { EDGE, FIRST, LAST, holidaysIn, isOff, isWorkday, iso, range, realDay, type Day } from "./calendar";

/** 勞基法的特休最多 30 天，再多就不算了 */
export const MAX_LEAVE = 30;

export type Style = "long" | "trip" | "many";
/** 一段連休：頭尾都含，leaves 是中間要請的上班日 */
export type Break = { start: Day; end: Day; leaves: Day[] };
export const lengthOf = (b: Break): number => b.end - b.start + 1;

export const STYLES: { id: Style; name: string; hint: string; min: number }[] = [
  { id: "long", name: "一次躺最久", hint: "假全部用在同一段", min: 1 },
  { id: "trip", name: "每次 9 天以上", hint: "夠出國一趟", min: 9 },
  { id: "many", name: "多躺幾次", hint: "每次至少連休 4 天", min: 4 },
];

const minOf = (style: Style) => STYLES.find((s) => s.id === style)!.min;

/** 建議的請假日一定在明天以後，今天和過去的不建議 */
const canTake = (d: Day, today: Day) => isWorkday(d) && d > today;

/** 請了這些天之後，每一段連休。只回傳有用到請假的那幾段 */
export function breaksFrom(leaves: Iterable<Day>): Break[] {
  const set = new Set([...leaves].filter(isWorkday));
  const rest = (d: Day) => set.has(d) || (d <= EDGE && isOff(d));
  const out: Break[] = [];
  for (const d of [...set].sort((a, b) => a - b)) {
    if (out.length && d <= out[out.length - 1].end) continue;
    let start = d;
    let end = d;
    while (rest(start - 1)) start -= 1;
    while (rest(end + 1)) end += 1;
    out.push({ start, end, leaves: range(start, end).filter((x) => set.has(x)) });
  }
  return out;
}

/** 一段都不請假時，本來就連著放的日子（週末也算） */
function offRuns(): { start: Day; end: Day }[] {
  const out: { start: Day; end: Day }[] = [];
  for (let d = FIRST; d <= EDGE; d += 1) {
    if (!isOff(d)) continue;
    let end = d;
    while (end + 1 <= EDGE && isOff(end + 1)) end += 1;
    out.push({ start: d, end });
    d = end;
  }
  return out;
}
const RUNS = offRuns();

/** 一種請法。neat：頭尾都是本來就放的日子，中間補滿 */
type Window = Break & { neat: boolean };
/** 分段排的時候可以挑的請法，每一種都要碰到國定假日、連休至少 min 天 */
function windows(min: number, max: number, today: Day): Window[] {
  const out: Window[] = [];
  const add = (start: Day, end: Day, leaves: Day[], neat: boolean) => {
    if (leaves.length && leaves.length <= max && end - start + 1 >= min && leaves.every((d) => canTake(d, today)) && holidaysIn(start, end).length) out.push({ start, end, leaves, neat });
  };
  RUNS.forEach((run, i) => {
    // 把兩段本來就放的日子中間補滿，例如 9/27 請一天，接起週末和教師節
    const leaves: Day[] = [];
    for (let j = i + 1; j < RUNS.length && leaves.length <= max; j += 1) {
      leaves.push(...range(RUNS[j - 1].end + 1, RUNS[j].start - 1));
      add(run.start, RUNS[j].end, [...leaves], true);
    }
    // 連假前面或後面多請幾天，剛好湊到 min 天，例如 2/3 請一天，接著春節 7 天
    const more = Math.max(1, min - (run.end - run.start + 1));
    if (!isOff(run.start - more - 1)) add(run.start - more, run.end, range(run.start - more, run.start - 1), false);
    if (!isOff(run.end + more + 1)) add(run.start, run.end + more, range(run.end + 1, run.end + more), false);
  });
  return out;
}

/** 假全部用在同一段：最長能連休多久。一樣長的請法也一起給，早的在前 */
export function longest(n: number, today: Day): Break[] {
  let best: Break[] = [];
  let top = 0;
  for (let start = FIRST; start <= EDGE; start += 1) {
    // 只從「前一天要上班」的日子開始算，才是完整的一段
    if (start > FIRST && isOff(start - 1)) continue;
    const leaves: Day[] = [];
    let end = start - 1;
    while (end < EDGE) {
      const next = end + 1;
      if (!isOff(next)) {
        if (leaves.length === n || !canTake(next, today)) break;
        leaves.push(next);
      }
      end = next;
    }
    const found = { start, end, leaves };
    if (!leaves.length || lengthOf(found) < top) continue;
    if (lengthOf(found) > top) best = [];
    top = lengthOf(found);
    best.push(found);
  }
  return best;
}

type Pick = { count: number; days: number; used: number; neat: number; w?: Window; rest?: Pick };
const NONE: Pick = { count: 0, days: 0, used: 0, neat: 0 };
/** 分成好幾段：在 n 天以內挑出最好的組合 */
export function spread(style: "trip" | "many", n: number, today: Day): Break[] {
  const starts = new Map<Day, Window[]>();
  for (const w of windows(minOf(style), n, today)) starts.set(w.start, [...(starts.get(w.start) ?? []), w]);
  // 多躺幾次先比次數。再來比「多賺幾天」（躺的天數扣掉請的），一樣多才比總天數，假就不會花在一天只換一天的地方
  const score = (p: Pick) => [style === "many" ? p.count : 0, p.days - p.used, p.days, p.count, p.neat];
  const beats = (a: Pick, b: Pick) => {
    const [x, y] = [score(a), score(b)];
    const i = x.findIndex((v, k) => v !== y[k]);
    return i < 0 || x[i] > y[i]; // 全部一樣就選早一點的
  };
  // best[d][k]：只看 d 這天以後、最多請 k 天時的最好組合
  const best: Pick[][] = [];
  for (let d = EDGE + 2; d >= FIRST; d -= 1) {
    const at = d - FIRST;
    best[at] = Array.from({ length: n + 1 }, (_, k) => {
      let pick = best[at + 1]?.[k] ?? NONE;
      for (const w of starts.get(d) ?? []) {
        const used = w.leaves.length;
        if (used > k) continue;
        // 兩段中間至少隔一天上班，不然就是同一段
        const rest = best[w.end + 2 - FIRST]?.[k - used] ?? NONE;
        const next = { count: rest.count + 1, days: rest.days + lengthOf(w), used: rest.used + used, neat: rest.neat + Number(w.neat), w, rest };
        if (beats(next, pick)) pick = next;
      }
      return pick;
    });
  }
  const out: Break[] = [];
  for (let p: Pick | undefined = best[0][n]; p?.w; p = p.rest) out.push({ start: p.w.start, end: p.w.end, leaves: p.w.leaves });
  return out;
}

export type Plan = { breaks: Break[]; leaves: Day[]; used: number; left: number; same: Break[] };
export function makePlan(style: Style, n: number, today: Day): Plan {
  let breaks: Break[] = [];
  let same: Break[] = [];
  if (n > 0) {
    if (style === "long") [breaks, same] = ((all) => [all.slice(0, 1), all.slice(1)])(longest(n, today));
    else breaks = spread(style, n, today);
  }
  const leaves = breaks.flatMap((b) => b.leaves);
  return { breaks, same, leaves, used: leaves.length, left: n - leaves.length };
}

/** 這種排法最少要請幾天才排得出來。整年都過完了就是 null */
export function fewest(style: "trip" | "many", today: Day): number | null {
  const all = windows(minOf(style), MAX_LEAVE, today);
  return all.length ? Math.min(...all.map((w) => w.leaves.length)) : null;
}

// ── 網址 ───────────────────────────────────────────────
// ?n=5&m=trip，自己排的再加 &d=0211,0212。網址是別人傳來的，每一格都要檢查。

export type Mode = Style | "mine";
export type State = { n: number; mode: Mode; mine: Day[] };
export const DEFAULT_STATE: State = { n: 5, mode: "long", mine: [] };
const MODES: Mode[] = ["long", "trip", "many", "mine"];

export const clampLeave = (n: number): number => (Number.isFinite(n) ? Math.min(MAX_LEAVE, Math.max(0, Math.floor(n))) : 0);

export function toQuery(s: State): string {
  const q = new URLSearchParams({ n: String(s.n), m: s.mode });
  const text = q.toString();
  return s.mode === "mine" && s.mine.length ? `${text}&d=${s.mine.map((d) => iso(d).slice(5).replace("-", "")).join(",")}` : text;
}

export function fromQuery(search: string): State | null {
  const q = new URLSearchParams(search);
  if (!q.has("n") && !q.has("m") && !q.has("d")) return null;
  const n = q.get("n");
  const mode = MODES.find((m) => m === q.get("m")) ?? DEFAULT_STATE.mode;
  return {
    n: n !== null && /^\d{1,3}$/.test(n) ? clampLeave(Number(n)) : DEFAULT_STATE.n,
    mode,
    mine: mode === "mine" ? parseDays((q.get("d") ?? "").slice(0, 2000).split(",")) : [],
  };
}

function parseDays(list: unknown[]): Day[] {
  const days = list
    .filter((x): x is string => typeof x === "string" && /^\d{4}$/.test(x))
    .map((x) => realDay(`2027-${x.slice(0, 2)}-${x.slice(2)}`))
    .filter((d): d is Day => d !== null && d >= FIRST && d <= LAST && isWorkday(d));
  return [...new Set(days)].sort((a, b) => a - b);
}

export const STORAGE_KEY = "long-weekend:v1";
export const toSaved = (s: State): string => JSON.stringify({ n: s.n, m: s.mode, d: s.mine.map((x) => iso(x).slice(5).replace("-", "")) });
export function fromSaved(text: string | null): State | null {
  try {
    const x = JSON.parse(text ?? "null") as { n?: unknown; m?: unknown; d?: unknown } | null;
    if (!x || typeof x !== "object") return null;
    return {
      n: typeof x.n === "number" ? clampLeave(x.n) : DEFAULT_STATE.n,
      mode: MODES.find((m) => m === x.m) ?? DEFAULT_STATE.mode,
      mine: Array.isArray(x.d) ? parseDays(x.d) : [],
    };
  } catch {
    return null;
  }
}

// ── 填「還能請幾天」 ───────────────────────────────────
const HAN = "零一二三四五六七八九十";
/** 「五」「十五」「二十三」這種也看得懂 */
function fromHan(t: string): number | null {
  const m = t.replace(/兩/g, "二").match(/^([一二三四五六七八九])?(十)?([一二三四五六七八九])?$/);
  if (!t || !m || (!m[2] && m[1] && m[3])) return t === "零" ? 0 : null;
  const [, a, ten, b] = m;
  const digit = (x?: string) => (x ? HAN.indexOf(x) : 0);
  return ten ? (a ? digit(a) : 1) * 10 + digit(b) : digit(a ?? b);
}
/** 什麼都可能打進來：全形數字、「5天」、負數、小數、表情符號 */
export function readLeave(text: string): { n: number | null; note: string } {
  const t = text
    .replace(/[０-９．－]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[天日\s]/g, "")
    .slice(0, 40);
  if (!t) return { n: null, note: "" };
  const m = t.match(/-?\d+(\.\d+)?/);
  const raw = m ? Number(m[0]) : fromHan(t);
  if (raw === null) return { n: null, note: "填數字就好，例如 5" };
  if (raw < 0) return { n: 0, note: "先當作 0 天" };
  if (raw > MAX_LEAVE) return { n: MAX_LEAVE, note: `先算到 ${MAX_LEAVE} 天，勞基法的特休最多就這麼多` };
  if (raw % 1) return { n: Math.floor(raw), note: `半天先不算，用 ${Math.floor(raw)} 天排` };
  return { n: raw, note: "" };
}
