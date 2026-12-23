// 「三秒台灣」的檢查：node --test scripts/three-seconds.test.mjs
import "./mini-game/ts.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { charsUsed } from "./mini-game/font.mjs";
import { BAD, GOOD, KEYS } from "./three-seconds-bots.mjs";
import { hand } from "./three-seconds-human.mjs";

const G = await import("../app/three-seconds/game.ts");
const L = await import("../app/three-seconds/levels.ts");
const T = await import("../app/three-seconds/lines.ts");
const A = await import("../app/three-seconds/art.ts");
const { posed } = await import("../app/three-seconds/pose.ts");
const { paint } = await import("../app/three-seconds/scenes.ts");
const { phrases } = await import("../app/three-seconds/Say.tsx");
const { SOUNDS } = await import("../app/three-seconds/sound/three-seconds.ts");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUB = path.join(ROOT, "public");
const IDS = L.LEVEL_IDS;
const last = (id) => T.LINES[id].why.length - 1;

/** 讓一隻手玩一關，回傳結束時的狀態。seen 每一格叫一次 */
function play(id, bot, n, seed, seen = () => {}) {
  const s = L.begin(id, G.seeded(seed), G.limitOf(n), G.hardOf(n));
  const memo = {};
  for (let i = 0; i < 400 && s.end === null; i++) {
    L.step(id, s, 1 / 60, G.paceOf(n), bot ? bot(s, memo) : [], last(id));
    seen(s);
  }
  return s;
}

// ── 每一關 ──────────────────────────────────────────
test("每一關在每一種速度都過得了：反應跟一般人差不多的手，幾乎每次都過", () => {
  for (const id of IDS) {
    for (const n of [0, 8, 20, 36, 60, 200]) {
      let ok = 0;
      for (let k = 0; k < 40; k++) if (play(id, GOOD[id], n, k * 31 + n).end === L.WIN) ok++;
      // 打蚊子後面本來就難，一次打不到要再打一次
      const want = id === "moz" && n >= 20 ? 22 : 38;
      assert.ok(ok >= want, `${T.LINES[id].name}，第 ${n} 關的速度：40 次只過 ${ok} 次`);
    }
  }
});

test("只用鍵盤也玩得過每一關", () => {
  for (const id of IDS) {
    for (const n of [0, 20]) {
      let ok = 0;
      for (let k = 0; k < 40; k++) if (play(id, KEYS[id], n, k * 17 + n).end === L.WIN) ok++;
      assert.ok(ok >= (id === "moz" ? 26 : 36), `${T.LINES[id].name}，第 ${n} 關的速度：40 次只過 ${ok} 次`);
    }
  }
});

test("每一種失敗都做得出來，說明也對得上", () => {
  for (const id of IDS) {
    assert.equal(BAD[id].length, T.LINES[id].why.length, id);
    for (const n of [0, 60]) BAD[id].forEach((bot, why) => {
      for (let k = 0; k < 12; k++) assert.equal(play(id, bot, n, k + 1).end, why, `${id} ${n} 第 ${why} 種`);
    });
  }
});

test("什麼都不做：不回訊息會過，其他都算沒過", () => {
  for (const id of IDS) assert.equal(play(id, null, 0, 3).end, id === "dont" ? L.WIN : last(id), id);
});

test("亂按亂滑五千次：不會當掉，也不會冒出沒有說明的結果", () => {
  const r = G.seeded(20);
  const KEYS = ["left", "right", "up", "go"];
  const act = () => {
    const k = Math.floor(r() * 5);
    if (k > 2) return { k: k === 3 ? "key" : "off", key: KEYS[Math.floor(r() * 4)] };
    return { k: ["down", "move", "up"][k], x: (r() - 0.2) * 700, y: (r() - 0.2) * 900 };
  };
  for (let run = 0; run < 5000; run++) {
    const id = IDS[run % 16];
    const n = Math.floor(r() * 90);
    const s = L.begin(id, G.seeded(run), G.limitOf(n), G.hardOf(n));
    for (let i = 0; i < 260; i++) {
      L.step(id, s, r() * 0.05, G.paceOf(n), r() < 0.25 ? Array.from({ length: 1 + Math.floor(r() * 4) }, act) : [], last(id));
      if (r() < 0.01) L.letGo(s);
    }
    assert.ok(s.end === L.WIN || T.LINES[id].why[s.end], `${id} 結束在 ${s.end}`);
    for (const [k, v] of Object.entries(s)) if (typeof v === "number") assert.ok(Number.isFinite(v), `${id}.${k} 變成 ${v}`);
  }
});

test("結束以後再怎麼按，結果都不會變", () => {
  for (const id of IDS) {
    for (const bot of [GOOD[id], BAD[id][0]]) {
      const s = play(id, bot, 0, 9);
      const end = s.end;
      for (let i = 0; i < 90; i++) L.step(id, s, 1 / 60, 1, [{ k: "down", x: 180, y: 220 }, { k: "up", x: 180, y: 220 }, { k: "key", key: "go" }], last(id));
      assert.equal(s.end, end, id);
    }
  }
});

test("上一關還在連點的手，不會讓「不要回」一開始就輸", () => {
  const s = L.begin("dont", G.seeded(1), 3, 0);
  for (let i = 0; i < 18; i++) L.step("dont", s, 1 / 60, 1, [{ k: "down", x: 180, y: 300 }], 0);
  assert.equal(s.end, null);
});

test("暫停的時候手一定離開了：垃圾不會自己飛出去，水會停", () => {
  const t = L.begin("truck", G.seeded(1), 3, 0);
  L.step("truck", t, 0.1, 1, [{ k: "down", x: 180, y: 380 }], 1);
  L.letGo(t);
  L.step("truck", t, 0.1, 1, [], 1);
  assert.equal(t.bag, null);
  const w = L.begin("noodle", G.seeded(1), 3, 0);
  L.step("noodle", w, 0.1, 1, [{ k: "down", x: 180, y: 380 }], 1);
  assert.ok(w.pour);
  L.letGo(w);
  assert.ok(!w.pour && !w.press);
});

test("找貓：每次都剛好一隻貓，六格都躲得到；踩地磚：每一塊都有機會是穩的", () => {
  const [cats, good] = [new Set(), new Set()];
  for (let k = 0; k < 200; k++) {
    const { spots } = L.begin("find", G.seeded(k), 3, 0);
    assert.equal(spots.filter((v) => v === 0).length, 1);
    for (const v of [1, 2, 3]) assert.ok(spots.includes(v));
    cats.add(spots.indexOf(0));
    good.add(L.begin("tile", G.seeded(k), 3, 0).good);
  }
  assert.equal(cats.size, 6);
  assert.equal(good.size, 3);
});

test("颱風公告：第一張不會就是放假，連著兩張不會一樣", () => {
  for (let k = 0; k < 200; k++) {
    const { seq, every } = L.begin("typhoon", G.seeded(k), G.limitOf(k), 0);
    assert.notEqual(seq[0], 0);
    seq.forEach((v, i) => assert.ok(T.BOARD[v] && v !== seq[i - 1], seq.join()));
    assert.ok(every >= 0.42 && seq.indexOf(0) * every < G.limitOf(k) - every, "放假太晚才出現");
  }
});

// ── 公不公平 ────────────────────────────────────────
/** 直接跳到某一關，剛開始喊指令 */
function jump(id, { n = 0, seed = 1, known = false } = {}) {
  const g = G.newRun(1, seed);
  Object.assign(g, { n, level: id, turn: 7, phase: "cue", since: 0, seen: known ? [id] : [], s: L.begin(id, g.rand, G.limitOf(n), G.hardOf(n)) });
  return g;
}
const pass = (g, until, acts = () => [], ms = 1000 / 60) => { for (let i = 0; i < 900 && !until(g); i++) G.tick(g, ms, acts(g, i)); return g; };
const down = (x, y = 300) => ({ k: "down", x, y });
const move = (x, y = 300) => ({ k: "move", x, y });
const up = (x = 180, y = 300) => ({ k: "up", x, y });
const over = (g) => g.phase === "after";
const human = (id, who, o, k) => { const h = hand(who, G.seeded(k * 7 + 3), L); return pass(jump(id, { ...o, seed: 1000 + k }), over, (g) => h(g, 1 / 60)).s.end === L.WIN; };

test("真人的手：看到 0.7～1.2 秒才動，第一次看到就幾乎都過；反應要 1.5 秒的長輩也過得了", () => {
  for (const id of IDS) for (const [who, want] of [["young", 36], ["old", 34]]) {
    let ok = 0;
    for (let k = 0; k < 40; k++) if (human(id, who, {}, k)) ok++;
    assert.ok(ok >= want, `${T.LINES[id].name}，${who}：第一次看到，40 次只過 ${ok} 次`);
  }
});

test("後面變難，但手做得到：四十關的速度，看清楚了動作又快就過得了", () => {
  for (const id of IDS) {
    let ok = 0;
    for (let k = 0; k < 40; k++) if (human(id, "young", { n: 40, known: true }, k)) ok++;
    assert.ok(ok >= 26, `${T.LINES[id].name}：40 次只過 ${ok} 次`);
  }
  // 一秒點五下就關得上電梯門
  for (const n of [0, 12, 24, 40, 200]) {
    const g = jump("lift", { n });
    pass(g, (v) => v.phase === "play");
    let at = 0.35;
    pass(g, over, (v) => { if (v.phase !== "play" || v.s.t < at) return []; at += 0.2; return [down(180, 384), up()]; });
    assert.equal(g.s.end, L.WIN, `第 ${n} 關`);
  }
});

test("喊指令的時候看到什麼就是什麼：吸管、垃圾車、蚊子不會一開始就跳到別的地方", () => {
  for (const id of ["straw", "truck", "moz"]) for (let seed = 0; seed < 30; seed++) {
    const g = jump(id, { seed });
    let x = g.s.x;
    pass(g, (v) => v.phase === "play" && v.s.t > 0.1, (v) => { assert.ok(Math.abs(v.s.x - x) < 16, `${id} 從 ${x} 跳到 ${v.s.x}`); x = v.s.x; return []; });
  }
});

test("喊指令的時候就先按住：開始以後接著算，不用放開再按一次", () => {
  // calm 設成 0，代表上一關剛點完，不會因此提早開始
  const hold = (id, acts) => { const g = jump(id, { seed: 3 }); g.calm = 0; return pass(g, (v) => v.phase === "play" && v.s.t > 0.05, (v, i) => (i === 5 ? acts : [])); };
  assert.equal(hold("cup", [down(260, 400), move(280, 400)]).s.hand, 280);
  assert.equal(hold("drip", [down(300)]).s.goal, 300);
  assert.ok(hold("noodle", [down(200)]).s.pour);
  assert.equal(hold("cup", [{ k: "key", key: "right" }]).s.dir, 1);
  assert.ok(hold("noodle", [{ k: "key", key: "go" }]).s.pour);
  const r = hold("rain", [down(68, 88)]);
  assert.ok(r.s.items[0].got !== null && r.s.press);
  const t = hold("truck", [down(180, 380)]);
  G.tick(t, 16, [move(180, 340)]);
  assert.ok(t.s.bag, "接著往上滑就丟得出去");
  // 暫停回來那一秒先按住，也一樣
  const c = jump("cup");
  pass(c, (v) => v.phase === "play" && v.s.t > 0.2);
  G.release(c);
  c.hold = 300;
  pass(c, (v) => v.hold === 0, (v, i) => (i === 3 ? [down(300, 400)] : []));
  G.tick(c, 16, []);
  assert.equal(c.s.hand, 300);
});

test("上一關還按著的手指，在這一關放開或滑動，不會丟出垃圾、倒水、踩磚", () => {
  for (const id of IDS) {
    const g = jump(id, { seed: 4 });
    g.touch = { x: 180, y: 300, turn: g.turn - 1 };
    g.calm = 0;
    pass(g, (v) => v.phase === "play" && v.s.t > 0.05);
    G.tick(g, 16, [move(180, 220)]);
    G.tick(g, 16, [up(180, 220)]);
    assert.equal(g.s.end, null, id);
    assert.ok(!g.s.bag && !g.s.pour, id);
    assert.ok(id !== "tile" || g.s.stepped === null);
  }
});

test("看懂就動手的人不用等；上一關還在連點的手、要等時機的關，都不會提早開始", () => {
  const early = (id, calm) => { const g = jump(id, { seed: 2 }); g.calm = calm; pass(g, (v) => v.since > 260, () => []); G.tick(g, 16, [down(20, 20)]); return g.phase; };
  for (const id of IDS) {
    const waits = ["dont", "nail", "bill", "typhoon"].includes(id);
    assert.equal(early(id, 5000), waits ? "cue" : early(id, 5000) === "after" ? "after" : "play", id);
    assert.equal(early(id, 0), "cue", `${id} 被上一關的連點帶著開始了`);
    if (waits) assert.equal(jump(id).s.end, null);
  }
  const s = jump("find", { seed: 2 });
  const cat = L.SPOT(s.s.spots.indexOf(0));
  pass(s, (v) => v.since > 260);
  G.tick(s, 16, [down(cat.x, cat.y), up(cat.x, cat.y)]);
  assert.equal(s.s.end, L.WIN, "喊完指令以前就找到貓，要算");
});

test("時間到的同一瞬間：丟出去的等落地，水剛好在線上就算過", () => {
  let tried = 0;
  for (let seed = 0; seed < 80; seed++) {
    const g = jump("truck", { seed });
    pass(g, (v) => v.phase === "play" && v.s.t > v.s.limit - 0.1);
    G.tick(g, 16, [down(180, 380), up(180, 340)]);
    assert.ok(g.s.bag);
    pass(g, over);
    const hit = Math.abs(g.s.bag.x - g.s.x) < L.TRUCK.half;
    assert.equal(g.s.end, hit ? L.WIN : 0, "丟出去了，不能說你沒丟");
    tried += hit ? 1 : 0;
  }
  assert.ok(tried > 30);
  const w = jump("noodle");
  pass(w, (v) => v.phase === "play");
  G.tick(w, 16, [down(200)]);
  w.s.t = w.s.limit - 0.02;
  w.s.v = L.NOODLE.line;
  pass(w, over);
  assert.equal(w.s.end, L.WIN);
});

test("慢的手機一格就收到按下、滑動、放開：每一步都要算", () => {
  const g = (id) => pass(jump(id, { seed: 6 }), (v) => v.phase === "play" && v.s.t > 0.02);
  const c = g("cup");
  G.tick(c, 100, [down(180, 400), move(240, 400), move(290, 400)]);
  assert.equal(c.s.hand, 290);
  const h = g("hong");
  G.tick(h, 16, [down(300), move(200), move(60), up(60)]);
  assert.ok(h.s.p > 0.8, `${h.s.p}`);
  const d = g("drip");
  G.tick(d, 16, [down(180), move(300)]);
  assert.equal(d.s.goal, 300);
  const t = g("truck");
  G.tick(t, 16, [down(180, 380), move(182, 300), up(182, 300)]);
  assert.ok(t.s.bag && t.s.bag.vx === 0, "拇指歪一點點，當成直直往上");
});

test("戳珍奶：看起來在封膜上面就戳得破", () => {
  for (const x of [-76, -40, 0, 60, 76]) {
    const s = L.begin("straw", G.seeded(1), 3, 0);
    s.a = Math.asin(x / L.STRAW.swing);
    L.step("straw", s, 0, 1, [down(180)], 1);
    assert.equal(s.end, L.WIN, `${x}`);
  }
});

test("搶帳單：太早拍一下還救得回來，一直亂拍救不回來；菜單來了不搶", () => {
  let menus = 0;
  for (let seed = 0; seed < 60; seed++) for (const n of [0, 20, 40]) {
    const b = L.begin("bill", G.seeded(seed), G.limitOf(n), G.hardOf(n));
    assert.ok(b.gone < b.limit, "阿姨要在時間到以前搶走");
    if (b.menu) { menus++; assert.ok(b.menu.from > 0.05 && b.menu.to < b.at - 0.15 && n > 0); }
    const run = (acts) => { const s = { ...b, cues: [] }; for (let i = 0; i < 260 && s.end === null; i++) L.step("bill", s, 1 / 60, G.paceOf(n), acts(s), 1); return s.end; };
    let once = false;
    assert.equal(run((s) => { if (!once && s.t > b.at - 0.1) { once = true; return [down(180)]; } return s.t > b.at + 0.4 ? [down(180)] : []; }), L.WIN, "拍早了，再拍一次");
    let next = 0;
    assert.equal(run((s) => { if (s.t < next) return []; next = s.t + 0.15; return [down(180)]; }), 0, "亂拍");
  }
  assert.ok(menus > 30);
});

test("手已經按下去了畫面才變：貓剛睜眼、公告剛翻走，都算有按到；真的太晚就不算", () => {
  const n = L.begin("nail", G.seeded(3), 3, 0);
  const open = n.plan.find((p) => p.eyes === "shut").until;
  const cut = (late) => { const s = { ...n, cues: [], t: open + late - 0.001 }; L.step("nail", s, 0.001, 1, [down(180)], 1); return s.end; };
  assert.equal(cut(0.1), L.WIN);
  assert.equal(cut(0.16), 0);
  const t = L.begin("typhoon", G.seeded(3), 3, 0);
  const off = (t.seq.indexOf(0) + 1) * t.every;
  const stop = (late) => { const s = { ...t, cues: [], t: off + late - 0.001 }; L.step("typhoon", s, 0.001, 1, [down(180)], 1); return s.end; };
  assert.equal(stop(0.14), L.WIN);
  assert.equal(stop(0.2), 0);
});

test("踩地磚：碰到拖鞋、旁邊的磚都不算踩下去；拖著拖鞋放上去也可以", () => {
  const s = () => { const v = L.begin("tile", G.seeded(5), 3, 0); v.good = 2; return v; };
  for (const [x, y] of [[180, 400], [-60, 220], [430, 220], [180, 40]]) {
    const v = s();
    L.step("tile", v, 0.1, 1, [down(x, y)], 1);
    L.step("tile", v, 0.1, 1, [up(x, y)], 1);
    assert.equal(v.end, null, `${x},${y}`);
  }
  const v = s();
  L.step("tile", v, 0.1, 1, [down(180, 400), move(240, 330)], 1);
  L.step("tile", v, 0.1, 1, [move(300, 240), up(300, 240)], 1);
  assert.equal(v.end, L.WIN);
});

test("挑香菜：一片一片點、一路滑過去都可以", () => {
  const s = L.begin("herb", G.seeded(5), 3, 1);
  L.step("herb", s, 0.1, 1, [down(s.leaves[0].x, s.leaves[0].y), ...s.leaves.slice(1).map((l) => move(l.x, l.y))], 0);
  assert.equal(s.end, L.WIN);
});

test("躲冷氣水：過了以後，半空中不會還有水滴往頭上掉", () => {
  for (let k = 0; k < 12; k++) {
    const s = play("drip", GOOD.drip, 0, k);
    if (s.end !== L.WIN) continue;
    L.step("drip", s, 1 / 60, 1, [], 0);
    assert.ok(s.drops.every((d) => d.y > L.DRIP.head + 60));
  }
});

test("貓會假裝要睡，菜單會先來，還有一張「不放假」：第一輪不騙人，後面才騙", () => {
  const seen = { nap: 0, no: 0 };
  for (let k = 0; k < 80; k++) for (const hard of [0, 1, 3]) {
    const limit = G.limitOf([0, 12, 0, 40][hard]);
    const n = L.begin("nail", G.seeded(k), limit, hard);
    const nap = n.plan[2].eyes === "wide";
    const no = L.begin("typhoon", G.seeded(k), limit, hard).seq.includes(5);
    if (!hard) assert.ok(!nap && !no);
    seen.nap += nap;
    seen.no += no;
    // 就算騙了一次，牠還是會在時間到以前睡著，留得下手反應的時間
    const at = n.plan.findIndex((p) => p.eyes === "shut");
    assert.ok(n.plan[at - 1].until < limit - 0.55, `${hard} ${n.plan[at - 1].until}`);
  }
  assert.ok(seen.nap > 10 && seen.no > 10, JSON.stringify(seen));
  assert.equal(T.BOARD.length, L.BOARDS);
  assert.equal(T.CHAT.length, L.CHATS);
  assert.equal(T.BYE.length, L.BYES);
  assert.ok(T.AUNT.length === 4 && T.AUNT.every((v) => v.length === L.TALKS));
});

// ── 一整局 ──────────────────────────────────────────
/** 用假的手玩一整局。plan 決定每一關要過還是要輸；ms 是一格多久 */
function whole(seed, plan, { ms = 1000 / 60, rival = null, has, peek = () => {}, max = 200_000 } = {}) {
  const g = G.newRun(1, seed, rival, has);
  let [memo, turn, news, log] = [{}, -1, [], []];
  for (let i = 0; i < max && g.phase !== "done"; i++) {
    if (g.turn !== turn) { turn = g.turn; memo = {}; log.push(g.level); if (g.news) news.push([g.n, g.news]); }
    const p = g.phase === "play" && g.s.end === null ? plan(g) : null;
    const bot = p === "good" ? GOOD[g.level] : null;
    G.tick(g, ms, bot ? bot(g.s, memo) : []);
    peek(g);
  }
  return { g, log, news };
}
const until = (n) => (g) => (g.n < n ? "good" : "idle");
/** 「不要回」什麼都不做也會過，所以真的過了幾關會多一點 */
test("三隻拖鞋掉光就結束，敗因記三個，過了幾關算得對", () => {
  const { g, log } = whole(5, until(12));
  assert.equal(g.phase, "done");
  assert.equal(g.lives, 0);
  assert.ok(g.n >= 12 && g.n <= 15, `${g.n}`);
  assert.equal(g.fails.length, 3);
  assert.equal(log.length, g.n + 3);
  assert.deepEqual(new Set(g.passed).size, g.passed.length);
  const s = G.resultOf(g);
  assert.deepEqual(s, { n: g.n, fails: g.fails });
});

test("每過四關變快，過十五關撿回一隻拖鞋（滿的時候不撿）", () => {
  const full = whole(5, until(40)).news;
  assert.deepEqual(full.slice(0, 9).map(([n]) => n), [4, 8, 12, 16, 20, 24, 28, 32, 36]);
  assert.ok(full.every(([, w]) => w === "faster"), "拖鞋滿的不用撿");
  // 先掉一隻，到十五關撿回來
  let lost = false;
  const { news, g } = whole(8, (r) => { if (r.n >= 3 && r.lives === 3 && !lost && r.level !== "dont") return "idle"; lost ||= r.lives < 3; return r.n < 18 ? "good" : "idle"; });
  assert.ok(news.some(([n, w]) => n === 15 && w === "life"), JSON.stringify(news));
  assert.equal(g.fails.length, 4, "掉過一隻、撿回來，總共可以輸四次");
});

test("剛好第十五關超過朋友：會說，拖鞋也照樣撿得回來", () => {
  let lost = false;
  const { g, news } = whole(8, (r) => { if (r.n >= 3 && r.lives === 3 && !lost && r.level !== "dont") return "idle"; lost ||= r.lives < 3; return r.n < 18 ? "good" : "idle"; }, { rival: 14 });
  assert.ok(news.some(([n, w]) => n === 15 && w === "rival"), JSON.stringify(news));
  assert.equal(g.fails.length, 4);
});

test("真人玩一整局：第一次大概一分鐘、十關上下，玩熟了會更遠", () => {
  const runs = (who, slip, again) => Array.from({ length: 40 }, (_, k) => {
    const g = G.newRun(1, 77 + k);
    if (again) g.seen = [...IDS];
    const [h, r] = [hand(who, G.seeded(k * 13 + 5), L), G.seeded(k + 999)];
    let [turn, off, ms] = [-1, false, 0];
    // 人會看錯、會恍神，越快越容易
    for (; g.phase !== "done" && ms < 600_000; ms += 20) {
      if (g.turn !== turn) { turn = g.turn; off = r() < Math.min(0.4, slip * G.speedOf(g.n) ** 2.2); }
      const a = h(g, 0.02);
      G.tick(g, 20, off && g.level !== "dont" ? [] : a);
    }
    return [g.n, ms / 1000];
  }).sort((a, b) => a[0] - b[0])[20];
  const [n, secs] = runs("young", 0.12, false);
  assert.ok(n >= 9 && n <= 20 && secs > 40 && secs < 80, `第一次：${n} 關、${secs} 秒`);
  const [more] = runs("young", 0.05, true);
  assert.ok(more > n + 5 && more < 45, `玩熟了：${more} 關`);
});

test("玩過兩局以後，前三關不再老是那五件", () => {
  const first = new Set();
  for (let seed = 0; seed < 60; seed++) first.add(G.newRun(1, seed, null, () => true, false).level);
  assert.ok(first.size >= 14, `${first.size}`);
});

test("超過朋友的那一關會說", () => {
  assert.ok(whole(5, until(9), { rival: 6 }).news.some(([n, w]) => n === 7 && w === "rival"));
  assert.ok(!whole(5, until(9), { rival: 60 }).news.some(([, w]) => w === "rival"));
});

test("越來越快，但有上限：一關不會短過一秒半", () => {
  assert.equal(G.limitOf(0), 3);
  for (let n = 1; n < 300; n++) {
    assert.ok(G.speedOf(n) >= G.speedOf(n - 1) && G.hardOf(n) >= G.hardOf(n - 1) && G.tensionOf(n) >= G.tensionOf(n - 1));
    assert.ok(G.limitOf(n) >= 1.5 && G.paceOf(n) <= 1.3);
  }
});

test("慢的手機（一秒只有 15 格）一樣玩得到二十關以上", () => {
  for (const seed of [1, 2, 3]) {
    const { g } = whole(seed, until(25), { ms: 66 });
    assert.ok(g.n >= 20, `只有 ${g.n} 關`);
  }
});

test("前三關從最好懂的裡面抽；十六關都出過才重來；剛玩過的三關不會馬上又來", () => {
  for (let seed = 0; seed < 60; seed++) {
    const { log } = whole(seed, until(46), { ms: 30 });
    assert.ok(log.slice(0, 3).every((id) => ["straw", "rain", "herb", "moz", "lift"].includes(id)), log.slice(0, 3).join());
    for (const at of [0, 16, 32]) assert.equal(new Set(log.slice(at, at + 16)).size, log.slice(at, at + 16).length, `第 ${at} 關起有重複`);
    for (let i = 1; i < log.length; i++) assert.ok(!log.slice(Math.max(0, i - 3), i).includes(log[i]), `${log[i]} 太快又出現`);
  }
});

test("網路慢：圖還沒到的關先不抽；網路斷了，用有圖的關也玩得下去", () => {
  // 一開始只有兩關有圖，玩到第三關其他的才到
  let here = ["straw", "lift"];
  const a = whole(3, until(20), { ms: 30, has: (id) => here.includes(id), peek: (g) => { if (g.n >= 2) here = IDS; } });
  assert.deepEqual(new Set(a.log.slice(0, 2)), new Set(["straw", "lift"]));
  assert.equal(new Set(a.log.slice(0, 16)).size, 16);
  // 從頭到尾只有兩關
  const b = whole(3, until(12), { ms: 30, has: (id) => ["straw", "lift"].includes(id) });
  assert.ok(b.g.n >= 12 && b.log.every((id) => ["straw", "lift"].includes(id)));
  // 一張圖都沒有也不會當掉
  assert.equal(whole(3, until(3), { ms: 30, has: () => false }).g.phase, "done");
});

test("剛從暫停回來先停一下，時間不會偷跑", () => {
  const g = G.newRun(1, 1);
  while (g.phase !== "play") G.tick(g, 16, []);
  g.hold = 900;
  for (let i = 0; i < 50; i++) G.tick(g, 16, [{ k: "down", x: 180, y: 220 }]);
  assert.equal(g.s.t, 0);
  for (let i = 0; i < 20; i++) G.tick(g, 16, []);
  assert.ok(g.s.t > 0 && g.s.t < 0.3);
});

test("一局大概多久：新手一分鐘上下，厲害的人也不會一直玩不完", () => {
  let t = 0;
  whole(4, until(9), { ms: 20, peek: () => (t += 20) });
  assert.ok(t > 25_000 && t < 75_000, `${t / 1000} 秒`);
  t = 0;
  whole(4, until(40), { ms: 20, peek: () => (t += 20) });
  assert.ok(t < 200_000, `四十關 ${t / 1000} 秒`);
});

// ── 分享 ────────────────────────────────────────────
test("分享：每一種結果傳出去都一樣，網址很短", () => {
  const all = IDS.flatMap((id) => T.LINES[id].why.map((_, why) => ({ id, why })));
  assert.equal(all.length, 26);
  all.forEach((f, i) => {
    for (const n of [0, 7, 36, G.MAX_N]) {
      const s = { n, fails: [all[(i + 5) % 26], all[(i + 11) % 26], f].slice(n % 3) };
      const code = G.encodeShare(s);
      assert.deepEqual(G.decodeShare(code), s);
      assert.ok(`${G.GAME_URL}?r=${code}`.length < 60);
      for (const tail of [" ", "。", "！」", "\n", "）🐱"]) assert.deepEqual(G.decodeShare(code + tail), s, JSON.stringify(tail));
    }
  });
});

test("亂改的網址不收：少幾個字、錯一個字，都不會冒出一張沒玩過的成績", () => {
  const good = G.encodeShare({ n: 14, fails: [{ id: "straw", why: 0 }, { id: "bill", why: 1 }, { id: "find", why: 3 }] });
  for (const bad of [null, undefined, "", "1", "2" + good.slice(1), good + "0", "1".repeat(5000), "%F0%9F", "<script>", "🐱", "1zz00zz9", good.replace(/^1/, "0")]) assert.equal(G.decodeShare(bad), null, String(bad).slice(0, 20));
  let slip = 0;
  for (let n = 0; n < good.length; n++) {
    assert.equal(G.decodeShare(good.slice(0, n)), null, `只剩前 ${n} 個字`);
    for (const ch of "0123456789abcdefghijklmnopqrstuvwxyz") if (ch !== good[n] && G.decodeShare(good.slice(0, n) + ch + good.slice(n + 1))) slip++;
  }
  assert.equal(slip, 0, "錯一個字還是收了");
});

test("下一個稱號還差幾關：每一關都說得對，最高的就不說", () => {
  assert.equal(G.nextTier(0).name, "觀光客");
  assert.equal(G.nextTier(14).from - 14, 1);
  assert.equal(G.nextTier(40), null);
});

test("稱號：從零開始，越來越高，每一段都拿得到", () => {
  assert.equal(T.TIERS[0].from, 0);
  T.TIERS.forEach((t, i) => {
    if (i) assert.ok(t.from > T.TIERS[i - 1].from);
    assert.equal(G.tierOf(t.from).name, t.name);
    if (i) assert.equal(G.tierOf(t.from - 1).name, T.TIERS[i - 1].name);
  });
  assert.equal(G.tierOf(9999).name, "阿嬤");
});

// ── 畫面 ────────────────────────────────────────────
/** 假畫筆：記下畫了哪些圖、有沒有餵進不是數字的東西 */
function pen(view, used, bad) {
  const c = new Proxy({ measureText: (t) => ({ width: [...t].length * 24 }) }, {
    get: (o, k) => o[k] ?? ((...a) => { for (const v of a) if (typeof v === "number" && !Number.isFinite(v)) bad.push(`${String(k)}(${a})`); if (k === "arcTo" && a[4] < 0) bad.push("arcTo 半徑是負的"); if (k === "ellipse" && (a[2] < 0 || a[3] < 0)) bad.push("ellipse 半徑是負的"); }),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  return { c, v: view, clock: 1.37, art: (n) => { used.add(n); return { naturalWidth: 400, naturalHeight: 500 }; } };
}
const VIEWS = [{ x0: 0, y0: -120, x1: 360, y1: 460 }, { x0: -20, y0: -60, x1: 380, y1: 448 }, { x0: -460, y0: -8, x1: 640, y1: 448 }, { x0: -900, y0: -10, x1: 1100, y1: 450 }];

test("每一關從頭畫到尾：輸贏都不會畫壞，用到的圖都有列在 USES", () => {
  for (const id of IDS) {
    const used = new Set();
    const bad = [];
    for (const n of [0, 60]) {
      for (const bot of [GOOD[id], ...BAD[id]]) {
        let i = 0;
        const s = play(id, bot, n, 6, (v) => { if (i++ % 3 === 0) paint(pen(VIEWS[i % 4], used, bad), id, v); });
        for (; s.after < 1.4; ) { L.step(id, s, 1 / 60, 1, [], last(id)); paint(pen(VIEWS[i++ % 4], used, bad), id, s); }
      }
    }
    assert.deepEqual(bad.slice(0, 3), [], id);
    assert.deepEqual([...used].sort(), [...A.USES[id]].sort(), `${id} 用到的圖和清單不一樣`);
  }
});

test("畫面裡的字，直的橫的都不會被上緣或下緣切掉", () => {
  for (const id of IDS) for (const v of VIEWS) {
    const cut = new Set();
    let [dy, up] = [0, []];
    const p = pen(v, new Set(), []);
    // 只跟著上下移動算；轉過、放大過的小字不看
    const c = {
      measureText: p.c.measureText, font: "",
      save: () => up.push(dy), restore: () => { dy = up.pop() ?? 0; }, translate: (_, y) => { dy += y; }, rotate: () => { dy = NaN; }, scale: () => { dy = NaN; },
      fillText(t, _, y) { const half = parseFloat(c.font) / 2; if (y + dy - half < v.y0 || y + dy + half > v.y1) cut.add(t); },
    };
    p.c = new Proxy(c, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, x) => { o[k] = x; return true; } });
    for (const why of [null, ...T.LINES[id].why.keys()]) paint(p, id, posed(id, why));
    play(id, GOOD[id], 0, 6, (s) => paint(p, id, s));
    assert.deepEqual([...cut], [], `${T.LINES[id].name}，畫面高 ${v.y0}～${v.y1}`);
  }
});

test("結果卡的每一種畫面都擺得出來", () => {
  for (const id of IDS) for (const why of [null, ...T.LINES[id].why.keys()]) {
    const bad = [];
    const s = posed(id, why);
    assert.equal(s.end, why);
    paint(pen(VIEWS[0], new Set(), bad), id, s);
    assert.deepEqual(bad, [], `${id} ${why}`);
  }
});

test("圖：每一張都在、沒有多的，全部加起來不到 1.2 MB，開始以前要等的不到 250 KB", async () => {
  const dir = path.join(PUB, "images", "three-seconds");
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith(".webp")).sort(), A.ART.map((n) => `${n}.webp`).sort());
  const size = (list) => list.reduce((n, f) => n + fs.statSync(path.join(dir, `${f}.webp`)).size, 0);
  assert.ok(size(A.ART) < 1.2e6, `${size(A.ART)}`);
  assert.ok(size(A.FIRST) < 250_000, `${size(A.FIRST)}`);
  assert.ok(IDS.filter((id) => A.USES[id].every((n) => A.FIRST.includes(n))).length >= 3);
  for (const n of A.ART) assert.ok((await sharp(path.join(dir, `${n}.webp`)).metadata()).hasAlpha, `${n} 沒有去背`);
  const share = await sharp(path.join(dir, "share.png")).metadata();
  assert.deepEqual([share.width, share.height], [1200, 630]);
  assert.ok(fs.statSync(path.join(dir, "share.png")).size < 300_000);
});

// ── 文字和聲音 ──────────────────────────────────────
test("文字：指令一眼看完，說明不會太長，沒有簡體字和嚇人的話", () => {
  for (const id of IDS) {
    const l = T.LINES[id];
    assert.match(l.cmd, /^[^！]{1,4}！$/, l.cmd);
    assert.ok([...l.name].length <= 5 && [...l.foe].length <= 8, id);
    for (const w of l.why) {
      assert.ok([...w].length <= 17 && w.endsWith("。"), w);
      // 橫的畫面一行放得下九個字，最長的一小句不能超過
      for (const p of phrases(w)) assert.ok([...p].length <= 10, p);
    }
  }
  assert.equal(new Set(IDS.map((id) => T.LINES[id].name)).size, 16);
  const dir = path.join(ROOT, "app", "three-seconds");
  const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => path.join(dir, f));
  const mine = fs.readdirSync(path.join(ROOT, "scripts")).filter((f) => f.startsWith("three-seconds") && f !== "three-seconds.test.mjs").map((f) => path.join(ROOT, "scripts", f));
  for (const f of [...files, ...mine]) {
    const s = fs.readFileSync(f, "utf8");
    assert.doesNotMatch(s, /死亡|癌|破財|投資|倒楣|這个|时|们|对|说/, path.basename(f));
  }
});

test("字型：頁面上每個字都在自己的字型檔裡", () => {
  const css = fs.readFileSync(path.join(ROOT, "app", "three-seconds", "font.css"), "utf8");
  const have = new Set([...css.matchAll(/U\+([0-9A-F]+)/g)].map((m) => String.fromCodePoint(parseInt(m[1], 16))));
  const miss = charsUsed("three-seconds").filter((c) => !have.has(c));
  assert.deepEqual(miss, [], "改過文字要重跑 node scripts/mini-game/font.mjs three-seconds \"Huninn Seconds\"");
  assert.ok(fs.existsSync(path.join(PUB, "fonts", "three-seconds", "OFL.txt")));
});

test("聲音：規則裡會響的每一聲都有檔案，全部不到 600 KB", () => {
  const cues = new Set(["press"]);
  const keep = (list) => list.forEach((c) => cues.add(c));
  for (const id of IDS) for (const bot of [GOOD[id], ...BAD[id]]) for (const n of [0, 60]) for (let k = 0; k < 4; k++) play(id, bot, n, k, (s) => keep(s.cues));
  let lost = false;
  whole(8, (r) => { if (r.n >= 3 && r.lives === 3 && !lost && r.level !== "dont") return "idle"; lost ||= r.lives < 3; return r.n < 18 ? "good" : "idle"; }, { rival: 5, peek: (g) => keep(g.cues) });
  const names = new Set(SOUNDS.sounds);
  assert.deepEqual([...cues].filter((c) => !names.has(c)), [], "有聲音沒做");
  assert.deepEqual([...names].filter((c) => !cues.has(c)), [], "做了沒用到的聲音");
  const dir = path.join(PUB, "sounds", "three-seconds");
  const files = [...names].map((n) => `${n}.mp3`).concat(SOUNDS.music.base.file, SOUNDS.music.layers.map((l) => l.file));
  assert.deepEqual(fs.readdirSync(dir).sort(), files.sort());
  assert.ok(files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) < 600_000);
});

test("自動測試開的瀏覽器一律靜音", () => {
  assert.match(fs.readFileSync(path.join(ROOT, "scripts", "mini-game", "browser.mjs"), "utf8"), /--mute-audio/);
});
