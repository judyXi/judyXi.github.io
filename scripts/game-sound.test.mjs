// 小遊戲的聲音：還在響的時候切走或關掉聲音，回來不會把尾巴放完。不用瀏覽器，不會出聲。
//   node --test scripts/game-sound.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// 每個遊戲各帶一份，新的遊戲放進來就會一起檢查
const copies = ["app", "components"]
  .flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true }).map((f) => path.join(d, String(f))))
  .filter((f) => path.basename(f) === "game-sound.ts")
  .map((f) => f.replaceAll("\\", "/"));

const nap = (ms) => new Promise((r) => setTimeout(r, ms));
/** 等到為止，電腦忙的時候才不會誤判 */
async function until(ok, what) {
  for (let i = 0; i < 400; i++) {
    if (ok()) return;
    await nap(10);
  }
  assert.fail(`等不到${what}`);
}

/** 假的喇叭：只記誰在響、門開著還是關著 */
function fakeBrowser() {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const all = { sources: [], contexts: [], page };
  const param = (value = 1) => ({
    value, plan: [],
    setValueAtTime(v) { this.plan.push(v); this.value = v; },
    linearRampToValueAtTime(v) { this.plan.push(v); this.value = v; },
    setTargetAtTime(v) { this.plan.push(v); this.value = v; },
    cancelScheduledValues() { this.plan = []; },
  });
  class Node { constructor(c) { this.context = c; this.to = []; } connect(n) { this.to.push(n); return n; } }
  class Source extends Node {
    constructor(c) { super(c); this.playbackRate = param(); this.stopped = null; all.sources.push(this); }
    start() { this.started = true; }
    stop(t = 0) { this.stopped = t; }
  }
  class AudioContext {
    constructor() { this.state = "suspended"; this.currentTime = 1; this.sampleRate = 48000; this.destination = new Node(this); all.contexts.push(this); }
    createGain() { return Object.assign(new Node(this), { gain: param() }); }
    createDynamicsCompressor() { const n = new Node(this); for (const k of ["threshold", "knee", "ratio", "attack", "release"]) n[k] = param(0); return n; }
    createWaveShaper() { return new Node(this); }
    createBiquadFilter() { return Object.assign(new Node(this), { frequency: param(), Q: param(), gain: param() }); }
    createBufferSource() { return new Source(this); }
    decodeAudioData() { return Promise.resolve({ duration: 3 }); }
    resume() { this.state = "running"; return Promise.resolve(); }
    // 真的瀏覽器也是這樣：叫它停，要過一下才真的停
    async suspend() { this.asked = true; await nap(5); this.state = "suspended"; }
    close() { return Promise.resolve(); }
  }
  const store = new Map();
  const win = Object.assign(new EventTarget(), { AudioContext, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } });
  Object.assign(globalThis, { window: win, document: page, fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) });
  all.see = (v) => { page.visibilityState = v; page.dispatchEvent(new Event("visibilitychange")); };
  /** 最靠近喇叭的那道門 */
  all.door = () => {
    const c = all.contexts.at(-1);
    let n = all.sources.at(-1);
    while (n.to[0] && n.to[0] !== c.destination) n = n.to[0];
    assert.equal(n.to[0], c.destination, "接得到喇叭");
    return n.gain;
  };
  return all;
}

const track = (file) => ({ file, start: 0, end: 2 });
const DEF = {
  folder: "/x/", sounds: ["press", "good", "special", "end"],
  music: { beat: 0.5, enter: 0, base: track("m.mp3"), layers: [track("m1.mp3"), track("m2.mp3")] },
  mix: { music: 0.6, out: 1, layers: [[0, 0], [0.5, 0], [0.5, 0.5]] },
};

test("找得到每個遊戲的聲音", () => assert.ok(copies.length >= 4, copies.join()));

for (const file of copies) {
  const ways = {
    切走: [(b) => b.see("hidden"), (b) => b.see("visible")],
    離開這一頁: [() => window.dispatchEvent(new Event("pagehide")), () => window.dispatchEvent(new Event("pageshow"))],
    關掉聲音: [(b, s) => s.toggleMute(), (b, s) => s.toggleMute()],
  };
  for (const [how, [away, back]] of Object.entries(ways)) {
    test(`${file}：${how}再回來，沒響完的音效不會接著響`, async () => {
      const b = fakeBrowser();
      const { createGameSound } = await import(pathToFileURL(path.join(ROOT, file)).href);
      const s = createGameSound(DEF);
      s.start();
      await until(() => b.sources.filter((x) => x.loop).length === 3, "音樂開始");
      await until(() => s.play("special"), "音效載好");
      const effect = b.sources.at(-1);
      const music = b.sources.filter((x) => x.loop && x.stopped === null);
      assert.ok(music.length, "音樂在放");

      away(b, s);
      await until(() => b.contexts[0].state === "suspended", "停住");
      assert.notEqual(effect.stopped, null, "沒響完的音效到此為止");
      assert.equal(b.door().value, 0, "門關上");

      back(b, s);
      await until(() => b.contexts[0].state === "running", "回來");
      assert.equal(b.door().value, 1, "門打開");
      assert.ok(music.every((x) => x.stopped === null), "音樂從停的地方接下去");
      s.destroy();
    });
  }

  test(`${file}：還沒停好就回來，也接得回去`, async () => {
    const b = fakeBrowser();
    const { createGameSound } = await import(pathToFileURL(path.join(ROOT, file)).href);
    const s = createGameSound(DEF);
    s.start();
    await until(() => s.play("good"), "音效載好");
    b.see("hidden");
    assert.equal(b.contexts[0].state, "running", "還沒真的停");
    let again = 0;
    const resume = b.contexts[0].resume;
    b.contexts[0].resume = function () { again++; return resume.call(this); };
    b.see("visible");
    assert.equal(again, 1, "有再叫它一次");
    assert.equal(b.door().value, 1);
    s.destroy();
  });
}
