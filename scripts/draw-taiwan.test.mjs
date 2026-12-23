// 「憑記憶畫台灣」的檢查：node --test scripts/draw-taiwan.test.mjs
import "./mini-game/ts.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { charsFirst, charsUsed } from "./mini-game/font.mjs";
import { DRAWN, into, seeded, shaky } from "./draw-taiwan-shapes.mjs";

const G = await import("../app/draw-taiwan/game.ts");
const L = await import("../app/draw-taiwan/lines.ts");
const M = await import("../app/draw-taiwan/map-data.ts");
const S = await import("../app/draw-taiwan/shape.ts");
const A = await import("../app/draw-taiwan/art.ts");
const { wrap } = await import("../app/draw-taiwan/card.ts");
const { layLabels, labelBox, hits, camFor, nearBox, wideBox, placed } = await import("../app/draw-taiwan/scene.ts");
const { SOUNDS } = await import("../app/draw-taiwan/sound/draw-taiwan.ts");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUB = path.join(ROOT, "public");

const draw = (stroke, guess = null) => G.judge({ ring: G.pack(stroke).ring, guess });
const km2 = (rings) => S.cut(rings, 20).area * G.KM ** 2;

// ── 地圖 ────────────────────────────────────────────
test("地圖：19 個縣市拼起來剛好是本島，面積跟公告的差不到一成", () => {
  assert.equal(M.COUNTY_SHAPES.length, 19);
  const sum = M.COUNTY_SHAPES.reduce((n, c) => n + km2(c.r), 0);
  assert.ok(Math.abs(sum - km2([M.COAST])) < 60, "縣市加起來跟海岸線圍的不一樣");
  // 內政部公告的土地面積（平方公里），挑沒有離島、海邊也沒有大片潮間帶的
  const known = { 台北: 271.8, 基隆: 132.8, 新北: 2052.6, 桃園: 1221, 新竹縣: 1427.5, 苗栗: 1820.3, 台中: 2214.9, 南投: 4106.4, 嘉義市: 60, 花蓮: 4628.6 };
  for (const [n, want] of Object.entries(known)) {
    const got = km2(M.COUNTY_SHAPES.find((c) => c.n === n).r);
    assert.ok(Math.abs(got - want) / want < 0.1, `${n} 算出來 ${got.toFixed(0)}，公告 ${want}`);
  }
});

test("地圖：縣市由北到南，離島七組都在，位置沒有放錯邊", () => {
  const y = M.COUNTY_SHAPES.map((c) => S.massOf(S.cut(c.r.slice(0, 1), 40)).y);
  assert.ok(y[0] < y[18] && Math.max(...y.slice(0, 4)) < Math.min(...y.slice(-4)));
  assert.deepEqual(M.ISLAND_SHAPES.map((s) => s.n), G.ISLANDS.map((s) => s.n));
  const real = S.boxOf(M.COAST);
  const at = Object.fromEntries(G.ISLANDS.map((s, i) => [s.n, G.islandAt[i]]));
  for (const n of ["澎湖", "金門", "馬祖"]) assert.ok(at[n].x < real.x0 + 1000, `${n}應該在西邊`);
  for (const n of ["綠島", "蘭嶼", "龜山島"]) assert.ok(at[n].x > 2500, `${n}應該在東邊`);
  assert.ok(at.馬祖.y < real.y0 && at.蘭嶼.y > at.綠島.y && at.小琉球.y > 9500);
});

// ── 分數 ────────────────────────────────────────────
test("描真的台灣快要滿分，沒有縣市掉到海裡", () => {
  const r = draw(DRAWN.taiwan);
  assert.ok(r.score >= 98 && r.score < 100, String(r.score));
  assert.equal(r.shape, "taiwan");
  assert.deepEqual(G.wetOf(r), []);
  assert.ok(r.off < 1.5);
});

test("越歪分數越低", () => {
  const mean = (size) => [1, 2, 3, 4, 5, 6, 7, 8].reduce((n, s) => n + draw(shaky(size, s)).score, 0) / 8;
  const list = [0, 12, 25, 45, 80].map(mean);
  for (let i = 1; i < list.length; i++) assert.ok(list[i] < list[i - 1] - 3, list.map((v) => v.toFixed(1)).join(" "));
  assert.ok(list[1] > 88 && list[4] < 60);
});

test("有心畫的六七十分，隨便畫一個圓三十分以下，左右畫反也很低", () => {
  const leaf = draw(DRAWN.sweetpotato).score;
  assert.ok(leaf > 65 && leaf < 80, String(leaf));
  for (const k of ["ball", "lying", "flip", "zongzi", "tempura"]) assert.ok(draw(DRAWN[k]).score < 32, `${k} ${draw(DRAWN[k]).score}`);
});

/** 整張圖轉幾度，正的是順時針 */
const turned = (r, deg) => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return r.map((v, i) => (i % 2 ? r[i - 1] * s + v * c : v * c - r[i + 1] * s));
};
/** 在台灣的長寬裡亂塗，或是來回塗滿 */
const scrawl = (n, seed) => {
  const rand = seeded(seed);
  return Array.from({ length: n }, () => [90 + rand() * 200, 100 + rand() * 390]).flat();
};
const zigzag = () => Array.from({ length: 60 }, (_, i) => [i % 2 ? 260 - i : 200 - i, 90 + i * 6.5]).flat();

test("亂塗贏不了認真畫的人：亂塗都在 15 分以下，還會說為什麼", () => {
  const list = [scrawl(60, 1), scrawl(60, 2), scrawl(200, 3), scrawl(400, 4), zigzag(), DRAWN.yarn].map((s) => draw(s));
  for (const r of list) {
    assert.ok(r.score < 15, `亂塗拿到 ${r.score}`);
    assert.equal(r.shape, "yarn");
    assert.match(L.whyLine(r.tilt, r.messy), /線疊來疊去/);
  }
});

test("形狀對、只是整座島歪了：分數扣一點，不會比橢圓和方塊低，也不會說他畫反", () => {
  const at = Object.fromEntries([0, -20, -10, 10, 20, 30, 45].map((a) => [a, draw(turned(DRAWN.taiwan, a))]));
  assert.ok(at[0].score > at[10].score && at[10].score > at[20].score && at[20].score > at[30].score && at[30].score > at[45].score, JSON.stringify(Object.values(at).map((r) => r.score)));
  for (const a of [-20, 20]) {
    assert.ok(at[a].score > 60 && at[a].score < 75, `歪 ${a} 度 ${at[a].score}`);
    assert.notEqual(at[a].shape, "flip", `歪 ${a} 度`);
    assert.ok(Math.abs(at[a].tilt - 20) <= 3, `說歪了 ${at[a].tilt} 度`);
    assert.match(L.whyLine(at[a].tilt, at[a].messy), /^整座島歪了 \d+ 度/);
  }
  const box = [100, 100, 200, 100, 200, 300, 100, 300];
  assert.ok(at[20].score > draw(box).score + 15 && at[-20].score > draw(DRAWN.roast).score + 15);
  assert.equal(L.whyLine(draw(DRAWN.taiwan).tilt, false), "", "沒歪就不用說");
});

test("手抖不算亂塗：抖得很厲害也不會變毛線球", () => {
  for (let s = 1; s < 9; s++) {
    const r = draw(shaky(45, s));
    assert.ok(!r.messy && r.shape !== "yarn", `第 ${s} 張：${r.shape} ${r.score}`);
  }
  // 憑印象畫，線條一直小小地抖，會有幾個地方自己打結
  const memory = [62, 5, 74, 8, 80, 14, 74, 22, 73, 32, 70, 45, 66, 58, 60, 70, 54, 80, 52, 93, 46, 90, 44, 80, 34, 70, 27, 60, 26, 48, 31, 36, 38, 25, 47, 13, 55, 7];
  for (let s = 1; s < 9; s++) {
    const rand = seeded(s);
    const r = draw(S.along(memory.map((v, i) => v * (i % 2 ? 3.3 : 2.3)), 152).map((v) => v + (rand() - 0.5) * 14));
    assert.ok(!r.messy && r.shape !== "yarn" && r.score > 65, `小抖第 ${s} 張：${r.shape} ${r.score}`);
  }
});

test("圓形、方形、躺平的都不會高分，也不會排得很奇怪", () => {
  const [leaf, roast, ball, lying] = ["sweetpotato", "roast", "ball", "lying"].map((k) => draw(DRAWN[k]).score);
  assert.ok(leaf > roast + 15 && roast > ball + 8 && ball > lying + 5, [leaf, roast, ball, lying].join(" "));
});

test("同一張畫，畫大畫小、畫在哪裡、從哪裡下筆，分數都差不多", () => {
  const base = shaky(30, 3);
  const want = draw(base).score;
  for (const [x, y, w] of [[10, 100, 150], [0, 0, 900], [300, 40, 260]]) {
    const got = draw(into(base, x, y, w, w * 2).flat()).score;
    assert.ok(Math.abs(got - want) < 1.6, `${got} 和 ${want}`);
  }
  for (const from of [40, 130, 222]) assert.ok(Math.abs(draw([...base.slice(from), ...base.slice(0, from)]).score - want) < 1.6);
  const back = [];
  for (let i = base.length - 2; i >= 0; i -= 2) back.push(base[i], base[i + 1]);
  assert.ok(Math.abs(draw(back).score - want) < 1.6, "反過來畫");
});

test("15 種形狀都畫得出來，每一種都有名字、句子和圖", () => {
  assert.equal(new Set(G.SHAPE_IDS).size, 15);
  assert.deepEqual(Object.keys(DRAWN).sort(), [...G.SHAPE_IDS].sort());
  for (const id of G.SHAPE_IDS) {
    const r = draw(DRAWN[id]);
    assert.equal(r.shape, id, `${id} 被認成 ${r.shape}（${r.score} 分）${JSON.stringify(G.lookOf(G.pack(DRAWN[id]).ring))}`);
    assert.ok(L.SHAPES[id].name && L.SHAPES[id].one && (L.SHAPES[id].line || id === "flip"));
    assert.ok(fs.existsSync(path.join(PUB, A.shapeSrc(id))), id);
  }
  assert.equal(draw(DRAWN.flip).flip, "mirror");
  assert.equal(draw(DRAWN.taiwan.map((v, i) => (i % 2 ? -v : v))).flip, "over");
});

test("亂畫一百五十種：不會當掉，畫得出來的都傳得出去，朋友看到同一個分數", () => {
  const rand = seeded(77);
  let ok = 0;
  for (let n = 0; n < 150; n++) {
    const size = 60 + rand() * 500;
    let [x, y, a] = [rand() * size, rand() * size, rand() * 7];
    const s = [];
    for (let i = 0, m = 8 + rand() * 160; i < m; i++) {
      a += (rand() - 0.5) * (n % 3 ? 1.2 : 4);
      x = Math.max(0, Math.min(size, x + Math.cos(a) * size * 0.06));
      y = Math.max(0, Math.min(size * 1.6, y + Math.sin(a) * size * 0.06));
      s.push(x, y);
    }
    const isle = G.toIsland(s, 390);
    if (!isle) continue;
    ok++;
    const d = { ring: isle.ring, guess: n % 2 ? G.clampGuess({ island: n % 7, x: (rand() - 0.5) * 30000, y: rand() * 20000 }) : null };
    const code = G.encode(d);
    assert.ok(code.length <= 270, `${code.length} 個字`);
    const back = G.decode(code);
    assert.ok(back, `自己做的代碼讀不回來：${code}`);
    assert.equal(G.encode(back), code);
    const [r, f] = [G.judge(d), G.judge(back)];
    assert.equal(r.score, f.score);
    assert.ok(r.score >= 0 && r.score < 100 && Number.isFinite(r.off) && r.counties.every((c) => c.dry >= 0 && c.dry <= 1), JSON.stringify(r));
  }
  assert.ok(ok > 60, `只有 ${ok} 種夠大`);
});

test("在螢幕上一直亂塗：不會卡住，畫得出來就算得出分數", () => {
  const rand = seeded(5);
  for (const m of [60, 200, 600, 3000]) {
    const s = Array.from({ length: m }, () => [rand() * 390, rand() * 600]).flat();
    const t = performance.now();
    const isle = G.toIsland(s, 390);
    if (isle) {
      const r = G.judge({ ring: isle.ring, guess: null });
      assert.ok(r.score < 60);
      assert.ok(G.encode({ ring: isle.ring, guess: null }).length <= 270);
      assert.equal(r.shape, "yarn", `${m} 點`);
    }
    assert.ok(performance.now() - t < 1500, `${m} 點花了 ${(performance.now() - t).toFixed(0)} 毫秒`);
  }
});

test("剛畫完的和從網址讀回來的是同一張，島要擺在同一個地方", () => {
  for (const id of ["sweetpotato", "ball", "flip", "lying"]) {
    const ring = G.pack(DRAWN[id]).ring;
    const back = G.decode(G.encode({ ring, guess: null })).ring;
    // 兩個都算過，後算的不能拿到先算的位置
    const [a, b] = [ring, back].map((r) => S.boxOf(placed(r, G.judge({ ring: r, guess: null }))));
    for (const k of ["x0", "y0", "x1", "y1"]) assert.ok(Math.abs(a[k] - b[k]) < 60, `${id} 差了 ${Math.round(Math.abs(a[k] - b[k]) * G.KM)} 公里`);
  }
});

test("朋友打開網址重新算一次，分數和稱號要跟玩家看到的一模一樣", () => {
  const list = [...Object.values(DRAWN), ...Array.from({ length: 30 }, (_, i) => shaky(10 + i * 3, i + 1))].map((s) => G.pack(s).ring);
  const mine = list.map((ring) => G.judge({ ring, guess: null }));
  // 算過的會記著，塞別的進去把它擠掉，才是朋友那邊從頭算的樣子
  for (let i = 0; i < 45; i++) draw(shaky(20 + i, 500 + i));
  list.forEach((ring, i) => {
    const friend = G.judge(G.decode(G.encode({ ring, guess: null })));
    // 擺的位置跟起點有關，本來就不一樣，另外一條測試在看
    assert.deepEqual({ ...friend, place: null }, { ...mine[i], place: null }, `第 ${i} 張`);
  });
});

test("太小、只有一條線、點一下，都請他重畫", () => {
  const at = (r, w, h) => into(r, 50, 50, w, h).flat();
  assert.ok(G.bigEnough(at(DRAWN.sweetpotato, 200, 300), 390));
  assert.ok(!G.bigEnough(at(DRAWN.sweetpotato, 60, 90), 390));
  assert.ok(!G.bigEnough([], 390));
  assert.ok(!G.bigEnough([100, 100], 390));
  assert.ok(!G.bigEnough(Array.from({ length: 60 }, (_, i) => [50 + i * 4, 60 + i * 5]).flat(), 390), "直線");
  assert.ok(!G.bigEnough([...Array.from({ length: 60 }, (_, i) => [50, 60 + i * 5]), ...Array.from({ length: 60 }, (_, i) => [51, 355 - i * 5])].flat(), 390), "來回一條線");
});

test("亂改的網址不收", () => {
  const good = G.encode({ ring: G.pack(DRAWN.sweetpotato).ring, guess: { island: 2, x: -400, y: 860 } });
  assert.ok(G.decode(good));
  for (const bad of [null, "", "1", "1-", "4" + good.slice(1), "0" + good.slice(1), good + "A", good.slice(0, -1), good.slice(0, 20), "1-" + "WW".repeat(8), "1-" + "zz".repeat(200), "1-<script>", "18" + good.slice(2), "1-" + "0W".repeat(12), "%E0%A4%A"]) {
    assert.equal(G.decode(bad), null, String(bad).slice(0, 40));
  }
  // 貼網址的時候後面黏到標點或空白，還是要打得開
  for (const tail of [" ", "。", "，", "！」", "\n", "）看看"]) assert.deepEqual(G.decode(good + tail), G.decode(good), JSON.stringify(tail));
});

test("網址少了幾個字、錯了一個字，都不會冒出一張朋友沒畫過的圖", () => {
  for (const [shape, guess] of [["ball", null], ["taiwan", { island: 4, x: 5000, y: 11140 }]]) {
    const good = G.encode({ ring: G.pack(DRAWN[shape]).ring, guess });
    for (let n = 0; n < good.length; n++) {
      assert.equal(G.decode(good.slice(0, n)), null, `${shape} 只剩前 ${n} 個字`);
      const other = good[n] === "a" ? "b" : "a";
      assert.equal(G.decode(good.slice(0, n) + other + good.slice(n + 1)), null, `${shape} 第 ${n} 個字錯了`);
    }
  }
});

// ── 離島 ────────────────────────────────────────────
test("離島：點在島上是 0 公里，距離跟真的差不多", () => {
  G.ISLANDS.forEach((s, i) => assert.ok(G.kmTo(i, G.islandAt[i].x, G.islandAt[i].y) < 2, s.n));
  const between = (a, b) => S.dist(G.islandAt[a].x, G.islandAt[a].y, G.islandAt[b].x, G.islandAt[b].y) * G.KM;
  // 綠島到蘭嶼大約 70 公里，金門到馬公大約 150 公里（中心到中心）
  assert.ok(Math.abs(between(3, 4) - 70) < 8, `綠島到蘭嶼 ${between(3, 4)}`);
  assert.ok(Math.abs(between(1, 0) - 150) < 20, `金門到澎湖 ${between(1, 0)}`);
});

test("離島：七個都點得中，點在正中間、傳給朋友之後還是 0 公里", () => {
  const ring = G.pack(DRAWN.sweetpotato).ring;
  G.ISLANDS.forEach((s, i) => {
    const guess = G.clampGuess({ island: i, ...G.islandAt[i] });
    const r = G.judge(G.decode(G.encode({ ring, guess })));
    assert.ok(r.guess.km <= 1, `${s.n}點在正中間卻差 ${r.guess.km} 公里`);
  });
});

test("離島：很寬的電腦螢幕，點到最邊邊也記得住", () => {
  const ring = G.pack(DRAWN.sweetpotato).ring;
  const r = { x: 360, y: 12, w: 1920 - 380, h: 1056 };
  const cam = camFor(wideBox(placed(ring, G.judge({ ring, guess: null }))), r);
  for (const [px, py] of [[0, 0], [1920, 0], [0, 1080], [1920, 1080], [960, 540]]) {
    const at = { x: (px - cam.x) / cam.k, y: (py - cam.y) / cam.k };
    const g = G.clampGuess({ island: 0, ...at });
    assert.ok(S.dist(g.x, g.y, at.x, at.y) * G.KM < 1, `螢幕上的 ${px},${py} 被記成別的地方`);
    assert.deepEqual(G.decode(G.encode({ ring, guess: g })).guess, g);
  }
});

test("離島：先問沒找到的，不會連續問同一個", () => {
  for (let k = 0; k < 20; k++) {
    assert.equal(G.nextIsland([0, 1, 2, 3, 4, 5], null, k / 20), 6);
    assert.notEqual(G.nextIsland([0, 1, 2, 3, 4, 5, 6], 3, k / 20), 3);
    assert.notEqual(G.nextIsland([], 0, k / 20), 0);
  }
  assert.equal(G.nextIsland([0, 1, 2, 3, 4, 5], 6, 0.999), 5, "剩最後一個而且剛問過，就先問別的");
  assert.equal(new Set(Array.from({ length: 70 }, (_, k) => G.nextIsland([], null, k / 70))).size, 7);
});

// ── 句子 ────────────────────────────────────────────
const NAMES = [...M.COUNTY_SHAPES.map((c) => c.n)];
const SAID = [
  ...Object.values(L.SHAPES).flatMap((s) => [s.name, s.one, s.line]), ...Object.values(L.FLIPPED), ...L.TOO_SMALL, ...Object.values(L.CAT),
  ...[99, 85, 70, 50, 30, 5].map(L.verdict), ...Array.from({ length: 20 }, (_, n) => L.wetLine(NAMES.slice(0, n))),
  ...[0, 4, 25, 80, 300].map((k) => L.islandLine("小琉球", k)), ...[0, 0.05, 0.3, 0.6, 0.9, 1].map((d) => L.homeLine("花蓮", d)), ...L.ISLAND_HOMES.map((n) => L.homeLine(n, null)),
  L.whyLine(20, false), L.whyLine(0, true), L.landLine(9000, 9000), L.landLine(100, 9000), L.landLine(10, 10),
].filter(Boolean);
test("好笑的是畫圖的人：不說哪裡淹了、沉了、被毀了，用平常寫的「台」", () => {
  for (const s of SAID) assert.doesNotMatch(s, /淹|沉|沈|死|災|毀|消失|滅|炸|臺|笨|醜|undefined|NaN/, s);
});
test("問的是你家有沒有畫到，不問你家還在不在：不能讓人想到災害", () => {
  for (const f of ["Result.tsx", "Play.tsx", "DrawTaiwan.tsx", "lines.ts", "card.ts", "page.tsx"]) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "app/draw-taiwan", f), "utf8"), /家還在/, f);
  }
});
test("句子放得進泡泡，沒有兩句一樣的", () => {
  for (const s of SAID) assert.ok([...s].length <= 34, s);
  const lines = Object.values(L.SHAPES).map((s) => s.line).filter(Boolean);
  assert.equal(new Set(lines).size, lines.length);
  assert.match(L.wetLine(NAMES.slice(0, 1)), /只有/);
  assert.match(L.homeLine("屏東", 0), /不是屏東的錯/);
});
test("換行：標點不掉到行首，一個字都不少", () => {
  const width = (s) => [...s].length * 44;
  for (const s of SAID) {
    const lines = wrap(s, 620, width);
    assert.equal(lines.join("").replace(/\s/g, ""), s.replace(/\s/g, ""));
    for (const l of lines) assert.doesNotMatch(l, /^[，。、！？：…」]/, s);
    assert.ok(lines.length <= 3, s);
  }
});

test("掉進海裡的名字不會疊在一起，也不會跑出畫面", () => {
  const r = { x: 10, y: 90, w: 370, h: 420 };
  for (const id of ["ball", "lying", "tempura", "flip", "zongzi"]) {
    const ring = G.pack(DRAWN[id]).ring;
    const rep = G.judge({ ring, guess: null });
    const mine = placed(ring, rep);
    const wet = rep.counties.flatMap((c, i) => (c.dry < 0.5 ? [i] : []));
    const labels = layLabels(wet, camFor(nearBox(mine), r), mine, 15, r);
    assert.equal(labels.length, wet.length);
    for (const side of ["left", "right"]) {
      const ys = labels.filter((l) => l.side === side).map((l) => l.ty).sort((a, b) => a - b);
      ys.forEach((v, i) => i && assert.ok(v - ys[i - 1] > 15, `${id} ${side} 兩個名字只隔 ${v - ys[i - 1]}`));
    }
    for (const l of labels) {
      const w = 15 * M.COUNTY_SHAPES[l.i].n.length;
      const [a, b] = l.side === "left" ? [l.tx - w, l.tx] : [l.tx, l.tx + w];
      assert.ok(a >= r.x - 1 && b <= r.x + r.w + 1 && l.ty > r.y && l.ty < r.y + r.h, `${id} ${M.COUNTY_SHAPES[l.i].n}`);
    }
  }
});

test("掉進海裡的名字會讓開不能蓋的東西", () => {
  const r = { x: 30, y: 420, w: 1020, h: 820 };
  for (const id of G.SHAPE_IDS) {
    const ring = G.pack(DRAWN[id]).ring;
    const rep = G.judge({ ring, guess: null });
    const mine = placed(ring, rep);
    const cam = camFor(nearBox(mine), { x: 170, y: 400, w: 870, h: 830 });
    const wet = rep.counties.flatMap((c, i) => (c.dry < 0.5 ? [i] : [])).slice(0, 8);
    // 沒讓之前名字在哪裡，就故意在那裡放一個東西
    const before = layLabels(wet, cam, mine, 40, r);
    if (!before.length) continue;
    const b = labelBox(before[0], 40);
    const keep = [{ x: b.x + 10, y: b.y + 5, w: 50, h: 30 }];
    assert.ok(hits(b, keep[0]));
    const after = layLabels(wet, cam, mine, 40, r, keep);
    assert.equal(after.length, wet.length);
    for (const l of after) {
      const q = labelBox(l, 40);
      assert.ok(!hits(q, keep[0]), `${id} ${M.COUNTY_SHAPES[l.i].n} 還是蓋到`);
      assert.ok(q.x >= r.x - 1 && q.x + q.w <= r.x + r.w + 1, `${id} 讓到畫面外了`);
    }
  }
});

// ── 素材 ────────────────────────────────────────────
test("圖：都在、去過背、不太大", async () => {
  let total = 0;
  for (const src of new Set([...A.FIRST, ...A.LATER])) {
    const file = path.join(PUB, src);
    const m = await sharp(file).metadata();
    assert.ok(m.hasAlpha, src);
    total += fs.statSync(file).size;
  }
  assert.ok(total < 700 * 1024, `${(total / 1024).toFixed(0)} KB`);
  for (const k of ["float", "shock", "proud"]) {
    const m = await sharp(path.join(PUB, A.catSrc(k))).metadata();
    assert.deepEqual([m.width, m.height], [A.CAT_SIZE.w, A.CAT_SIZE.h]);
  }
});
test("分享縮圖 1200×630、不超過 300 KB", async () => {
  const file = path.join(PUB, "images/draw-taiwan/share.png");
  const m = await sharp(file).metadata();
  assert.deepEqual([m.width, m.height], [1200, 630]);
  assert.ok(fs.statSync(file).size < 300 * 1024);
});
test("聲音：程式會叫到的都有檔案，全部加起來不超過 700 KB", () => {
  const dir = path.join(PUB, SOUNDS.folder);
  const used = fs.readFileSync(path.join(ROOT, "app/draw-taiwan/Play.tsx"), "utf8").match(/"(press|close|small|line|dry|splash|splash-big|count|zoom|good|ok|bad|island|near)"/g).map((s) => s.slice(1, -1));
  for (const n of used) assert.ok(SOUNDS.sounds.includes(n), n);
  // 做好的聲音都要真的有地方會響。count 就曾經做好了卻沒人叫它
  const lost = SOUNDS.sounds.filter((n) => !used.includes(n) && !/^pen-\d$/.test(n) && n !== "press");
  assert.deepEqual(lost, []);
  assert.equal(SOUNDS.boost, 2, "手機喇叭小聲，要放大");
  const files = [...SOUNDS.sounds.map((n) => `${n}.mp3`), SOUNDS.music.base.file];
  assert.deepEqual(fs.readdirSync(dir).sort(), [...files].sort());
  assert.ok(files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) < 700 * 1024);
});
test("字型：這頁用到的字都在子集裡", () => {
  const css = fs.readFileSync(path.join(ROOT, "app/draw-taiwan/font.css"), "utf8");
  const has = new Set([...css.matchAll(/U\+([0-9A-F]+)/g)].map((m) => String.fromCodePoint(parseInt(m[1], 16))));
  const missing = charsUsed("draw-taiwan").filter((c) => !has.has(c));
  assert.deepEqual(missing, [], "先跑 node scripts/mini-game/font.mjs draw-taiwan \"Huninn Taiwan\" DrawTaiwan.tsx \"憑記憶畫台灣\"");
});
test("字型：第一個畫面的字全部在第一個檔，而且那個檔很小，慢網路才不用等", () => {
  const css = fs.readFileSync(path.join(ROOT, "app/draw-taiwan/font.css"), "utf8");
  const one = new Set([...css.split("@font-face")[1].matchAll(/U\+([0-9A-F]+)/g)].map((m) => String.fromCodePoint(parseInt(m[1], 16))));
  const missing = charsFirst("draw-taiwan", ["DrawTaiwan.tsx", G.GAME_TITLE]).filter((c) => !one.has(c));
  assert.deepEqual(missing, []);
  assert.ok(fs.statSync(path.join(PUB, "fonts/draw-taiwan/huninn-1.woff2")).size < 25 * 1024);
});
