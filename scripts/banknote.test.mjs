// 破損鈔票試算規則測試：node --test scripts/banknote.test.mjs
// 期望值照《污損破損不適流通之紙幣及硬幣收兌標準》第 2～5 條逐條手寫，不從程式反推。
import test from "node:test";
import assert from "node:assert/strict";
import { CASES, CELLS, DENOMS, SOURCES, byArea, judge, percent } from "../app/banknote/rules.ts";

const base = { denom: 1000, pieces: "one", look: "clear", cause: "accident", voided: false, kept: CELLS };
const run = (o) => judge({ ...base, ...o });

test("格子數讓四分之三和一半都落在整格上", () => {
  assert.equal(CELLS, 200);
  assert.equal(percent(150), "75%");
  assert.equal(percent(100), "50%");
  assert.equal(percent(149), "74.5%");
});

test("四分之三門檻：等號算全額，少一格就半額", () => {
  assert.equal(byArea(151), "full");
  assert.equal(byArea(150), "full");
  assert.equal(byArea(149), "half");
  for (const d of DENOMS) {
    assert.equal(run({ denom: d, kept: 151 }).amount, d);
    assert.equal(run({ denom: d, kept: 150 }).amount, d);
    assert.equal(run({ denom: d, kept: 149 }).amount, d / 2);
  }
});

test("二分之一門檻：等號算半額，少一格就不換", () => {
  assert.equal(byArea(101), "half");
  assert.equal(byArea(100), "half");
  assert.equal(byArea(99), "none");
  for (const d of DENOMS) {
    assert.equal(run({ denom: d, kept: 101 }).amount, d / 2);
    assert.equal(run({ denom: d, kept: 100 }).amount, d / 2);
    assert.equal(run({ denom: d, kept: 99 }).amount, 0);
  }
});

test("每一格都走過：金額只會是全額、半額、零，而且不會越缺越多", () => {
  let last = 0;
  for (let k = 0; k <= CELLS; k++) {
    const { amount } = run({ kept: k });
    assert.ok([0, 500, 1000].includes(amount), `kept=${k}`);
    assert.ok(amount >= last, `kept=${k}`);
    assert.equal(amount, k >= 150 ? 1000 : k >= 100 ? 500 : 0);
    last = amount;
  }
});

test("貼近門檻時提醒另一種可能，離門檻遠就不囉嗦", () => {
  for (const k of [144, 149, 150, 156]) {
    const v = run({ kept: k });
    assert.deepEqual([v.low, v.high], [500, 1000], `kept=${k}`);
    assert.equal(v.cautions.length, 1);
  }
  for (const k of [94, 99, 100, 106]) {
    const v = run({ kept: k });
    assert.deepEqual([v.low, v.high], [0, 500], `kept=${k}`);
    assert.equal(v.cautions.length, 1);
  }
  for (const k of [40, 93, 107, 143, 157, 200]) {
    const v = run({ kept: k });
    assert.equal(v.low, v.high, `kept=${k}`);
    assert.equal(v.cautions.length, 0, `kept=${k}`);
  }
});

test("碎片：片片能脗合照全額；少一塊回到面積；拼不起來不換", () => {
  const all = run({ pieces: "all", kept: 60 }); // 拼得回整張時不看面積欄
  assert.equal(all.amount, 1000);
  assert.match(all.basis[0].article, /第 3 條第 2 款/);
  assert.equal(run({ pieces: "some", kept: 160 }).amount, 1000);
  assert.equal(run({ pieces: "some", kept: 120 }).amount, 500);
  assert.equal(run({ pieces: "some", kept: 90 }).amount, 0);
  const bad = run({ pieces: "mismatch", kept: 200 });
  assert.equal(bad.amount, 0);
  assert.match(bad.basis[0].article, /第 2 條第 6 款/);
});

test("髒了但認得出來照全額；同時缺角就看面積", () => {
  const v = run({ look: "stained" });
  assert.equal(v.amount, 1000);
  assert.ok(v.basis.some((b) => b.article === "第 3 條第 3 款"));
  assert.equal(run({ look: "stained", kept: 120 }).amount, 500);
  assert.equal(run({ look: "stained", kept: 80 }).amount, 0);
});

test("故意弄壞、樣本券、作廢：剩再多都是零", () => {
  for (const k of [CELLS, 160, 120, null]) {
    assert.equal(run({ cause: "deliberate", kept: k }).amount, 0);
    assert.equal(run({ voided: true, kept: k }).amount, 0);
  }
  assert.equal(run({ cause: "deliberate", pieces: "all" }).amount, 0);
  assert.match(run({ cause: "deliberate" }).basis[0].article, /第 3、4 款/);
});

test("看不出真假：不給確定金額，走鑑定，上限跟著面積", () => {
  const v = run({ look: "unclear", kept: 180 });
  assert.equal(v.kind, "appraisal");
  assert.equal(v.amount, null);
  assert.deepEqual([v.low, v.high], [0, 1000]);
  assert.ok(v.basis.some((b) => b.article === "第 5 條"));
  assert.ok(v.steps.some((s) => s.includes("中央印製廠")));
  assert.equal(run({ look: "unclear", kept: 120 }).high, 500);
  assert.equal(run({ look: "unclear", kept: 60 }).amount, 0); // 明顯不到一半
  assert.equal(run({ look: "unclear", kept: 99 }).kind, "appraisal"); // 貼近一半，不直接判零
  const clump = run({ look: "unclear", kept: null });
  assert.equal(clump.amount, null);
  assert.equal(clump.high, 1000);
  // 第 9 條：送鑑定要照鑑定機關的規定付手續費，兩種送鑑定的結果都要講
  for (const q of [v, clump]) {
    assert.ok(q.basis.some((b) => b.article === "第 9 條"));
    assert.ok(q.cautions.some((c) => c.includes("手續費")));
  }
  assert.ok(!run({ kept: 120 }).cautions.some((c) => c.includes("手續費")));
});

test("不確定算不算故意：不給確定金額", () => {
  const v = run({ cause: "unsure", kept: 170 });
  assert.equal(v.kind, "depends");
  assert.equal(v.amount, null);
  assert.deepEqual([v.low, v.high], [0, 1000]);
  assert.equal(run({ cause: "unsure", kept: 60 }).amount, 0);
});

test("所有組合都有理由、依據、下一步，金額範圍合理", () => {
  let n = 0;
  for (const denom of DENOMS)
    for (const pieces of ["one", "all", "some", "mismatch"])
      for (const look of ["clear", "stained", "unclear"])
        for (const cause of ["accident", "unsure", "deliberate"])
          for (const voided of [false, true])
            for (const kept of [null, 0, 1, 99, 100, 101, 149, 150, 151, 199, 200]) {
              const v = judge({ denom, pieces, look, cause, voided, kept });
              n++;
              assert.ok(v.headline && v.reasons.length && v.basis.length && v.steps.length);
              assert.ok(v.basis.every((b) => SOURCES[b.source] && b.says && b.article));
              assert.equal(new Set(v.basis.map((b) => b.article)).size, v.basis.length, "依據不重複");
              assert.ok(v.low >= 0 && v.low <= v.high && v.high <= denom);
              if (v.amount !== null) assert.ok(v.amount >= v.low && v.amount <= v.high);
              else assert.ok(v.kind === "appraisal" || v.kind === "depends");
            }
  assert.equal(n, 5 * 4 * 3 * 3 * 2 * 11);
});

test("頁面案例的金額", () => {
  assert.deepEqual(
    CASES.map((c) => judge(c.input)).map((v) => v.amount ?? `${v.kind} ${v.low}-${v.high}`),
    [1000, 1000, 250, 100, 0, "appraisal 0-2000", "depends 0-500", "appraisal 0-1000"],
  );
});
