// 「神明還沒吃完」的配樂和音效。曲子是自己寫、自己合成的，音效有幾個用到 CC0 的真實錄音。
// 每個檔案的來源寫在 public/sounds/offering-cat-SOURCES.md。
import type { Cue } from "../game";
import type { GameSounds, SoundName } from "./game-sound";

export const SOUNDS: GameSounds = {
  folder: "/sounds/offering-cat/",
  music: {
    beat: 0.54,
    enter: 0,
    base: { file: "music.mp3", start: 0.12, end: 34.68 },
    layers: [
      { file: "music-tense1.mp3", start: 0.12, end: 8.76 },
      { file: "music-tense2.mp3", start: 0.12, end: 8.76 },
    ],
  },
  sounds: ["press", "grab", "good", "big", "hint", "look", "lucky", "bad", "ring", "serve", "agong", "toss", "end", "tick", "tick-last"],
  mix: { music: 0.55, layers: [[0, 0], [0.8, 0], [0.6, 1]] },
  duck: { good: 0.3, big: 0.5, hint: 0.35, look: 0.9, lucky: 1.1, bad: 0.8, ring: 1.1, serve: 0.35, agong: 1.3, toss: 1, end: 1.4 },
  boost: 2,
};

/** 遊戲裡發生的事，配哪個聲音 */
export const CUE_SOUND: Record<Cue, SoundName | null> = {
  grab: "grab", eat: "good", "eat-big": "big", hint: "hint", look: "look", lucky: "lucky", caught: "bad",
  ring: "ring", serve: "serve", agong: "agong", toss: "toss", end: null, out: null,
};
