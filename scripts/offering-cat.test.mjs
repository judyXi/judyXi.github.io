// 「神明還沒吃完」的檢查：node --test scripts/offering-cat.test.mjs
import "./mini-game/ts.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { charsUsed } from "./mini-game/font.mjs";

const L = await import("../app/offering-cat/lines.ts");
const G = await import("../app/offering-cat/game.ts");
const A = await import("../app/offering-cat/art.ts");
const { wrap, chunks } = await import("../app/offering-cat/card.ts");
const S = await import("../app/offering-cat/sound/offering-cat.ts");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUB = path.join(ROOT, "public");

const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const FRAME = 16;
/** 用一種打法玩完一局。hand(g, ms) 回傳手指在做什麼 */
function play(seed, hand, watch = () => {}) {
  let g = G.newGame(1, seed);
  for (let i = 0; i < 60 * 120 && g.phase !== "done"; i++) {
    const before = g;
    g = G.step(g, FRAME, hand(g, i * FRAME));
    watch(g, before);
  }
  assert.equal(g.phase, "done", `種子 ${seed} 沒有結束`);
  return g;
}
/** 像人的打法：看到動靜後，隔一段反應時間才放手 */
function person(seed, { react = 280, wait = 250, greedy = false } = {}) {
  const rand = seeded(seed * 7 + 1);
  let slot = 0, lastPhase = "", seen = "pray", held = false, up = 400;
  // 每個動靜各自排隊：看到瞇眼就會放手，不會因為接著睜眼又重新反應一次
  const saw = [];
  return (g, now) => {
    if (g.phase !== lastPhase) {
      const scary = g.phase === "hint" || g.phase === "look";
      // 偶爾恍神
      saw.push([now + (scary ? react : wait) * (0.75 + rand() * 0.6) + (rand() < 0.03 ? 350 : 0), g.phase]);
      lastPhase = g.phase;
    }
    while (saw.length && now >= saw[0][0]) seen = saw.shift()[1];
    const safe = seen === "pray" || seen === "phone" || seen === "ring" || (greedy && seen === "hint");
    if (safe && !held && now > up) {
      const open = g.slots.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
      if (open.length) [held, slot] = [true, open[Math.floor(rand() * open.length)]];
    } else if (!safe && held) [held, up] = [false, now + 150];
    if (held && g.locked) [held, up] = [false, now + 120];
    return { hold: held, slot };
  };
}

// ── 台詞 ────────────────────────────────────────────
const SAID = [...Object.values(L.CARRY).flat(), ...L.PAW, ...L.GONE, ...L.SIT, ...L.CAUGHT, ...L.PRAY, ...L.HINT, ...L.FAKE, ...L.PHONE, ...L.AGONG, L.RING, L.PHONE_END, L.DONE, ...Object.values(L.PLAIN)];
const ALL = [...SAID, ...Object.values(G.ENDINGS).flatMap((e) => [e.title, e.how])];

test("好笑的是貓和阿嬤：神明不罰人、不生氣、不出糗", () => {
  for (const s of ALL) {
    assert.doesNotMatch(s, /天譴|報應|處罰|懲罰|罰|生氣|顯靈|不靈|不準|騙|鬼|死|詛咒|煞|劫|消災|改運/, s);
    if (/神明/.test(s)) assert.match(s, /神明(還沒吃完|吃飽了|今年胃口很好)/, s);
  }
});
test("不預言健康和錢財，不出現信箱或電話", () => {
  for (const s of ALL) assert.doesNotMatch(s, /發財|中獎|樂透|股票|投資|生病|長命|壽命|@|09\d{2}/, s);
});
test("台詞沒有重複，長度放得進泡泡", () => {
  const list = SAID.filter((s) => s !== "…");
  assert.equal(new Set(list).size, list.length, `重複：${list.filter((x, i) => list.indexOf(x) !== i)}`);
  for (const s of ALL) assert.ok(s.length <= 26, `${s.length} 字：${s}`);
});
test("每一盤都有阿嬤看到招財貓拿著它的台詞、有圖、有口數", () => {
  assert.ok(L.DISH_IDS.length >= 12);
  for (const d of L.DISH_IDS) {
    assert.ok(L.CARRY[d].length >= 2, d);
    assert.ok(L.DISHES[d].bites >= 1 && L.DISHES[d].bites <= 8 && L.DISHES[d].weight >= 1, d);
    assert.ok(fs.existsSync(path.join(PUB, A.dishSrc(d))), d);
  }
  for (const s of L.GONE) assert.match(s, /\{一\}|\{那\}/);
});
test("結果卡上的話，沒玩過的人單看也懂：都有講到招財貓、貓或供品", () => {
  const names = L.DISH_IDS.map((d) => L.DISHES[d].name.replace(/^一./, ""));
  for (const d of L.DISH_IDS) for (const s of L.CARRY[d]) assert.ok(/招財貓|貓/.test(s) || names.some((n) => s.includes(n)), s);
});

// ── 規則 ────────────────────────────────────────────
test("同一個種子每次都一樣，不會改到舊的狀態", () => {
  const a = play(5, person(5)), b = play(5, person(5));
  assert.deepEqual(a, b);
  const g = G.newGame(1, 9);
  const copy = structuredClone(g);
  G.step(g, 500, { hold: true, slot: 1 });
  assert.deepEqual(g, copy);
});
test("手指沒動過：60 秒走完，擲筊結束，是最虔誠的貓", () => {
  for (let s = 0; s < 40; s++) {
    const g = play(s, () => G.NO_INPUT);
    assert.equal(g.bites, 0);
    assert.equal(g.caught, 0);
    assert.equal(g.lucky, 0);
    assert.equal(G.endingOf(G.resultOf(g)), "saint");
    assert.ok(g.t >= G.ROUND_MS && g.t < G.ROUND_MS + 2500, String(g.t));
  }
});
test("從頭按到尾：睜眼一定被抓，三次就去陽台", () => {
  for (let s = 0; s < 40; s++) {
    let caught = 0;
    const g = play(s, (g) => ({ hold: !g.locked, slot: g.slots.findIndex(Boolean) }), (g) => { if (g.cues.includes("caught")) caught += 1; });
    assert.equal(g.caught, 3);
    assert.equal(caught, 3);
    assert.ok(["bandit", "balcony", "early"].includes(G.endingOf(G.resultOf(g))));
  }
});
test("睜眼時手停在半空中就是招財貓：不會被抓，下一盤算兩倍", () => {
  let g = G.newGame(1, 3);
  const slot = g.slots.indexOf("chicken");
  while (!g.carry) g = G.step(g, FRAME, { hold: g.phase === "pray", slot });
  while (g.phase !== "look") g = G.step(g, FRAME, { hold: false, slot });
  const at = { ...g.paw };
  while (!g.judged) g = G.step(g, FRAME, G.NO_INPUT);
  assert.equal(g.lucky, 1);
  assert.equal(g.charm, true);
  assert.ok(L.CARRY.chicken.includes(g.line), g.line);
  assert.deepEqual(g.paw, at, "手不能自己動");
  while (g.phase === "look" || g.phase === "hint") g = G.step(g, FRAME, G.NO_INPUT);
  while (g.bites === 0 && g.phase === "pray") g = G.step(g, FRAME, { hold: true, slot });
  assert.equal(g.bites, L.DISHES.chicken.bites * 2);
  assert.equal(g.charm, false);
});
test("睜眼時有一點寬限；過了還在動才算", () => {
  let g = G.newGame(1, 4);
  while (g.phase !== "look") g = G.step(g, FRAME, G.NO_INPUT);
  g = G.step(g, G.GRACE_MS - 60, { hold: true, slot: g.slots.findIndex(Boolean) });
  assert.equal(g.caught, 0);
  g = G.step(g, 100, { hold: true, slot: g.slots.findIndex(Boolean) });
  assert.equal(g.caught, 1);
  assert.deepEqual(g.paw, G.HOME);
});
test("被抓的時候手上的放回桌上；時間到的時候也是", () => {
  for (let s = 0; s < 60; s++) {
    play(s, person(s, { react: 420, greedy: true }), (g, old) => {
      if ((g.cues.includes("caught") || g.cues.includes("toss")) && old.carry) assert.equal(g.slots[old.carry.slot], old.carry.dish);
      if (g.phase === "end" || g.phase === "caught") assert.equal(g.carry, null);
    });
  }
});
test("任何時候：口數對得上吃掉的盤數，桌上和手上不會有兩份同樣的東西", () => {
  for (let s = 0; s < 120; s++) {
    const rand = seeded(s + 900);
    let input = G.NO_INPUT, left = 0;
    play(s, () => {
      if ((left -= FRAME) <= 0) [input, left] = [{ hold: rand() < 0.6, slot: rand() < 0.1 ? null : Math.floor(rand() * 4) }, 40 + rand() * 900];
      return input;
    }, (g) => {
      const here = [...g.slots, g.carry?.dish].filter(Boolean);
      assert.equal(new Set(here).size, here.length, here.join());
      assert.ok(g.bites >= g.eaten.length);
      assert.ok(g.paw.y >= 0 && g.paw.y <= 1 && g.paw.x >= 0 && g.paw.x <= 1);
      assert.ok(g.line.length > 0 && !/[{}]|undefined/.test(g.line), g.line);
      assert.ok(g.caught <= 3);
    });
  }
});
test("一次給很長的一格也不會壞（切回分頁、手機卡住）", () => {
  let g = G.newGame(1, 8);
  g = G.step(g, 5000, { hold: true, slot: 0 });
  g = G.step(g, 200_000, G.NO_INPUT);
  assert.equal(g.phase, "done");
  assert.deepEqual(G.step(g, 1000, { hold: true, slot: 1 }), { ...g, cues: [] });
});
test("電話和阿公每一局都會出現；阿公那罐只有一個", () => {
  for (let s = 0; s < 60; s++) {
    const seen = new Set();
    let tins = 0;
    play(s, person(s), (g) => { g.cues.forEach((c) => seen.add(c)); if (g.cues.includes("agong")) tins += 1; });
    assert.ok(seen.has("ring") && seen.has("agong"), `種子 ${s}：${[...seen]}`);
    assert.equal(tins, 1);
  }
});
test("難度：反應普通的人大多玩得完，貪心的會被抓，越後面越難", () => {
  const runs = (opt) => Array.from({ length: 200 }, (_, s) => play(s, person(s, opt)));
  const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
  const normal = runs({ react: 290 }), slow = runs({ react: 460, wait: 420 }), greedy = runs({ react: 300, greedy: true });
  const out = (l) => l.filter((g) => g.caught >= 3).length / l.length;
  assert.ok(out(normal) < 0.35, `普通人出局 ${out(normal)}`);
  assert.ok(out(greedy) > out(normal), `貪心出局 ${out(greedy)}`);
  assert.ok(mid(normal.map((g) => g.bites)) > 20 && mid(normal.map((g) => g.bites)) < 90, String(mid(normal.map((g) => g.bites))));
  assert.ok(mid(slow.map((g) => g.bites)) < mid(normal.map((g) => g.bites)), "慢的人應該吃比較少");
});
test("難度：手腳慢的長輩也玩得到最後，手快的人也會被抓", () => {
  const runs = (opt) => Array.from({ length: 200 }, (_, s) => play(s, person(s, opt)));
  const out = (l) => l.filter((g) => g.caught >= 3).length / l.length;
  const elder = runs({ react: 600, wait: 700 }), slower = runs({ react: 800, wait: 900 }), quick = runs({ react: 300 });
  assert.ok(out(elder) < 0.25, `長輩出局 ${out(elder)}`);
  const when = slower.map((g) => g.t).sort((a, b) => a - b);
  assert.ok(when[100] > 45_000, `很慢的人有一半撐不到 ${when[100]}`);
  assert.ok(quick.filter((g) => g.caught > 0).length > 20, "手快的人從來不會被抓，就不緊張了");
});
test("沒有一招就能一直贏：不看阿嬤亂按會被趕出去，只擺姿勢吃不到", () => {
  const all = (hand) => Array.from({ length: 60 }, (_, s) => play(s, hand));
  const first = (g) => g.slots.findIndex(Boolean);
  for (const [on, off] of [[100, 100], [60, 200], [300, 300], [900, 200]]) {
    const l = all((g, now) => ({ hold: now % (on + off) < on, slot: first(g) }));
    assert.ok(l.filter((g) => g.caught >= 3).length >= 57, `按 ${on} 放 ${off} 就過關了`);
  }
  // 手伸出去一點就停住，等阿嬤誇
  for (const g of all((g) => ({ hold: !G.isPosing(g) && !g.locked && g.phase === "pray", slot: first(g) }))) assert.equal(g.bites, 0);
});
test("結局不會老是同一種", () => {
  for (const react of [280, 350, 450]) {
    const n = {};
    for (let s = 0; s < 200; s++) { const e = G.endingOf(G.resultOf(play(s, person(s, { react })))); n[e] = (n[e] ?? 0) + 1; }
    const [top, times] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    assert.ok(times < 140, `反應 ${react}ms 的人，200 局有 ${times} 局都是 ${top}`);
    assert.ok(Object.keys(n).length >= 4, JSON.stringify(n));
  }
});
test("阿嬤說的話對得上畫面：沒有雞不提雞，沒吃過不提嘴巴，不找阿公偷放的罐頭", () => {
  const looks = new Set([...L.PAW, ...L.SIT, ...Object.values(L.CARRY).flat()]);
  for (let s = 0; s < 150; s++) {
    let had = [];
    play(s, person(s, { react: s % 2 ? 300 : 500, wait: s % 3 ? 250 : 1200 }), (g, old) => {
      if (g.judged && !old.judged) {
        had = [...g.slots, g.carry?.dish];
        if (looks.has(g.line) && g.line.includes("雞")) assert.ok(had.includes("chicken"), g.line);
        if (g.line.includes("嘴巴")) assert.ok(g.eaten.length, g.line);
        assert.doesNotMatch(g.line, /那個貓罐頭|一個貓罐頭/);
      }
    });
  }
});
test("被抓過的人，結果卡上阿嬤不會誇牠乖", () => {
  for (const r of [{ bites: 0, dishes: 0 }, { bites: 9, dishes: 4 }, { bites: 40, dishes: 15 }]) for (const caught of [1, 2]) {
    const c = G.sceneOf({ ...r, lucky: 0, caught, touched: true, quote: null });
    assert.doesNotMatch(c.line, /乖|記錯|胃口/);
    assert.equal(c.ama, "shout");
  }
});
test("連續玩，話不會一直重複", () => {
  let said = [];
  let last = [];
  for (let s = 0; s < 6; s++) {
    let g = G.newGame(1, s, said);
    const hand = person(s);
    const now = [];
    for (let i = 0; g.phase !== "done"; i++) {
      const was = g.quotes.length;
      g = G.step(g, FRAME, hand(g, i * FRAME));
      if (g.quotes.length > was) now.push(G.quoteText(g.quotes.at(-1)));
    }
    said = g.said.slice(-40);
    assert.ok(now.filter((t) => last.includes(t)).length <= Math.ceil(now.length / 2), `第 ${s + 1} 局和上一局太像`);
    last = now;
  }
});

// ── 結局和分享 ───────────────────────────────────────
test("11 種結局都到得了，標題不重複", () => {
  const R = (bites, dishes, lucky, caught, touched = true) => G.endingOf({ bites, dishes, lucky, caught, touched });
  const got = [R(0, 0, 0, 0, false), R(0, 0, 2, 1), R(40, 15, 9, 1), R(76, 27, 3, 1), R(64, 22, 3, 1), R(30, 12, 3, 0), R(30, 12, 3, 1), R(10, 5, 3, 1), R(30, 12, 3, 3), R(10, 5, 3, 3), R(0, 0, 0, 3)];
  assert.deepEqual([...got].sort(), [...G.ENDING_IDS].sort());
  assert.equal(new Set(Object.values(G.ENDINGS).map((e) => e.title)).size, G.ENDING_IDS.length);
});
test("真的玩也會出現不少種結局", () => {
  const seen = new Set();
  for (let s = 0; s < 150; s++) for (const o of [{ react: 290 }, { react: 330, greedy: true }, { react: 600, wait: 900 }]) seen.add(G.endingOf(G.resultOf(play(s, person(s, o)))));
  assert.ok(seen.size >= 7, [...seen].join());
});
test("分享網址：來回都一樣，亂改的不收", () => {
  for (let s = 0; s < 60; s++) {
    const g = play(s, person(s));
    const at = G.bestQuote(g.quotes);
    const one = { ...G.resultOf(g), quote: at < 0 ? null : g.quotes[at] };
    const code = G.encodeShare(one);
    assert.match(code, /^[0-9x-]+$/);
    assert.deepEqual(G.decodeShare(code), one);
  }
  for (const bad of [null, "", "x", "1-2-3", "999-1-0-0-1-x-0", "5-0-0-0-1-x-0", "3-9-0-0-1-x-0", "1-1-0-4-1-x-0", "1-1-0-0-2-x-0", "1-1-0-0-1-99-0", "1-1-0-0-1-1-19", "1-1-0-0-1-x-0-1", "-1-1-0-0-1-x-0", "<b>-1-0-0-1-x-0", "1.5-1-0-0-1-x-0", "1-1-0-0-1-x-0 ", "0-0-0-2-0-x-0", "0-0-5-0-0-x-0", "3-1-0-0-0-x-0"]) assert.equal(G.decodeShare(bad), null, String(bad));
});
test("每種結果都有一幕可以畫，圖都在", () => {
  for (const s of [{ bites: 0, dishes: 0, lucky: 0, caught: 0, touched: false }, { bites: 9, dishes: 4, lucky: 0, caught: 1, touched: true }, { bites: 60, dishes: 20, lucky: 0, caught: 0, touched: true }, { bites: 3, dishes: 1, lucky: 0, caught: 3, touched: true }]) {
    const c = G.sceneOf({ ...s, quote: null });
    assert.ok(c.line);
    for (const f of [A.amaSrc(c.ama), A.catSrc(c.cat)]) assert.ok(fs.existsSync(path.join(PUB, f)), f);
  }
  const c = G.sceneOf({ bites: 9, dishes: 3, lucky: 2, caught: 1, touched: true, quote: { kind: "carry", dish: "fish", i: 0 } });
  assert.deepEqual([c.ama, c.cat, c.dish], ["look", "lucky", "fish"]);
});
test("換行：標點不掉到行首，一個字都不少", () => {
  for (const s of ALL) for (const w of [6, 9, 12, 16]) {
    const lines = wrap(s, w, (t) => [...t].length);
    assert.equal(lines.join("").replaceAll(" ", ""), s.replaceAll(" ", ""));
    // 台詞本來就用「…」開頭的不算
    for (const l of lines.slice(1)) assert.doesNotMatch(l, /^[，。、！？；：」）…]/, `${s} → ${lines}`);
  }
  assert.deepEqual(chunks("「好。」"), ["「好。」"]);
});

// ── 素材 ────────────────────────────────────────────
test("圖：都在、去過背、不太大", async () => {
  let total = 0;
  for (const f of [...A.FIRST, ...A.LATER]) {
    const file = path.join(PUB, f);
    const m = await sharp(file).metadata();
    assert.ok(m.hasAlpha && m.width <= 800 && m.height <= 900, f);
    total += fs.statSync(file).size;
  }
  assert.ok(total < 900_000, `${total}`);
  // 換表情時人不能跳：阿嬤每一張同樣大
  const sizes = await Promise.all(A.AMA.map(async (k) => { const m = await sharp(path.join(PUB, A.amaSrc(k))).metadata(); return `${m.width}x${m.height}`; }));
  assert.equal(new Set(sizes).size, 1, sizes.join());
  const cats = await Promise.all(["sneak", "still"].map(async (k) => { const m = await sharp(path.join(PUB, A.catSrc(k))).metadata(); return m.width; }));
  assert.ok(Math.abs(cats[0] - cats[1]) <= 6, cats.join());
});
test("分享縮圖 1200×630、不超過 300 KB", async () => {
  const file = path.join(PUB, "images/offering-cat/share.png");
  const m = await sharp(file).metadata();
  assert.deepEqual([m.width, m.height], [1200, 630]);
  assert.ok(fs.statSync(file).size < 300_000);
});
test("聲音：每個動作對得到檔案，全部加起來不超過 700 KB", () => {
  const dir = path.join(PUB, "sounds/offering-cat");
  const text = JSON.stringify(S.SOUNDS);
  let total = 0;
  for (const f of fs.readdirSync(dir)) {
    total += fs.statSync(path.join(dir, f)).size;
    assert.ok(text.includes(f.replace(/\.mp3$/, "")), `${f} 沒有用到`);
  }
  for (const f of text.match(/\/sounds\/[^"]+\.mp3/g) ?? []) assert.ok(fs.existsSync(path.join(PUB, f)), f);
  assert.ok(total < 700_000, String(total));
});
test("字型：這頁用到的字都在子集裡", () => {
  const css = fs.readFileSync(path.join(ROOT, "app/offering-cat/font.css"), "utf8");
  const have = new Set([...css.matchAll(/U\+([0-9A-F]+)/g)].map((m) => String.fromCodePoint(parseInt(m[1], 16))));
  assert.deepEqual(charsUsed("offering-cat").filter((c) => !have.has(c)), [], "請重跑 node scripts/mini-game/font.mjs offering-cat \"Huninn Offering\"");
  assert.ok(fs.existsSync(path.join(PUB, "fonts/offering-cat/OFL.txt")));
});
