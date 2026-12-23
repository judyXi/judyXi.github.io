// 「三秒台灣」的配樂和音效。曲子和聲音都是自己寫、自己合成的，沒有用到別人的錄音。
import type { GameSounds } from "./game-sound";

export const SOUNDS: GameSounds = {
  folder: "/sounds/three-seconds/",
  music: {
    beat: 0.4545, enter: 0, base: { file: "music.mp3", start: 0.12, end: 29.208 },
    layers: [{ file: "music-tense1.mp3", start: 0.12, end: 7.392 }, { file: "music-tense2.mp3", start: 0.12, end: 7.392 }],
  },
  sounds: [
    "press", "cue", "pass", "fail", "over", "faster", "life", "poke", "snap", "throw", "thud", "push", "cloth", "msg", "ding", "slip", "soft",
    "crash", "slap", "miss", "snip", "kick", "pluck", "step", "splash", "paper", "grab", "pour", "flip", "drip", "meow",
  ],
  // 平常只有主旋律；過八關加木魚，過二十關再加鼓
  mix: { music: 0.55, layers: [[0, 0], [0.7, 0], [0.8, 0.75]] },
  duck: { fail: 0.8, faster: 0.6, life: 0.7 },
  boost: 2,
};
