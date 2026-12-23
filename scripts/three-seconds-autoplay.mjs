// 在瀏覽器裡代替手指玩。每一格看一次現在的狀態，換成真的 pointer 事件丟給畫布。
// 用法：開頁面之前先 await page.eval(await autoplay())，再用 window.__auto.plan 決定每一關要過還是要怎麼失敗。
// 想看真人玩起來怎麼樣：__auto.be("young") 或 __auto.be("old")，反應和手指都跟人一樣慢、一樣歪。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** 回傳一段可以直接在頁面裡跑的程式。頁面載入前或載入後跑都可以 */
export function autoplay() {
  const levels = ts.transpileModule(fs.readFileSync(path.join(HERE, "../app/three-seconds/levels.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const bots = fs.readFileSync(path.join(HERE, "three-seconds-bots.mjs"), "utf8").replace(/^import .*$/m, "").replace(/await import\([^)]*\)/, "await import(LEVELS)");
  const human = fs.readFileSync(path.join(HERE, "three-seconds-human.mjs"), "utf8");
  return `(async () => {
    const mod = (s) => URL.createObjectURL(new Blob([s], { type: "text/javascript" }));
    const LEVELS = mod(${JSON.stringify(levels)});
    const { GOOD, BAD } = await import(mod(${JSON.stringify(bots)}.replace("LEVELS", JSON.stringify(LEVELS))));
    const { hand } = await import(mod(${JSON.stringify(human)}));
    const C = await import(LEVELS);
    const A = (window.__auto = { run: null, on: false, plan: () => "good", log: [], memo: {}, turn: -1, frames: [], human: null, be: (who) => { send("up", 180, 220); A.human = who && hand(who, Math.random, C); } });
    addEventListener("three-seconds:run", (e) => { A.run = e.detail; A.log = []; A.turn = -1; });
    let press = false;
    function send(type, x, y) {
      const cv = document.querySelector(".ts-play canvas");
      if (!cv) return;
      const m = cv.getContext("2d").getTransform(), r = cv.getBoundingClientRect(), d = cv.width / r.width;
      const o = { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, button: 0, clientX: r.left + (x * m.a + m.e) / d, clientY: r.top + (y * m.d + m.f) / d };
      cv.dispatchEvent(new PointerEvent("pointer" + type, o));
    }
    let before = performance.now();
    const loop = () => {
      const now = performance.now();
      const dt = (now - before) / 1000;
      A.frames.push(now - before);
      before = now;
      const g = A.run;
      if (g && A.human && !document.querySelector(".ts-paused")) for (const a of A.human(g, dt)) send(a.k, a.x, a.y);
      if (g && A.on && document.querySelector(".ts-play") && !document.querySelector(".ts-paused")) {
        if (g.turn !== A.turn) { A.turn = g.turn; A.memo = {}; A.log.push({ id: g.level, n: g.n }); }
        if (g.phase === "play" && g.s.end === null && !g.hold) {
          const p = A.plan(g);
          const bot = p === "good" ? GOOD[g.level] : p === "idle" ? null : BAD[g.level][p];
          for (const a of bot ? bot(g.s, A.memo) : []) { send(a.k, a.x, a.y); press = a.k !== "up"; }
        } else if (press) { press = false; send("up", 180, 220); }
      }
      requestAnimationFrame(loop);
    };
    loop();
    return true;
  })()`;
}
