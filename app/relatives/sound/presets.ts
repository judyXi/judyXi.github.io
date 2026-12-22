// 每個檔案的循環範圍是做音樂的時候一起算好的，start、end 不要手改。
// 音量和緊張層是這個遊戲自己調的，別的遊戲改版的時候，不要直接蓋過來。
import type { GameSounds, Music } from "./game-sound";

export type Preset = Omit<GameSounds, "music"> & { music: Record<"a" | "b", Music> };

export const relatives: Preset = {
  folder: "/sounds/relatives/",
  music: {
    a: {
      beat: 0.64, enter: 0.0,
      base: { file: "music-a.mp3", start: 0.12, end: 41.08 },
      layers: [
        { file: "music-a-tense1.mp3", start: 0.12, end: 5.24 },
        { file: "music-a-tense2.mp3", start: 0.12, end: 5.24 },
      ],
    },
    b: {
      beat: 0.44, enter: 0,
      base: { file: "music-b.mp3", start: 0.12, end: 28.28 },
      layers: [
        { file: "music-b-tense1.mp3", start: 0.12, end: 7.16 },
        { file: "music-b-tense2.mp3", start: 0.12, end: 7.16 },
      ],
    },
  },
  sounds: ["press", "good", "bad", "tick-last", "end", "special", "ding", "gift", "clear", "break", "doorbell", "rise", "boom", "heart"],
  // 緊張：0 暖身、1 變快、2 圍攻前後、3 圍攻和外送員、4 最後十秒
  mix: { out: 1.8, music: 0.5, layers: [[0, 0], [0.9, 0], [0.9, 0.45], [0.65, 1], [0.75, 1.1]] },
};

/** 選一個版本：pick(relatives, "b") */
export const pick = (p: Preset, version: "a" | "b"): GameSounds => ({ ...p, music: p.music[version] });
