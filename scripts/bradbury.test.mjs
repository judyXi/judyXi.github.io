// 閱讀挑戰「一天一篇就算一天」（2026-12-22 起）的回歸測試：node --test scripts/
import test from "node:test";
import assert from "node:assert/strict";
import { extractSection, parseSection, hasRecord } from "./bradbury-core.mjs";
import { getStats } from "../lib/bradbury.ts";

const parse = (text) => parseSection(extractSection(text));

const oldFormat = (marks, notes = {}) => `# x

## 📚 Bradbury 閱讀挑戰・第 9 天（約 14 分鐘）
- [${marks[0]}] 短篇：[契訶夫〈苦惱〉](https://example.org/a)｜俄國
- [${marks[1]}] 詞：[李清照〈聲聲慢〉](https://example.org/b)｜宋
- [${marks[2]}] 散文：[梁啟超〈最苦與最樂〉](https://example.org/c)｜民國
> 想寫才寫，空著也算數。

**今天的標題：**
**短篇：** ${notes.story ?? ""}
**詞：** ${notes.poem ?? ""}
**散文：**
**今日小結（最喜歡哪篇、哪個會再想起）：**

## 其他
`;

const newFormat = (mark, note) => `# x

## 📚 Bradbury 閱讀挑戰・第 9 天（今天一篇就夠，約 2 分鐘）
**今天這一篇（勾了就算一天）：**
- [${mark}] 詞：[李清照〈聲聲慢〉](https://example.org/b)｜宋
**加碼（想讀再讀，不讀也算）：**
- [ ] 短篇：[契訶夫〈苦惱〉](https://example.org/a)｜俄國
- [ ] 散文：[梁啟超〈最苦與最樂〉](https://example.org/c)｜民國
> 想寫才寫，空著也算數。

**今天的標題：**
**今天這一篇：** ${note}
**今日小結（最喜歡哪篇、哪個會再想起）：**

## 其他
`;

test("舊格式：只勾一篇、另兩篇沒勾，照樣算有紀錄", () => {
  const d = parse(oldFormat(["x", " ", " "]));
  assert.equal(d.day, 9);
  assert.deepEqual(Object.values(d.pieces).map((p) => p.read), [true, false, false]);
  assert.equal(hasRecord(d), true);
});

test("舊格式：都沒勾、只寫一篇心得，照樣算有紀錄", () => {
  const d = parse(oldFormat([" ", " ", " "], { story: "只寫一篇" }));
  assert.equal(d.notes.story, "只寫一篇");
  assert.equal(hasRecord(d), true);
});

test("全空：沒有紀錄", () => {
  assert.equal(hasRecord(parse(oldFormat([" ", " ", " "]))), false);
  assert.equal(hasRecord(parse(newFormat(" ", ""))), false);
});

test("新格式：今天這一篇的心得歸到第一行篇目，小標不當內容", () => {
  const d = parse(newFormat("x", "一個人讀完的冷"));
  assert.equal(d.pieces.poem.read, true);
  assert.deepEqual(d.notes, { story: "", poem: "一個人讀完的冷", essay: "" });
  assert.equal(d.summary, "");
  assert.equal(hasRecord(d), true);
});

test("新格式：沒勾、只寫今天這一篇心得，也算有紀錄", () => {
  const d = parse(newFormat(" ", "只寫心得"));
  assert.equal(d.notes.poem, "只寫心得");
  assert.equal(hasRecord(d), true);
});

test("統計：勾任一篇就算一天，三篇都勾另計 fullDays", () => {
  const entry = (s, p, e) => ({ pieces: { story: { read: s }, poem: { read: p }, essay: { read: e } } });
  const stats = getStats([entry(true, false, false), entry(false, true, false), entry(true, true, true), entry(false, false, false)]);
  assert.equal(stats.days, 3);
  assert.equal(stats.fullDays, 1);
  assert.deepEqual(stats.counts.map((c) => c.count), [2, 1, 2]);
});
