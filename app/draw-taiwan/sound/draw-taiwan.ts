// 「憑記憶畫台灣」的配樂和音效。曲子和聲音都是自己寫、自己合成的，沒有用到別人的錄音。
import type { GameSounds } from "./game-sound";

export const SOUNDS: GameSounds = {
  folder: "/sounds/draw-taiwan/",
  music: { beat: 0.5, enter: 0, base: { file: "music.mp3", start: 0.12, end: 32.12 }, layers: [] },
  sounds: ["press", "pen-1", "pen-2", "pen-3", "close", "small", "line", "dry", "splash", "splash-big", "count", "zoom", "good", "ok", "bad", "island", "near"],
  mix: { music: 0.5, layers: [[], [], []] },
  // 水花和拉遠的聲音是主角，響的時候音樂退一步，手機喇叭才聽得清楚
  duck: { line: 0.8, good: 1.2, ok: 0.8, bad: 1, near: 0.7, splash: 0.35, "splash-big": 0.45, count: 0.2, zoom: 0.5 },
  boost: 2,
};
