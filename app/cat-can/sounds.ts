// 這個遊戲的聲音表。播放器是共用的（sound/game-sound.ts），這裡只寫有哪些檔案、什麼時候響。
// 來源全部是 CC0 或自行合成，清單在 public/sounds/cat-can/SOURCES.md。
import { SEATS, type CatId } from "./cats";
import { isFair, worstOf, type Served } from "./game";
import type { GameSounds, SoundName } from "./sound/game-sound";

const NAMES = ["slice", "serve", "nope", "fair", "huh", "meow-1", "meow-2", "meow-3", "meow-4", "crash", "tick", "tick-last", "end"] as const;
type CatSound = (typeof NAMES)[number];
/** 播放器用檔名找聲音，名字可以自己取 */
export const as = (n: CatSound) => n as SoundName;

export const CAT_SOUNDS: GameSounds = {
  folder: "/sounds/cat-can/",
  music: {
    beat: 60 / 140,
    enter: 0,
    base: { file: "music.mp3", start: 0.12, end: 54.977143 },
    layers: [
      { file: "music-tense1.mp3", start: 0.12, end: 6.977143 },
      { file: "music-tense2.mp3", start: 0.12, end: 6.977143 },
    ],
  },
  sounds: NAMES.map(as),
  mix: { music: 0.6, layers: [[0, 0], [0.8, 0], [0.6, 0.9]] },
  // 貓叫和放碗是主角，響的時候音樂退一步
  duck: { serve: 0.5, huh: 0.55, "meow-1": 0.9, "meow-2": 0.9, "meow-3": 0.9, "meow-4": 0.9, crash: 1, fair: 1.2, end: 1.4 },
  boost: 2,
};

/** 四隻的叫聲不一樣 */
const VOICE = Object.fromEntries(SEATS.map((c, i) => [c, `meow-${i + 1}`])) as Record<CatId, CatSound>;

/** 貓看完碗之後的聲音 */
export function reactionSounds(s: Served): CatSound[] {
  if (isFair(s)) return ["fair"];
  const worst = worstOf(s);
  const moods = worst.map((x) => x.mood);
  if (moods.includes("flip")) return [VOICE[worst[0].cat], "crash"];
  if (moods.includes("protest")) return worst.slice(0, 2).map((x) => VOICE[x.cat]);
  return ["huh"];
}
