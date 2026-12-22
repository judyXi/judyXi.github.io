// 把聲音接到遊戲喊出來的事件上（cues.ts 的 "relatives:cue"）。遊戲怎麼判斷輸贏都不用動，這裡只聽、只放。
// 沒看過的事件名稱一律略過，遊戲之後多加幾個也不會壞。
import { CUE_EVENT, type Cue, type CueDetail } from "../cues";
import { createGameSound, type PlayOptions, type SoundName, type Tension } from "./game-sound";
import { pick, relatives } from "./presets";

type Heat = 0 | 1 | 2 | 3;
type Note = [SoundName, PlayOptions?];

/** 最後十秒，音樂悶住之後多久全部打開 */
const OPEN_SECS = 8;

/** 音樂和畫面看同一個 heat，所以會同時變緊；最後十秒再多一級 */
export const tensionOf = (heat: Heat, final: boolean): Tension => (final ? 4 : heat);

/** 同一瞬間有好幾件事，只留最重要的那一聲。左邊的在，右邊的就不響 */
const INSTEAD: [Cue, Cue[]][] = [
  ["cat", ["good"]],
  ["gift", ["good"]],
  ["break", ["bad"]],
  ["clear", ["gift"]],
  ["sent", ["gift"]],
  ["final", ["beat"]],
];

/** 這一瞬間要放哪些聲音。streak＝這次連問已經連擋幾句，secs＝剩幾秒 */
export function notesOf({ cues, streak, secs, endless }: Pick<CueDetail, "cues" | "streak" | "secs" | "endless">): Note[] {
  const skip = new Set(INSTEAD.flatMap(([a, b]) => (cues.includes(a) ? b : [])));
  const beat = 0.8 + (10 - secs) * 0.045;
  const map: Record<Cue, Note[]> = {
    press: [["press"]],
    good: [["good"]],
    bad: [["bad"]],
    cat: [["special"]],
    gift: [["gift", { wait: 0.08 }]],
    break: [["break"]],
    clear: [["clear", { wait: 0.16 }]],
    bell: [["doorbell"]],
    sent: [["gift", { wait: 0.16 }]],
    siege: [["tick-last"], ["tick-last", { up: 1, wait: 0.15 }], ["tick-last", { up: 2, wait: 0.3 }]],
    door: [["tick-last"]],
    brace: [["rise"]],
    final: [["boom"]],
    beat: [["heart", { size: beat }]],
    // 最後三秒，心跳快一倍
    "beat-last": [["heart", { size: beat }], ["heart", { size: beat * 0.9, wait: 0.5 }]],
    end: [],
    block: block(streak, endless),
  };
  return cues.filter((c) => !skip.has(c)).flatMap((c) => map[c] ?? []);
}

/**
 * 連擋的叮聲，一次比一次高半音。
 * 下桌前那段可以擋二十幾句，一直往上會尖到刺耳，所以高的慢慢變小、低八度的慢慢變大：聽起來永遠在往上爬，其實繞著走。
 */
function block(streak: number, endless: boolean): Note[] {
  const n = Math.max(0, streak - 1);
  if (!endless) return [["ding", { up: n }]];
  const up = n % 12;
  if (!up) return [["ding"]];
  return [["ding", { up, size: Math.sqrt(1 - up / 12) }], ["ding", { up: up - 12, size: Math.sqrt(up / 12), stack: true }]];
}

export function relativesSound(version: "a" | "b") {
  const sound = createGameSound(pick(relatives, version));
  let going = false;
  return {
    /** 給 <SoundButton sound={…}> 用 */
    sound,
    /** 放在 useEffect 裡，回傳值就是收拾用的 */
    listen() {
      const on = (e: Event) => {
        const detail = (e as CustomEvent<CueDetail>).detail;
        const { cues, heat, final } = detail;
        if (heat !== null && !going) {
          going = true;
          sound.start(); // 這個事件是在「開始」的 onClick 裡面喊的，瀏覽器准
        }
        if (heat !== null) sound.setTension(tensionOf(heat, final));
        if (cues.includes("end")) sound.end();
        else for (const [name, how] of notesOf(detail)) sound.play(name, how);
        if (cues.includes("final")) sound.squeeze(OPEN_SECS);
        if (heat === null) {
          if (going && !cues.includes("end")) sound.stop(); // 玩到一半不玩了
          going = false;
        }
      };
      window.addEventListener(CUE_EVENT, on);
      sound.warm();
      return () => {
        window.removeEventListener(CUE_EVENT, on);
        going = false;
        sound.destroy();
      };
    },
    /** 遊戲暫停的時候叫 */
    pause: sound.pause,
    /** 「回座繼續」的 onClick 裡叫，把現在這局的 heatOf 和是不是最後十秒傳進來 */
    resume(heat: Heat, final: boolean) {
      going = true;
      sound.setTension(tensionOf(heat, final));
      sound.resume();
    },
  };
}
