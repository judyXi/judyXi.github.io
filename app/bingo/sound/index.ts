import type { GameSounds } from "./game-sound";

/**
 * 只有音效，沒有背景音樂：等倒數的時候旁邊通常已經很吵了。
 * press 蓋章、bad 把章撕起來、good 連線、special 一次連好幾條或全滿、end 撕下日曆。
 *
 * 出處：合成的部分是自己用程式算的；蓋章和紙的聲音疊了 rubberduck「100 CC0 SFX」的
 * slam_03、wooden_01、paper_02、paper_04（CC0，https://opengameart.org/content/100-cc0-sfx）。
 */
export const BINGO_SOUNDS: GameSounds = {
  folder: "/sounds/bingo/",
  music: null,
  sounds: ["press", "bad", "good", "special", "end"],
  mix: { music: 0, layers: [[], [], []] },
};
