// node --test scripts/answer-pages.test.mjs
// 用假資料測：讀定稿、對影片總覽、產草稿、重跑不洗掉人工修改、發布前檢查、FAQ 結構化資料。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  checkDraft, findVideo, parseNote, parseOverview, publicVersion, readField, readState,
  refreshVideoFields, renderDraft, splitFrontmatter,
} from "./answer-pages-core.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, "answer-pages.mjs");

const NOTE = `> 審稿備註：這段不是題目

---
type: shorts-prewrite
---

# 測試批次

## 第 1 支｜2027-02-01（一）12:00

- **題目方向：** 雨傘借了沒還（某某規定）
- **3 個標題（前 2 個為問自己句型）：**
  1. 借來的雨傘忘了還，你會怎麼辦？（關鍵詞：借雨傘、忘了還）
  2. 雨傘不還會怎樣？（關鍵詞：雨傘）
- **開頭鉤子規則：** 規則 6
- **完整口白（一口氣念完）：**

> 第一句口白。第二句口白。
>
> （固定片尾）每天兩支。

- **來源連結（2027-01-20 台北親開核對）：**
  - 全國法規資料庫《測試法》第 1 條：https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=X0000001&flno=1
  - 某機關常見問答：https://example.gov.tw/faq （借用物品的說明）

---

## 第 2 支｜2027-02-02（二）12:00

- **題目：** 沒有標題清單的題目會怎樣？
- **完整口白（一口氣念完）：**

> 只有口白。
`;

const OVERVIEW = `| 作品 | 類型 | 狀態 | 公開時間（台北） | 連結 | 製作總表 | |
| --- | --- | --- | --- | --- | --- | --- |
| 借來的雨傘忘了還，你會怎麼辦？ | Shorts | 已排程（API 上傳） | 2027-02-01（一）12:00 | [看片](https://youtube.com/shorts/AAAAAAAAAAA) | [[生成/影片/進行中/2027-01-20-雨傘沒還/2027-01-20-雨傘沒還-STATE\\|STATE]] | |
| 別的片 | Shorts | 已公開（2/2 查過） | 2027-02-02（二）12:00 | [看片](https://youtube.com/shorts/BBBBBBBBBBB) | | |
`;

test("讀定稿：兩題、標題關鍵詞、口白不含片尾、來源與查核日期", () => {
  const qs = parseNote(NOTE);
  assert.equal(qs.length, 2);
  const [a, b] = qs;
  assert.equal(a.slot, "2027-02-01 12:00");
  assert.deepEqual(a.titles.map((t) => t.text), ["借來的雨傘忘了還，你會怎麼辦？", "雨傘不還會怎樣？"]);
  assert.deepEqual(a.titles[0].keywords, ["借雨傘", "忘了還"]);
  assert.deepEqual(a.narration.paragraphs, ["第一句口白。第二句口白。"]);
  assert.equal(a.narration.outro, "每天兩支。");
  assert.equal(a.sources.length, 2);
  assert.equal(a.sources[0].label, "全國法規資料庫《測試法》第 1 條");
  assert.equal(a.sources[1].note, "借用物品的說明");
  assert.equal(a.checked, "2027-01-20");
  assert.equal(b.titles[0].text, "沒有標題清單的題目會怎樣？");
  assert.equal(b.sources.length, 0);
});

test("影片總覽：用標題或時段對到短片，跳脫的 | 不會切錯欄", () => {
  const rows = parseOverview(OVERVIEW);
  assert.equal(rows.length, 2);
  const [a, b] = parseNote(NOTE);
  const va = findVideo(a, rows);
  assert.equal(va.id, "AAAAAAAAAAA");
  assert.equal(va.status, "scheduled");
  assert.equal(va.publicAt, "2027-02-01 12:00");
  assert.equal(va.topic, "雨傘沒還");
  assert.equal(findVideo(b, rows).id, "BBBBBBBBBBB"); // 標題對不到，用時段對
});

test("新草稿：草稿狀態、待核標記、公開來源連結、後台備註裡有狀態", () => {
  const [a] = parseNote(NOTE);
  const video = findVideo(a, parseOverview(OVERVIEW));
  const text = renderDraft(a, { video, noteLink: "[[筆記]]", today: "2027-01-21" });
  const { fm, body } = splitFrontmatter(text);
  assert.equal(readField(fm, "blog_status"), "draft");
  assert.equal(readField(fm, "layout"), "answer");
  assert.equal(readField(fm, "video_id"), "AAAAAAAAAAA");
  assert.equal(readField(fm, "checked"), "2027-01-20");
  assert.match(body, /\[《測試法》第 1 條\]\(https:\/\/law\.moj\.gov\.tw[^)]+\)（全國法規資料庫）/);
  assert.equal(readState(text).key, "2027-02-01 12:00");
  const r = checkDraft(text);
  assert.ok(r.errors.some((e) => e.includes("【待核】")));
  assert.ok(r.errors.some((e) => e.includes("slug")));
});

test("重跑：空欄位補上、人改過的保留、狀態不倒退", () => {
  const [a] = parseNote(NOTE);
  const rows = parseOverview(OVERVIEW);
  let text = renderDraft(a, { video: null, noteLink: "x", today: "2027-01-21" });
  // 第一次產生時沒有影片 → 之後總覽有了就補上
  let r = refreshVideoFields(text, findVideo(a, rows));
  assert.ok(r.changes.length >= 3);
  text = r.text;
  assert.equal(readField(splitFrontmatter(text).fm, "video_id"), "AAAAAAAAAAA");
  // 人改了標題 → 工具不蓋
  text = text.replace(/^video_title:.*$/m, "video_title: 我自己改的標題");
  r = refreshVideoFields(text, { ...findVideo(a, rows), title: "總覽新標題", status: "public" });
  assert.equal(readField(splitFrontmatter(r.text).fm, "video_title"), "我自己改的標題");
  assert.equal(readField(splitFrontmatter(r.text).fm, "video_status"), "public");
  assert.equal(r.kept.length, 1);
  // 公開後總覽還寫排程 → 不倒退
  const r2 = refreshVideoFields(r.text, findVideo(a, rows));
  assert.equal(readField(splitFrontmatter(r2.text).fm, "video_status"), "public");
});

test("發布檢查與公開版：完整草稿可以發布，後台備註和內部欄位不會出去", () => {
  const draft = `---
title: 借來的雨傘忘了還要賠嗎？
slug: borrowed-umbrella
date: 2027-01-21
publish-date:
blog_status: draft
layout: answer
category: 生活解答
excerpt: 一句話答案。
checked: 2027-01-20
updated:
tags:
  - 雨傘
video_id: AAAAAAAAAAA
video_title: 借來的雨傘
video_public_at: 2027-02-01 12:00
video_status: scheduled
blog_url: should-not-leak
---

> [!answer] 先講答案
> 要還。

## 常見問題

### 問題一？

答案一。

## 依據與查核

- [《測試法》第 1 條](https://law.moj.gov.tw/x)（全國法規資料庫）

<!-- blog-private-start -->
內部筆記 [[某筆記]]
<!-- blog-private-end -->
`;
  const r = checkDraft(draft);
  assert.deepEqual(r.errors, []);
  assert.equal(r.faqCount, 1);
  const pub = publicVersion(draft, { blog_status: "published", "publish-date": "2027-02-01" });
  assert.match(pub, /^blog_status: published$/m);
  assert.match(pub, /^publish-date: 2027-02-01$/m);
  assert.match(pub, /^tags:\n {2}- 雨傘$/m);
  assert.doesNotMatch(pub, /內部筆記|blog_url|blog-private/);
  // 筆記庫名稱出現在公開內容 → 擋下
  const leaked = draft.replace("答案一。", "答案一。\u8166\u888B\u74DC\u74DC");
  assert.ok(checkDraft(leaked).errors.some((e) => e.includes("筆記庫名稱")));
});

test("CLI：產生草稿 → 人工修改 → 重跑不洗掉，定稿有改只加一次提醒", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "answer-pages-"));
  const note = path.join(tmp, "定稿.md");
  const overview = path.join(tmp, "總覽.md");
  const out = path.join(tmp, "Blog");
  fs.mkdirSync(out);
  fs.writeFileSync(note, NOTE);
  fs.writeFileSync(overview, OVERVIEW);
  const run = (...args) => {
    const r = spawnSync(process.execPath, [CLI, ...args, "--out", out, "--overview", overview, "--date", "2027-01-21"],
      { encoding: "utf8", env: { ...process.env, ANSWER_VAULT: tmp } });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    return r.stdout;
  };
  run("draft", note);
  const files = fs.readdirSync(out).sort();
  assert.deepEqual(files, ["解答頁-沒有標題清單的題目會怎樣？.md", "解答頁-雨傘沒還.md"]);
  const file = path.join(out, "解答頁-雨傘沒還.md");
  // 人工修訂內文
  const edited = fs.readFileSync(file, "utf8").replace("第一句口白。第二句口白。", "人工改寫的段落。");
  fs.writeFileSync(file, edited);
  // 總覽變成已公開、定稿口白改了
  fs.writeFileSync(overview, OVERVIEW.replace("已排程（API 上傳）", "已公開（2/1 查過）"));
  fs.writeFileSync(note, NOTE.replace("第一句口白。", "改過的第一句。"));
  const out2 = run("draft", note);
  assert.match(out2, /口白有改/);
  const after = fs.readFileSync(file, "utf8");
  assert.match(after, /人工改寫的段落。/);
  assert.equal(readField(splitFrontmatter(after).fm, "video_status"), "public");
  assert.equal((after.match(/重跑轉換工具/g) || []).length, 1);
  // 再跑一次：不再重複加提醒
  run("draft", note);
  assert.equal((fs.readFileSync(file, "utf8").match(/重跑轉換工具/g) || []).length, 1);
  assert.equal(fs.readdirSync(out).length, 2);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("FAQ 結構化資料從頁面上的「常見問題」產生（和看得到的問答一致）", async () => {
  const { extractFaq } = await import("../lib/answer.ts");
  const md = `> [!answer] 先講答案
> 答案。

## 規則

### 這不是 FAQ

內文。

## 常見問題

### 第一題？

第一段答案，有[連結](https://x.gov.tw)和**粗體**。

第二段。

### 第二題？

- 清單一
- 清單二

## 依據與查核

- [法條](https://law.moj.gov.tw/x)
`;
  const faq = extractFaq(md);
  assert.deepEqual(faq.map((f) => f.question), ["第一題？", "第二題？"]);
  assert.equal(faq[0].answer, "第一段答案，有連結和粗體。\n第二段。");
  assert.equal(faq[1].answer, "清單一\n清單二");
});
