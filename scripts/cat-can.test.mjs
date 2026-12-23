// 四隻貓分罐頭：切肉的面積、分給誰、記仇、結局。跑法：node --test scripts/cat-can.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import "./cat-can-ts.mjs";

const { areaOf, centerOf, cut, inside, labelSpot, makePiece, smooth } = await import("../app/cat-can/slice.ts");

const near = (a, b, e = 0.02, msg) => assert.ok(Math.abs(a - b) <= e, `${msg ?? ""} ${a} 應該是 ${b}`);
const total = (ps) => ps.reduce((s, p) => s + areaOf(p), 0);
const sizes = (ps) => ps.map(areaOf).sort((a, b) => a - b);
const square = () => [makePiece([[0, 0], [100, 0], [100, 100], [0, 100]])];
/** ㄇ字形：開口朝下，寬 100，兩條腿各寬 30 */
const arch = () => [makePiece([[0, 0], [100, 0], [100, 100], [70, 100], [70, 40], [30, 40], [30, 100], [0, 100]])];
/** 100×100 中間挖掉 40×40 */
const donut = () => [makePiece([[0, 0], [100, 0], [100, 100], [0, 100]], [[[30, 30], [70, 30], [70, 70], [30, 70]]])];
/** 固定亂數，每次測的都一樣 */
const rand = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test("平分：正方形從中間切，兩塊一樣大", () => {
  const r = cut(square(), [50, -10], [50, 110], 1);
  assert.equal(r.kind, "cut");
  assert.equal(r.pieces.length, 2);
  sizes(r.pieces).forEach((a) => near(a, 5000));
});
test("偏切：切在三成的地方，就是 3000 和 7000", () => {
  const [a, b] = sizes(cut(square(), [30, -10], [30, 110], 1).pieces);
  near(a, 3000);
  near(b, 7000);
});
test("斜切：對角線切成兩個三角形，剛好壓過兩個角也不會壞", () => {
  const r = cut(square(), [-10, -10], [110, 110], 1);
  assert.equal(r.pieces.length, 2);
  sizes(r.pieces).forEach((a) => near(a, 5000, 0.5));
});
test("沿邊切：線壓在邊上、或只刮到一點，肉原封不動", () => {
  for (const x of [0, 100, 0.5, 99.5]) {
    const r = cut(square(), [x, -10], [x, 110], 200);
    assert.equal(r.pieces.length, 1, `x=${x}`);
    near(total(r.pieces), 10000);
    assert.notEqual(r.kind, "cut");
  }
});
test("劃過凹口：一刀切過ㄇ字的兩條腿變三塊，加起來還是一整份", () => {
  const r = cut(arch(), [-10, 70], [110, 70], 1);
  assert.equal(r.pieces.length, 3);
  near(total(r.pieces), 7600);
  sizes(r.pieces).slice(0, 2).forEach((a) => near(a, 900));
});
test("凹口只劃一條腿：另一條腿不受影響", () => {
  const r = cut(arch(), [-10, 70], [50, 70], 1);
  assert.equal(r.pieces.length, 2);
  near(sizes(r.pieces)[0], 900);
});
test("沒劃到底不算切斷；沒碰到肉也沒事", () => {
  assert.equal(cut(square(), [50, -10], [50, 40], 1).kind, "short");
  assert.equal(cut(square(), [50, -10], [50, 55], 1).kind, "cut");
  assert.equal(cut(square(), [150, -10], [150, 110], 1).kind, "miss");
  assert.equal(cut(square(), [50, 50], [50, 50], 1).kind, "miss");
  assert.equal(cut(square(), [NaN, 50], [50, 50], 1).kind, "miss");
});
test("十字兩刀變四塊", () => {
  const one = cut(square(), [50, -20], [50, 120], 1).pieces;
  const two = cut(one, [-20, 50], [120, 50], 1).pieces;
  assert.equal(two.length, 4);
  two.forEach((p) => near(areaOf(p), 2500));
});
test("甜甜圈：一刀只切斷一邊還是一塊，切斷兩邊才變兩塊", () => {
  const half = cut(donut(), [50, -10], [50, 50], 1);
  assert.equal(half.kind, "cut");
  assert.equal(half.pieces.length, 1);
  near(total(half.pieces), 8400);
  const rest = cut(half.pieces, [50, 50], [50, 110], 1);
  assert.equal(rest.pieces.length, 2);
  rest.pieces.forEach((p) => near(areaOf(p), 4200));
  const whole = cut(donut(), [50, -10], [50, 110], 1);
  assert.equal(whole.pieces.length, 2);
  whole.pieces.forEach((p) => near(areaOf(p), 4200));
});
test("亂切一萬刀以上：肉不會變多也不會變少，每塊都是正的，標籤都在肉上", () => {
  const r = rand(7);
  const starts = [square, arch, donut, () => [makePiece(smooth([[0, 20], [40, 0], [60, 40], [100, 10], [90, 70], [110, 100], [50, 80], [20, 110], [30, 60]]))]];
  let done = 0;
  for (let i = 0; i < 1600; i++) {
    let ps = starts[i % starts.length]();
    const all = total(ps);
    const min = all * 0.015;
    for (let k = 0; k < 7; k++) {
      // 一半的刀沿著整數格走，專門去撞轉角和舊刀口
      const v = () => (r() < 0.5 ? Math.round(r() * 14 - 2) * 10 : r() * 140 - 20);
      const before = ps.length;
      const res = cut(ps, [v(), v()], [v(), v()], min);
      done++;
      near(total(res.pieces), all, all * 1e-6, `第 ${i} 塊第 ${k} 刀`);
      assert.ok(res.pieces.length >= before);
      if (res.kind !== "cut") assert.equal(res.pieces.length, before);
      assert.ok(res.pieces.every((p) => areaOf(p) >= min * 0.999), "有碎屑");
      assert.equal(new Set(res.pieces.map((p) => p.id)).size, res.pieces.length);
      ps = res.pieces;
    }
    for (const p of ps) {
      assert.ok(inside(p, labelSpot(p)), "標籤跑到肉外面");
      assert.ok(centerOf(p).every(Number.isFinite));
    }
  }
  assert.ok(done > 10000);
});

// ── 規則 ─────────────────────────────────────────────

const game = await import("../app/cat-can/game.ts");
const { CATS, SEATS, MOODS, catImage } = await import("../app/cat-can/cats.ts");
const { SHAPES, getShape, plateMeat } = await import("../app/cat-can/shapes.ts");
const { plan } = await import("./cat-can-robot.mjs");
const { newGame, swipe, tick, serve, toGrams, moodOf, fairness, isFair, worstOf, tallyOf, grudgesOf, endingOf, storyOf, reasonOf, plateOf, sharedOf, encodeShared, decodeShared, restore, CAN, ROUND_MS, OVER_MS, versusFriend, versusLast } = game;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const PAIR = ["xiaojia", "yuzu"];
const FOUR = [...SEATS];
/** 幾條長方形，寬度就是分量，由左到右 */
const bars = (...w) => {
  let x = 0;
  return w.map((k, i) => makePiece([[x, 0], [x + k, 0], [(x += k), 100], [x - k, 100]], [], i + 1));
};
const served = (n, ...w) => serve(bars(...w), n === 2 ? PAIR : n === 3 ? SEATS.slice(0, 3) : FOUR, 0, "disc");

test("公克：加起來永遠是一整罐，一樣大的拿到一樣的數字", () => {
  assert.deepEqual(toGrams([1, 1]), [60, 60]);
  assert.deepEqual(toGrams([1, 1, 1]), [40, 40, 40]);
  assert.deepEqual(toGrams([1, 1, 1, 1]), [30, 30, 30, 30]);
  assert.deepEqual(toGrams([3, 7]), [36, 84]);
  assert.deepEqual(toGrams([0, 0]), [0, 0]);
  const r = rand(4);
  for (let i = 0; i < 5000; i++) {
    const a = Array.from({ length: 2 + Math.floor(r() * 5) }, () => r() * r() * 900 + 1);
    const g = toGrams(a);
    assert.equal(sum(g), CAN);
    a.forEach((x, j) => a.forEach((y, k) => x > y && assert.ok(g[j] >= g[k], `${a} → ${g}`)));
    a.forEach((x, j) => near(g[j], (x / sum(a)) * CAN, 2.01));
  }
});
test("平分：每隻一樣多，沒有人記仇", () => {
  for (const n of [2, 3, 4]) {
    const s = served(n, ...Array(n).fill(30));
    assert.ok(isFair(s));
    assert.ok(s.shares.every((x) => x.grams === CAN / n && x.mood === "happy"));
    assert.equal(fairness([s]), 100);
    assert.deepEqual(grudgesOf([s]), []);
  }
});
test("偏切：少多少，氣多少。三成的那隻少 24 公克，推碗", () => {
  const s = served(2, 30, 70);
  assert.deepEqual(s.shares.map((x) => [x.grams, x.short, x.mood]), [[36, 24, "flip"], [84, 0, "smug"]]);
  assert.deepEqual(served(2, 40, 60).shares.map((x) => x.mood), ["protest", "smug"]);
  assert.deepEqual(served(2, 45, 55).shares.map((x) => x.mood), ["glare", "smug"]);
  assert.deepEqual(served(2, 49, 51).shares.map((x) => x.mood), ["happy", "happy"]);
});
test("少得越多，反應只會越大，不會變小", () => {
  const rank = { happy: 0, glare: 1, protest: 2, flip: 3 };
  for (const n of [2, 3, 4]) {
    let last = 0;
    for (let short = 0; short <= CAN / n; short++) {
      const now = rank[moodOf(short, 0, n)];
      assert.ok(now >= last);
      last = now;
    }
    assert.equal(last, 3);
  }
});
test("並列最少：兩隻少一樣多，兩隻都記，理由也寫兩隻", () => {
  const s = served(4, 20, 20, 40, 40);
  assert.deepEqual(worstOf(s).map((x) => x.cat), ["xiaojia", "yuzu"]);
  assert.equal(tallyOf([s]).filter((t) => t.grudges === 1).length, 2);
  assert.equal(reasonOf(storyOf([s])), "小加和柚子都該拿 30 公克，你只給 20。");
});
test("盤子上那句話：說的是真的最少的那幾隻，公平就不點名", async () => {
  const { verdictOf, sayOf } = await import("../app/cat-can/lines.ts");
  assert.equal(verdictOf(served(2, 30, 70)).big, "小加少 24 公克");
  assert.equal(verdictOf(served(4, 20, 20, 40, 40)).big, "小加和柚子，都少 10 公克");
  assert.equal(verdictOf(served(4, 25, 25, 25, 45)).big, "小加、柚子和黏黏，都少 5 公克");
  assert.equal(verdictOf(served(3, 1, 1, 1)).big, "一公克都沒差！");
  const s = served(4, 10, 30, 40, 40);
  assert.deepEqual(FOUR.filter((c) => sayOf(s, c, 1)), ["xiaojia"], "只有最委屈的那隻開口");
  assert.equal(FOUR.filter((c) => sayOf(served(4, 1, 1, 1, 1), c, 1)).length, 4, "公平的時候一起呼嚕");
});
test("端盤：由左到右一隻一塊，多切的碎肉補給最少的，總和不變", () => {
  const s = served(2, 50, 40, 10);
  assert.deepEqual(s.shares.map((x) => x.grams), [60, 60]);
  assert.equal(s.shares[1].parts.length, 2);
  const [a, b] = served(2, 90, 30).shares;
  assert.ok(a.grams > b.grams);
});

// ── 一局的流程 ───────────────────────────────────────

test("每一局：開場從兩隻開始，會到四隻，每盤都切得出來", () => {
  for (let seed = 0; seed < 60; seed++) {
    assert.deepEqual(Array.from({ length: 5 }, (_, n) => plateOf(seed, n).diners.length), [2, 2, 3, 3, 4]);
    const early = new Set([0, 1].flatMap((n) => plateOf(seed, n).diners));
    assert.equal(early.size, 4, "前兩盤四隻都上過桌");
    assert.equal(getShape(plateOf(seed, 0).shape).level, 1);
  }
});
test("形狀都在盤子裡，也夠大", () => {
  for (const s of SHAPES) for (const d of [-s.turn, 0, s.turn]) for (const f of [false, true]) {
    const m = plateMeat(s, d, f);
    assert.ok(areaOf(m) > 22000, s.id);
    for (const p of m.outer) assert.ok(Math.hypot(p[0] - 200, p[1] - 200) < 190, `${s.id} 超出盤子`);
  }
});
test("神準玩家：每種形狀都分得公平，畫面上的公克跟實際面積對得上", () => {
  for (let seed = 1; seed < 9; seed++) {
    let g = newGame(1, seed * 7919);
    for (let n = 0; n < 9; n++) {
      const p = plan(g);
      assert.ok(p && p.score >= 0.93, `${g.shape} 只分到 ${p?.score}`);
      for (const [a, b] of p.strokes) g = swipe(g, 1, a, b);
      assert.equal(g.phase, "serve");
      const whole = areaOf(plateOf(g.seed, g.n).meat);
      near(sum(g.served.shares.flatMap((s) => s.parts.map(areaOf))), whole, 0.5);
      g.served.shares.forEach((s) => near((sum(s.parts.map(areaOf)) / whole) * CAN, s.grams, 1.01));
      for (let i = 0; i < 200 && g.phase === "serve"; i++) g = tick(g, 1, 16);
    }
    assert.ok(g.log.length >= 9);
  }
});
test("時間到：剛好一分鐘，停一下才結算，之後怎麼劃都沒用", () => {
  let g = newGame(1, 5);
  g = tick(g, 1, ROUND_MS - 1);
  assert.equal(g.phase, "cut");
  g = tick(g, 1, 1);
  assert.equal(g.phase, "over");
  assert.equal(swipe(g, 1, [200, 0], [200, 400]), g);
  g = tick(g, 1, OVER_MS);
  assert.equal(g.phase, "done");
  assert.equal(tick(g, 1, 9999), g);
  assert.equal(swipe(g, 1, [200, 0], [200, 400]), g);
});
test("最後一秒端出的那盤算數，切一半的那盤不算", () => {
  let g = tick(newGame(1, 5), 1, ROUND_MS - 100);
  for (const [a, b] of plan(g).strokes) g = swipe(g, 1, a, b);
  assert.equal(g.phase, "serve");
  g = tick(g, 1, 200);
  assert.deepEqual([g.phase, g.log.length], ["over", 1]);
  let h = tick(newGame(1, 5), 1, 30_000);
  while (h.diners.length < 3) {
    for (const [a, b] of plan(h).strokes) h = swipe(h, 1, a, b);
    for (let i = 0; i < 300 && h.phase === "serve"; i++) h = tick(h, 1, 16);
  }
  const plates = h.log.length;
  h = swipe(h, 1, ...plan(h).strokes[0]);
  assert.equal(h.pieces.length, 2);
  h = tick(h, 1, ROUND_MS);
  assert.equal(h.log.length, plates);
});
test("上一局的計時和刀，碰不到新的一局", () => {
  const g = newGame(2, 5);
  assert.equal(tick(g, 1, 500), g);
  assert.equal(swipe(g, 1, [200, 0], [200, 400]), g);
});

// ── 結局、結果圖、分享 ───────────────────────────────

/** 亂玩一局 */
function wild(seed, skill) {
  const r = rand(seed);
  let g = newGame(1, seed);
  while (g.phase !== "done") {
    if (g.phase === "cut" && r() < 0.35) {
      const jig = () => (r() * 2 - 1) * (1 - skill) * 170;
      const p = g.pieces.length === 1 ? plan(g) : null;
      const strokes = p?.strokes ?? [[[r() * 400, 0], [r() * 400, 400]]];
      for (const [a, b] of strokes) {
        const j = jig();
        g = swipe(g, 1, [a[0] + j, a[1] + j / 3], [b[0] + j, b[1] + j / 3]);
      }
    }
    g = tick(g, 1, 90 + r() * 400);
  }
  return g;
}
const GAMES = [0.1, 0.5, 0.8, 0.93, 0.98, 1].flatMap((k) => Array.from({ length: 5 }, (_, i) => wild(i * 131 + Math.round(k * 1000), k)));

test("結局說的數字和名字，都跟那一局的紀錄對得上", () => {
  const ids = new Set();
  for (const g of GAMES) {
    const e = endingOf(g.log);
    ids.add(e.id);
    const t = tallyOf(g.log);
    assert.equal(sum(t.map((x) => x.grudges)), grudgesOf(g.log).length);
    for (const c of SEATS) if ((e.title + e.line).includes(CATS[c].name)) assert.equal(e.cat, c);
    if (e.id === "floor") assert.ok(e.line.startsWith(`${sum(t.map((x) => x.flips))} 個碗`));
    if (e.id === "feud") {
      const x = t.find((y) => y.cat === e.cat);
      assert.equal(e.line, `牠吃了 ${x.meals} 盤，有 ${x.grudges} 盤分得比較少，加起來少了 ${x.short} 公克。`);
      assert.ok(t.every((y) => y.cat === e.cat || y.grudges < x.grudges));
    }
    const s = storyOf(g.log);
    // 標題說誰最可憐，圖上喊冤的就要是牠；說誰最受寵，那盤牠就要拿最多
    if (e.id === "feud" && g.log.some((p) => worstOf(p).some((x) => x.cat === e.cat))) assert.ok(s.victims.some((v) => v.cat === e.cat), `${e.title}，圖上卻是 ${s.victims.map((v) => v.cat)}`);
    if (e.id === "favorite" && s.victims.length) assert.ok(s.plate.shares.every((x) => x.grams <= s.plate.shares.find((y) => y.cat === e.cat)?.grams), e.title);
    for (const v of s.victims) {
      assert.ok(reasonOf(s).includes(CATS[v.cat].name));
      assert.ok(reasonOf(s).includes(` ${v.grams}`));
      assert.equal(v.short, s.plate.fair - v.grams);
      assert.ok(["glare", "protest", "flip"].includes(v.mood));
    }
    for (const p of g.log) assert.equal(sum(p.shares.map((x) => x.grams)), CAN);
  }
  assert.ok(ids.size >= 4, `只出現 ${[...ids]}`);
});
test("一盤都沒切、只切一盤，也有結局", () => {
  assert.equal(endingOf([]).id, "stare");
  assert.equal(storyOf([]), null);
  assert.equal(endingOf([served(2, 1, 1)]).id, "slow");
});
test("網址：寫進去讀得回來，亂改的一律不理", () => {
  for (const g of GAMES) {
    const s = sharedOf(g);
    assert.deepEqual(decodeShared(encodeShared(s)), s);
  }
  for (const bad of [null, "", " ", "🐱", "1-2-3", "zzzzzz-1-1-1-1", "1-1-101-1-1", "1-1-50-5-1", "1-1-50-0-9", "1-1-50-2-0", "1-1-50-1-99", "<script>", "a".repeat(9000), "1-1-1-1-1-1", "-1-1-1-1-1"]) assert.equal(decodeShared(bad), null, String(bad).slice(0, 20));
});
test("跟上一局、跟朋友比：誰高誰低不能講反，上一局很準就不說它沒多好", () => {
  const me = (score, plates = 12) => ({ score, plates });
  assert.equal(versusLast(me(80), null), "");
  assert.equal(versusLast(me(80), me(0, 0)), "");
  assert.match(versusLast(me(80), me(60)), /上一局 60，這局 80。平反/);
  assert.match(versusLast(me(60), me(80)), /上一局也沒多好/);
  assert.doesNotMatch(versusLast(me(98), me(100)), /沒多好/);
  const pal = (score, plates = 9) => ({ seed: 1, plates, score, cat: null, short: 0 });
  assert.match(versusFriend(me(81), pal(68)), /朋友 68，你 81.*你分得比較公平/);
  assert.match(versusFriend(me(50), pal(68)), /朋友 68，你 50.*朋友家/);
  assert.match(versusFriend(me(68), pal(68)), /都是 68/);
  assert.match(versusFriend(me(68), pal(0, 0)), /這局你贏/);
  assert.match(versusFriend(me(0, 0), pal(68)), /你還沒動刀/);
  assert.match(versusFriend(me(0, 0), pal(0, 0)), /都沒動刀/);
});
test("朋友的成績跟著局一起存，壞掉就不比，局還在", () => {
  const pal = { seed: 5, plates: 9, score: 63, cat: "yuzu", short: 21 };
  const g = JSON.parse(JSON.stringify(newGame(1, 5, pal)));
  assert.deepEqual(restore(g).rival, pal);
  for (const rival of [undefined, 3, "x", {}, { ...pal, score: 999 }, { ...pal, cat: "nobody" }]) {
    const back = restore({ ...g, rival });
    assert.equal(back.rival, null);
    assert.equal(back.seed, 5);
  }
});
test("切得準的結局叫「行走的電子秤」", () => {
  const perfect = GAMES.map((g) => endingOf(g.log)).filter((e) => e.id === "scale");
  assert.ok(perfect.length, "測試的局裡要有切得準的");
  for (const e of perfect) assert.equal(e.title, "行走的電子秤");
});
test("重新整理：存起來的局接得回來，壞掉的當作沒有", () => {
  for (const g of GAMES) assert.deepEqual(restore(JSON.parse(JSON.stringify(g))), g);
  const g = JSON.parse(JSON.stringify(newGame(1, 5)));
  for (const bad of [null, 1, "x", [], {}, { ...g, left: -1 }, { ...g, left: 1e9 }, { ...g, shape: "?" }, { ...g, pieces: [] }, { ...g, pieces: [{ id: 1, outer: [[0]], holes: [], at: [0, 0] }] }, { ...g, diners: ["nobody", "x"] }, { ...g, phase: "serve" }, { ...g, log: [{}] }, { ...g, seed: "a" }]) assert.equal(restore(bad), null);
});

// ── 檔案 ─────────────────────────────────────────────

const fs = await import("node:fs");
const path = await import("node:path");
const ROOT = path.join(import.meta.dirname, "..");
test("名字和長相對得上，由左到右的位子也固定", async () => {
  const { COAT_NAME } = await import("../app/cat-can/cats.ts");
  assert.deepEqual(SEATS.map((c) => [CATS[c].name, COAT_NAME[CATS[c].coat]]), [["小加", "棕色虎斑貓"], ["柚子", "米白灰臉的貓"], ["黏黏", "橘白貓"], ["蠻尼", "白灰長毛貓"]]);
});
test("24 張貓圖、每個聲音都在，聲音都寫了來源", async () => {
  for (const c of SEATS) for (const m of MOODS) assert.ok(fs.existsSync(path.join(ROOT, "public", catImage(c, m))), catImage(c, m));
  assert.equal(new Set(SEATS.map((c) => CATS[c].coat)).size, 4, "四隻花色不重複");
  const { CAT_SOUNDS } = await import("../app/cat-can/sounds.ts");
  const files = [CAT_SOUNDS.music.base.file, ...CAT_SOUNDS.music.layers.map((l) => l.file), ...CAT_SOUNDS.sounds.map((s) => `${s}.mp3`)];
  const credit = fs.readFileSync(path.join(ROOT, "public/sounds/cat-can/SOURCES.md"), "utf8");
  for (const f of files) {
    assert.ok(fs.existsSync(path.join(ROOT, "public", CAT_SOUNDS.folder, f)), f);
    assert.ok(credit.includes(f.replace(".mp3", "")), `${f} 沒寫來源`);
  }
});
test("字型裡有這頁用到的每一個字", async () => {
  const { charsUsed } = await import("./cat-can-assets.mjs");
  const css = fs.readFileSync(path.join(ROOT, "app/cat-can/font.css"), "utf8");
  const have = new Set([...css.matchAll(/U\+([0-9A-F]+)/g)].map((m) => parseInt(m[1], 16)));
  assert.deepEqual([...charsUsed()].filter((c) => !have.has(c.codePointAt(0))), []);
});
