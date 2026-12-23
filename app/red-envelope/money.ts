// 每一包怎麼拆、總共要換幾張。這裡只有算數，畫面、存圖、測試都用同一份。

export const TOOL_TITLE = "紅包要換幾張新鈔？";
export const TOOL_URL = "https://judyxi.github.io/red-envelope";

/** 只用這三種，從大張的開始拿。沒有算兩百元和兩千元鈔 */
export const NOTES = [1000, 500, 100] as const;
export type Note = (typeof NOTES)[number];
export const NOTE_NAME: Record<Note, string> = { 1000: "千元鈔", 500: "五百元鈔", 100: "百元鈔" };
export const NOTE_SHORT: Record<Note, string> = { 1000: "千元", 500: "五百", 100: "百元" };

export const MAX_PACKS = 60;
export const NAME_MAX = 20;
/** 一包、預算最多填到這裡。再多就是多打了幾個 0 */
export const MAX_PACK = 999_999;
export const MAX_BUDGET = 99_999_999;
/** 金額那一格最多幾個字。留得夠長，貼「NT$ 1,000,000 元」才不會被剪成別的數字 */
export const MONEY_LEN = 24;

export type Pack = {
  id: string;
  name: string;
  /** 照使用者打的留著，不改 */
  amount: string;
  /** 整包都用百元鈔，看起來厚一點 */
  thick: boolean;
};
export type Counts = Record<Note, number>;

export const yuan = (n: number) => n.toLocaleString("en-US");
const none = (): Counts => ({ 1000: 0, 500: 0, 100: 0 });
export const sheets = (c: Counts) => c[1000] + c[500] + c[100];
export const worth = (c: Counts) => NOTES.reduce((t, n) => t + n * c[n], 0);

/** 全形數字、逗號、空白、「元」都看得懂，其他原樣留著。只換全形，不用 NFKC：它會把 6² 變成 62 */
export const cleanMoney = (s: string) =>
  s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[\s\u200b-\u200f\u2060,、_$]/g, "").replace(/^NT/i, "").replace(/(元整?|圓整?|塊錢?)$/, "");

export type Money = { state: "empty" } | { state: "bad"; why: string } | { state: "ok"; value: number };

export function readMoney(raw: string, max = MAX_PACK): Money {
  const s = cleanMoney(raw);
  if (!s) return { state: "empty" };
  if (/^[-−–]/.test(s)) return { state: "bad", why: "金額不能是負的" };
  if (/^\d+\.\d*$/.test(s)) return { state: "bad", why: "填整數就好，不用小數點" };
  if (!/^\d+$/.test(s)) return { state: "bad", why: "看不懂這個金額，填數字就好" };
  const value = Number(s);
  if (value === 0) return { state: "bad", why: "0 元包不了，填多一點或刪掉這包" };
  if (value > max) return { state: "bad", why: `最多填到 ${yuan(max)} 元，看看是不是多打了 0` };
  return { state: "ok", value };
}

/** 打完離開那一格，補上逗號。看不懂的不動 */
export function tidyMoney(raw: string, max = MAX_PACK): string {
  const m = readMoney(raw, max);
  return m.state === "ok" ? yuan(m.value) : raw;
}

/** 過年紅包的習慣，提醒一句就好，照樣算。單數看幾百元：1,000 是十張百元，不算單數 */
export function habit(value: number): string {
  if (String(value).includes("4")) return "數字裡有 4，有些長輩會避開。不在意就照包。";
  if (value % 200 === 100) return "這是單數，有些長輩喜歡雙數。不在意就照包。";
  return "";
}

/** 一包怎麼拆。湊不出來的留在 short，不改金額 */
export function split(value: number, thick: boolean): { counts: Counts; short: number } {
  const counts = none();
  let left = value;
  for (const n of thick ? ([100] as const) : NOTES) {
    counts[n] = Math.floor(left / n);
    left -= counts[n] * n;
  }
  return { counts, short: left };
}

export type Line = { pack: Pack; at: number; money: Money; counts: Counts; short: number };
export type Plan = {
  lines: Line[];
  /** 看得懂金額的有幾包＝要幾個紅包袋 */
  bags: number;
  /** 每包金額加起來 */
  total: number;
  /** 每包各自拆好，再把張數加起來 */
  counts: Counts;
  /** 這些鈔票值多少。有哪一包湊不出來，就會比 total 少 */
  cash: number;
  short: Line[];
  /** 還沒填、看不懂的，先不算進去 */
  waiting: Line[];
  /** 不管一包一包、直接拿總額去換的張數。跟 counts 不一樣，就表示會有人包不出來 */
  naive: Counts | null;
};

export function plan(packs: Pack[]): Plan {
  const lines = packs.map((pack, at): Line => {
    const money = readMoney(pack.amount);
    return { pack, at, money, ...(money.state === "ok" ? split(money.value, pack.thick) : { counts: none(), short: 0 }) };
  });
  const good = lines.filter((l) => l.money.state === "ok");
  const counts = none();
  for (const l of good) for (const n of NOTES) counts[n] += l.counts[n];
  const total = good.reduce((t, l) => t + (l.money.state === "ok" ? l.money.value : 0), 0);
  const cash = worth(counts);
  const whole = split(cash, false).counts;
  // 選了厚一點的，張數本來就會多，拿來比沒有意義。不到 500 元的本來就都是百元鈔，不算
  const naive = good.some((l) => l.pack.thick && worth(l.counts) >= 500) || NOTES.every((n) => whole[n] === counts[n]) ? null : whole;
  return { lines, bags: good.length, total, counts, cash, short: good.filter((l) => l.short > 0), waiting: lines.filter((l) => l.money.state !== "ok"), naive };
}

/** 畫面上怎麼叫這一包。沒寫名字的叫「第 3 包」 */
export const packName = (p: Pick<Pack, "name">, at: number) => p.name.trim() || `第 ${at + 1} 包`;

export type Budget = { money: Money; left: number | null };
export function budgetOf(raw: string, total: number): Budget {
  const money = readMoney(raw, MAX_BUDGET);
  return { money, left: money.state === "ok" ? money.value - total : null };
}

/** 給銀行看的內容：只有張數和加總，沒有名字，也沒有哪一包多少 */
export type Slip = { rows: { note: Note; count: number; sum: number }[]; sheets: number; cash: number };
export const slipOf = (p: Pick<Plan, "counts" | "cash">): Slip => ({
  rows: NOTES.filter((n) => p.counts[n] > 0).map((note) => ({ note, count: p.counts[note], sum: note * p.counts[note] })),
  sheets: sheets(p.counts),
  cash: p.cash,
});
export const slipText = (s: Slip) => `麻煩換新鈔：${s.rows.map((r) => `${r.note} 元 ${yuan(r.count)} 張`).join("，")}。一共 ${yuan(s.sheets)} 張，${yuan(s.cash)} 元。`;
