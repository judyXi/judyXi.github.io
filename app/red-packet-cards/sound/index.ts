import type { GameSounds } from "./game-sound";

/**
 * 音樂「圍爐鑼鼓」和 press 是自己用程式合成的。good、special、end 也是合成的，
 * 另外疊了 rubberduck「100 CC0 SFX」的碗盤、彈簧、玻璃、鑼（CC0，https://opengameart.org/content/100-cc0-sfx）。
 */
export const SOUNDS: GameSounds = {
  folder: "/sounds/red-packet-cards/",
  music: { beat: 0.44, enter: 0, base: { file: "music.mp3", start: 0.12, end: 28.28 }, layers: [] },
  sounds: ["press", "good", "special", "end"],
  mix: { music: 0.4, layers: [[], [], []] },
};
