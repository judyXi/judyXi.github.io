// 遊戲的聲音：背景音樂、緊張層、音效、靜音、音量。沒有外部套件。
//
// 三個原則：
// 1. 玩家按下按鈕之前，不建立聲音、不出聲。
// 2. 聲音是加分的。載不到、被擋、瀏覽器太舊，全部安靜略過，遊戲照常，不會丟出錯誤。
// 3. 看不到這一頁就不出聲。切走、來電、鎖螢幕都停，回來從停的地方接下去。
//
// 跟聲音包原檔不一樣的地方：
// - 同一個音效連著響，前一聲會先收掉；拉插頭那三聲也算同一個（搜尋 ringing）
// - 緊張層馬上開大，不等下一拍，才會跟畫面同時變緊；變快、升高等半拍就好，連著按也跟得上（搜尋 soon）
// - 緊張不只三級，有幾級看 mix.layers 寫了幾行
// - 音量開到一般手機遊戲那麼大，最後一關擋住衝太高的，不會破音（搜尋 guard）
// - 電不夠的時候音樂會沉一下（sag）；拔掉插頭，不到半秒就完全沒聲音（end）
// - 切走或關掉聲音的那一刻，還沒響完的到此為止，回來不會把尾巴接著放完（搜尋 leave）

export type SoundName = "press" | "good" | "bad" | "tick" | "tick-last" | "end" | "special" | "tug" | "tug-2";
/** start、end 是循環的範圍（秒）。檔案頭尾各多留了一點，不要自己改 */
export type Track = { file: string; start: number; end: number };
export type Music = {
  /** 一拍幾秒 */
  beat: number;
  /** 從循環裡的第幾秒開始播 */
  enter: number;
  base: Track;
  /** 緊張層，由淺到深 */
  layers: Track[];
};
export type Mix = {
  /** 音樂比音效小多少（倍數） */
  music: number;
  /** 由鬆到緊，每一級各層開多大 */
  layers: number[][];
  /** 整個遊戲再放大幾倍。玩家記住的音量是三個遊戲共用的，不能改，所以放在這裡 */
  out?: number;
};
/** music 是 null 就只有音效 */
export type GameSounds = { folder: string; music: Music | null; sounds: readonly SoundName[]; mix: Mix };
/** 第幾級。0 是平常，最多到 mix.layers 的最後一行 */
export type Tension = number;
export type Settings = { muted: boolean; volume: number };

/** 三個遊戲記同一份，在一個遊戲關掉聲音，另外兩個也是關的 */
export const STORAGE_KEY = "judy-games:sound:v1";
export const DEFAULT_SETTINGS: Settings = { muted: false, volume: 0.45 };
/** 每緊一級，速度快一點、音高升半音 */
const rateOf = (tension: Tension) => 2 ** (tension / 12);
/** 這些音效響的時候，音樂先讓一讓：[剩幾成, 幾秒] */
const DUCK: Partial<Record<SoundName, [number, number]>> = { good: [0.5, 0.35], bad: [0.5, 0.45], tug: [0.45, 0.4], "tug-2": [0.35, 0.5] };
/** 手只有一雙：下一把拉下去，上一把的聲音就收掉 */
const SAME: Partial<Record<SoundName, SoundName>> = { "tug-2": "tug", special: "tug" };
/** 同一個音效在這麼短的時間內只響一次，連點才不會疊成一大聲 */
const AGAIN = 0.045;
const WAKE_ON = ["pointerup", "touchend", "keydown"] as const;

type Playing = { track: Track; layer: number; source: AudioBufferSourceNode; gain: GainNode };

export function readSettings(): Settings {
  try {
    const d = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Settings> | null;
    const v = d?.volume;
    return {
      muted: typeof d?.muted === "boolean" ? d.muted : DEFAULT_SETTINGS.muted,
      volume: typeof v === "number" && v >= 0 && v <= 1 ? v : DEFAULT_SETTINGS.volume,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** 出喇叭前的最後一關：太大聲的壓下來，還是衝上去的磨圓，才不會破音。door 是最外面那道門，離開的時候關上 */
function guard(c: AudioContext): { input: AudioNode; door: AudioParam } {
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 16;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.14;
  const round = c.createWaveShaper();
  const [from, room] = [0.72, 0.17]; // 0.72 以下原封不動，再大也不會超過 0.89
  round.curve = Float32Array.from({ length: 2048 }, (_, i) => {
    const x = (i / 2047) * 2 - 1;
    const over = Math.abs(x) - from;
    return over > 0 ? Math.sign(x) * (from + room * Math.tanh(over / room)) : x;
  });
  const door = c.createGain();
  limiter.connect(round);
  round.connect(door);
  door.connect(c.destination);
  return { input: limiter, door: door.gain };
}

export function createGameSound(def: GameSounds) {
  let settings = DEFAULT_SETTINGS;
  let settingsRead = false;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let bus: GainNode | null = null;
  let door: AudioParam | null = null;

  /** 音樂該不該在放（玩家按過開始，而且還沒結束） */
  let on = false;
  /** 遊戲自己暫停了 */
  let held = false;
  let tension: Tension = 0;
  let second: number | null = null;
  /** 上一次叫醒失敗。iPhone 接完電話後偶爾會這樣，要整個重建 */
  let stuck = false;
  /** 已經叫它停了。停下來要一點時間，這段時間它還會說自己在放 */
  let asleep = false;

  let playing: Playing[] = [];
  /** 音樂走到哪裡：在 at 這個時間點，已經走了 pos 秒，之後用 rate 的速度走 */
  let clock = { at: 0, pos: 0, rate: 1 };
  const buffers = new Map<string, AudioBuffer>();
  const files = new Map<string, Promise<ArrayBuffer | null>>();
  const decoding = new Set<string>();
  const last = new Map<SoundName, number>();
  const voices = new Set<AudioBufferSourceNode>();
  /** 每個音效正在響的那一聲。好幾題連著快按，才不會好幾聲疊在一起 */
  const ringing = new Map<SoundName, { source: AudioBufferSourceNode; gain: GainNode }>();
  const watchers = new Set<() => void>();
  let suspendTimer: ReturnType<typeof setTimeout> | undefined;

  const seen = () => typeof document === "undefined" || document.visibilityState !== "hidden";
  const audible = () => !settings.muted && !held && seen();

  function known(): Settings {
    if (!settingsRead && typeof window !== "undefined") {
      settingsRead = true;
      settings = readSettings();
    }
    return settings;
  }

  function change(next: Partial<Settings>) {
    settings = { ...known(), ...next };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // 無痕模式存不了，這次有效就好
    }
    aim();
    watchers.forEach((f) => f());
  }

  const loudness = () => (settings.muted || held ? 0 : settings.volume * (def.mix.out ?? 1));
  function aim() {
    if (ctx && master) master.gain.setTargetAtTime(loudness(), ctx.currentTime, 0.03);
  }

  // ── 載入 ───────────────────────────────────────────

  const tracks = def.music ? [def.music.base, ...def.music.layers] : [];
  const soundFile = (n: SoundName) => `${n}.mp3`;

  function get(file: string): Promise<ArrayBuffer | null> {
    let p = files.get(file);
    if (!p) {
      p = fetch(def.folder + file)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null)
        .then((b) => {
          if (!b) files.delete(file); // 這次沒抓到，下次還能再試
          return b;
        });
      files.set(file, p);
    }
    return p;
  }

  function decode(c: AudioContext, bytes: ArrayBuffer): Promise<AudioBuffer | null> {
    return new Promise((done) => {
      try {
        // 舊的 Safari 只認得回呼的寫法，新的會另外回傳 Promise，兩種都接
        const p = c.decodeAudioData(bytes, done, () => done(null)) as Promise<AudioBuffer> | undefined;
        p?.then(done, () => done(null));
      } catch {
        done(null);
      }
    });
  }

  async function ready(file: string) {
    if (buffers.has(file) || decoding.has(file)) return;
    decoding.add(file);
    try {
      const bytes = await get(file);
      const c = ctx;
      const b = bytes && c ? await decode(c, bytes) : null;
      if (c) files.delete(file); // 解開之後就用不到原檔了
      if (b) buffers.set(file, b);
    } finally {
      decoding.delete(file);
    }
    if (tracks.some((t) => t.file === file)) music();
  }

  function loadAll() {
    // 音效先，玩家第一下就聽得到；音樂和緊張層隨後
    for (const f of [...def.sounds.map(soundFile), ...tracks.map((t) => t.file)]) void ready(f);
  }

  // ── 播放 ───────────────────────────────────────────

  function wake(gesture = false) {
    if (typeof window === "undefined") return;
    if (gesture && stuck && ctx) rebuild();
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        ctx = new Ctor({ latencyHint: "interactive" });
        last.clear(); // 新的一份從 0 秒開始算
        master = ctx.createGain();
        master.gain.value = loudness();
        const out = guard(ctx);
        door = out.door;
        master.connect(out.input);
        bus = ctx.createGain();
        bus.gain.value = def.mix.music;
        bus.connect(master);
        // iPhone：不搶走玩家正在聽的音樂，側邊的靜音開關也有效
        const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
        if (session) session.type = "ambient";
      } catch {
        ctx = null;
        return;
      }
      listen(true);
    }
    clearTimeout(suspendTimer);
    const c = ctx;
    if (c.state === "running" && !asleep) return;
    if (asleep && door) {
      // 壓大聲的那一關裡還留著離開前的一小截，等它流光再開門
      const t = c.currentTime;
      door.cancelScheduledValues(t);
      door.setValueAtTime(0, t);
      door.setValueAtTime(0, t + 0.02);
      door.linearRampToValueAtTime(1, t + 0.05);
    }
    asleep = false;
    if (gesture) {
      setTimeout(() => {
        if (c === ctx) stuck = audible() && c.state !== "running";
      }, 700);
    }
    try {
      c.resume().then(() => music(), () => {});
    } catch {
      // 還不能出聲，等玩家下一次按
    }
  }

  function rebuild() {
    const pos = position();
    drop();
    const old = ctx;
    ctx = null;
    stuck = false;
    asleep = false;
    try {
      void old?.close().catch(() => {});
    } catch {
      // 關不掉就算了
    }
    clock = { at: 0, pos, rate: rateOf(tension) };
  }

  /** 停住整份聲音。插頭都拔了，回來就不該再聽到剩下的那半秒 */
  function leave() {
    if (!ctx) return;
    hushVoices();
    door?.setValueAtTime(0, ctx.currentTime);
    asleep = true;
    void ctx.suspend().catch(() => {});
  }

  function sleep(fade: boolean) {
    const c = ctx;
    clearTimeout(suspendTimer);
    if (!c || !master) return;
    const off = () => {
      if (c === ctx && !audible()) leave();
    };
    if (!fade) return off();
    suspendTimer = setTimeout(off, 160);
  }

  /** 音樂現在走到第幾秒（不管循環了幾次） */
  function position(t = ctx?.currentTime ?? 0) {
    return clock.pos + Math.max(0, t - clock.at) * clock.rate;
  }

  /** 該放的音樂還沒放的，補放上去。晚載好的緊張層也會對準拍子 */
  function music() {
    const tune = def.music;
    if (!tune || !ctx || !bus || !on || !audible() || !buffers.has(tune.base.file)) return;
    const when = Math.max(ctx.currentTime + 0.04, playing.length ? clock.at : 0);
    if (!playing.length) clock = { at: when, pos: clock.pos, rate: rateOf(tension) };
    tracks.forEach((track, i) => {
      const buffer = buffers.get(track.file);
      if (!buffer || !ctx || !bus || playing.some((p) => p.track === track)) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = track.start;
      source.loopEnd = track.end;
      source.playbackRate.value = clock.rate;
      const size = track.end - track.start;
      const goal = i ? def.mix.layers[tension][i - 1] ?? 0 : 1;
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(goal, when + 0.03);
      source.connect(gain);
      gain.connect(bus);
      source.start(when, track.start + ((tune.enter + position(when)) % size));
      playing.push({ track, layer: i - 1, source, gain });
    });
  }

  /** 停掉音樂。先收小再停，才不會有喀的一聲 */
  function drop() {
    const t = ctx?.currentTime ?? 0;
    for (const p of playing) {
      try {
        p.gain.gain.cancelScheduledValues(t);
        p.gain.gain.setTargetAtTime(0, t, 0.02);
        p.source.stop(t + 0.12);
        fading(p.source);
      } catch {
        // 還沒開始就停，不要緊
      }
    }
    playing = [];
  }

  /** 正在收掉的音樂，也算還沒響完的聲音 */
  function fading(source: AudioBufferSourceNode) {
    voices.add(source);
    source.onended = () => voices.delete(source);
  }

  /** 沒響完的音效、還沒收乾淨的音樂，現在就停 */
  function hushVoices() {
    for (const v of voices) {
      try {
        v.stop();
      } catch {
        // 已經停了
      }
    }
    voices.clear();
  }

  /** 回傳有沒有真的響 */
  function play(name: SoundName): boolean {
    if (!ctx || !master || !bus || !audible() || ctx.state !== "running") return false;
    const buffer = buffers.get(soundFile(name));
    const t = ctx.currentTime;
    // 還沒載好就不響。晚到的音效比沒有音效更奇怪
    if (!buffer || t - (last.get(name) ?? -1) < AGAIN) return false;
    last.set(name, t);
    try {
      const s = ctx.createBufferSource();
      const g = ctx.createGain();
      s.buffer = buffer;
      s.connect(g);
      g.connect(master);
      const line = SAME[name] ?? name;
      const before = ringing.get(line);
      if (before && voices.has(before.source)) {
        before.gain.gain.setTargetAtTime(0, t, 0.015);
        before.source.stop(t + 0.08);
      }
      ringing.set(line, { source: s, gain: g });
      s.onended = () => voices.delete(s);
      voices.add(s);
      s.start();
      const hush = DUCK[name];
      if (hush && playing.length) {
        const low = bus.gain;
        low.cancelScheduledValues(t);
        low.setTargetAtTime(def.mix.music * hush[0], t, 0.02);
        low.setTargetAtTime(def.mix.music, t + hush[1], 0.12);
      }
      return true;
    } catch {
      return false; // 少一聲不影響玩
    }
  }

  function setTension(next: Tension) {
    if (next === tension) return;
    tension = next;
    if (!ctx || !def.music || !playing.length) return;
    // 等到下一個半拍再變，才不會像跳針
    const now = ctx.currentTime + 0.03;
    const beat = def.music.beat / 2;
    const soon = Math.max(now, clock.at);
    let t = clock.at; // 上一次的改變還沒發生，就一起改
    if (t <= now) {
      const wait = (beat - (position(now) % beat)) / clock.rate;
      t = now + (wait > beat / clock.rate - 0.01 ? 0 : wait);
    }
    clock = { at: t, pos: position(t), rate: rateOf(tension) };
    for (const p of playing) {
      p.source.playbackRate.setValueAtTime(clock.rate, t);
      if (p.layer < 0) continue;
      p.gain.gain.cancelScheduledValues(soon);
      p.gain.gain.setTargetAtTime(def.mix.layers[tension][p.layer] ?? 0, soon, 0.12);
    }
  }

  /** 電一下子不夠：音樂沉下去，又撐回來 */
  function sag(deep: number) {
    if (!ctx || !playing.length || clock.at > ctx.currentTime) return; // 正要變快，不跟它搶
    const t = ctx.currentTime;
    const { rate } = clock;
    for (const { source } of playing) {
      const speed = source.playbackRate;
      speed.cancelScheduledValues(t);
      speed.setValueAtTime(rate, t);
      speed.linearRampToValueAtTime(rate * (1 - deep), t + 0.06);
      speed.setValueAtTime(rate * (1 - deep), t + 0.2);
      speed.linearRampToValueAtTime(rate, t + 0.42);
    }
    clock = { at: t, pos: position(t) - rate * deep * 0.28, rate }; // 慢下來的那一下少走的
  }

  // ── 看不到這一頁就停 ────────────────────────────────

  const onVisible = () => (seen() ? back() : sleep(false));
  const back = () => {
    if (ctx && audible()) wake();
  };
  /** 瀏覽器有時要玩家碰一下才肯再出聲（iPhone 接完電話後就是） */
  const onTouch = () => {
    if (ctx && audible() && ctx.state !== "running") wake(true);
  };

  function listen(yes: boolean) {
    const f = yes ? "addEventListener" : "removeEventListener";
    document[f]("visibilitychange", onVisible);
    window[f]("pagehide", leave);
    window[f]("pageshow", back);
    for (const e of WAKE_ON) window[f](e, onTouch, true);
  }

  return {
    /** 按「開始」的時候呼叫，一定要直接寫在 onClick 裡。再玩一次也呼叫這個 */
    start() {
      known();
      hushVoices();
      drop();
      on = true;
      held = false;
      tension = 0;
      second = null;
      clock = { at: 0, pos: 0, rate: 1 };
      if (settings.muted) return; // 靜音的人不用下載聲音檔
      wake(true);
      aim();
      loadAll();
      music();
    },

    play,
    press: () => play("press"),
    setTension,
    sag,

    /** 有倒數的遊戲，每次時間變了就呼叫，可以每一格畫面都叫。緊張層和滴答聲會自己來 */
    timeLeft(ms: number) {
      const s = Math.ceil(ms / 1000);
      setTension(ms <= 10_000 ? 2 : ms <= 30_000 ? 1 : 0);
      if (second !== null && s < second && s >= 1 && s <= 10) play(s <= 3 ? "tick-last" : "tick");
      second = s;
    },

    /** 遊戲暫停 */
    pause() {
      if (held) return;
      held = true;
      aim();
      sleep(true);
    },

    /** 遊戲繼續。重新整理後接回上一局也用這個，一樣要寫在 onClick 裡 */
    resume() {
      known();
      held = false;
      on = true;
      if (settings.muted) return;
      wake(true);
      aim();
      loadAll();
      music();
    },

    /** 遊戲結束：音樂像突然沒電，往下掉半秒就停死，接著響結束的聲音 */
    end(name: SoundName | null = "end") {
      if (ctx) {
        const t = ctx.currentTime;
        for (const p of playing) {
          const speed = p.source.playbackRate;
          const from = speed.value;
          speed.cancelScheduledValues(t);
          speed.setValueAtTime(from, t);
          speed.exponentialRampToValueAtTime(from * 0.12, t + 0.36);
          p.gain.gain.cancelScheduledValues(t);
          p.gain.gain.setTargetAtTime(0, t + 0.14, 0.05);
          p.source.stop(t + 0.46);
          fading(p.source);
        }
        playing = [];
      }
      on = false;
      tension = 0;
      second = null;
      if (name) play(name);
    },

    /** 不玩了，回到開頭 */
    stop() {
      on = false;
      held = false;
      tension = 0;
      second = null;
      drop();
      aim();
      if (ctx && audible()) wake();
    },

    /** 靜音鈕。直接寫在 onClick 裡 */
    toggleMute() {
      const muted = !known().muted;
      change({ muted });
      if (muted) return sleep(true);
      if (held) return;
      wake(true);
      loadAll();
      music();
    },
    setVolume(volume: number) {
      if (volume >= 0 && volume <= 1) change({ volume });
    },

    /** 有空的時候先抓檔案，第一下就有聲音。不會出聲，也不會跟第一個畫面搶網路。可以不叫 */
    warm() {
      if (typeof window === "undefined" || known().muted) return;
      const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      if (net?.saveData) return;
      const go = () => {
        for (const f of [...def.sounds.map(soundFile), ...tracks.slice(0, 1).map((t) => t.file)]) if (!buffers.has(f)) void get(f);
      };
      if ("requestIdleCallback" in window) window.requestIdleCallback(go, { timeout: 4000 });
      else setTimeout(go, 1500);
    },

    /** 給 React 的 useSyncExternalStore 用 */
    subscribe(f: () => void) {
      watchers.add(f);
      return () => {
        watchers.delete(f);
      };
    },
    getSettings: known,
    getServerSettings: () => DEFAULT_SETTINGS,

    /** 離開這一頁。之後再呼叫 start() 還是能用 */
    destroy() {
      clearTimeout(suspendTimer);
      on = false;
      held = false;
      stuck = false;
      asleep = false;
      drop();
      voices.clear();
      if (!ctx) return;
      listen(false);
      void ctx.close().catch(() => {});
      ctx = null;
    },
  };
}

export type GameSound = ReturnType<typeof createGameSound>;
