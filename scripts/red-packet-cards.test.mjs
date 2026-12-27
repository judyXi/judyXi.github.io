// 紅包抽抽牌的檢查。規則不用 build 就能測；頁面和檔案要先 npm run build。
// node --test scripts/red-packet-cards.test.mjs（需要 Node 22.18 以上）
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { DECK, POT, SEATS, YOU, act, draw, ending, leftOf, newRound, share, shuffled } from "../app/red-packet-cards/round.ts";
import { NEW_YEAR, PDF, PNG } from "../app/red-packet-cards/info.ts";
import { FULL_VERSIONS } from "../app/red-packet-cards/full-version.ts";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const CARDS = JSON.parse(read("app/red-packet-cards/cards.json"));
const sum = (r) => r.pot + r.piles.reduce((a, b) => a + b, 0);
const orders = (list) => (list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((o) => [x, ...o])));

test("6 張牌的 720 種順序、每一種選擇都玩得完，錢不多不少", () => {
  let games = 0;
  const go = (r) => {
    assert.equal(sum(r), POT);
    assert.ok(r.pot >= 0 && r.piles.every((n) => n >= 0));
    if (r.stage === "end") {
      games++;
      assert.equal(r.pot, 0);
      assert.ok(r.piles.every((n) => n >= 1), `有人拿不到：${r.piles}`);
      return;
    }
    if (r.stage === "share") return go(share(r).round);
    if (r.stage === "draw") return go(draw(r));
    const tries = r.card === "manni2" ? [{ skip: true }, ...[0, 1, 2, 3].filter((p) => p !== r.who).map((partner) => ({ partner }))] : r.card === "manni6" ? [{}, { skip: true }] : [{}];
    for (const t of tries) go(act(r, t).round);
  };
  for (const o of orders(DECK)) go(newRound(o));
  assert.ok(games >= 720 * 8, `${games} 局`);
});

test("第一張就交換、最後一張抽到再抽，都能照規則做完", () => {
  let r = draw(newRound(["nian1", "jia2", "nian4", "manni2", "manni6", "yuzu1"]));
  assert.equal(r.card, "nian1");
  r = act(r).round;
  assert.deepEqual(r.piles, [1, 1, 1, 1]);
  while (r.card !== "yuzu1") r = r.stage === "draw" ? draw(r) : act(r).round;
  const { round, moves } = act(r);
  assert.deepEqual(moves, [{ from: "pot", to: r.who, n: 1 }]);
  assert.ok(["share", "end"].includes(round.stage));
});

test("交換和往左傳，錢跟著對的人走", () => {
  const base = { ...newRound(["jia2"]), stage: "act", pot: 2, piles: [4, 3, 2, 1], who: YOU };
  assert.deepEqual(act({ ...base, card: "nian1" }).round.piles, [3, 4, 2, 1]);
  assert.deepEqual(act({ ...base, card: "nian4" }).round.piles, [1, 4, 3, 2]);
  assert.equal(leftOf(SEATS - 1), 0);
});

test("時機不對時按了沒反應，連點不會多抽多拿", () => {
  const r = newRound([...DECK]);
  assert.equal(act(r).round, r);
  assert.equal(share(r).round, r);
  const d = draw(r);
  assert.equal(draw(d), d);
  assert.equal(act(act(d).round).round.pot, act(d).round.pot);
  assert.deepEqual(shuffled().sort(), [...DECK].sort());
});

test("網頁上的牌跟規則對得上：同樣 6 張，關主名字都有", () => {
  assert.deepEqual(CARDS.cards.map((c) => c.id), DECK);
  assert.deepEqual(Object.keys(CARDS.hosts), ["jia", "nian", "yuzu", "manni"]);
  // 圖上：加碼關棕色虎斑、交換關奶油色、再抽關橘白、吉祥話關白灰長毛
  assert.deepEqual(Object.values(CARDS.hosts).map((h) => `${h.name}・${h.gate}`), ["小加・加碼關", "柚子・交換關", "黏黏・再抽關", "蠻尼・吉祥話關"]);
  // 「黏過來」玩的是黏黏的名字，只能出現在黏黏的牌上
  assert.deepEqual(CARDS.cards.filter((c) => c.say.includes("黏")).map((c) => CARDS.hosts[c.cat].name), ["黏黏"]);
});

test("結果那句話不說錯：有人跟你一樣多，就不說只有你最多", () => {
  const names = ["你", "阿公", "媽媽", "小妹"];
  assert.deepEqual(ending([4, 4, 1, 3], names), ["你和阿公都是 4 份，", "一起最多。宵夜一起請。"]);
  assert.match(ending([5, 3, 2, 2], names).join(""), /你拿到 5 份，全桌最多/);
  assert.match(ending([2, 3, 5, 2], names).join(""), /你和小妹都是 2 份，一起最少/);
  assert.match(ending([3, 3, 3, 3], names).join(""), /大家都拿到 3 份/);
  assert.match(ending([3, 4, 2, 3], names).join(""), /不多不少/);
});

test("家人說的話不碰薪水、身材、催婚", () => {
  assert.doesNotMatch(read("app/red-packet-cards/lines.ts") + JSON.stringify(CARDS), /薪水|年終|瘦|胖|體重|身材|結婚|男朋友|女朋友|生小孩/);
});

test("免費 PDF：一頁、A4、打得開；圖片版也是 A4", () => {
  const pdf = fs.readFileSync(path.join(ROOT, "public", PDF));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  const text = pdf.toString("latin1");
  assert.equal([...text.matchAll(/\/Type\s*\/Page\b(?!s)/g)].length, 1);
  const [, w, h] = text.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/).map(Number);
  assert.ok(Math.abs(w - 595.28) < 1 && Math.abs(h - 841.89) < 1, `${w}×${h}`);
  assert.ok(pdf.length < 1.5e6, `${pdf.length}`);
  const png = fs.readFileSync(path.join(ROOT, "public", PNG));
  assert.ok(Math.abs(png.readUInt32BE(20) / png.readUInt32BE(16) - 297 / 210) < 0.002);
});

test("除夕和初一寫死，星期也對", () => {
  assert.equal(NEW_YEAR.eve.iso, "2027-02-05");
  assert.equal(NEW_YEAR.day1.iso, "2027-02-06");
  const day = (iso) => "日一二三四五六"[new Date(`${iso}T00:00:00Z`).getUTCDay()];
  for (const d of [NEW_YEAR.eve, NEW_YEAR.day1]) {
    const [, m, n] = d.iso.split("-").map(Number);
    assert.equal(d.text, `${m} 月 ${n} 日（${day(d.iso)}）`);
  }
  assert.doesNotMatch(read("app/red-packet-cards/page.tsx") + read("app/red-packet-cards/info.ts"), /ca-chinese|calendar:\s*["']chinese/);
});

test("改了網頁的字，標題字型有跟著重出", () => {
  const dir = "app/red-packet-cards/";
  const have = new Set(read(`${dir}fonts/chars.txt`));
  const text = ["page.tsx", "TryRound.tsx", "Download.tsx", "lines.ts", "round.ts", "info.ts", "cards.json"].map((f) => read(dir + f).replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*/g, "")).join("");
  assert.deepEqual([...new Set(text)].filter((c) => c > " " && !have.has(c)), []);
  const f = fs.readFileSync(path.join(ROOT, `${dir}fonts/chiron-goround-900.woff2`));
  assert.equal(f.subarray(0, 4).toString(), "wOF2");
  assert.ok(f.length < 200_000 && fs.existsSync(path.join(ROOT, `${dir}fonts/OFL.txt`)));
});

const OUT = path.join(ROOT, "out");
const built = fs.existsSync(path.join(OUT, "red-packet-cards.html"));

test("做好的頁面：標題、分享圖、下載連結、日期、來源都在", { skip: !built && "還沒 build" }, () => {
  const html = fs.readFileSync(path.join(OUT, "red-packet-cards.html"), "utf8");
  for (const s of [`href="${PDF}"`, `href="${PNG}"`, 'href="/tools"', NEW_YEAR.eve.text, NEW_YEAR.day1.text, NEW_YEAR.source, ...FULL_VERSIONS.flatMap((v) => [`href="${v.url}"`, v.price]), "玩的人不用出錢", "每人先從中間拿 1 份"]) assert.ok(html.includes(s), s);
  assert.match(html, /og:image" content="https:\/\/judyxi\.github\.io\/images\/red-packet-cards\/share\.png"/);
  assert.doesNotMatch(html, /保證|還沒上架|還沒開賣/);
  for (const f of [PDF, PNG]) assert.ok(fs.existsSync(path.join(OUT, f)), f);
});

test("拿不到完整版：公開的檔案只有免費的 6 張", { skip: !built && "還沒 build" }, () => {
  // 完整版每張牌的牌名都不該出現。這裡用「牌面編號 x/24」和檔案清單來抓，不把完整版的內容寫進測試
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = walk(OUT);
  assert.deepEqual(files.filter((f) => /\.pdf$/i.test(f)).map((f) => path.basename(f)), ["red-packet-cards-free.pdf"]);
  const img = fs.readdirSync(path.join(OUT, "images/red-packet-cards")).filter((f) => f.startsWith("cut-")).map((f) => f.replace(/^cut-|(-bw)?\.webp$/g, ""));
  assert.deepEqual([...new Set(img)].sort(), [...DECK].sort());
  // 解開 PDF 每一段，確定裡面沒有第二頁或附件
  const pdf = fs.readFileSync(path.join(ROOT, "public", PDF));
  let raw = "", at = 0;
  while ((at = pdf.indexOf("stream\n", at)) > 0) {
    const from = at + 7, to = pdf.indexOf("endstream", from);
    try { raw += zlib.inflateSync(pdf.subarray(from, to)).toString("latin1"); } catch { /* 圖片不用解 */ }
    at = to;
  }
  assert.doesNotMatch(raw + pdf.toString("latin1"), /EmbeddedFile|\/Launch|\/JavaScript/);
});
