// 紅包換鈔的算數、存檔、公告資料。node --test scripts/red-envelope/unit.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ROOT, load } from "./load.mjs";

const { MAX_PACK, MAX_PACKS, MONEY_LEN, NOTES, budgetOf, habit, packName, plan, readMoney, slipOf, slipText, split, tidyMoney, worth } = await load("money.ts");
const { EMPTY, isEmpty, newId, nextName, parseSaved, sample } = await load("store.ts");
const { layers } = await load("art.tsx");
const { CHECKED, NEW_YEAR, NOTICE } = await load("newyear.ts");

let k = 0;
const pack = (amount, thick = false, name = "") => ({ id: `p${++k}`, name, amount: String(amount), thick });
const counts = (p) => NOTES.map((n) => p.counts[n]);

test("6,000、3,600、600：千 9、五百 2、百元 2，共 10,200 元", () => {
  const p = plan([pack("6,000"), pack("3,600"), pack("600")]);
  assert.deepEqual(p.lines.map(counts), [[6, 0, 0], [3, 1, 1], [0, 1, 1]]);
  assert.deepEqual(counts(p), [9, 2, 2]);
  assert.equal(p.total, 10200);
  assert.equal(p.cash, 10200);
  assert.equal(p.bags, 3);
  assert.deepEqual(NOTES.map((n) => p.naive[n]), [10, 0, 2]);
});

test("兩包各 600：五百和百元各兩張，不是 1 張千元加 2 張百元", () => {
  const p = plan([pack(600), pack(600)]);
  assert.deepEqual(counts(p), [0, 2, 2]);
  assert.deepEqual(NOTES.map((n) => p.naive[n]), [1, 0, 2]);
});

test("只改一包用百元鈔，另一包不變", () => {
  const p = plan([pack(600, true), pack(600)]);
  assert.deepEqual(p.lines.map(counts), [[0, 0, 6], [0, 1, 1]]);
  assert.deepEqual(counts(p), [0, 1, 7]);
  assert.equal(p.total, 1200);
  assert.equal(p.naive, null, "選了厚一點就不用拿總額來比");
});

test("湊不出來：說哪一包差多少，金額不動", () => {
  const packs = [pack(1250, false, "媽媽"), pack(600), pack(50, false, "弟弟"), pack(1250, true)];
  const before = JSON.stringify(packs);
  const p = plan(packs);
  assert.deepEqual(p.short.map((l) => [packName(l.pack, l.at), l.short]), [["媽媽", 50], ["弟弟", 50], ["第 4 包", 50]]);
  assert.deepEqual(p.lines.map(counts), [[1, 0, 2], [0, 1, 1], [0, 0, 0], [0, 0, 12]]);
  assert.equal(p.total, 3150, "總額照填的算");
  assert.equal(p.cash, 3000, "換鈔只算湊得出來的");
  assert.equal(p.bags, 4);
  assert.equal(JSON.stringify(packs), before);
});

test("1 到 20,000 每個金額：張數乘面額加上差額，一定等於原本的金額，而且是最少張", () => {
  // 用另一種算法對：動態規劃找最少張數
  const top = 20000, best = Array(top / 100 + 1).fill(Infinity);
  best[0] = 0;
  for (let i = 1; i < best.length; i++) for (const n of [1, 5, 10]) if (i >= n) best[i] = Math.min(best[i], best[i - n] + 1);
  for (let v = 1; v <= top; v++) {
    const big = split(v, false), hundred = split(v, true);
    assert.equal(worth(big.counts) + big.short, v);
    assert.equal(worth(hundred.counts) + hundred.short, v);
    assert.ok(big.short < 100 && hundred.short === big.short);
    assert.equal(big.counts[1000] + big.counts[500] + big.counts[100], best[Math.floor(v / 100)], `${v} 元`);
    assert.equal(hundred.counts[1000] + hundred.counts[500], 0);
  }
});

test("隨機 3,000 份名單：每一包都包得出來，合計等於各包相加", () => {
  let seed = 20270206;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 3000; i++) {
    const packs = Array.from({ length: 1 + rnd(MAX_PACKS) }, () => pack((1 + rnd(rnd(2) ? 99 : 9998)) * (rnd(4) ? 100 : 1), rnd(4) === 0));
    const p = plan(packs);
    const left = { ...p.counts };
    for (const l of p.lines) for (const n of NOTES) left[n] -= l.counts[n];
    assert.deepEqual(Object.values(left), [0, 0, 0]);
    assert.equal(p.total, packs.reduce((t, x) => t + Number(x.amount), 0));
    assert.equal(p.total - p.cash, p.short.reduce((t, l) => t + l.short, 0));
    const s = slipOf(p);
    assert.equal(s.rows.reduce((t, r) => t + r.sum, 0), p.cash);
    assert.equal(s.rows.reduce((t, r) => t + r.count, 0), s.sheets);
  }
});

test("金額怎麼打都看得懂；看不懂的說原因，不亂猜", () => {
  const ok = { "600": 600, " 3,600 ": 3600, "６０００": 6000, "3，600元": 3600, "NT$1,200": 1200, "$ 800": 800, "0600": 600, "2000塊": 2000, "999999": MAX_PACK, "NT$ 100,000 元": 100000, "600\u200b": 600, "3,600元整": 3600, "＄８００": 800 };
  for (const [s, v] of Object.entries(ok)) assert.deepEqual(readMoney(s), { state: "ok", value: v }, s);
  for (const s of ["", "   ", "　", "元"]) assert.equal(readMoney(s).state, "empty", JSON.stringify(s));
  for (const s of ["-600", "−600", "－600", "6²", "NT$ 1,000,000", "600.5", "600.", "0", "000", "六百", "1萬", "6e3", "0x10", "🧧", "600+600", "1000000", "9".repeat(30), "Infinity", "<b>1</b>"]) {
    const m = readMoney(s);
    assert.equal(m.state, "bad", s);
    assert.ok(m.why.length > 4, s);
  }
  assert.equal(tidyMoney("3600"), "3,600");
  for (const s of ["六百", "600.5", "-1", ""]) assert.equal(tidyMoney(s), s, "看不懂的原樣留著");
});

test("另外寫一套算法（看數字的位數，不用除法）對 4,000 份名單：張數、袋數、總額、差額、預算都一樣", () => {
  let seed = 20260206;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const wide = (s) => s.replace(/\d/g, (d) => "０１２３４５６７８９"[d]);
  const comma = (n) => n.toLocaleString("en-US");
  const dress = [String, comma, (n) => wide(String(n)), (n) => wide(comma(n)).replaceAll(",", "，"), (n) => ` ${n} `, (n) => `$${comma(n)}`, (n) => `NT$${n}`, (n) => `${n}元`, (n) => `00${n}`];
  const junk = ["", "0", "-600", "600.5", "六百", "🧧", "1000000", "1/2", "NaN", "１．５", "1e3"];
  const byDigit = (v, thick) => {
    const s = String(v).padStart(7, "0"), h = Number(s.at(-3));
    return { notes: thick ? [0, 0, Number(s.slice(0, -2))] : [Number(s.slice(0, -3)), h >= 5 ? 1 : 0, h % 5], short: Number(s.slice(-2)) };
  };
  for (let i = 0; i < 4000; i++) {
    const want = { bags: 0, total: 0, notes: [0, 0, 0], short: 0, waiting: 0 };
    const packs = Array.from({ length: rnd(i % 50 ? 13 : MAX_PACKS + 1) }, () => {
      const thick = rnd(3) === 0;
      if (rnd(6) === 0) { want.waiting++; return pack(junk[rnd(junk.length)], thick); }
      const v = [(1 + rnd(99)) * 100, 1 + rnd(9999), 550, 1250, 1 + rnd(MAX_PACK), MAX_PACK, 1 + rnd(99)][rnd(7)];
      const one = byDigit(v, thick);
      want.bags++; want.total += v; want.short += one.short; one.notes.forEach((n, k) => { want.notes[k] += n; });
      return pack(dress[rnd(dress.length)](v), thick);
    });
    const p = plan(packs), budget = 1 + rnd(300000);
    assert.deepEqual({ bags: p.bags, total: p.total, notes: counts(p), short: p.short.reduce((t, l) => t + l.short, 0), waiting: p.waiting.length }, want);
    assert.equal(p.cash, want.total - want.short);
    assert.equal(budgetOf(dress[rnd(dress.length)](budget), p.total).left, budget - want.total);
  }
});

test("4 和單數：只提醒一句，照樣算；快速按鈕的金額都不會被提醒", () => {
  for (const v of [400, 1400, 4000, 14000, 4500]) assert.match(habit(v), /有 4/, String(v));
  for (const v of [500, 1100, 1500, 2100, 3900]) assert.match(habit(v), /單數/, String(v));
  for (const v of [600, 1000, 1200, 1600, 2000, 3000, 3600, 5000, 6000, 10000]) assert.equal(habit(v), "", String(v));
  for (const v of [400, 500]) assert.doesNotMatch(habit(v), /死|不吉利|禁忌|白包|不行|不能|別包/, "不嚇人");
  const p = plan([pack(4400), pack(1500)]);
  assert.deepEqual([p.bags, p.total, ...counts(p)], [2, 5900, 5, 1, 4]);
});

test("金額不到 500 的那包留著「厚一點」也不影響提醒", () => {
  assert.deepEqual(NOTES.map((n) => plan([pack(600), pack(600), pack(300, true)]).naive[n]), [1, 1, 0]);
});

test("沒填、看不懂的先不算，也不算紅包袋", () => {
  const p = plan([pack(600), pack(""), pack("abc"), pack(0)]);
  assert.equal(p.bags, 1);
  assert.equal(p.total, 600);
  assert.equal(p.waiting.length, 3);
  const none = plan([]);
  assert.deepEqual([none.bags, none.total, none.cash, ...counts(none)], [0, 0, 0, 0, 0, 0]);
});

test("預算：剩多少、剛好、超過、沒填", () => {
  assert.equal(budgetOf("12,000", 10200).left, 1800);
  assert.equal(budgetOf("10200", 10200).left, 0);
  assert.equal(budgetOf("10000", 10200).left, -200);
  assert.equal(budgetOf("", 10200).left, null);
  assert.equal(budgetOf("很多", 10200).left, null);
  assert.equal(budgetOf("9999999", 0).left, 9999999, "預算可以比一包的上限大");
});

test("給銀行的內容只有張數和加總，沒有名字，也看不出每包多少", () => {
  const packs = [pack("6,000", false, "王媽媽"), pack("3,600", false, "陳阿公"), pack("600", false, "小明")];
  const s = slipOf(plan(packs));
  assert.deepEqual(Object.keys(s).sort(), ["cash", "rows", "sheets"]);
  assert.deepEqual(s.rows.map((r) => Object.keys(r).sort()), Array(3).fill(["count", "note", "sum"]));
  const all = JSON.stringify(s) + slipText(s);
  for (const no of ["王媽媽", "陳阿公", "小明", "6,000", "3,600"]) assert.ok(!all.includes(no), no);
  assert.equal(slipText(s), "麻煩換新鈔：1000 元 9 張，500 元 2 張，100 元 2 張。一共 13 張，10,200 元。");
  assert.deepEqual(slipOf(plan([pack(2000)])).rows.map((r) => r.note), [1000], "0 張的不列");
});

test("名字：同名加號碼、編號不重複、空白叫第幾包", () => {
  const list = [];
  for (let i = 0; i < 4; i++) list.unshift({ ...pack(600, false, nextName(list, "小孩")), id: newId(list) });
  assert.deepEqual(list.map((p) => p.name), ["小孩 4", "小孩 3", "小孩 2", "小孩"]);
  assert.equal(new Set(list.map((p) => p.id)).size, 4);
  assert.equal(nextName(list, "小孩 2"), "小孩 5", "從第二包再複製，接著往下編");
  assert.equal(nextName(list, ""), "");
  const long = "很".repeat(20);
  assert.equal([...nextName([{ name: long }], long)].length, 20);
  assert.equal(packName({ name: "   " }, 2), "第 3 包");
});

test("存檔：讀得回來；壞掉、被改過也打得開", () => {
  assert.deepEqual(parseSaved(JSON.stringify(sample())), sample());
  assert.ok(isEmpty(EMPTY) && !isEmpty(sample()));
  for (const bad of [null, "", "{", "null", "1", "[]", '"x"', '{"packs":1}', '{"packs":[null,1,{"id":5},{"id":"x1"}]}']) assert.deepEqual(parseSaved(bad), EMPTY, String(bad));
  const dirty = parseSaved(JSON.stringify({ budget: 5, packs: [{ id: "p1", name: 3, amount: null, thick: "yes" }, { id: "p1" }, { id: "p2", name: "字".repeat(999), amount: "6".repeat(99), thick: true }] }));
  assert.deepEqual(dirty.packs.map((p) => [p.id, p.name.length, p.amount.length, p.thick]), [["p1", 0, 0, false], ["p2", 40, MONEY_LEN, true]]);
  assert.equal(parseSaved(JSON.stringify({ packs: Array.from({ length: 500 }, (_, i) => ({ id: `p${i}` })) })).packs.length, MAX_PACKS);
});

test("紅包露出來的鈔票：每種至少一張，最多 12 張", () => {
  for (const c of [{ 1000: 0, 500: 0, 100: 0 }, { 1000: 6, 500: 0, 100: 0 }, { 1000: 999, 500: 1, 100: 4 }, { 1000: 1, 500: 1, 100: 120 }]) {
    const l = layers(c);
    const n = c[1000] + c[500] + c[100];
    assert.equal(l.length <= 12 && (n > 12 || l.length === n), true);
    for (const k of NOTES) assert.equal(l.includes(k), c[k] > 0);
  }
});

test("過年日期照官方曆表，沒有用瀏覽器換算農曆", () => {
  assert.equal(NEW_YEAR.eve.date, "2027-02-05");
  assert.equal(NEW_YEAR.first.date, "2027-02-06");
  for (const d of [NEW_YEAR.eve, NEW_YEAR.first]) {
    const [, m, day] = d.date.split("-").map(Number);
    assert.equal(d.text, `${m}/${day}（${"日一二三四五六"[new Date(`${d.date}T12:00:00Z`).getUTCDay()]}）`);
  }
  assert.deepEqual(NEW_YEAR.sources.map((s) => new URL(s.url).hostname), ["www.cwa.gov.tw", "www.hko.gov.hk"]);
  const dir = path.join(ROOT, "app", "red-envelope");
  for (const f of fs.readdirSync(dir)) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), "utf8"), /ca-chinese|calendar:\s*"chinese/, f);
});

test("央行公告：還沒公告時不寫任何日期、據點、限額；公告了每一格都要有", () => {
  assert.match(CHECKED, /^20\d\d-\d\d-\d\d$/);
  assert.equal(new URL(NOTICE.list).hostname, "www.cbc.gov.tw");
  if (NOTICE.out) {
    assert.equal(new URL(NOTICE.out.url).hostname, "www.cbc.gov.tw");
    for (const v of Object.values(NOTICE.out)) assert.ok(v);
  } else {
    const src = fs.readFileSync(path.join(ROOT, "app", "red-envelope", "Notice.tsx"), "utf8") + fs.readFileSync(path.join(ROOT, "app", "red-envelope", "newyear.ts"), "utf8");
    assert.ok(src.includes("還沒公告"));
    for (const old of ["455", "2/9", "2/13", "限兌", "100 張"]) assert.ok(!src.includes(old), `不要寫往年的 ${old}`);
  }
});
