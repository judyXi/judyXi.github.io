// 「100 個人都刮一樣多」：拿同一份獎項表，讓很多人各刮一次同樣的組合，看你排在哪裡。
// 平均值不靠抽樣，直接用獎項表算。
import { money } from "./ledger";
import { oddsOf, ticketOf, type Ticket, type TicketId } from "./tickets";

/** 至少找這麼多人來刮。一個人刮得少，就多找幾個，人數才會準 */
export const PEOPLE = 2000;
const crowdSize = (tickets: number) => Math.min(40_000, Math.max(PEOPLE, Math.floor(1_000_000 / Math.max(1, tickets) / 1000) * 1000));

/** 固定種子的亂數：同一張帳單重新整理，圖不會變 */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

type Mix = readonly { id: TicketId; count: number }[];

/** 從小獎往大獎找，大部分的票很快就有答案 */
function picker(t: Ticket) {
  const steps: [number, number][] = [];
  let edge = t.issued - t.tiers.reduce((n, [, c]) => n + c, 0);
  steps.push([edge, 0]);
  for (const [prize, count] of [...t.tiers].reverse()) steps.push([(edge += count), prize]);
  return (u: number) => {
    const at = u * t.issued;
    for (const [end, prize] of steps) if (at < end) return prize;
    return 0;
  };
}

export type Crowd = {
  /** 每個人的輸贏，由少到多 */
  nets: number[];
  /** 每 100 人裡大約幾個，加起來一定是 100 */
  lose: number; even: number; win: number;
  /** 長期平均：刮同樣的組合，平均輸贏多少 */
  mean: number;
  /** 長期平均：花出去的錢拿回幾成 */
  rate: number;
};

/** 把三個人數換成「每 100 人」，四捨五入後加起來還是 100 */
export function perHundred(parts: readonly number[]): number[] {
  const all = parts.reduce((a, b) => a + b, 0);
  const raw = parts.map((p) => (p / all) * 100);
  const out = raw.map(Math.floor);
  const order = raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0, miss = 100 - out.reduce((a, b) => a + b, 0); k < miss; k++) out[order[k][1]]++;
  return out;
}

/** 亂數種子看刮了哪些票、各幾張，不看自己中多少。刮得一樣多的人，看到的人數才會一樣 */
const seedOfMix = (mix: Mix) => mix.reduce((n, m) => (Math.imul(n, 31) + ticketOf(m.id).price + m.count) >>> 0, 7);

export function crowdOf(mix: Mix, seed = seedOfMix(mix), people = crowdSize(mix.reduce((n, m) => n + m.count, 0))): Crowd {
  const rand = seeded(seed);
  const spent = mix.reduce((n, m) => n + ticketOf(m.id).price * m.count, 0);
  const packs = mix.map((m) => ({ n: m.count, pick: picker(ticketOf(m.id)) }));
  const nets = Array.from({ length: people }, (_, who) => {
    let back = 0, first = true;
    for (const p of packs)
      for (let i = 0; i < p.n; i++) {
        // 第一張照順序發，每種結果的人數剛好照比例，只刮一張的時候就跟獎項表一樣準
        back += p.pick(first ? (who + rand()) / people : rand());
        first = false;
      }
    return back - spent;
  }).sort((a, b) => a - b);
  const lost = nets.filter((n) => n < 0).length;
  const won = nets.filter((n) => n > 0).length;
  const [lose, even, win] = perHundred([lost, people - lost - won, won]);
  const back = mix.reduce((n, m) => n + oddsOf(ticketOf(m.id)).back * m.count, 0);
  return { nets, lose, even, win, mean: back - spent, rate: spent ? back / spent : 0 };
}

export type Bin = { from: number; to: number; people: number };
/** 切成直條。0 一定剛好在格線上，贏的和輸的不會混在同一條；打平的自己一條 */
export function binsOf(nets: readonly number[], me = 0, want = 14): Bin[] {
  if (!nets.length) return [];
  // 自己比那群人輸得還多，圖也要畫得到
  const lo = Math.min(nets[0], me);
  // 少數人中大獎會把圖拉得很長，最右邊 2% 收進最後一條
  const hi = Math.max(nets[Math.floor(nets.length * 0.98)], 0);
  const raw = Math.max((hi - lo) / want, 100);
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * unit).find((s) => s >= raw) ?? raw;
  const bins: Bin[] = [];
  for (let a = Math.floor(lo / step) * step; a < 0; a += step) bins.push({ from: a, to: a + step, people: 0 });
  bins.push({ from: 0, to: 0, people: 0 });
  for (let a = 0; a < Math.max(hi, step); a += step) bins.push({ from: a, to: a + step, people: 0 });
  const zero = bins.findIndex((b) => b.from === 0 && b.to === 0);
  for (const n of nets) {
    if (n === 0) bins[zero].people++;
    else if (n < 0) bins[Math.floor((n - bins[0].from) / step)].people++;
    else bins[Math.min(bins.length - 1, zero + 1 + Math.floor((n - 1) / step))].people++;
  }
  return bins;
}

/** 這一條是輸多少到多少。頭尾的金額都算在裡面，所以寫「以內」，不寫「不到」 */
export const rangeText = (b: Bin, last: boolean) => {
  if (b.from === 0 && b.to === 0) return "剛好打平";
  if (b.to <= 0) return b.to === 0 ? `輸 ${money(b.from)} 以內` : `輸 ${money(b.to)} 到 ${money(b.from)}`;
  if (last) return b.from === 0 ? "有賺" : `賺超過 ${money(b.from)}`;
  return b.from === 0 ? `賺 ${money(b.to)} 以內` : `賺 ${money(b.from)} 到 ${money(b.to)}`;
};
