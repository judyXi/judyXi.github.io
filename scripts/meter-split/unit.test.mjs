// 「共用電表分電費」的計算檢查：node --test scripts/meter-split/unit.test.mjs
// 最重要的一項：把貼進 LINE 的文字拿來，只看字面上的算式重算一遍，要跟每個人的金額一模一樣。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT, load } from "./load.mjs";

const { compute, payerNames, unnamed, cleanNumber, MAX_ROOMS } = await load("split.ts");
const { lineText, versionOf, changes, sameBill, sameVersion, perHead, exactYuan } = await load("message.ts");
const { emptyForm, emptyRoom, emptyNext, sampleForm, nextPeriod, parseSaved, isBlankForm, newRoomId } = await load("store.ts");

const room = (id, more = {}) => ({ ...emptyRoom(id), ...more });
const form = (more = {}, ...rooms) => ({ ...emptyForm(), ...more, ...(rooms.length ? { rooms } : {}) });
const must = (f) => {
  const o = compute(f);
  assert.ok(o.result, JSON.stringify(o.issues));
  return o.result;
};
const pays = (f) => must(f).payers.map((p) => p.pay);
const fixes = (f) => compute(f).issues.filter((i) => i.level === "fix");
const OCT = { start: "2026-10-15", end: "2026-12-14" }; // 61 天

// ── 只看文字，重算一遍 ────────────────────────────────
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const Q = (n, d = 1n) => { const g = gcd(n < 0n ? -n : n, d) || 1n; return { n: n / g, d: d / g }; };
function calc(text) {
  const t = text.replaceAll(",", "").match(/[\d.]+|[()×÷/＋−]/g);
  assert.equal(t.join(""), text.replaceAll(",", ""), `看不懂的算式：${text}`);
  let i = 0;
  const atom = () => {
    if (t[i] === "(") { i++; const v = sum(); assert.equal(t[i++], ")"); return v; }
    const [a, b = ""] = t[i++].split(".");
    return Q(BigInt(a + b), 10n ** BigInt(b.length));
  };
  const term = () => { let v = atom(); while (["×", "÷", "/"].includes(t[i])) { const op = t[i++], w = atom(); v = op === "×" ? Q(v.n * w.n, v.d * w.d) : Q(v.n * w.d, v.d * w.n); } return v; };
  const sum = () => { let v = term(); while (["＋", "−"].includes(t[i])) { const op = t[i++], w = term(); v = Q(v.n * w.d + (op === "＋" ? 1n : -1n) * w.n * v.d, v.d * w.d); } return v; };
  const v = sum();
  assert.equal(i, t.length);
  return v;
}
const num = (s) => Number(s.replaceAll(",", ""));
function block(text, title) {
  const part = text.split("\n\n").find((b) => b.startsWith(`■ ${title}`));
  return part ? part.split("\n").slice(1) : null;
}
/** 收到訊息的人，拿計算機照著按 */
function recheck(text, names, starter) {
  const bill = /帳單 ([\d,]+) 元(?:、([\d,.]+) 度)?/.exec(text);
  const amount = num(bill[1]);
  const said = block(text, "每人付多少");
  const pay = names.map((n) => num(said.find((l) => l.startsWith(`${n} `)).slice(n.length + 1).match(/^[\d,]+/)[0]));
  assert.equal(pay.reduce((a, b) => a + b, 0), amount, "每人加起來要等於帳單");
  assert.ok(said.some((l) => l === `合計 ${bill[1]} 元，跟帳單一樣`));

  // 各房度數、公電
  const uses = block(text, "各房用幾度");
  if (uses) {
    for (const l of uses) {
      const segs = [...l.matchAll(/(\d[\d.]*)→(\d[\d.]*)/g)];
      if (!segs.length) continue;
      const total = segs.reduce((v, m) => { const d = calc(`${m[2]}−${m[1]}`); return Q(v.n * d.d + d.n * v.d, v.d * d.d); }, Q(0n));
      assert.deepEqual(calc(/＝([\d,.]+) 度（實抄/.exec(l)[1]), total, l);
    }
    const pub = block(text, "公電")[0];
    const m = /^([\d,.−]+)＝([\d,.]+) 度/.exec(pub);
    if (m) {
      assert.deepEqual(calc(m[1]), calc(m[2]), pub);
      assert.equal(m[1].split("−")[0], bill[2]);
    }
  }

  // 每個人的算式
  const lines = block(text, uses ? "換成錢" : "怎麼算").filter((l) => /＝[\d,.]+…?$/.test(l) && names.some((n) => l.startsWith(`${n} `)));
  assert.equal(lines.length, names.length);
  const exact = names.map((n) => {
    const l = lines.find((x) => x.startsWith(`${n} `)).slice(n.length + 1);
    const [expr, shown] = l.split("＝");
    const v = calc(expr);
    const dec = (shown.split(".")[1] ?? "").replace("…", "").length;
    const cut = (v.n * 10n ** BigInt(dec)) / v.d;
    assert.equal(BigInt(shown.replace(/[,.…]/g, "")), cut, `${l} 寫的小數對不上`);
    assert.equal(shown.endsWith("…"), (v.n * 10n ** BigInt(dec)) % v.d !== 0n, l);
    return v;
  });
  const total = exact.reduce((a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d));
  assert.deepEqual(total, Q(BigInt(amount)), "還沒去小數的金額加起來也要等於帳單");

  // 零頭：小數大的先補，一樣大照名單
  const base = exact.map((v) => Number(v.n / v.d));
  let left = amount - base.reduce((a, b) => a + b, 0);
  const at = starter ? names.indexOf(starter) : 0;
  const order = names.map((_, i) => i).sort((x, y) => {
    const [a, b] = [exact[x], exact[y]].map((v) => Q(v.n % v.d, v.d));
    const d = b.n * a.d - a.n * b.d;
    return d > 0n ? 1 : d < 0n ? -1 : ((x - at + names.length) % names.length) - ((y - at + names.length) % names.length);
  });
  for (const i of order) if (left > 0) { base[i]++; left--; }
  assert.deepEqual(pay, base, "照文字重算的結果不一樣");
  return pay;
}
const textCheck = (f, before) => {
  const r = must(f);
  const starter = f.first ? r.payers.find((p) => p.id === f.first)?.name : undefined;
  recheck(lineText(r, before), r.payers.map((p) => p.name), starter);
  return r;
};

// ── 驗收題 ────────────────────────────────────────────

test("1,000 元三人均分：334、333、333，訊息裡講清楚誰多付、為什麼", () => {
  const f = form({ mode: "even", amount: "1000" }, room("r1", { name: "阿明" }), room("r2", { name: "小美" }), room("r3", { name: "阿德" }));
  assert.deepEqual(pays(f), [334, 333, 333]);
  const t = lineText(textCheck(f));
  assert.match(t, /每個人先去掉小數，加起來 999 元，離帳單還差 1 元/);
  assert.match(t, /阿明、小美、阿德的小數一樣大，照名單順序補，所以阿明多付 1 元/);
  assert.deepEqual(pays({ ...f, first: "r2" }), [333, 334, 333]);
  assert.match(lineText(textCheck({ ...f, first: "r2" })), /說好這次從小美開始，照名單順序補，所以小美多付 1 元/);
});

test("1,000 元、用量不一樣：跟手算的一樣", () => {
  // 總表 300 度；自己 130、70、40，公電 60 度三人平分各 20 度 → 150、90、60 度
  // 1000×150÷300＝500；1000×90÷300＝300；1000×60÷300＝200
  const f = form({ amount: "1000", kwh: "300" }, room("r1", { name: "阿明", prev: "100", curr: "230" }), room("r2", { name: "小美", prev: "50", curr: "120" }), room("r3", { name: "阿德", prev: "0", curr: "40" }));
  assert.deepEqual(pays(f), [500, 300, 200]);
  textCheck(f);
  // 總表 310 度，公電 70 度：
  // 阿明 1000×(130＋70/3)÷310＝494.62；小美 1000×(70＋70/3)÷310＝301.07；阿德 1000×(40＋70/3)÷310＝204.30
  // 去小數 494＋301＋204＝999，差 1 元，阿明的 .62 最大
  const g = { ...f, kwh: "310" };
  assert.deepEqual(pays(g), [495, 301, 204]);
  const t = lineText(textCheck(g));
  assert.match(t, /小數最大的先補 1 元：阿明。/);
  assert.doesNotMatch(t, /一樣大/);
});

test("換表：新舊兩段加起來；跳滿歸零也用同一格", () => {
  const f = form({ amount: "900", kwh: "100" }, room("r1", { name: "阿德", prev: "2210", curr: "42.5", swapped: true, oldEnd: "2250.5", newStart: "0" }));
  const r = textCheck(f);
  assert.equal(r.read, 8300n);
  assert.match(lineText(r), /舊表 2210→2250\.5、新表 0→42\.5＝83 度（實抄，換過表，兩段相加）/);
  assert.equal(must(form({ amount: "900", kwh: "100" }, room("r1", { prev: "9990", curr: "12", swapped: true, oldEnd: "10000", newStart: "0" }))).read, 2200n);
});

test("公電三種分法加上不看天數，都照字面算得回去", () => {
  const rooms = [room("r1", { name: "一樓", heads: 3, prev: "0", curr: "200" }), room("r2", { name: "二樓", heads: 1, prev: "0", curr: "100", partial: true, to: "2026-11-14" }), room("r3", { name: "三樓", heads: 2, prev: "0", curr: "100" })];
  const base = { ...OCT, amount: "3000", kwh: "500" };
  // 公電 100 度＝600 元。每人每天：183、31、122 份
  assert.deepEqual(must(form({ ...base, share: "days" }, ...rooms)).payers.map((p) => p.weight), [183n, 31n, 122n]);
  assert.deepEqual(must(form({ ...base, share: "room" }, ...rooms)).payers.map((p) => p.weight), [61n, 31n, 61n]);
  assert.deepEqual(must(form({ ...base, share: "heads" }, ...rooms)).payers.map((p) => p.weight), [3n, 1n, 2n]);
  // 用越多分越多：200:100:100 → 3000 元照 1/2、1/4、1/4
  assert.deepEqual(pays(form({ ...base, share: "use" }, ...rooms)), [1500, 750, 750]);
  for (const share of ["days", "room", "heads", "use"]) textCheck(form({ ...base, share }, ...rooms));
});

test("室友住一半就搬走：公電只算住的那幾天", () => {
  const f = form({ ...OCT, amount: "1220", mode: "even" }, room("r1", { name: "阿明" }), room("r2", { name: "小美", partial: true, to: "2026-11-13" }));
  const r = textCheck(f);
  assert.deepEqual(r.payers.map((p) => p.days), [61, 30]);
  // 1220×61/91＝817.80；1220×30/91＝402.19
  assert.deepEqual(r.payers.map((p) => p.pay), [818, 402]);
});

// ── 漏抄又有人搬走：差額不能重複收 ─────────────────────

const both = (more = {}) =>
  form({ ...OCT, amount: "3000", kwh: "600" },
    room("r1", { name: "阿明", prev: "1000", curr: "1180" }),
    room("r2", { name: "小美", prev: "500", curr: "560", partial: true, to: "2026-11-14" }),
    room("r3", { name: "阿德", prev: "300", missing: true, ...more }));

test("同一期有人漏抄又有人搬走：估的度數先從差額扣掉，剩下才是公電", () => {
  const r = textCheck(both());
  // 實抄 240 度；阿明 61 人天、小美 31 人天，每人天 240/92 度；阿德 61 天 → 159.13 → 159.1 度
  assert.equal(r.read, 24000n);
  assert.equal(r.est, 15910n);
  assert.equal(r.pub, 60000n - 24000n - 15910n);
  assert.equal(r.read + r.est + r.pub, r.kwh);
  assert.match(lineText(r), /600−180−60−159\.1＝200\.9 度（估的度數已經先扣掉，不會再收一次）/);
  assert.match(lineText(r), /※ 阿德的度數有估算/);
});

test("補回讀數後重貼：公電跟著變、每個人都對得回去，差額多退少補剛好打平", () => {
  const before = must(both());
  const f = both({ missing: false, curr: "500" });
  const now = textCheck(f, versionOf(before));
  assert.equal(now.est, 0n);
  assert.equal(now.pub, 60000n - 24000n - 20000n);
  assert.equal(now.payers.reduce((t, p, i) => t + p.pay - before.payers[i].pay, 0), 0);
  const t = lineText(now, versionOf(before));
  assert.match(t, /更正版/);
  assert.doesNotMatch(t, /估/);
  // 差多少那一段，寫的數字要對
  let sum = 0;
  for (const l of block(t, "跟上一版差多少").filter((x) => x.includes("→"))) {
    const m = /([\d,]+)→([\d,]+) 元，(多|少) ([\d,]+) 元/.exec(l);
    assert.equal(num(m[2]) - num(m[1]), (m[3] === "多" ? 1 : -1) * num(m[4]), l);
    sum += num(m[2]) - num(m[1]);
  }
  assert.equal(sum, 0);
});

test("談好的度數也一樣先扣掉；估太多會指到那一格", () => {
  const r = textCheck(both({ estBy: "own", est: "100" }));
  assert.equal(r.pub, 60000n - 24000n - 10000n);
  const [bad] = fixes(both({ estBy: "own", est: "361" }));
  assert.equal(bad.field, "r3.est");
  assert.match(bad.msg, /帳單扣掉實抄只剩 360 度/);
  assert.equal(must(both({ estBy: "own", est: "360" })).pub, 0n);
  textCheck(both({ estBy: "own", est: "360" }));
});

test("每一間都漏抄就沒得平均，會請人改填；空著沒填不會偷偷當成公電", () => {
  const all = form({ amount: "1000", kwh: "300" }, room("r1", { missing: true }), room("r2", { missing: true }));
  assert.deepEqual(fixes(all).map((i) => i.field), ["r1.est", "r2.est"]);
  const own = form({ amount: "1000", kwh: "300" }, room("r1", { missing: true, estBy: "own", est: "100" }), room("r2", { missing: true, estBy: "own", est: "50" }));
  assert.equal(textCheck(own).pub, 15000n);
  const o = compute(both({ missing: false }));
  assert.equal(o.result, null);
  assert.deepEqual(o.issues.map((i) => [i.field, i.level]), [["r3.curr", "need"]]);
});

// ── 同一間中途換人 ────────────────────────────────────

const turn = (next = {}, more = {}) =>
  form({ ...OCT, amount: "2000", kwh: "400" },
    room("r1", { name: "阿明", prev: "0", curr: "150" }),
    room("r2", { name: "小美", prev: "500", curr: "600", to: "2026-11-14", next: { ...emptyNext(), name: "阿德", from: "2026-11-15", ...next }, ...more }));

test("中途換人：有交接讀數照讀數拆，沒有就照天數拆並標估算", () => {
  const read = textCheck(turn({ hand: "570" }));
  assert.deepEqual(read.payers.map((p) => [p.own, p.ownFrom, p.days]), [[15000n, "read", 61], [7000n, "read", 31], [3000n, "read", 30]]);
  const guess = textCheck(turn());
  // 100 度×31/61＝50.81 → 50.8，剩下 49.2
  assert.deepEqual(guess.payers.map((p) => [p.own, p.ownFrom]), [[15000n, "read"], [5080n, "est"], [4920n, "est"]]);
  assert.match(lineText(guess), /交接那天沒抄表，照 31 天比 30 天拆：小美 50\.8 度、阿德 49\.2 度（估算）/);
});

test("換人加換表：交接讀數看的是舊表還是新表都算得對", () => {
  const swap = { swapped: true, oldEnd: "560", newStart: "10", curr: "50" }; // 舊 60＋新 40
  assert.deepEqual(textCheck(turn({ hand: "530", handOn: "old" }, swap)).payers.slice(1).map((p) => p.own), [3000n, 7000n]);
  assert.deepEqual(textCheck(turn({ hand: "25", handOn: "new" }, swap)).payers.slice(1).map((p) => p.own), [7500n, 2500n]);
  assert.equal(fixes(turn({ hand: "530", handOn: "new" }, swap))[0].field, "r2.next.hand");
});

test("換人又漏抄：整間先估、再照天數拆，總數不變", () => {
  const r = textCheck(turn({}, { missing: true }));
  assert.equal(r.payers[1].own + r.payers[2].own, r.est);
  assert.equal(r.read + r.est + r.pub, r.kwh);
});

// ── 對不起來的時候，要指得出哪一格 ─────────────────────

test("每一種矛盾都指到要更正的欄位", () => {
  const A = (more, f = {}) => form({ ...OCT, amount: "1000", kwh: "300", ...f }, room("r1", { name: "阿明", prev: "100", curr: "200", ...more }));
  const cases = [
    [A({ curr: "90" }), "r1.curr", /比上期 100 還小/],
    [A({ swapped: true, oldEnd: "90", newStart: "0", curr: "20" }), "r1.oldEnd", /比上期 100 還小/],
    [A({ swapped: true, oldEnd: "150", newStart: "30", curr: "20" }), "r1.curr", /比裝上時 30 還小/],
    [A({ curr: "一百" }), "r1.curr", /只能填數字/],
    [A({ curr: "-5" }), "r1.curr", /負數/],
    [A({ curr: "200.123" }), "r1.curr", /小數最多 2 位/],
    [A({ curr: "1234567890" }), "r1.curr", /太長/],
    [A({}, { amount: "1000.5" }), "amount", /整數/],
    [A({}, { amount: "0" }), "amount", /不用分/],
    [A({}, { kwh: "0" }), "kwh", /沒有分表/],
    [A({}, { kwh: "99" }), "kwh", /比帳單的 99 度還多 1 度/],
    [A({}, { start: "2026-12-15" }), "end", /填反/],
    [A({ partial: true, to: "2026-12-20" }), "r1.to", /不在計費期間/],
    [A({ partial: true, from: "2026-10-01" }), "r1.from", /不在計費期間/],
    [A({ partial: true, from: "2026-12-01", to: "2026-11-01" }), "r1.to", /填反/],
    [A({ to: "2026-11-14", next: { ...emptyNext(), from: "2026-11-14" } }), "r1.next.from", /同一天只能算一個人.*11\/15/],
    [A({ to: "2026-12-14", next: { ...emptyNext(), from: "2026-12-15" } }), "r1.to", /住滿整期/],
    [A({ to: "2026-11-14", next: { ...emptyNext(), from: "2026-11-15", hand: "250" } }), "r1.next.hand", /100 到 200 之間/],
  ];
  for (const [f, field, msg] of cases) {
    const o = compute(f);
    assert.equal(o.result, null, field);
    const hit = o.issues.find((i) => i.level === "fix");
    assert.equal(hit?.field, field, JSON.stringify(o.issues));
    assert.match(hit.msg, msg);
  }
});

test("沒填的格子說得出是哪一格；有人沒住滿就一定要計費期間", () => {
  assert.deepEqual(compute(form({}, room("r1"))).issues.map((i) => i.field), ["amount", "kwh", "r1.prev", "r1.curr"]);
  assert.deepEqual(compute(form({ mode: "even", amount: "100" }, room("r1", { partial: true, to: "2026-11-01" }))).issues.map((i) => [i.field, i.level]), [["start", "need"], ["end", "need"]]);
  assert.equal(compute(form({ mode: "even", amount: "100", start: "2026-10-15" }, room("r1"))).result?.days, null);
});

test("分表加起來比總表多：同意照比例分才算，數字一變要重新同意", () => {
  const f = form({ amount: "1000", kwh: "300" }, room("r1", { name: "阿明", prev: "0", curr: "210" }), room("r2", { name: "小美", prev: "0", curr: "105" }));
  const [bad] = fixes(f);
  assert.equal(bad.over, "15");
  assert.deepEqual(bad.also, ["r1.curr", "r2.curr"]);
  const r = textCheck({ ...f, overOk: "15" });
  assert.deepEqual(r.payers.map((p) => p.pay), [667, 333]);
  assert.match(lineText(r), /比帳單的 300 度多，這期不另外算公電/);
  assert.equal(compute({ ...f, overOk: "15", rooms: [f.rooms[0], { ...f.rooms[1], curr: "106" }] }).result, null);
});

// ── 名字、輸入習慣 ────────────────────────────────────

test("同名、沒填、表情符號、怪字元：貼出去都分得開", () => {
  const n = (list) => payerNames({ mode: "meters", rooms: list.map((name, i) => room(`r${i + 1}`, { name })) }).map((x) => x.name);
  assert.deepEqual(n(["小美", "", "小美", "小美(1)"]), ["小美(2)", "第 2 間", "小美(3)", "小美(1)"]);
  assert.deepEqual(n([" 🐱‍👓  阿 明 ", "\uD83D", "\u202Eabc"]), ["🐱‍👓 阿 明", "第 2 間", "abc"]);
  assert.deepEqual(n(["   ", "　", "\u200B", "\u200D\uFE0F"]), ["第 1 間", "第 2 間", "第 3 間", "第 4 間"]);
  const f = form({}, room("r1", { name: "阿明" }), room("r2", { name: "\u200B" }), room("r3", { name: "阿德", next: { ...emptyNext() } }));
  assert.deepEqual([unnamed(f), unnamed(sampleForm())], [{ field: "r2.name", count: 2 }, null]);
});

test("全形、逗號、單位都收", () => {
  assert.deepEqual(["１，２３４元", "NT$ 1,234", " 620 度", "620kWh", "1 204", "3,280 元整", "1,204.5", "12,345,678"].map(cleanNumber), ["1234", "1234", "620", "620", "1204", "3280", "1204.5", "12345678"]);
  assert.equal(must(form({ mode: "even", amount: "３，２８０ 元" }, room("r1"))).amount, 3280);
});

test("逗號不在千分位就擋下來：12,5 可能是 12.5，不能默默當成 125", () => {
  for (const v of ["12,5", "1,2345", "1204,5", ",5", "1,,204", "1、2"]) {
    const f = form({ amount: "1000", kwh: "320" }, room("r1", { prev: "0", curr: v }));
    assert.deepEqual(fixes(f).map((i) => [i.field, i.msg]), [["r1.curr", "逗號的位置不對，再看一次。小數點請用「.」"]], v);
  }
});

test("公電超過一半：提醒可能抄錯，也可能是帳單兩個月、分表只抄一個月", () => {
  const o = compute(form({ amount: "1000", kwh: "320" }, room("r1", { prev: "0", curr: "150" })));
  assert.match(o.issues.find((i) => i.field === "share").msg, /抄錯.*兩個月.*一個月/);
  assert.ok(o.result, "只是提醒，照樣算得出來");
});

test("照帳單打民國年，會說西元是哪一年", () => {
  const say = (more, r = {}) => fixes(form({ amount: "1000", kwh: "320", ...OCT, ...more }, room("r1", { prev: "0", curr: "320", ...r }))).map((i) => [i.field, i.msg]);
  const year = "年份要填西元，民國 115 年是 2026 年";
  assert.deepEqual(say({ start: "0115-10-15" }), [["start", year]]);
  assert.deepEqual(say({ end: "0115-12-14" }), [["end", year]]);
  assert.deepEqual(say({}, { partial: true, to: "0115-11-14" }), [["r1.to", year]]);
  assert.deepEqual(say({}, { to: "2026-11-14", next: { ...emptyNext(), from: "0115-11-15" } }), [["r1.next.from", year]]);
  assert.deepEqual(say({ start: "0026-10-15" }), [["start", "日期怪怪的，再選一次"]]);
});

test("一間好幾個人合付：平分後加起來還是同一個數字", () => {
  assert.equal(perHead({ pay: 1101, heads: 2 }), "2 人平分，1 人出 551 元、1 人出 550 元");
  assert.equal(perHead({ pay: 1100, heads: 2 }), "2 人平分，每人 550 元");
  assert.equal(perHead({ pay: 1100, heads: 1 }), null);
});

test("小數差很近時，會多寫幾位到看得出誰比較大", () => {
  const f = form({ amount: "100001", kwh: "90000" }, room("r1", { name: "a", prev: "0", curr: "30000" }), room("r2", { name: "b", prev: "0", curr: "30000.01" }), room("r3", { name: "c", prev: "0", curr: "29999.99" }));
  const r = textCheck(f);
  assert.equal(r.tie.length, 0);
  const [got, not] = [r.payers.filter((p) => p.extra), r.payers.filter((p) => !p.extra)].map((l) => l.map((p) => exactYuan(p, r.den, r.digits).split(".")[1]));
  for (const x of got) for (const y of not) assert.notEqual(x, y);
});

// ── 隨機大量測 ────────────────────────────────────────

test("隨機 4,000 張帳單：每人加起來等於帳單、度數加起來等於總表、照 LINE 文字重算一樣", () => {
  let seed = 20261223;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const dec = () => (rnd(3) ? "" : `.${rnd(100)}`);
  const day = (n) => new Date(Date.UTC(2026, 9, 15 + n)).toISOString().slice(0, 10);
  let done = 0, ests = 0, ties = 0, turns = 0;
  for (let k = 0; k < 4000; k++) {
    const rooms = Array.from({ length: 1 + rnd(6) }, (_, i) => {
      const prev = rnd(9000), use = rnd(300);
      const r = room(`r${i + 1}`, { name: `人${i + 1}`, heads: 1 + rnd(3), prev: `${prev}`, curr: `${prev + use}${dec()}` });
      if (!rnd(5)) Object.assign(r, { swapped: true, oldEnd: `${prev + rnd(90)}`, newStart: `${rnd(5)}`, curr: `${5 + rnd(200)}` });
      if (!rnd(4)) Object.assign(r, { missing: true, estBy: rnd(2) ? "avg" : "own", est: `${rnd(150)}${dec()}` });
      const cut = 5 + rnd(50);
      if (!rnd(5)) Object.assign(r, { partial: true, ...(rnd(2) ? { to: day(cut) } : { from: day(cut) }) });
      else if (!rnd(5)) Object.assign(r, { to: day(cut), next: { ...emptyNext(), name: `後${i + 1}`, heads: 1 + rnd(2), from: day(cut + 1 + rnd(3)) } });
      return r;
    });
    const even = !rnd(4);
    const f = form({ ...OCT, mode: even ? "even" : "meters", amount: `${1 + rnd(20000)}`, kwh: `${300 + rnd(1500)}${dec()}`, share: ["days", "room", "use", "heads"][rnd(4)], first: rnd(3) ? "" : `r${1 + rnd(3)}` }, ...rooms);
    let o = compute(f);
    const over = o.issues.find((i) => i.over);
    if (over) o = compute({ ...f, overOk: over.over });
    if (!o.result) {
      assert.ok(o.issues.some((i) => i.level !== "note" && i.field), "算不出來就要說得出哪一格");
      continue;
    }
    const r = o.result;
    done++;
    ests += r.est > 0n; ties += r.tie.length > 0; turns += rooms.some((x) => x.next);
    assert.equal(r.payers.reduce((t, p) => t + p.pay, 0), r.amount);
    assert.ok(r.payers.every((p) => p.pay >= 0 && (p.num > 0n || p.pay === 0)), "一毛都沒用到的人不能被收零頭");
    if (!even) {
      assert.equal(r.payers.reduce((t, p) => t + p.own, 0n), r.read + r.est);
      if (!r.over) assert.equal(r.read + r.est + r.pub, r.kwh);
    }
    recheck(lineText(r), r.payers.map((p) => p.name), r.payers.find((p) => p.id === r.first)?.name);
  }
  assert.ok(done > 2500 && ests > 300 && ties > 100 && turns > 300, JSON.stringify({ done, ests, ties, turns }));
});

// ── 下一期、存檔 ──────────────────────────────────────

test("換到下一期：本期讀數接成上期，搬走的人拿掉，多付過 1 元的換下一位", () => {
  const f = sampleForm();
  const n = nextPeriod(f, must(f));
  assert.deepEqual(n.rooms.map((r) => [r.name, r.prev, r.curr, r.swapped]), [["阿明", "1384", "", false], ["", "958", "", false], ["阿德", "142", "", false]]);
  assert.deepEqual([n.start, n.end, n.amount, n.kwh], ["2026-12-15", "", "", ""]);
  const t = turn({ hand: "570" });
  assert.equal(nextPeriod(t, must(t)).rooms[1].name, "阿德");
  const even = form({ mode: "even", amount: "1000" }, room("r1"), room("r2"), room("r3"));
  const second = nextPeriod(even, must(even));
  assert.equal(second.first, "r2");
  assert.deepEqual(pays({ ...second, amount: "1000" }), [333, 334, 333]);
  assert.equal(nextPeriod({ ...second, amount: "1000" }, must({ ...second, amount: "1000" })).first, "r3");
});

test("零頭每期都換人補：連續很多期，大家多付的次數一樣", () => {
  for (const [people, amount] of [[3, "1000"], [3, "1001"], [4, "1002"], [5, "1003"], [7, "1005"]]) {
    let f = form({ mode: "even" }, ...Array.from({ length: people }, (_, i) => room(`r${i + 1}`)));
    const times = Array(people).fill(0);
    for (let i = 0; i < people; i++) {
      const r = must({ ...f, amount });
      r.payers.forEach((p, k) => { times[k] += p.extra ? 1 : 0; });
      f = nextPeriod({ ...f, amount }, r);
    }
    assert.deepEqual(new Set(times).size, 1, `${people} 人分 ${amount} 元，${people} 期下來多付的次數：${times}`);
  }
  // 下一個該補的人已經搬走，就換再下一位，不會又從第一位開始
  const gone = form({ mode: "even", amount: "1000", ...OCT, share: "heads" }, room("r1"), room("r2", { partial: true, to: "2026-11-14" }), room("r3"));
  assert.equal(nextPeriod(gone, must(gone)).first, "r3");
});

test("沒有分表的範例，跟手算的一樣", () => {
  // 3,280×61/153＝1307.71…、3,280×31/153＝664.57…；去掉小數少 2 元，兩個 .71 各補 1 元
  assert.equal(sampleForm("even").mode, "even");
  assert.deepEqual(pays(sampleForm("even")), [1308, 664, 1308]);
});

test("這期估過的度數，下期抄到了不會再收一次", () => {
  // 真的用量：第一期 1204→1370（沒抄到，估 150），第二期抄到 1500。兩期加起來要剛好 1500−1204＝296 度
  const one = form({ amount: "3000", kwh: "600" }, room("r1", { name: "阿明", prev: "1204", missing: true, estBy: "own", est: "150" }), room("r2", { name: "小美", prev: "0", curr: "200" }));
  const two = nextPeriod(one, must(one));
  assert.deepEqual([two.rooms[0].prev, two.rooms[0].carry, two.rooms[0].missing], ["1354", "1204+150", false]);
  two.amount = "2000"; two.kwh = "500"; two.rooms[0].curr = "1500"; two.rooms[1].curr = "300";
  const r = must(two);
  assert.equal(must(one).payers[0].own + r.payers[0].own, 29600n);
  assert.match(lineText(r), /阿明 1354→1500＝146 度（實抄，上期讀數含之前估過的 150 度）/);

  // 估太多：指到上期讀數，說得出要退幾度
  const less = { ...two, rooms: two.rooms.map((x) => (x.id === "r1" ? { ...x, curr: "1300" } : x)) };
  assert.deepEqual(fixes(less).map((i) => i.field), ["r1.prev"]);
  assert.match(fixes(less)[0].msg, /改成 1300，多收的 54 度另外退給阿明/);
  assert.equal(must({ ...less, rooms: less.rooms.map((x) => (x.id === "r1" ? { ...x, prev: "1300" } : x)) }).payers[0].own, 0n);
  // 比真的抄到的還小，就是抄錯或換表
  assert.deepEqual(fixes({ ...two, rooms: two.rooms.map((x) => (x.id === "r1" ? { ...x, curr: "1100" } : x)) }).map((i) => i.field), ["r1.curr"]);

  // 連兩期沒抄到：估過的一起累計
  const again = { ...two, rooms: two.rooms.map((x) => (x.id === "r1" ? { ...x, curr: "", missing: true, estBy: "own", est: "100.5" } : x)) };
  assert.deepEqual([nextPeriod(again, must(again)).rooms[0].prev, nextPeriod(again, must(again)).rooms[0].carry], ["1454.5", "1204+250.5"]);
  // 不知道最後抄到幾度：空著，提醒要加進去
  const none = { ...one, rooms: one.rooms.map((x) => ({ ...x, prev: x.missing ? "" : x.prev })) };
  assert.deepEqual([nextPeriod(none, must(none)).rooms[0].prev, nextPeriod(none, must(none)).rooms[0].carry], ["", "+150"]);
  // 沒有估過的房間不受影響
  assert.deepEqual([two.rooms[1].prev, two.rooms[1].carry], ["200", ""]);
  assert.deepEqual(parseSaved(JSON.stringify({ form: two })).form, two);
  assert.equal(parseSaved(JSON.stringify({ form: { ...two, rooms: [{ ...two.rooms[0], carry: "<b>" }] } })).form.rooms[0].carry, "");
});

test("存檔壞掉、被亂改，都不會讓頁面掛掉", () => {
  for (const raw of [null, "", "{", "[]", "1", '{"form":1}', '{"form":{"rooms":{}}}']) assert.equal(parseSaved(raw), null);
  const odd = parseSaved('{"form":{"mode":"x","rooms":[{"id":"r1","heads":-3,"next":7},{"id":"r1"},{"id":"<b>"},null],"share":9,"amount":{"a":1}},"last":{"amount":"x"}}');
  assert.equal(odd.form.rooms.length, 1);
  assert.deepEqual([odd.form.mode, odd.form.share, odd.form.amount, odd.form.rooms[0].heads, odd.last], ["meters", "days", "", 1, null]);
  compute(odd.form);
  const good = { form: sampleForm(), last: versionOf(must(sampleForm())), before: null };
  assert.deepEqual(parseSaved(JSON.stringify(good)), good);
  assert.ok(parseSaved(JSON.stringify({ form: { ...sampleForm(), rooms: Array.from({ length: 50 }, (_, i) => room(`r${i + 1}`)) } })).form.rooms.length <= MAX_ROOMS);
  assert.ok(isBlankForm(emptyForm()) && !isBlankForm(sampleForm()));
  assert.equal(newRoomId([room("r2")], ["r7", "r3:next"]), "r8");
});

test("上一版比較：加人、少人、沒變都講得對", () => {
  const v = (...pays) => ({ amount: pays.reduce((t, p) => t + p[2], 0), period: "", est: false, pays });
  assert.deepEqual(changes(v(["r1", "阿明", 500], ["r2", "小美", 500]), v(["r1", "阿明", 400], ["r3", "阿德", 600])), ["阿明 500→400 元，少 100 元", "阿德 新加入，付 600 元", "小美 不在這一版，上一版是 500 元"]);
  assert.ok(sameVersion(v(["r1", "阿明", 5]), v(["r1", "明明", 5])) && !sameVersion(v(["r1", "a", 5]), v(["r2", "a", 5])));
});

test("更正版只比同一張帳單：下個月的不會被說成更正", () => {
  const v = (amount, period = "") => ({ amount, period, est: false, pays: [["r1", "阿明", amount]] });
  assert.equal(sameBill(v(1000), v(1000)), "yes");
  assert.equal(sameBill(v(1000, "a/b"), v(1200, "a/b")), "yes");
  assert.equal(sameBill(v(1000, "a/b"), v(1000, "a/c")), "yes");
  assert.equal(sameBill(v(1000), v(1200)), "maybe");
  assert.equal(sameBill(v(1000, "a/b"), v(1200, "c/d")), "no");
});

// ── 公開內容 ──────────────────────────────────────────

test("分享縮圖尺寸正確", async () => {
  const { default: sharp } = await import("sharp");
  const { width, height } = await sharp(path.join(ROOT, "public", "images", "meter-split", "share.png")).metadata();
  assert.deepEqual([width, height], [1200, 630]);
});

test("這一件的檔案裡沒有本機路徑或信箱", () => {
  const dirs = ["app/meter-split", "scripts/meter-split"].map((d) => path.join(ROOT, d));
  for (const d of dirs) for (const f of fs.readdirSync(d)) {
    const text = fs.readFileSync(path.join(d, f), "utf8");
    assert.doesNotMatch(text, new RegExp(["C:[\\\\/]+Us" + "ers", "@gm" + "ail", "Desk" + "top"].join("|"), "i"), f);
  }
});
