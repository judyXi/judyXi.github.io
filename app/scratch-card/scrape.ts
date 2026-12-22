// 刮塗層的沙沙聲。用雜訊現場合成，手指動得快就大聲一點、亮一點，停下來就沒聲音。
// 靜音和音量跟 game-sound.ts 同一份設定。沒有聲音也完全不影響玩。
type Settings = { muted: boolean; volume: number };

export function createScrape(settings: () => Settings) {
  let ctx: AudioContext | null = null;
  let gain: GainNode | null = null;
  let tone: BiquadFilterNode | null = null;
  let source: AudioBufferSourceNode | null = null;
  let idle: ReturnType<typeof setTimeout> | undefined;

  function noise(c: AudioContext) {
    const n = Math.floor(c.sampleRate * 1.7);
    const buffer = c.createBuffer(1, n, c.sampleRate);
    const d = buffer.getChannelData(0);
    // 一顆一顆的感覺：雜訊再乘上一層慢慢起伏的雜訊
    let grain = 0, aim = 0;
    for (let i = 0; i < n; i++) {
      if (i % 260 === 0) aim = Math.random() ** 2;
      grain += (aim - grain) * 0.012;
      d[i] = (Math.random() * 2 - 1) * (0.25 + 1.5 * grain);
    }
    for (let i = 0; i < 1200; i++) d[i] = d[i] * (i / 1200) + d[n - 1200 + i] * (1 - i / 1200);
    return buffer;
  }

  function wake() {
    if (typeof window === "undefined" || settings().muted) return;
    try {
      if (!ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        ctx = new Ctor({ latencyHint: "interactive" });
        gain = ctx.createGain();
        gain.gain.value = 0;
        tone = ctx.createBiquadFilter();
        tone.type = "bandpass";
        tone.frequency.value = 2600;
        tone.Q.value = 0.6;
        const low = ctx.createBiquadFilter();
        low.type = "highpass";
        low.frequency.value = 900;
        source = ctx.createBufferSource();
        source.buffer = noise(ctx);
        source.loop = true;
        source.loopEnd = source.buffer.duration - 0.03;
        source.connect(tone).connect(low).connect(gain).connect(ctx.destination);
        source.start();
        document.addEventListener("visibilitychange", hide);
      }
      if (ctx.state !== "running") void ctx.resume().catch(() => {});
    } catch {
      ctx = null;
    }
  }

  function hide() {
    if (document.visibilityState !== "hidden" || !ctx) return;
    // 刮到一半切走，這一下就到此為止
    gain?.gain.cancelScheduledValues(ctx.currentTime);
    gain?.gain.setValueAtTime(0, ctx.currentTime);
    void ctx.suspend().catch(() => {});
  }

  /** speed：每秒幾個像素。secs：響多久後收掉 */
  function push(level: number, freq: number, secs: number) {
    if (!ctx || !gain || !tone || settings().muted || document.visibilityState === "hidden") return;
    if (ctx.state !== "running") {
      void ctx.resume().catch(() => {});
      return;
    }
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(level * settings().volume, t, 0.012);
    gain.gain.setTargetAtTime(0, t + secs, 0.035);
    tone.frequency.setTargetAtTime(freq, t, 0.03);
    clearTimeout(idle);
    idle = setTimeout(() => void ctx?.suspend().catch(() => {}), 4000);
  }

  return {
    /** 一定要在按下或放開的當下呼叫，瀏覽器才准出聲 */
    wake,
    rub(speed: number) {
      const k = Math.min(1, speed / 1500);
      if (k > 0.02) push(0.16 + 0.55 * k, 2000 + 1700 * k, 0.05);
    },
    /** 一次短短的「沙」：貓爪揮一下、塗層整片掉下來 */
    swipe(strength = 1) {
      push(0.6 * strength, 2300 + Math.random() * 1500, 0.045 + 0.05 * strength);
    },
    destroy() {
      clearTimeout(idle);
      document.removeEventListener("visibilitychange", hide);
      try {
        source?.stop();
        void ctx?.close().catch(() => {});
      } catch {
        // 已經關了
      }
      ctx = null;
    },
  };
}
