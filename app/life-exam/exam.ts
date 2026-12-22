// 台灣生活罰單考卷：出題、計分、網址。題目都在 bank.json，這裡只有規則。
// 短片還沒公開的題目不在這個專案裡，要發的時候用 scripts/life-exam.mjs release 搬進來。
export type Stamp = {
  /** fine 有罰、free 可以做、none 沒有這條 */
  tone: "fine" | "free" | "none";
  mark: string;
  text: string;
  who: string;
};
export type Law = { label: string; url: string; quote: string; manual?: boolean };
export type Video = { id: string; title: string; publicAt: string };
export type Question = {
  id: string;
  /** 兩個字母，放在「同一張考卷」的網址裡 */
  code: string;
  /** tf 是非題（0 是 ○，1 是 ✗）；who 選擇題，罰單開給誰 */
  kind: "tf" | "who";
  topic: string;
  q: string;
  options?: string[];
  answer: number;
  stamp: Stamp;
  why: string;
  extra: { label: string; text: string };
  /** 照錯的答案過日子，自己最少會被罰多少。罰的是別人或沒有罰則就是 null */
  loss: number | null;
  laws: Law[];
  /** 只有要給人看的短片才寫在這裡。連結關掉時整筆搬出專案，不留編號 */
  video: Video | null;
};

export const EXAM_TITLE = "台灣生活罰單考卷";
export const EXAM_PATH = "/life-exam";
export const EXAM_URL = `https://judyxi.github.io${EXAM_PATH}`;
export const COUNT = { tf: 3, who: 2 } as const;
export const SIZE = COUNT.tf + COUNT.who;
export const POINTS = 100 / SIZE;
export const NAME_MAX = 12;
const KINDS = ["tf", "who"] as const;

/** 第一次來的人都拿這一張，群組裡才比得出高下 */
export const FIRST = ["metro-water", "bike-drunk", "shoe-rack", "car-door", "gum"];

/** 題目不夠時，照題庫順序補到 3 題是非、2 題選擇 */
function fill(chosen: Question[], bank: Question[]): Question[] {
  return KINDS.flatMap((kind) => {
    const mine = chosen.filter((q) => q.kind === kind);
    const rest = [...FIRST.flatMap((id) => bank.filter((q) => q.id === id)), ...bank].filter((q) => q.kind === kind && !mine.includes(q));
    return [...new Set([...mine, ...rest])].slice(0, COUNT[kind]);
  });
}

export function firstPaper(bank: Question[]): Question[] {
  return fill([], bank);
}

export function paperCode(paper: Question[]): string {
  return paper.map((q) => q.code).join("");
}

/** 網址裡的考卷。題庫沒有的題目直接換掉，不說是哪一題 */
export function readPaper(code: string, bank: Question[]): { paper: Question[]; same: boolean } | null {
  const parts = code.toLowerCase().match(/^(?:[a-z]{2}){1,12}$/) ? (code.toLowerCase().match(/../g) ?? []) : [];
  if (!parts.length) return null;
  const known = [...new Set(parts)].flatMap((c) => bank.filter((q) => q.code === c));
  const paper = fill(known, bank);
  return { paper, same: paperCode(paper) === parts.join("") };
}

/** 朋友的分數：只收 0、20、40、60、80、100 */
export function readScore(raw: string | null): number | null {
  return raw && /^(0|[2468]0|100)$/.test(raw) ? Number(raw) : null;
}

/**
 * 抽下一張。seen 由舊到新，先出沒看過的，都看過就從最久以前的開始。
 * 有短片的新題只要還沒看過，就一定排進來。
 */
export function drawPaper(bank: Question[], seen: string[], last: string[] = [], random: () => number = Math.random): Question[] {
  const order = new Map(seen.map((id, i) => [id, i]));
  return KINDS.flatMap((kind) => {
    const pool = bank
      .filter((q) => q.kind === kind)
      .map((q) => ({ q, r: random(), rank: last.includes(q.id) ? 1e6 : order.has(q.id) ? 1000 + order.get(q.id)! : q.video ? 0 : 1 }))
      .sort((a, b) => a.rank - b.rank || a.r - b.r)
      .slice(0, COUNT[kind]);
    return pool.sort((a, b) => a.r - b.r).map((x) => x.q);
  });
}

export type Pick = number | null;
export const isRight = (q: Question, pick: Pick) => pick === q.answer;
export const scoreOf = (paper: Question[], picks: Pick[]) => paper.filter((q, i) => isRight(q, picks[i] ?? null)).length * POINTS;
export const lossOf = (paper: Question[], picks: Pick[]) =>
  paper.reduce((n, q, i) => n + (picks[i] != null && !isRight(q, picks[i]) ? (q.loss ?? 0) : 0), 0);

/** 印章上寫的最低罰款。票價那種寫倍數的，用題目裡的票價算好放在 loss */
export function floorOf(q: Question): number {
  if (q.stamp.tone !== "fine") return 0;
  if (q.loss !== null) return q.loss;
  const m = q.stamp.text.match(/([\d,]+)( ?萬)?/);
  return m ? Number(m[1].replaceAll(",", "")) * (m[2] ? 10000 : 1) : 0;
}

/** 章蓋下去多重：0 沒有罰則，1 幾百元，2 幾千元，3 五千元以上，4 三萬元以上 */
export type Weight = 0 | 1 | 2 | 3 | 4;
export function weightOf(q: Question): Weight {
  const n = floorOf(q);
  return n >= 30000 ? 4 : n >= 5000 ? 3 : n >= 1000 ? 2 : n > 0 ? 1 : 0;
}

/** 連對或連錯幾題。重新整理後接著算：從最後寫的那題往回數 */
export type Run = { ok: boolean; n: number };
export function runOf(paper: Question[], picks: Pick[]): Run {
  const done = paper.flatMap((q, i) => (picks[i] == null ? [] : [isRight(q, picks[i])]));
  const ok = done.at(-1) ?? false;
  const stop = done.lastIndexOf(!ok);
  return { ok, n: done.length - 1 - stop };
}

/** 連對三題以上，章連蓋三下 */
export const isHot = (run: Run | undefined) => !!run && run.ok && run.n >= 3;

const PRAISE = ["", "", "甲", "甲上", "甲上上", "甲上加蘋果"];
const PURSE = ["", "", "錢包破了一個洞", "錢包快空了", "錢包只剩發票", "連發票都飛走了"];
/** 連對、連錯的那一句。連錯但沒罰到自己，就不講錢包 */
export function runLine(run: Run, cost: number): string {
  if (run.n < 2) return "";
  if (run.ok) return `連對 ${run.n} 題，${PRAISE[Math.min(run.n, 5)]}！`;
  return `連錯 ${run.n} 題，${cost ? PURSE[Math.min(run.n, 5)] : "好險這題罰不到你"}`;
}

export const answerText = (q: Question) => (q.kind === "tf" ? (q.answer === 0 ? "○" : "✗") : q.options![q.answer]);

export const TITLES: Record<number, { name: string; line: string }> = {
  100: { name: "行走的六法全書", line: "全對。以後聚餐有人被開單，都會先問你。" },
  80: { name: "巷口法律顧問", line: "只錯一題。鄰居吵架，會來敲你家的門。" },
  60: { name: "低空飛過", line: "及格了。錯的那兩題，回家記得講給家人聽。" },
  40: { name: "直覺很有自信", line: "聽起來都很合理，可惜法條不是這樣寫。" },
  20: { name: "全靠運氣守法", line: "平常沒收到罰單，可能只是還沒遇到。" },
  0: { name: "完美反指標", line: "全錯也不容易。下次你選哪個，大家就避開哪個。" },
};

export const money = (n: number) => n.toLocaleString("en-US");

/** 傳給朋友的網址：同一張考卷，加上我的分數。答案不放進去 */
export function challengeUrl(paper: Question[], score: number): string {
  return `${EXAM_URL}?p=${paperCode(paper)}&s=${score}`;
}
export function shareText(paper: Question[], score: number): string {
  return `${EXAM_TITLE}，我考 ${score} 分，拿到「${TITLES[score].name}」。\n同一張考卷換你寫：\n${challengeUrl(paper, score)}`;
}

/** 名字最多 12 個字，一個表情符號算一個字。換行、控制字元、看不見的字、一個字上疊一堆符號都拿掉 */
export function cleanName(raw: string): string {
  const flat = raw
    .replace(/[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069\u115F\u1160\u3164\uFFA0\u2800]+/gu, " ")
    .replace(/(\p{M}{2})\p{M}+/gu, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!/[^\p{Cf}\p{Z}\p{M}]/u.test(flat)) return "";
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter("zh-Hant", { granularity: "grapheme" }).segment(flat)].map((s) => s.segment) : Array.from(flat);
  return seg.slice(0, NAME_MAX).join("").trim();
}

export type Sheet = { ids: string[]; picks: Pick[]; name: string; from: number | null; link: string; swapped: boolean };
/** 重新整理後接著寫。題目被收走或資料怪怪的就不接 */
export function readSheet(raw: string | null, bank: Question[]): { sheet: Sheet; paper: Question[] } | null {
  try {
    const d = JSON.parse(raw ?? "null");
    if (!d || !Array.isArray(d.ids) || !Array.isArray(d.picks) || d.ids.length !== SIZE || d.picks.length !== SIZE) return null;
    const paper = d.ids.flatMap((id: unknown) => bank.filter((q) => q.id === id));
    if (paper.length !== SIZE || new Set(paper).size !== SIZE) return null;
    const ok = d.picks.every((p: unknown, i: number) => p === null || (Number.isInteger(p) && (p as number) >= 0 && (p as number) < (paper[i].options?.length ?? 2)));
    if (!ok) return null;
    return {
      paper,
      sheet: {
        ids: d.ids,
        picks: d.picks,
        name: typeof d.name === "string" ? cleanName(d.name) : "",
        from: readScore(d.from == null ? null : String(d.from)),
        link: typeof d.link === "string" ? d.link : "",
        swapped: d.swapped === true,
      },
    };
  } catch {
    return null;
  }
}
