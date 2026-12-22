// 「我只是想買個東西」的檢查：node --test scripts/just-a-drink.test.mjs
// 畫面和手指操作的檢查在 scripts/just-a-drink.e2e.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  APP_OPEN, DODGES, DRINKS, OFFERS_COUNT, OPENING, PUT_BACK, QUICK, START, STICKERS, TUGS, WANDERED,
  askOf, bottlesLeft, calmOf, clock, drinkOf, duration, heatOf, itemInfo, missedOf, offered, offersFor, parseSaved, patienceOf, play, pointsOf, popsicleOf, pushOf, queueOf,
  receiptOf, reduce, screenOf, subtotal, yearsToGoal,
} from "../app/just-a-drink/game.ts";

import { drink } from "../app/just-a-drink/audio/presets.ts";
import { CREDITS, MUSIC } from "../app/just-a-drink/music.ts";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "app", "just-a-drink");

/** 這個畫面上按得到的每一顆按鈕。no 是寫著「不用謝謝」而且真的算數的那種 */
function buttons(s) {
  const b = (choice, no = false, value) => ({ choice, no, value });
  const at = screenOf(s);
  if (at === "member:0") return [b("yes"), b("none")];
  if (at === "member:1") return [b("yes"), b("no", true)];
  if (at === "phone:0") return [b("cat"), b("no", true)];
  if (at === "phone:1" || at === `app:${APP_OPEN}` || at === `quick:${PUT_BACK}`) return [b("ok")];
  if (at === "proof:0") return [0, 2, OFFERS_COUNT].map((n) => b("done", false, n));
  if (at === "app:0" || at === "app:1") return [b("yes"), b("no", true)];
  if (at === "app:2") return [b("sure"), b("cancel")];
  if (at === "last:0") return [b("yes"), b("no", true)];
  if (s.step === "last") return [b("unplug")];
  if (at === "pay:0") return [b("pay")];
  if (s.step === "points") {
    const next = Array.from({ length: STICKERS }, (_, i) => i).find((i) => !s.peeled.includes(i));
    return next === undefined ? [b("yes"), b("no", true)] : [b("yes"), b("peel", false, next)];
  }
  if (s.step === "addon") return [b("yes"), ...offered(s).map((i) => b(i, true))];
  if (s.step === "almost") return s.n === WANDERED ? [b("no", true)] : [b("yes"), s.n < DODGES ? b("dodge") : b("no", true)];
  if (s.step === "quick") return [b("yes"), b("no", true)];
  return [];
}
const press = (s, x) => reduce(s, { type: "pick", at: screenOf(s), choice: x.choice, value: x.value });

// 每一種走法合併成「走到這個畫面、拿著這些東西」，不重複走同樣的狀態
const ends = [];
let screens = 0;
let presses = 0;
for (const { id } of DRINKS) {
  const seen = new Set();
  const todo = [{ ...reduce(START, { type: "grab", drink: id }) }];
  while (todo.length) {
    const s = todo.pop();
    const key = JSON.stringify([s.step, s.n, [...s.no].sort(), [...s.items].sort(), [...s.perks].sort(), s.believed]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (s.step === "done") {
      ends.push(s);
      continue;
    }
    screens++;
    const list = buttons(s);
    assert.ok(list.length > 0, `沒有出口：${key}`);
    for (const x of list) {
      presses++;
      const next = press(s, x);
      // 後面的人越來越多、氣氛越來越緊，只有機器關掉之後才鬆下來
      assert.ok(queueOf(next) >= queueOf(s), `隊伍變短了：${key}`);
      if (next.step !== "pay" && next.step !== "done") assert.ok(heatOf(next) >= heatOf(s), `越來越鬆：${key}`);
      // 每一下都有反應，而且擋掉和被拐到不會演反
      const { hit } = play({ s, hit: null, streak: 4 }, { type: "pick", at: screenOf(s), choice: x.choice, value: x.value });
      if (x.no) assert.equal(hit.kind, next.no.includes("drink") && !s.no.includes("drink") ? "oops" : "no", `${screenOf(s)} ${x.choice}`);
      if (next.items.length > s.items.length) assert.deepEqual([hit.kind, hit.text], ["lured", `＋${subtotal(next) - subtotal(s)} 元`]);
      if (hit.kind === "lured") assert.ok(!x.no && hit.streak === 0 && hit.text);
      assert.notEqual(screenOf(next), screenOf(s), `按了沒反應：${screenOf(s)} ${x.choice}`);
      // 按到「不用謝謝」剛好多一次，按別的一次都不多
      assert.equal(next.no.length - s.no.length, x.no ? 1 : 0, `${screenOf(s)} ${x.choice}`);
      // 同一下重複送進來（連點、按鍵重複）不能多算
      const again = reduce(next, { type: "pick", at: screenOf(s), choice: x.choice, value: x.value });
      assert.deepEqual(again, next);
      todo.push(next);
    }
  }
}

test(`怎麼按都走得到結帳，每個畫面都有出口，每次「不用謝謝」只算一次`, () => {
  assert.ok(ends.length > 1000, String(ends.length));
  assert.ok(screens > 1000 && presses > screens);
  console.log(`走過 ${screens} 種狀態、按了 ${presses} 次，走出 ${ends.length} 種結帳結果`);
});

test("拒絕次數最少 1 次、最多 15 次；全部擋掉、又沒把飲料也擋掉，是 14 次", () => {
  const counts = [...new Set(ends.map((s) => s.no.length))].sort((a, b) => a - b);
  assert.deepEqual([counts[0], counts.at(-1)], [1, 15]);
  const clean = ends.filter((s) => !s.items.length && !s.perks.length && !s.believed && !s.no.includes("drink") && s.no.includes("last"));
  assert.deepEqual([...new Set(clean.map((s) => s.no.length))], [14]);
});

test("收據逐筆加起來等於合計，次數和時間跟狀態一致", () => {
  for (const end of ends) {
    for (const ms of [0, 999, 41_000, 102_345, 3_725_000]) {
      const s = { ...end, ms };
      const r = receiptOf(s);
      assert.equal(r.goods.reduce((t, x) => t + Number(x.value), 0), Number(r.total));
      assert.equal(Number(r.total), subtotal(s));
      assert.equal(r.goods.length, 1 + s.items.length);
      assert.equal(r.planned, s.items.length ? String(drinkOf(s.drink).price) : undefined);
      const row = (label) => r.trip.find((x) => x.label === label);
      assert.equal(row("不用謝謝").value, `${s.no.length} 次`);
      assert.equal(row("結帳花了").value, duration(Math.floor(ms / 1000)));
      assert.equal(row("後面嘆氣").value, `${s.sighs} 次`);
      assert.ok(r.headline[2].includes(` ${s.no.length} 次`) && r.headline[1].includes(duration(Math.floor(ms / 1000))));
      assert.equal(new Set([...r.goods, ...r.trip, ...r.extras].map((x) => x.label)).size, r.goods.length + r.trip.length + r.extras.length);
    }
  }
});

test("評語說的數量，跟收據上列出來的一樣", () => {
  const titles = new Set();
  for (const end of ends) {
    for (const ms of [30_000, 100_000, 200_000]) {
      const s = { ...end, ms };
      const r = receiptOf(s);
      titles.add(r.title);
      const free = r.extras.filter((x) => ["紙箱會員", "集點卡", "App", "吸管"].includes(x.label)).length;
      const took = s.items.length + free;
      if (r.title === "本店年度貴賓") assert.ok(r.comment.includes(`手上有 ${r.goods.length} 樣`));
      if (r.title === "有點心軟的人") {
        assert.ok(took > 0);
        assert.ok(r.comment.includes(`說了 ${s.no.length} 次`) && r.comment.includes(`多帶了 ${took} 樣`));
      }
      // 真的什麼都沒帶走，才說得出「沒辦卡沒買保固」
      if (r.comment.includes("店員會記住你")) assert.ok(took === 0 && !s.items.length && !s.perks.includes("member") && !s.perks.includes("card"));
      if (["不用謝謝十段", "真的只買飲料的人", "很有禮貌的人"].includes(r.title)) assert.equal(took, 0);
      if (r.title === "連飲料都說不用的人") assert.ok(r.extras.some((x) => x.value === "被退 1 次"));
      if (r.title === "通知關不完的人") assert.equal(r.extras.filter((x) => ["紙箱會員", "集點卡", "App"].includes(x.label)).length, 3);
      assert.ok(missedOf(s).length <= 3);
    }
  }
  assert.equal(titles.size, 7);
});

test("集點的算術：100 元 1 點、滿 3,000 點，買到滿剛好夠、少一瓶就不夠", () => {
  assert.deepEqual(DRINKS.map((d) => [pointsOf(d.id), bottlesLeft(d.id), yearsToGoal(d.id)]), [[0.25, 11999, 33], [0.2, 14999, 41], [0.35, 8571, 23]]);
  for (const { id, price } of DRINKS) {
    assert.ok((bottlesLeft(id) + 1) * price >= 300_000);
    assert.ok(bottlesLeft(id) * price < 300_000);
  }
});

test("第二瓶是半價四捨五入，優惠海報真的沒有一張省得到", () => {
  assert.deepEqual(DRINKS.map((d) => itemInfo("second", d.id).price), [13, 10, 18]);
  for (const { id, price } of DRINKS) {
    const list = offersFor(id);
    assert.equal(list.length, OFFERS_COUNT);
    assert.ok(list.some((o) => o.big === `原價 ${price}` && o.small === `特價 ${price}`));
  }
});

test("計時、嘆氣、排隊、冰棒跟著時間走；分很多次算和一次算，結果一樣", () => {
  let s = reduce(START, { type: "grab", drink: "tea" });
  assert.equal(queueOf(s), 1);
  for (let i = 0; i < 400; i++) s = reduce(s, { type: "tick", ms: 250 });
  assert.equal(s.ms, 100_000);
  assert.equal(s.sighs, 12); // 第一題忍 8 秒，100 秒嘆 12 次
  assert.equal(queueOf(s), 8);
  assert.equal(popsicleOf(s), 3);
  const big = reduce(reduce(START, { type: "grab", drink: "tea" }), { type: "tick", ms: 100_000 });
  assert.deepEqual([big.sighs, big.wait], [s.sighs, s.wait]);
  assert.deepEqual([19, 20, 45, 80].map((t) => popsicleOf({ ms: t * 1000 })), [0, 1, 2, 3]);
  // 還沒開始和已經結完帳，時間都不動
  assert.equal(reduce(START, { type: "tick", ms: 500 }), START);
  const done = { ...ends[0] };
  assert.equal(reduce(done, { type: "tick", ms: 500 }), done);
  assert.equal(reduce(s, { type: "tick", ms: NaN }), s);
  assert.equal(reduce(s, { type: "tick", ms: -9 }), s);
});

test("後面的耐心：用完只會嘆氣，不會輸；換一題才補滿，同一題裡面不補", () => {
  const tick = (s, ms) => reduce(s, { type: "tick", ms });
  let s = { ...START, step: "points" };
  s = tick(s, patienceOf(s) - 1);
  assert.deepEqual([s.sighs, screenOf(s)], [0, "points:0"]);
  assert.ok(calmOf(s) > 0 && calmOf(s) < 0.01);
  s = press(s, { choice: "peel", value: 0 });
  assert.ok(calmOf(s) < 0.01, "撕貼紙還在同一題");
  s = tick(s, 1);
  assert.deepEqual([s.sighs, screenOf(s), calmOf(s)], [1, "points:1", 1]);
  s = tick(s, 3000);
  s = press(press(s, { choice: "peel", value: 1 }), { choice: "peel", value: 2 });
  s = press(s, { choice: "no" });
  assert.deepEqual([screenOf(s), s.wait], ["addon:0", 0]);
  // 越後面越沒耐心；機器關掉以後，再久都不會有人嘆氣
  const order = ["proof", "points", "almost", "app", "quick"].map((step) => patienceOf({ step }));
  assert.deepEqual(order, [...order].sort((a, b) => b - a));
  assert.equal(tick({ ...START, step: "pay" }, 600_000).sighs, 0);
  // 每一題都在耐心用完之前答完，就一次都不會嘆
  assert.equal(receiptOf({ ...START, step: "done", no: ["last"] }).trip.find((x) => x.label === "後面嘆氣").note, "他們很感謝你");
});

test("連擋：擋一次加一，被拐到歸零，撕貼紙和拔插頭不算", () => {
  let v = play(OPENING, { type: "grab", drink: "tea" });
  const seen = [];
  const go = (choice, value) => { v = play(v, { type: "pick", at: screenOf(v.s), choice, value, spot: [50, 9] }); seen.push(`${v.hit.kind}${v.streak}`); return v.hit.text; };
  go("none");
  assert.equal(go("no"), "擋掉！");
  assert.equal(go("done", 0), "識破！");
  for (let i = 0; i < STICKERS; i++) go("peel", i);
  assert.equal(go("no"), "再擋！");
  assert.equal(go("yes"), "＋142 元");
  assert.equal(go("yes"), "＋10 元");
  assert.equal(go("no"), "擋掉！");
  assert.deepEqual(seen, ["next0", "no1", "nice1", "peel1", "peel1", "peel1", "no2", "lured0", "lured0", "no1"]);
  // 時間在走、按到舊畫面的按鈕，都不會再演一次
  const { id } = v.hit;
  assert.equal(play(v, { type: "tick", ms: 250 }).hit.id, id);
  assert.equal(play(v, { type: "pick", at: "member:0", choice: "none" }), v);
});

test("插頭拉三下才拔得掉，拔掉之前每一下都有反應", () => {
  let v = { s: { ...START, step: "last", n: 1 }, hit: null, streak: 0 };
  const kinds = [];
  for (let i = 0; i < TUGS; i++) { v = play(v, { type: "pick", at: screenOf(v.s), choice: "unplug" }); kinds.push(v.hit.kind); }
  assert.deepEqual([kinds, v.s.step, askOf({ step: "last", n: 1 }) === askOf({ step: "last", n: TUGS })], [["tug", "tug", "off"], "pay", true]);
});

test("平均幾秒說一次：超過一分鐘就寫成幾分幾秒", () => {
  const note = (ms) => receiptOf({ ...START, step: "done", no: ["member", "almost"], ms }).trip.find((x) => x.label === "不用謝謝").note;
  assert.deepEqual([500, 18_000, 180_000, 3_725_000].map(note), ["平均 1 秒說一次", "平均 9 秒說一次", "平均 1 分 30 秒說一次", "平均 31 分 3 秒說一次"]);
});

test("加購每退一樣，機器就再往前一步；中間不會往回退，拔插頭之前都沒有別關比它更多步", () => {
  const steps = [0, 1, 2, 3].map((n) => pushOf({ step: "addon", n }));
  assert.deepEqual(steps, [0, 1, 2, 3]);
  assert.deepEqual(["member", "phone", "proof", "points", "almost", "app", "quick", "last", "pay"].map((step) => pushOf({ step, n: 1 })), [0, 0, 0, 0, 3, 3, 0, 0, 0]);
});

test("貓的圖都在，加起來不會拖慢開啟", () => {
  const dir = path.join(ROOT, "public", "images", "just-a-drink");
  const used = [...fs.readFileSync(path.join(SRC, "Art.tsx"), "utf8").match(/CAT_PICS = \(\[(.*?)\]/)[1].matchAll(/"([\w-]+)"/g)].map((m) => `cat-${m[1]}.webp`);
  const there = fs.readdirSync(dir).filter((f) => f.startsWith("cat-"));
  assert.deepEqual(there.sort(), used.sort());
  assert.ok(there.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) < 80 * 1024);
});

test("時間寫法", () => {
  assert.deepEqual([0, 9, 60, 102, 3600, 3725].map(duration), ["0 秒", "9 秒", "1 分", "1 分 42 秒", "1 小時", "1 小時 2 分 5 秒"]);
  assert.deepEqual([0, 9, 102, 3725].map(clock), ["0:00", "0:09", "1:42", "1:02:05"]);
});

test("快問快答最後一題問的是飲料；說不用會被收走，但拿得回來", () => {
  assert.equal(QUICK.at(-1).id, "drink");
  let s = { ...START, step: "quick", n: QUICK.length - 1 };
  s = press(s, { choice: "no" });
  assert.equal(screenOf(s), `quick:${PUT_BACK}`);
  assert.deepEqual(s.no, ["drink"]);
  assert.equal(press(s, { choice: "ok" }).step, "last");
});

test("貼紙沒撕完不能按；按鈕沒跑完三次也不能按", () => {
  let s = { ...START, step: "points" };
  assert.equal(press(s, { choice: "no" }), s);
  for (let i = 0; i < STICKERS; i++) s = press(s, { choice: "peel", value: i });
  assert.equal(press(s, { choice: "peel", value: 0 }), s);
  assert.equal(press(s, { choice: "no" }).step, "addon");
  s = { ...START, step: "almost" };
  assert.equal(press(s, { choice: "no" }), s);
  for (let i = 0; i < DODGES; i++) s = press(s, { choice: "dodge" });
  assert.equal(press(s, { choice: "dodge" }), s);
  assert.equal(press(s, { choice: "no" }).step, "app");
});

test("存檔讀得回來；被改過、壞掉、版本不對的都當作沒有", () => {
  for (const s of ends.slice(0, 500)) assert.deepEqual(parseSaved(JSON.stringify(s)), s);
  const ok = { ...reduce(START, { type: "grab", drink: "tea" }) };
  assert.deepEqual(parseSaved(JSON.stringify(ok)), ok);
  for (const bad of [
    null, "", "{", "[]", "1", "\"x\"", "null", "{}",
    JSON.stringify({ ...ok, step: "constructor" }), JSON.stringify({ ...ok, n: 77 }), JSON.stringify({ ...ok, drink: "beer" }),
    JSON.stringify({ ...ok, no: ["member", "member"] }), JSON.stringify({ ...ok, no: ["<b>"] }), JSON.stringify({ ...ok, items: "bag" }),
    JSON.stringify({ ...ok, ms: -1 }), JSON.stringify({ ...ok, ms: "9" }), JSON.stringify({ ...ok, sighs: 1.5 }), JSON.stringify({ ...ok, believed: 99 }),
    JSON.stringify({ ...ok, step: "points", n: 2, peeled: [0] }), JSON.stringify({ ...ok, step: "addon", n: 1, no: ["second", "warranty", "umbrella", "souvenir"] }),
  ]) assert.equal(parseSaved(bad), null, String(bad));
});

test("整個遊戲沒有任何可以填資料的欄位", () => {
  const files = fs.readdirSync(SRC, { recursive: true }).filter((f) => /\.tsx?$/.test(f));
  for (const f of files) {
    const code = fs.readFileSync(path.join(SRC, f), "utf8");
    // 複製網址用的暫時欄位是程式自己開、自己關，不給人填
    assert.doesNotMatch(code, /<(input|textarea|select|form)\b|contentEditable|autoComplete|inputMode/i, f);
    assert.doesNotMatch(code, /XMLHttpRequest|sendBeacon|WebSocket/, f);
    // 只有放聲音的那一支可以抓檔案、記選擇：抓自己的聲音檔，記有沒有靜音
    if (path.basename(f) === "game-sound.ts") {
      assert.deepEqual(code.match(/\bfetch\(.*?\)$/gm), ["fetch(def.folder + file)"]);
      assert.deepEqual([...new Set(code.match(/localStorage\.\w+\([^,)]*/g))].sort(), ["localStorage.getItem(STORAGE_KEY", "localStorage.setItem(STORAGE_KEY"]);
    } else assert.doesNotMatch(code, /localStorage|\bfetch\(/, f);
  }
});

test("聲音檔只有選中的那一版，拍子對得上，來源寫在頁面上", () => {
  const dir = path.join(ROOT, "public", "sounds", "drink");
  const { base, layers } = drink.music[MUSIC];
  // 拉插頭的兩聲是這個遊戲自己多加的
  const files = [...drink.sounds, "tug", "tug-2"].map((n) => `${n}.mp3`).concat(base.file, layers.map((l) => l.file)).sort();
  assert.deepEqual(fs.readdirSync(dir).sort(), files);
  assert.ok(files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) < 400 * 1024, "聲音太大包");
  assert.equal(drink.folder, "/sounds/drink/");
  for (const c of CREDITS) if (c.url) assert.match(c.url, /^https:\/\/opengameart\.org\/content\/[\w-]+$/);
  assert.equal(CREDITS.some((c) => c.name === "Elevator Music 2"), MUSIC === "a");
  const page = fs.readFileSync(path.join(SRC, "JustADrink.tsx"), "utf8");
  assert.ok(page.includes("drinkSound(MUSIC)") && page.includes("CREDITS.map"), "換音樂和來源都要跟著 music.ts 走");
});

test("公開文字沒有不該出現的字", () => {
  for (const f of fs.readdirSync(SRC, { recursive: true }).filter((x) => /\.(tsx?|css)$/.test(x))) {
    assert.doesNotMatch(fs.readFileSync(path.join(SRC, f), "utf8"), /7-?11|全家便利|萊爾富|全聯|家樂福|LINE ?Pay|悠遊卡|街口/i, f);
  }
});

test("分享縮圖在，尺寸正確", async () => {
  const { width, height } = await sharp(path.join(ROOT, "public", "images", "just-a-drink", "share.png")).metadata();
  assert.deepEqual([width, height], [1200, 630]);
});
