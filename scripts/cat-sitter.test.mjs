// 貓保母交接單的檢查：node --test scripts/cat-sitter.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import "./cat-sitter-ts.mjs";

const S = await import("../app/cat-sitter/sheet.ts");
const T = await import("../app/cat-sitter/text.ts");
const { SIGN_TEXT, SIGN_UI } = await import("../app/cat-sitter/sign.ts");
const { WARN_KINDS } = await import("../app/cat-sitter/warns.ts");
const { COATS, HOUSE_CATS, houseName } = await import("../app/cat-sitter/cats.ts");
const { ICONS } = await import("../app/cat-sitter/icons.ts");
const { EXAMPLE } = await import("../app/cat-sitter/example.ts");
const { makePdf } = await import("../app/cat-sitter/pdf.ts");

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "app", "cat-sitter");
const read = (f) => fs.readFileSync(path.join(APP, f), "utf8");
const cat = (o = {}) => ({ ...S.newCat(), ...o });
const meal = (time, food = "", amount = "") => ({ id: S.newId(), time, food, amount });
const warn = (text, tip = "") => ({ id: S.newId(), kind: "own", text, tip });
const sheet = (cats, home = {}) => ({ cats, home: { ...S.newHome(), ...home } });

// ─── 一張就看得懂 ───────────────────────────────────────
test("每隻貓的單子都有自己的餐、躲藏處、注意事項，也都有共用的水、砂、東西和電話", () => {
  const a = cat({ name: "一號", meals: [meal("19:00", "罐頭", "半罐"), meal("07:00", "乾糧", "一匙")], hide: "床底", care: "怕吹風機", warns: [warn("會裝可憐")] });
  const b = cat({ name: "二號", meals: [meal("09:30", "肉泥", "一條")], hide: "衣櫃", care: "只喝流動的水" });
  const home = { from: "2027-02-04", to: "2027-02-08", water: "每天換", litter: "每天鏟", stuff: "櫃子左邊", me: { name: "我", phone: "0900-000-000" }, vet: { name: "醫院", phone: "02-0000-0000" }, call: "一直吐" };
  const s = sheet([a, b], home);
  const [x, y] = [S.cardOf(s, a.id), S.cardOf(s, b.id)];
  assert.deepEqual(x.meals.map((m) => `${m.time} ${m.food} ${m.amount}`), ["07:00 乾糧 一匙", "19:00 罐頭 半罐"]);
  assert.deepEqual(y.meals.map((m) => `${m.time} ${m.food} ${m.amount}`), ["09:30 肉泥 一條"]);
  assert.deepEqual([x.hide, x.care, y.hide, y.care], ["床底", "怕吹風機", "衣櫃", "只喝流動的水"]);
  for (const k of ["water", "litter", "stuff", "call", "dates", "people"]) assert.deepEqual(x[k], y[k], k);
  assert.equal(x.dates, "2/4（四）到 2/8（一）");
  assert.deepEqual(x.people.map((p) => p.role), ["飼主", "動物醫院"]);
});

test("飼主寫什麼就印什麼：用藥照錄，換行留著，不多一個字", () => {
  const care = "早上藥一顆，混在肉泥裡。\n\n\n沒吃完打給我。";
  const c = cat({ name: "藥罐", care });
  assert.equal(S.cardOf(sheet([c]), c.id).care, "早上藥一顆，混在肉泥裡。\n沒吃完打給我。");
});

test("時間說得像人話", () => {
  const say = (t) => { const x = S.sayTime(t); return x && `${x.part} ${x.clock}`; };
  assert.equal(say("00:00"), "半夜 12:00");
  assert.equal(say("04:59"), "半夜 4:59");
  assert.equal(say("07:05"), "早上 7:05");
  assert.equal(say("12:00"), "中午 12:00");
  assert.equal(say("13:30"), "下午 1:30");
  assert.equal(say("19:30"), "晚上 7:30");
  for (const bad of ["", "24:00", "7:30", "99:99", "abc"]) assert.equal(S.sayTime(bad), null);
});

test("沒寫時間的餐排最後，空的不印，同一時間照填的順序", () => {
  const c = cat({ meals: [meal("", "點心", "一點"), meal("08:00", "乙"), meal(""), meal("08:00", "丙"), meal("06:00", "甲")] });
  assert.deepEqual(S.mealsOf(c).map((m) => m.food), ["甲", "乙", "丙", "點心"]);
});

test("日期：同一天、只填一邊、填反、跨年、二月三十號", () => {
  assert.equal(S.sayDates({ from: "2027-02-04", to: "2027-02-04" }), "2/4（四）");
  assert.equal(S.sayDates({ from: "2027-02-04", to: "" }), "2/4（四）開始");
  assert.equal(S.sayDates({ from: "", to: "2027-02-08" }), "到 2/8（一）");
  assert.equal(S.sayDates({ from: "", to: "" }), "");
  assert.equal(S.sayDates({ from: "2027-02-30", to: "" }), "");
  assert.equal(S.datesWrong({ from: "2027-02-08", to: "2027-02-04" }), true);
  const c = cat();
  assert.equal(S.cardOf(sheet([c], { from: "2027-02-08", to: "2027-02-04" }), c.id).dates, "", "填反就不印，免得保母看錯");
  assert.deepEqual(S.tickDays({ from: "2026-12-30", to: "2027-01-02" }), ["12/30", "12/31", "1/1", "1/2"]);
  assert.equal(S.tickDays({ from: "2027-02-01", to: "2027-02-14" }).length, 14);
  for (const h of [{ from: "", to: "" }, { from: "2027-02-01", to: "2027-02-15" }, { from: "2027-02-08", to: "2027-02-04" }]) assert.deepEqual(S.tickDays(h), Array(7).fill(""));
});

// ─── 同名、換照片、刪掉再新增 ─────────────────────────────
test("兩隻同名：編號分開，換照片、刪第一隻、再新增，內容都跟著自己那隻", () => {
  const a = cat({ name: "咪咪", photoId: "pa", meals: [meal("07:00", "甲餐", "一份")], warns: [warn("甲警告")] });
  const b = cat({ name: " 咪咪 ", photoId: "pb", meals: [meal("08:00", "乙餐", "兩份")], warns: [warn("乙警告")] });
  let s = sheet([a, b]);
  assert.deepEqual(S.twin(s.cats, a.id), { no: 1, of: 2 });
  assert.deepEqual(S.twin(s.cats, b.id), { no: 2, of: 2 });
  s = { ...s, cats: s.cats.map((c) => (c.id === a.id ? { ...c, photoId: "pb2" } : { ...c, photoId: "pa2" })) };
  assert.equal(S.cardOf(s, a.id).photoId, "pb2");
  assert.equal(S.cardOf(s, b.id).photoId, "pa2");
  s = { ...s, cats: s.cats.filter((c) => c.id !== a.id) };
  const n = cat({ ...S.newCat(s.cats), name: "咪咪", meals: [meal("09:00", "丙餐", "三份")], warns: [warn("丙警告")] });
  s = { ...s, cats: [...s.cats, n] };
  assert.equal(S.cardOf(s, a.id), null);
  const [x, y] = [S.cardOf(s, b.id), S.cardOf(s, n.id)];
  assert.deepEqual([x.photoId, x.meals[0].food, x.warns[0].text, x.twin], ["pa2", "乙餐", "乙警告", { no: 1, of: 2 }]);
  assert.deepEqual([y.photoId, y.meals[0].food, y.warns[0].text, y.twin], [null, "丙餐", "丙警告", { no: 2, of: 2 }]);
  assert.notEqual(S.fileName(x, "交接單", "png"), S.fileName(y, "交接單", "png"));
});

test("沒名字的貓不算同名", () => {
  const [a, b] = [cat(), cat({ name: "  " })];
  assert.equal(S.twin([a, b], a.id), null);
});

test("檔名：不能用的字拿掉，表情符號不切半，十隻同名也不重複", () => {
  assert.equal(S.fileName({ name: "a/b\\c:*?\"<>|.d", no: 1, of: 1 }, "交接單", "png"), "abcd-交接單.png");
  assert.equal(S.fileName({ name: "", no: 1, of: 1 }, "交接單", "png"), "我家貓-交接單.png");
  assert.equal(S.fileName({ name: "🐱".repeat(20), no: 1, of: 1 }, "x", "png"), `${"🐱".repeat(12)}-x.png`);
  assert.equal(new Set(Array.from({ length: 10 }, (_, i) => S.fileName({ name: "咪", no: i + 1, of: 10 }, "x", "png"))).size, 10);
});

// ─── 不該帶出去的東西 ────────────────────────────────────
test("曬個性的資料裡沒有電話、日期、餐、躲藏處、共用的事", () => {
  const c = cat({ name: "辣椒", look: "看這裡", hide: "躲這裡", care: "注意這個", meals: [meal("07:00", "餐點", "份量")], warns: [warn("會咬人", "慢慢來")] });
  const d = S.bragOf(c);
  assert.deepEqual(Object.keys(d).sort(), ["coat", "crop", "id", "name", "photoId", "warns"]);
  const text = JSON.stringify(d);
  for (const no of ["看這裡", "躲這裡", "注意這個", "餐點", "份量"]) assert.ok(!text.includes(no), no);
});

test("電話、信箱、LINE ID 寫進名字或警告都擋得下來，全形和插符號也算", () => {
  for (const t of ["打 0912345678", "0912-345-678", "０９１２　３４５　６７８", "(02) 2345-6789", "09.12.34.56.78", "a.b@example.com", "LINE ID：meow_123", "line: @meow", "+886 912 345 678", "零九一二三四五六七八", "〇九一二、三四五、六七八"]) assert.ok(S.hasContact(t), t);
  for (const t of ["半夜 3 點會叫 2 次", "2027/2/4", "一天 3 餐，每餐 50 克", "牠 12 歲，7 公斤", "倒數 3、2、1", "一二三木頭人", "一天三餐，一餐五十克"]) assert.ok(!S.hasContact(t), t);
  const home = { ...S.newHome(), me: { name: "", phone: "meowmom" }, vet: { name: "", phone: "02-1234" } };
  assert.ok(S.hasContact("找 MeowMom 就對了", home));
  assert.equal(S.bragLeak(cat({ name: "0912345678" }), home), "contact");
  const split = { ...S.newHome(), me: { name: "", phone: "0912-345-678" } };
  assert.equal(S.bragLeak(cat({ warns: [warn("會咬 0912", "345 小心"), warn("678 次")] }), split), "contact", "電話拆成好幾條也算");
  assert.equal(S.bragLeak(cat({ warns: [warn("半夜 3 點叫 2 次", "3 分鐘就停"), warn("一餐 120 克", "吃 4 次")] }), split), null, "平常的數字接起來不能誤抓");
  assert.equal(S.bragLeak(cat({ warns: [warn("找我 0912", "345678")] }), S.newHome()), "contact");
  assert.equal(S.bragLeak(cat({ warns: [warn("會開門", "密碼 1234 記得按")] }), home), "lock");
  assert.equal(S.bragLeak(cat({ name: "咪", warns: [warn("會咬人", "慢慢來")] }), home), null);
});

test("門鎖密碼：每一格都抓得到，平常的句子不會誤抓", () => {
  for (const t of ["門鎖密碼 1234", "密碼是１２３４", "電子鎖 12-34-56", "PIN 0000", "門禁 9527#"]) assert.ok(S.hasLockCode(t), t);
  for (const t of ["門關好再推一下", "密碼當面說", "一天 120 克", "7:30 餵", "opinion 1234"]) assert.ok(!S.hasLockCode(t), t);
  const bad = "密碼 1234";
  const c = cat({ name: bad, look: bad, hide: bad, care: bad, meals: [meal("", bad)], warns: [warn("", bad)] });
  const s = sheet([c], { water: bad, litter: bad, stuff: bad, call: bad, backup: { name: bad, phone: "" } });
  assert.equal(S.lockCodeSpots(s).length, 11);
  assert.deepEqual(S.lockCodeSpots(EXAMPLE), []);
});

test("曬出去的那張：後六碼、住址、大門號碼、鑰匙藏哪、沒冒號的 LINE ID 都擋", () => {
  const home = { ...S.newHome(), me: { name: "", phone: "0987-654-321" }, vet: { name: "", phone: "02-2345-6789" } };
  const leak = (t) => S.bragLeak(cat({ name: "咪", warns: [warn("會咬人", t)] }), home);
  for (const t of ["找不到我打 654321", "後六碼 654-321", "末五碼 54321", "0912，345，678", "0912/345/678", "0️⃣9️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣8️⃣", "⓪⑨①②③④⑤⑥⑦⑧", "零9一2三4五6七8", "加賴 meowmom12", "LINE meow_mom"]) assert.equal(leak(t), "contact", t);
  for (const t of ["我家在中正路 12 號 3 樓", "中山北路二段45巷6號", "民生街八號五樓", "文化路一段１００號", "從 12 號 5 樓跳出去", "B 棟 7 樓"]) assert.equal(leak(t), "address", t);
  for (const t of ["大門按 1234#", "樓下門 5678", "密碼一二三四", "密碼：零零七八", "2580#", "鑰匙放在門口地墊下", "信箱裡有備用鑰匙"]) assert.equal(leak(t), "lock", t);
  assert.equal(S.bragLeak(cat({ name: "咪", warns: [warn("住中正路", "12 號")] }), home), "address", "住址拆成兩條也算");
  for (const t of ["2025/12/25 領養的", "2019-05-03 生日", "7:30、19:30 會來討飯", "會把鑰匙叼去藏", "在馬路邊撿到的", "一路跑到 2 號貓砂盆", "從 3 樓跳到 2 樓", "密碼鎖難不倒牠", "會看 online game", "LINE 一響就衝過來", "掉了 100000 根毛", "數到一二三四五才停", "有 1234 種叫聲", "大門 10:30 會開", "愛走後巷"]) assert.equal(leak(t), null, t);
  assert.equal(S.leakInName(cat({ name: "654321" }), home), true);
});

test("怎麼開門：電話分機、日期、一般數量不會被當成密碼攔下來", () => {
  for (const t of ["02-2345-6789#123", "罐頭在大門旁邊，沒貨打 0912-345-678", "2027/2/4 開門讓牠看一下", "2027 年開門紅", "會開門 1000 次"]) assert.ok(!S.hasLockCode(t), t);
  assert.deepEqual(S.lockCodeSpots(sheet([cat()], { vet: { name: "醫院", phone: "02-2345-6789#123" } })), []);
});

// ─── 餵錯、漏掉 ────────────────────────────────────────
test("從 Word 貼上的隱形換行不能讓數字黏在一起", () => {
  for (const c of ["\u000b", "\u000c", "\u0085", "\u2028", "\u2029"]) {
    assert.equal(S.tidy(`每次 1${c}2 天一次`), "每次 1\n2 天一次", c.codePointAt(0).toString(16));
    assert.equal(S.oneLine(`1${c}2 顆`), "1 2 顆");
  }
});

test("少寫一項就提醒那一項：只寫半顆沒寫是什麼、沒寫幾點、沒寫份量，一起出現", () => {
  const say = (meals) => S.todosOf(sheet([cat({ name: "咪", photoId: "p", warns: [warn("會咬")], meals })], { me: { name: "", phone: "0900-000-000" } })).map((t) => t.label);
  assert.deepEqual(say([meal("07:30", "", "半顆")]), ["咪有一餐沒寫吃什麼"]);
  assert.deepEqual(say([meal("", "罐頭", "半罐"), meal("07:30", "藥", ""), meal("09:00", "藥", "")]), ["咪有一餐沒寫幾點", "咪有 2 餐沒寫份量"]);
});

test("寫到滿的格子會提醒看最後一句，沒滿不吵", () => {
  const full = "藥".repeat(S.MAX.care);
  const base = { name: "咪", photoId: "p", warns: [warn("會咬")], meals: [meal("07:00", "罐", "半")] };
  const say = (c, h = {}) => S.todosOf(sheet([cat({ ...base, ...c })], { me: { name: "", phone: "0900-000-000" }, ...h })).map((t) => t.field);
  assert.deepEqual(say({ care: full }), ["care"]);
  assert.deepEqual(say({ care: full.slice(1) }), []);
  assert.deepEqual(say({ meals: [meal("07:00", "罐", "半".repeat(S.MAX.amount))] }), ["meals"]);
  assert.deepEqual(say({}, { call: "吐".repeat(S.MAX.call) }), ["call"]);
});

test("沿用上次的單子，日期過了會提醒；今天才回家不算", () => {
  const c = cat({ name: "咪", photoId: "p", warns: [warn("會咬")], meals: [meal("07:00", "罐", "半")] });
  const say = (h, now) => S.todosOf(sheet([c], { me: { name: "", phone: "0900-000-000" }, ...h }), now).map((t) => t.label);
  assert.deepEqual(say({ from: "2027-02-04", to: "2027-02-08" }, "2027-02-09"), ["日期已經過了，是上次的嗎？"]);
  assert.deepEqual(say({ from: "2027-02-04", to: "2027-02-08" }, "2027-02-08"), []);
  assert.deepEqual(say({ from: "2027-02-08", to: "2027-02-04" }, "2028-01-01"), ["回家日期比出門早，先不印日期"]);
  assert.match(S.today(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(S.daysOf({ from: "2026-12-30", to: "2027-01-20" }), 22);
});

test("程式裡沒有任何會連出去的寫法", () => {
  for (const f of fs.readdirSync(APP).filter((f) => /\.tsx?$/.test(f))) {
    assert.doesNotMatch(read(f), /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|new Worker|innerHTML|document\.cookie/, f);
  }
  const page = read("page.tsx");
  assert.match(page, /"connect-src 'self'"/);
  assert.match(page, /"form-action 'none'"/);
});

test("飼主打的字不用雲端字型，不然瀏覽器會為了那幾個字去 Google 下載", () => {
  const css = read("cat-sitter.css");
  const user = read("draw.ts").match(/USER_FONT = '([^']+)'/)[1];
  for (const t of [user, ...[...css.matchAll(/font-family:([^;]+);/g)].map((m) => m[1])]) assert.doesNotMatch(t, /Noto Sans TC|Noto Serif TC|Source Sans|--font/, t);
});

// ─── 讀回存檔 ─────────────────────────────────────────
test("存了再讀，一個字都不差", () => {
  assert.deepEqual(S.parseSheet(JSON.stringify(EXAMPLE)), EXAMPLE);
  const s = S.newSheet();
  assert.deepEqual(S.parseSheet(JSON.stringify(s)), s);
});

test("壞掉的存檔不會讓頁面打不開", () => {
  for (const t of [null, "", "{", "null", "1", "[]", "{}", '{"cats":[]}', '{"cats":"x"}']) assert.equal(S.parseSheet(t), null, String(t));
  const s = S.parseSheet(JSON.stringify({ cats: [null, 3, { name: 5, meals: "x", warns: [{ kind: "nope", text: "嗨" }], crop: { x: 99, y: "a", zoom: null }, coat: "toString" }], home: { from: "明天", me: 7 } }));
  assert.equal(s.cats.length, 3);
  assert.deepEqual(s.cats[2].crop, { x: 1, y: 0.5, zoom: 1 });
  assert.equal(s.cats[2].warns[0].kind, "own");
  assert.ok(s.cats[2].coat in COATS);
  assert.equal(s.home.from, "");
  const dup = S.parseSheet(JSON.stringify({ cats: [{ id: "a", name: "一" }, { id: "a", name: "二" }] }));
  assert.notEqual(dup.cats[0].id, dup.cats[1].id, "編號重複會讓兩隻貓混在一起");
  const odd = S.parseSheet(JSON.stringify({ cats: [{ warns: [{ kind: "constructor", text: "嗨" }] }] }));
  assert.equal(odd.cats[0].warns[0].kind, "own");
});

test("看不見的字收掉，半個表情符號不留", () => {
  assert.equal(S.tidy("  嗨\u200b\u202e\u0007 \r\n\r\n\r\n 你好\ud83d "), "嗨\n 你好");
  assert.equal(S.oneLine("一\n二\n\n三"), "一 二 三");
  assert.equal(S.tidy("👨‍👩‍👧 🇹🇼"), "👨‍👩‍👧 🇹🇼", "一家人和國旗要完整");
});

test("還空著的：只提醒，先問最要緊的", () => {
  const must = S.todosOf(S.newSheet()).filter((t) => t.must).map((t) => t.field);
  assert.deepEqual(must, ["name", "meals", "me"]);
  const c = cat({ name: "咪", photoId: "p", meals: [meal("07:00", "罐", "半")], warns: [warn("會咬")] });
  assert.deepEqual(S.todosOf(sheet([c], { me: { name: "", phone: "0900-000-000" } })), []);
  assert.ok(S.isBlank(S.newSheet()));
  assert.ok(!S.isBlank(sheet([c])));
});

// ─── 換行 ─────────────────────────────────────────────
const wide = (s) => T.letters(s).reduce((n, g) => n + (/^[\x20-\x7e]$/.test(g) ? 5 : 10), 0);
test("整張空白就不說好了：說哪一張還空著、先填哪一格", () => {
  const e = (cats, h) => S.emptyOf(sheet(cats, h));
  const blank = () => cat({ meals: [meal("", "", "")] });
  assert.deepEqual([e([blank()]).title, e([blank()]).button, e([blank()]).nothing], ["這張還是空的", "去寫名字", true]);
  assert.equal(e([cat({ name: "  ", care: "\n", meals: [meal("", " ", "")] })]).title, "這張還是空的", "只打空白也算沒寫");
  const phone = e([blank()], { me: { name: "", phone: "0900-000-000" } });
  assert.deepEqual([phone.title, phone.all, phone.nothing], ["貓的資料還是空的", true, false], "電話寫了，就不能說整張都空");
  assert.equal(e([blank(), blank()]).title, "這 2 隻都還是空的");
  const some = [cat({ name: "咪" }), blank(), cat({ name: "喵" }), blank()];
  const got = e(some);
  assert.deepEqual([got.title, got.button, got.cat, got.all], ["第 2、4 隻還是空的", "去寫第 2 隻的名字", some[1].id, false]);
  for (const one of [{ name: "咪" }, { photoId: "p" }, { care: "吃藥" }, { hide: "床底" }, { look: "白的" }, { warns: [warn("會咬")] }, { meals: [meal("07:00", "", "")] }]) {
    assert.equal(e([cat({ meals: [meal("", "", "")], ...one })]), null, JSON.stringify(one));
  }
});

test("換行一個字都不掉，也不超出去", () => {
  const all = [
    "看".repeat(200), "a".repeat(200), "！".repeat(60), "👨‍👩‍👧‍👦".repeat(30), "一句。兩句，三句！".repeat(9), "https://example.com/very/long/path?x=1 然後呢", "「『（".repeat(20), " 前面空格\n\n中間空行\n尾巴",
    ...Object.values(WARN_KINDS).flatMap((k) => [k.text, k.tip]),
  ];
  for (const t of all) for (const w of [40, 95, 100, 230, 610]) for (const f of [T.wrap, T.wrapPhrase]) {
    const lines = f(t, w, wide);
    assert.equal(lines.join("").replace(/\s/g, ""), t.replace(/\s/g, ""), `${w} ${t.slice(0, 12)}`);
    for (const l of lines) assert.ok(wide(l) <= w, `${w}：${l}`);
  }
});

test("標點不站行首，英文和電話不從中間斷，短句斷在標點後", () => {
  for (const l of T.wrap("牠會開門，真的，不是開玩笑。", 65, wide).slice(1)) assert.doesNotMatch(l, /^[，。]/);
  assert.ok(T.wrap("打這支 0900-000-000 找我", 100, wide).some((l) => l.includes("0900-000-000")));
  assert.deepEqual(T.wrapPhrase("會開門。開了又不出去，就坐在門口看你。", 130, wide), ["會開門。開了又不出去，", "就坐在門口看你。"]);
});

// ─── PDF ──────────────────────────────────────────────
test("PDF：一張圖一頁，位置表對得上，裡面沒有名字和時間", () => {
  const pages = [1, 2, 3].map((n) => ({ jpeg: new Uint8Array([0xff, 0xd8, n, 0xff, 0xd9]), w: 10, h: 14 }));
  const raw = Buffer.from(makePdf(pages)).toString("latin1");
  assert.ok(raw.startsWith("%PDF-1.4") && raw.trimEnd().endsWith("%%EOF"));
  assert.equal(raw.match(/\/Type \/Page /g).length, 3);
  const start = Number(raw.match(/startxref\n(\d+)/)[1]);
  assert.equal(raw.slice(start, start + 4), "xref");
  [...raw.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.ok(raw.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`), `第 ${i + 1} 個`));
  assert.doesNotMatch(raw, /\/(Author|Title|Creator|Producer|CreationDate|Info)\b/);
});

// ─── 素材 ─────────────────────────────────────────────
test("圖上的固定用字都在標題字型的清單裡，圖案和說明一個不缺", () => {
  const have = new Set(SIGN_TEXT + SIGN_UI);
  const signs = [];
  for (const f of ["draw.ts", "Fill.tsx", "CatSitter.tsx", "page.tsx", "sheet.ts"]) {
    const src = read(f);
    for (const m of src.matchAll(/className="[^"]*cs-sign"[^>]*>(?:<Icon[^>]*\/>)?([^<{]+)</g)) signs.push(m[1]);
    for (const m of src.matchAll(/heading\(p, "[a-z]+", "([^"]+)"/g)) signs.push(m[1]);
    for (const m of src.matchAll(/p\.pill\("([^"]+)"/g)) signs.push(m[1]);
  }
  assert.ok(signs.length > 10, `只找到 ${signs.length} 個標題`);
  for (const t of [...signs, S.TITLE]) for (const c of t.trim()) assert.ok(have.has(c), `「${t}」的「${c}」不在 sign.ts，要補上再跑 font`);
  for (const k of Object.keys(WARN_KINDS)) assert.ok(ICONS[k]?.length, k);
});

test("四張貓圖都在，花色不重複，範例沒有真的電話", async () => {
  assert.deepEqual(Object.fromEntries(Object.entries(HOUSE_CATS).map(([name, id]) => [name, COATS[id].label])), { 蠻尼: "白灰長毛", 小加: "棕色虎斑", 柚子: "奶油色", 黏黏: "橘白" });
  assert.deepEqual(Object.keys(COATS).map(houseName), ["蠻尼", "小加", "黏黏", "柚子"]);
  for (const { src } of Object.values(COATS)) {
    const m = await sharp(path.join(ROOT, "public", src)).metadata();
    assert.equal(m.width, m.height, src);
    assert.ok(m.width >= 800, src);
  }
  const share = await sharp(path.join(ROOT, "public/images/cat-sitter/share.png")).metadata();
  assert.deepEqual([share.width, share.height], [1200, 630]);
  for (const p of [EXAMPLE.home.me, EXAMPLE.home.backup, EXAMPLE.home.vet]) assert.match(p.phone, /^0\d-?0{2,}|^0900-000-/);
});

test("現成的警告放得進欄位，不碰用藥和看診", () => {
  for (const [k, w] of Object.entries(WARN_KINDS)) {
    assert.ok(w.text.length <= S.MAX.warn && w.tip.length <= S.MAX.tip, k);
    assert.doesNotMatch(w.text + w.tip + w.label, /藥|劑量|診斷|治療|症狀|就醫/, k);
  }
});
