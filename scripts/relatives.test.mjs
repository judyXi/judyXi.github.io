// 「過年親戚連環問」的檢查：node --test scripts/relatives.test.mjs
import "./relatives-ts.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { charsUsed } from "./relatives-chars.mjs";

const { QUESTIONS, PEOPLE, CAT_LINES, WHO_IDS, QUICK, QUICK_REPLIES } = await import("../app/relatives/questions.ts");
const G = await import("../app/relatives/game.ts");
const { wrap, chunks } = await import("../app/relatives/card.ts");
const { phrases } = await import("../app/relatives/Phrases.tsx");
const { cuesOf, streakOf } = await import("../app/relatives/cues.ts");
const { notesOf, tensionOf } = await import("../app/relatives/sound/connect.ts");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** 固定的亂數，同一個種子每次都一樣 */
const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const slotOf = (g, style) => g.order.findIndex((i) => G.getQuestion(g.q).answers[i].style === style);
/** 照一種打法玩完一局。choose 回傳第幾個按鈕、"cat"，或 null（不講話）。連問預設都不回，quick 可以換 */
function play(g, choose, rand, think = 2500, quick = null) {
  for (let i = 0; i < 400 && g.phase !== "done"; i++) {
    if (g.phase === "rush" && quick) {
      g = G.answer(G.tick(g, g.run, Math.min(700, g.limit - g.t - 1), rand), g.run, quick(g), rand);
      continue;
    }
    if (g.phase !== "ask") {
      g = G.tick(g, g.run, g.limit - g.t, rand);
      continue;
    }
    g = G.tick(g, g.run, Math.min(think, g.limit), rand);
    if (g.phase !== "ask") continue;
    const c = choose(g);
    if (c === null) g = G.tick(g, g.run, g.limit - g.t, rand);
    else g = c === "cat" ? G.releaseCat(g, g.run, rand) : G.answer(g, g.run, c);
  }
  assert.equal(g.phase, "done");
  return g;
}
const prefer = (...styles) => (g) => {
  const slot = styles.map((s) => slotOf(g, s)).find((i) => i >= 0);
  return slot ?? 0;
};

// ── 題庫 ────────────────────────────────────────────
test("至少 40 題，題目、回答、反應都沒有重複", () => {
  assert.ok(QUESTIONS.length >= 40, String(QUESTIONS.length));
  assert.ok(QUESTIONS.filter((q) => !q.follow).length >= 40);
  const same = (list, what) => assert.equal(new Set(list).size, list.length, `${what}有重複：${list.filter((x, i) => list.indexOf(x) !== i)}`);
  same(QUESTIONS.map((q) => q.id), "題號");
  same(QUESTIONS.map((q) => q.ask), "題目");
  same(QUESTIONS.flatMap((q) => [...q.answers.map((a) => a.after), q.silent]), "反應");
  for (const w of WHO_IDS) assert.ok(QUESTIONS.filter((q) => q.who === w && !q.follow).length >= 6, w);
});

test("每題三句話是三種不同的應付法，長度放得進按鈕和卡片", () => {
  for (const q of QUESTIONS) {
    assert.equal(q.answers.length, 3, q.id);
    assert.equal(new Set(q.answers.map((a) => a.style)).size, 3, q.id);
    assert.ok(q.ask.length <= 24, `${q.id} 題目 ${q.ask.length} 字`);
    for (const a of q.answers) {
      assert.ok(a.say.length <= 17, `${q.id} 回答太長：${a.say}`);
      assert.ok(a.after.length <= 42, `${q.id} 反應太長：${a.after}`);
      assert.ok(a.wild >= 1 && a.wild <= 5, q.id);
    }
    assert.ok(q.silent.length <= 42, `${q.id} ${q.silent}`);
  }
});

test("反應給沒玩過的人也看得懂：引號外面不出現你、我", () => {
  const outside = (s) => s.replace(/「[^」]*」/g, "");
  for (const q of QUESTIONS) for (const s of [...q.answers.map((a) => a.after), q.silent]) assert.doesNotMatch(outside(s), /[你我]/, `${q.id} ${s}`);
  for (const s of CAT_LINES) assert.doesNotMatch(s, /[你我]/);
});

test("題目說現在是晚上八點，牆上的鐘也要是八點", () => {
  const d7 = G.getQuestion("d7").answers.map((a) => a.after).join("");
  assert.match(d7, /現在是晚上八點/);
  const stage = fs.readFileSync(path.join(ROOT, "app/relatives/Stage.tsx"), "utf8");
  const [, x, y] = /M0 0v-20M0 0l(-?[\d.]+) (-?[\d.]+)"/.exec(stage).map(Number);
  const hour = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360 / 30;
  assert.ok(Math.abs(hour - 8) < 0.1, `時針指著 ${hour.toFixed(1)}`);
});

test("沒有羞辱人的字眼，也沒有不該公開的名字", () => {
  const all = JSON.stringify([QUESTIONS, PEOPLE, CAT_LINES, G.ENDINGS]);
  for (const bad of ["胖", "肥", "醜", "剩女", "剩男", "魯蛇", "敗犬", "沒出息", "沒用", "笨", "蠢", "老處", "窮酸", "廢物", "矮", "賠錢", "Judy"]) assert.ok(!all.includes(bad), bad);
  assert.doesNotMatch(all, /[—–]|不是.{1,12}而是/);
  // 全形標點：中文裡不混半形逗號和問號
  assert.doesNotMatch(all.replace(/","|":|\],|",|,"|\},|\d,|true,|\w:/g, ""), /[\u4e00-\u9fff][,?!:;]/);
});

test("追問接得上：問的是同一個人，而且每一題追問都有路走得到", () => {
  const reached = new Set();
  for (const q of QUESTIONS) for (const a of q.answers) {
    if (!a.next) continue;
    const n = G.getQuestion(a.next);
    assert.ok(n?.follow, `${q.id} → ${a.next}`);
    assert.equal(n.who, q.who);
    reached.add(a.next);
  }
  assert.deepEqual([...reached].sort(), QUESTIONS.filter((q) => q.follow).map((q) => q.id).sort());
});

// ── 出題 ────────────────────────────────────────────
test("連玩三局，每局都是新題目；連玩一百輪都一樣", () => {
  for (let s = 0; s < 100; s++) {
    const rand = seeded(s);
    let seen = [];
    const rounds = [];
    for (let n = 1; n <= 3; n++) {
      const g = play(G.newGame(n, seen, rand), (x) => Math.floor(rand() * 3) % x.order.length, rand);
      const ids = g.log.map((e) => e.q);
      rounds.push(ids);
      seen = [...seen.filter((id) => !ids.includes(id)), ...ids];
    }
    const all = rounds.flat();
    assert.equal(new Set(all).size, all.length, `種子 ${s}：${rounds.join(" / ")}`);
  }
});

test("同一局不重複，同一個人不連問（追問除外）；第一題是經典款", () => {
  for (let s = 0; s < 300; s++) {
    const { cast, deck } = G.deal(seeded(s), []);
    assert.equal(new Set(cast).size, G.SEATS);
    assert.equal(new Set(deck).size, deck.length);
    assert.ok(G.getQuestion(deck[0]).opener);
    for (const id of deck) assert.ok(cast.includes(G.getQuestion(id).who) && !G.getQuestion(id).follow);
    for (let i = 1; i < 12; i++) assert.notEqual(G.getQuestion(deck[i]).who, G.getQuestion(deck[i - 1]).who, `種子 ${s}`);
  }
});

test("全部看過之後還是能玩，先出最久以前看過的", () => {
  const seen = QUESTIONS.map((q) => q.id);
  const { deck } = G.deal(seeded(5), seen);
  const early = deck.slice(0, 8).reduce((n, id) => n + seen.indexOf(id), 0) / 8;
  const late = deck.slice(-8).reduce((n, id) => n + seen.indexOf(id), 0) / 8;
  assert.ok(early < late);
});

// ── 時間 ────────────────────────────────────────────
test("一局剛好 90 秒；時間用小格或大格走，結果一樣", () => {
  for (const step of [16, 250, 5000, 90_000]) {
    const rand = seeded(1);
    let g = G.newGame(1, [], rand);
    let used = 0;
    // 都不講話的話，和氣和理智會先歸零，所以每步都補滿，只看時間
    while (g.phase !== "over" && used < 200_000) {
      g = G.tick({ ...g, peace: 100, calm: 100 }, 1, step, rand);
      if (g.phase !== "over" && g.phase !== "done") used += step;
      if (g.phase === "done") break;
    }
    assert.ok(used <= G.ROUND_MS && used > G.ROUND_MS - step - 1, `${step}：${used}`);
    assert.equal(g.end, "time");
    assert.equal(g.left, 0);
  }
});

test("上一局留下來的計時和點擊，碰不到新的一局", () => {
  const rand = seeded(2);
  const old = play(G.newGame(1, [], rand), prefer("dodge", "flip"), rand);
  assert.equal(old.phase, "done");
  let g = G.tick(G.newGame(2, [], rand), 2, 500, rand);
  const before = structuredClone(g);
  for (let i = 0; i < 50; i++) {
    g = G.tick(g, 1, 60_000, rand);
    g = G.answer(g, 1, i % 3);
    g = G.releaseCat(g, 1, rand);
    g = G.skip(g, 1, rand);
  }
  assert.deepEqual(g, before);
  assert.equal(g.left, G.ROUND_MS - 500);
});

test("時間到之後怎麼點都不會再改變結果", () => {
  const rand = seeded(3);
  let g = G.tick(G.newGame(1, [], rand), 1, 600, rand);
  g = G.answer(g, 1, 0);
  g = { ...g, left: 1, peace: 50, calm: 50 };
  g = G.tick(g, 1, 1, rand);
  assert.equal(g.phase, "over");
  const frozen = structuredClone(g);
  for (const slot of [0, 1, 2]) g = G.answer(g, 1, slot);
  g = G.skip(G.releaseCat(g, 1, rand), 1, rand);
  assert.deepEqual(g, frozen);
  g = G.tick(g, 1, G.OVER_MS, rand);
  assert.equal(g.phase, "done");
  assert.equal(G.tick(g, 1, 99_999, rand), g);
});

test("連點只算一次：題目剛換的一瞬間不收，同一題不會答兩次", () => {
  const rand = seeded(4);
  let g = G.newGame(1, [], rand);
  assert.equal(G.answer(g, 1, 0), g);
  assert.equal(G.releaseCat(g, 1, rand), g);
  g = G.tick(g, 1, G.GUARD_MS, rand);
  const once = G.answer(g, 1, 1);
  assert.equal(once.log.length, 1);
  assert.equal(G.answer(once, 1, 1), once);
  assert.equal(G.skip(once, 1, rand), once);
  const next = G.skip(G.tick(once, 1, G.GUARD_MS, rand), 1, rand);
  assert.equal(next.phase, "ask");
  assert.equal(G.answer(next, 1, 1), next);
  for (const slot of [-1, 3, 1.5, NaN, undefined]) assert.equal(G.answer(g, 1, slot), g);
});

test("離開再回來：時間、分數、題目都不變，這一題至少還有三秒", () => {
  const rand = seeded(6);
  let g = G.newGame(1, [], rand);
  g = G.tick(g, 1, g.limit - 200, rand);
  const back = G.resume(g);
  for (const k of ["left", "peace", "calm", "q", "phase", "log"]) assert.deepEqual(back[k], g[k], k);
  assert.ok(back.limit - back.t >= 3000);
  // 沒快到期就完全不動，不能靠暫停多拿時間
  const early = G.tick(G.newGame(1, [], rand), 1, 1000, rand);
  assert.deepEqual(G.resume(early), early);
  // 反覆暫停也不會讓總時間變多
  let h = g;
  let used = g.t;
  for (let i = 0; i < 200 && h.phase === "ask"; i++) {
    h = G.tick(G.resume(h), 1, 1000, rand);
    used += 1000;
    if (used > 95_000) break;
  }
  assert.ok(h.left <= G.ROUND_MS - Math.min(used, G.ROUND_MS) + 1);
});

test("貓一局只能放一次", () => {
  const rand = seeded(7);
  let g = G.tick(G.newGame(1, [], rand), 1, 500, rand);
  g = G.releaseCat(g, 1, rand);
  assert.ok(g.catUsed);
  g = G.tick(g, 1, g.limit, rand);
  g = G.tick(g, 1, 500, rand);
  assert.equal(G.releaseCat(g, 1, rand), g);
});

test("同一招連用三次會被看出來", () => {
  const rand = seeded(8);
  const g = play(G.newGame(1, [], rand), prefer("flip", "dodge"), rand);
  const flips = g.log.map((e) => G.styleOf(e) === "flip");
  g.log.forEach((e, i) => {
    if (G.styleOf(e) === "flip") assert.equal(e.stale, i >= 2 && flips[i - 1] && flips[i - 2], `第 ${i + 1} 題`);
  });
});

// ── 結局 ────────────────────────────────────────────
test("十種下場都玩得到，回答真的影響結果", () => {
  const got = {};
  const keep = (g) => (got[G.endingOf(g)] ??= g);
  const calmFirst = (g) => (g.calm < 45 ? prefer("flip", "dodge", "flood", "nod")(g) : g.peace < 45 ? prefer("nod", "dodge", "flood", "flip")(g) : null);
  // 每題都挑兩邊加起來最划算的
  const best = (g) => {
    const v = g.order.map((i) => {
      const [p, c] = G.costOf(G.getQuestion(g.q).answers[i]);
      return Math.min(g.peace + p, g.calm + c) * 3 + p + c;
    });
    return v.indexOf(Math.max(...v));
  };
  for (let s = 0; s < 400; s++) {
    const r = seeded(s);
    const run = (f, think) => keep(play(G.newGame(1, [], r), f, r, think));
    run(prefer("nod", "dodge", "flood"));
    run(prefer("flip", "flood", "dodge"));
    run((g) => calmFirst(g) ?? prefer("dodge", "flood", "flip")(g));
    run((g) => calmFirst(g) ?? prefer("flood", "dodge", "flip")(g));
    run((g) => calmFirst(g) ?? prefer("nod", "dodge", "flip")(g));
    run((g) => calmFirst(g) ?? prefer("flip", "dodge", "nod")(g));
    run(() => null);
    // 一路敷衍到快不行才放貓，之後認真應付
    run((g) => (g.catUsed ? best(g) : Math.min(g.calm, g.peace) <= 20 ? "cat" : prefer("nod", "flip")(g)));
    run((g) => (!g.catUsed && Math.min(g.calm, g.peace) < 45 ? "cat" : best(g)));
    // 題目認真挑，連問也認真回
    keep(play(G.newGame(1, [], r), best, r, 2500, quickSlot));
    run((g) => Math.floor(r() * 3) % g.order.length);
  }
  assert.deepEqual(Object.keys(got).sort(), [...G.ENDING_IDS].sort());
});

test("同一副牌、同一個順序，回答不同，下場就不同", () => {
  const run = (...s) => {
    const r = seeded(7);
    return play(G.newGame(1, [], r), prefer(...s), r);
  };
  const ends = [run("nod", "dodge", "flood"), run("flip", "flood", "dodge")].map(G.endingOf);
  assert.deepEqual(ends, ["dishes", "silence"]);
});

test("一直點同一個位置、亂點，分數都在 0 到 100 之間，也都會結束", () => {
  for (let s = 0; s < 500; s++) {
    const r = seeded(s);
    let g = G.newGame(1, [], r);
    let used = 0;
    while (g.phase !== "done") {
      const ms = r() * 900;
      used += ms;
      g = G.tick(g, 1, ms, r);
      const k = Math.floor(r() * 6);
      g = k < 3 ? G.answer(g, 1, k) : k === 3 ? G.releaseCat(g, 1, r) : k === 4 ? G.skip(g, 1, r) : g;
      assert.ok(g.peace >= 0 && g.peace <= 100 && g.calm >= 0 && g.calm <= 100 && g.left >= 0);
      assert.ok(used < G.ROUND_MS + G.OVER_MS + 1000, "超過 90 秒還沒結束");
    }
    const star = G.starOf(g);
    assert.ok(star >= 0 && star < g.log.length);
  }
});

test("結果卡挑的那一題，跟下場對得起來", () => {
  let washed = 0;
  for (let s = 0; s < 200; s++) {
    const r = seeded(s);
    const g = play(G.newGame(1, [], r), prefer("nod", "dodge", "flood"), r);
    // 運氣好撐到最後，也還是靠點頭撐的
    assert.ok(["dishes", "nod"].includes(G.endingOf(g)));
    if (G.endingOf(g) === "dishes") washed++;
    assert.equal(G.styleOf(g.log[G.starOf(g)]), "nod");
  }
  assert.ok(washed >= 150, `200 局只有 ${washed} 局去洗碗`);
});

test("下場的理由跟玩家做的事對得上", () => {
  const e = (style) => {
    if (style === "silent" || style === "cat") return { q: "a1", reply: style, cat: 0, peace: 0, calm: 0, stale: false, rescue: false };
    const q = QUESTIONS.find((x) => x.answers.some((a) => a.style === style));
    return { q: q.id, reply: q.answers.findIndex((a) => a.style === style), cat: 0, peace: 0, calm: 0, stale: false, rescue: false };
  };
  const end = (list, over = {}) => G.endingOf({ log: list.map(e), peace: 40, calm: 40, end: "time", ...over });
  const text = (id) => Object.values(G.ENDINGS[id]).join("");
  // 大半沒回答、只講過幾句：不能說「一句話都沒說」
  assert.equal(end(["silent", "silent", "silent", "silent", "nod", "flip", "dodge"]), "mute");
  assert.doesNotMatch(text("mute"), /一句(話)?都沒/);
  // 有幾題來不及回，還是可能算敷衍那一型：不能說「每一題都回了」
  assert.equal(end(["nod", "nod", "nod", "silent", "flip"]), "nod");
  assert.doesNotMatch(text("nod") + text("flood"), /每一?題都|有問必答/);
  // 整桌安靜，也可能是玩家一直沒講話造成的
  assert.equal(end(["silent", "silent", "flip"], { end: "peace", peace: 0 }), "silence");
  assert.doesNotMatch(text("silence"), /講完那一句/);
  // 見招拆招不一定三種都用過，不能一樣一樣點名
  assert.equal(end(["flip", "dodge", "flip", "dodge"]), "mix");
  assert.doesNotMatch(text("mix"), /有的敷衍|有的退回/);
  // 用不到三分之一的招，不能拿來當稱號
  assert.equal(end(["silent", "silent", "silent", "silent", "silent", "flip", "flip", "flip", "cat", "nod"].slice(0, 10)), "mix");
});

test("亂按、最嗆、最乖、都不按、認真玩：最後的稱號都說得通", () => {
  for (let s = 0; s < 300; s++) {
    const r = seeded(s);
    const run = (f, think) => play(G.newGame(1, [], r), f, r, think);
    // 大多會先把一條用完；連問那幾段沒被問倒、撐過去的，稱號也要是同一招
    assert.ok(["silence", "flip"].includes(G.endingOf(run(prefer("flip", "flood", "dodge")))));
    assert.ok(["dishes", "nod"].includes(G.endingOf(run(prefer("nod", "dodge", "flood")))));
    // 都不按：題目剛好都很短的時候會被問到第八題，理智先用完
    assert.ok(["mute", "dishes"].includes(G.endingOf(run(() => null))));
    for (const g of [run(() => Math.floor(r() * 3), 600), run((x) => (r() < 0.5 ? null : Math.floor(r() * x.order.length)))]) {
      const id = G.endingOf(g);
      const styles = g.log.map(G.styleOf);
      if (["flip", "nod", "dodge", "flood"].includes(id)) assert.ok(styles.filter((x) => x === id).length * 3 >= g.log.length, `種子 ${s} ${id}`);
      if (id === "mix") assert.ok(new Set(styles.filter(Boolean)).size >= 2, `種子 ${s}`);
      if (id === "cat") assert.ok(g.catUsed);
    }
  }
});

// ── 緊張和起伏 ──────────────────────────────────────
/** 連問的時候照著按：good 是真的就換一句講，不然就跟上一句一樣 */
const quickSlot = (g, good = true) => [0, 1, 2].find((s) => (g.order[s] !== g.rush.last) === good) ?? 0;
/** 像人一樣玩完一局：想到這題時間的一半才回答，連問 0.7 秒回一句。look 可以看每一格 */
function human(g, choose, rand, { quick = quickSlot, think = 0.5, fast = false, look = () => {} } = {}) {
  for (let i = 0; i < 4000 && g.phase !== "done"; i++) {
    const old = g;
    if (g.phase === "ask" && choose && g.t >= g.limit * think) g = G.answer(g, g.run, choose(g), rand);
    else if (g.phase === "rush" && quick && g.t >= 700) g = G.answer(g, g.run, quick(g), rand);
    else if (g.phase === "react" && fast && g.t >= 2000) g = G.skip(g, g.run, rand);
    else g = G.tick(g, g.run, 100, rand);
    look(old, g);
  }
  assert.equal(g.phase, "done");
  return g;
}
const tone = (...want) => (g) => {
  const { answers } = G.getQuestion(g.q);
  return want.map((t) => g.order.findIndex((i) => answers[i].tone === t)).find((i) => i >= 0) ?? 0;
};

test("越到後面問得越快，但題目和反應一定讀得完", () => {
  const cut = [];
  for (const q of QUESTIONS) {
    let before = Infinity;
    for (let left = G.ROUND_MS; left >= 0; left -= 5000) {
      const ms = G.askLimit(q, left);
      assert.ok(ms <= before, `${q.id} 後面反而比較慢`);
      before = ms;
      const chars = q.ask.length + q.answers.reduce((n, a) => n + a.say.length, 0);
      assert.ok(ms >= 1000 + chars * 125, `${q.id} 剩 ${left} 時讀不完`);
      for (const text of [...q.answers.map((a) => a.after), q.silent]) assert.ok(G.reactLimit(text, text, left) >= 800 + text.length * 135, `${q.id} ${text}`);
    }
    cut.push(G.askLimit(q, 14_000) / G.askLimit(q, G.ROUND_MS));
  }
  cut.sort((a, b) => a - b);
  assert.ok(cut[cut.length >> 1] <= 0.8, `最後的速度只快到 ${cut[cut.length >> 1]}`);
  // 真的玩起來，後面的題目給的時間也比較短
  const rand = seeded(5);
  let [first, late] = [0, 0];
  for (let i = 0; i < 60; i++) {
    const limits = [];
    human(G.newGame(1, [], rand), tone("good", "ok"), rand, { look: (a, b) => b.phase === "ask" && a.q !== b.q && limits.push(b.limit) });
    first += limits[0];
    late += limits.at(-1);
  }
  assert.ok(late / first < 0.82, `${late / first}`);
});

test("連問的短句一眼看得完，每位親戚都有，也不跟長題目重複", () => {
  assert.equal(new Set(QUICK.map((q) => q.ask)).size, QUICK.length);
  assert.equal(new Set(QUICK.map((q) => q.id)).size, QUICK.length);
  for (const q of QUICK) assert.ok(q.ask.replace(/[？！]$/, "").length <= 7, q.ask);
  for (const kind of ["siege", "door"]) {
    // 不靠前面題目也聽得懂的，每個人至少兩句，不夠才會有人沒話講
    for (const w of WHO_IDS) assert.ok(QUICK.filter((q) => q.kind === kind && q.who === w && !q.after).length >= 2, `${kind} ${w}`);
  }
  assert.equal(QUICK.filter((q) => q.kind === "bell" && q.who === "rider").length, 8);
  for (const replies of Object.values(QUICK_REPLIES)) for (const say of replies) assert.ok(say.length <= 3);
  for (const q of QUICK) for (const id of q.after ?? []) assert.equal(G.getQuestion(id)?.who, q.who, `${q.ask} 接到別人的題目`);
  const long = new Set(QUESTIONS.map((q) => q.ask));
  assert.ok(QUICK.every((q) => !long.has(q.ask)));
});

test("一局一次全桌圍攻、一次外送員，越問越快；最後十幾秒換成下桌前連問", () => {
  const rand = seeded(11);
  const gaps = [];
  for (let i = 0; i < 300; i++) {
    const seen = { siege: [], bell: [], door: [] };
    const starts = {};
    const ends = {};
    const g = human(G.newGame(1, [], rand), tone("good", "ok"), rand, {
      think: 0.3 + rand() * 0.6,
      look: (a, b) => {
        if (b.phase === "rush-in" && a.phase !== "rush-in") {
          assert.ok(!(b.rush.kind in starts), "同一種連問來了兩次");
          starts[b.rush.kind] = b.left;
        }
        if (a.phase === "rush-out" && b.phase !== "rush-out") ends[a.rush.kind] = b.left;
        if (b.phase === "rush" && (a.phase !== "rush" || a.rush !== b.rush)) seen[b.rush.kind].push([G.quickOf(b.rush), b.limit]);
        if (b.rush) assert.ok(b.peace > 0 && b.calm > 0);
      },
    });
    assert.ok(starts.siege <= G.SIEGE_FROM_MS && starts.siege > 28_000, `圍攻在剩 ${starts.siege} 才開始`);
    assert.equal(seen.siege.length, 6);
    assert.deepEqual(seen.siege.slice(0, 5).map(([q]) => q.who).sort(), [...g.cast].sort());
    assert.equal(seen.siege[5][0].who, null);
    const limits = seen.siege.slice(0, 5).map(([, ms]) => ms);
    assert.deepEqual(limits, [...limits].sort((a, b) => b - a));
    assert.ok(limits[0] > limits[4] && limits[4] >= 2000);
    assert.deepEqual(g.siege, { hits: 6, total: 6 });
    // 圍攻完到最後十秒中間，外送員一定會來，最後十秒之前就走
    assert.ok(starts.bell <= G.BELL_FROM_MS && starts.bell > G.BELL_LAST_MS, `外送員在剩 ${starts.bell} 才來`);
    assert.ok(ends.siege - starts.bell < 16_000, `圍攻完 ${(ends.siege - starts.bell) / 1000} 秒才有下一件事`);
    gaps.push(ends.siege - starts.bell);
    assert.ok(ends.bell > G.FINAL_MS, `外送員到剩 ${ends.bell} 還沒走`);
    assert.deepEqual(g.bell, { hits: 4, total: 4 });
    const bell = seen.bell.map(([, ms]) => ms);
    assert.deepEqual(bell, [...bell].sort((a, b) => b - a));
    assert.ok(bell.length === 4 && bell[0] > bell[3] && bell[3] >= 1900);
    assert.ok(bell[0] < limits[0], "外送員要比圍攻更急");
    if (starts.door) assert.ok(starts.door <= G.DOOR_FROM_MS);
    const asks = seen.door.map(([q]) => q.ask);
    assert.equal(new Set(asks.slice(0, 10)).size, Math.min(10, asks.length), "下桌前前十句有重複");
  }
  gaps.sort((a, b) => a - b);
  assert.ok(gaps[150] < 10_000, `一般要等 ${gaps[150] / 1000} 秒`);
});

test("連問：換一句就擋下，同一句連講或沒接到算漏；手指彈兩下不會算兩次", () => {
  const rand = seeded(3);
  const enter = () => {
    let g = { ...G.newGame(1, [], rand), left: 45_000, phase: "react", t: 0, limit: 10, peace: 50, calm: 50, chain: 2 };
    g = G.tick(g, 1, 10, rand);
    assert.equal(g.phase, "rush-in");
    assert.equal(G.answer(g, 1, 0, rand), g, "還沒開始不能按");
    return G.tick(g, 1, g.limit, rand);
  };
  let g = enter();
  assert.equal(G.answer(G.tick(g, 1, 100), 1, 0, rand).quick, 0, "剛換題的一瞬間不收");
  g = G.answer(G.tick(g, 1, 400), 1, 0, rand);
  assert.deepEqual([g.rush.marks, g.chain, g.quick], [[true], 3, 1]);
  assert.equal(G.answer(g, 1, 0, rand), g, "彈第二下不算");
  const twice = G.answer(G.tick(g, 1, 400), 1, 0, rand);
  assert.deepEqual([twice.rush.marks, twice.chain], [[true, false], 0]);
  assert.ok(twice.peace < g.peace && twice.calm < g.calm);
  const late = G.tick(g, 1, g.limit, rand);
  assert.deepEqual(late.rush.marks, [true, false]);
  // 全部擋下來有獎勵，連問的結果不混進長題目的紀錄
  let all = enter();
  while (all.phase === "rush") all = G.answer(G.tick(all, 1, 400), 1, quickSlot(all), rand);
  assert.equal(all.phase, "rush-out");
  assert.deepEqual(all.siege, { hits: 6, total: 6 });
  assert.ok(all.peace >= 50 + G.PRIZE.siege.perfect + 6 && all.calm === all.peace);
  assert.equal(all.log.length, 0);
  // 只剩一點點的人，圍攻全漏也不會當場出局
  let low = { ...enter(), peace: 3, calm: 40 };
  while (low.phase === "rush") low = G.tick(low, 1, low.limit, rand);
  assert.equal(low.peace, 3);
  assert.equal(low.end, null);
});

test("外送員：全擋下有獎勵，漏掉比圍攻更痛，但不會當場出局；被打斷的追問等他走了再問", () => {
  const rand = seeded(12);
  const enter = (more = {}) => {
    let g = { ...G.newGame(1, [], rand), left: 28_000, siege: { hits: 6, total: 6 }, phase: "react", t: 0, limit: 10, peace: 50, calm: 50, chain: 0, ...more };
    g = G.tick(g, 1, 10, rand);
    assert.deepEqual([g.phase, g.rush.kind, g.rush.list.length], ["rush-in", "bell", 4]);
    return G.tick(g, 1, g.limit, rand);
  };
  let all = enter();
  while (all.phase === "rush") all = G.answer(G.tick(all, 1, 400), 1, quickSlot(all), rand);
  assert.deepEqual([all.phase, all.bell, all.peace, all.calm], ["rush-out", { hits: 4, total: 4 }, 50 + G.PRIZE.bell.perfect, 50 + G.PRIZE.bell.perfect]);
  let none = enter();
  while (none.phase === "rush") none = G.tick(none, 1, none.limit, rand);
  assert.ok(none.peace <= 38 && none.peace === none.calm && none.end === null);
  let low = enter({ peace: 9 });
  while (low.phase === "rush") low = G.tick(low, 1, low.limit, rand);
  assert.equal(low.peace, G.RUSH_FLOOR);
  const next = QUESTIONS.find((q) => q.follow).id;
  let g = enter({ queued: next });
  assert.deepEqual(G.restore(JSON.parse(JSON.stringify({ ...g, log: all.log.length ? all.log : [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }] })))?.rush, g.rush, "重新整理接得回來");
  while (g.phase.startsWith("rush")) g = G.tick(g, 1, g.limit, rand);
  assert.deepEqual([g.phase, g.q], ["ask", next]);
  // 時間太晚就不來了，不跟最後十秒擠在一起
  const late = G.tick({ ...G.newGame(1, [], rand), left: G.BELL_LAST_MS, siege: { hits: 6, total: 6 }, phase: "react", t: 0, limit: 10 }, 1, 10, rand);
  assert.equal(late.phase, "ask");
});

test("要靠前面題目才聽得懂的短句，前面沒問過就不會出現；問過的那局會出現", () => {
  const rand = seeded(17);
  const byId = new Map(QUICK.map((q) => [q.id, q]));
  let called = 0;
  for (let i = 0; i < 1500; i++) {
    human(G.newGame(1, [], rand), () => Math.floor(rand() * 3), rand, {
      think: 0.3 + rand() * 0.5,
      look: (a, b) => {
        if (b.phase !== "rush-in" || a.phase === "rush-in") return;
        for (const id of b.rush.list) {
          const { ask, after } = byId.get(id);
          if (!after) continue;
          called++;
          assert.ok(b.log.some((e) => after.includes(e.q)), `沒問過就出現：${ask}`);
        }
      },
    });
  }
  assert.ok(called > 100, `1500 局只接到 ${called} 次`);
  // 這兩句看字就知道在講前面的事，一定要有標記
  for (const word of ["衣服", "那張紙", "代號", "貼出去"]) for (const q of QUICK.filter((x) => x.ask.includes(word))) assert.ok(q.after?.length, q.ask);
});

test("連擊：不踩雷就往上加，每五下一個紅包；踩雷、沒接到、又用同一招就歸零", () => {
  const rand = seeded(21);
  let [gifts, breaks] = [0, 0];
  for (let i = 0; i < 200; i++) {
    human(G.newGame(1, [], rand), () => Math.floor(rand() * 3), rand, {
      quick: (g) => (rand() < 0.8 ? quickSlot(g) : quickSlot(g, false)),
      look: (a, b) => {
        assert.ok(b.best >= b.chain && b.best >= a.best);
        if (b.log.length === a.log.length) return;
        const e = b.log.at(-1);
        const kind = G.gradeOf(e);
        if (kind === "win" || kind === "hold") assert.equal(b.chain, a.chain + 1);
        else assert.deepEqual([b.chain, e.broke], [0, a.chain]);
        assert.equal(e.gift ?? false, b.chain > 0 && b.chain % G.GIFT_EVERY === 0);
        gifts += e.gift ? 1 : 0;
        breaks += e.broke > 2 ? 1 : 0;
      },
    });
  }
  assert.ok(gifts > 20 && breaks > 20, `${gifts} ${breaks}`);
  // 連擊越長，同一句補得越多
  const base = { ...G.newGame(1, [], rand), t: 1000 };
  const slot = tone("good", "ok")(base);
  const with0 = G.answer({ ...base, chain: 0 }, 1, slot).log[0];
  const with3 = G.answer({ ...base, chain: 3 }, 1, slot).log[0];
  assert.ok(with3.peace > with0.peace && with3.calm > with0.calm);
});

test("第一次玩也撐得住：每題都挑最糟的也看得到圍攻，亂選的人幾乎都超過一分鐘", () => {
  const rand = seeded(8);
  let worst = Infinity;
  let minute = 0;
  const worse = (g) => {
    const cost = g.order.map((i) => G.costOf(G.getQuestion(g.q).answers[i])).map(([a, b]) => Math.min(g.peace + a, g.calm + b));
    return cost.indexOf(Math.min(...cost));
  };
  for (let i = 0; i < 300; i++) {
    const bad = human(G.newGame(1, [], rand), worse, rand, { quick: null });
    assert.ok(bad.siege, "圍攻之前就輸了");
    worst = Math.min(worst, G.secondsLasted(bad));
    if (G.secondsLasted(human(G.newGame(1, [], rand), () => Math.floor(rand() * 3), rand, { quick: () => Math.floor(rand() * 3) })) >= 60) minute++;
  }
  assert.ok(worst >= 55, `最快 ${worst} 秒就輸`);
  assert.ok(minute >= 295, `300 局只有 ${minute} 局超過一分鐘`);
});

test("動作很快、從頭到尾只用一招的人，也看得到圍攻，之後才會輸", () => {
  const rand = seeded(14);
  for (const [s, end] of [["flip", "silence"], ["nod", "dishes"]]) {
    let same = 0;
    for (let i = 0; i < 200; i++) {
      const g = human(G.newGame(1, [], rand), prefer(s, "flood", "dodge"), rand, { think: 0.25, fast: true });
      assert.ok(g.siege, `${s} 只撐 ${G.secondsLasted(g)} 秒`);
      if (G.endingOf(g) === end) same++;
    }
    assert.ok(same >= 190, `${s} 只有 ${same} 局是 ${end}`);
  }
});

test("像人的速度玩，十種下場都到得了", () => {
  const rand = seeded(2);
  const got = new Set();
  const maybe = (f, p) => (g) => (rand() < p ? f(g) : Math.floor(rand() * 3));
  const by = (s) => (g) => Math.max(0, slotOf(g, s));
  for (const how of [tone("good", "ok"), maybe(by("flip"), 0.65), maybe(by("nod"), 0.65), maybe(by("dodge"), 0.8), maybe(by("flood"), 0.8), by("flip"), by("nod"), maybe(by("nod"), 0)]) {
    for (let i = 0; i < 60; i++) got.add(G.endingOf(human(G.newGame(1, [], rand), how, rand)));
  }
  got.add(G.endingOf(human(G.newGame(1, [], rand), null, rand, { quick: null })));
  // 快撐不住才放貓
  for (let i = 0; i < 40; i++) {
    let g = G.newGame(1, [], rand);
    while (g.phase !== "done") {
      if (g.phase === "ask" && g.t > 4000) g = !g.catUsed && Math.min(g.peace, g.calm) <= 20 ? G.releaseCat(g, 1, rand) : G.answer(g, 1, maybe(by("nod"), 0.6)(g), rand);
      else if (g.phase === "rush" && g.t > 700) g = G.answer(g, 1, quickSlot(g), rand);
      else g = G.tick(g, 1, 100, rand);
    }
    got.add(G.endingOf(g));
  }
  assert.deepEqual([...got].sort(), [...G.ENDING_IDS].sort());
});

test("聲音的觸發點：每句一聲、圍攻和外送員各一次、最後十秒每秒一下、結束一次", () => {
  const rand = seeded(6);
  for (let i = 0; i < 40; i++) {
    const n = {};
    const beats = [];
    const g = human(G.newGame(1, [], rand), tone("good", "ok"), rand, {
      look: (a, b) => cuesOf(a, b).forEach((c) => {
        n[c] = (n[c] ?? 0) + 1;
        if (c.startsWith("beat")) beats.push(Math.ceil(b.left / 1000));
      }),
    });
    assert.equal(g.end, "time");
    assert.deepEqual(beats, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    assert.deepEqual([n.beat, n["beat-last"], n.siege, n.clear, n.bell, n.sent, n.brace, n.final, n.end], [7, 3, 1, 1, 1, 1, 1, 1, 1]);
    assert.equal(n.block, g.quick - (n.bad ?? 0) + g.log.filter((e) => ["flop", "silent"].includes(G.gradeOf(e))).length);
    assert.equal(n.press, g.log.filter((e) => e.reply !== "silent").length + g.quick);
    assert.equal(n.gift ?? 0, g.gifts);
  }
  assert.deepEqual(cuesOf(null, G.newGame(1, [], rand)), []);
  assert.deepEqual(cuesOf(G.newGame(1, [], rand), G.newGame(2, [], rand)), []);
});

test("叮聲連擋一次高半音，漏掉就從頭；全擋、紅包、斷連擊各有自己的聲音，同一瞬間只留一個主角", () => {
  const say = (cues, more = {}) => notesOf({ cues, streak: 1, secs: 40, endless: false, ...more });
  const names = (...a) => say(...a).map(([n]) => n);
  // 照真的一局的圍攻走一遍：擋、擋、擋、漏、擋、擋
  const rand = seeded(4);
  let g = { ...G.newGame(1, [], rand), left: 45_000, phase: "react", t: 0, limit: 10, chain: 0 };
  g = G.tick(g, 1, 10, rand);
  g = G.tick(g, 1, g.limit, rand);
  const ups = [];
  for (const good of [true, true, true, false, true, true]) {
    const old = g;
    g = G.answer(G.tick(g, 1, 400), 1, quickSlot(g, good), rand);
    const ding = say(cuesOf(old, g), { streak: streakOf(g) }).filter(([n]) => n === "ding");
    ups.push(ding.length ? ding[0][1].up : null);
  }
  assert.deepEqual(ups, [0, 1, 2, null, 0, 1]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((streak) => say(["block"], { streak })[0][1].up), [0, 1, 2, 3, 4, 5]);
  // 下桌前可以擋很多句，不會一直尖上去
  for (let streak = 1; streak < 40; streak++) for (const [, how] of say(["block"], { streak, endless: true })) assert.ok(Math.abs(how?.up ?? 0) <= 12 && (how?.size ?? 1) <= 1);
  assert.deepEqual(names(["press", "block", "gift", "clear"]), ["press", "ding", "clear"]);
  assert.deepEqual(names(["press", "good", "gift"]), ["press", "gift"]);
  assert.deepEqual(names(["press", "bad", "break"]), ["press", "break"]);
  assert.deepEqual(names(["bell"]), ["doorbell"]);
  // 縮緊的那一刻是低音，不跟心跳疊；心跳一下比一下重，最後三秒快一倍
  assert.deepEqual(names(["final", "beat"], { secs: 10 }), ["boom"]);
  const size = (secs) => say(["beat"], { secs })[0][1].size;
  assert.ok(size(4) > size(9));
  assert.deepEqual(names(["beat-last"], { secs: 2 }), ["heart", "heart"]);
  assert.deepEqual([0, 1, 2, 3].map((h) => tensionOf(h, false)), [0, 1, 2, 3]);
  assert.equal(tensionOf(3, true), 4);
});

test("聲音檔齊全，而且只放選中的那一首", async () => {
  const { MUSIC } = await import("../app/relatives/sound/version.ts");
  const { pick, relatives } = await import("../app/relatives/sound/presets.ts");
  const { music, sounds, folder } = pick(relatives, MUSIC);
  const need = [music.base.file, ...music.layers.map((t) => t.file), ...sounds.map((n) => `${n}.mp3`)].sort();
  const dir = path.join(ROOT, "public", folder);
  assert.deepEqual(fs.readdirSync(dir).sort(), need);
  assert.ok(need.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) < 400 * 1024);
});

test("連問到一半重新整理接得回來；離開再回來，那一句重新給時間、總時間不變", () => {
  const rand = seeded(9);
  let g = { ...G.newGame(4, [], rand), left: 45_000, phase: "react", t: 0, limit: 10, log: [{ q: "a1", reply: 1, cat: 0, peace: 1, calm: 1, stale: false, rescue: false }] };
  g = G.tick(g, 4, 10, rand);
  assert.deepEqual(G.restore(JSON.parse(JSON.stringify(g))), g);
  g = G.answer(G.tick(g, 4, g.limit + 500, rand), 4, 1, rand);
  g = G.tick(g, 4, 900, rand);
  assert.deepEqual(G.restore(JSON.parse(JSON.stringify(g))), g);
  const back = G.resume(g);
  assert.deepEqual([back.t, back.left, back.peace, back.calm, back.rush], [0, g.left, g.peace, g.calm, g.rush]);
  for (const rush of [null, {}, { ...g.rush, kind: "x" }, { ...g.rush, list: ["siege-aunt-9"] }, { ...g.rush, at: 7 }, { ...g.rush, marks: [1] }, { ...g.rush, last: 3 }]) {
    assert.equal(G.restore({ ...g, rush }), null, JSON.stringify(rush));
  }
  for (const over of [{ chain: -1 }, { best: "9" }, { siege: { hits: 9, total: 6 } }, { quick: null }]) assert.equal(G.restore({ ...g, ...over }), null, JSON.stringify(over));
});

test("畫面沒有快速閃光：一直重複的動畫不改顏色和明暗，要改也慢過一秒", () => {
  const css = fs.readFileSync(path.join(ROOT, "app/relatives/relatives.css"), "utf8");
  const frames = Object.fromEntries([...css.matchAll(/@keyframes ([\w-]+) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map((m) => [m[1], m[2]]));
  assert.ok(Object.keys(frames).length >= 14);
  let loops = 0;
  for (const [, list] of css.matchAll(/animation: ([^;}]+)/g)) {
    for (const one of list.split(/,(?![^(]*\))/)) {
      const name = Object.keys(frames).find((n) => new RegExp(`(^|\\s)${n}(\\s|$)`).test(one.trim()));
      if (!name || !/infinite/.test(one)) continue;
      loops++;
      if (/opacity|color|background|fill|filter/.test(frames[name])) assert.ok(parseFloat(/([\d.]+)s/.exec(one)[1]) >= 1, one);
    }
  }
  assert.ok(loops >= 3);
});

// ── 分享網址和存檔 ──────────────────────────────────
test("分享網址來回轉換不走樣，裡面沒有個人資料", () => {
  for (let s = 0; s < 300; s++) {
    const r = seeded(s);
    const g = play(G.newGame(1, [], r), (x) => [0, 1, 2, "cat", null][Math.floor(r() * 5)] ?? (x, null), r);
    g.log.forEach((_, i) => {
      const shared = G.shareOf(g, i);
      const code = G.encodeShare(shared);
      assert.match(code, /^[a-z]+-[a-h]\d-(s|k\d|[012])-\d+-\d+-[01]$/);
      assert.deepEqual(G.decodeShare(code), shared, code);
    });
  }
});

test("亂改的網址一律當作沒有", () => {
  const good = "flip-a1-1-90-9-0";
  assert.ok(G.decodeShare(good));
  const bad = [
    null, "", " ", "😀😀😀", "親戚", "a".repeat(5000), "flip", `${good}-1`, ` ${good}`, `${good}\n`, "FLIP-a1-1-90-9-0", "flip-a9-1-90-9-0", "flip-z1-1-90-9-0",
    "flip-a1-3-90-9-0", "flip-a1-1-91-9-0", "flip-a1-1-30-9-0", "flip-a1-1-90-0-0", "flip-a1-k9-90-9-1", "flip-a1-k1-90-9-0", "flip-a1-1-90-9-2",
    "toString-a1-1-90-9-0", "constructor-a1-1-90-9-0", "<script>alert(1)</script>", "flip-a1-1-90-9-0&x=1", "flip-a1--1-90-9-0", "flip-a1-1-9e1-9-0",
  ];
  for (const b of bad) assert.equal(G.decodeShare(b), null, String(b).slice(0, 40));
});

test("存檔被改壞就當作沒有；正常的接得回來", () => {
  const r = seeded(9);
  let g = G.tick(G.newGame(3, [], r), 3, 1200, r);
  g = G.tick(G.answer(g, 3, 1), 3, 300, r);
  const copy = (over = {}) => ({ ...JSON.parse(JSON.stringify(g)), ...over });
  assert.deepEqual(G.restore(copy()), g);
  const over = G.restore(copy({ phase: "over", end: "time", left: 0, t: 5, limit: 1700 }));
  assert.equal(over.phase, "done");
  const bad = [
    null, undefined, 0, "x", [], {}, copy({ cast: ["aunt"] }), copy({ cast: null }), copy({ deck: ["zz"] }), copy({ left: 90_001 }), copy({ left: -1 }), copy({ left: null }),
    copy({ peace: 999 }), copy({ calm: "70" }), copy({ phase: "win" }), copy({ q: "zz" }), copy({ order: [0, 0, 1] }), copy({ order: null }), copy({ t: 1e9 }), copy({ end: "boom" }),
    copy({ log: [{ q: "zz" }] }), copy({ log: null }), copy({ log: [] }), copy({ log: [{ ...g.log[0], reply: 7 }] }), copy({ log: [{ ...g.log[0], cat: 60 }] }), copy({ phase: "done", end: null }),
  ];
  for (const b of bad) assert.equal(G.restore(b), null, JSON.stringify(b)?.slice(0, 120));
});

// ── 卡片排版和素材 ──────────────────────────────────
test("卡片換行：不掉字，標點不會跑到行首", () => {
  const measure = (s) => [...s].reduce((n, ch) => n + (ch < "\u007f" ? 22 : 41), 0);
  const all = QUESTIONS.flatMap((q) => [q.ask, q.silent, ...q.answers.flatMap((a) => [a.say, a.after])]);
  for (const s of [...all, "一".repeat(90), "x".repeat(200), "😀".repeat(30), "「「「好」」」！！！", ""]) {
    const lines = wrap(s, 700, measure);
    assert.equal(lines.join("").replaceAll(" ", ""), s.replaceAll(" ", ""), s);
    for (const l of lines.slice(1)) assert.doesNotMatch(l, /^[，。、！？；：」』）]/, `${s} → ${lines.join("／")}`);
    for (const l of lines.slice(0, -1)) assert.doesNotMatch(l, /「$/);
  }
  assert.equal(chunks("好，走！").length, 2);
});

test("每一小句切開再接回去不掉字，標點不會自己成為一句", () => {
  const all = QUESTIONS.flatMap((q) => [q.ask, q.silent, ...q.answers.flatMap((a) => [a.say, a.after])]);
  for (const s of [...all, ...CAT_LINES, ...Object.values(G.ENDINGS).map((e) => e.more), "「朋～友～喔～」兩個字", "喔……好啊", "", "？"]) {
    const cut = phrases(s);
    assert.equal(cut.join(""), s);
    if (s !== "？") for (const p of cut) assert.doesNotMatch(p, /^[，。、！？；：」』）]/, s);
  }
});

test("插圖的每一條線都畫得出來：八位親戚乘上所有表情、十種下場、分享縮圖", async () => {
  const { createElement: h } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Relative, GirlHead, Rider } = await import("../app/relatives/art/People.tsx");
  const { EndingScene } = await import("../app/relatives/art/Endings.tsx");
  const { ShareCover } = await import("../app/relatives/art/ShareCover.tsx");
  const moods = ["idle", "ask", "wait", "sleep", "chat", "smug", "happy", "stun", "sweat", "busy", "puzzled"];
  const art = [
    ...WHO_IDS.flatMap((who) => moods.map((look) => [`${who} ${look}`, h(Relative, { who, look })])),
    ...["ask", "happy", "ko", "smug"].map((look) => [`外送員 ${look}`, h(Rider, { look })]),
    ...["calm", "smile", "open", "side", "chew", "grin", "tired"].map((look) => [`玩家 ${look}`, h(GirlHead, { look })]),
    ...G.ENDING_IDS.map((id) => [id, h(EndingScene, { id })]),
    ["分享縮圖", h(ShareCover, { cat: "data:image/webp;base64,AA==" })],
  ];
  const need = { m: 2, l: 2, t: 2, h: 1, v: 1, c: 6, s: 4, q: 4, a: 7, z: 0 };
  const num = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
  for (const [name, el] of art) {
    const svg = renderToStaticMarkup(el);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, name);
    for (const [, d] of svg.matchAll(/ d="([^"]*)"/g)) {
      for (const [, cmd, args] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
        const n = (args.match(num) ?? []).length;
        const per = need[cmd.toLowerCase()];
        const rest = args.replace(num, "").replace(/[\s,]/g, "");
        // 圓弧的 0/1 旗標可以黏在一起寫，數量不一定剛好，只查有沒有多餘的字
        assert.ok(rest === "" && (cmd.toLowerCase() === "a" || (per ? n > 0 && n % per === 0 : n === 0)), `${name}：${d}`);
      }
    }
  }
});

test("貓的圖都在、大小對得上，加起來不拖慢開啟", async () => {
  const { CAT_SIZE } = await import("../app/relatives/art/cats.ts");
  const dir = path.join(ROOT, "public", "images", "relatives");
  let total = 0;
  for (const [pose, size] of Object.entries(CAT_SIZE)) {
    const file = path.join(dir, `cat-${pose}.webp`);
    const { width, height, format, hasAlpha } = await sharp(file).metadata();
    assert.deepEqual([[width, height], format, hasAlpha], [size, "webp", true], pose);
    total += fs.statSync(file).size;
  }
  assert.ok(total < 70 * 1024, `${total}`);
  assert.ok(fs.statSync(path.join(dir, "cat-peek.webp")).size < 20 * 1024, "開頭那張要小");
});

test("頁面用到的每個字，字型檔裡都有", () => {
  const css = fs.readFileSync(path.join(ROOT, "app/relatives/font.css"), "utf8");
  const [ui, bank] = [...css.matchAll(/unicode-range: ([^;]+);/g)].map((m) => new Set(m[1].split(", ").map((u) => parseInt(u.slice(2), 16))));
  const used = charsUsed();
  const miss = (text, set) => [...text].filter((ch) => !set.has(ch.codePointAt(0)));
  assert.deepEqual(miss(used.ui, ui), [], "ui：重跑 node scripts/relatives-assets.mjs font");
  assert.deepEqual(miss(used.bank, new Set([...ui, ...bank])), [], "bank：重跑 node scripts/relatives-assets.mjs font");
  for (const f of ["huninn-ui.woff2", "huninn-bank.woff2"]) {
    const buf = fs.readFileSync(path.join(ROOT, "public/fonts/relatives", f));
    assert.equal(buf.subarray(0, 4).toString(), "wOF2");
    assert.ok(buf.length < 130_000, `${f} ${buf.length}`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, "public/fonts/relatives/OFL.txt")));
});

test("分享縮圖 1200×630，不會太大", async () => {
  const file = path.join(ROOT, "public/images/relatives/share.png");
  const { width, height } = await sharp(file).metadata();
  assert.deepEqual([width, height], [1200, 630]);
  assert.ok(fs.statSync(file).size < 300_000);
});

test("要公開的檔案裡沒有自己電腦上的路徑", () => {
  const files = [
    ...fs.readdirSync(path.join(ROOT, "app/relatives"), { recursive: true }).map((f) => path.join("app/relatives", f)),
    ...fs.readdirSync(path.join(ROOT, "scripts")).filter((f) => f.startsWith("relatives")).map((f) => path.join("scripts", f)),
  ].filter((f) => /\.(ts|tsx|mjs|css|md|py)$/.test(f));
  assert.ok(files.length > 25, String(files.length));
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), "utf8"), /[A-Za-z]:[\\/]+Users[\\/]|\/(?:Users|home)\/[a-z]/, f);
});
