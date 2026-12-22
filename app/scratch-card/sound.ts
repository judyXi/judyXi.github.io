// 什麼時候響哪一個。怎麼出聲、靜音、切到背景就停，都在 game-sound.ts，那是幾個小遊戲共用的同一份，不要在這裡改。
// 按下「開始」之前不出聲。沒聲音、載不到、被關掉，都只是安靜，畫面照樣完整。
import { useSyncExternalStore } from "react";
import { createGameSound, type SoundName } from "./game-sound";
import { createScrape } from "./scrape";
import type { Kind } from "./tickets";

export type Cue = Kind | "take" | "print" | "leg" | "stamp";
const SOUND: Record<Exclude<Cue, "blank" | "less">, SoundName> = { take: "press", even: "tick", more: "good", print: "end", leg: "tick-last", stamp: "special" };

/** 沒中會連著聽很多次，三種輪流：第一次最長、最誇張，後面多半是短的 */
const SAD = ["bad", "bad-2", "bad-3", "bad-2", "bad-3"] as const;
let losses = 0;
/** 整體放大到一般手機遊戲的大小。刮的聲音本來就夠大，只放大一點，跟音效疊在一起才不會破 */
const BOOST = 2;
const SCRAPE_BOOST = 1.2;

const game = createGameSound({
  folder: "/sounds/scratch-card/",
  music: { beat: 0.58, enter: 0, base: { file: "music.mp3", start: 0.12, end: 74.36 }, layers: [] },
  sounds: ["press", "bad", "bad-2", "bad-3", "tick", "good", "special", "tick-last", "end"],
  // 刮的聲音才是主角，音樂小聲墊著就好
  mix: { music: 0.4, layers: [[], [], []] },
  duck: { bad: 0.9, "bad-2": 0.8, "bad-3": 0.7, good: 0.7, end: 0 },
  boost: BOOST,
});
const scrape = createScrape(() => {
  const s = game.getSettings();
  return { muted: s.muted, volume: Math.min(1, s.volume * SCRAPE_BOOST) };
});

let going = false;
export const sound = {
  warm: () => game.warm(),
  /** 按「開始刮」才開始有聲音。要直接寫在 onClick 裡，瀏覽器才准 */
  begin() {
    scrape.wake();
    if (going) return;
    going = true;
    losses = 0;
    game.start();
  },
  cue(name: Cue) {
    if (name === "blank" || name === "less") return game.play(SAD[losses++ % SAD.length]);
    if (name === "more") losses = 0; // 中了之後再沒中，又從最誇張的那個開始
    return game.play(SOUND[name]);
  },
  rub: scrape.rub,
  swipe: scrape.swipe,
  /** 收手：音樂像沒電一樣慢下來，接著出單 */
  settle() {
    going = false;
    game.end("end");
  },
  /** 靜音鈕。要直接寫在 onClick 裡 */
  toggle() {
    game.toggleMute();
    scrape.wake();
  },
  /** 離開這一頁 */
  leave() {
    going = false;
    game.destroy();
    scrape.destroy();
  },
};
export const useMuted = () => useSyncExternalStore(game.subscribe, game.getSettings, game.getServerSettings).muted;
