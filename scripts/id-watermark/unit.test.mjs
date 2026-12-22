// 證件影本用途浮水印：不開瀏覽器的檢查。node --test scripts/id-watermark/unit.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as S from "../../app/id-watermark/scene.ts";
import { findLeftovers, readJpeg, stripJpeg } from "../../app/id-watermark/jpeg.ts";
import { CARD, GPS_BYTES, SECRETS, makeFakeId } from "./fixtures.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = path.join(ROOT, "app", "id-watermark");
const W = (to, purpose, date = "2026-12-23") => ({ to, purpose, date });

test("四個方向的座標換過去再換回來，都是同一點", () => {
  for (const turn of [0, 1, 2, 3])
    for (const [x, y] of [[0, 0], [300, 0], [300, 200], [12.5, 177.25]]) {
      const [X, Y] = S.toOut(x, y, 300, 200, turn);
      assert.deepEqual(S.toPhoto(X, Y, 300, 200, turn), [x, y]);
      const o = S.outSize(300, 200, turn);
      assert.ok(X >= 0 && Y >= 0 && X <= o.w && Y <= o.h, `${turn}`);
    }
});

test("黑框一定完整蓋住拉出來的範圍，邊是整數像素", () => {
  for (const b of [{ x: 10.3, y: 20.7, w: 33.3, h: 9.1 }, { x: 0, y: 0, w: 1, h: 1 }, { x: 99.99, y: 5.01, w: 0.5, h: 300.4 }]) {
    const r = S.boxRect({ kind: "box", id: 1, ...b }, 3);
    assert.ok([r.x, r.y, r.w, r.h].every(Number.isInteger));
    assert.ok(r.x <= b.x - 3 && r.y <= b.y - 3 && r.x + r.w >= b.x + b.w + 3 && r.y + r.h >= b.y + b.h + 3);
  }
});

test("從任何一個角開始拉，框都一樣；拉出照片外會裁掉", () => {
  const want = { x: 10, y: 20, w: 30, h: 40 };
  for (const [a, b, c, d] of [[10, 20, 40, 60], [40, 60, 10, 20], [40, 20, 10, 60], [10, 60, 40, 20]]) assert.deepEqual(S.boxFrom(a, b, c, d, 100, 100), want);
  assert.deepEqual(S.boxFrom(-50, -50, 500, 30, 100, 100), { x: 0, y: 0, w: 100, h: 30 });
});

test("照片大小：一般照片原尺寸，太大才縮，太小才放大", () => {
  assert.deepEqual(S.fitPhoto(3024, 4032), { w: 3024, h: 4032, scale: 1 });
  for (const [w, h] of [[8064, 6048], [12000, 900], [5000, 5000], [4096, 4096]]) {
    const f = S.fitPhoto(w, h);
    assert.ok(f.w * f.h <= 16777216 && Math.max(f.w, f.h) <= 4096 && f.scale < 1, `${w}×${h} → ${f.w}×${f.h}`);
  }
  assert.equal(Math.max(...Object.values(S.fitPhoto(300, 190)).slice(0, 2)), 1200);
});

test("用途文字：正常、少填、只打空白、看不見的字", () => {
  assert.equal(S.stampText(W("王房東", "租屋簽約")), "僅供 王房東 租屋簽約使用 2026/12/23");
  assert.equal(S.stampText(W(" 王房東\n", "租屋使用")), "僅供 王房東 租屋使用 2026/12/23");
  assert.equal(S.stampText(W("", "")), "僅供 （交給誰） （做什麼）使用 2026/12/23");
  for (const blank of ["", "   ", "\u3000\u3000", "\u200b\u200b", "\u3164", "\ufe0f", "\n\t"]) assert.equal(S.findMissing(W(blank, "租屋"))?.field, "to", JSON.stringify(blank));
  assert.equal(S.findMissing(W("王房東", " "))?.field, "purpose");
  assert.equal(S.findMissing(W("王房東", "租屋", ""))?.field, "date");
  assert.equal(S.findMissing(W("王房東", "租屋", "0002-01-01"))?.field, "date");
  assert.equal(S.findMissing(W("王房東", "租屋")), null);
  assert.ok(!S.stampText(W("a\u202Egnp", "x")).includes("\u202E"), "改變文字方向的符號要拿掉");
});

test("表情符號算一個字，不會切成兩半；超過 30 個字會說", () => {
  const family = "👨‍👩‍👧";
  assert.equal(S.chars(family + "🐱").length, 2);
  assert.equal(S.findMissing(W(family.repeat(30), "租屋")), null);
  assert.match(S.findMissing(W(family.repeat(31), "租屋")).why, /31/);
  const text = S.stampText(W(family.repeat(5000), "字".repeat(9999)));
  assert.ok(!text.includes("\ufffd") && text.length < 700);
});

test("換行：每一行都放得下，字一個都沒少", () => {
  const measure = (s) => S.chars(s).reduce((n, c) => n + (/[ -~]/.test(c) ? 0.55 : 1), 0);
  for (const parts of [S.stampParts(W("王房東", "租屋簽約")), S.stampParts(W("超".repeat(30), "長".repeat(30))), S.stampParts(W("A".repeat(30), "🐱".repeat(30)))])
    for (const max of [8, 12, 20, 60]) {
      const lines = S.wrapParts(parts, max, measure);
      assert.ok(lines.every((l) => measure(l) <= max), `${max} ${lines}`);
      assert.equal(lines.join("").replace(/ /g, ""), parts.join("").replace(/ /g, ""));
    }
});

test("字會鋪到四個角，直的橫的細長的都一樣", () => {
  const rad = (S.ANGLE * Math.PI) / 180;
  for (const [w, h] of [[3024, 4032], [4032, 3024], [4096, 300], [300, 4096], [1200, 1200]])
    for (const size of ["s", "m", "l"]) {
      const l = S.layoutStamp(w, h, S.stampParts(W("王房東", "租屋簽約")), size, (px) => (s) => s.length * px * 0.8);
      for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h], [w / 2, h / 2]]) {
        // 轉回文字自己的方向，看最近的一塊有多遠
        const dx = x - w / 2, dy = y - h / 2;
        const u = dx * Math.cos(rad) + dy * Math.sin(rad), v = -dx * Math.sin(rad) + dy * Math.cos(rad);
        assert.ok(l.at.some(([a, b]) => Math.abs(a - u) <= l.stepX / 2 + 1 && Math.abs(b - v) <= l.stepY / 2 + 1), `${w}×${h} ${size} 角落 ${x},${y} 沒有字`);
      }
      assert.ok(l.at.length < 3000, `${w}×${h} 重複太多次 ${l.at.length}`);
    }
});

test("抽查點落在黑框裡，四邊都有", () => {
  const box = { kind: "box", id: 1, x: 100, y: 200, w: 400, h: 60 };
  const pts = S.probePoints({ w: 1000, h: 800, turn: 1, marks: [box], words: W("a", "b"), look: S.DEFAULT_LOOK }, 5).map(([X, Y]) => S.toPhoto(X, Y, 1000, 800, 1));
  assert.ok(pts.every(([x, y]) => x >= 100 && x <= 500 && y >= 200 && y <= 260));
  assert.ok(pts.some(([x]) => x <= 106) && pts.some(([x]) => x >= 494) && pts.some(([, y]) => y <= 206) && pts.some(([, y]) => y >= 254));
});

test("假照片真的帶了拍攝資訊、定位和縮圖（不然後面的檢查沒意義）", async () => {
  const jpg = await makeFakeId();
  const m = await sharp(jpg).metadata();
  assert.equal(m.orientation, 6);
  assert.deepEqual([m.width, m.height], [CARD.h, CARD.w]);
  assert.ok(m.exif && m.xmp);
  for (const s of [...SECRETS.map((x) => Buffer.from(x)), ...GPS_BYTES]) assert.ok(jpg.includes(s), String(s));
  assert.ok(findLeftovers(jpg).length >= 5);
});

test("清檔：附加資料全部拿掉，畫面一個像素都沒變", async () => {
  const jpg = await makeFakeId();
  const out = Buffer.from(stripJpeg(new Uint8Array(jpg)));
  assert.deepEqual(findLeftovers(new Uint8Array(out)), []);
  for (const s of [...SECRETS.map((x) => Buffer.from(x)), ...GPS_BYTES]) assert.ok(!out.includes(s), String(s));
  assert.equal((await sharp(out).metadata()).exif, undefined);
  const a = await sharp(jpg).raw().toBuffer();
  const b = await sharp(out).raw().toBuffer();
  assert.ok(a.equals(b));
  // 漸進式的 JPEG 也要能處理
  const prog = await sharp(jpg).jpeg({ progressive: true }).toBuffer();
  assert.deepEqual(findLeftovers(stripJpeg(new Uint8Array(prog))), []);
  assert.throws(() => readJpeg(new Uint8Array([1, 2, 3])));
  assert.throws(() => readJpeg(new Uint8Array(jpg.subarray(0, 5000))));
});

test("這頁的程式沒有任何連網或存資料的寫法", () => {
  const files = fs.readdirSync(APP).filter((f) => /\.tsx?$/.test(f));
  const banned = /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\.cookie|serviceWorker|\bcaches\b|import\(/;
  for (const f of files) {
    const code = fs.readFileSync(path.join(APP, f), "utf8");
    assert.ok(!banned.test(code), `${f}：${banned.exec(code)?.[0]}`);
  }
});

test("公開文字：不承諾效力", () => {
  const all = fs.readdirSync(APP).filter((f) => /\.tsx?$/.test(f)).map((f) => fs.readFileSync(path.join(APP, f), "utf8")).join("\n");
  for (const bad of ["他用無效", "防盜", "具有法律效力", "絕對安全", "OOO", "XXX", "火柴人"]) assert.ok(!all.includes(bad), bad);
  assert.match(all, /不能保證/);
  assert.match(all, /先問對方/);
});

// 不能公開的字放在專案外的文字檔，一行一個，用環境變數 PRIVATE_WORDS 指過去；沒有檔案就略過
const wordFile = process.env.PRIVATE_WORDS;
test("這個工具的檔案都沒有不能公開的字", { skip: !(wordFile && fs.existsSync(wordFile)) && "沒有給 PRIVATE_WORDS" }, () => {
  const words = fs.readFileSync(wordFile, "utf8").split(/\r?\n/).map((w) => w.trim().toLowerCase()).filter(Boolean);
  assert.ok(words.length, "檔案是空的");
  const files = ["app/id-watermark", "scripts/id-watermark", "public/images/id-watermark"].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).map((f) => `${d}/${f}`));
  assert.ok(files.includes("app/id-watermark/scene.ts") && files.includes("scripts/id-watermark/unit.test.mjs"));
  for (const f of files) {
    const text = (f + fs.readFileSync(path.join(ROOT, f), "utf8")).toLowerCase();
    assert.ok(!words.some((w) => text.includes(w)), f);
  }
});

test("分享縮圖在，尺寸正確", async () => {
  const f = path.join(ROOT, "public", "images", "id-watermark", "share.png");
  const { width, height } = await sharp(f).metadata();
  assert.deepEqual([width, height], [1200, 630]);
  assert.ok(fs.statSync(f).size < 500_000);
});

test("裁掉四邊、再塗白一塊之後，給誰、用途、日期都還各看得到一次以上", () => {
  const measureAt = (px) => (s) => S.chars(s).reduce((n, c) => n + (c.codePointAt(0) > 0x2e80 ? 1 : 0.56), 0) * px;
  const texts = [["王房東", "租屋簽約"], ["中華電信門市 台北館前店", "申辦門號及市話移轉"], ["甲".repeat(30), "乙".repeat(30)], ["A".repeat(30), "🐱".repeat(30)]];
  for (const [w, h] of [[1600, 1000], [3024, 4032], [4096, 3072], [1200, 760], [4000, 300], [300, 4000]])
    for (const [to, purpose] of texts) {
      const parts = S.stampParts(W(to, purpose));
      const px = {};
      for (const size of ["s", "m", "l"]) {
        const l = S.layoutStamp(w, h, parts, size, measureAt);
        const n = S.survivors(w, h, l, parts, measureAt(l.px));
        const which = `${w}×${h} ${to.slice(0, 6)} ${size} ${JSON.stringify(n)}`;
        assert.ok(n.cut >= 1 && n.hole >= 1, which);
        if (size !== "l") assert.ok(n.hard >= 1, which);
        px[size] = l.px;
      }
      assert.ok(px.s <= px.m && px.m <= px.l, `小中大要照順序 ${JSON.stringify(px)}`);
      assert.ok(px.m >= Math.min(w, h) * 0.02);
    }
});

test("「僅供」「使用」自己打了也只印一次；只打這兩個詞算沒填", () => {
  assert.equal(S.stampText(W("僅供 王房東", "僅供租屋簽約使用")), "僅供 王房東 租屋簽約使用 2026/12/23");
  for (const bad of ["使用", "僅供", "僅供使用", " 僅供 使用 "]) assert.equal(S.findMissing(W("甲", bad))?.field, "purpose", bad);
  assert.equal(S.findMissing(W("僅供", "租屋"))?.field, "to");
  assert.equal(S.findMissing(W("使用者中心", "使用權證明")), null);
});
