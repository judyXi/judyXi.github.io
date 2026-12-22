// 過年拜拜小抄的內容和清單邏輯。node --test scripts/baibai/unit.test.mjs（需要 Node 22.18 以上，不用先 build）
import "./ts.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const D = await import("../../app/baibai/days.ts");
const L = await import("../../app/baibai/list.ts");
const { linesOf } = await import("../../app/baibai/Board.tsx");
const { todayInTaiwan } = await import("../../app/baibai/store.ts");
const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "app", "baibai");

// 香港天文台「公曆與農曆日期對照表」2027 年原表抄下來的 16 天（原表每月第一天寫月名，其他只寫日，這裡把月名補上）
// https://www.hko.gov.hk/tc/gts/time/calendar/text/files/T2027c.txt
const HKO = `2027-01-30 十二月廿三 六
2027-01-31 十二月廿四 日
2027-02-01 十二月廿五 一
2027-02-02 十二月廿六 二
2027-02-03 十二月廿七 三
2027-02-04 十二月廿八 四
2027-02-05 十二月廿九 五
2027-02-06 正月初一 六
2027-02-07 正月初二 日
2027-02-08 正月初三 一
2027-02-09 正月初四 二
2027-02-10 正月初五 三
2027-02-11 正月初六 四
2027-02-12 正月初七 五
2027-02-13 正月初八 六
2027-02-14 正月初九 日`.split("\n").map((x) => x.split(" "));

test("六個日子的國曆、農曆、星期都跟天文台原表一樣", () => {
  const table = new Map(HKO.map(([iso, lunar, week]) => [iso, { lunar, week }]));
  assert.deepEqual(D.DAYS.map((d) => `${d.name} ${d.date}`), ["送神 2027-01-31", "除夕 2027-02-05", "初一 2027-02-06", "初四接神 2027-02-09", "初五 2027-02-10", "天公生 2027-02-14"]);
  for (const d of D.DAYS) {
    assert.equal(d.lunar, table.get(d.date)?.lunar, d.name);
    assert.equal(D.weekday(d.date), table.get(d.date)?.week, d.name);
  }
  // 除夕隔天就是初一，中間沒有三十
  assert.equal(D.daysBetween(D.dayOf("eve").date, D.dayOf("first").date), 1);
});

test("說明裡寫到的每個「月/日（星期）」都是真的那一天", () => {
  const text = JSON.stringify([D.DAYS, D.GENERAL, D.FIRE]);
  const found = [...text.matchAll(/(\d{1,2})\/(\d{1,2})（([日一二三四五六])）/g)];
  assert.ok(found.length >= 9, `只找到 ${found.length} 處`);
  for (const [all, m, d, w] of found) assert.equal(D.weekday(`2027-${m.padStart(2, "0")}-${d.padStart(2, "0")}`), w, all);
});

test("時段、地點、每一樣、每句「也有人這樣」都有出處，出處也都用得到", () => {
  const used = new Set();
  const need = (src, where) => {
    assert.ok(src?.length, `${where} 沒有出處`);
    src.forEach((id) => { assert.ok(D.ALL_SOURCES[id], `${where}：${id}`); used.add(id); });
  };
  for (const d of D.DAYS) {
    need(d.noteSrc, d.name);
    for (const t of d.tables) {
      if (t.lead) need(t.leadSrc, `${t.id} 開頭那句`);
      for (const f of [t.when, t.where]) { need(f.src, t.id); f.alts?.forEach((a) => need(a.src, `${t.id} ${a.text}`)); }
      for (const i of t.items) {
        need(i.src, `${t.id}/${i.id}`);
        i.alts?.forEach((a) => need(a.src, `${t.id}/${i.id} ${a.text}`));
        assert.ok(Number.isInteger(i.qty) && i.qty > 0 && i.unit, `${t.id}/${i.id} 份數`);
        if (i.basis === "split") assert.ok(i.alts?.length, `${t.id}/${i.id} 寫沒有共識，要列出別的說法`);
      }
    }
  }
  D.GENERAL.forEach((g) => need(g.src, g.text));
  [D.FIRE_SHORT, ...D.FIRE].forEach((f) => need(f.src, f.text));
  assert.deepEqual(Object.keys({ ...D.SOURCES, ...D.FIRE_SOURCES }).filter((id) => !used.has(id)), []);
  const urls = Object.values(D.ALL_SOURCES).map((s) => s.url);
  assert.equal(new Set(urls).size, urls.length);
  urls.forEach((u) => assert.match(u, /^https:\/\//));
});

test("只有一家這樣寫的，要列出別家說法，或直接說只有一份資料", () => {
  // 同一家的幾篇算一家
  const house = (id) => [["th", /^th/], ["moi", /^moi/], ["edu", /^edu/], ["tvbs", /^(tv|taste)/], ["udn", /^udn/], ["storm", /^storm/], ["now", /^now/]].find(([, re]) => re.test(id))?.[0] ?? id;
  for (const t of D.ALL_TABLES) {
    // 收桌那天只是把前面擺的收下來
    if (t.clear) continue;
    for (const [name, x] of [["幾點", t.when], ["在哪", t.where], ...t.items.map((i) => [i.name, i])]) {
      if (new Set(x.src.map(house)).size >= 2 || x.alts?.some((a) => a.src.some((id) => !x.src.includes(id)))) continue;
      assert.match(x.tip ?? "", /^只有.*寫到，不放也可以$/, `${t.id} ${name}`);
      assert.notEqual(x.basis, "most", `${t.id} ${name} 只有一家，不能寫多數說法`);
    }
  }
});

test("桌子和品項的代號不重複，除夕三桌、天公生兩桌", () => {
  const ids = D.ALL_TABLES.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of D.ALL_TABLES) assert.equal(new Set(t.items.map((i) => i.id)).size, t.items.length, t.id);
  const n = Object.fromEntries(D.DAYS.map((d) => [d.id, L.headline(L.EMPTY, d)]));
  assert.deepEqual(n, { send: "要準備 1 桌", eve: "要準備 3 桌", first: "要準備 2 桌", fourth: "要準備 1 桌", fifth: "收桌，不用買菜", sky: "要準備 2 桌" });
});

test("同一天兩桌都要的東西，勾一桌不會動到另一桌", () => {
  for (const d of D.DAYS) for (const t of d.tables) for (const i of t.items) {
    const s = L.toggle(L.EMPTY, t.id, i.id);
    const on = D.ALL_TABLES.flatMap((x) => L.rowsOf(s, x).filter((r) => r.done).map((r) => r.key));
    assert.deepEqual(on, [`${t.id}/${i.id}`]);
    assert.deepEqual(L.toggle(s, t.id, i.id).done, []);
  }
  const eve = D.dayOf("eve");
  const s = L.toggle(L.EMPTY, "eve-ground", "rice");
  const done = Object.fromEntries(eve.tables.map((t) => [t.id, L.rowsOf(s, t).find((r) => r.id === "rice")?.done]));
  assert.equal(done["eve-ground"], true);
  assert.equal(done["eve-elder"], false);
});

test("份數：改、改回來、上下限；不擺和要擺", () => {
  const t = D.ALL_TABLES.find((x) => x.id === "eve-ground");
  const q = (s, id = "rice") => L.rowsOf(s, t).find((r) => r.id === id)?.qty;
  let s = L.setQty(L.EMPTY, t.id, "rice", 4);
  assert.equal(q(s), 4);
  assert.deepEqual(L.setQty(s, t.id, "rice", 2).qty, {}, "改回原本就不用記");
  assert.equal(q(L.setQty(s, t.id, "rice", 0)), 1);
  assert.equal(q(L.setQty(s, t.id, "rice", 1e9)), L.MAX_QTY);
  assert.equal(q(L.setQty(s, t.id, "rice", NaN)), 1);
  s = L.setOff(L.toggle(s, t.id, "rice"), t.id, "rice", true);
  assert.equal(q(s), undefined);
  assert.deepEqual(s.done, [], "不擺的就不算勾了");
  assert.equal(L.rowsOf(s, t, true).find((r) => r.id === "rice").off, true);
  assert.equal(q(L.setOff(s, t.id, "rice", false)), 4);
});

test("整天共幾個：除夕年糕三桌各一，家裡有的和端過來的不算進要買的", () => {
  const eve = D.dayOf("eve");
  const sum = L.daySum(L.EMPTY, eve);
  assert.equal(sum.get("nian"), "整天共 3 個");
  assert.equal(sum.get("meat"), undefined);
  // 單位不同、加起來沒意思的，也要說好幾桌都要，不能什麼都不寫
  assert.deepEqual(["spring", "fruit", "tea", "rice", "soup", "dish"].map((id) => sum.get(id)), ["整天共 2 碗", "3 桌都要", "2 桌都要", "2 桌都要", "2 桌都要", "2 桌都要"]);
  for (const d of D.DAYS) {
    const by = Map.groupBy(L.toBuy(L.EMPTY, d), (r) => r.id);
    for (const [id, rows] of by) assert.equal(L.daySum(L.EMPTY, d).has(id), rows.length > 1, `${d.name} ${id}`);
  }
  const buy = L.toBuy(L.EMPTY, eve).map((r) => r.key);
  assert.ok(!buy.includes("eve-elder/meat") && !buy.includes("eve-ground/chop"));
  assert.ok(!buy.some((k) => k.startsWith("eve-sky/")), "沒開的那桌不算");
  const s = L.toggle(L.EMPTY, "eve-sky", "nian");
  assert.equal(s.use["eve-sky"], true, "動手勾了就算有拜");
  assert.equal(L.daySum(s, eve).get("nian"), "整天共 4 個");
  assert.equal(L.headline(s, eve), "要準備 4 桌");
});

const table = (id) => D.ALL_TABLES.find((t) => t.id === id);
const row = (s, key) => L.rowsOf(s, table(key.split("/")[0])).find((r) => r.key === key);
const buys = (s, day, key) => L.toBuy(s, D.dayOf(day)).some((r) => r.key === key);

test("祖先那桌的三牲：神明那桌有擺才不用買，沒擺就要買", () => {
  const KEY = "eve-elder/meat";
  assert.deepEqual([row(L.EMPTY, KEY).keep, row(L.EMPTY, KEY).tip, buys(L.EMPTY, "eve", KEY)], [true, "神明那桌拜完，煮熟切好端過來", false]);
  for (const s of [{ ...L.EMPTY, use: { "eve-god": false } }, L.setOff(L.EMPTY, "eve-god", "meat", true)]) {
    assert.equal(row(s, KEY).keep, undefined);
    assert.equal(row(s, KEY).tip, "全雞、全魚、一塊三層肉");
    assert.ok(buys(s, "eve", KEY), "神明沒有三牲可以端，祖先這副要買");
    assert.match(L.plainText(s, D.dayOf("eve")), /三牲（雞、豬肉、魚）　1 副\n/);
  }
  assert.equal(row(L.setQty(L.EMPTY, "eve-god", "meat", 3), KEY).qty, 1, "神明多擺幾副，祖先還是端一副");
  // 要自己買的時候，寫清楚買什麼
  assert.ok(D.ALL_TABLES.flatMap((t) => t.items).filter((i) => i.id === "meat").every((i) => i.tip === "全雞、全魚、一塊三層肉"));
  const two = L.setQty(L.EMPTY, "eve-elder", "meat", 2);
  assert.deepEqual([row(two, KEY).need, row(two, KEY).tip], [1, "已經有 1 副，再買 1 副"]);
});

test("初一留著的、初五要收的，跟著除夕真的擺了幾個走", () => {
  const fifth = (s) => Object.fromEntries(L.rowsOf(s, table("fifth-clear")).map((r) => [r.id, r.qty]));
  assert.deepEqual(fifth(L.EMPTY), { nian: 2, fa: 2, candy: 1, orange: 2, spring: 2 });
  assert.ok(row(L.EMPTY, "first-god/orange").keep && !buys(L.EMPTY, "first", "first-god/orange"));
  // 除夕神明擺 3 個發糕：初一還是那 3 個，初五收 3＋1
  let s = L.setQty(L.EMPTY, "eve-god", "fa", 3);
  assert.deepEqual([row(s, "first-god/fa").qty, row(s, "first-god/fa").keep, row(s, "first-god/fa").changed], [3, true, false]);
  assert.equal(fifth(s).fa, 4);
  // 除夕沒拜神明：初一的春飯要自己準備；初一也不拜，初五就只收祖先那桌
  s = { ...L.EMPTY, use: { "eve-god": false } };
  assert.ok(buys(s, "first", "first-god/spring"));
  assert.equal(row(s, "first-god/spring").tip, "白飯一碗，插上紙春花");
  s = { ...s, use: { "eve-god": false, "first-god": false } };
  assert.deepEqual(fifth(s), { nian: 1, fa: 1, orange: 1, spring: 1 });
  // 只有除夕拜、初一不拜：東西還在桌上，初五照樣收
  assert.deepEqual(fifth({ ...L.EMPTY, use: { "first-god": false, "first-elder": false } }), { nian: 2, fa: 2, orange: 2, spring: 2 });
  // 都沒擺，初五就沒東西收
  s = { ...L.EMPTY, use: { "eve-god": false, "eve-elder": false, "first-god": false, "first-elder": false } };
  assert.deepEqual(fifth(s), {});
  assert.equal(L.headline(s, D.dayOf("fifth")), "這天沒有要拜的");
  // 初五自己改過份數，再改回來就不用記
  assert.deepEqual(L.setQty(L.setQty(L.EMPTY, "fifth-clear", "fa", 5), "fifth-clear", "fa", 2).qty, {});
});

test("把初一、初五傳給家人，對方看到的跟我一樣，不會被對方自己的除夕蓋掉", () => {
  const mine = L.setOff(L.setQty({ ...L.EMPTY, use: { "eve-elder": false } }, "eve-god", "orange", 2), "eve-god", "fa", true);
  const yours = L.setQty(L.EMPTY, "eve-god", "nian", 9);
  for (const id of ["first", "fifth"]) {
    const d = D.dayOf(id);
    const got = L.fromHash(L.toHash(mine, d, d.tables[0].id));
    const after = L.adopt(yours, got);
    const see = (s) => d.tables.map((t) => L.rowsOf(s, t).map((r) => [r.key, r.qty, r.keep, r.need, r.tip]));
    assert.deepEqual(see(after), see(mine), d.name);
    assert.equal(after.qty["eve-god/nian"], 9, "對方自己的除夕不動");
    assert.deepEqual(L.resetDay(after, d).got, {}, "改回一開始的樣子，就又照自己的除夕");
  }
  assert.equal(L.toHash(L.EMPTY, D.dayOf("fifth"), "fifth-clear"), "#d=fifth&t=fifth-clear");
});

test("換瀏覽器的連結：六天都帶走，每桌都加滿長名字也不會掉", () => {
  let s = L.toggle(L.toggle(L.EMPTY, "eve-ground", "rice"), "sky-top", "tea");
  s = L.setQty(s, "first-god", "fruit", 5);
  const eve = D.dayOf("eve");
  const got = L.fromHash(L.toHashAll(s, eve, "eve-ground"));
  assert.deepEqual(got.days, ["eve", "first", "sky"]);
  const after = L.adopt(L.toggle(L.EMPTY, "send-god", "tea"), got);
  for (const id of ["eve", "first", "sky"]) assert.ok(L.sameDay(after, s, D.dayOf(id)), id);
  assert.ok(after.done.includes("send-god/tea"), "連結裡沒有的那天，自己的留著");
  assert.equal(L.clashes(L.toggle(L.EMPTY, "sky-top", "fruit"), got), true);
  assert.equal(L.clashes(L.toggle(L.EMPTY, "send-god", "tea"), got), false);
  assert.equal(L.toHashAll(L.EMPTY, eve, "eve-god"), "#d=eve&t=eve-god");
  let big = L.EMPTY;
  for (const t of D.ALL_TABLES) for (let i = 0; i < L.MAX_OWN; i++) big = L.addOwn(big, t.id, `${"👨‍👩‍👧‍👦".repeat(6)}${i}`);
  big = { ...big, done: [...D.ALL_TABLES.flatMap((t) => L.rowsOf(big, t).map((r) => r.key))] };
  assert.ok(L.sameDay(L.fromHash(L.toHash(big, eve, "eve-god")).state, big, eve), "一天四桌加滿");
  assert.equal(L.fromHash(L.toHashAll(big, eve, "eve-god")).days.length, 6, "六天加滿");
});

test("自己加的名字：空白、看不見的字、換行、超長、表情符號", () => {
  for (const bad of ["", "   ", "　", "\u200b\u200b", "\n\t", "\u202e", "\ufe0f", "\u3164", "\u115f\u1160", "\uffa0", "\u2800"]) assert.equal(L.cleanName(bad), "", JSON.stringify(bad));
  assert.equal(L.cleanName("  滷 \n 蛋 "), "滷 蛋");
  assert.equal([...L.cleanName("蛋".repeat(500))].length, L.MAX_NAME);
  assert.equal(L.cleanName("👨‍👩‍👧‍👦"), "👨‍👩‍👧‍👦");
  assert.doesNotMatch(L.cleanName("👨‍👩‍👧‍👦".repeat(30)), /\ufffd|\u200d$/);
  assert.equal(L.cleanName("<img src=x>"), "<img src=x>");
  let s = L.EMPTY;
  for (let i = 0; i < 40; i++) s = L.addOwn(s, "eve-god", `菜${i}`);
  assert.equal(s.own.length, L.MAX_OWN);
  assert.equal(new Set(s.own.map((o) => o.id)).size, L.MAX_OWN);
  assert.equal(L.addOwn(L.EMPTY, "沒有這桌", "滷蛋"), L.EMPTY);
});

test("存檔壞掉、被改過，都不會讓頁面掛掉", () => {
  for (const bad of [null, "", "{", "null", "[]", "1", '"x"']) {
    const got = L.parseSaved(bad);
    if (got) assert.deepEqual(got, L.EMPTY);
  }
  const s = L.sanitize({ day: "哪天", at: { eve: "sky-top", sky: 3 }, done: ["eve-god/fruit", "eve-god/fruit", "x/y", 5, null], qty: { "eve-god/fruit": -1, "eve-god/nian": 3, bad: 2, __proto__: 1 }, off: "x", own: [{ id: "own1", table: "eve-god", name: "滷蛋", qty: "9" }, { id: "x", table: "eve-god", name: "壞" }, null], use: { "eve-sky": "yes", "eve-god": false }, got: { "first-god/fa": 0, "first-god/nian": -1, "eve-god/fa": 2, "fifth-clear/fa": "3" } });
  assert.deepEqual(s, { day: "eve", at: {}, done: ["eve-god/fruit"], qty: { "eve-god/nian": 3 }, off: [], own: [{ id: "own1", table: "eve-god", name: "滷蛋", qty: 1 }], use: { "eve-god": false }, got: { "first-god/fa": 0 } });
});

test("傳給家人的連結：帶得過去，壞掉的網址也不會出事", () => {
  const eve = D.dayOf("eve");
  let s = L.addOwn(L.EMPTY, "eve-ground", "阿嬤的滷蛋🥚");
  s = L.setQty(L.toggle(L.toggle(s, "eve-ground", "rice"), "eve-ground", "own1"), "eve-ground", "dish", 6);
  s = L.setOff(s, "eve-god", "fa", true);
  const got = L.fromHash(L.toHash(s, eve, "eve-ground"));
  assert.equal(got.day, "eve");
  assert.equal(got.table, "eve-ground");
  assert.ok(L.sameDay(got.state, s, eve));
  assert.equal(L.toHash(L.EMPTY, eve, "eve-god"), "#d=eve&t=eve-god", "沒動過就不帶清單");
  // 只換那一天，自己別天的勾留著
  const mine = L.toggle(L.toggle(L.EMPTY, "sky-top", "tea"), "eve-god", "fruit");
  const next = L.adopt(mine, got);
  assert.deepEqual([...next.done].sort(), ["eve-ground/own1", "eve-ground/rice", "sky-top/tea"]);
  assert.equal(next.at.eve, "eve-ground");
  for (const bad of ["", "#", "#top", "#d=nope", "#d=__proto__"]) assert.equal(L.fromHash(bad), null, bad);
  for (const bad of ["#d=eve&s=%%%", "#d=eve&s=abc", `#d=eve&s=${"A".repeat(30_000)}`, "#d=eve&t=sky-top&s=bnVsbA"]) assert.deepEqual(L.fromHash(bad), { day: "eve", table: "eve-god", state: null, days: [] }, bad.slice(0, 40));
});

test("清勾、還原只動那一天", () => {
  let s = L.toggle(L.toggle(L.EMPTY, "eve-god", "fruit"), "first-god", "tea");
  s = L.addOwn(L.setQty(s, "eve-god", "nian", 5), "eve-god", "滷蛋");
  const eve = D.dayOf("eve");
  const c = L.clearChecks(s, eve);
  assert.deepEqual(c.done, ["first-god/tea"]);
  assert.equal(c.own.length, 1);
  const r = L.resetDay(s, eve);
  assert.ok(!L.touched(r, eve) && L.touched(r, D.dayOf("first")));
});

test("文字版清單看得到日期、對象、份數、勾選，跨日的時間也寫對", () => {
  const s = L.toggle(L.EMPTY, "eve-ground", "rice");
  const text = L.plainText(s, D.dayOf("eve"));
  for (const x of ["除夕 2/5（五）要準備 3 桌", "【神明】", "【地基主】中午過後", "✓ 白飯　2 碗", "□ 雞腿　1 隻", "【祖先】", "□ 白飯　1 鍋", "家裡長輩說的優先"]) assert.ok(text.includes(x), x);
  assert.ok(!text.includes("【天公】"));
  assert.match(D.dayOf("sky").tables[0].when.text, /2\/13（六）晚上 11 點起，2\/14（日）/);
  assert.match(D.dayOf("send").tables[0].when.alts[0].text, /1\/30（六）/);
});

test("桌面圖：每一樣都在，成對的在兩端", () => {
  for (const t of D.ALL_TABLES) {
    const lines = linesOf(L.rowsOf(L.EMPTY, t));
    const seen = new Set(lines.flat().map((x) => x.row.id));
    assert.equal(seen.size, t.items.length, t.id);
    for (const line of lines) {
      const sides = line.map((x) => x.side || "中").join("");
      assert.match(sides, /^左*中*右*$/, t.id);
      assert.equal(line.filter((x) => x.side === "左").length, line.filter((x) => x.side === "右").length);
    }
  }
});

test("打開先看哪天：平常是除夕，七天內有要拜的就看那天；日期照台灣時間", () => {
  const want = { "2026-12-23": "eve", "2027-01-23": "eve", "2027-01-24": "send", "2027-01-31": "send", "2027-02-01": "eve", "2027-02-05": "eve", "2027-02-06": "first", "2027-02-07": "fourth", "2027-02-10": "fifth", "2027-02-11": "sky", "2027-02-14": "sky", "2027-02-15": "eve" };
  for (const [day, id] of Object.entries(want)) assert.equal(D.firstDay(day), id, day);
  assert.equal(todayInTaiwan(Date.parse("2027-02-04T15:59:59Z")), "2027-02-04");
  assert.equal(todayInTaiwan(Date.parse("2027-02-04T16:00:00Z")), "2027-02-05");
});

test("程式裡沒有用瀏覽器的農曆換算，也沒有用程式畫貓", () => {
  for (const f of fs.readdirSync(APP).filter((x) => /\.tsx?$/.test(x))) {
    const code = fs.readFileSync(path.join(APP, f), "utf8");
    assert.doesNotMatch(code, /ca-chinese|calendar:\s*["']chinese/, f);
    assert.doesNotMatch(code, /(?:const|function) \w*Cat\w*\b/, f);
  }
});
