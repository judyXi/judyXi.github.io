// 刮開之後看到的話。每一句都照那張票真的花了多少、中多少來寫，不催人再買。
import { legsFor, money, signed, sumUp, type Game } from "./ledger";
import { kindOf, type TicketId } from "./tickets";

export const TITLE = "過年刮刮樂戒賭模擬器";
export const PAGE_URL = "https://judyxi.github.io/scratch-card";
export const FAKE = "模擬，不能兌獎";

/** 圖在 public/images/scratch-card/ */
export const ART = ["cat-leg", "leg", "coins", "wallet", "tea", "breakfast", "bento", "popcorn", "hotpot", "cans", "envelope", "shoes", "orange"] as const;
export type Art = (typeof ART)[number];
export type Said = { big: string; line: string; art: Art };

const WALLET: [Art, string] = ["wallet", "空的。跟過完年的錢包一樣。"];
/** 沒中：這筆錢本來可以是什麼 */
const BLANK: Record<TicketId, readonly [Art, string][]> = {
  p100: [
    ["tea", "這 $100 本來是一杯手搖，還能加珍珠。"],
    ["breakfast", "這 $100 本來是一份蛋餅加豆漿。"],
    ["orange", "這 $100 本來是幾顆橘子，至少會甜。"],
    WALLET,
  ],
  p200: [
    ["bento", "這 $200 本來是一個便當，還能多加一支雞腿。"],
    ["popcorn", "這 $200 本來是看電影那桶爆米花。"],
    ["tea", "這 $200 本來是兩杯手搖，還能分人喝。"],
    WALLET,
  ],
  p500: [["hotpot", "這 $500 本來是一個人好好吃一頓火鍋。"], WALLET],
  p1000: [
    ["hotpot", "這 $1,000 本來是兩個人的火鍋。"],
    ["cans", "這 $1,000 本來是一疊貓罐頭。貓都看到了。"],
    ["shoes", "這 $1,000 本來可以添一雙過年穿的新鞋。"],
    WALLET,
  ],
  p2000: [
    ["envelope", "這 $2,000 本來可以包給阿嬤，她會笑一整天。"],
    ["hotpot", "這 $2,000 本來夠全家涮一鍋。"],
    ["cans", "這 $2,000 本來是一箱貓罐頭。貓都看到了。"],
    WALLET,
  ],
};

const LESS: readonly [Art, (price: number, prize: number) => string][] = [
  ["coins", (a, b) => `恭喜中獎！然後還是虧 ${money(a - b)}。`],
  ["tea", (a, b) => `花 ${money(a)}，換回 ${money(b)}。這也叫中獎。`],
  ["wallet", (a, b) => `有中，只是錢包又少了 ${money(a - b)}。`],
];
const EVEN: readonly [Art, (price: number) => string][] = [
  ["orange", (a) => `打平。${money(a)} 出去散個步又回來了。`],
  ["coins", () => "打平。手指動了一下，錢沒動。"],
];
const MORE: readonly [Art, (gain: number) => string][] = [
  ["leg", (g) => `這張真的賺 ${money(g)}。總帳記在上面，照實算。`],
  ["coins", (g) => `這張賺 ${money(g)}。會發生，只是不常。`],
];

/** nth 是這一輪的第幾張，同一種結果才不會一直講同一句 */
export function say(id: TicketId, price: number, prize: number, nth: number): Said {
  const at = <T,>(list: readonly T[]) => list[nth % list.length];
  switch (kindOf(price, prize)) {
    case "blank": {
      const [art, line] = at(BLANK[id]);
      return { big: "沒中", line, art };
    }
    case "less": {
      const [art, f] = at(LESS);
      return { big: `中 ${money(prize)}`, line: f(price, prize), art };
    }
    case "even": {
      const [art, f] = at(EVEN);
      return { big: `中 ${money(prize)}`, line: f(price), art };
    }
    default: {
      if (prize >= 100_000) return { big: `中 ${money(prize)}`, line: "手先不要抖，這是模擬的，一毛都領不到。", art: "coins" };
      const [art, f] = at(MORE);
      return { big: `中 ${money(prize)}`, line: f(prize - price), art };
    }
  }
}

/** 賺錢的時候，帳單和分享圖都要有這一句。只看到有人賺，會以為自己也可以 */
export const othersParts = (lose: number) => ["刮一樣多的 100 個人，", `大約 ${lose} 個輸錢。`];
export const others = (lose: number) => othersParts(lose).join("");

/** 帳單上的印章 */
export const stampOf = (net: number) => [net > 0 ? "實際入帳 $0" : "實際扣款 $0", "錢還在口袋"] as const;

/** 帳單最上面那句，和雞腿那一段 */
export function verdict(net: number, legs: number): { head: string; legs: string; tail: string } {
  if (net < 0 && legs === 0) return { head: "還好是模擬的", legs: "還不夠加一次雞腿", tail: "不過錢還在口袋，再存一下就有了。" };
  if (net < 0)
    return { head: "還好是模擬的", legs: `這筆錢夠我加 ${legs.toLocaleString("en-US")} 次雞腿`, tail: "錢還在口袋，雞腿也還吃得到。" };
  if (net === 0) return { head: "打平，白忙一場", legs: "雞腿一支沒多，一支沒少", tail: "刮了這麼久，運動到的只有手指。" };
  return { head: "這次真的賺了", legs: legs === 0 ? "還不夠加一次雞腿" : `照算可以加 ${legs.toLocaleString("en-US")} 次雞腿`, tail: "不過錢是模擬的，雞腿要自己買。" };
}

/** 傳給朋友的文字，最後一定有「模擬，不能兌獎」。lose：一樣刮的 100 個人裡，大約幾個輸錢 */
export function shareText(g: Game, leg: number, lose: number): string {
  const s = sumUp(g);
  const legs = legsFor(s.net, leg);
  const end = s.net < 0 && legs === 0 ? "還好是模擬的，錢還在口袋。" : s.net < 0 ? `夠加 ${legs.toLocaleString("en-US")} 次雞腿。還好是模擬的，錢還在口袋。` : s.net > 0 ? `這次真的有賺，可惜是模擬的。${others(lose)}` : "打平，手指白動了。";
  return `我在模擬器刮了 ${s.count} 張過年刮刮樂，花 ${money(s.spent)}，拿回 ${money(s.back)}，輸贏 ${signed(s.net)}。${end}（${FAKE}）`;
}
