// 背景音樂、緊張層、音效、靜音、音量。沒有外部套件。
// 幾個小遊戲都有的播放程式，這個遊戲另外加了：整體放大加防破音、五級緊張、音效升半音、最後十秒把音樂悶住。
// 別的遊戲改版的時候，不要直接蓋過來。
//
// 三個原則：
// 1. 玩家按下按鈕之前，不建立聲音、不出聲。
// 2. 聲音是加分的。載不到、被擋、瀏覽器太舊，全部安靜略過，遊戲照常，不會丟出錯誤。
// 3. 看不到這一頁就不出聲。切走、來電、鎖螢幕都停，回來從停的地方接下去。

export type SoundName =
  | "press" | "good" | "bad" | "tick-last" | "end" | "special"
  | "ding" | "gift" | "clear" | "break" | "doorbell" | "rise" | "boom" | "heart";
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
  /** 整體放大幾倍。放大之後的尖峰由 limiter 壓住，不會破音 */
  out: number;
  /** 音樂比音效小多少（倍數） */
  music: number;
  /** 每一級緊張，各層開多大 */
  layers: number[][];
};
/** music 是 null 就只有音效 */
export type GameSounds = { folder: string; music: Music | null; sounds: readonly SoundName[]; mix: Mix };
/** 0 平常，越大越緊。每一級音樂升半音，也快一點 */
export type Tension = 0 | 1 | 2 | 3 | 4;
/** up＝升幾個半音、size＝多大聲、wait＝幾秒後才響、stack＝可以跟同名的疊在一起 */
export type PlayOptions = { up?: number; size?: number; wait?: number; stack?: boolean };
export type Settings = { muted: boolean; volume: number };

/** 三個遊戲記同一份，在一個遊戲關掉聲音，另外兩個也是關的 */
export const STORAGE_KEY = "judy-games:sound:v1";
/** 玩家的音量，三個遊戲共用，所以不動它。這個遊戲要多大聲，改 presets.ts 的 mix.out */
export const DEFAULT_SETTINGS: Settings = { muted: false, volume: 0.45 };
/** 升幾個半音，播放要變成幾倍快 */
const semi = (n: number) => 2 ** (n / 12);
/** 這些音效響的時候，音樂先讓一讓：[剩幾成, 讓幾秒] */
const DUCK: Partial<Record<SoundName, [number, number]>> = {
  good: [0.5, 0.35], bad: [0.5, 0.45], special: [0.4, 0.9], end: [0.5, 1.2],
  gift: [0.5, 0.4], clear: [0.25, 1.3], break: [0.3, 0.6], doorbell: [0.15, 1.1], boom: [0.06, 0.5], heart: [0.3, 0.3],
};
/** 有明確音高的音效，跟著音樂一起升，才不會走音 */
const TUNED = new Set<SoundName>(["good", "ding", "gift", "clear", "doorbell", "rise"]);
/** 平常音樂的高音全開；最後十秒先悶到 MUFFLED_HZ，再慢慢打開 */
const OPEN_HZ = 18_000;
const MUFFLED_HZ = 520;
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

export function createGameSound(def: GameSounds) {
  let settings = DEFAULT_SETTINGS;
  let settingsRead = false;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let bus: GainNode | null = null;
  let tone: BiquadFilterNode | null = null;
  /** 最外面那道門，離開的時候關上 */
  let door: AudioParam | null = null;

  /** 音樂該不該在放（玩家按過開始，而且還沒結束） */
  let on = false;
  /** 遊戲自己暫停了 */
  let held = false;
  let tension: Tension = 0;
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

  const loudness = () => (settings.muted || held ? 0 : settings.volume * def.mix.out);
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

  /**
   * 最後一關：先用壓縮器把尖峰壓下來（它會先偷看 6 毫秒，鼓點也來得及），
   * 再加一道圓角，萬一還有衝過頭的也停在 -1 dB，不會變成破音。
   * door 是最外面那道門，離開的時候關上。
   */
  function guard(c: AudioContext): { input: AudioNode; door: AudioParam } {
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.14;
    const round = c.createWaveShaper();
    const [n, from, room] = [2048, 0.72, 0.17];
    round.curve = Float32Array.from({ length: n + 1 }, (_, i) => {
      const x = (i / n) * 2 - 1;
      const over = Math.abs(x) - from;
      return over <= 0 ? x : Math.sign(x) * (from + room * Math.tanh(over / room));
    });
    const out = c.createGain();
    limiter.connect(round);
    round.connect(out);
    out.connect(c.destination);
    return { input: limiter, door: out.gain };
  }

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
        tone = ctx.createBiquadFilter();
        tone.type = "lowpass";
        tone.frequency.value = OPEN_HZ;
        bus.connect(tone);
        tone.connect(master);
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
    clock = { at: 0, pos, rate: semi(tension) };
  }

  /** 停住整份聲音。沒響完的音效到此為止，回來才不會多響一小聲 */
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
    if (!playing.length) clock = { at: when, pos: clock.pos, rate: semi(tension) };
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

  /** 音樂先小到 part 成，過 secs 秒再回來 */
  function dip([part, secs]: [number, number]) {
    if (!ctx || !bus || !playing.length) return;
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(def.mix.music * part, t, 0.012);
    bus.gain.setTargetAtTime(def.mix.music, t + secs, 0.1);
  }

  /** 畫面縮緊的那一刻：音樂整個被悶住，過 secs 秒才慢慢打開 */
  function squeeze(secs: number) {
    if (!ctx || !tone) return;
    const t = ctx.currentTime;
    const f = tone.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(MUFFLED_HZ, t);
    f.setValueAtTime(MUFFLED_HZ, t + secs * 0.2);
    f.exponentialRampToValueAtTime(OPEN_HZ, t + secs);
  }
  function open() {
    if (!ctx || !tone) return;
    tone.frequency.cancelScheduledValues(ctx.currentTime);
    tone.frequency.setValueAtTime(OPEN_HZ, ctx.currentTime);
  }

  /** 回傳有沒有真的響 */
  function play(name: SoundName, { up = 0, size = 1, wait = 0, stack = false }: PlayOptions = {}): boolean {
    if (!ctx || !master || !bus || !audible() || ctx.state !== "running") return false;
    const buffer = buffers.get(soundFile(name));
    const at = ctx.currentTime + wait;
    // 還沒載好就不響。晚到的音效比沒有音效更奇怪
    if (!buffer || (!stack && at - (last.get(name) ?? -1) < AGAIN)) return false;
    last.set(name, at);
    try {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.playbackRate.value = semi(up + (TUNED.has(name) ? tension : 0));
      if (size === 1) s.connect(master);
      else {
        const g = ctx.createGain();
        g.gain.value = size;
        s.connect(g);
        g.connect(master);
      }
      s.onended = () => voices.delete(s);
      voices.add(s);
      s.start(at);
      const hush = DUCK[name];
      if (hush) dip([hush[0], hush[1] + wait]);
      return true;
    } catch {
      return false; // 少一聲不影響玩
    }
  }

  function setTension(next: Tension) {
    if (next === tension) return;
    tension = next;
    if (!ctx || !def.music || !playing.length) return;
    // 等到下一拍再變，才不會像跳針
    const now = ctx.currentTime + 0.03;
    const beat = def.music.beat;
    let t = clock.at; // 上一次的改變還沒發生，就一起改
    if (t <= now) {
      const wait = (beat - (position(now) % beat)) / clock.rate;
      t = now + (wait > beat / clock.rate - 0.01 ? 0 : wait);
    }
    clock = { at: t, pos: position(t), rate: semi(tension) };
    for (const p of playing) {
      p.source.playbackRate.setValueAtTime(clock.rate, t);
      if (p.layer < 0) continue;
      p.gain.gain.cancelScheduledValues(t);
      p.gain.gain.setTargetAtTime(def.mix.layers[tension][p.layer] ?? 0, t, 0.12);
    }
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
      open();
      on = true;
      held = false;
      tension = 0;
      clock = { at: 0, pos: 0, rate: 1 };
      if (settings.muted) return; // 靜音的人不用下載聲音檔
      wake(true);
      aim();
      loadAll();
      music();
    },

    play,
    setTension,
    squeeze,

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

    /** 遊戲結束：音樂像沒電一樣慢下來，接著響結束的聲音 */
    end(name: SoundName | null = "end") {
      if (ctx) {
        const t = ctx.currentTime;
        for (const p of playing) {
          const speed = p.source.playbackRate;
          speed.cancelScheduledValues(t);
          speed.setValueAtTime(clock.rate, t);
          speed.linearRampToValueAtTime(clock.rate * 0.55, t + 0.4);
          p.gain.gain.cancelScheduledValues(t);
          p.gain.gain.setTargetAtTime(0, t, 0.11);
          p.source.stop(t + 0.6);
          fading(p.source);
        }
        playing = [];
      }
      on = false;
      tension = 0;
      open();
      if (name) play(name);
    },

    /** 不玩了，回到開頭 */
    stop() {
      on = false;
      held = false;
      tension = 0;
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
