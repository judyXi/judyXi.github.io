// 「過年刮刮樂戒賭模擬器」的檢查：node --test scripts/scratch-card.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "./scratch-card-ts.mjs";

const { TICKETS, TICKET_IDS, oddsOf, ticketOf } = await load("tickets");
const {
  EMPTY, MAX_SLIPS, bookLeft, byTicket, canFinish, draw, finishBook, lastSlip, legsFor, money, pack, reveal, rowsOf, secureInt, signed, sumUp, take, unpack,
} = await load("ledger");
const { binsOf, crowdOf, perHundred, rangeText, seeded } = await load("crowd");
const { others, shareText, stampOf } = await load("copy");

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const HERE = path.join(ROOT, "app", "scratch-card");

/** 照指定的獎金出票：算出要抽到第幾張，才會中這個獎 */
const rig = (id, prizes) => {
  const t = ticketOf(id);
  const queue = [...prizes];
  return () => {
    const want = queue.shift();
    assert.notEqual(want, undefined, "出票的次數比預期多");
    if (want === 0) return t.tiers.reduce((n, [, c]) => n + c, 0);
    let at = 0;
    for (const [prize, count] of t.tiers) {
      if (prize === want) return at;
      at += count;
    }
    throw new Error(`沒有這個獎 ${want}`);
  };
};
const play = (id, prizes) => {
  const rand = rig(id, prizes);
  return prizes.reduce((g) => reveal(take(g, id, rand)), EMPTY);
};
/** 另一種算法，跟 sumUp 對答案 */
const byHand = (slips) => slips.reduce((n, s) => n + s.prize - ticketOf(s.id).price, 0);

test("獎項表：核算的中獎率跟台彩公告一樣，機率加起來是 1，發行張數剛好是整本的倍數", () => {
  assert.equal(TICKETS.length, 5);
  for (const t of TICKETS) {
    const o = oddsOf(t);
    assert.equal((o.win * 100).toFixed(2), t.officialRate.toFixed(2), t.id);
    assert.ok(Math.abs(o.blank + o.less + o.even + o.more - 1) < 1e-12, t.id);
    assert.equal(t.issued % t.pack, 0, t.id);
    assert.equal(new Set(t.tiers.map(([p]) => p)).size, t.tiers.length, t.id);
    assert.deepEqual([...t.tiers].sort((a, b) => b[0] - a[0]), [...t.tiers], `${t.id} 由大到小`);
  }
});

test("平均拿回：整批全買下來重算一次，跟 oddsOf 一樣，而且沒有一款超過 75%", () => {
  const want = { p100: 62.9956, p200: 65.9946, p500: 68.0009, p1000: 74.0006, p2000: 74.9974 };
  for (const t of TICKETS) {
    const paid = t.tiers.reduce((n, [p, c]) => n + p * c, 0);
    assert.equal(((paid / (t.issued * t.price)) * 100).toFixed(4), want[t.id].toFixed(4));
    assert.ok(Math.abs(oddsOf(t).rate - paid / (t.issued * t.price)) < 1e-12);
    assert.ok(oddsOf(t).rate < 0.75, t.id);
  }
});

test("抽票：每一種獎的張數都剛好等於公告張數，抽走的不放回", () => {
  // 把 0 到發行張數減 1 當成每一張票，量每一種獎的範圍有多寬，寬度要等於公告的張數
  for (const t of TICKETS) {
    let from = 0;
    for (const [prize, count] of t.tiers) {
      assert.equal(draw(t, [], () => from), prize);
      assert.equal(draw(t, [], () => from + count - 1), prize);
      from += count;
    }
    if (from < t.issued) {
      assert.equal(draw(t, [], () => from), 0);
      assert.equal(draw(t, [], () => t.issued - 1), 0);
    }
  }
  const t = ticketOf("p2000");
  const taken = Array.from({ length: 10 }, () => ({ id: "p2000", prize: 20_000_000 }));
  let asked = 0;
  assert.equal(draw(t, taken, (n) => ((asked = n), 0)), 1_000_000, "頭獎 10 張都抽走了，就抽不到了");
  assert.equal(asked, t.issued - 10);
});

test("抽票：真的抽 20 萬張，各獎比例跟公告差不多", () => {
  const rand = seeded(20261223);
  for (const t of TICKETS) {
    const n = 200_000;
    let win = 0, paid = 0;
    for (let i = 0; i < n; i++) {
      const p = draw(t, [], (k) => Math.floor(rand() * k));
      if (p) win++;
      if (p < t.price * 100) paid += p; // 大獎太少見，這裡不比
    }
    const o = oddsOf(t);
    const small = t.tiers.reduce((s, [p, c]) => s + (p < t.price * 100 ? p * c : 0), 0) / t.issued;
    assert.ok(Math.abs(win / n - o.win) < 0.005, `${t.id} 中獎率 ${win / n}`);
    assert.ok(Math.abs(paid / n / small - 1) < 0.03, `${t.id} 平均 ${paid / n} / ${small}`);
  }
});

test("secureInt 在範圍內，而且每個數字都抽得到", () => {
  const seen = new Set(Array.from({ length: 400 }, () => secureInt(7)));
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5, 6]);
});

test("固定結果一：$1,000 刮 5 張全槓龜，花 5,000、拿回 0、輸 5,000", () => {
  const g = play("p1000", [0, 0, 0, 0, 0]);
  assert.deepEqual(sumUp(g), { count: 5, spent: 5000, back: 0, net: -5000, blank: 5, less: 0, even: 0, more: 0 });
  assert.equal(signed(sumUp(g).net), "−$5,000");
  assert.equal(legsFor(sumUp(g).net, 70), 71);
});

test("固定結果二：$200 刮 4 張，一張中 500、一張中 300、兩張沒中，剛好打平", () => {
  const s = sumUp(play("p200", [500, 0, 300, 0]));
  assert.deepEqual(s, { count: 4, spent: 800, back: 800, net: 0, blank: 2, less: 0, even: 0, more: 2 });
  assert.equal(signed(s.net), "$0");
  assert.equal(legsFor(s.net, 70), 0);
});

test("固定結果三：$2,000 刮 3 張，中 5,000、1,000、2,000，照實顯示賺 2,000", () => {
  const s = sumUp(play("p2000", [5000, 1000, 2000]));
  assert.deepEqual(s, { count: 3, spent: 6000, back: 8000, net: 2000, blank: 0, less: 1, even: 1, more: 1 });
  assert.equal(signed(s.net), "+$2,000");
});

test("中了頭獎也照實算", () => {
  const s = sumUp(play("p2000", [20_000_000]));
  assert.equal(s.net, 19_998_000);
  assert.equal(money(s.back), "$20,000,000");
});

test("手上那張：拿起來就花錢，刮開才算拿回，再刮開一次不會多算", () => {
  let g = take(EMPTY, "p2000", rig("p2000", [5000]));
  assert.deepEqual([sumUp(g).spent, sumUp(g).back, sumUp(g).net], [2000, 0, -2000]);
  g = reveal(g);
  assert.deepEqual([sumUp(g).spent, sumUp(g).back, sumUp(g).net], [2000, 5000, 3000]);
  assert.equal(reveal(g), g);
  assert.equal(reveal(reveal(g)).slips.length, 1);
});

test("手上那張還沒刮開，一直按「再刮一張」也不會多買", () => {
  let g = take(EMPTY, "p500");
  for (let i = 0; i < 50; i++) g = take(g, "p500");
  assert.equal(g.slips.length, 1);
});

test("刮到一半按整本：手上這張只算一次，加起來剛好一本", () => {
  for (const id of TICKET_IDS) {
    const { pack: size, price } = ticketOf(id);
    for (const before of [0, 1, 3]) {
      let g = EMPTY;
      for (let i = 0; i < before; i++) g = reveal(take(g, id));
      g = take(g, id); // 刮到一半
      const half = lastSlip(g);
      const done = finishBook(g, id);
      assert.equal(done.slips.length, size, `${id} ${before}`);
      assert.deepEqual(done.slips.slice(0, before + 1), g.slips, "前面的結果不會變");
      assert.equal(done.slips[before], half);
      assert.equal(done.open, true);
      const s = sumUp(done);
      assert.equal(s.spent, size * price);
      assert.equal(s.net, byHand(done.slips));
      assert.equal(s.blank + s.less + s.even + s.more, size, "沒中的也有算到");
      assert.equal(rowsOf(done.slips).at(-1).total, s.net);
      // 收手再按幾次都一樣
      assert.equal(reveal(reveal(done)), done);
    }
  }
});

test("一本刮完再按整本，是新的一本；手上是最後一張時不會偷偷多開一本", () => {
  const { pack: size } = ticketOf("p2000");
  let g = finishBook(EMPTY, "p2000");
  assert.equal(bookLeft(g, "p2000"), size);
  g = finishBook(g, "p2000");
  assert.equal(g.slips.length, size * 2);
  assert.deepEqual([rowsOf(g.slips)[size].book, rowsOf(g.slips)[size].no], [2, 1]);

  let last = EMPTY;
  for (let i = 0; i < size - 1; i++) last = reveal(take(last, "p2000"));
  last = take(last, "p2000");
  assert.equal(bookLeft(last, "p2000"), 0);
  assert.equal(canFinish(last, "p2000"), false);
  assert.equal(finishBook(last, "p2000"), last);
  assert.equal(bookLeft(reveal(last), "p2000"), size);
});

test("換款混著刮：每款各自一本，帳單分款加總等於總額", () => {
  let g = EMPTY;
  for (const id of ["p100", "p2000", "p500", "p2000", "p100"]) g = reveal(take(g, id));
  g = finishBook(take(g, "p1000"), "p1000");
  assert.equal(bookLeft(g, "p100"), 98);
  assert.equal(bookLeft(g, "p2000"), 17);
  const lines = byTicket(g);
  const s = sumUp(g);
  assert.equal(lines.reduce((n, l) => n + l.count, 0), s.count);
  assert.equal(lines.reduce((n, l) => n + l.spent, 0), s.spent);
  assert.equal(lines.reduce((n, l) => n + l.back, 0), s.back);
});

test("一輪有上限，到了就不能再拿，也不會只刮半本", () => {
  let g = EMPTY;
  while (canFinish(g, "p100")) g = finishBook(g, "p100");
  assert.equal(g.slips.length, MAX_SLIPS);
  assert.equal(take(g, "p100"), g);
  assert.equal(finishBook(g, "p2000"), g);
});

test("存起來再讀回來一樣；亂改的、空的、讀不懂的都當作沒有", () => {
  const g = take(reveal(take(EMPTY, "p2000", rig("p2000", [1000]))), "p200", rig("p200", [0]));
  assert.deepEqual(unpack(pack(g)), g);
  for (const bad of [null, "", "x", "{}", '{"v":1,"open":true,"s":[]}', '{"v":1,"open":true,"s":[[9,0]]}', '{"v":1,"open":true,"s":[[4,999]]}', '{"v":1,"open":true,"s":[[2,0]]}', '{"v":1,"open":1,"s":[[4,0]]}', '{"v":1,"open":true,"s":[null]}', '{"v":2,"open":true,"s":[[4,0]]}'])
    assert.equal(unpack(bad), null, String(bad));
});

test("一百個人：人數加起來是 100，平均值等於官方返還，賺錢的永遠是少數", () => {
  assert.deepEqual(perHundred([1, 1, 1]), [34, 33, 33]);
  for (const id of TICKET_IDS) {
    const t = ticketOf(id);
    const c = crowdOf([{ id, count: t.pack }], 7);
    assert.equal(c.lose + c.even + c.win, 100);
    assert.ok(Math.abs(c.mean - (oddsOf(t).back - t.price) * t.pack) < 1e-6);
    assert.ok(c.mean < 0);
    const bins = binsOf(c.nets);
    assert.equal(bins.reduce((n, b) => n + b.people, 0), c.nets.length);
    assert.equal(bins.filter((b) => b.to <= 0 && b.from < 0).reduce((n, b) => n + b.people, 0), c.nets.filter((n) => n < 0).length);
    assert.ok(bins.length <= 30, `${id} ${bins.length}`);
  }
  // 刮得多，也可能因為抽到百萬獎翻正，所以頁面不寫「刮越多越難賺」，只說賺錢的人有幾個
  for (const count of [1, 19, 190, 950]) assert.ok(crowdOf([{ id: "p2000", count }], 3).win < 20, String(count));
  assert.deepEqual(crowdOf([{ id: "p200", count: 7 }], 5), crowdOf([{ id: "p200", count: 7 }], 5), "同一張帳單，圖不會變");
});

test("一百個人：跟直接算的機率比，每一格都差不到 1 個人", () => {
  // 不抽樣，把每一種總額的機率一張一張加上去。只在意輸還是贏，贏的全部併成一格
  const exact = (t, n) => {
    const cost = n * t.price;
    const odds = [...t.tiers, [0, t.issued - t.tiers.reduce((s, [, c]) => s + c, 0)]];
    let sums = new Map([[0, 1]]);
    for (let i = 0; i < n; i++) {
      const next = new Map();
      for (const [a, p] of sums) for (const [prize, c] of odds) {
        const k = Math.min(cost + 100, a + prize);
        next.set(k, (next.get(k) ?? 0) + (p * c) / t.issued);
      }
      sums = next;
    }
    const part = (f) => [...sums].reduce((s, [a, p]) => s + (f(a) ? p * 100 : 0), 0);
    return [part((a) => a < cost), part((a) => a === cost), part((a) => a > cost)];
  };
  for (const t of TICKETS)
    for (const n of [1, 3, 10, t.pack]) {
      const c = crowdOf([{ id: t.id, count: n }]);
      [c.lose, c.even, c.win].forEach((got, i) => assert.ok(Math.abs(got - exact(t, n)[i]) < 1, `${t.id} ${n} 張：${got}`));
    }
});

test("一百個人的圖：自己輸得比誰都多也畫得到，每一條的說明都包含那一條的人", () => {
  for (const id of TICKET_IDS) {
    const { nets } = crowdOf([{ id, count: 1 }]);
    const worst = nets[0] - 5000;
    assert.ok(binsOf(nets, worst)[0].from <= worst);
    const bins = binsOf(nets);
    assert.equal(bins.reduce((n, b) => n + b.people, 0), nets.length);
    for (const [i, b] of bins.entries()) assert.ok(!/不到|\$0/.test(rangeText(b, i === bins.length - 1)), rangeText(b, i === bins.length - 1));
  }
  // $100 沒中就是輸剛好 $100，不能寫成「輸不到 $100」
  assert.equal(rangeText({ from: -100, to: 0, people: 1 }, false), "輸 $100 以內");
  assert.equal(rangeText({ from: 0, to: 500, people: 1 }, false), "賺 $500 以內");
});

test("傳出去的文字一定寫著模擬、不能兌獎；頁面沒有連到買彩券的地方", () => {
  for (const prizes of [[0], [2000], [5000], Array(19).fill(0)]) assert.match(shareText(play("p2000", prizes), 70, 71), /模擬，不能兌獎/);
  const links = fs.readdirSync(HERE).filter((f) => /\.tsx?$/.test(f)).flatMap((f) => fs.readFileSync(path.join(HERE, f), "utf8").match(/https?:\/\/[^"'`\s)]+/g) ?? []);
  assert.ok(links.length);
  for (const l of links) assert.match(l, /^https:\/\/(judyxi\.github\.io|law\.moj\.gov\.tw|www\.taiwanlottery\.com\/(news\/news|restrict_over_betting))\//, l);
});

test("賺錢的時候，傳出去的文字也要說有多少人輸；印章不寫扣款", () => {
  const won = play("p2000", [5000]);
  assert.ok(shareText(won, 70, 71).includes(others(71)));
  assert.equal(others(71), "刮一樣多的 100 個人，大約 71 個輸錢。");
  assert.ok(!shareText(play("p2000", [0]), 70, 71).includes("100 個人"));
  assert.deepEqual([stampOf(3000)[0], stampOf(-3000)[0], stampOf(0)[0]], ["實際入帳 $0", "實際扣款 $0", "實際扣款 $0"]);
});

test("出票的結果跟之前的輸贏無關：沒有「快中了」這種事", () => {
  const src = fs.readFileSync(path.join(HERE, "ledger.ts"), "utf8");
  assert.ok(!/Math\.random/.test(src));
  const t = ticketOf("p2000");
  const cold = Array.from({ length: 200 }, () => ({ id: "p2000", prize: 0 }));
  let n = 0;
  draw(t, cold, (k) => ((n = k), 0));
  assert.equal(n, t.issued - 200);
});

test("標題字型有包到每一個會用到的字；要用的圖和聲音都在，而且不大", async () => {
  const { displayChars } = await import("./scratch-card-font.mjs");
  const have = new Set(fs.readFileSync(path.join(HERE, "fonts", "display.txt"), "utf8"));
  assert.deepEqual([...displayChars()].filter((c) => !have.has(c)), [], "改了標題或票名，要重跑 node scripts/scratch-card-font.mjs");
  assert.ok(fs.statSync(path.join(HERE, "fonts", "display.woff2")).size < 60_000);
  const { say } = await load("copy");
  const arts = new Set();
  for (const t of TICKETS) for (const prize of [0, ...t.tiers.map(([p]) => p)]) for (let n = 0; n < 12; n++) arts.add(say(t.id, t.price, prize, n).art);
  const names = [...arts, "leg", "cat-leg", ...["normal", "happy", "doubt", "relief", "worry"].map((m) => `peek-${m}`)];
  for (const n of new Set(names)) assert.ok(fs.statSync(path.join(ROOT, "public", "images", "scratch-card", `${n}.webp`)).size < 60_000, n);
});
