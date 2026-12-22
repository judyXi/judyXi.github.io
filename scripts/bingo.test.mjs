// 「你的 2026 中了幾格？」的規則和題庫檢查：node --test scripts/bingo.test.mjs
import "./bingo-ts.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const B = await import("../app/bingo/rules.ts");
const { DECKS, DECK_IDS, OWN_SAYS } = await import("../app/bingo/decks.ts");
const T = await import("../app/bingo/text.ts");
const PRESETS = ["work", "cat", "taiwan"];

/** 另外寫一份笨方法：畫成 5×5 的表，一條一條數 */
function slow(marks) {
  const g = Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => Math.floor(marks / 2 ** (r * 5 + c)) % 2 === 1));
  const out = [];
  for (let r = 0; r < 5; r++) if (g[r].every(Boolean)) out.push(r);
  for (let c = 0; c < 5; c++) if (g.every((row) => row[c])) out.push(5 + c);
  if (g.every((row, i) => row[i])) out.push(10);
  if (g.every((row, i) => row[4 - i])) out.push(11);
  return out;
}
const mask = (...cells) => cells.reduce((m, i) => m + 2 ** i, 0);
/** 固定的亂數，每次跑都一樣 */
function rng(seed) {
  let a = seed;
  return () => ((a = (Math.imul(a ^ (a >>> 15), 2246822507) + 0x9e3779b9) >>> 0), a / 2 ** 32);
}

test("連線：20 萬種蓋法，跟笨方法一格不差", () => {
  const r = rng(7);
  for (let i = 0; i < 200_000; i++) {
    // 一半蓋得很滿，才會真的有很多線
    let m = 0;
    const p = i % 2 ? 0.5 : 0.88;
    for (let k = 0; k < 25; k++) if (r() < p) m += 2 ** k;
    assert.deepEqual(B.linesOf(m), slow(m));
  }
  assert.deepEqual(B.linesOf(B.FULL), slow(B.FULL));
  assert.equal(B.linesOf(B.FULL).length, 12);
});

test("中心格最後蓋：橫、直、兩條斜線一次連四條；收回來四條一起消失", () => {
  const star = [2, 7, 10, 11]; // 中間橫、中間直、兩條斜
  const cells = new Set([2, 7, 10, 11].flatMap((l) => B.LINE_CELLS[l]));
  assert.equal(cells.size, 17);
  cells.delete(12);
  let card = { marks: mask(...cells), edits: {} };
  assert.deepEqual(B.linesOf(card.marks), []);
  const on = B.press("work", card, 12, 1);
  assert.deepEqual([...on.talk.fresh].sort((a, b) => a - b), star);
  assert.equal(on.talk.names.length, 4);
  assert.equal(on.talk.kind, "line");
  const off = B.press("work", on.card, 12, 2);
  assert.deepEqual(B.linesOf(off.card.marks), []);
  assert.equal(off.card.marks, card.marks);
  assert.equal(off.talk.kind, "off");
  assert.equal(B.recapOf("work", on.card).lines.length, 4);
  assert.equal(B.recapOf("work", off.card).lines.length, 0);
  assert.notEqual(B.recapOf("work", on.card).title.name, B.recapOf("work", off.card).title.name);
});

test("蓋章再收回，一定回到原來的樣子", () => {
  const r = rng(99);
  for (let n = 0; n < 5000; n++) {
    const marks = Math.floor(r() * (B.FULL + 1));
    const i = Math.floor(r() * 25);
    const a = B.press("taiwan", { marks, edits: {} }, i, 1).card;
    assert.equal(B.has(a.marks, i), !B.has(marks, i));
    assert.equal(B.press("taiwan", a, i, 2).card.marks, marks);
  }
});

test("最後一格蓋滿：講全滿，連的線也對", () => {
  for (let i = 0; i < 25; i++) {
    const { card, talk } = B.press("cat", { marks: B.FULL - 2 ** i, edits: {} }, i, 1);
    assert.equal(card.marks, B.FULL);
    assert.equal(talk.kind, "full");
    assert.deepEqual(talk.fresh, slow(B.FULL).filter((l) => !slow(B.FULL - 2 ** i).includes(l)));
  }
});

test("差一格連線會提醒，空白格不算", () => {
  const four = mask(0, 1, 2, 3);
  assert.equal(B.almost("work", { marks: four, edits: {} }), 4);
  assert.equal(B.almost("mine", { marks: four, edits: { 0: "a", 1: "b", 2: "c", 3: "d" } }), null);
  assert.equal(B.almost("mine", { marks: four, edits: { 0: "a", 1: "b", 2: "c", 3: "d", 4: "e" } }), 4);
  assert.equal(B.almost("work", { marks: B.FULL, edits: {} }), null);
});

test("空白格蓋不下去", () => {
  const card = { marks: 0, edits: { 3: "有字" } };
  assert.equal(B.press("mine", card, 0, 1).card.marks, 0);
  assert.equal(B.press("mine", card, 0, 1).talk.kind, "note");
  assert.equal(B.press("mine", card, 3, 1).card.marks, 8);
});

test("年度回顧：每一種線數都有稱號，沒連線也有名場面和宜忌", () => {
  const cases = [[0, 0], [mask(0, 6, 13), 1], [mask(0, 1, 2, 3, 4), 2], [mask(0, 1, 2, 3, 4, 5, 6, 7, 8, 9), 3], [mask(0, 1, 2, 3, 4, 5, 10, 15, 20, 6, 12, 18, 24, 9, 14, 19), 4], [B.FULL - 1, 5], [B.FULL, 6]];
  for (const d of DECK_IDS) {
    const edits = d === "mine" ? Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i, `第 ${i} 件`])) : {};
    for (const [marks, level] of cases) {
      const r = B.recapOf(d, { marks, edits });
      assert.equal(r.title.name, DECKS[d].titles[level].name, `${d} ${level}`);
      assert.equal(r.count, B.countOf(marks));
      assert.equal(r.scenes.length, Math.min(3, r.count));
      assert.equal(new Set(r.scenes.map((s) => s.cell)).size, r.scenes.length);
      for (const s of r.scenes) assert.ok(B.has(marks, s.cell), "名場面一定是有蓋章的");
      assert.equal(new Set(r.yi).size, 2);
      assert.equal(new Set(r.ji).size, 2);
      assert.ok(B.headline(r));
    }
  }
});

test("年度回顧只講有蓋的格子和有連的線（隨機 3000 張）", () => {
  const r = rng(3);
  for (let n = 0; n < 3000; n++) {
    const marks = Math.floor(r() * (B.FULL + 1));
    for (const d of PRESETS) {
      const re = B.recapOf(d, { marks, edits: {} });
      assert.deepEqual(re.lines.map((l) => l.id).sort((a, b) => a - b), slow(marks));
      const ok = new Set(DECKS[d].cells.flatMap((c, i) => (B.has(marks, i) ? [c.yi, c.ji] : [])));
      if (re.count > 12) for (const w of [...re.yi, ...re.ji]) assert.ok(ok.has(w), `${d} 沒蓋到「${w}」那一格`);
    }
  }
});

test("改掉兩格以上的線，不硬套原本的名字", () => {
  assert.equal(B.lineTalk("work", { 0: "x" }, 0).name, "打卡線");
  assert.equal(B.lineTalk("work", { 0: "x", 1: "y" }, 0).name, DECKS.mine.lines[0].name);
});

test("網址：蓋章和自己寫的字，傳出去再讀回來一模一樣", () => {
  const texts = ["垃圾車的音樂一響，我穿拖鞋跑出今年最快的一百公尺", "👨‍👩‍👧‍👦全家🇹🇼在搶票😭", "a|b\"<script>", "ok", "𠮷野家"];
  for (const d of DECK_IDS) {
    for (const edits of [{}, { 12: texts[0] }, Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i, texts[i % texts.length]]))]) {
      for (const marks of d === "mine" && !edits[0] ? [0] : [0, 1, B.FULL, mask(12, 24)]) {
        const code = B.encode({ deck: d, marks, edits });
        assert.match(code, /^[A-Za-z0-9._-]+$/);
        assert.deepEqual(B.decode(code), { deck: d, marks, edits });
      }
    }
  }
  const longest = B.encode({ deck: "mine", marks: B.FULL, edits: Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i, "很長的字".repeat(6)])) });
  assert.ok(longest.length < 2000, `最長的網址 ${longest.length}`);
});

test("亂寫的網址讀不進來，也不會壞掉", () => {
  for (const bad of ["", "w", "x1", "w-1", "wzzzzz", "wzzzzzz", "w1.!!!", "w1 ", "W1", "w1..", "__proto__", "w1.%E4", "c".repeat(9999)]) assert.equal(B.decode(bad), null, bad);
  // 看得懂一半的，只留看得懂的
  assert.deepEqual(B.decode("m1.QUJD"), { deck: "mine", marks: 0, edits: {} });
  const code = B.encode({ deck: "mine", marks: B.FULL, edits: { 0: "字".repeat(500), 1: "\u202E反過來", 2: "   " } });
  const got = B.decode(code);
  assert.equal(T.lengthOf(got.edits[0]), 24);
  assert.equal(got.edits[1], "反過來");
  assert.equal(got.edits[2], undefined);
  assert.equal(got.marks, 3);
});

test("存在手機裡的資料壞掉，也整理成能用的", () => {
  for (const bad of [null, undefined, 5, "x", [], { marks: -1 }, { marks: 1.5 }, { marks: "3" }, { marks: 2 ** 25 }, { marks: NaN, edits: [1, 2] }, { edits: { 99: "x", a: "y", 1: 7 } }])
    assert.deepEqual(B.tidy("work", bad), { marks: 0, edits: {} });
});

// ── 題庫 ───────────────────────────────────────────────

test("題庫：25 格、12 條線、7 個稱號，沒有漏", () => {
  for (const d of DECK_IDS) {
    assert.equal(DECKS[d].cells.length, 25);
    assert.equal(DECKS[d].lines.length, 12);
    assert.equal(DECKS[d].titles.length, 7);
  }
  for (const d of PRESETS) for (const c of DECKS[d].cells) {
    assert.ok(c.say, c.text);
    assert.equal(Number(!!c.yi) + Number(!!c.ji), 1, `${c.text}：宜和忌要剛好寫一個`);
    assert.ok(T.lengthOf(c.yi ?? c.ji) <= 5, `${c.yi ?? c.ji} 太長`);
    const rows = c.text.split("|").map((r) => r.replace(/，$/, "")); // 行尾的逗號不印
    assert.ok(rows.length <= 4, c.text);
    for (const row of rows) assert.ok(T.lengthOf(row.replace(/[A-Za-z0-9 ]+/g, (m) => "字".repeat(Math.ceil(m.length * 0.62)))) <= 5, `「${row}」一行超過 5 個字`);
  }
});

test("題庫：沒有重複的話", () => {
  const all = PRESETS.flatMap((d) => [...DECKS[d].cells.flatMap((c) => [c.text, c.say, c.yi ?? c.ji]), ...DECKS[d].lines.flatMap((l) => [l.name, l.say]), ...DECKS[d].titles.flatMap((t) => [t.name, t.say])]);
  const seen = new Set();
  for (const t of all) {
    assert.ok(!seen.has(t), `重複：${t}`);
    seen.add(t);
  }
});

// ── 排字 ───────────────────────────────────────────────

const RATIOS = [1.06, 1, 0.94, 0.9, 0.86];
const wide = (s) => T.letters(s).reduce((n, g) => n + T.widthOf(g), 0);
function inside(text, own, ratio) {
  const f = T.fitCell(text, own, ratio);
  for (const l of f.lines) assert.ok(wide(l) * f.size <= 0.96, `「${l}」太寬 ${(wide(l) * f.size).toFixed(2)}`);
  assert.ok(f.lines.length * f.size * T.LEADING <= ratio * 0.96, `「${text}」太高`);
  assert.equal(f.lines.join("").replaceAll(" ", ""), (own ? text : text.replaceAll("，|", "").replaceAll("|", "")).replaceAll(" ", ""), "字有少");
  return f;
}
test("排字：現成的格子幾乎不用縮", () => {
  for (const d of PRESETS) for (const c of DECKS[d].cells) for (const r of RATIOS) {
    const f = inside(c.text, false, r);
    assert.ok(f.size >= 0.168, `${c.text} 縮到 ${f.size.toFixed(3)}`);
  }
});
test("排字：自己寫的長句、表情符號、英文、網址都塞得進去，24 個字也還看得清楚", () => {
  const samples = [
    "垃圾車的音樂一響，我穿拖鞋跑出今年最快的一百公尺", "😭".repeat(24), "👨‍👩‍👧‍👦".repeat(24), "字".repeat(24), "https://judyxi.github.io", "WWWWWWWWWWWWWWWWWWWWWWWW",
    "「「「「「「「「「「「「」」」」」」」」」」」」", "，，，，，，，，，，，，，，，，，，，，，，，，", "a", "老闆說 OK 的時候通常 not OK", "🇹🇼🇯🇵🇰🇷三國行程排在同一週😵‍💫", "今年 1/1 到 12/31 都在減肥", "ก็็็็็็็็็็็็", "🧋×🍗＝💸",
  ];
  for (const s of samples) for (const r of RATIOS) {
    assert.ok(T.lengthOf(s) <= 24, s);
    const f = inside(s, true, r);
    // 1080 的圖上一格寬約 200，手機看圖大約縮成三分之一：字要有 26 以上
    if (!/😭|👨|W/.test(s)) assert.ok(f.size * 200 >= 26, `${s} 只剩 ${(f.size * 200).toFixed(1)}`);
  }
});
test("算字數：表情符號算一個字，看不見的字不算", () => {
  assert.equal(T.lengthOf("👨‍👩‍👧‍👦"), 1);
  assert.equal(T.lengthOf("🇹🇼🇹🇼"), 2);
  assert.equal(T.cleanText("\u200B\u200B"), "");
  assert.equal(T.cleanText(" a\n\n b\t"), "a b");
  assert.equal(T.cleanText("字\uD83D"), "字");
  assert.equal(T.lengthOf(T.cleanText("👍🏽".repeat(40))), 24);
});

test("從別套借來的格子：分行、貓講的話、宜忌都跟著過來", () => {
  const t = DECKS.taiwan.cells[12];
  const own = t.text.replaceAll("|", "");
  assert.deepEqual(B.faceOf("mine", { 3: own }, 3), { text: t.text, own: false });
  assert.equal(B.sayOf("mine", { 3: own }, 3), t.say);
  assert.ok(B.recapOf("mine", { marks: 8, edits: { 3: own } }).yi.includes(t.yi));
  const got = B.borrow([own], 24, rng(5));
  assert.equal(new Set(got).size, 24);
  assert.ok(!got.includes(own));
  assert.equal(B.borrow([], 999).length, 75);
});
test("跟朋友比：題目被改過的格子不算一起中", () => {
  const theirs = { marks: mask(0, 1, 2), edits: {} };
  assert.deepEqual(B.compare("work", { marks: mask(1, 2, 3), edits: { 2: "我改過" } }, theirs), { both: [1], only: [0, 2], count: 3 });
});
test("斷行：放得下的時候不拆詞", () => {
  assert.deepEqual(T.fitCell("第一次自己換燈泡", true, 0.89).lines, ["第一次自己", "換燈泡"]);
});

test("字型：畫面上會出現的字，子集裡都有", async () => {
  const { charsUsed } = await import("./bingo-assets.mjs");
  const css = fs.readFileSync(new URL("../app/bingo/font.css", import.meta.url), "utf8");
  const used = await charsUsed();
  for (const [name, chars] of [["Bingo Sans", used.sans], ["Bingo Serif", used.serif]]) {
    const have = new Set([...css.matchAll(/@font-face \{[^}]*\}/g)].filter((m) => m[0].includes(`"${name}"`)).flatMap((m) => [...m[0].matchAll(/U\+([0-9A-Fa-f]+)/g)].map((u) => parseInt(u[1], 16))));
    assert.deepEqual([...chars].filter((c) => !have.has(c.codePointAt(0))), [], `${name} 少了字，跑 node scripts/bingo-assets.mjs font`);
  }
});

test("自己寫的格子可能是任何事，也可能是朋友寫的：貓的話不能笑人，也不能說是誰寫的", () => {
  const all = [...OWN_SAYS, ...DECKS.mine.lines.map((l) => l.say), ...DECKS.mine.titles.map((t) => t.say)];
  for (const s of all) assert.doesNotMatch(s, /笑|你自己寫|你出的|你打這行|搶|下坡|怪不了/, s);
  const edits = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i, `第 ${i} 件`]));
  const r = B.recapOf("mine", { marks: 31, edits });
  assert.match(B.shareText("mine", r, false), /^我寫了一張 2026 賓果，我中 5 格/);
  assert.match(B.shareText("mine", r, true), /^朋友寫的 2026 賓果，我中 5 格/);
});
