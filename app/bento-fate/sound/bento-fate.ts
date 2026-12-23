// 「便當命盤」的配樂和音效。曲子和聲音都是自己寫、自己合成的，沒有用到別人的錄音。
import type { GameSounds } from "./game-sound";

export const SOUNDS: GameSounds = {
  folder: "/sounds/bento-fate/",
  music: {
    beat: 0.5357, enter: 0, base: { file: "music.mp3", start: 0.12, end: 34.404807 },
    layers: [{ file: "music-tense1.mp3", start: 0.12, end: 8.691202 }, { file: "music-tense2.mp3", start: 0.12, end: 8.691202 }],
  },
  sounds: [
    "press", "grab", "more2", "more3", "more4", "more5", "spill", "back", "soft", "crisp", "wet", "pour", "queue", "tick", "full", "lid", "jam", "look", "price", "reveal",
  ],
  // 平常只有主旋律；後面排到兩個人加木魚，四個人再加鼓
  mix: { music: 0.5, layers: [[0, 0], [0.7, 0], [0.8, 0.75]] },
  duck: { spill: 0.6, price: 0.7 },
  boost: 2,
};
