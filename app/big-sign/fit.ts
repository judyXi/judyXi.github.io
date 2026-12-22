// 把字排到最大。純函式：給寬高和量字寬的方法，回傳每一行的字和字級。
// 自己斷行、不交給瀏覽器，才能保證「算出來多大、畫出來就多大」，最後一行不會被擠出去。

/** 回傳這段字在 1em 時有多寬（單位 em） */
export type Measure = (text: string) => number;

export const LINE = 1.2;
const NOTE_LINE = 1.35;
/** 再小就看不清楚，寧可讓牌子可以往下滑 */
export const MIN_SIZE = 18;
const MIN_NOTE = 15;

const CLOSERS = /^[，。、！？：；）」』】》〉”’…—～·‧％%‰℃°)\]},.!?:;"'ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ々〜゛゜]+$/;
const OPENERS = /^[（「『【《〈“‘([{$#＃@＠￥¥＄]+$/;
// 中日文、泰文這類字和字之間沒有空格的文字
const DENSE = /[\u0E00-\u0EFF\u1780-\u17FF\u2E80-\u312F\u3190-\u31FF\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u{20000}-\u{3FFFF}]/u;
// 一行只有一個字，後面頂多跟個標點
const ALONE = /^[\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF][，。、！？：；）」』…!?.,]*$/u;
const HIRAGANA = /^[\u3041-\u309Fー]+$/;
// 表情符號，含國旗（🇹🇼）和數字方塊（1️⃣）
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
// 「！！！！」「…………」這種一整串的語氣符號，可以自己排成一行，不必拖著前面的字
const LOUD = /^[！!？?～~…。.]+$/;
const SHOUT = /^(.*[^！!？?～~…。.])([！!？?～~…。.]{3,})$/;
// 數字和後面的單位不拆開：5分鐘、3號、10元
const NUMBER = /[0-9０-９]$/;
const UNIT = /^[分點点号號樓月日年天小秒人位元塊個张張歲歳公台次折班段巷弄時时週名件杯份站路線度倍隻組顆包瓶碗間區排座梯層層%％]/;

type Granularity = "word" | "grapheme";
const cache = new Map<string, Intl.Segmenter>();
function split(text: string, lang: string, granularity: Granularity): string[] {
  if (typeof Intl === "undefined" || !("Segmenter" in Intl)) {
    // 很舊的瀏覽器：至少別把組合型表情符號切開
    return text.match(/\p{Extended_Pictographic}(?:[\uFE0F\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic})*|[\u{1F1E6}-\u{1F1FF}]{2}|[\s\S]\p{M}*/gu) ?? [];
  }
  const key = lang + granularity;
  let seg = cache.get(key);
  if (!seg) cache.set(key, (seg = new Intl.Segmenter(lang, { granularity })));
  return Array.from(seg.segment(text), (s) => s.segment);
}

export function langOf(text: string): "ja" | "ko" | "en" | "zh-TW" {
  if (/[\u3041-\u30FA]/.test(text)) return "ja";
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return "ko";
  if (!/[\u3105-\u312F\u3400-\u9FFF\uF900-\uFAFF]/.test(text) && /[A-Za-z]/.test(text)) return "en";
  return "zh-TW";
}

/**
 * 哪裡可以換行。
 * words：不把詞拆開（日文把助詞黏在前面）；chars：中日文每個字都能斷，英文單字還是完整；
 * cut：連英文單字和長網址都能切，最後手段。
 */
export type BreakMode = "words" | "chars" | "cut";

export function tokenize(line: string, mode: BreakMode, hints?: Map<string, string[]>): string[] {
  if (mode === "words") {
    const known = hints?.get(line);
    if (known) return known;
  }
  const lang = langOf(line);
  const raw: string[] = [];
  if (mode === "cut") raw.push(...split(line, lang, "grapheme"));
  else {
    // 先照空格切，再把中日文那幾段切細
    for (const chunk of line.match(/ +|[^ ]+/g) ?? []) {
      if (!DENSE.test(chunk) && !EMOJI.test(chunk)) {
        // Hello!!!!!!!!：驚嘆號可以換行，單字還是完整
        const m = SHOUT.exec(chunk);
        if (m) raw.push(m[1], ...m[2]);
        else raw.push(chunk);
        continue;
      }
      let latin = "";
      for (const piece of split(chunk, lang, mode === "words" ? "word" : "grapheme")) {
        if (DENSE.test(piece) || EMOJI.test(piece)) {
          if (latin && NUMBER.test(latin) && UNIT.test(piece) && piece.length <= 3) {
            raw.push(latin + piece);
            latin = "";
            continue;
          }
          if (latin) raw.push(latin);
          latin = "";
          raw.push(piece);
        } else latin += piece;
      }
      if (latin) raw.push(latin);
    }
  }
  // 句尾標點跟著前一段，開頭括號跟著後一段，空格留在前一段後面
  const out: string[] = [];
  let open = "";
  for (let i = 0; i < raw.length; i++) {
    const piece = raw[i];
    if (LOUD.test(piece)) {
      let run = piece;
      while (i + 1 < raw.length && LOUD.test(raw[i + 1])) run += raw[++i];
      if (run.length > 2 || run === "……") {
        // 三個一組；刪節號兩個字算一個，不能從中間拆開
        const parts = run.match(/…{1,2}|[^…]{1,3}/g) ?? [run];
        parts[0] = open + parts[0];
        open = "";
        out.push(...parts);
        continue;
      }
      if (out.length && !open) out[out.length - 1] += run;
      else {
        out.push(open + run);
        open = "";
      }
      continue;
    }
    if (/^ +$/.test(piece)) {
      if (out.length && !open) out[out.length - 1] += piece;
      else open += piece;
    } else if (OPENERS.test(piece) && open.length < 4) open += piece;
    // 一長串」」」」不能全黏在一起，不然會撐爆一行
    else if (out.length && !open && CLOSERS.test(piece) && out[out.length - 1].length < (mode === "cut" ? 3 : 10)) out[out.length - 1] += piece;
    else if (mode === "words" && lang === "ja" && out.length && !open && HIRAGANA.test(piece) && !/ $/.test(out[out.length - 1]) && out[out.length - 1].length < 6)
      out[out.length - 1] += piece;
    else {
      out.push(open + piece);
      open = "";
    }
  }
  if (open) out.push(open);
  return out.length ? out : [""];
}

const trimEnd = (s: string) => s.replace(/[ \u3000]+$/, "");

type Prepared = { text: string; width: number; inner: number }[];
const prepare = (tokens: string[], measure: Measure): Prepared =>
  tokens.map((text) => ({ text, width: measure(text), inner: measure(trimEnd(text)) }));

/** 在這個寬度（em）下，一段字要排成哪幾行 */
function wrap(tokens: Prepared, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  let used = 0;
  for (const t of tokens) {
    if (line && used + t.inner > max) {
      lines.push(trimEnd(line));
      line = "";
      used = 0;
    }
    line += t.text;
    used += t.width;
  }
  lines.push(trimEnd(line));
  return lines;
}

/** 行數不變的前提下把每行拉得差不多長，免得最後一行只剩一個字 */
function balance(tokens: Prepared, max: number): string[] {
  const greedy = wrap(tokens, max);
  const n = tokens.length;
  const k = greedy.length;
  // 很長的內文每行本來就塞滿，照順序排就好
  if (k < 2 || n > 80) return greedy;
  // best[r][i]：前 i 段排成 r 行，空白最平均的排法
  const best = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const from = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(0));
  best[0][0] = 0;
  for (let r = 1; r <= k; r++) {
    for (let i = r; i <= n; i++) {
      let used = 0;
      for (let j = i - 1; j >= r - 1; j--) {
        const w = used + (j === i - 1 ? tokens[j].inner : tokens[j].width);
        used = w;
        if (w > max + 1e-6 && j < i - 1) break;
        const cost = best[r - 1][j] + (max - w) ** 2;
        if (cost < best[r][i]) {
          best[r][i] = cost;
          from[r][i] = j;
        }
      }
    }
  }
  if (!Number.isFinite(best[k][n])) return greedy;
  const lines: string[] = [];
  for (let r = k, i = n; r > 0; i = from[r][i], r--) lines.unshift(trimEnd(tokens.slice(from[r][i], i).map((t) => t.text).join("")));
  return lines;
}

export type Fit = {
  lines: string[];
  size: number;
  noteLines: string[];
  noteSize: number;
  /** 兩塊字中間的空隙（px） */
  gap: number;
  /** 全部排完有多高（px） */
  height: number;
  /** 字已經縮到最小還是放不下，牌子要能往下滑 */
  overflow: boolean;
};

export type FitInput = {
  text: string;
  note?: string;
  width: number;
  height: number;
  measure: Measure;
  measureNote?: Measure;
  hints?: Map<string, string[]>;
  minSize?: number;
};

export function fitSign({ text, note = "", width, height, measure, measureNote = measure, hints, minSize = MIN_SIZE }: FitInput): Fit {
  const W = Math.max(1, width);
  const H = Math.max(1, height);
  const paragraphs = text.split("\n");
  const noteIn = (mode: BreakMode) => (note ? note.split("\n").map((p) => prepare(tokenize(p, mode, hints), measureNote)) : []);
  const widestOf = (blocks: Prepared[]) => blocks.reduce((n, b) => b.reduce((m, t) => Math.max(m, t.inner), n), 0);
  let noteTokens = noteIn("words");
  let noteWide = widestOf(noteTokens);
  // 小字裡有很長的網址或英文，縮到看不見還不如切開
  if (noteWide * MIN_NOTE > W) {
    noteTokens = noteIn("cut");
    noteWide = widestOf(noteTokens);
  }

  const noteFor = (size: number) => {
    if (!note) return { noteLines: [] as string[], noteSize: 0, gap: 0, h: 0 };
    let noteSize = Math.min(Math.max(size * 0.34, MIN_NOTE), Math.max(20, Math.min(W, H) * 0.09));
    if (noteWide * noteSize > W) noteSize = W / noteWide;
    const noteLines = noteTokens.flatMap((p) => balance(p, W / noteSize));
    const gap = Math.max(8, noteSize * 0.7);
    return { noteLines, noteSize, gap, h: gap + noteLines.length * noteSize * NOTE_LINE };
  };

  const solve = (mode: BreakMode) => {
    const blocks = paragraphs.map((p) => prepare(tokenize(p, mode, hints), measure));
    const widest = Math.max(widestOf(blocks), 0.01);
    const tall = (size: number) => blocks.reduce((n, b) => n + wrap(b, W / size).length, 0) * size * LINE + noteFor(size).h;
    let lo = 0;
    let hi = Math.min(W / widest, H / LINE);
    if (tall(hi) > H) {
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2;
        if (tall(mid) <= H) lo = mid;
        else hi = mid;
      }
    } else lo = hi;
    return { blocks, size: lo };
  };

  // 不拆詞優先，拆了能大一半以上才逐字斷（現成的中日文句子有人排過斷點，更不該拆）。
  // 「歡迎小安回家！」拆成「小／安回／家！」，字再大也沒人看得懂。
  // 英文單字太長、小到看不清楚時，才切開
  let pick = solve("words");
  const chars = solve("chars");
  const curated = paragraphs.some((p) => hints?.has(p) && DENSE.test(p));
  if (pick.size < chars.size * (curated ? 0.55 : 0.66)) pick = chars;
  if (pick.size < Math.max(minSize, Math.min(34, W / 9))) {
    const cut = solve("cut");
    if (pick.size < minSize || cut.size > pick.size * 1.25) pick = cut;
  }

  // 三個字的名字排成「王小／明」很怪。改成一個字一行直著念，或整個排一行，看哪個大
  if (paragraphs.length === 1) {
    const each = tokenize(text, "chars");
    const dense = each.length >= 2 && each.length <= 4 && each.every((t) => DENSE.test(t));
    const shown = dense ? balance(pick.blocks[0], W / pick.size) : [];
    if (dense && shown.length > 1 && shown.length < each.length && shown.some((l) => l.length === 1)) {
      const down = { blocks: [prepare(each, measure)], size: 0 };
      down.size = Math.min(W / Math.max(...down.blocks[0].map((t) => t.inner)), H / (each.length * LINE));
      const row = { blocks: [prepare([text], measure)], size: Math.min(W / measure(text), H / LINE) };
      // 四個字先試兩個兩個：「生日／快樂！」一眼就懂，「生／日／快／樂！」要一個一個念
      if (each.length === 4) {
        const half = [each.slice(0, 2).join(""), each.slice(2).join("")];
        let size = Math.min(W / Math.max(...half.map(measure)), H / (2 * LINE));
        while (2 * size * LINE + noteFor(size).h > H) size *= 0.98;
        if (size > row.size && size > down.size * 0.66) return finish(size, half);
      }
      const tidy = down.size > row.size ? down : row;
      if (tidy.size > pick.size * 0.75) {
        while (tidy === down && tidy.size * each.length * LINE + noteFor(tidy.size).h > H) tidy.size *= 0.98;
        if (tidy === down) return finish(tidy.size, each);
        pick = tidy;
      }
    }
  }

  // 有哪一行只剩一個字，就縮一點點，看能不能排得好看
  const lonely = (size: number) =>
    pick.blocks.some((b) => {
      const ls = balance(b, W / size);
      return ls.length > 1 && ls.some((l) => ALONE.test(l)) && ls.some((l) => !ALONE.test(l));
    });
  if (pick.size > minSize * 1.3 && paragraphs.length < 6 && lonely(pick.size)) {
    for (let k = 0.97; k > 0.745; k -= 0.03) {
      if (!lonely(pick.size * k)) {
        pick = { ...pick, size: pick.size * k };
        break;
      }
    }
  }

  const size = Math.max(pick.size, minSize);
  return finish(size, pick.blocks.flatMap((b) => balance(b, W / size)));

  function finish(size: number, lines: string[]): Fit {
    const { noteLines, noteSize, gap, h } = noteFor(size);
    const height = lines.length * size * LINE + h;
    return { lines, size, noteLines, noteSize, gap, height, overflow: height > H + 1 };
  }
}
