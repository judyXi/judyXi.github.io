// 考卷的聲音：什麼時候響哪一個。
// 怎麼出聲、靜音、切到背景就停，都在 components/game-sound/，
// 那是幾個小遊戲共用的程式，不要在這裡改。
// 沒聲音、載不到、被關掉，都只是安靜，畫面照樣完整。
import { useSyncExternalStore } from "react";
import { createGameSound, type SoundName, type Tension } from "@/components/game-sound/game-sound";
import { exam, pick } from "@/components/game-sound/presets";

export type Cue =
  /** 下筆 */
  | "write"
  /** 章落地：答對、答錯、連對三題以上（連蓋三下，畫面也跟著蓋三下） */
  | "stamp-right"
  | "stamp-wrong"
  | "stamp-streak"
  /** 罰款往上跳，每跳一下、跳到底 */
  | "money"
  | "money-end";
const SOUND: Record<Cue, SoundName> = { write: "press", "stamp-right": "good", "stamp-wrong": "bad", "stamp-streak": "special", money: "tick", "money-end": "tick-last" };

/** 有時鐘滴答的那首。要換成鋼琴那首：這裡改 "a"，再把 music-a 三個檔放進 public/sounds/exam/ */
const MUSIC = "b";
const open = () => createGameSound(pick(exam, MUSIC));
let game = open();

// 聲音出錯只能是安靜，不能讓章停在半空
const safe = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => {
  try {
    fn(...a);
  } catch {
    /* 沒聲音就算了 */
  }
};

let going = false;
let level: Tension = 0;
export const sound = {
  /** 網頁都載好了，有空再抓檔案。不會出聲 */
  warm: safe(() => game.warm()),
  /** 寫下第一題才開始有聲音。要直接寫在 onClick 裡，瀏覽器才准 */
  begin: safe(() => {
    if (going) return;
    going = true;
    game.start();
    game.setTension(level);
  }),
  cue: safe((name: Cue) => game.play(SOUND[name])),
  /** 等章蓋下來那一拍：心跳進來 */
  hold: safe(() => game.setTension(2)),
  /** 寫了幾題。剩最後兩題，時鐘走得比較急 */
  tense: safe((count: number, all: number) => {
    level = count < all && count >= all - 2 ? 1 : 0;
    game.setTension(level);
  }),
  /** 交卷：考場的聲音停下來，打鐘 */
  handIn: safe(() => {
    going = false;
    level = 0;
    game.end("end");
  }),
  /** 離開考卷頁：整組收掉，不在背後空轉。再進來就是新的一組 */
  stop: safe(() => {
    going = false;
    level = 0;
    game.destroy();
    game = open();
  }),
  /** 靜音鈕。要直接寫在 onClick 裡 */
  toggle: safe(() => game.toggleMute()),
};
const listen = (f: () => void) => game.subscribe(f);
const muted = () => game.getSettings().muted;
const mutedAtFirst = () => game.getServerSettings().muted;
export const useMuted = () => useSyncExternalStore(listen, muted, mutedAtFirst);
