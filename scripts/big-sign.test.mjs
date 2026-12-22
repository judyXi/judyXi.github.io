// 大字牌的檢查：node --test scripts/big-sign.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as S from "../app/big-sign/sign.ts";
import { LINE, fitSign, tokenize } from "../app/big-sign/fit.ts";
import { HINTS, LANGS, READY, SCENES, TRAVEL, plain } from "../app/big-sign/phrases.ts";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const sign = (text, note = "", style = "y") => ({ text, note, style });
const round = (s) => {
  const d = S.decodeSign(S.encodeSign(s));
  assert.equal(d.state, "ok", JSON.stringify(s));
  return d.sign;
};
// 測試用的字寬：中日韓和表情符號 1em，其他 0.6em
const measure = (t) => Array.from(t).reduce((n, c) => n + (/[\u200D\uFE0F\u{1F3FB}-\u{1F3FF}]/u.test(c) ? 0 : c.codePointAt(0) > 0x2e7f ? 1 : 0.6), 0);
const PORTRAIT = { width: 366, height: 640 };
const LANDSCAPE = { width: 800, height: 320 };

const NASTY = [
  "第一行\n第二行\n\n空一行後",
  "👩‍👩‍👧‍👦 我們在這 👋🏽 🇹🇼",
  "A&B #1 100% ?x=1&y=2#z",
  "%E4%BD%A0 %00 %",
  "<b>粗體</b> \"引號\" '單引號' \\ / `",
  "https://example.com/?a=1&b=2#frag",
  "café naïve 𠮷野家 が",
  "＃＆％　全形",
  "안녕하세요 こんにちは ไทย عربي",
];

test("換行、表情符號、&、#、% 都能原封不動來回，樣式和小字也在", () => {
  for (const text of NASTY) {
    for (const { id } of S.STYLES) assert.deepEqual(round(sign(text, "小字 & 100%\n第二行", id)), sign(text, "小字 & 100%\n第二行", id));
    assert.deepEqual(round(sign(text)), sign(text));
  }
});

test("連結只有英數字和 - _，結尾一定是英數字，聊天 App 不會切錯", () => {
  for (const text of NASTY) assert.match(S.encodeSign(sign(text)), /^#1[a-z][A-Za-z0-9_-]*[0-9a-z]{3}$/);
  assert.ok(S.encodeSign(sign("我".repeat(100))).length < encodeURIComponent("我".repeat(100)).length / 2);
});

test("連結後面黏到中文標點或句子，還是讀得到", () => {
  const code = S.encodeSign(sign("馬上回來"));
  for (const tail of ["，快看", "。", ")", "\n", "?fbclid=abc", "&x=1", "%20"]) assert.equal(S.decodeSign(code + tail).sign?.text, "馬上回來", tail);
});

test("被切斷、改過一個字的連結，會說壞掉，不會顯示錯的牌子", () => {
  const code = S.encodeSign(sign("請載我到這裡：\n中山路 1 段 100 號"));
  for (let n = 3; n < code.length; n++) assert.equal(S.decodeSign(code.slice(0, n)).state, "broken", String(n));
  let wrong = 0;
  for (let i = 2; i < code.length; i++) {
    const swapped = code.slice(0, i) + (code[i] === "a" ? "b" : "a") + code.slice(i + 1);
    if (S.decodeSign(swapped).state === "ok") wrong++;
  }
  assert.equal(wrong, 0);
  for (const h of ["", "#", "#travel", "#2yabc", "#top", "#1Yabc", "#10"]) assert.equal(S.decodeSign(h).state, "none", h);
  // 切到只剩「#1」也要說，不能一聲不吭
  for (const h of ["#1", "#1。", "#1 "]) assert.equal(S.decodeSign(h).state, "broken", h);
  assert.equal(S.decodeSign(S.encodeSign(sign("   "))).state, "broken");
});

test("整理文字：只動換行寫法、控制字元、行尾和頭尾空白", () => {
  assert.equal(S.cleanText("\r\n一\r\n二 \u3000\n\n三\u0000\u001f\n\n"), "一\n二\n\n三");
  assert.equal(S.cleanText("  前面空兩格"), "  前面空兩格");
  for (const t of ["", " ", "\n\n", "\u3000", "\u200b\u200d", "\ufe0f"]) assert.ok(S.isBlank(t), JSON.stringify(t));
  for (const t of ["。", "👋", "1", "ㄅ"]) assert.ok(!S.isBlank(t), t);
  assert.equal(S.countChars("👩‍👩‍👧‍👦a\n我"), 3);
});

test("看不見的字都算沒寫，隱形的倒轉符號拿掉，疊太多符號的字收斂", () => {
  const invisible = ["\u2800\u2800", "\u00AD", "\u115F\u1160\uFFA0", "\u3164", "\u{E0041}", "\u2062\u180E\u034F", "\u202E\u2066"];
  for (const t of invisible) {
    assert.ok(S.isBlank(t), JSON.stringify(t));
    assert.equal(S.decodeSign(S.encodeSign(sign(t))).state, "broken");
    // 只有隱形字的小字，等於沒有小字
    assert.equal(round(sign("嗨", t)).note, "");
  }
  // 「gpj.exe」不能靠隱形符號假裝成「exe.jpg」
  assert.equal(S.cleanText("abc\u202Egpj.exe\u202C"), "abcgpj.exe");
  assert.equal(S.cleanText("\u2066你\u2069好"), "你好");
  assert.equal(S.cleanText("a" + "\u0301".repeat(5000)).length, 7);
  for (const t of ["ที่นี่ น้ำ", "tiếng Việt", "👩🏽‍❤️‍💋‍👨🏽", "شُكْرًا"]) assert.equal(S.cleanText(t), t);
});

test("超過字數只留前面的，表情符號不會切成一半", () => {
  for (const [text, max] of [["a" + "😀".repeat(200) + "尾巴", 200], ["👩‍👩‍👧‍👦".repeat(300), 200], ["我".repeat(900), S.MAX_CHARS]]) {
    const [kept, cut] = S.limitText(text, max);
    assert.ok(cut && kept.isWellFormed() && text.startsWith(kept));
    assert.equal(S.countChars(kept), max);
  }
  assert.deepEqual(S.limitText("😀".repeat(200), 200), ["😀".repeat(200), false]);
  // 一個字疊五萬個符號：字數只算 1，但不能整包收下來
  const [kept, cut] = S.limitText("a" + "\u0301".repeat(50_000), 800);
  assert.ok(cut && kept.length <= 20_000);
});

test("網址塞超長內容，馬上說壞掉，不會讓手機卡住", () => {
  const start = performance.now();
  assert.equal(S.decodeSign(S.encodeSign(sign("大字牌".repeat(200_000)))).state, "broken");
  assert.ok(performance.now() - start < 3000);
  // 自己打得出來的最長內容，重新整理還是打得開
  assert.equal(S.decodeSign(S.encodeSign(sign("👩🏽‍❤️‍💋‍👨🏽".repeat(800), "小".repeat(200)))).state, "ok");
});

test("太長會說要刪幾個字，照著刪就放得下", () => {
  for (const unit of ["我", "a", "👩‍👩‍👧‍👦", "あ1"]) {
    let s = sign(unit.repeat(800));
    const by = S.overBy(s);
    assert.ok(by > 0, unit);
    const kept = [...new Intl.Segmenter("zh-TW", { granularity: "grapheme" }).segment(s.text)].map((x) => x.segment).slice(0, -by);
    s = sign(kept.join(""));
    assert.equal(S.overBy(s), 0, unit);
    assert.ok(S.linkFor(s).length <= S.MAX_URL && S.linkFor(s).length > S.MAX_URL * 0.9, unit);
  }
  assert.equal(S.overBy(sign("我".repeat(235))), 0);
});

test("像個資的字會提醒，一般牌子不會亂叫", () => {
  const hit = { "0912-345-678": "電話", "02 2345 6789": "電話", "A123456789": "身分證", "a.b@mail.com": "Email", "台北市中山路一段 100 號": "地址", "０９１２３４５６７８": "電話" };
  for (const [t, want] of Object.entries(hit)) assert.ok(S.spotPrivate(t).some((x) => x.includes(want)), t);
  for (const t of ["馬上回來 14:30", "2026/12/23", "BR 189 班機", "第 3 航廈", "NT$1,200", "走這條路到 3 號出口", ...READY.map((r) => plain(r.marked))]) assert.deepEqual(S.spotPrivate(t), [], t);
});

test("載入前先顯示的小程式，跟正式解碼的結果一樣；壞掉的連結不顯示", () => {
  const run = (hash) => {
    const kids = [{ textContent: "", style: {} }, { textContent: "", style: {} }];
    const el = { children: kids, style: {}, className: "bs-boot" };
    vm.runInNewContext(S.BOOT_SCRIPT, { location: { hash }, document: { getElementById: () => el }, atob, escape, decodeURIComponent, innerWidth: 390, innerHeight: 700, Math, String });
    return { on: el.className === "bs-boot on", text: kids[0].textContent, note: kids[1].textContent, bg: el.style.background, px: parseFloat(kids[0].style.fontSize) };
  };
  for (const text of NASTY) for (const { id, bg } of S.STYLES) {
    const r = run(S.encodeSign(sign(text, "小字", id)));
    assert.deepEqual([r.on, r.text, r.note, r.bg], [true, text, "小字", bg]);
    assert.ok(r.px > 14 && r.px < 340);
  }
  const code = S.encodeSign(sign("馬上回來"));
  for (const h of ["", "#x", "#1", code.slice(0, -1), code.slice(0, -4), "#1y" + "A".repeat(100_000)]) assert.equal(run(h).on, false, h.slice(0, 20));
  // encodeSign 會先清掉倒轉符號，這裡自己拼一條沒清過的，確認開機畫面也會清
  const bytes = new TextEncoder().encode("y" + "abc\u202Egpj.exe");
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  const raw = "#1y" + Buffer.from(bytes.subarray(1)).toString("base64url") + (h % 46656).toString(36).padStart(3, "0");
  assert.equal(S.decodeSign(raw).sign.text, "abcgpj.exe");
  assert.equal(run(raw).text, "abcgpj.exe");
  assert.doesNotMatch(S.BOOT_SCRIPT, /<\/script/i);
});

const inkOk = (f, box, m = measure) => {
  for (const l of f.lines) assert.ok(m(l) * f.size <= box.width + 0.5, `太寬：${l} ${m(l) * f.size}`);
  if (!f.overflow) assert.ok(f.height <= box.height + 1, `太高：${f.height}`);
};

test("短字盡量大：直拿、橫拿都頂到其中一邊", () => {
  for (const text of ["讓", "王小明", "馬上回來", "歡迎回家！", "我聽不見，請打字給我", "SMITH", "👋"]) {
    for (const box of [PORTRAIT, LANDSCAPE]) {
      const f = fitSign({ text, ...box, measure, hints: HINTS });
      inkOk(f, box);
      const wide = Math.max(...f.lines.map(measure)) * f.size;
      assert.ok(wide > box.width * 0.93 || f.height > box.height * 0.82, `${text} ${box.width}：寬 ${wide.toFixed()} 高 ${f.height.toFixed()}`);
    }
  }
  assert.ok(fitSign({ text: "馬上回來", ...PORTRAIT, measure }).size > 180);
  assert.ok(fitSign({ text: "王小明", ...LANDSCAPE, measure }).size > fitSign({ text: "王小明", ...PORTRAIT, measure }).size * 1.4);
});

test("字不會不見：每一行接起來就是原文，長句、怪字、超長字都一樣", () => {
  const texts = [...NASTY, "我".repeat(300), "a".repeat(400), "！".repeat(120), "（".repeat(50), "一二三 ".repeat(60).trim(), "Pneumonoultramicroscopicsilicovolcanoconiosis", ("字\n").repeat(80).trim(), "👩‍👩‍👧‍👦".repeat(40)];
  for (const text of texts) for (const box of [PORTRAIT, LANDSCAPE, { width: 280, height: 330 }]) {
    const f = fitSign({ text, note: "小字說明", ...box, measure, hints: HINTS });
    assert.equal(f.lines.join("").replace(/\s/g, ""), text.replace(/\s/g, ""), text.slice(0, 20));
    inkOk(f, box);
    assert.ok(f.size >= 18);
  }
});

test("換行換在對的地方", () => {
  const lines = (text, box = PORTRAIT) => fitSign({ text, ...box, measure, hints: HINTS }).lines;
  assert.deepEqual(lines("馬上回來"), ["馬上", "回來"]);
  // 三個字的名字：直拿一個字一行，橫拿一整行，不會變成「王小／明」
  assert.deepEqual(lines("王小明"), ["王", "小", "明"]);
  assert.deepEqual(lines("王小明", LANDSCAPE), ["王小明"]);
  assert.deepEqual(lines("請往這邊走謝謝").map((l) => l.length).sort(), [2, 2, 3]);
  // 標點不會跑到行首、括號不會留在行尾
  for (const text of ["你好，我是來接機的（陳小姐），請往這邊走！謝謝。", "すみません、ちょっと待ってください。", "是「真的」嗎？還是『假的』？"]) for (let w = 120; w < 800; w += 40) {
    for (const l of fitSign({ text, width: w, height: 500, measure }).lines) {
      assert.doesNotMatch(l, /^[，。、！？）」』ーっょ]/, `${w} ${l}`);
      assert.doesNotMatch(l, /[（「『]$/, `${w} ${l}`);
    }
  }
  // 名字、英文單字不切開
  assert.deepEqual(lines("CHRISTOPHER WANG"), ["CHRISTOPHER", "WANG"]);
  for (const l of lines("Please take me to this address")) assert.doesNotMatch(l, /^(ddress|ake|lease)/);
  // 最後一行不會只剩一個字
  assert.ok(lines("請問這附近有沒有可以寄放行李的地方").at(-1).length > 1);
  assert.deepEqual(tokenize("사진 좀 찍어", "words"), ["사진 ", "좀 ", "찍어"]);
});

test("名字和詞不拆開；一長串驚嘆號、表情符號、數字單位也排得好", () => {
  for (const [w, h] of [[363, 640], [400, 830], [363, 790], [340, 520]]) {
    const at = (text) => fitSign({ text, width: w, height: h, measure, hints: HINTS });
    assert.deepEqual(at("歡迎小安回家！").lines, ["歡迎", "小安", "回家！"], `${w}×${h}`);
    assert.deepEqual(at("生日快樂！").lines, ["生日", "快樂！"], `${w}×${h}`);
    assert.deepEqual(at("等我5分鐘").lines, ["等我", "5分鐘"], `${w}×${h}`);
    assert.ok(at("🎉🎉🎉生日快樂🎉🎉🎉").lines.some((l) => l.includes("生日")) && at("🎉🎉🎉生日快樂🎉🎉🎉").lines.some((l) => l.includes("快樂")), `${w}×${h}`);
  }
  const at = (text) => fitSign({ text, ...PORTRAIT, measure });
  // 多打幾個驚嘆號，「加油」不能跟著縮成一條小字
  assert.ok(at("加油！！！！！！！！！！！！").size > 100);
  assert.equal(at("加油！！！").lines[0], "加油");
  assert.ok(at("等一下…………").size > 100);
  for (const l of at("等一下…………").lines) assert.ok(!/(^|[^…])…($|[^…])/.test(l), "刪節號不拆成一半：" + l);
  assert.equal(at("Hello!!!!!!!!!!!!").lines[0], "Hello");
  // 只有表情符號：排成好幾行放大，不是一條細線
  // 瀏覽器裡一家四口、國旗都只佔一個字寬，量尺要照整個表情算
  const whole = (t) => [...new Intl.Segmenter("zh-Hant", { granularity: "grapheme" }).segment(t)].length * 1.2;
  for (const e of ["🎉", "👨‍👩‍👧‍👦", "🇹🇼", "1️⃣", "👋🏽"]) {
    const f = fitSign({ text: e.repeat(9), ...PORTRAIT, measure: whole });
    assert.ok(f.lines.length >= 3 && f.size > 80, `${e} ${f.lines.length} 行 ${f.size}`);
    for (const l of f.lines) assert.equal(l.length % e.length, 0, "不能切開 " + e);
  }
});

test("小字裡有長網址，會換行，不會縮成看不見的一條線", () => {
  const f = fitSign({ text: "看這裡", note: "https://example.com/" + "a".repeat(170), ...PORTRAIT, measure });
  assert.ok(f.noteSize >= 15 && f.noteLines.length > 1);
  for (const l of f.noteLines) assert.ok(measure(l) * f.noteSize <= PORTRAIT.width + 0.5);
});

test("現成牌和旅行句：每句外文都有出處，三種語言都齊，牌面放得下", () => {
  assert.equal(new Set(READY.map((r) => r.id)).size, READY.length);
  for (const l of LANGS) for (const s of SCENES) {
    const p = TRAVEL[l.id][s.id];
    assert.ok(p.tip, `${l.id} ${s.id}`);
    // 只有一個網站這樣寫的句子不放
    assert.ok(new Set(p.sources.map((x) => new URL(x.url).host.split(".").slice(-3).join("."))).size >= 2, `${l.id} ${s.id} 至少要兩個不同網站`);
    for (const x of p.sources) assert.ok(/^https?:\/\//.test(x.url) && x.quote && x.name, `${l.id} ${s.id}`);
    assert.doesNotMatch(plain(p.marked), /  |\|/, plain(p.marked));
    if (l.id !== "ja") assert.doesNotMatch(p.marked, /[^ ]\|/, `「|」前面要有空格：${p.marked}`);
    for (const box of [PORTRAIT, LANDSCAPE]) {
      const f = fitSign({ text: plain(p.marked), note: s.zh, ...box, measure, hints: HINTS });
      inkOk(f, box);
      assert.ok(!f.overflow && f.size > 38, `${plain(p.marked)} ${f.size}`);
      assert.ok(f.noteLines.length <= 2);
    }
    assert.equal(round(sign(plain(p.marked), s.zh)).text, plain(p.marked));
  }
  for (const r of READY) assert.ok(HINTS.has(plain(r.marked)));
});

test("每組顏色的對比都夠", () => {
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const s of S.STYLES) {
    const [a, b] = [lum(s.bg), lum(s.fg)].sort((x, y) => y - x);
    assert.ok((a + 0.05) / (b + 0.05) > 5, `${s.name} ${((a + 0.05) / (b + 0.05)).toFixed(1)}`);
  }
});

test("分享縮圖在，尺寸正確", async () => {
  const m = await sharp(path.join(ROOT, "public/images/big-sign/share.png")).metadata();
  assert.deepEqual([m.width, m.height], [1200, 630]);
  assert.ok(fs.statSync(path.join(ROOT, "public/images/big-sign/share.png")).size < 300_000);
});

test("頁面上沒有不該公開的字", () => {
  const dir = path.join(ROOT, "app/big-sign");
  const all = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
  assert.doesNotMatch(all, /localhost|127\.0\.0\.1|noindex/);
  // 舊一點的 iPhone 看不懂 (?<=…)，一出現整頁的程式都不會動
  assert.doesNotMatch(all, /\(\?<[=!]/);
  assert.ok(LINE > 1.1);
});
