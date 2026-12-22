// 中文換行。畫布不會自己換行，所以要自己切：每個字都不能掉、不能超出去。

const NO_START = new Set("，。、！？；：」』）】〉》…～・,.!?;:)]}%％~ー々".split(""));
const NO_END = new Set("「『（【〈《([{".split(""));

type Segmenter = { segment(s: string): Iterable<{ segment: string }> };
let seg: Segmenter | null | undefined;
/** 切成一個個看得到的字。表情符號（例如一家四口、國旗）算一個，不能從中間切開 */
export function letters(text: string): string[] {
  if (seg === undefined) {
    const S = (Intl as unknown as { Segmenter?: new (l: string, o: object) => Segmenter }).Segmenter;
    seg = S ? new S("zh-Hant", { granularity: "grapheme" }) : null;
  }
  return seg ? Array.from(seg.segment(text), (s) => s.segment) : Array.from(text);
}

const WORD = /^[A-Za-z0-9.,:/_@#&+'’\-－–?=%~()\u00c0-\u024f]$/;

/** 不能拆開的小段：英文、數字整串；標點黏著前一個字，開引號黏著後一個字 */
function chunks(line: string): string[] {
  const out: string[] = [];
  let word = false;
  for (const g of letters(line)) {
    const last = out[out.length - 1];
    const isWord = WORD.test(g);
    if (last !== undefined && ((isWord && word) || NO_START.has(g) || NO_END.has(last[last.length - 1]))) out[out.length - 1] += g;
    else out.push(g);
    word = isWord;
  }
  return out;
}

export type Measure = (s: string) => number;

function wrapLine(line: string, width: number, measure: Measure): string[] {
  if (measure(line) <= width) return [line];
  const lines: string[] = [];
  let cur = "";
  const push = () => {
    lines.push(cur.trimEnd());
    cur = "";
  };
  for (const c of chunks(line)) {
    if (measure(cur + c) <= width) {
      cur += c;
      continue;
    }
    const next = c.trimStart();
    if (measure(next) <= width) {
      if (cur.trim()) push();
      cur = next;
      continue;
    }
    // 一整串比一行還長（網址、一直打同一個字母、一排驚嘆號）：不管規則，一個字一個字往下排
    for (const g of letters(cur ? c : next)) {
      if (cur && measure(cur + g) > width) push();
      cur += g;
    }
  }
  if (cur.trim() || !lines.length) push();
  return lines;
}

/** 換行。尾巴只剩一兩個字時，把整段收窄一點重排，不要孤零零一個字佔一行 */
export function wrap(text: string, width: number, measure: Measure): string[] {
  const em = measure("國");
  return text.split("\n").flatMap((line) => {
    const best = wrapLine(line, width, measure);
    if (best.length < 2 || measure(best[best.length - 1]) > em * 2.4) return best;
    for (let k = 0.96; k > 0.74; k -= 0.04) {
      const tight = wrapLine(line, width * k, measure);
      if (tight.length !== best.length) break;
      if (measure(tight[tight.length - 1]) > em * 2.4) return tight;
    }
    return best;
  });
}

/** 名字這種大字：縮到放得下，最多 maxLines 行；再放不下就繼續縮，不會切掉 */
export function fitText(text: string, width: number, max: number, min: number, maxLines: number, measureAt: (px: number) => Measure): { size: number; lines: string[] } {
  let size = max;
  let lines = wrap(text, width, measureAt(size));
  while (size > min && lines.length > maxLines) {
    size = Math.max(min, size - 4);
    lines = wrap(text, width, measureAt(size));
  }
  return { size, lines };
}

/** 一句話剛好要排兩行時，優先斷在標點後面，不要把一個詞切成兩半 */
export function wrapPhrase(text: string, width: number, measure: Measure): string[] {
  return text.split("\n").flatMap((line) => {
    const plain = wrap(line, width, measure);
    if (plain.length !== 2) return plain;
    let best = plain;
    let low = Infinity;
    for (const m of line.matchAll(/[，。、！？；…]+[」』）]*/g)) {
      const cut = m.index + m[0].length;
      const [a, b] = [line.slice(0, cut).trim(), line.slice(cut).trim()];
      if (!a || !b) continue;
      const [wa, wb] = [measure(a), measure(b)];
      if (wa > width || wb > width) continue;
      const off = Math.abs(wa - wb);
      if (off < low) [best, low] = [[a, b], off];
    }
    return best;
  });
}
