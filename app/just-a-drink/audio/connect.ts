// 把聲音接到遊戲喊出來的事件上（app/just-a-drink/sound.ts 的 "just-a-drink:cue"）。
// 遊戲怎麼判斷都不用動，這裡只聽、只放。沒看過的事件名稱一律略過，遊戲之後多加幾個也不會壞。
import { CUE_EVENT, type Cue } from "../sound";
import type { Heat } from "../game";
import { createGameSound, type SoundName } from "./game-sound";
import { drink, pick } from "./presets";

const SOUNDS: Partial<Record<Cue["name"], SoundName>> = {
  no: "good", nice: "good", lured: "bad", oops: "bad", off: "special", edge: "tick-last",
  grab: "press", next: "press", pet: "press", peel: "press", dodge: "press",
};
/** 這個遊戲自己的音量和緊張層。presets.ts 會被聲音包蓋過去，所以寫在這裡 */
const MIX = {
  music: 0.46,
  out: 1.9,
  //       輕鬆   推銷       退一樣      退兩樣     退三樣，之後一直纏    最緊
  layers: [[0, 0], [0.8, 0], [0.9, 0.3], [0.9, 0.5], [0.8, 0.7], [0.6, 1]],
};
/** 畫面第幾段 → 音樂第幾級。中間空的那幾級，留給加購那一關一樣一樣往上推 */
const LEVEL: Record<Heat, number> = { 0: 0, 1: 1, 2: 4, 3: 5 };

export function drinkSound(version: "a" | "b") {
  const sound = createGameSound({ ...pick(drink, version), sounds: [...drink.sounds, "tug", "tug-2"], mix: MIX });
  /** 現在該不該有音樂：拿了飲料到拔掉插頭之間 */
  let going = false;

  function hear(e: Event) {
    const c = (e as CustomEvent<Cue>).detail;
    if (c.name === "ask") {
      // 畫面從黃綠變橘的那一下，機器的嗶聲同時變急
      sound.play(c.heat >= 2 ? "tick-last" : "tick");
    } else if (c.name === "tug") {
      // 一下比一下用力。插頭一鬆，音樂也跟著快沒電
      sound.play(c.pull > 1 ? "tug-2" : "tug");
      sound.sag(c.pull > 1 ? 0.4 : 0.22);
    } else if (c.name !== "scene") {
      const name = SOUNDS[c.name];
      if (name) sound.play(name);
    } else if (typeof c.scene === "number") {
      going = true;
      sound.setTension(LEVEL[c.scene] + (c.scene === 1 ? c.push : 0));
    } else {
      going = false;
      if (c.scene === "quiet") sound.end(null); // 插頭拔掉，音樂跟著沒電
      else if (c.scene === "done") sound.end();
      else sound.stop();
    }
  }

  return {
    sound,
    /** 放在 useEffect 裡，回傳值就是收拾用的 */
    listen() {
      window.addEventListener(CUE_EVENT, hear);
      sound.warm();
      return () => {
        window.removeEventListener(CUE_EVENT, hear);
        going = false;
        sound.destroy();
      };
    },
    /** 拿飲料的 onClick 裡叫。瀏覽器要在這一下才准出聲 */
    start() {
      going = true;
      sound.start();
    },
    /** 每次按選項的 onClick 裡叫。重新整理接回來的那一局，靠這個在第一下接上聲音 */
    touch() {
      if (going) sound.resume();
    },
  };
}
