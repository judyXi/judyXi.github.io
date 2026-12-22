// 「行動電源能不能上飛機？」的檢查：node --test scripts/power-bank.test.mjs
// 預期答案照官方條文列，條文出處寫在每一題後面，改規定時先改這裡。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("./") && ctx.parentURL?.includes("/app/power-bank/")) {
      const f = `${fileURLToPath(new URL(spec, ctx.parentURL))}.ts`;
      if (fs.existsSync(f)) return { url: pathToFileURL(f).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
const at = (f) => import(pathToFileURL(path.join(ROOT, "app", "power-bank", f)).href);
const { EMPTY, capacity, check, formatWh, needsWhen, numberGap, readMah, readVolt, readWh, shareText, unread } = await at("check.ts");
const { AIRLINES, DESTS, MYTHS, SOURCES, TIMELINE } = await at("rules.ts");

const good = { ...EMPTY, shell: "good", dest: "jp", airline: "jl" };
const wh = (n, more = {}) => check({ ...good, wh: String(n), ...more });
const mah = (m, v, more = {}) => check({ ...good, mode: "mah", mah: String(m), volt: String(v), ...more });

// ── 官方條文 → 預期答案 ───────────────────────────────

test("剛好 100 Wh 可以帶（日航：100Wh 以下；民航局：100 以內）", () => {
  assert.equal(wh(100).level, "can");
  assert.equal(wh("99.9").level, "can");
  assert.equal(wh("37").level, "can");
});

test("略超過 100 Wh 絕不綠燈，元旦前要問、元旦起日航不收（日航 2026/12/9 公告）", () => {
  for (const n of ["100.001", "100.01", "100.4", "101", "111"]) {
    assert.equal(wh(n, { when: "before" }).level, "ask", n);
    assert.equal(wh(n, { when: "after" }).level, "no", n);
    assert.equal(wh(n, { when: "both" }).level, "no", n);
    const r = wh(n);
    assert.equal(r.level, "wait");
    assert.deepEqual(r.missing, ["when"], "日航元旦前後不同，要問哪天飛");
  }
});

test("剛好 160 可以申請，略超過 160 一律不行（民航局 2023/1/11）", () => {
  assert.equal(wh(160, { airline: "br", when: "before" }).level, "ask");
  assert.equal(wh("160.001", { airline: "br" }).level, "no");
  assert.equal(check({ ...EMPTY, wh: "160.001" }).level, "no", "不用填其他格就知道不行");
});

test("航空公司較嚴：華航、星宇、台灣虎航、華信、泰航、香港快運、泰國亞航、亞洲航空現在就不收超過 100 Wh", () => {
  for (const airline of ["ci", "jx", "it", "ae", "tg", "uo", "fd", "ak"]) {
    assert.equal(wh("100.01", { airline }).level, "no", airline);
    assert.equal(wh(100, { airline }).level, "can", airline);
  }
});

test("元旦前後：日航、全日空、樂桃、捷星日本從 1/1 起不收超過 100 Wh", () => {
  for (const airline of ["jl", "nh", "mm", "gk"]) {
    assert.equal(wh(120, { airline, when: "before" }).level, "ask", airline);
    assert.equal(wh(120, { airline, when: "after" }).level, "no", airline);
    assert.match(wh(120, { airline, when: "both" }).lead, /回程/);
    assert.equal(wh(90, { airline, when: "after" }).level, "can", airline);
  }
});

test("國泰原文是「低於 100 Wh」：剛好 100 要先問，99.9 可以", () => {
  assert.equal(wh(100, { airline: "cx" }).level, "ask");
  assert.equal(wh("99.9", { airline: "cx" }).level, "can");
});

test("還沒公告改變的（長榮等）和不在清單的：先問哪天飛，元旦起先當作不能帶（IATA 第 68 版 2.3.1.4、表 2.3.C）", () => {
  for (const airline of ["br", "b7", "ke", "oz", "7c", "lj", "tw", "sq", "tr", "mh", "vn", "cx", "other"]) {
    assert.deepEqual(wh(120, { airline }).missing, ["when"], airline);
    const before = wh(120, { airline, when: "before" });
    assert.equal(before.level, "ask", airline);
    assert.equal(before.title, "先問航空公司", airline);
    for (const when of ["after", "both"]) {
      const r = wh(120, { airline, when });
      assert.equal(r.level, "ask", airline);
      assert.equal(r.title, "先當作不能帶", airline);
      assert.match(r.lead, /IATA 新版規則禁止.*不然別帶/, `${airline}：第一句就要講清楚`);
      assert.doesNotMatch(r.lead, /要航空公司同意才能帶/, airline);
      assert.match(r.question, /2027\/1\/1 起還收超過 100 Wh/, airline);
      assert.match(shareText({ ...good, wh: "120", airline, when }, r), /先當作不能帶.*不然別帶/, airline);
    }
  }
  assert.equal(needsWhen({ ...good, wh: "120", airline: "ci" }), false, "華航現在就不收，不用多問一題");
  assert.equal(needsWhen({ ...good, wh: "100", airline: "br" }), false);
});

test("沒直接讀到官方原文的（泰國民航局、韓亞、濟州、真航空）：不給綠燈，寫明要再問航空公司", () => {
  assert.deepEqual(Object.keys(SOURCES).filter(unread).sort(), ["7c", "caat", "lj", "oz"]);
  for (const airline of ["oz", "7c", "lj"]) {
    const r = wh(74, { dest: "kr", airline });
    assert.equal(r.level, "ask", airline);
    assert.match(r.lead, /沒直接讀到官方原文.*再問一次/, airline);
  }
  const th = wh(74, { dest: "th", airline: "ci" });
  assert.equal(th.level, "ask");
  assert.match(th.lead, /泰國民航局.*沒直接讀到官方原文.*再問一次航空公司/);
  assert.equal(wh(74, { dest: "kr", airline: "ke" }).level, "can", "大韓的公告直接讀到了");
});

test("沒印 Wh：算得出容量也不放行（長榮、虎航：無明確標示一律禁止；高雄機場：標示要清晰）", () => {
  for (const { id } of AIRLINES) {
    const r = mah(20000, 3.7, { airline: id });
    assert.notEqual(r.level, "can", id);
    assert.equal(r.level, id === "cx" ? "no" : "ask", id);
  }
  assert.match(mah(20000, 3.7).question, /20000 mAh、3.7 V，換算是 74 Wh/);
});

test("標示磨損、鼓起、召回：不管容量多小、搭哪家，都不行（高雄機場公告）", () => {
  for (const shell of ["worn", "bad"]) {
    assert.equal(wh(10, { shell }).level, "no");
    assert.equal(check({ ...EMPTY, shell }).level, "no", "數字看不清時不用填也有答案");
  }
});

test("數量：每人最多 2 個，用總數和人數算（民航局 2026/4/2）", () => {
  assert.equal(wh(37, { people: 1, units: 2 }).level, "can");
  const three = wh(37, { people: 1, units: 3 });
  assert.equal(three.level, "no");
  assert.equal(three.title, "不能全帶");
  assert.match(three.lead, /你有 3 個，要留 1 個在家/);
  assert.match(wh(37, { people: 2, units: 5 }).lead, /你們有 5 個/);
  assert.equal(wh(37, { people: 2, units: 4 }).level, "can");
  assert.equal(wh(37, { people: 2, units: 5 }).level, "no");
  assert.equal(wh(120, { airline: "br", when: "before", people: 1, units: 2 }).level, "ask");
});

test("中國大陸：現行和草案分開（2014 公告、2025/6 緊急通知、2026/12/11 徵求意見稿）", () => {
  const cn = { dest: "cn", airline: "br" };
  assert.deepEqual(wh(37, cn).missing, ["ccc"]);
  assert.deepEqual(wh(37, { ...cn, ccc: "no" }).missing, ["inland"]);
  assert.equal(wh(37, { ...cn, ccc: "no", inland: "yes" }).level, "no", "境內航班沒 3C 現在就禁");
  for (const when of [null, "before", "after", "both"]) {
    const r = wh(37, { ...cn, ccc: "no", inland: "no", when });
    assert.equal(r.level, "ask", `草案施行日寫「2026 年 x 月 x 日」，年底前也不能放行（${when}）`);
    assert.match(r.lead, /2026 年 x 月 x 日/);
    assert.match(r.question, /沒有清楚的 3C 標誌/, "問客服的話要講出沒有 3C，不然客服只看 Wh 就說可以");
  }
  assert.equal(wh(37, { ...cn, ccc: "yes" }).level, "can");
  assert.doesNotMatch(wh(37, { dest: "th", ccc: "no" }).question, /3C/, "改去別的地方就不提 3C");
  assert.equal(mah(20000, 3.7, { ...cn, ccc: "yes" }).level, "ask");
  assert.equal(mah(20000, "", { ...cn, ccc: "yes", noVolt: true }).level, "no", "算不出來的嚴禁攜帶");
});

test("查不到的國家、不在清單的航空公司，最多只到「先問」", () => {
  assert.equal(wh(37, { dest: "other" }).level, "ask");
  assert.equal(wh(37, { airline: "other" }).level, "ask");
  assert.match(wh(37, { dest: "other" }).reasons[0].text, /沒有查到/);
});

// ── 電壓、四捨五入、亂填 ──────────────────────────────

test("外殼同時印 3.7V 和 5V：填 5V 會被擋下來，不會算成 100 Wh", () => {
  for (const v of ["5", "5V", "5.0", "9", "10", "11", "12", "15", "16", "18", "19", "20", "28", "36", "5.1", "４.２", "4.35"]) {
    assert.equal(readVolt(v).state, "bad", v);
    assert.equal(capacity({ ...EMPTY, mode: "mah", mah: "20000", volt: v }), null, v);
  }
  for (const v of ["3", "3.0", "3.1"]) assert.equal(readVolt(v).state, "bad", `${v}：把 3.7 抄成 3 會少算兩成`);
  for (const v of ["3.6", "3.7", "3.7V", "３．７", "3.85", "3.87", "7.4", "14.8", "3.2"]) assert.equal(readVolt(v).state, "ok", v);
  assert.equal(formatWh(capacity({ ...EMPTY, mode: "mah", mah: "20000", volt: "3.7" })), "74");
});

test("只有 mAh：缺電壓就說電壓，缺容量就說容量，舉的範圍自己要收得下", () => {
  const gap = (m, v, more = {}) => numberGap({ ...EMPTY, mode: "mah", mah: m, volt: v, ...more });
  assert.deepEqual([gap("20000", "").name, gap("20000", "").at], ["外殼上的電壓", 1]);
  assert.equal(gap("20000", "5").name, "外殼上的電壓", "填成輸出的 5V，還是缺電壓");
  assert.deepEqual([gap("", "3.7").name, gap("", "3.7").at], ["外殼上的容量", 0]);
  assert.equal(gap("", "", { noVolt: true }).name, "外殼上的容量", "已經說找不到電壓，就只缺容量");
  assert.equal(gap("", "").name, "外殼上的容量和電壓");
  assert.equal(numberGap(EMPTY).name, "外殼上的數字");
  const range = gap("20000", "").more.match(/\d\.\d/g);
  assert.equal(range.length, 2);
  for (const v of range) assert.equal(readVolt(v).state, "ok", v);
  assert.ok(mah("20000", "").missing.includes("number") && !mah("20000", "3.7").missing.includes("number"));
});

test("只有輸出電壓：不猜 3.7，也不給容量，更不放行", () => {
  const r = mah(10000, "", { noVolt: true, airline: "br" });
  assert.equal(r.level, "ask");
  assert.ok(!/37/.test(JSON.stringify(r)), "不能偷偷用 3.7 算");
  assert.equal(mah(10000, "", { noVolt: true, airline: "jl" }).level, "no", "日航：確認不了 Wh 不能載");
  assert.equal(mah(10000, "", { noVolt: true, airline: "tg" }).level, "no", "泰航：容量不明的禁止");
  assert.equal(mah(10000, "").level, "wait", "沒勾也沒填，就還不能給答案");
  assert.equal(capacity({ ...EMPTY, mode: "mah", mah: "10000", volt: "3.7", noVolt: true }), null);
});

test("四捨五入不會讓超標的過關，也不會顯示成剛好 100", () => {
  assert.equal(mah(27028, 3.7, { airline: "ci" }).level, "no", "100.0036");
  assert.equal(formatWh(27028 * 3700), "100.0036");
  assert.equal(formatWh(27027 * 3700), "99.9999");
  assert.equal(mah(27027, 3.7, { airline: "ci" }).level, "ask", "沒超過，但沒印 Wh");
  assert.equal(formatWh(160_000_100), "160.0001");
  assert.equal(formatWh(159_960_000), "159.96");
  assert.equal(formatWh(38_692_500), "38.7");
  // 每一個整數 mAh 都掃過：顯示的數字和真正的判斷不能打架
  for (const v of [3600, 3700, 3850, 3870, 7400]) {
    for (let m = 10000; m <= 45000; m++) {
      const shown = Number(formatWh(m * v));
      for (const l of [100, 160]) assert.equal(shown <= l, m * v <= l * 1e6, `${m} × ${v}`);
    }
  }
});

test("看得懂各種寫法，看不懂的不硬算", () => {
  const ok = (f) => (f.state === "ok" ? f.milli : f.state);
  assert.equal(ok(readMah("20,000 mAh")), 20_000_000);
  assert.equal(ok(readMah("２００００")), 20_000_000);
  assert.equal(ok(readMah("20Ah")), 20_000_000);
  assert.equal(ok(readWh(" 74 Wh ")), 74_000);
  assert.equal(ok(readWh("74瓦時")), 74_000);
  for (const s of ["", "   ", "\u200b", "　"]) assert.equal(readWh(s).state, "empty");
  for (const s of ["🔋", "七十四", "74/37", "-74", "1e3", "99,9", "1.2.3", "0", "3.7", "5", "9".repeat(40), "74".repeat(9), "<b>"]) {
    assert.equal(readWh(s).state, "bad", s);
  }
  for (const s of ["20", "999", "0", "3.7", "20000.5", "99999999", "10000mAh/37Wh", "🔋🔋"]) assert.equal(readMah(s).state, "bad", s);
  for (const s of ["3,7", "0", "1", "100", "三點七", "3.7.7"]) assert.equal(readVolt(s).state, "bad", s);
});

test("W 不是 Wh：65W 擋下來；只填 65 也要請他再看一眼", () => {
  for (const s of ["65W", "100 W", "２２.５Ｗ", "65瓦"]) {
    assert.equal(readWh(s).state, "bad", s);
    assert.match(readWh(s).msg, /充電速度/, s);
  }
  for (const s of ["65", "100", "22.5", "120"]) assert.match(readWh(s).note, /不是 .* W 吧/, s);
  for (const s of ["65Wh", "74", "37", "99.9", "96.2"]) assert.equal(readWh(s).note, undefined, s);
});

test("整行抄下來：挑出 Wh 前面的數字，不會換成一串壞掉的 mAh", () => {
  for (const s of ["74Wh 20000mAh", "20000mAh 3.7V（74Wh）", "20000mAh/74Wh"]) assert.deepEqual(readWh(s).fix.patch, { wh: "74" }, s);
  assert.equal(readWh("3.7V20000mAh").fix, undefined);
  assert.equal(readWh("74.").milli, 74_000, "小數點剛打下去，不要先跳錯");
});

test("把 mAh 打進 Wh 那格，會帶他換過去，不會說 20000 Wh 不能帶", () => {
  const f = readWh("20000");
  assert.equal(f.state, "bad");
  assert.deepEqual(f.fix.patch, { mode: "mah", mah: "20000", wh: "" });
  assert.equal(readWh("1024Wh").state, "ok");
  assert.equal(readMah("20").fix.patch.mah, "20000");
});

// ── 整體 ──────────────────────────────────────────────

test("全部組合跑一遍：綠燈一定同時符合全部條件，缺資料一定不是綠燈", () => {
  let green = 0;
  const caps = [
    { mode: "wh", wh: "37" }, { mode: "wh", wh: "100" }, { mode: "wh", wh: "100.01" }, { mode: "wh", wh: "160" }, { mode: "wh", wh: "161" }, { mode: "wh", wh: "" },
    { mode: "mah", mah: "20000", volt: "3.7" }, { mode: "mah", mah: "30000", volt: "3.7" }, { mode: "mah", mah: "20000", volt: "5" }, { mode: "mah", mah: "20000", noVolt: true }, { mode: "mah" },
  ];
  for (const cap of caps) for (const shell of [null, "good", "worn", "bad"]) for (const dest of [null, "other", ...DESTS.map((d) => d.id)])
    for (const airline of [null, "other", ...AIRLINES.map((x) => x.id)]) for (const when of [null, "before", "after", "both"])
      for (const [ccc, inland] of [[null, null], ["yes", null], ["no", null], ["no", "yes"], ["no", "no"]]) for (const units of [1, 3]) {
        const a = { ...EMPTY, ...cap, shell, dest, airline, when, ccc, inland, units };
        const r = check(a);
        assert.ok(r.title && (r.level === "wait" || r.lead));
        assert.equal(!!r.question, r.level === "ask");
        if (r.level === "can") {
          green++;
          assert.ok(a.mode === "wh" && ["37", "100"].includes(a.wh) && shell === "good" && dest && dest !== "other" && airline && airline !== "other" && units <= 2);
          assert.ok(![...DESTS.find((d) => d.id === dest).src, AIRLINES.find((x) => x.id === airline).src].some(unread), `${dest} ${airline} 沒讀到原文`);
          assert.ok(!(dest === "cn" && ccc !== "yes"));
        }
        if (!needsWhen(a)) assert.equal(check({ ...a, when: null }).level === "wait", r.level === "wait");
      }
  assert.ok(green > 0);
});

test("每條規定都有出處，連結是 https，航空公司和地點都接得上", () => {
  for (const [id, s] of Object.entries(SOURCES)) assert.match(s.url, /^https:\/\//, id);
  const ids = new Set(AIRLINES.map((x) => x.id));
  assert.equal(ids.size, AIRLINES.length);
  for (const d of DESTS) {
    assert.ok(d.src.length && d.rule.startsWith(d.id === "cn" ? "大陸" : d.id === "tw" ? "台灣" : d.name), d.id);
    for (const x of d.airlines) assert.ok(ids.has(x), `${d.id} ${x}`);
  }
  for (const x of [...TIMELINE, ...MYTHS]) assert.ok(x.src.length);
  const used = JSON.stringify([AIRLINES, DESTS, TIMELINE, MYTHS]) + fs.readFileSync(path.join(ROOT, "app/power-bank/check.ts"), "utf8");
  for (const id of Object.keys(SOURCES)) assert.ok(used.includes(`"${id}"`), `${id} 沒有用到`);
});

test("規定表的事實：對得上官方原文（2026-12-23 重查）", () => {
  const air = Object.fromEntries(AIRLINES.map((x) => [x.id, x]));
  // 華航、星宇、台灣虎航、華信的官網都另外列「行動電源」一格：≤100 可以、超過禁止
  for (const id of ["ci", "jx", "it", "ae", "uo", "tg", "fd", "ak"]) assert.deepEqual([air[id].now, air[id].later], ["no", "no"], id);
  for (const id of ["jl", "nh", "mm", "gk"]) assert.deepEqual([air[id].now, air[id].later], ["apply", "no"], id);
  assert.match(air.tw.name, /泰瑞/, "德威 2026/9/10 起改名泰瑞");
  assert.match(DESTS.find((d) => d.id === "ph").rule, /每人最多 2 個/, "菲律賓 MC 025-2026");
  assert.match(SOURCES.nh.url, /baggage\/international/, "全日空的 100 Wh 寫在行李頁，不在公告那篇");
  const draft = TIMELINE.find((t) => t.state === "還只是草案");
  assert.match(draft.body, /施行日寫「2026 年 x 月 x 日」.*新國標，日期寫「2027 年 x 月 x 日」/);
});

test("分享縮圖是 1200×630，跟頁面寫的一樣", () => {
  const png = fs.readFileSync(path.join(ROOT, "public/images/power-bank/share.png"));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.match(fs.readFileSync(path.join(ROOT, "app/power-bank/page.tsx"), "utf8"), /images\/power-bank\/share\.png",\s+width: 1200,\s+height: 630/);
});

test("傳給旅伴的字帶著結論、查證日和網址", () => {
  const a = { ...good, wh: "74" };
  assert.match(shareText(a, check(a)), /74 Wh.*可以帶.*2026\/12\/23[\s\S]*https:\/\/judyxi\.github\.io\/power-bank$/);
});

// 要擋的字放在專案外的文字檔，一行一個，用環境變數 PRIVATE_WORDS 指過去；沒有檔案就略過
const wordFile = process.env.PRIVATE_WORDS;
test("公開的檔案沒有不該出現的字", { skip: !(wordFile && fs.existsSync(wordFile)) && "沒有給 PRIVATE_WORDS" }, () => {
  const words = fs.readFileSync(wordFile, "utf8").split(/\r?\n/).map((w) => w.trim()).filter(Boolean);
  assert.ok(words.length, "檔案是空的");
  const files = ["app/power-bank", "scripts"].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).map((f) => `${d}/${f}`)).filter((f) => f.includes("power-bank"));
  assert.ok(files.includes("app/power-bank/rules.ts") && files.includes("scripts/power-bank.test.mjs"));
  for (const f of files) {
    const text = fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.ok(!words.some((w) => text.includes(w)), f);
  }
});
