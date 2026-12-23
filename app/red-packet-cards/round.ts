// 線上試玩的規則，跟印出來的免費版同一套：6 張牌、12 份加碼金、四個人。
// 座位照順時針排，下一號就是這個人的左邊：你 → 阿公 → 媽媽 → 小妹 → 你。

export type CardId = "jia2" | "nian1" | "nian4" | "yuzu1" | "manni2" | "manni6";
export const DECK: CardId[] = ["jia2", "nian1", "nian4", "yuzu1", "manni2", "manni6"];
export const POT = 12;
export const SEATS = 4;
export const YOU = 0;
/** 年紀最小的先抽，最後剩下的也從這裡開始分 */
export const YOUNGEST = 3;
export const leftOf = (seat: number) => (seat + 1) % SEATS;

/** draw：等人抽牌；act：牌翻開了，等人照著做；share：牌抽完，分剩下的；end：結束 */
export type Stage = "draw" | "act" | "share" | "end";
export type Round = {
  stage: Stage;
  /** 還沒抽的牌，第一張就是下一張 */
  deck: CardId[];
  pot: number;
  piles: number[];
  who: number;
  card: CardId | null;
  /** 這次是「再抽一張」帶來的，還是同一個人抽 */
  again: boolean;
};
export type Move = { from: number | "pot"; to: number; n: number };

export function shuffled(random: () => number = Math.random): CardId[] {
  const d = [...DECK];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export const newRound = (deck: CardId[]): Round => ({
  stage: "draw",
  deck,
  pot: POT - SEATS,
  piles: Array(SEATS).fill(1),
  who: YOUNGEST,
  card: null,
  again: false,
});

export const draw = (r: Round): Round => (r.stage === "draw" && r.deck.length ? { ...r, stage: "act", card: r.deck[0], deck: r.deck.slice(1) } : r);

/** 輪到下一位；牌抽完就去分剩下的 */
const next = (r: Round): Round =>
  r.deck.length ? { ...r, stage: "draw", card: null, again: false, who: leftOf(r.who) } : { ...r, stage: r.pot ? "share" : "end", card: null, again: false };

function settle(r: Round, moves: Move[]): Round {
  const piles = [...r.piles];
  let pot = r.pot;
  for (const m of moves) {
    if (m.from === "pot") pot -= m.n;
    else piles[m.from] -= m.n;
    piles[m.to] += m.n;
  }
  return { ...r, piles, pot };
}

/**
 * 照著牌做。partner 是「用貓語拜年」裡翻譯的那個人；skip 是蠻尼的牌不想演，說「新年快樂」拿 1 份。
 * 回傳錢怎麼搬（給動畫用），和做完之後的樣子
 */
export function act(r: Round, { partner = leftOf(r.who), skip = false } = {}): { round: Round; moves: Move[] } {
  if (r.stage !== "act" || !r.card) return { round: r, moves: [] };
  const take = (to: number, n: number): Move => ({ from: "pot", to, n });
  let moves: Move[];
  switch (r.card) {
    case "jia2":
      moves = [take(r.who, 2)];
      break;
    case "nian1":
      moves = [{ from: r.who, to: leftOf(r.who), n: r.piles[r.who] }, { from: leftOf(r.who), to: r.who, n: r.piles[leftOf(r.who)] }];
      break;
    case "nian4":
      moves = r.piles.map((n, i) => ({ from: i, to: leftOf(i), n }));
      break;
    case "yuzu1":
      if (r.deck.length) return { round: { ...r, stage: "draw", card: null, again: true }, moves: [] };
      moves = [take(r.who, 1)];
      break;
    case "manni2":
      moves = skip || partner === r.who ? [take(r.who, 1)] : [take(r.who, 1), take(partner, 1)];
      break;
    case "manni6":
      moves = [take(r.who, 1)];
  }
  return { round: next(settle(r, moves)), moves };
}

/** 中間剩下的，從年紀最小的開始往左，一人一份，拿到沒有為止 */
export function share(r: Round): { round: Round; moves: Move[] } {
  if (r.stage !== "share") return { round: r, moves: [] };
  const got = Array<number>(SEATS).fill(0);
  for (let i = 0, seat = YOUNGEST; i < r.pot; i++, seat = leftOf(seat)) got[seat]++;
  const moves = got.map((n, to): Move => ({ from: "pot", to, n })).filter((m) => m.n);
  return { round: { ...settle(r, moves), stage: "end" }, moves };
}

/** 玩完的一句話，一段一行。names 照座位排，第一個是你。有人跟你一樣多，就不能說只有你最多 */
export function ending(piles: number[], names: string[]): string[] {
  const you = piles[YOU], top = Math.max(...piles), low = Math.min(...piles);
  const same = names.filter((_, i) => i !== YOU && piles[i] === you).join("、");
  if (top === low) return [`大家都拿到 ${you} 份。`, "從來沒有這麼公平過。"];
  if (you === top) return same ? [`你和${same}都是 ${you} 份，`, "一起最多。宵夜一起請。"] : [`你拿到 ${you} 份，全桌最多。`, "宵夜你請。"];
  if (you === low) return same ? [`你和${same}都是 ${you} 份，`, "一起最少。宵夜一起挑。"] : [`你拿到 ${you} 份，全桌最少。`, "宵夜你挑。"];
  return [`你拿到 ${you} 份，`, "不多不少，最好睡。"];
}
