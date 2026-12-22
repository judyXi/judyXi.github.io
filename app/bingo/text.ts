// 一格裡的字怎麼算長度、怎麼斷行、要縮多小。
// 網頁上的格子和存出來的圖都用這一份，兩邊才會長一樣。

/** 一格最多幾個字。再多，手機上就看不清楚了 */
export const MAX_CHARS = 24;

type Segmenter = { segment(s: string): Iterable<{ segment: string }> };
function segmenter(granularity: "grapheme" | "word"): Segmenter | null {
  const C = (Intl as unknown as { Segmenter?: new (l: string, o: object) => Segmenter }).Segmenter;
  return C ? new C("zh-TW", { granularity }) : null;
}
let cutter: Segmenter | null | undefined;
let worder: Segmenter | null | undefined;
/** 切成「看起來是一個字」的單位，家庭表情符號那種也算一個 */
export function letters(s: string): string[] {
  if (cutter === undefined) cutter = segmenter("grapheme");
  if (cutter) return Array.from(cutter.segment(s), (x) => x.segment);
  // 舊手機沒有 Segmenter：把變體符號、膚色、連接符號黏回前一個
  return s.match(/(?:\p{RI}\p{RI}|\P{M}(?:\p{M}|\uFE0F|\u20E3|[\u{1F3FB}-\u{1F3FF}]|\u200D\P{M})*)/gu) ?? [];
}
export const lengthOf = (s: string) => letters(s).length;

/** 收掉換行、看不見的字元和頭尾空白，但不剪長度。打字的時候用這個 */
export const squash = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, " ")
    // 只留表情符號會用到的 200D 和 FE0F，其他隱形字元會讓排版亂掉
    .replace(/[\u00AD\u061C\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB]/g, "")
    // 落單的半個字
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, (m) => (m.length === 2 ? m : ""))
    .replace(/\s+/g, " ")
    .trim();
/** 存進去、從網址讀進來的字都先過這一關 */
export const cleanText = (s: string) => {
  const t = squash(s);
  const parts = letters(t);
  return parts.length > MAX_CHARS ? parts.slice(0, MAX_CHARS).join("").trim() : t;
};

const EMOJI = /\p{Extended_Pictographic}|\p{RI}|\u20E3/u;
/** 一個字有多寬，全形字是 1。寧可估寬一點，也不要超出格子 */
export function widthOf(g: string): number {
  if (EMOJI.test(g) && !/^[\d#*©®™]$/u.test(g)) return 1.3;
  const c = g.codePointAt(0)!;
  if (c === 0x20) return 0.3;
  if (c < 0x7f) return /[MW@%mw]/.test(g) ? 0.96 : /[A-Z&#+=<>~]/.test(g) ? 0.74 : /[ijl.,:;'|!()[\]]/.test(g) ? 0.36 : 0.62;
  if (c < 0x1100) return 0.8;
  return 1;
}
const measure = (s: string) => letters(s).reduce((n, g) => n + widthOf(g), 0);

const NO_START = /^[，。、！？；：」』）】…～,.!?;:)\]%％’”]/u;
const NO_END = /[「『（【(\[‘“]$/u;

/** 切成斷行時不能再拆的小段：英文單字、數字整串；標點黏著前後的字。byWord 是中文也盡量不拆詞 */
function chunks(text: string, cols: number, byWord: boolean): string[] {
  if (worder === undefined) worder = segmenter("word");
  const out: string[] = [];
  const runs = text.match(/[A-Za-z0-9.,:/_@#&'+-]+|\s|[^A-Za-z0-9.,:/_@#&'+\s-]+/gu) ?? [];
  for (const run of runs) {
    // 太長的英文字（像網址）整串塞不下，就只好拆
    const whole = /^[A-Za-z0-9]/.test(run) && measure(run) <= cols;
    const words = whole ? [run] : byWord && worder ? Array.from(worder.segment(run), (x) => x.segment).flatMap((w) => (measure(w) <= Math.min(cols, 4) ? [w] : letters(w))) : letters(run);
    for (const g of words) {
      const last = out[out.length - 1];
      if (last !== undefined && last !== " " && (NO_START.test(g) || NO_END.test(last)) && measure(last + g) <= cols) out[out.length - 1] += g;
      else out.push(g);
    }
  }
  return out;
}
function wrap(parts: string[], cols: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const p of parts) {
    if (line && measure(line + p) > cols) {
      lines.push(line.trimEnd());
      line = p === " " ? "" : p;
    } else line += p;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

export type Fit = {
  lines: string[];
  /** 字級：格子寬度的幾分之幾 */
  size: number;
};

/** 正常的字級：五個全形字剛好排滿一行 */
const BASE = 0.182;
const SIDE_ROOM = 0.94;
export const LEADING = 1.2;

/**
 * 把字排進一格。ratio 是格子的高 ÷ 寬。
 * 先用正常大小排，排不下才一點一點縮；行數定了以後，再把每一行拉得差不多長。
 */
export function fitCell(text: string, own: boolean, ratio: number): Fit {
  const room = ratio * 0.95;
  if (!text) return { lines: [], size: BASE };
  if (!own) {
    const lines = text.split("|").map((l) => l.replace(/，$/, "")); // 換行就是停頓，格子裡不用再印逗號
    const widest = Math.max(...lines.map(measure));
    return { lines, size: Math.min(BASE, SIDE_ROOM / widest, room / (lines.length * LEADING)) };
  }
  for (let size = BASE; ; size -= 0.004) {
    const cols = SIDE_ROOM / size;
    const fits = (rows: string[]) => Math.max(...rows.map(measure)) <= cols && rows.length * LEADING * size <= room;
    let parts = chunks(text, cols, true);
    let lines = wrap(parts, cols);
    if (!fits(lines)) {
      parts = chunks(text, cols, false);
      lines = wrap(parts, cols);
    }
    if (!fits(lines) && size > 0.06) continue;
    for (let c = cols - 0.25; c > 1; c -= 0.25) {
      const tighter = wrap(parts, c);
      if (tighter.length > lines.length || Math.max(...tighter.map(measure)) > c) break;
      lines = tighter;
    }
    return { lines, size };
  }
}
