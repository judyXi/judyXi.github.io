// 「你的 AI 員工有多容易翻車？」的檢查：node --test scripts/ai-oops.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { ALL_OPTIONS, QUESTIONS, RESULTS, cardId, judge, reachableCards } from "../app/ai-oops/quiz.ts";
import { RED_PRESETS, REPORT_LINES } from "../app/ai-brief/brief.ts";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMG = path.join(ROOT, "public", "images", "ai-oops");

const rounds = [];
(function walk(i, picks) {
  if (i === QUESTIONS.length) return rounds.push(picks);
  for (const o of QUESTIONS[i].options) walk(i + 1, [...picks, o]);
})(0, []);

test("五題各三句話；同一題的三句，少說的話都不一樣", () => {
  assert.equal(QUESTIONS.length, 5);
  for (const q of QUESTIONS) {
    assert.equal(q.options.length, 3);
    assert.equal(new Set(q.options.map((o) => o.trait)).size, 3, q.id);
  }
  assert.equal(new Set(ALL_OPTIONS.map((o) => o.id)).size, 15);
});

test("每個後果都對得回範本第 3 節的真實翻車，十件全部用到", () => {
  assert.deepEqual([...new Set(ALL_OPTIONS.map((o) => o.from))].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test("243 種答法都有結果，五種結果都抽得到，沒有哪種特別冷門", () => {
  assert.equal(rounds.length, 243);
  const n = {};
  for (const r of rounds) n[judge(r).result.id] = (n[judge(r).result.id] ?? 0) + 1;
  assert.deepEqual(Object.keys(n).sort(), Object.keys(RESULTS).sort());
  for (const [id, c] of Object.entries(n)) assert.ok(c / 243 > 0.1 && c / 243 < 0.35, `${id} ${c}`);
});

test("結果說得通：卡片上的翻車是自己選過的，少說的話確實最多次", () => {
  for (const r of rounds) {
    const o = judge(r);
    assert.ok(r.includes(o.star));
    const times = (t) => r.filter((p) => p.trait === t).length;
    assert.equal(o.count, times(o.star.trait));
    assert.equal(o.count, Math.max(...r.map((p) => times(p.trait))));
    assert.ok(o.count >= 2);
    if (o.result.id === "all") assert.equal(new Set(r.map((p) => p.trait)).size, 4);
    else assert.equal(o.result.id, o.star.trait);
  }
});

test("每種答法的結果卡圖檔都在，尺寸正確", async () => {
  await Promise.all(
    [...reachableCards().keys(), "share"].map(async (id) => {
      const { width, height } = await sharp(path.join(IMG, `${id}.png`)).metadata();
      assert.deepEqual([width, height], id === "share" ? [1200, 630] : [1080, 1440], id);
    }),
  );
  for (const r of rounds) assert.ok(reachableCards().has(cardId(judge(r))));
});

test("結果頁說派工單哪一格有什麼，派工單裡真的有", () => {
  assert.ok(REPORT_LINES.some((l) => l.includes("成品在哪")) && REPORT_LINES.some((l) => l.includes("怎麼驗證")));
  assert.ok(RED_PRESETS.find((p) => p.id === "outbound").on && RED_PRESETS.find((p) => p.id === "delete").on);
  assert.ok(RED_PRESETS.find((p) => p.id === "nofake").text.includes("不准編造"));
  const builder = fs.readFileSync(path.join(ROOT, "app", "ai-brief", "BriefBuilder.tsx"), "utf8");
  assert.ok(builder.includes("資料在哪裡"));
});

test("放上卡片的笑點不寫「你」「我」，沒玩過的人也看得懂是誰", () => {
  for (const o of ALL_OPTIONS) assert.doesNotMatch(o.punch, /[你我]/, o.id);
});
