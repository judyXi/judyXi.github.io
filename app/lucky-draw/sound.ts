// 抽獎和遊戲的聲音：什麼時候響哪一個。怎麼出聲、靜音、切到背景就停，都在 game-sound.ts。
// 聲音是 CC0 樂器錄音加自己合成的，來源在 public/sounds/lucky-draw/SOURCES.md。
// 沒聲音、載不到、被關掉，都只是安靜，畫面照樣看得懂。
import { useSyncExternalStore } from "react";
import { createGameSound, type GameSounds, type Tension } from "./game-sound";

const loop = (file: string, end: number) => ({ file: `${file}.mp3`, start: 0.12, end });
const def: GameSounds = {
  folder: "/sounds/lucky-draw/",
  music: { beat: 0.4, enter: 0, base: loop("music", 9.72), layers: [loop("music-tense1", 1.72), loop("music-tense2", 1.72)] },
  sounds: ["press", "good", "bad", "tick", "tick-last", "end", "special"],
  mix: { music: 0.9, layers: [[0, 0], [0.75, 0], [0.7, 0.9]] },
};
const drums = createGameSound(def);
/** 遊戲只要音效，不要鼓聲 */
const table = createGameSound({ ...def, music: null });
const both = [drums, table];

export const sound = {
  warm: () => drums.warm(),
  // 抽獎。roll 要直接寫在按下去的那個動作裡，瀏覽器才准出聲
  roll() {
    drums.start();
    drums.play("press");
  },
  tense: (t: Tension) => drums.setTension(t),
  /** 鼓聲收掉，準備翻牌 */
  hush: () => drums.end(null),
  /** 沒有前面的鼓聲、直接揭曉時，先把聲音叫醒 */
  wake() {
    drums.start();
    drums.end(null);
  },
  flip: (last: boolean) => drums.play(last ? "tick-last" : "tick"),
  win: () => drums.end("end"),
  stop: () => both.forEach((s) => s.stop()),
  // 遊戲。start 一樣要寫在按下去的動作裡
  start: () => table.start(),
  press: () => table.play("press"),
  good: () => table.play("good"),
  bad: () => table.play("bad"),
  hit: () => table.play("tick"),
  boom: () => table.play("special"),
  /** 時間到，短短一聲。不用 end：那是抽中大獎的銅管和禮炮，每一輪都放會太長又嚇人 */
  over: () => table.play("bad"),
  timeLeft: (ms: number) => table.timeLeft(ms),
  // 靜音、音量：兩邊一起
  toggle() {
    drums.toggleMute();
    // 兩份讀的是同一個設定。第二份如果剛剛才讀到新的，就不要再切一次
    if (table.getSettings().muted !== drums.getSettings().muted) table.toggleMute();
  },
  volume: (v: number) => both.forEach((s) => s.setVolume(v)),
};
export const useSound = () => useSyncExternalStore(drums.subscribe, drums.getSettings, drums.getServerSettings);
