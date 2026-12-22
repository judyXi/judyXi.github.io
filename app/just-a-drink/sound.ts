// 聲音的觸發點。遊戲只在這裡喊「現在發生了什麼」，要不要出聲、出什麼聲，都由接聲音的那一邊決定。
// 沒有人接的時候什麼都不會發生，遊戲照玩。現在接的是 audio/connect.ts。
import type { Heat, HitKind } from "./game";

export type Cue =
  /** 每按一下：擋掉、被拐到、撕貼紙、拔插頭…（streak 是連著說了幾次「不用謝謝」，可以越來越高音） */
  | { name: Exclude<HitKind, "tug">; streak: number; heat: Heat }
  /** 拉一下插頭，pull 是第幾下 */
  | { name: "tug"; pull: number; streak: number; heat: Heat }
  /** 後面有人嘆氣，heat 越高越大聲 */
  | { name: "sigh"; heat: Heat }
  /** 後面多了一個人 */
  | { name: "join"; heat: Heat }
  /** 換下一題 */
  | { name: "ask"; from: "machine" | "clerk"; heat: Heat }
  /** 後面快忍不住了 */
  | { name: "edge"; heat: Heat }
  /** 背景音樂要換氣氛：冰箱前、四段起伏、機器關掉的安靜、結完帳。push 是同一段裡又往前推了幾步 */
  | { name: "scene"; scene: Scene; push: number };
export type Scene = "shop" | Heat | "quiet" | "done";

export const CUE_EVENT = "just-a-drink:cue";
export function cue(c: Cue) {
  window.dispatchEvent(new CustomEvent<Cue>(CUE_EVENT, { detail: c }));
}
