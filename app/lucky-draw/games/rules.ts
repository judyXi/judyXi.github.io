// 三個暖場遊戲的規則。純函式，和抽獎的資料完全分開存，玩遊戲不會動到抽獎進度。
import { fairInt } from "../party";
import { tidy } from "../roster";
import { ALL_WORDS, DECKS, PHRASES, PUZZLES, type DeckId } from "./bank";

type Pick = (n: number) => number;
const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const int = (x: unknown, lo: number, hi: number, other: number) => (num(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : other);
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);

// ── 終極密碼 ───────────────────────────────────────────
export const TOPS = [50, 100, 500, 1000] as const;
export type Password = {
  top: number;
  secret: number;
  /** 還可能是密碼的範圍，頭尾都能喊 */
  low: number;
  high: number;
  calls: number[];
  done: boolean;
  /** 一桌一桌輪著喊，畫面上會寫輪到誰 */
  turns: boolean;
};
export const newPassword = (top: number, turns = false, pick: Pick = fairInt): Password => ({ top, secret: pick(top) + 1, low: 1, high: top, calls: [], done: false, turns });
export type CallResult = "hit" | "high" | "low" | "out" | "over";
/** 喊一個數字。out 是超出範圍，不算數 */
export function call(g: Password, n: number): { game: Password; result: CallResult } {
  if (g.done) return { game: g, result: "over" };
  if (!Number.isInteger(n) || n < g.low || n > g.high) return { game: g, result: "out" };
  const calls = [...g.calls, n];
  if (n === g.secret) return { game: { ...g, calls, low: n, high: n, done: true }, result: "hit" };
  return n > g.secret ? { game: { ...g, calls, high: n - 1 }, result: "high" } : { game: { ...g, calls, low: n + 1 }, result: "low" };
}

// ── 比手畫腳 ───────────────────────────────────────────
export const SECONDS = [45, 60, 90] as const;
export type Charades = {
  seconds: number;
  decks: DeckId[];
  /** 今天出過的，不再出 */
  used: string[];
  round: { word: string; left: number; right: string[]; skipped: string[]; over: boolean } | null;
};
export const freshCharades = (): Charades => ({ seconds: 60, decks: DECKS.map((d) => d.id), used: [], round: null });
function takeWord(c: Charades, pick: Pick): { word: string; used: string[] } {
  const mine = ALL_WORDS.filter((w) => c.decks.includes(w.deck)).map((w) => w.word);
  let left = mine.filter((w) => !c.used.includes(w));
  let used = c.used;
  if (!left.length) {
    // 這幾類都出完了，從頭再來，但不要馬上又出同一張
    const last = c.used[c.used.length - 1];
    used = c.used.filter((w) => !mine.includes(w));
    left = mine.filter((w) => w !== last);
  }
  const word = left[pick(left.length)];
  return { word, used: [...used, word] };
}
export function startRound(c: Charades, pick: Pick = fairInt): Charades {
  const { word, used } = takeWord(c, pick);
  return { ...c, used, round: { word, left: c.seconds * 1000, right: [], skipped: [], over: false } };
}
export function answer(c: Charades, right: boolean, left: number, pick: Pick = fairInt): Charades {
  const r = c.round;
  if (!r || r.over) return c;
  const { word, used } = takeWord(c, pick);
  return { ...c, used, round: { ...r, word, left, right: right ? [...r.right, r.word] : r.right, skipped: right ? r.skipped : [...r.skipped, r.word] } };
}
export const endRound = (c: Charades): Charades => (c.round && !c.round.over ? { ...c, round: { ...c.round, left: 0, over: true } } : c);

// ── 桌次搶答計分 ───────────────────────────────────────
export const MAX_TABLES = 40;
export type Table = { name: string; score: number };
export type Quiz = {
  used: string[];
  puzzleId: string;
  /** 答案開了沒 */
  open: boolean;
  /** 搶到的那桌 */
  first: number | null;
  /** 這題答錯過的桌 */
  wrong: number[];
};

// ── 致詞賓果 ───────────────────────────────────────────
/** 4×4。每支手機各抽各的一張 */
export type Bingo = { cells: string[]; hits: boolean[] };
export const BINGO_LINES: number[][] = [
  ...[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => r * 4 + c)),
  ...[0, 1, 2, 3].map((c) => [0, 1, 2, 3].map((r) => r * 4 + c)),
  [0, 5, 10, 15],
  [3, 6, 9, 12],
];
export function newBingo(pick: Pick = fairInt): Bingo {
  const left = PHRASES.slice();
  return { cells: Array.from({ length: 16 }, () => left.splice(pick(left.length), 1)[0]), hits: Array(16).fill(false) };
}
export const tapBingo = (b: Bingo, i: number): Bingo => (i in b.cells ? { ...b, hits: b.hits.map((h, k) => (k === i ? !h : h)) } : b);
export const bingoLines = (b: Bingo) => BINGO_LINES.filter((l) => l.every((i) => b.hits[i]));

export type Games = {
  v: 1;
  tables: Table[];
  /** 最近加減過的分數，給「復原」用 */
  undo: { table: number; by: number }[];
  password: Password | null;
  charades: Charades;
  quiz: Quiz;
  bingo: Bingo;
};
export const makeTables = (n: number): Table[] => Array.from({ length: n }, (_, i) => ({ name: `第 ${i + 1} 桌`, score: 0 }));
const freshQuiz = (pick: Pick = fairInt): Quiz => {
  const id = PUZZLES[pick(PUZZLES.length)].id;
  return { used: [id], puzzleId: id, open: false, first: null, wrong: [] };
};
export const freshGames = (pick: Pick = fairInt): Games => ({ v: 1, tables: makeTables(6), undo: [], password: null, charades: freshCharades(), quiz: freshQuiz(pick), bingo: newBingo(pick) });

export function setTableCount(g: Games, n: number): Games {
  const count = int(n, 1, MAX_TABLES, g.tables.length);
  if (count === g.tables.length) return g;
  const more = makeTables(count).slice(g.tables.length);
  const near = g.quiz.first !== null && g.quiz.first >= count ? null : g.quiz.first;
  return { ...g, tables: [...g.tables.slice(0, count), ...more], undo: g.undo.filter((u) => u.table < count), quiz: { ...g.quiz, first: near, wrong: g.quiz.wrong.filter((i) => i < count) } };
}
export function renameTable(g: Games, i: number, name: string): Games {
  return { ...g, tables: g.tables.map((t, k) => (k === i ? { ...t, name: name.slice(0, 20) } : t)) };
}
export function addScore(g: Games, i: number, by: number): Games {
  const t = g.tables[i];
  if (!t || !by) return g;
  const score = Math.max(0, Math.min(9999, t.score + by));
  if (score === t.score) return g;
  return { ...g, tables: g.tables.map((x, k) => (k === i ? { ...x, score } : x)), undo: [...g.undo.slice(-29), { table: i, by: score - t.score }] };
}
export function undoScore(g: Games): Games {
  const last = g.undo[g.undo.length - 1];
  if (!last) return g;
  return { ...g, undo: g.undo.slice(0, -1), tables: g.tables.map((t, i) => (i === last.table ? { ...t, score: Math.max(0, t.score - last.by) } : t)) };
}
export const clearScores = (g: Games): Games => ({ ...g, undo: [], tables: g.tables.map((t) => ({ ...t, score: 0 })) });
/** 領先的桌，同分都算。大家都是 0 分就沒有 */
export function leaders(g: Games): number[] {
  const top = Math.max(...g.tables.map((t) => t.score));
  return top > 0 ? g.tables.flatMap((t, i) => (t.score === top ? [i] : [])) : [];
}

export function nextPuzzle(g: Games, pick: Pick = fairInt): Games {
  let used = g.quiz.used;
  let left = PUZZLES.filter((x) => !used.includes(x.id));
  if (!left.length) {
    left = PUZZLES.filter((x) => x.id !== g.quiz.puzzleId);
    used = [];
  }
  const id = left[pick(left.length)].id;
  return { ...g, quiz: { used: [...used, id], puzzleId: id, open: false, first: null, wrong: [] } };
}
export function buzz(g: Games, i: number): Games {
  const q = g.quiz;
  if (q.open || q.first !== null || q.wrong.includes(i) || !g.tables[i]) return g;
  return { ...g, quiz: { ...q, first: i } };
}
/** 判搶到的那桌對不對。答對加一分並開答案；答錯這題就不能再搶，換別桌 */
export function judge(g: Games, right: boolean): Games {
  const i = g.quiz.first;
  if (i === null || g.quiz.open) return g;
  if (right) return { ...addScore(g, i, 1), quiz: { ...g.quiz, open: true } };
  return { ...g, quiz: { ...g.quiz, first: null, wrong: [...g.quiz.wrong, i] } };
}
export const openAnswer = (g: Games): Games => (g.quiz.open ? g : { ...g, quiz: { ...g.quiz, first: null, open: true } });

/** 從瀏覽器讀回來的東西，壞掉的部分用新的補上 */
export function readGames(d: unknown): Games {
  const fresh = freshGames();
  const g = d as Partial<Games> | null;
  if (!g || typeof g !== "object" || g.v !== 1) return fresh;
  const tables = Array.isArray(g.tables) ? g.tables.filter((t) => t && typeof t.name === "string" && num(t.score)).slice(0, MAX_TABLES).map((t) => ({ name: tidy(t.name).slice(0, 20), score: int(t.score, 0, 9999, 0) })) : [];
  const w = g.password;
  const password =
    w && [w.top, w.secret, w.low, w.high].every(Number.isInteger) && w.low >= 1 && w.low <= w.secret && w.secret <= w.high && w.high <= w.top && Array.isArray(w.calls) && w.calls.every(num)
      ? { top: w.top, secret: w.secret, low: w.low, high: w.high, calls: w.calls, done: w.done === true, turns: w.turns === true }
      : null;
  const c = g.charades;
  const known = new Set(ALL_WORDS.map((x) => x.word));
  const decks = strs(c?.decks).filter((x): x is DeckId => DECKS.some((k) => k.id === x));
  const r = c?.round;
  const charades: Charades = c
    ? {
        seconds: int(c.seconds, 10, 300, 60),
        decks: decks.length ? decks : fresh.charades.decks,
        used: strs(c.used).filter((x) => known.has(x)),
        round: r && known.has(r.word) && num(r.left) ? { word: r.word, left: Math.max(0, r.left), right: strs(r.right), skipped: strs(r.skipped), over: r.over === true } : null,
      }
    : fresh.charades;
  const q = g.quiz;
  const quiz: Quiz =
    q && PUZZLES.some((x) => x.id === q.puzzleId)
      ? {
          used: strs(q.used),
          puzzleId: q.puzzleId,
          open: q.open === true,
          first: num(q.first) && tables[q.first] ? q.first : null,
          wrong: Array.isArray(q.wrong) ? q.wrong.filter((i) => num(i) && !!tables[i]) : [],
        }
      : fresh.quiz;
  const b = g.bingo;
  const cells = strs(b?.cells).filter((x) => PHRASES.includes(x));
  const bingo = b && cells.length === 16 && new Set(cells).size === 16 && Array.isArray(b.hits) && b.hits.length === 16 ? { cells, hits: b.hits.map((x) => x === true) } : fresh.bingo;
  return { v: 1, tables: tables.length ? tables : fresh.tables, undo: Array.isArray(g.undo) ? g.undo.filter((u) => u && num(u.table) && num(u.by) && !!tables[u.table]) : [], password, charades, quiz, bingo };
}
