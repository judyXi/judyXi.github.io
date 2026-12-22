// 「你的 2026 中了幾格？」的規則：連線怎麼算、年度回顧怎麼湊、網址怎麼存。
// 這裡不碰畫面，scripts/bingo.test.mjs 直接測這一份。
import { ALMOST_SAYS, DECKS, DECK_IDS, OFF_SAYS, OWN_SAYS, type DeckId, type Cell, type LineTalk, type Title } from "./decks";
import { cleanText } from "./text";

export const GAME_TITLE = "你的 2026 中了幾格？";
export const GAME_PATH = "/bingo";
export const GAME_URL = "https://judyxi.github.io/bingo";

export const SIDE = 5;
export const CELLS = SIDE * SIDE;
export const FULL = 2 ** CELLS - 1;

/** 十二條線，每條五格。順序跟 decks.ts 的 lines 一樣：橫五、直五、↘、↙ */
export const LINE_CELLS: number[][] = [
  ...Array.from({ length: SIDE }, (_, r) => Array.from({ length: SIDE }, (_, c) => r * SIDE + c)),
  ...Array.from({ length: SIDE }, (_, c) => Array.from({ length: SIDE }, (_, r) => r * SIDE + c)),
  Array.from({ length: SIDE }, (_, i) => i * SIDE + i),
  Array.from({ length: SIDE }, (_, i) => i * SIDE + (SIDE - 1 - i)),
];
const LINE_MASKS = LINE_CELLS.map((cells) => cells.reduce((m, i) => m | (1 << i), 0));

export const has = (marks: number, i: number) => (marks & (1 << i)) !== 0;
export const countOf = (marks: number) => {
  let n = 0;
  for (let i = 0; i < CELLS; i++) if (has(marks, i)) n++;
  return n;
};
export const linesOf = (marks: number) => LINE_MASKS.flatMap((m, i) => ((marks & m) === m ? [i] : []));

/** 使用者自己改過的格子：第幾格 → 新的字 */
export type Edits = Record<number, string>;
export type Card = { marks: number; edits: Edits };
export const emptyCard = (): Card => ({ marks: 0, edits: {} });

export type CellFace = {
  /** 現成的格子用 | 分好行；自己寫的沒有分行 */
  text: string;
  own: boolean;
};
/** 現成的格子，用沒有分行的字來查。從別套借來的格子，分行、貓講的話、宜忌都要跟著過來 */
const READY = new Map<string, Cell>(DECK_IDS.flatMap((d) => DECKS[d].cells).filter((c) => c.text).map((c) => [c.text.replaceAll("|", ""), c]));
export const READY_TEXTS = [...READY.keys()];
const cellOf = (deck: DeckId, edits: Edits, i: number): Cell | undefined => (edits[i] === undefined ? DECKS[deck].cells[i] : READY.get(edits[i]));

export function faceOf(deck: DeckId, edits: Edits, i: number): CellFace {
  const c = cellOf(deck, edits, i);
  return c ? { text: c.text, own: false } : { text: edits[i], own: true };
}
/** 唸出來、寫進替代文字時用 */
export const plain = (f: CellFace) => (f.own ? f.text : f.text.replaceAll("|", ""));
export const textOf = (deck: DeckId, edits: Edits, i: number) => plain(faceOf(deck, edits, i));

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const from = <T,>(list: readonly T[], seed: string): T => list[hash(seed) % list.length];

/** 蓋下某一格時，貓說什麼 */
export const sayOf = (deck: DeckId, edits: Edits, i: number) => cellOf(deck, edits, i)?.say ?? from(OWN_SAYS, edits[i]);

/** 某一條線的名字和評語。五格裡有兩格以上被改過，就不硬套原本的名字 */
export function lineTalk(deck: DeckId, edits: Edits, line: number): LineTalk {
  const changed = LINE_CELLS[line].filter((i) => edits[i] !== undefined).length;
  return (changed >= 2 ? DECKS.mine : DECKS[deck]).lines[line];
}

/** 還差哪一格就連線。沒有就 null。空白格不能蓋，不算 */
export function almost(deck: DeckId, card: Card): number | null {
  for (const cells of LINE_CELLS) {
    const left = cells.filter((i) => !has(card.marks, i));
    if (left.length === 1 && faceOf(deck, card.edits, left[0]).text) return left[0];
  }
  return null;
}

// ── 蓋章和收回 ─────────────────────────────────────────

export type Talk = {
  /** 每次都不一樣，畫面靠它重播動畫 */
  id: number;
  kind: "hello" | "stamp" | "off" | "line" | "full" | "note";
  /** 這一下連起來的線的名字 */
  names: string[];
  say: string;
  cell: number | null;
  /** 這一下新連起來的線 */
  fresh: number[];
};

/** 點一格：沒蓋就蓋，蓋了就收回。回傳新的卡片，和貓要說的話 */
export function press(deck: DeckId, card: Card, i: number, id: number): { card: Card; talk: Talk } {
  if (!faceOf(deck, card.edits, i).text) return { card, talk: { id, kind: "note", names: [], say: "這格還沒有字，先寫一件今年的小事。", cell: i, fresh: [] } };
  const marks = (card.marks ^ (1 << i)) >>> 0;
  const next = { ...card, marks };
  if (!has(marks, i)) return { card: next, talk: { id, kind: "off", names: [], say: from(OFF_SAYS, `${i}-${id}`), cell: i, fresh: [] } };
  const before = new Set(linesOf(card.marks));
  const fresh = linesOf(marks).filter((l) => !before.has(l));
  if (marks === FULL) return { card: next, talk: { id, kind: "full", names: ["全滿"], say: DECKS[deck].titles[6].say, cell: i, fresh } };
  if (fresh.length) {
    const star = starLine(fresh);
    return { card: next, talk: { id, kind: "line", names: fresh.map((l) => lineTalk(deck, card.edits, l).name), say: lineTalk(deck, card.edits, star).say, cell: i, fresh } };
  }
  const near = almost(deck, next);
  const wasNear = almost(deck, card);
  const say = sayOf(deck, card.edits, i) + (near !== null && wasNear === null ? from(ALMOST_SAYS, `${i}-${id}`) : "");
  return { card: next, talk: { id, kind: "stamp", names: [], say, cell: i, fresh: [] } };
}

// ── 年度回顧 ───────────────────────────────────────────

/** 好幾條線的時候，先講哪一條：斜的最難得，再來直的，最後橫的 */
const FAME = [11, 10, 9, 5, 6, 7, 8, 3, 2, 1, 4, 0];
export const starLine = (lines: readonly number[]) => FAME.find((l) => lines.includes(l)) ?? lines[0];

/** 每一套裡最想拿出來講的格子，越前面越優先 */
const BEST: Record<DeckId, number[]> = {
  work: [12, 9, 6, 16, 24, 4, 11, 19, 1, 7, 18, 23, 8, 2, 22, 20, 17, 13, 14, 15, 0, 5, 3, 10, 21],
  cat: [7, 2, 24, 5, 0, 12, 17, 16, 21, 23, 3, 10, 19, 14, 11, 6, 9, 1, 22, 18, 13, 20, 4, 8, 15],
  taiwan: [12, 22, 9, 18, 2, 24, 17, 14, 3, 23, 8, 21, 13, 1, 19, 20, 16, 6, 7, 11, 15, 5, 4, 0, 10],
  mine: [12, 0, 4, 20, 24, 6, 8, 16, 18, 2, 10, 14, 22, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23],
};
const OWN_YI = ["早點睡", "把話說清楚", "照顧自己", "多曬太陽"];
const OWN_JI = ["想太多", "硬撐", "半夜做決定", "什麼都答應"];

export function titleOf(deck: DeckId, marks: number): Title {
  const n = linesOf(marks).length;
  const i = marks === 0 ? 0 : n === 0 ? 1 : n === 1 ? 2 : n <= 3 ? 3 : n <= 6 ? 4 : n < 12 ? 5 : 6;
  return DECKS[deck].titles[i];
}

export type Recap = {
  title: Title;
  count: number;
  /** 連起來的線，最值得講的排最前面 */
  lines: (LineTalk & { id: number })[];
  /** 今年的名場面，最多三格 */
  scenes: { cell: number; text: string; say: string }[];
  yi: string[];
  ji: string[];
};

export function recapOf(deck: DeckId, card: Card): Recap {
  const { marks, edits } = card;
  const lit = linesOf(marks);
  const lines = FAME.filter((l) => lit.includes(l)).map((l) => ({ id: l, ...lineTalk(deck, edits, l) }));
  const crossed = (i: number) => lit.filter((l) => LINE_CELLS[l].includes(i)).length;
  const order = BEST[deck].filter((i) => has(marks, i));
  // 自己寫的格子最想被看到，排前面；再來是最多條線經過的
  const ranked = [...order].sort((a, b) => Number(edits[b] !== undefined) - Number(edits[a] !== undefined) || crossed(b) - crossed(a) || order.indexOf(a) - order.indexOf(b));
  const scenes: Recap["scenes"] = [];
  for (const i of ranked) {
    if (scenes.length === 3) break;
    // 三格盡量來自不同的橫排，才不會都在講同一件事
    if (scenes.some((s) => Math.floor(s.cell / SIDE) === Math.floor(i / SIDE)) && ranked.length - ranked.indexOf(i) > 3 - scenes.length) continue;
    scenes.push({ cell: i, text: plain(faceOf(deck, edits, i)), say: sayOf(deck, edits, i) });
  }
  const pick = (key: "yi" | "ji", spare: string[]) => {
    const out: string[] = [];
    for (const i of ranked) {
      const v = cellOf(deck, edits, i)?.[key];
      if (v && !out.includes(v)) out.push(v);
      if (out.length === 2) return out;
    }
    const start = hash(`${deck}${marks}`) % spare.length;
    for (let k = 0; out.length < 2; k++) out.push(spare[(start + k) % spare.length]);
    return out;
  };
  return { title: titleOf(deck, marks), count: countOf(marks), lines, scenes, yi: pick("yi", OWN_YI), ji: pick("ji", OWN_JI) };
}

/** 圖上那一段：有連線講連線，沒連線就講稱號 */
export const headline = (r: Recap) => (r.lines.length && r.count < CELLS ? r.lines[0].say : r.title.say);

/** 卡片最上面那行 */
export const headingOf = (deck: DeckId) => (deck === "mine" ? "我的 2026 賓果" : `2026 ${DECKS[deck].name}`);

export const tally = (count: number, lines: number) => (count === CELLS ? "全中" : lines ? `中 ${count} 格，連 ${lines} 條線` : `中 ${count} 格`);

/** theirs：這張是朋友出的題目，不能說是我寫的 */
export function shareText(deck: DeckId, r: Recap, theirs: boolean): string {
  const name = deck !== "mine" ? headingOf(deck) : theirs ? "朋友寫的 2026 賓果" : "我寫了一張 2026 賓果";
  if (r.count === 0) return deck === "mine" && !theirs ? `${name}，你中幾格？` : `${name}，我一格都沒中。你呢？`;
  return `${name}，我${tally(r.count, r.lines.length)}，結論是「${r.title.name}」。你中幾格？`;
}

// ── 網址 ───────────────────────────────────────────────
// 放在 # 後面，瀏覽器不會把它送到伺服器，自己寫的字不會被記在任何紀錄裡。
//   #c=…  朋友傳來的：一樣的格子，換我蓋
//   #m=…  我自己的：從 LINE 換到外面的瀏覽器時，把蓋好的章帶過去

export type Sent = { deck: DeckId } & Card;
const LETTER: Record<DeckId, string> = { work: "w", cat: "c", taiwan: "t", mine: "m" };

const toUrl = (s: string) => {
  let bytes = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    bytes += String.fromCharCode(c >> 8, c & 255);
  }
  return btoa(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
const fromUrl = (s: string) => {
  const bytes = atob(s.replaceAll("-", "+").replaceAll("_", "/"));
  let out = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes.charCodeAt(i) << 8) | bytes.charCodeAt(i + 1));
  return out;
};

/** 自己改的格子排成一串。內容一樣就一樣，拿來比對兩張卡是不是同一份題目 */
export const editsKey = (edits: Edits) =>
  Object.keys(edits).map(Number).sort((a, b) => a - b).map((i) => `${String.fromCharCode(65 + i)}${edits[i]}`).join("\n");

export const encode = ({ deck, marks, edits }: Sent) => {
  const key = editsKey(edits);
  return `${LETTER[deck]}${marks.toString(36)}${key ? `.${toUrl(key)}` : ""}`;
};

/** 網址是別人給的，什麼都可能亂寫；看不懂就當沒有 */
export function decode(code: string): Sent | null {
  try {
    const m = /^([wctm])([0-9a-z]{1,5})(?:\.([A-Za-z0-9_-]+))?$/.exec(code);
    if (!m) return null;
    const deck = DECK_IDS.find((d) => LETTER[d] === m[1])!;
    const marks = parseInt(m[2], 36);
    if (!(marks >= 0 && marks <= FULL)) return null;
    return { deck, ...tidy(deck, { marks, edits: m[3] ? readEdits(fromUrl(m[3])) : {} }) };
  } catch {
    return null;
  }
}
function readEdits(s: string): Edits {
  const out: Edits = {};
  for (const row of s.split("\n")) {
    const i = row.charCodeAt(0) - 65;
    if (i >= 0 && i < CELLS) out[i] = row.slice(1);
  }
  return out;
}

/** 把讀進來的卡片整理成一定能用的樣子：太長的字剪短，空白格的章拿掉 */
export function tidy(deck: DeckId, raw: { marks?: unknown; edits?: unknown } | null | undefined): Card {
  const edits: Edits = {};
  if (raw?.edits && typeof raw.edits === "object") {
    for (const [k, v] of Object.entries(raw.edits as Record<string, unknown>)) {
      const i = Number(k);
      const text = typeof v === "string" ? cleanText(v) : "";
      if (Number.isInteger(i) && i >= 0 && i < CELLS && text) edits[i] = text;
    }
  }
  let marks = typeof raw?.marks === "number" && Number.isInteger(raw.marks) && raw.marks >= 0 && raw.marks <= FULL ? raw.marks : 0;
  for (let i = 0; i < CELLS; i++) if (has(marks, i) && !faceOf(deck, edits, i).text) marks = (marks ^ (1 << i)) >>> 0;
  return { marks, edits };
}

/** 跟朋友比：一起中的、只有朋友中的。題目不一樣的格子不能比 */
export function compare(deck: DeckId, mine: Card, theirs: Card): { both: number[]; only: number[]; count: number } {
  const both: number[] = [];
  const only: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (!has(theirs.marks, i)) continue;
    if (has(mine.marks, i) && textOf(deck, mine.edits, i) === textOf(deck, theirs.edits, i)) both.push(i);
    else only.push(i);
  }
  return { both, only, count: countOf(theirs.marks) };
}

/** 從三套現成的格子裡挑幾個，不要跟已經有的重複 */
export function borrow(taken: readonly string[], n: number, rand: () => number = Math.random): string[] {
  const rest = READY_TEXTS.filter((t) => !taken.includes(t));
  const out: string[] = [];
  while (out.length < n && rest.length) out.push(...rest.splice(Math.floor(rand() * rest.length), 1));
  return out;
}
