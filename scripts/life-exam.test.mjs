// 台灣生活罰單考卷的檢查：node --test scripts/life-exam.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as E from "../app/life-exam/exam.ts";
import { exam, pick } from "../components/game-sound/presets.ts";
import { heldPath } from "./life-exam-held.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "app", "life-exam");
const { questions: BANK, checked } = JSON.parse(fs.readFileSync(path.join(DIR, "bank.json"), "utf8"));
const HELD = heldPath();
const ids = (p) => p.map((q) => q.id);
const see = (seen, paper) => [...seen.filter((id) => !ids(paper).includes(id)), ...ids(paper)];

test("題目欄位齊全，題號和代碼不重複，答案都在選項裡", () => {
  assert.match(checked, /^\d{4}-\d\d-\d\d$/);
  assert.equal(new Set(ids(BANK)).size, BANK.length);
  assert.equal(new Set(BANK.map((q) => q.code)).size, BANK.length);
  for (const q of BANK) {
    assert.match(q.code, /^[a-z]{2}$/, q.id);
    assert.ok(q.kind === "tf" ? !q.options && [0, 1].includes(q.answer) : q.options.length === 3 && q.options[q.answer], q.id);
    assert.ok(q.topic && q.why && q.extra.label && q.extra.text && q.stamp.who, q.id);
    assert.ok(q.q.length <= 40 && q.why.length <= 55 && q.extra.text.length <= 55, `${q.id} 太長`);
    assert.ok(["fine", "free", "none"].includes(q.stamp.tone), q.id);
    if (q.video) assert.ok(/^[\w-]{11}$/.test(q.video.id) && q.video.title && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(q.video.publicAt), q.id);
  }
});

const cn = (n) => {
  const d = "零一二三四五六七八九";
  const small = (x) => {
    let s = "";
    for (const [u, t] of [[1000, "千"], [100, "百"], [10, "十"], [1, ""]]) {
      const k = Math.floor(x / u) % 10;
      if (k) s += (k === 1 && u === 10 && !s ? "" : d[k]) + t;
    }
    return s;
  };
  return n >= 10000 ? `${small(Math.floor(n / 10000))}萬${small(n % 10000)}` : small(n);
};
const amounts = (s) => {
  const all = [...s.matchAll(/([\d,]+)(?! ?年)( ?萬)?/g)].map((m) => Number(m[1].replaceAll(",", "")) * (m[2] ? 10000 : 1));
  return all;
};

test("印章上的金額，頭尾都寫在引用的條文原文裡；沒有罰則的不寫金額", () => {
  for (const q of BANK) {
    const quotes = q.laws.map((l) => l.quote).join("｜");
    if (q.stamp.tone !== "fine") {
      assert.doesNotMatch(q.stamp.text, /\d/, q.id);
      assert.equal(q.loss, null, q.id);
      continue;
    }
    const n = amounts(q.stamp.text);
    assert.ok(n.length >= 1, q.id);
    for (const x of n) assert.ok(quotes.includes(cn(x)), `${q.id}：引文裡找不到「${cn(x)}」`);
    // 說明裡寫到的大數字（拒測、國道、上戒菸課不去…）也要有原文。票價那題是用三千元自己乘的
    if (q.id !== "concert") for (const x of amounts(`${q.why}${q.extra.text}`).filter((v) => v >= 1000)) assert.ok(quotes.includes(cn(x)), `${q.id}：說明的「${cn(x)}」沒有原文`);
    if (q.loss !== null && !q.stamp.text.includes("倍")) assert.equal(q.loss, n[0], q.id);
  }
});

test("會改變答案的條件要寫在題目裡，看情況的不寫成一定", () => {
  const q = (id) => BANK.find((x) => x.id === id);
  // 酒測 0.15 到 0.25 之間只罰駕駛，題目沒寫數字，「兩個都有」就不一定對
  assert.match(q("drunk-ride").q, /0\.(2[5-9]|[3-9])/);
  assert.match(q("drunk-ride").extra.text, /沒到 0\.25/);
  // 準時上完親職課就免罰，不能寫「會被罰」
  assert.match(q("home-alone").q, /可能被罰/);
  // 超過 7 天才通知、在店裡工作撿到的，不能要報酬
  assert.match(q("finder").q, /路上.*隔天/);
  // 錄自己的通話要不是拿去做壞事才不罰；偷錄別人的電話是通保法，最重 5 年
  assert.match(q("record-call").q, /證據/);
  assert.match(q("record-call").extra.text, /5 年/);
  assert.ok(q("record-call").laws.some((l) => l.quote.includes("五年以下有期徒刑")));
  // 連自己賣的都不能帶進去的電影院不在公告範圍（最高行政法院 112 上 753）
  assert.match(q("cinema").q, /自己有賣/);
  // 車主和吐的人都可能被罰，錯誤選項不能放「吐的朋友」
  assert.ok(!q("gum").options.some((o, i) => i !== q("gum").answer && o.includes("朋友")));
});

test("每題都附官方來源", () => {
  for (const q of BANK) {
    assert.ok(q.laws.length, q.id);
    for (const l of q.laws) {
      const host = new URL(l.url).host;
      assert.ok(/\.gov\.tw$/.test(host) || host === "www.metro.taipei", `${q.id} ${host}`);
      assert.ok(l.label && l.quote.length >= 6, q.id);
    }
  }
});

test("第一張固定，三題是非、兩題選擇，而且有短片可以接著看", () => {
  const p = E.firstPaper(BANK);
  assert.deepEqual(ids(p), E.FIRST);
  assert.deepEqual(p.map((q) => q.kind), ["tf", "tf", "tf", "who", "who"]);
  assert.ok(p.some((q) => q.video));
  for (const id of E.FIRST) {
    const less = E.firstPaper(BANK.filter((q) => q.id !== id));
    assert.equal(new Set(less).size, 5, `少了 ${id} 要補得滿`);
  }
});

test("連考四張，二十題都不重複；考完整份題庫後先出最久以前的", () => {
  for (let t = 0; t < 300; t += 1) {
    let paper = E.firstPaper(BANK);
    let seen = ids(paper);
    for (let r = 2; r <= 4; r += 1) {
      const next = E.drawPaper(BANK, seen, ids(paper));
      assert.ok(next.every((q) => !seen.includes(q.id)), `第 ${r} 張有舊題`);
      paper = next;
      seen = see(seen, paper);
    }
    assert.equal(new Set(seen).size, 20);
    for (let r = 5; r <= 12; r += 1) {
      const next = E.drawPaper(BANK, seen, ids(paper));
      assert.equal(new Set(next).size, 5);
      assert.ok(next.every((q) => !paper.includes(q)), "跟上一張重複");
      paper = next;
      seen = see(seen, paper);
    }
  }
});

test("新發的短片題，沒看過就一定排進下一張", () => {
  const extra = { ...BANK[0], id: "new-one", code: "zz", video: { id: "AAAAAAAAAAA", title: "t", publicAt: "2027-01-01 12:00" } };
  for (let t = 0; t < 200; t += 1) assert.ok(ids(E.drawPaper([...BANK, extra], ids(BANK), [])).includes("new-one"));
});

test("朋友的連結是同一張；代碼不存在就換題，亂寫的網址不會壞", () => {
  const p = E.drawPaper(BANK, []);
  assert.deepEqual(E.readPaper(E.paperCode(p), BANK), { paper: p, same: true });
  const gone = E.readPaper(E.paperCode(p), BANK.filter((q) => q !== p[1]));
  assert.equal(gone.same, false);
  assert.equal(new Set(gone.paper).size, 5);
  assert.ok(!gone.paper.includes(p[1]));
  assert.deepEqual(ids(E.readPaper("GM", BANK).paper).includes("gum"), true, "只給一題也能開");
  for (const bad of ["", "a", "abc", "<script>", "罰單罰單", "a".repeat(5000), "12345"]) assert.equal(E.readPaper(bad, BANK), null, bad.slice(0, 20));
  assert.equal(E.readPaper("zzzzzzzzzz", BANK).same, false);
  assert.equal(E.readPaper("hnhnhnhnhn", BANK).same, false);
  for (const s of ["0", "20", "40", "60", "80", "100"]) assert.equal(E.readScore(s), Number(s));
  for (const s of [null, "", "7", "120", "-20", "1e2", "<b>"]) assert.equal(E.readScore(s), null);
});

test("分享的字和網址不帶答案，也不帶名字", () => {
  const p = E.firstPaper(BANK);
  const t = E.shareText(p, 60);
  assert.ok(t.includes(`?p=${E.paperCode(p)}&s=60`));
  for (const q of p) for (const s of [q.id, q.why, q.stamp.text]) assert.ok(!t.includes(s));
});

test("分數、稱號和要繳的錢", () => {
  const p = E.firstPaper(BANK);
  const right = p.map((q) => q.answer);
  assert.equal(E.scoreOf(p, right), 100);
  assert.equal(E.lossOf(p, right), 0);
  assert.equal(E.scoreOf(p, p.map(() => null)), 0);
  assert.equal(E.lossOf(p, p.map(() => null)), 0);
  const wrong = p.map((q) => (q.answer + 1) % 2);
  assert.equal(E.scoreOf(p, wrong), 0);
  assert.equal(E.lossOf(p, wrong), p.reduce((n, q) => n + (q.loss ?? 0), 0));
  assert.deepEqual(Object.keys(E.TITLES).map(Number), [0, 20, 40, 60, 80, 100]);
});

test("遊戲罰款只算現行條文真的罰得到你的題，用條文最低的金額", () => {
  for (const q of BANK) {
    if (q.stamp.tone !== "fine") assert.equal(q.loss, null, `${q.id} 沒有罰則就不能加錢`);
    if (q.loss === null) continue;
    assert.ok(Number.isInteger(q.loss) && q.loss > 0, q.id);
    // 兩種算法要一樣：印章上最低的金額，或題目裡的票價乘上條文最低的倍數
    const times = q.stamp.text.match(/(\d+)～\d+ 倍/);
    const price = q.q.includes("三千元") ? 3000 : 0;
    assert.equal(q.loss, times ? price * Number(times[1]) : amounts(q.stamp.text)[0], q.id);
  }
  // 罰單開給別人的題，答錯也不加
  for (const id of ["car-door"]) assert.equal(BANK.find((q) => q.id === id).loss, null, id);
  // 任何一張考卷、任何答法：加起來就是答錯那幾題的總和，答對和沒寫的不算
  for (let t = 0; t < 400; t += 1) {
    const p = E.drawPaper(BANK, []);
    const picks = p.map((q) => (Math.random() < 0.2 ? null : Math.floor(Math.random() * (q.options?.length ?? 2))));
    let want = 0;
    p.forEach((q, i) => { if (picks[i] !== null && picks[i] !== q.answer) want += q.loss ?? 0; });
    assert.equal(E.lossOf(p, picks), want);
  }
});

test("罰越多，章越重", () => {
  const w = (id) => E.weightOf(BANK.find((q) => q.id === id));
  assert.equal(w("shoe-rack"), 4, "4 萬元");
  assert.equal(w("concert"), 4, "票價十倍，3 萬元");
  assert.equal(w("metro-water"), 2, "1,500 元");
  for (const q of BANK) {
    if (q.stamp.tone !== "fine") assert.equal(E.weightOf(q), 0, q.id);
    else if (!q.stamp.text.includes("倍")) assert.equal(E.floorOf(q), amounts(q.stamp.text)[0], q.id);
  }
  const sorted = [...BANK].sort((a, b) => E.floorOf(a) - E.floorOf(b)).map(E.weightOf);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => a - b));
});

test("連對連錯：重新整理後接著算，沒罰到自己就不說錢包", () => {
  const p = E.firstPaper(BANK);
  const pick = (s) => p.map((q, i) => (s[i] === "o" ? q.answer : s[i] === "x" ? (q.answer + 1) % 2 : null));
  assert.deepEqual(E.runOf(p, pick("     ")), { ok: false, n: 0 });
  assert.deepEqual(E.runOf(p, pick("ooo  ")), { ok: true, n: 3 });
  assert.deepEqual(E.runOf(p, pick("oxx  ")), { ok: false, n: 2 });
  assert.deepEqual(E.runOf(p, pick("xxxxx")), { ok: false, n: 5 });
  assert.deepEqual(E.runOf(p, pick("x o o")), { ok: true, n: 2 });
  assert.equal(E.runLine({ ok: true, n: 1 }, 0), "");
  assert.equal(E.runLine({ ok: true, n: 5 }, 0), "連對 5 題，甲上加蘋果！");
  assert.match(E.runLine({ ok: false, n: 3 }, 1500), /連錯 3 題，錢包/);
  assert.doesNotMatch(E.runLine({ ok: false, n: 3 }, 0), /錢包/);
  assert.equal(E.isHot({ ok: true, n: 3 }), true);
  assert.equal(E.isHot({ ok: false, n: 5 }), false);
});

test("貓可以整組換成圖：三種表情、同樣大小，沒有圖就用畫的", async () => {
  const { CAT_ART } = await import("../app/life-exam/cat-art.ts");
  if (!CAT_ART) return;
  for (const mood of ["calm", "pleased", "stunned"]) {
    const m = await sharp(path.join(ROOT, "public", CAT_ART[mood])).metadata();
    assert.deepEqual([m.width, m.height, m.hasAlpha], [CAT_ART.w, CAT_ART.h, true], mood);
  }
  assert.ok(CAT_ART.edge > 0 && CAT_ART.edge <= CAT_ART.h);
});

test("聲音檔都在，加起來不大", () => {
  const s = pick(exam, fs.readFileSync(path.join(DIR, "sound.ts"), "utf8").match(/const MUSIC = "([ab])"/)[1]);
  const files = [...s.sounds.map((n) => `${n}.mp3`), s.music.base.file, ...s.music.layers.map((l) => l.file)];
  const size = files.reduce((n, f) => n + fs.statSync(path.join(ROOT, "public", s.folder, f)).size, 0);
  assert.ok(size < 400_000, `${size}`);
  assert.deepEqual(fs.readdirSync(path.join(ROOT, "public", s.folder)).sort(), files.sort(), "沒用到的聲音不要放進網站");
});

test("名字：空白、換行、超長字、表情符號和反向控制字元", () => {
  assert.equal(E.cleanName("  \n\t "), "");
  assert.equal(E.cleanName("阿\n明"), "阿 明");
  assert.equal(E.cleanName("👨‍👩‍👧‍👦".repeat(20)), "👨‍👩‍👧‍👦".repeat(12));
  assert.equal(E.cleanName("王".repeat(500)).length, 12);
  assert.ok(!/[\u202A-\u202E]/.test(E.cleanName("a\u202Egnp.exe")));
  for (const blank of ["\u200B\u200B", "\u3164", "\u2800\u2800", "\u200D", "\u0301"]) assert.equal(E.cleanName(blank), "", "看不見的名字當成沒寫");
  assert.ok(E.cleanName("判" + "\u0334\u0322\u0353\u0301".repeat(9)).length <= 3, "一個字上不能疊一堆符號");
  assert.equal(E.cleanName("❤️‍🔥Tiếng"), "❤️‍🔥Tiếng");
});

test("重新整理接得回去；題目被收回或資料壞掉就重來", () => {
  const p = E.firstPaper(BANK);
  const sheet = { ids: ids(p), picks: [0, null, 1, 2, null], name: "阿明", from: 80, link: "", swapped: false };
  assert.deepEqual(E.readSheet(JSON.stringify(sheet), BANK), { sheet, paper: p });
  assert.equal(E.readSheet(JSON.stringify(sheet), BANK.filter((q) => q !== p[4])), null);
  for (const bad of [null, "", "{", "[]", "1", JSON.stringify({ ...sheet, picks: [9, 0, 0, 0, 0] }), JSON.stringify({ ...sheet, picks: ["0", 0, 0, 0, 0] }), JSON.stringify({ ...sheet, ids: Array(5).fill(p[0].id) })]) assert.equal(E.readSheet(bad, BANK), null, String(bad));
});

test("一看就是遊戲：沒有機關落款、公文字號、繳費資訊，也沒有不能公開的名稱", () => {
  const game = JSON.stringify(BANK.map((q) => ({ ...q, laws: [] }))) + ["LifeExam.tsx", "Stage.tsx", "sound.ts", "fx.ts", "card.ts", "exam.ts", "page.tsx"].map((f) => fs.readFileSync(path.join(DIR, f), "utf8")).join("");
  assert.doesNotMatch(game, /要繳|應繳|繳納/, "成績單上不能像在催繳");
  assert.doesNotMatch(game, /監理所|監理站|警察局|分局|環保局|交通部|市政府|縣政府|字第|文號|單號|繳款|繳費|帳號|條碼|超商/);
  const files = [...fs.readdirSync(DIR).map((f) => path.join(DIR, f)), ...fs.readdirSync(path.join(ROOT, "scripts")).filter((f) => f.startsWith("life-exam")).map((f) => path.join(ROOT, "scripts", f))];
  for (const f of files) assert.ok(!fs.readFileSync(f, "utf8").includes("\u8166\u888B\u74DC\u74DC"), f);
});

test("分享縮圖 1200×630", async () => {
  const { width, height } = await sharp(path.join(ROOT, "public", "images", "life-exam", "share.png")).metadata();
  assert.deepEqual([width, height], [1200, 630]);
});

// 發題、收題的工具：用暫存的題庫和假的 YouTube，不碰真的檔案
const run = (args, env) => new Promise((ok) => execFile(process.execPath, [path.join(ROOT, "scripts", "life-exam.mjs"), ...args], { env: { ...process.env, ...env } }, (e, out, err) => ok({ code: e ? (e.code ?? 1) : 0, out: out + err })));
const fake = (id, code, videoId, publicAt) => ({ ...BANK[0], id, code, topic: `假題${id}`, q: `假題目${id}`, why: `假理由${id}`, extra: { label: "例外", text: `假例外${id}` }, laws: [{ ...BANK[0].laws[0], quote: `假引文${id}` }], video: { id: videoId, title: `假影片${id}`, publicAt } });

test("發題：時間到而且短片真的公開才放行；收回後舊連結抽不到；影片連結可以單獨關", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "life-exam-test-"));
  const yt = http.createServer((req, res) => { res.writeHead(req.url.includes("PUBLICVIDEO") ? 200 : 403); res.end("{}"); });
  await new Promise((ok) => yt.listen(0, "127.0.0.1", ok));
  t.after(() => yt.close());
  const env = { LIFE_EXAM_BANK: path.join(dir, "bank.json"), LIFE_EXAM_HELD: path.join(dir, "held.json"), LIFE_EXAM_OEMBED: `http://127.0.0.1:${yt.address().port}/` };
  const bank = () => JSON.parse(fs.readFileSync(env.LIFE_EXAM_BANK, "utf8")).questions;
  const held = () => JSON.parse(fs.readFileSync(env.LIFE_EXAM_HELD, "utf8")).questions;
  fs.writeFileSync(env.LIFE_EXAM_BANK, JSON.stringify({ checked, questions: BANK }));
  fs.writeFileSync(env.LIFE_EXAM_HELD, JSON.stringify({ questions: [
    fake("ready", "za", "PUBLICVIDEO", "2026-01-01 12:00"),
    fake("early", "zb", "PUBLICVIDEO", "2099-01-01 12:00"),
    fake("private", "zc", "HIDDENVIDEO", "2026-01-01 12:00"),
  ] }));

  assert.match((await run(["release", "--dry-run"], env)).out, /可以發了　ready/);
  assert.equal(bank().length, BANK.length, "先看不動手");
  assert.equal((await run(["release"], { ...env, LIFE_EXAM_OEMBED: "http://127.0.0.1:1/" })).code, 0);
  assert.equal(bank().length, BANK.length, "連不上 YouTube 就不發");
  await run(["release"], env);
  assert.deepEqual(ids(bank()).slice(BANK.length), ["ready"]);
  assert.deepEqual(ids(held()), ["early", "private"]);

  await run(["link", "ready", "off"], env);
  assert.equal(bank().at(-1).video, null);
  assert.ok(!fs.readFileSync(env.LIFE_EXAM_BANK, "utf8").includes("PUBLICVIDEO"), "關掉連結，影片編號也要離開題庫");
  await run(["link", "ready", "on"], env);
  assert.equal(bank().at(-1).video.id, "PUBLICVIDEO");
  await run(["link", "ready", "off"], env);
  const code = E.paperCode(E.readPaper("za", bank()).paper);
  assert.ok(code.includes("za"));
  await run(["hold", "ready"], env);
  assert.deepEqual(ids(bank()), ids(BANK));
  assert.equal(held().find((q) => q.id === "ready")?.video.id, "PUBLICVIDEO", "收回時影片資料要跟著回來");
  const old = E.readPaper(code, bank());
  assert.equal(old.same, false);
  assert.ok(!ids(old.paper).includes("ready"));
  assert.notEqual((await run(["hold", "nope"], env)).code, 0);
});

test("還沒公開的題目檔：放旁邊、放旁邊的資料夾裡都找得到，不用寫死資料夾名", { skip: !!process.env.LIFE_EXAM_HELD && "這次用環境變數指定了位置" }, () => {
  const near = fs.mkdtempSync(path.join(os.tmpdir(), "life-exam-held-"));
  const root = path.join(near, "site");
  fs.mkdirSync(root);
  const put = (...to) => { const d = path.join(near, ...to, "life-exam-held"); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "questions.json"), "{}"); return path.join(d, "questions.json"); };
  assert.equal(heldPath(root), path.join(near, "life-exam-held", "questions.json"), "都沒有的時候，說的是旁邊那個位置");
  const deep = put("隨便一個資料夾");
  assert.equal(heldPath(root), deep);
  const side = put();
  assert.equal(heldPath(root), side, "旁邊的優先");
});

test("會公開的檔案和網站裡，沒有這台電腦的路徑", () => {
  const mine = [...fs.readdirSync(DIR).map((f) => path.join(DIR, f)), ...fs.readdirSync(path.join(ROOT, "components", "game-sound")).map((f) => path.join(ROOT, "components", "game-sound", f)), ...fs.readdirSync(path.join(ROOT, "scripts")).filter((f) => f.startsWith("life-exam")).map((f) => path.join(ROOT, "scripts", f))];
  const built = path.join(ROOT, "out", "life-exam.html");
  const local = new RegExp(["[a-z]:[\\\\/]+users[\\\\/]", "/c/" + "users/", "/" + "users/\\w+/", "desk" + "top[\\\\/]", "claude" + "-work", os.userInfo().username + "[\\\\/]"].join("|"), "i");
  for (const f of fs.existsSync(built) ? [...mine, built] : mine) assert.doesNotMatch(fs.readFileSync(f, "utf8"), local, path.relative(ROOT, f));
});

test("外洩檢查真的抓得到", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "life-exam-leak-"));
  const env = { LIFE_EXAM_HELD: path.join(dir, "held.json") };
  const clean = fake("n" + "ot-here", "zq", "NOT" + "HERE" + "1234", "2099-01-01 12:00");
  fs.writeFileSync(env.LIFE_EXAM_HELD, JSON.stringify({ questions: [clean] }));
  assert.equal((await run(["leaks"], env)).code, 0);
  fs.writeFileSync(env.LIFE_EXAM_HELD, JSON.stringify({ questions: [{ ...clean, why: BANK[3].why }] }));
  const r = await run(["leaks"], env);
  assert.equal(r.code, 1);
  assert.match(r.out, /bank\.json/);
});

test("還沒公開的題目，不在專案檔案、out/ 和這條分支的紀錄裡", { skip: !fs.existsSync(HELD) && "這台電腦沒有還沒公開的題目檔" }, async () => {
  const r = await run(["leaks"], {});
  assert.equal(r.code, 0, r.out);
});
