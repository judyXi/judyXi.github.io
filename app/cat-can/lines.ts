// 貓說的話，和盤子上那句結果。
import { CATS, type CatId, type Mood } from "./cats";
import { dice, isFair, listCats, worstOf, type Served } from "./game";

/** 頭上的泡泡，每隻貓下面只有一點點寬，最多五個字 */
const SAY: Record<Mood, readonly string[]> = {
  watch: [""],
  happy: ["呼嚕呼嚕", "呼嚕", "呼嚕嚕嚕", "嗯，可以"],
  smug: ["承讓", "謝啦", "嘿嘿"],
  glare: ["我數過", "嗯？", "手滑？", "……"],
  protest: ["我的呢？", "偏心！", "喵！！", "重切！", "換一碗！"],
  flip: ["不吃了！", "還我！", "哼！"],
};

export function sayOf(s: Served, cat: CatId, seed: number): string {
  const x = s.shares.find((q) => q.cat === cat);
  if (!x) return "";
  // 大家一起呼嚕，或只有最委屈的那幾隻開口，才不會吵成一團
  const speaks = isFair(s) || worstOf(s).some((w) => w.cat === cat);
  if (!speaks) return "";
  const list = SAY[x.mood];
  return list[Math.floor(dice(seed + s.n * 101 + s.shares.indexOf(x) * 13)() * list.length)];
}

/** 結果下面那句小字。一盤換一句，才不會每次都一樣 */
const AFTER = {
  fair: ["互看一眼，沒話說。", "想抗議，找不到理由。", "有貓拿鬍子量過，真的一樣。", "貓決定今天先不討厭你。", "貓很滿意，這件事不會說出去。"],
  flip: ["碗不要了。", "連碗一起還你。", "地板先吃。"],
  protest: ["記你一筆。", "已經寫進記仇簿。", "牠會記到過年。"],
  glare: ["牠有看到。", "牠沒說話，牠記得。", "牠數過了。"],
  flips: ["碗都不要了。", "地板先吃。"],
  protests: ["一次記你好幾筆。", "牠們站同一國了。"],
  glares: ["牠們都有看到。", "牠們交換了一個眼神。"],
} as const;

/** 端上桌之後，盤子上的兩行字 */
export function verdictOf(s: Served): { big: string; small: string } {
  const say = (k: keyof typeof AFTER) => AFTER[k][s.n % AFTER[k].length];
  if (isFair(s)) return { big: s.shares.every((x) => x.grams === s.fair) ? "一公克都沒差！" : "公平！", small: say("fair") };
  const worst = worstOf(s);
  const { short, mood } = worst[0];
  const kind = mood === "flip" || mood === "protest" ? mood : "glare";
  if (worst.length === 1) return { big: `${CATS[worst[0].cat].name}少 ${short} 公克`, small: say(kind) };
  return { big: `${listCats(worst.map((x) => x.cat))}，都少 ${short} 公克`, small: say(`${kind}s`) };
}
