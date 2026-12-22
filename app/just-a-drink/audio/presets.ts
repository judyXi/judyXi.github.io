// 這個檔案是 make/build.py 產生的，數字不要手改。
import type { GameSounds, Music } from "./game-sound";

export type Preset = Omit<GameSounds, "music"> & { music: Record<"a" | "b", Music> };

/** 過年親戚連環問 */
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
  sounds: ["press", "good", "bad", "tick", "tick-last", "end", "special"],
  mix: { music: 0.5, layers: [[0, 0], [0.9, 0], [0.65, 1]] },
};

/** 我只是想買個東西 */
export const drink: Preset = {
  folder: "/sounds/drink/",
  music: {
    a: {
      beat: 0.666667, enter: 9.3333,
      base: { file: "music-a.mp3", start: 0.12, end: 33.453333 },
      layers: [
        { file: "music-a-tense1.mp3", start: 0.12, end: 5.453333 },
        { file: "music-a-tense2.mp3", start: 0.12, end: 5.453333 },
      ],
    },
    b: {
      beat: 0.5, enter: 0,
      base: { file: "music-b.mp3", start: 0.12, end: 32.12 },
      layers: [
        { file: "music-b-tense1.mp3", start: 0.12, end: 4.12 },
        { file: "music-b-tense2.mp3", start: 0.12, end: 4.12 },
      ],
    },
  },
  sounds: ["press", "good", "bad", "tick", "tick-last", "end", "special"],
  mix: { music: 0.45, layers: [[0, 0], [0.8, 0], [0.6, 0.9]] },
};

/** 台灣生活罰單考卷 */
export const exam: Preset = {
  folder: "/sounds/exam/",
  music: {
    a: {
      beat: 0.72, enter: 20.16,
      base: { file: "music-a.mp3", start: 0.12, end: 23.16 },
      layers: [
        { file: "music-a-tense1.mp3", start: 0.12, end: 5.88 },
        { file: "music-a-tense2.mp3", start: 0.12, end: 5.88 },
      ],
    },
    b: {
      beat: 0.5, enter: 0,
      base: { file: "music-b.mp3", start: 0.12, end: 32.12 },
      layers: [
        { file: "music-b-tense1.mp3", start: 0.12, end: 4.12 },
        { file: "music-b-tense2.mp3", start: 0.12, end: 4.12 },
      ],
    },
  },
  sounds: ["press", "good", "bad", "tick", "tick-last", "end", "special"],
  mix: { music: 0.4, layers: [[0, 0], [0.8, 0], [0.6, 0.95]] },
};

/** 選一個版本：pick(relatives, "b") */
export const pick = (p: Preset, version: "a" | "b"): GameSounds => ({ ...p, music: p.music[version] });
