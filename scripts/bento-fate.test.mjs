// 「便當命盤」的檢查：node --test scripts/bento-fate.test.mjs
import "./mini-game/ts.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { charsUsed } from "./mini-game/font.mjs";

const B = await import("../app/bento-fate/box.ts");
const D = await import("../app/bento-fate/dishes.ts");
const F = await import("../app/bento-fate/fate.ts");
const T = await import("../app/bento-fate/lines.ts");
const A = await import("../app/bento-fate/art.ts");
const { phrases } = await import("../app/bento-fate/Say.tsx");
const { SOUNDS } = await import("../app/bento-fate/sound/bento-fate.ts");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUB = path.join(ROOT, "public");
/** 測試用的一份菜單 */
const MENU = ["egg", "trio", "drum", "cabbage", "tomato", "mapo", "milkfish", "kelp"];
const TOP = B.CELLS.filter((c) => c !== "ming");
const len = (s) => [...s].length;

/** 夾一樣放進去。ms 是按住多久 */
const serve = (g, k, cell, ms = 300, x, y) => {
  assert.ok(B.grab(g, k), k);
  for (let i = 0; i < ms; i += 50) B.hold(g, 50);
  const r = B.RECTS[cell];
  return B.drop(g, cell, x ?? r.x + r.w / 2, y ?? r.y + r.h / 2);
};
const box = (items, more = {}) => ({ rice: "white", seed: 0, saw: items.length ? "polite" : "none", num: 3, items, ...more });
const one = (id, more) => (F.isDish(id) ? box([{ k: id, cell: "ming", x: 10, y: 10, n: 2 }], more) : box([], { ...more, rice: id }));
/** 隨便一個便當，什麼都可能 */
const anyBox = (r) => {
  const pick = (list) => list[Math.floor(r() * list.length)];
  const items = Array.from({ length: Math.floor(r() * 11) }, () => ({ k: r() < 0.12 ? "sauce" : pick(D.DISH_IDS), cell: pick(B.CELLS), x: Math.floor(r() * 36), y: Math.floor(r() * 36), n: 1 + Math.floor(r() * 5) }));
  const none = !B.foods(items).length;
  return { rice: pick(D.RICE_IDS), seed: Math.floor(r() * F.SEEDS), saw: none ? "none" : pick(T.SAW_IDS.slice(1)), num: Math.floor(r() * 100), items };
};
/** 一個人連玩幾次，照頁面的做法發菜單。choose 決定命宮放什麼 */
function life(r, times, choose, friend = null) {
  const rec = { plays: 0, menus: B.firstMenus(r, friend), prev: [], mains: [], saws: [] };
  const out = [];
  for (let i = 0; i < times; i++) {
    if (!rec.menus.length) rec.menus = B.dealMenus(r, rec.mains, D.DISH_IDS, rec.prev);
    const g = B.newRun(rec.plays + 1, rec.plays % F.SEEDS, rec.menus[0], D.RICE_IDS[rec.plays % 3]);
    choose(g, r);
    B.step(g, 1000 + r() * 30_000);
    B.close(g);
    const b = { rice: g.rice, seed: g.seed, items: g.items, ...B.sawOf(g, rec.saws, r) };
    const f = F.read(b);
    out.push({ ...f, box: b, menu: rec.menus[0] });
    rec.plays += 1;
    rec.prev = rec.menus[0];
    rec.menus = rec.menus.slice(1);
    if (F.isDish(f.id)) rec.mains = [...rec.mains, f.id].slice(-2);
    rec.saws = [...rec.saws, b.saw].slice(-3);
  }
  return out;
}
const lots = (g, r) => { for (const d of B.shuffle(g.menu, r).slice(0, 2 + Math.floor(r() * 5))) serve(g, d, B.CELLS[Math.floor(r() * 5)], 100 + r() * 900); };

// ── 連著玩不會重複 ──────────────────────────────────
test("連玩三次，坐命的一定不一樣：怎麼夾都一樣，換到下一輪菜單也一樣", () => {
  for (let k = 0; k < 400; k++) {
    const r = B.seeded(k);
    const runs = life(r, 12, k % 3 ? lots : (g) => serve(g, B.shuffle(g.menu, r)[0], "ming"), k % 5 ? null : D.DISH_IDS[k % 24]);
    for (let i = 2; i < runs.length; i++) assert.equal(new Set(runs.slice(i - 2, i + 1).map((f) => f.id)).size, 3, `第 ${k} 個人的第 ${i + 1} 次：${runs.slice(i - 2, i + 1).map((f) => f.title)}`);
  }
});

test("連玩三次，坐命、五行、阿姨看到的、算錢的話都不重複；宮位的話連著兩次一定不重複", () => {
  let [same, all] = [0, 0];
  for (let k = 0; k < 300; k++) {
    const runs = life(B.seeded(k + 900), 12, lots);
    for (let i = 2; i < runs.length; i++) {
      const three = runs.slice(i - 2, i + 1);
      for (const pick of [(f) => f.line, (f) => f.priceLine.replace(/\d+/, ""), (f) => f.saw, (f) => f.wuLine]) assert.equal(new Set(three.map(pick)).size, 3, three.map(pick).join(" | "));
      for (let c = 0; c < 4; c++) assert.notEqual(three[1].palaces[c].line, three[2].palaces[c].line);
      all += 4;
      for (const pick of [0, 1, 2, 3].map((c) => (f) => f.palaces[c].line)) if (new Set(three.map(pick)).size < 3) same += 1;
    }
  }
  assert.ok(same / all < 0.02, `${all} 句有 ${same} 句重複`);
});

test("菜單：每一天都是八樣不同的菜，五行都有、主菜至少一樣；三天剛好把二十四樣發完", () => {
  assert.equal(D.DISH_IDS.length, B.shuffle(D.DISH_IDS, B.seeded(1)).length);
  for (let k = 0; k < 300; k++) {
    const r = B.seeded(k);
    const recent = B.shuffle(D.DISH_IDS, r).slice(0, k % 3);
    for (const menus of [B.dealMenus(r, recent), B.firstMenus(r, null), B.firstMenus(r, "egg")]) {
      assert.deepEqual(menus.flat().sort(), [...D.DISH_IDS].sort());
      for (const m of menus) assert.ok(m.length === D.MENU_SIZE && B.isFair(m), m.join());
    }
    assert.ok(!B.firstMenus(r, "egg")[0].includes("egg"), "從朋友那裡來的，第一次不會坐到一樣的命");
  }
});

test("第三盒用飯坐命，下一盒也不會賣剛坐過的那兩樣；昨天賣過的最多再出現兩樣，而且很少", () => {
  let repeat = 0;
  for (let k = 0; k < 2000; k++) {
    const r = B.seeded(k);
    const days = B.firstMenus(r, null);
    const recent = [B.shuffle(days[0], r)[0], B.shuffle(days[1], r)[0]];
    const next = B.dealMenus(r, recent, D.DISH_IDS, days[2]);
    assert.ok(!next[0].includes(recent[0]) && !next.slice(0, 2).flat().includes(recent[1]), `第 ${k} 個人`);
    const twice = next[0].filter((d) => days[2].includes(d)).length;
    assert.ok(twice <= 2, `${twice}`);
    if (twice) repeat += 1;
  }
  assert.ok(repeat < 60, `${repeat}`);
});

test("第一盒：每個人的菜單都不一樣，裡面至少三樣大家熟的；一千個新玩家，沒有哪一種命超過 15%", () => {
  const pickers = {
    隨便挑: (menu, r) => menu[Math.floor(r() * 8)],
    按第一格: (menu) => menu[0],
    // 認得的比較敢夾，機會是別樣的三倍
    愛夾熟的: (menu, r) => { const bag = menu.flatMap((d) => (D.KNOWN.includes(d) ? [d, d, d] : [d])); return bag[Math.floor(r() * bag.length)]; },
  };
  for (const [who, pick] of Object.entries(pickers)) {
    for (const friend of [null, "egg"]) {
      const [n, seen] = [new Map(), new Set()];
      for (let k = 0; k < 1000; k++) {
        const r = B.seeded(k * 7 + 1);
        const [menu] = B.firstMenus(r, friend);
        assert.ok(menu.filter((d) => D.KNOWN.includes(d)).length >= 3, menu.join());
        seen.add([...menu].sort().join());
        const g = B.newRun(1, 0, menu, "white");
        serve(g, pick(menu, r), "ming");
        B.close(g);
        const { id } = F.read({ rice: g.rice, seed: g.seed, items: g.items, ...B.sawOf(g) });
        n.set(id, (n.get(id) ?? 0) + 1);
      }
      assert.ok(seen.size > 950, `一千個人只有 ${seen.size} 種菜單`);
      const [top, times] = [...n].sort((a, b) => b[1] - a[1])[0];
      if (process.env.SHOW) console.log(who, friend ?? "自己來", n.size, "種命，最多的是", top, times / 10, "%");
      assert.ok(times <= 150, `${who}：${top} ${times / 10}%`);
      assert.equal(n.size, friend ? 23 : 24, `${who}：每一樣都要有人坐到`);
    }
  }
});

test("二十七種命都坐得到，沒有哪一種特別難", () => {
  const n = new Map(F.FATE_IDS.map((id) => [id, 0]));
  for (let k = 0; k < 200; k++) for (const f of life(B.seeded(k + 50), 24, (g, r) => { if (r() > 0.12) serve(g, B.shuffle(g.menu, r)[0], "ming"); })) n.set(f.id, n.get(f.id) + 1);
  const v = [...n.values()];
  assert.equal(v.length, 27);
  assert.ok(Math.min(...v) > 60, JSON.stringify([...n]));
});

// ── 夾菜 ────────────────────────────────────────────
test("按越久夾越大把，最大一把再不放就會掉；掉了還可以繼續夾", () => {
  const g = B.newRun(1, 0, [...MENU], "white");
  B.grab(g, "egg");
  const press = (ms) => { const seen = [g.held.n]; for (let t = 0; t < ms; t += 10) { B.hold(g, 10); if (g.held.n !== seen.at(-1)) seen.push(g.held.n); } return seen; };
  // 第一口怎麼按都不會掉，一定放得進去
  assert.deepEqual(press(20_000), [1, 2, 3, 4, 5]);
  B.more(g);
  assert.deepEqual([g.held.n, g.spills], [5, 0]);
  B.dropIn(g, "ming");
  // 第二口開始才會掉。按著一直不放，也只掉一次
  B.grab(g, "drum");
  assert.deepEqual(press(20_000), [1, 2, 3, 4, 5, 2, 3, 4, 5]);
  assert.equal(g.spills, 1);
  assert.equal(g.cues.filter((c) => c === "spill").length, 1);
  // 從一點點到最大把大概一秒，掉之前還有兩秒可以放
  assert.ok(B.LEVEL_MS * 4 < 1100 && B.SPILL_MS >= 2000);
});

test("一般人和長輩的手各玩十局：不會一直掉，時間也夠把五格放滿", () => {
  // read 看懂畫面、find 找菜、hold 隨手按多久、notice 看到最大把以後多久才動、move 拖過去（毫秒）。數字是估的，不是量真人
  const hands = { 一般人: [2500, 900, 450, 400, 450, 0.35], 長輩: [6000, 2300, 1300, 1100, 1700, 0.45] };
  for (const [who, [read, find, wait, notice, move, sd]] of Object.entries(hands)) for (const many of [10, 600]) {
    let [spills, full] = [0, 0];
    for (let k = 0; k < many; k++) {
      const r = B.seeded(k + 1);
      const t = (m) => m * Math.exp(sd * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()));
      const g = B.newRun(1, 0, B.shuffle(MENU, r), "white");
      const go = (ms, press) => { for (let i = 0; i < ms && g.phase === "play"; i += 16) { if (press) B.hold(g, 16); B.step(g, 16); } };
      go(t(read));
      for (let i = 0; i < 5; i++) {
        go(t(find));
        if (!B.grab(g, g.menu[i])) break;
        if (r() < 0.35) { for (let j = 0; g.held?.n < 5 && j < 300; j++) go(16, true); go(t(notice), true); } else go(t(wait), true);
        go(t(move));
        B.drop(g, B.CELLS[(i + 4) % 5], 100, 100);
      }
      spills += g.spills;
      if (g.phase === "play" && g.items.length === 5) full += 1;
    }
    assert.ok(spills / many <= 0.3, `${who} ${many} 局掉了 ${spills} 次`);
    assert.ok(full / many >= 0.98, `${who} ${many} 局只有 ${full} 局放得滿`);
  }
});

test("沒說要放哪一格：命宮先，再來是最空的那一格；手上那一把蓋起來也算", () => {
  const g = B.newRun(1, 0, [...MENU], "white");
  const went = [];
  for (const k of ["egg", "drum", "trio", "kelp", "mapo", "tomato"]) { const c = B.nextCell(g.items); went.push(c); B.grab(g, k); B.dropIn(g, c); }
  assert.deepEqual(went, ["ming", "guan", "jiao", "qian", "fu", "guan"]);
  // 只淋了滷汁不算有菜
  const h = B.newRun(1, 0, [...MENU], "white");
  B.grab(h, "sauce"); B.dropIn(h, "ming"); B.grab(h, "egg"); B.close(h);
  assert.equal(F.read({ rice: h.rice, seed: 0, items: h.items, ...B.sawOf(h) }).title, "滷蛋坐命");
});

test("放開的地方就是菜停的地方，上面四格不會壓到宮名；放在格線上算最近的，丟太遠就放回去", () => {
  const r = B.seeded(5);
  for (let i = 0; i < 3000; i++) {
    const cell = B.CELLS[i % 5];
    const k = i % 7 ? D.DISH_IDS[i % 24] : "sauce";
    const n = 1 + (i % 5);
    const q = B.RECTS[cell];
    const it = B.place(k, cell, n, q.x + r() * q.w, q.y + r() * q.h);
    const s = B.spot(it);
    assert.ok(it.x >= 0 && it.x <= B.GRID && it.y >= 0 && it.y <= B.GRID && Number.isInteger(it.x) && Number.isInteger(it.y));
    assert.ok(s.x > q.x && s.x < q.x + q.w && s.y > q.y && s.y < q.y + q.h, `${k} 跑出 ${cell}`);
    if (cell !== "ming") assert.ok(s.y < q.y + q.h - 24, `${k} 的正中間被宮名蓋住`);
    // 再放一次同一個位置，不會自己移動
    assert.deepEqual(B.place(k, cell, n, s.x, s.y), it);
  }
  const m = B.place("egg", "ming", 1, 180, 170);
  assert.ok(Math.hypot(B.spot(m).x - 180, B.spot(m).y - 170) < 6, "命宮放開在哪裡就在哪裡");
  assert.equal(B.cellAt(94, 60), "guan");
  assert.equal(B.cellAt(180, 112), "ming");
  assert.equal(B.cellAt(-60, 60), null);
  assert.equal(B.cellAt(180, 300), null);
});

test("六十秒：後面一個一個排隊，最後五秒倒數，時間到阿姨幫忙蓋，手上那一把也算", () => {
  const g = B.newRun(1, 0, [...MENU], "white");
  const cues = [];
  B.grab(g, "drum");
  for (let t = 0; t < 61_000; t += 16) { B.step(g, 16); cues.push(...g.cues.splice(0)); if (g.phase !== "play") break; }
  assert.deepEqual(cues, ["grab", "queue", "queue", "queue", "queue", "tick", "tick", "tick", "tick", "tick", "crisp", "look"]);
  assert.ok(g.forced && g.items.length === 1 && g.items[0].cell === "ming");
  for (let t = 0; t < 6000; t += 16) { B.step(g, 16); cues.push(...g.cues.splice(0)); }
  assert.deepEqual(cues.slice(-3), ["lid", "price", "done"]);
  assert.equal(g.phase, "done");
});

test("一次最多十樣；夾太多蓋子要壓三次；想快一點可以點一下跳過", () => {
  const g = B.newRun(1, 0, [...MENU], "white");
  for (let i = 0; i < 10; i++) serve(g, g.menu[i % 8], B.CELLS[i % 5], 900);
  assert.ok(!B.grab(g, "egg") && g.cues.at(-1) === "full");
  assert.ok(B.isStuffed(g.items));
  B.close(g);
  B.skip(g);
  assert.equal(g.phase, "look", "剛蓋的那一下連點，不能把阿姨跳掉");
  B.step(g, 300);
  B.skip(g);
  assert.equal(g.phase, "lid");
  assert.ok(g.cues.includes("jam"));
  assert.equal(B.lengthOf(g), 2000);
});

test("亂按一萬次：不會當掉，便當一定讀得出來、傳得出去", () => {
  const r = B.seeded(9);
  let g = B.newRun(1, 0, [...MENU], "white");
  let done = 0;
  for (let i = 0; i < 10_000; i++) {
    const c = Math.floor(r() * 9);
    if (c === 0) B.close(g);
    else if (c === 1) B.putBack(g);
    else if (c === 2) B.skip(g);
    else if (c <= 4) B.grab(g, r() < 0.2 ? "sauce" : g.menu[Math.floor(r() * 8)]);
    else if (c <= 6) B.drop(g, B.CELLS[Math.floor(r() * 5)], r() * 500 - 70, r() * 400 - 70);
    else if (c === 7) B.hold(g, r() * 250);
    else B.step(g, r() * 250);
    if (g.phase === "done") {
      const b = { rice: g.rice, seed: g.seed, items: g.items, ...B.sawOf(g) };
      assert.deepEqual(F.decode(F.encode(b)), b);
      F.read(b);
      done += 1;
      g = B.newRun(1, done % F.SEEDS, B.shuffle(D.DISH_IDS, r).slice(0, 8), D.RICE_IDS[done % 3]);
    }
  }
  assert.ok(done > 60, `${done}`);
});

// ── 阿姨看到的 ───────────────────────────────────────
test("阿姨看到的每一句都是真的有做：做了那件事才會說，每一句也都有機會說到", () => {
  const go = (f, recent = []) => { const g = B.newRun(1, 0, [...MENU], "white"); f(g); if (g.phase === "play") B.close(g); return B.sawOf(g, recent); };
  const wait = (g, ms) => B.step(g, ms);
  const put = (g, list, ms = 300) => list.forEach(([k, c]) => serve(g, k, c, ms));
  const got = {
    none: go((g) => wait(g, 5000)),
    closed: go((g) => { put(g, [["egg", "ming"], ["drum", "guan"], ["trio", "fu"]]); wait(g, 60_000); }),
    late: go((g) => { put(g, [["egg", "ming"], ["drum", "guan"]]); wait(g, 56_000); put(g, [["trio", "fu"]]); }),
    spill: go((g) => { serve(g, "egg", "ming", 2000); serve(g, "drum", "fu", 4000); wait(g, 15_000); }),
    back: go((g) => { for (let i = 0; i < 2; i++) { B.grab(g, "egg"); B.putBack(g); } put(g, [["egg", "ming"]]); }),
    slow: go((g) => { wait(g, 9000); put(g, [["egg", "ming"], ["drum", "guan"], ["trio", "fu"]]); wait(g, 9000); }),
    quick: go((g) => { put(g, [["egg", "ming"], ["drum", "guan"], ["trio", "fu"]]); wait(g, 7000); }),
    again: go((g) => { put(g, [["egg", "ming"], ["egg", "ming"], ["egg", "fu"]]); wait(g, 15_000); }),
    onecell: go((g) => { put(g, [["egg", "ming"], ["drum", "ming"], ["trio", "ming"]]); wait(g, 15_000); }),
    stuffed: go((g) => { put(g, [["egg", "ming"], ["drum", "ming"], ["trio", "fu"], ["kelp", "guan"], ["mapo", "qian"]], 1000); wait(g, 15_000); }),
    few: go((g) => { put(g, [["egg", "ming"], ["drum", "fu"]]); wait(g, 15_000); }),
    many: go((g) => { put(g, MENU.slice(0, 7).map((k, i) => [k, B.CELLS[i % 5]])); wait(g, 15_000); }),
    tiny: go((g) => { put(g, [["egg", "ming"], ["drum", "fu"], ["trio", "guan"]], 50); wait(g, 15_000); }),
    neat: go((g) => { put(g, B.CELLS.map((c, i) => [MENU[i], c]), 500); wait(g, 15_000); }),
    greedy: go((g) => { serve(g, "egg", "ming", 1000); put(g, [["drum", "fu"], ["trio", "guan"]]); wait(g, 15_000); }),
    green: go((g) => { put(g, [["cabbage", "ming"], ["drum", "fu"], ["egg", "guan"]], 500); wait(g, 15_000); }),
    meat: go((g) => { put(g, [["drum", "ming"], ["cabbage", "fu"], ["egg", "guan"]], 500); wait(g, 15_000); }),
    sauce: go((g) => { put(g, [["egg", "ming"], ["drum", "fu"], ["trio", "guan"], ["sauce", "ming"]], 1000); wait(g, 15_000); }),
    peek: go((g) => { put(g, [["egg", "ming"], ["kelp", "fu"], ["tomato", "guan"]], 500); wait(g, 15_000); }),
    price: go((g) => { put(g, [["egg", "ming"], ["kelp", "fu"], ["tomato", "guan"]], 500); wait(g, 15_000); }, ["peek"]),
    check: go((g) => { put(g, [["egg", "ming"], ["kelp", "fu"], ["tomato", "guan"]], 500); wait(g, 15_000); }, ["peek", "price"]),
    polite: go((g) => { put(g, [["egg", "ming"], ["kelp", "fu"], ["tomato", "guan"]], 500); wait(g, 15_000); }, ["peek", "price", "check"]),
  };
  assert.deepEqual(Object.keys(got).sort(), [...T.SAW_IDS].sort());
  for (const [id, { saw }] of Object.entries(got)) assert.equal(saw, id);
  assert.deepEqual([got.slow.num, got.quick.num, got.few.num, got.many.num, got.again.num, got.spill.num, got.back.num, got.none.num], [9, 7, 2, 7, 3, 1, 2, 5]);
  // 數字要跟真的做的一樣：站滿一分鐘就寫 60，不能停在 35；同一樣夾兩次是一樣，不是兩樣；最後只淋滷汁不算又加菜
  assert.equal(go((g) => wait(g, 60_000)).num, 60);
  assert.equal(go((g) => { wait(g, 50_000); put(g, [["egg", "ming"], ["drum", "guan"], ["trio", "fu"]]); }).num, 50);
  assert.deepEqual(go((g) => { put(g, [["egg", "ming"], ["egg", "fu"]]); wait(g, 15_000); }), { saw: "few", num: 1 });
  assert.notEqual(go((g) => { put(g, [["egg", "ming"], ["drum", "guan"], ["trio", "fu"]]); wait(g, 56_000); put(g, [["sauce", "ming"]]); }).saw, "late");
});

test("一格放一樣、蓋子壓三次，各有三種說法：抽得到每一種，傳給朋友還是同一句，舊的網址是原來那句", () => {
  const tidy = (g) => B.CELLS.forEach((c, i) => serve(g, MENU[i], c, 500));
  const full = (g) => [["egg", "ming"], ["drum", "ming"], ["trio", "fu"], ["kelp", "guan"], ["mapo", "qian"]].forEach(([k, c]) => serve(g, k, c, 1000));
  for (const [saw, put, old] of [["neat", tidy, /分資料夾。$/], ["stuffed", full, /行李箱也是。$/]]) {
    const n = [0, 0, 0];
    const r = B.seeded(5);
    for (let k = 0; k < 300; k++) {
      const g = B.newRun(1, 0, MENU, "white");
      put(g);
      B.step(g, 15_000);
      B.close(g);
      const mine = { rice: g.rice, seed: g.seed, items: g.items, ...B.sawOf(g, [], r) };
      assert.equal(mine.saw, saw);
      n[mine.num] += 1;
      assert.equal(F.read(mine).saw, T.SAW_LINES[saw][mine.num]);
      assert.equal(F.read(F.decode(F.encode(mine))).saw, F.read(mine).saw);
    }
    assert.ok(n.length === 3 && Math.min(...n) > 70, `${saw}：${n}`);
    assert.equal(new Set(T.SAW_LINES[saw]).size, 3);
    assert.match(F.read(box([{ k: "egg", cell: "ming", x: 1, y: 1, n: 1 }], { saw, num: 0 })).saw, old);
  }
});

// ── 命盤 ────────────────────────────────────────────
test("命宮放最多的那一樣坐命；沒放菜就是飯坐命；其他宮看各自的菜", () => {
  const b = box([
    { k: "egg", cell: "ming", x: 1, y: 1, n: 1 }, { k: "drum", cell: "ming", x: 1, y: 1, n: 4 }, { k: "sauce", cell: "ming", x: 1, y: 1, n: 5 },
    { k: "mapo", cell: "guan", x: 1, y: 1, n: 2 }, { k: "mapo", cell: "guan", x: 1, y: 1, n: 1 }, { k: "kelp", cell: "guan", x: 1, y: 1, n: 3 },
  ]);
  const f = F.read(b);
  assert.deepEqual([f.title, f.with, f.sauced], ["雞腿坐命", ["egg"], true]);
  assert.equal(F.starsOf(f.palaces[0]), "麻婆豆腐、海帶同宮");
  assert.equal(F.starsOf(f.palaces[1]), "空宮");
  assert.deepEqual(f.wu, { 木: 0, 火: 2, 土: 1, 金: 0, 水: 2 });
  assert.match(f.wuTitle, /^缺木、金$/);
  assert.deepEqual(D.RICE_IDS.map((rice) => F.read(box([], { rice })).title), ["白飯坐命", "紫米飯坐命", "地瓜飯坐命"]);
});

test("五行：名稱和那句話對得上", () => {
  const of = (...ks) => F.read(box(ks.map((k) => ({ k, cell: "fu", x: 1, y: 1, n: 1 }))));
  assert.equal(of("trio", "milkfish", "egg").wuTitle, "五行俱全");
  assert.equal(of("cabbage", "spinach", "beans", "egg").wuTitle, "木很旺");
  assert.equal(of("mapo").wuTitle, "只有火");
  assert.equal(of("mapo", "drum").wuTitle, "缺木、金、水");
  assert.equal(of().wuTitle, "五行空空");
  // 一種顏色至少有一樣菜當主角
  for (const e of D.ELEMENTS) assert.ok(D.DISH_IDS.filter((d) => D.DISHES[d].wu[0] === e).length >= 4, e);
});

test("併桌：二十七種命兩兩都配得到話，誰生誰、誰剋誰不會說反", () => {
  const seen = new Set();
  const wuOf = (id) => (F.isDish(id) ? D.DISHES[id].wu[0] : D.RICES[id].wu);
  const FEED = "木火土金水木";
  const TAME = "木土水火金木";
  for (const a of F.FATE_IDS) for (const b of F.FATE_IDS) {
    const p = F.pairUp(one(a), one(b));
    seen.add(p.title);
    for (const s of [p.title, p.line, p.swap]) assert.ok(s && !/[{}]|undefined/.test(s), s);
    if (a === b) assert.equal(p.title, "同一個命");
    else if (wuOf(a) === wuOf(b)) assert.equal(p.title, `兩個都屬${wuOf(a)}`);
    else {
      const [x, how, y] = p.title;
      assert.ok((how === "生" ? FEED : TAME).includes(x + y), p.title);
      assert.ok([wuOf(a), wuOf(b)].includes(x) && [wuOf(a), wuOf(b)].includes(y));
    }
  }
  assert.equal(seen.size, 16);
  // 兩盒都什麼都不缺，不能說「缺的都一樣」
  const every = box(["trio", "milkfish", "egg"].map((k, i) => ({ k, cell: B.CELLS[i], x: 1, y: 1, n: 1 })));
  assert.equal(F.pairUp(every, every).swap, T.SWAP_FULL);
  assert.match(F.pairUp(one("egg"), one("egg")).swap, /缺的都一樣/);
  // 換過來看，說的是同一件事
  assert.equal(F.pairUp(one("cabbage"), one("mapo")).title, F.pairUp(one("mapo"), one("cabbage")).title);
});

test("價錢：最少十塊，全部夾滿也還是便當的價錢", () => {
  const r = B.seeded(3);
  const list = Array.from({ length: 4000 }, () => F.priceOf(anyBox(r)));
  assert.ok(Math.min(...list) >= 10 && Math.max(...list) <= 330 && list.every((p) => p % 5 === 0), `${Math.min(...list)}~${Math.max(...list)}`);
});

// ── 朋友的網址 ───────────────────────────────────────
test("分享：每一種便當傳出去都一樣，網址很短，大小寫和多黏的標點都沒關係", () => {
  const r = B.seeded(21);
  let long = 0;
  for (let i = 0; i < 5000; i++) {
    const b = anyBox(r);
    const s = F.encode(b);
    assert.match(s, /^1[0-9a-z]+$/);
    assert.deepEqual(F.decode(s), b);
    assert.deepEqual(F.decode(`${s.toUpperCase()}。」`), b);
    assert.deepEqual(F.decode(` ${s.slice(0, 6)}\n${s.slice(6)} `), b);
    long = Math.max(long, s.length);
  }
  assert.ok(long <= 47, `${long}`);
  // 改版以前傳出去的網址也要讀得到
  assert.equal(F.read(F.decode("14t03696nff01ffbhffompp")).title, "麻婆豆腐坐命");
});

test("亂改的網址不收：少幾個字、錯一個字，都不會冒出沒包過的便當", () => {
  const s = F.encode(one("egg"));
  for (const bad of [null, undefined, "", " ", "1", "zzz", "🐱", "<script>", "1".repeat(5000), s.slice(0, -1), s.slice(0, 6), s.slice(0, -4), `${s}0`]) assert.equal(F.decode(bad), null, String(bad).slice(0, 20));
  let slip = 0;
  let all = 0;
  for (let i = 0; i < s.length; i++) for (const c of "0123456789abcdefghijklmnopqrstuvwxyz") if (c !== s[i]) { all += 1; if (F.decode(s.slice(0, i) + c + s.slice(i + 1))) slip += 1; }
  assert.equal(slip, 0, `改一個字有 ${slip}/${all} 個混得過去`);
});

// ── 圖、文字、字型、聲音 ──────────────────────────────
test("圖：每一張都在、沒有多的，都去背了；全部不到 1 MB，開始以前要等的不到 260 KB", async () => {
  const dir = path.join(PUB, "images", "bento-fate");
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith(".webp")).sort(), A.ART.map((n) => `${n}.webp`).sort());
  const size = (list) => list.reduce((n, f) => n + fs.statSync(path.join(dir, `${f}.webp`)).size, 0);
  assert.ok(size(A.ART) < 1e6, `${size(A.ART)}`);
  assert.ok(size(A.FIRST) < 260_000, `${size(A.FIRST)}`);
  for (const n of A.ART) {
    const m = await sharp(path.join(dir, `${n}.webp`)).metadata();
    assert.ok(m.hasAlpha, `${n} 沒有去背`);
    assert.ok(!m.exif && !m.xmp && !m.iptc, `${n} 裡面夾了別的資料`);
  }
  const share = await sharp(path.join(dir, "share.png")).metadata();
  assert.deepEqual([share.width, share.height], [1200, 630]);
  assert.ok(fs.statSync(path.join(dir, "share.png")).size < 300_000);
});

/** 這一頁所有會看到的字 */
const words = [];
const dig = (v) => (typeof v === "string" ? words.push(v) : v && typeof v === "object" && Object.values(v).forEach(dig));
dig({ ...T, SAW_IDS: null });

test("文字：長度放得下，每一句都說完，沒有兩句一樣的", () => {
  const boss = [T.HELLO, ...T.HELLO_AGAIN, T.TEACH_HOLD, T.TEACH_DROP, T.TEACH_MING, ...T.QUEUE_LINES.flat(), T.ASK_NONE, T.ASK_TEACH, T.HURRY, T.SPILL, T.SPILL_AGAIN, T.SAME_AGAIN, T.BACK, T.HEAVY, T.BRIM, ...T.LOOK, T.LOOK_NONE, T.JAM, T.SAUCE_SAY, T.SAUCE_MORE, ...D.DISH_IDS.map((d) => T.DISH_LINES[d].hey), ...D.DISH_IDS.map((d) => T.REMEMBER.replace("{d}", D.DISHES[d].name))];
  // 夾菜的時候，手機最矮也要一行放得下
  for (const s of boss) assert.ok(len(s) <= 11, s);
  const cardLines = [...D.DISH_IDS.map((d) => T.DISH_LINES[d].ming), ...D.RICE_IDS.map((d) => T.RICE_LINES[d].ming)];
  for (const s of cardLines) {
    // 結果卡一行放得下十九個字，最多兩行
    let [rows, now] = [1, 0];
    for (const p of phrases(s)) { if (now && now + len(p) > 19) { rows += 1; now = 0; } now += len(p); }
    assert.ok(rows <= 2, `卡片上會變成 ${rows} 行：${s}`);
  }
  for (const d of D.DISH_IDS) {
    assert.ok(len(T.DISH_LINES[d].say) <= 9 && len(D.DISHES[d].name) <= 4, d);
    for (const c of TOP) assert.ok(len(T.DISH_LINES[d][c]) <= 28, T.DISH_LINES[d][c]);
  }
  const says = new Set([...D.DISH_IDS.map((d) => T.DISH_LINES[d].say), ...D.RICE_IDS.map((d) => T.RICE_LINES[d].say)]);
  assert.equal(says.size, 27);
  const whole = words.filter((w) => len(w) > 6 && !says.has(w));
  assert.deepEqual(whole.filter((w) => !/[。！？]$/.test(w)), []);
  assert.deepEqual(whole.filter((w, i) => whole.indexOf(w) !== i), []);
});

test("文字：不預言、不嚇人、不叫人花錢，不說感情和胖瘦；沒有簡體字", () => {
  const scary = /死|癌|病|血光|破財|投資|賠|離婚|分手|劈腿|外遇|倒楣|改運|消災|符咒|詛咒|胖|瘦|肥|卡路里|凶兆|報應|小人|前任|缺錢|黃成|朋友不多|你媽/;
  for (const w of words) assert.doesNotMatch(w, scary, w);
  const dir = path.join(ROOT, "app", "bento-fate");
  const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => path.join(dir, f));
  const mine = fs.readdirSync(path.join(ROOT, "scripts")).filter((f) => f.startsWith("bento-fate") && f !== "bento-fate.test.mjs").map((f) => path.join(ROOT, "scripts", f));
  for (const f of [...files, ...mine]) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /这|时|们|对|说/, path.basename(f));
  const page = fs.readFileSync(path.join(dir, "Result.tsx"), "utf8") + fs.readFileSync(path.join(dir, "BentoFate.tsx"), "utf8");
  assert.match(page, /好玩而已，不是算命/);
  for (const book of ["紫微斗數全書", "黃帝內經．素問", "春秋繁露"]) assert.ok(page.includes(book), `少了出處：${book}`);
});

test("字型：頁面上每個字都在自己的字型檔裡", () => {
  const css = fs.readFileSync(path.join(ROOT, "app", "bento-fate", "font.css"), "utf8");
  const have = new Set([...css.matchAll(/U\+([0-9A-F]+)/g)].map((m) => String.fromCodePoint(parseInt(m[1], 16))));
  const miss = charsUsed("bento-fate").filter((c) => !have.has(c));
  assert.deepEqual(miss, [], "改過文字要重跑 node scripts/mini-game/font.mjs bento-fate \"Huninn Bento\"");
  assert.ok(!charsUsed("bento-fate").includes("真"), "粉圓體會把這個字畫成「眞」，換個說法");
  assert.ok(fs.existsSync(path.join(PUB, "fonts", "bento-fate", "OFL.txt")));
});

test("聲音：規則裡會響的每一聲都有檔案，全部不到 600 KB", () => {
  const cues = new Set(["press"]);
  const g = B.newRun(1, 0, [...MENU], "white");
  const keep = () => { for (const c of g.cues.splice(0)) cues.add(c === "more" ? `more${g.held?.n ?? 2}` : c === "done" ? "reveal" : c); };
  const tick = B.hold;
  for (const [i, k] of [...MENU, "sauce", "egg"].entries()) { B.grab(g, k); keep(); for (let t = 0; t < 1000; t += 50) { tick(g, 50); keep(); } B.drop(g, B.CELLS[i % 5], 50, 50); keep(); }
  B.grab(g, "egg"); keep();
  const h = B.newRun(1, 0, [...MENU], "white");
  B.grab(h, "egg"); B.dropIn(h, "ming"); B.grab(h, "egg"); for (let t = 0; t < 4000; t += 50) B.hold(h, 50); B.putBack(h); B.close(h);
  for (const run of [g, h]) for (let t = 0; t < 80_000; t += 100) { B.step(run, 100); for (const c of run.cues.splice(0)) if (c !== "more") cues.add(c === "done" ? "reveal" : c); }
  const names = new Set(SOUNDS.sounds);
  assert.deepEqual([...cues].filter((c) => !names.has(c)), [], "有聲音沒做");
  assert.deepEqual([...names].filter((c) => !cues.has(c)), [], "做了沒用到的聲音");
  const dir = path.join(PUB, "sounds", "bento-fate");
  const files = [...names].map((n) => `${n}.mp3`).concat(SOUNDS.music.base.file, SOUNDS.music.layers.map((l) => l.file));
  assert.deepEqual(fs.readdirSync(dir).sort(), files.sort());
  assert.ok(files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) < 600_000);
});

test("自動測試開的瀏覽器一律靜音", () => {
  assert.match(fs.readFileSync(path.join(ROOT, "scripts", "mini-game", "browser.mjs"), "utf8"), /--mute-audio/);
});
