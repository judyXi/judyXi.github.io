// 帳本：買了幾張、每張中多少。畫面上每一個數字都從這裡的 slips 加總出來，不另外記帳。
//
// 規則只有三條：
// 1. 拿起一張就算花錢，刮開才算拿回。
// 2. 一張票拿起來的那一刻就決定結果，之後怎麼按都不會重抽。
// 3. 最多只有最後一張還沒刮開。整本或收手的時候，手上這張先刮開，再算其他的，所以不會漏算，也不會算兩次。
import { TICKET_IDS, kindOf, ticketOf, type Kind, type Ticket, type TicketId } from "./tickets";

export type Slip = { id: TicketId; prize: number };
export type Game = {
  slips: readonly Slip[];
  /** 最後一張刮開了沒 */
  open: boolean;
};
export const EMPTY: Game = { slips: [], open: true };
/** 一輪最多幾張。再多手機會卡，也該收手了 */
export const MAX_SLIPS = 1000;

/** 0 到 n-1 的整數，每個機會一樣 */
export type RandInt = (n: number) => number;
export const secureInt: RandInt = (n) => {
  const box = new Uint32Array(1);
  const top = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(box);
  while (box[0] >= top);
  return box[0] % n;
};

/** 從發行的全部張數裡抽一張。這一輪已經抽走的不放回去 */
export function draw(t: Ticket, taken: readonly Slip[], rand: RandInt): number {
  const gone = new Map<number, number>();
  let left = t.issued;
  for (const s of taken) {
    if (s.id !== t.id) continue;
    gone.set(s.prize, (gone.get(s.prize) ?? 0) + 1);
    left--;
  }
  let at = rand(left);
  for (const [prize, count] of t.tiers) {
    at -= count - (gone.get(prize) ?? 0);
    if (at < 0) return prize;
  }
  return 0;
}

const countOf = (g: Game, id: TicketId) => g.slips.reduce((n, s) => n + (s.id === id ? 1 : 0), 0);
export const lastSlip = (g: Game): Slip | undefined => g.slips[g.slips.length - 1];

/** 這一本還剩幾張沒拿。上一本刮完了，就是新的一整本；手上正拿著這本的最後一張，就是 0 */
export function bookLeft(g: Game, id: TicketId): number {
  const { pack } = ticketOf(id);
  const used = countOf(g, id) % pack;
  if (used > 0) return pack - used;
  return !g.open && lastSlip(g)?.id === id ? 0 : pack;
}

export const canTake = (g: Game) => g.open && g.slips.length < MAX_SLIPS;
export const canFinish = (g: Game, id: TicketId) => bookLeft(g, id) > 0 && g.slips.length + bookLeft(g, id) <= MAX_SLIPS;

/** 拿一張新的。手上那張還沒刮開，就不會再拿 */
export function take(g: Game, id: TicketId, rand: RandInt = secureInt): Game {
  if (!canTake(g)) return g;
  return { slips: [...g.slips, { id, prize: draw(ticketOf(id), g.slips, rand) }], open: false };
}

export const reveal = (g: Game): Game => (g.open ? g : { ...g, open: true });

/** 整本刮完：手上這張先刮開，再把這一本剩下的全部刮開 */
export function finishBook(g: Game, id: TicketId, rand: RandInt = secureInt): Game {
  if (!canFinish(g, id)) return g;
  const slips = [...g.slips];
  for (let n = bookLeft(g, id); n > 0; n--) slips.push({ id, prize: draw(ticketOf(id), slips, rand) });
  return { slips, open: true };
}

export type Sum = {
  /** 幾張 */
  count: number;
  spent: number;
  back: number;
  net: number;
} & Record<Kind, number>;

/** 加總。還沒刮開的那張：錢已經花了，結果還不算 */
export function sumUp(g: Game): Sum {
  const sum: Sum = { count: g.slips.length, spent: 0, back: 0, net: 0, blank: 0, less: 0, even: 0, more: 0 };
  g.slips.forEach((s, i) => {
    const { price } = ticketOf(s.id);
    sum.spent += price;
    if (i === g.slips.length - 1 && !g.open) return;
    sum.back += s.prize;
    sum[kindOf(price, s.prize)]++;
  });
  sum.net = sum.back - sum.spent;
  return sum;
}

/** 每一種各刮了幾張，帳單上一種一行 */
export function byTicket(g: Game): { id: TicketId; count: number; spent: number; back: number }[] {
  return TICKET_IDS.map((id) => {
    const mine = g.slips.filter((s) => s.id === id);
    return { id, count: mine.length, spent: mine.length * ticketOf(id).price, back: mine.reduce((n, s) => n + s.prize, 0) };
  }).filter((r) => r.count > 0);
}

export type Row = Slip & { book: number; no: number; price: number; net: number; total: number };
/** 逐張紀錄。total 是刮到這一張為止的輸贏 */
export function rowsOf(slips: readonly Slip[]): Row[] {
  const seen = new Map<TicketId, number>();
  let total = 0;
  return slips.map((s) => {
    const { price, pack } = ticketOf(s.id);
    const n = seen.get(s.id) ?? 0;
    seen.set(s.id, n + 1);
    total += s.prize - price;
    return { ...s, book: Math.floor(n / pack) + 1, no: (n % pack) + 1, price, net: s.prize - price, total };
  });
}

// ── 存在這個分頁裡，重新整理接得回來 ──────────────────

export function pack(g: Game): string {
  return JSON.stringify({ v: 1, open: g.open, s: g.slips.map((s) => [TICKET_IDS.indexOf(s.id), s.prize]) });
}

/** 讀不懂、被改過、格式不對，一律當作沒有 */
export function unpack(text: string | null): Game | null {
  try {
    const d = JSON.parse(text ?? "null") as { v?: number; open?: unknown; s?: unknown } | null;
    if (d?.v !== 1 || !Array.isArray(d.s) || d.s.length === 0 || d.s.length > MAX_SLIPS || typeof d.open !== "boolean") return null;
    const slips = d.s.map((row: unknown): Slip => {
      const [i, prize] = row as [number, number];
      const id = TICKET_IDS[i];
      if (!id || (prize !== 0 && !ticketOf(id).tiers.some(([p]) => p === prize))) throw new Error("bad slip");
      if (prize === 0 && ticketOf(id).tiers.reduce((n, [, c]) => n + c, 0) === ticketOf(id).issued) throw new Error("no blank");
      return { id, prize };
    });
    return { slips, open: d.open };
  } catch {
    return null;
  }
}

// ── 寫成字 ────────────────────────────────────────────

export const money = (n: number) => `$${Math.abs(n).toLocaleString("en-US")}`;
/** 輸贏一定帶正負號，打平是 $0 */
export const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(n)}`;

export const LEG = { base: 70, min: 30, max: 200, step: 5 };
/** 這筆錢夠加幾次雞腿 */
export const legsFor = (net: number, price: number) => Math.floor(Math.abs(net) / price);
