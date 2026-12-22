// node --test scripts/long-weekend/unit.test.mjs
// 逐日核對官方日曆、手算案例、開賣日、付款期限、行事曆檔。測試用的假日期只出現在這裡。
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { calendar as C, plan as P, trains as T, pay as Y, ics as I, share as S } from "./ts.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..", "..");
const { day, iso, label } = C;
const TODAY = day("2026-12-23");
const at = (s) => Date.parse(`${s}+08:00`);
const short = (list) => list.map((d) => iso(d).slice(5)).join(" ");

// ── 放假日 ──────────────────────────────────────────────
const csv = fs.readFileSync(path.join(HERE, "dgpa-116.csv"), "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/).slice(1).map((l) => l.split(","));

test("人事總處 CSV 365 天，逐日的放假、星期、假名都一樣", () => {
  assert.equal(csv.length, 365);
  for (const [d, week, off, name] of csv) {
    const x = day(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`);
    assert.equal(C.weekChar(x), week, d);
    assert.equal(C.isOff(x), off === "2", d);
    assert.equal(C.holidayName(x) ?? "", (name ?? "").trim(), d);
  }
});
test("全年放 121 天，沒有補班", () => {
  assert.equal(csv.filter((r) => r[2] === "2").length, C.DGPA.days);
  assert.equal(csv.filter((r) => r[2] === "0" && "六日".includes(r[1])).length, C.DGPA.makeUpDays);
});
test("9 個 3 天以上連假的起訖，跟逐日資料算出來的一樣", () => {
  const runs = [];
  for (let d = C.FIRST; d <= C.EDGE; d++) {
    if (!C.isOff(d)) continue;
    const s = d;
    while (d + 1 <= C.EDGE && C.isOff(d + 1)) d++;
    if (d - s + 1 >= 3) runs.push([s, d]);
  }
  assert.deepEqual(C.LONG_HOLIDAYS.map((h) => [h.start, h.end]), runs);
  assert.equal(runs.length, 9);
});

// ── 請假 ────────────────────────────────────────────────
const one = (n) => P.makePlan("long", n, TODAY);
test("零天特休：不排、不當機", () => {
  for (const s of P.STYLES) assert.deepEqual(P.makePlan(s.id, 0, TODAY).breaks, []);
});
test("手算：請 5 休 16，1/30 到 2/14，跨月", () => {
  const [b] = one(5).breaks;
  assert.deepEqual([iso(b.start), iso(b.end), P.lengthOf(b)], ["2027-01-30", "2027-02-14", 16]);
  assert.equal(short(b.leaves), "02-01 02-02 02-03 02-11 02-12");
});
test("手算：請 2 休 11、清明請 3 休 9、12/27 請 4 休 10 跨到 2028", () => {
  assert.equal(P.lengthOf(one(2).breaks[0]), 11);
  const tomb = P.breaksFrom(["2027-03-31", "2027-04-01", "2027-04-02"].map(day))[0];
  assert.deepEqual([iso(tomb.start), iso(tomb.end), P.lengthOf(tomb)], ["2027-03-31", "2027-04-06", 7]);
  const tomb2 = P.breaksFrom(["2027-04-07", "2027-04-08", "2027-04-09"].map(day))[0];
  assert.deepEqual([iso(tomb2.start), iso(tomb2.end), P.lengthOf(tomb2)], ["2027-04-03", "2027-04-11", 9]);
  const year = P.breaksFrom(["2027-12-27", "2027-12-28", "2027-12-29", "2027-12-30"].map(day))[0];
  assert.deepEqual([iso(year.start), iso(year.end), P.lengthOf(year)], ["2027-12-24", "2028-01-02", 10]);
});
test("一次躺最久：1 到 30 天，跟「每個起訖都試一遍」的答案一樣長", () => {
  const sum = [0];
  for (let d = C.FIRST; d <= C.EDGE; d++) sum.push(sum.at(-1) + (C.isOff(d) ? 0 : 1));
  for (const today of [TODAY, day("2027-02-02"), day("2027-07-15"), day("2027-12-28")]) {
    for (let n = 1; n <= P.MAX_LEAVE; n++) {
      let best = 0;
      for (let s = C.FIRST; s <= C.EDGE; s++)
        for (let e = s; e <= C.EDGE; e++) {
          const used = sum[e - C.FIRST + 1] - sum[s - C.FIRST];
          if (used > n) break;
          let ok = used > 0;
          for (let d = s; ok && d <= Math.min(e, today); d++) ok = C.isOff(d);
          if (ok) best = Math.max(best, e - s + 1);
        }
      const got = P.makePlan("long", n, today);
      assert.equal(got.breaks.length ? P.lengthOf(got.breaks[0]) : 0, best, `n=${n} today=${iso(today)}`);
    }
  }
});
test("手算：多躺幾次，請 1 天是 2/3 躺 8 天，請 5 天能躺 5 次", () => {
  const many = (n) => P.makePlan("many", n, TODAY).breaks;
  assert.deepEqual(many(1).map((b) => [short(b.leaves), P.lengthOf(b)]), [["02-03", 8]]);
  assert.deepEqual(many(2).map((b) => [short(b.leaves), P.lengthOf(b)]), [["02-03", 8], ["04-02", 5]]);
  // 1/4、2/3、2/26、4/2、9/27 各請一天：4＋8＋4＋5＋4
  assert.deepEqual(many(5).map(P.lengthOf), [4, 8, 4, 5, 4]);
  assert.equal(short(many(5).flatMap((b) => b.leaves)), "01-04 02-03 02-26 04-02 09-27");
});
// 上班日愛請哪天就請哪天，每個起訖都試，不限定要接滿兩個週末。這才問得出「真的最多幾次」
test("分段的兩種排法：次數真的最多；沒用到的假拿去多請，也只是一天換一天", () => {
  for (const today of [TODAY, day("2027-05-20"), day("2027-09-20")])
    for (const style of ["trip", "many"]) {
      const min = P.STYLES.find((s) => s.id === style).min;
      const spans = new Map();
      for (let s = C.FIRST; s <= C.EDGE; s++) {
        if (s > C.FIRST && C.isOff(s - 1)) continue;
        let used = 0, named = false;
        for (let e = s; e <= C.EDGE; e++) {
          if (C.isOff(e)) named ||= !!C.holidayName(e);
          else { used++; if (e <= today || e > C.LAST || used > 30) break; }
          if (used && named && !(e < C.EDGE && C.isOff(e + 1)) && e - s + 1 >= min) spans.set(s, [...(spans.get(s) ?? []), { e, used, len: e - s + 1 }]);
        }
      }
      const score = (x) => (style === "many" ? x[0] * 1e4 + x[1] : x[1] * 1e4 + x[0]);
      const best = [];
      for (let d = C.EDGE + 2; d >= C.FIRST; d--)
        best[d] = Array.from({ length: 31 }, (_, k) => {
          let top = best[d + 1]?.[k] ?? [0, 0];
          for (const w of spans.get(d) ?? []) {
            if (w.used > k) continue;
            const r = best[w.e + 2]?.[k - w.used] ?? [0, 0];
            const c = [r[0] + 1, r[1] + w.len];
            if (score(c) > score(top)) top = c;
          }
          return top;
        });
      for (let n = 1; n <= 30; n++) {
        const p = P.makePlan(style, n, today);
        const days = p.breaks.reduce((x, b) => x + P.lengthOf(b), 0);
        const [count, total] = best[C.FIRST][n];
        const at_ = `${style} n=${n} today=${iso(today)}`;
        if (style === "many") assert.equal(p.breaks.length, count, at_);
        assert.ok(total - days >= 0 && total - days <= p.left, `${at_}：最多 ${total} 天，頁面給 ${days} 天，剩 ${p.left} 天假`);
        // 段和段之間真的有上班，不然就該算同一段
        for (let i = 1; i < p.breaks.length; i++) assert.ok(p.breaks[i].start - p.breaks[i - 1].end >= 2, at_);
        assert.deepEqual(P.breaksFrom(p.leaves), p.breaks, at_);
      }
    }
});
test("建議的請假日：都是上班日、都在今天之後、不重複、不超過天數", () => {
  for (let today = TODAY; today <= C.LAST + 3; today += 9)
    for (const s of P.STYLES)
      for (const n of [1, 3, 7, 14, 30]) {
        const p = P.makePlan(s.id, n, today);
        assert.ok(p.leaves.every((d) => C.isWorkday(d) && d > today));
        assert.equal(new Set(p.leaves).size, p.leaves.length);
        assert.ok(p.used <= n && p.left >= 0);
        for (const b of p.breaks) assert.ok(P.lengthOf(b) >= s.min);
      }
});
test("天數不夠時，「最少要 N 天」真的排得出來，少一天就排不出來", () => {
  for (const s of ["trip", "many"]) {
    const n = P.fewest(s, TODAY);
    assert.ok(P.makePlan(s, n, TODAY).breaks.length > 0);
    assert.equal(P.makePlan(s, n - 1, TODAY).breaks.length, 0);
    assert.equal(P.fewest(s, C.LAST), null);
  }
});
test("天數欄位：亂打都有合理的數字或提示", () => {
  const cases = { 5: 5, "０５": 5, "5天": 5, " 7 ": 7, "-3": 0, "3.5": 3, 999: 30, 五: 5, 十: 10, 十五: 15, 二十三: 23, 兩天: 2, 零: 0, "": null, "😀": null, abc: null, "一二三": null };
  for (const [k, v] of Object.entries(cases)) assert.equal(P.readLeave(k).n, v, k);
  assert.ok(P.readLeave("9".repeat(5000)).n === 30);
  assert.ok(P.readLeave("😀").note && P.readLeave("3.5").note.includes("3"));
});
test("網址和存檔：亂改都不會壞，來回一致", () => {
  const s = { n: 7, mode: "mine", mine: [day("2027-02-11"), day("2027-02-12")] };
  assert.deepEqual(P.fromQuery(`?${P.toQuery(s)}`), s);
  assert.deepEqual(P.fromSaved(P.toSaved(s)), s);
  assert.equal(P.fromQuery("?fbclid=abc"), null);
  assert.deepEqual(P.fromQuery("?n=-1&m=<script>&d=0211"), { n: 5, mode: "long", mine: [] });
  assert.deepEqual(P.fromQuery("?n=999&m=mine&d=0206,0211,0211,9999,0230,x").mine.map(iso), ["2027-02-11"]);
  for (const bad of ["", "{", "null", "[]", "5", '{"n":"x","m":9,"d":{}}', '{"d":[null,1,"0211"]}']) assert.doesNotThrow(() => P.fromSaved(bad));
});

// ── 開賣日 ──────────────────────────────────────────────
// 從兩家官網的年度表抄下來的，跟 trains.ts 分開打，互相對
const THSR = `元旦 12/3 12/31-1/4|春節 1/5 2/2-2/11|228 1/29 2/26-3/2|清明 3/5 4/2-4/7|勞動節 4/1 4/29-5/3|國慶 9/10 10/8-10/12|光復節 9/24 10/22-10/26|行憲紀念日 11/25 12/23-12/27|2028 元旦 12/2 12/30-1/3`;
const TRA = (cny) => `元旦 12/1 12/29-1/4|春節 ${cny}|228 1/27 2/24-3/2|清明 3/3 3/31-4/7|勞動節 3/30 4/27-5/3|母親節 4/9 5/7-5/10|教師節 8/27 9/24-9/29|國慶 9/8 10/6-10/12|光復節 9/22 10/20-10/26|行憲紀念日 11/23 12/21-12/27|2028 元旦 11/30 12/28-1/3`;
const md = (d) => iso(d).slice(5).split("-").map(Number).join("/");
const table = (line) => T.rowsOf(line).filter((r) => r.opens !== null).map((r) => `${T.HOLIDAY_NAMES[r.holiday]} ${md(r.opens)} ${md(r.from)}-${md(r.to)}`).join("|");
test("開賣日跟官網年度表逐筆一樣", () => {
  assert.equal(table("thsr"), THSR);
  assert.equal(table("tra-west"), TRA("1/5 2/2-2/11"));
  assert.equal(table("tra-east"), TRA("1/4 2/1-2/11"));
});
test("沒公告的：狀態是還沒公告，沒有日期、沒有檔案", () => {
  const none = T.LINES.flatMap((l) => T.rowsOf(l.id)).filter((r) => r.opens === null);
  assert.deepEqual(none.map((r) => `${r.line} ${r.holiday}`), ["thsr mother", "thsr dragon", "thsr moon", "thsr teacher", "tra-west dragon", "tra-west moon", "tra-east dragon", "tra-east moon"]);
  const names = [...I.files(at("2026-12-01T00:00:00")).keys()];
  for (const r of none) {
    assert.equal(T.statusOf(r, NOW), "unknown");
    // 節日都過完了還寫「還沒公告」會很怪
    assert.equal(T.statusOf(r, C.taipeiMidnight(r.to + 1) - 1), "unknown");
    assert.equal(T.statusOf(r, C.taipeiMidnight(r.to + 1)), "over");
    assert.ok(!names.includes(`${r.line}-${r.holiday}.ics`));
  }
});
test("0:00 前一秒還沒開賣，0:00 整開賣，最後一天過完才結束", () => {
  const s = T.rowOf("thsr", "cny");
  assert.equal(T.statusOf(s, at("2027-01-04T23:59:59")), "waiting");
  assert.equal(T.statusOf(s, at("2027-01-05T00:00:00")), "open");
  assert.equal(T.statusOf(s, at("2027-02-11T23:59:59")), "open");
  assert.equal(T.statusOf(s, at("2027-02-12T00:00:00")), "over");
  assert.equal(T.nightBefore(s), "1/4（一）晚上過 12 點");
});
test("1/4 白天要提醒的是今晚的高鐵，不是凌晨已經開的台鐵東部", () => {
  const ids = (list) => list.map((s) => s.line).sort().join();
  assert.equal(ids(T.justOpened(at("2027-01-04T00:00:00"))), "tra-east");
  assert.equal(ids(T.justOpened(at("2027-01-04T09:00:00"))), "");
  assert.equal(ids(T.nextSales(at("2027-01-04T09:00:00"))), "thsr,tra-west");
});
test("選搭車日：還沒公告的節日當天要認得，不能說成平常日", () => {
  const find = (l, d) => { const r = T.rowForTrip(l, day(d)); return r && `${r.holiday} ${r.opens === null ? "?" : iso(r.opens)}`; };
  assert.equal(find("thsr", "2027-06-09"), "dragon ?");
  assert.equal(find("thsr", "2027-05-09"), "mother ?");
  assert.equal(find("tra-west", "2027-05-09"), "mother 2027-04-09");
  assert.equal(find("tra-east", "2027-02-01"), "cny 2027-01-04");
  assert.equal(find("tra-west", "2027-02-01"), undefined);
  assert.equal(find("thsr", "2027-03-15"), undefined);
});
test("開賣當天打開頁面，先看到的是剛開賣的那一檔，隔天才換下一檔", () => {
  const first = (l, s) => T.firstHoliday(l, at(s));
  assert.equal(first("thsr", "2027-01-04T23:59:59"), "cny");
  assert.equal(first("thsr", "2027-01-05T00:00:00"), "cny");
  assert.equal(first("thsr", "2027-01-05T23:59:59"), "cny");
  assert.equal(first("thsr", "2027-01-06T00:00:00"), "peace");
  assert.equal(first("tra-east", "2027-01-04T00:05:00"), "cny");
});
test("連結帶著選好的那張車票；亂改就當沒有", () => {
  for (const l of T.LINES) for (const r of T.rowsOf(l.id)) assert.deepEqual(T.fromSaleQuery(`?${T.saleQuery(r)}`), { line: r.line, holiday: r.holiday });
  for (const bad of ["", "?sale=", "?sale=thsr", "?sale=thsr.xx", "?sale=<b>.cny", "?sale=__proto__.constructor", "?n=5"]) assert.equal(T.fromSaleQuery(bad), null, bad);
});
test("倒數不會是負的，最後一秒是 1 秒", () => {
  const to = at("2027-01-05T00:00:00");
  assert.deepEqual(T.timeLeft(to, to - 1), { days: 0, hours: 0, minutes: 0, seconds: 1 });
  assert.deepEqual(T.timeLeft(to, to + 5000), { days: 0, hours: 0, minutes: 0, seconds: 0 });
  assert.equal(T.leftText(T.timeLeft(to, to - 86_400_000)), "1 天 0 小時");
});
test("以今天 12/23 來說，元旦已開賣，下一波是 1/4 台鐵東部春節", () => {
  const now = at("2026-12-23T12:00:00");
  for (const l of T.LINES) assert.equal(T.statusOf(T.rowOf(l.id, "newyear"), now), "open");
  assert.deepEqual(T.nextSales(now).map((s) => `${s.line} ${iso(s.opens)}`), ["tra-east 2027-01-04"]);
  assert.equal(T.firstHoliday("thsr", now), "cny");
  assert.equal(T.nextSales(at("2028-02-01T00:00:00")).length, 0);
  assert.ok(T.firstHoliday("thsr", at("2028-02-01T00:00:00")));
});

// ── 付款 ────────────────────────────────────────────────
const due = (c, a, b) => {
  const d = Y.deadline(c, day(a), day(b));
  return d.kind === "day" ? iso(d.by) : d.kind;
};
test("台鐵：隔天 24:00；搭車前一天訂就當天付；當天訂開車前付", () => {
  assert.equal(due("tra", "2027-01-05", "2027-02-05"), "2027-01-06");
  assert.equal(due("tra", "2027-02-04", "2027-02-05"), "2027-02-04");
  assert.equal(due("tra", "2027-02-03", "2027-02-05"), "2027-02-04");
  assert.equal(due("tra", "2027-02-05", "2027-02-05"), "departure");
  assert.equal(due("tra", "2027-02-06", "2027-02-05"), "wrong");
  assert.equal(due("tra", "2026-12-31", "2027-01-10"), "2027-01-01");
});
test("高鐵：含訂位日 3 天內；3 天內就要搭的話，搭車前一天", () => {
  assert.equal(due("thsr", "2027-01-05", "2027-02-05"), "2027-01-07");
  assert.equal(due("thsr", "2027-01-05", "2027-01-08"), "2027-01-07");
  assert.equal(due("thsr", "2027-01-05", "2027-01-07"), "2027-01-06");
  assert.equal(due("thsr", "2027-01-05", "2027-01-06"), "2027-01-05");
  assert.equal(due("thsr", "2027-01-05", "2027-01-05"), "departure");
});

// ── 行事曆檔 ────────────────────────────────────────────
const NOW = at("2026-12-23T12:00:00");
const all = I.files(NOW);
const lines = (t) => t.replace(/\r\n[ \t]/g, "").split("\r\n");
test("每個檔：CRLF、每行 75 位元組以內、事件和鬧鐘成對、時區寫台北", () => {
  assert.equal(all.size, 56);
  const made = [...all.values(), I.payFile("tra", TODAY, TODAY + 1), I.breaksFile(one(5).breaks)];
  for (const t of made) {
    assert.ok(t.endsWith("END:VCALENDAR\r\n") && !/[^\r]\n/.test(t));
    for (const l of t.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, l);
    assert.equal(t.match(/BEGIN:VEVENT/g).length, t.match(/END:VEVENT/g).length);
    const uid = lines(t).filter((l) => l.startsWith("UID:"));
    assert.equal(new Set(uid).size, uid.length);
    assert.ok(!t.includes("\uFFFD"));
  }
});
test("照 iCalendar 規格（RFC 5545）逐欄看：必填、格式、順序、時區、跳脫", () => {
  const nasty = I.calendarFile([{ uid: "t", title: "a,b;c\\\\d 😀" + "長".repeat(80), note: "一\n二, 三; 四", days: [TODAY, TODAY] }], "名, 稱");
  const made = [...all.values(), I.payFile("thsr", TODAY, TODAY + 2), I.breaksFile(one(5).breaks), nasty];
  const TEXT = String.raw`(?:[^\\;,\r\n]|\\[\\;,nN])*`;
  const want = {
    UID: /^UID:\S+$/, DTSTAMP: /^DTSTAMP:\d{8}T\d{6}Z$/,
    DTSTART: /^DTSTART(;VALUE=DATE:\d{8}|;TZID=Asia\/Taipei:\d{8}T\d{6})$/, DTEND: /^DTEND(;VALUE=DATE:\d{8}|;TZID=Asia\/Taipei:\d{8}T\d{6})$/,
    SUMMARY: new RegExp(`^SUMMARY:${TEXT}$`, "u"), DESCRIPTION: new RegExp(`^DESCRIPTION:${TEXT}$`, "u"),
    URL: /^URL:https:\/\/\S+$/, TRANSP: /^TRANSP:TRANSPARENT$/, ACTION: /^ACTION:DISPLAY$/, TRIGGER: /^TRIGGER:(-PT\d+M|PT0S)$/,
  };
  for (const t of made) {
    const l = lines(t);
    assert.deepEqual(l.slice(0, 3).map((x) => x.split(":")[0]), ["BEGIN", "VERSION", "PRODID"]);
    const stack = [];
    let has = new Set();
    for (const x of l.filter(Boolean)) {
      const [name] = x.split(/[:;]/);
      if (name === "BEGIN") { stack.push(x.slice(6)); has = new Set(); continue; }
      if (name === "END") {
        assert.equal(stack.pop(), x.slice(4));
        if (x === "END:VALARM") for (const k of ["ACTION", "TRIGGER", "DESCRIPTION"]) assert.ok(has.has(k), `鬧鐘少了 ${k}`);
        continue;
      }
      has.add(name);
      if (["VEVENT", "VALARM"].includes(stack.at(-1))) assert.match(x, want[name] ?? /^$/, x);
    }
    assert.equal(stack.length, 0);
    for (const e of t.replace(/\r\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1)) {
      for (const k of ["UID", "DTSTAMP", "DTSTART", "DTEND", "SUMMARY"]) assert.equal(e.split("BEGIN:VALARM")[0].match(new RegExp(`\\r\\n${k}[:;]`, "g"))?.length, 1, k);
      const [a, b] = ["DTSTART", "DTEND"].map((k) => e.match(new RegExp(`${k}[^:]*:(\\S+)`))[1]);
      assert.ok(b > a, "結束要晚於開始");
    }
    // 有寫時區的檔一定要附時區定義：台灣全年 +08:00，沒有日光節約
    assert.equal(/TZID=Asia\/Taipei/.test(t), /BEGIN:VTIMEZONE\r\nTZID:Asia\/Taipei/.test(t));
    if (/VTIMEZONE/.test(t)) assert.ok(l.includes("TZOFFSETFROM:+0800") && l.includes("TZOFFSETTO:+0800") && !/DAYLIGHT/.test(t));
  }
});
test("開賣提醒：台灣 0:00 開始，鬧鐘在前一天 21:00 和 23:50", () => {
  for (const s of T.SALES.filter((x) => T.opensAt(x) > NOW)) {
    const l = lines(all.get(I.saleFile(s)));
    assert.ok(l.includes(`DTSTART;TZID=Asia/Taipei:${iso(s.opens).replaceAll("-", "")}T000000`));
    assert.deepEqual(l.filter((x) => x.startsWith("TRIGGER")), ["TRIGGER:-PT180M", "TRIGGER:-PT10M"]);
    const ring = [180, 10].map((m) => new Date(T.opensAt(s) - m * 60_000 + 8 * 3_600_000).toISOString().slice(0, 16));
    assert.deepEqual(ring, [`${iso(s.opens - 1)}T21:00`, `${iso(s.opens - 1)}T23:50`]);
  }
});
test("連休是全天行程，結束日寫最後一天的隔天", () => {
  const l = lines(I.breaksFile(one(5).breaks));
  assert.ok(l.includes("DTSTART;VALUE=DATE:20270130") && l.includes("DTEND;VALUE=DATE:20270215"));
  assert.ok(new URL(I.googleBreak(one(5).breaks[0])).searchParams.get("dates") === "20270130/20270215");
});
test("「全部」的檔只有還沒開賣的，已開賣的不做", () => {
  const t = all.get("thsr-cny-all.ics");
  assert.equal(t.match(/BEGIN:VEVENT/g).length, 8);
  assert.ok(![...all.keys()].some((k) => k.includes("newyear.ics")));
  assert.equal(I.files(at("2028-01-01T00:00:00")).size, 0);
});
test("Google 連結：台灣時間 0:00、時區台北", () => {
  const q = new URL(I.googleSale(T.rowOf("tra-east", "cny"))).searchParams;
  assert.deepEqual([q.get("dates"), q.get("ctz")], ["20270104T000000/20270104T003000", "Asia/Taipei"]);
});

// ── 公開內容 ────────────────────────────────────────────
const dirs = ["app/long-weekend", "app/long-weekend/[file]", "scripts/long-weekend"];
const ours = dirs.flatMap((dir) => fs.readdirSync(path.join(ROOT, dir)).filter((x) => /\.(tsx?|css|mjs|csv)$/.test(x)).map((f) => [f, fs.readFileSync(path.join(ROOT, dir, f), "utf8")]));
test("程式和文案：沒有台鐵舊網址當連結、沒有內建農曆", () => {
  for (const [f, t] of ours.filter(([x]) => x !== "unit.test.mjs")) {
    assert.ok(!/https?:\/\/[^"'\s]*railway\.gov\.tw/.test(t), f);
    assert.ok(!/ca-chinese|calendar: ?"chinese"/.test(t), f);
  }
});
// 不能公開的字放在專案外的文字檔，一行一個，用環境變數 PRIVATE_WORDS 指過去；沒有檔案就略過
const wordFile = process.env.PRIVATE_WORDS;
test("這一頁的檔案都沒有不能公開的字", { skip: !(wordFile && fs.existsSync(wordFile)) && "沒有給 PRIVATE_WORDS" }, () => {
  const words = fs.readFileSync(wordFile, "utf8").split(/\r?\n/).map((w) => w.trim()).filter(Boolean);
  assert.ok(words.length > 0);
  for (const [f, t] of ours) for (const [i, w] of words.entries()) assert.ok(!t.includes(w), `${f} 有第 ${i + 1} 個字`);
});
test("複製出去的字：有日期、有網址、講明是推算", () => {
  const st = { n: 5, mode: "long", mine: [] };
  const t = S.planText(st, one(5).breaks, [T.rowOf("thsr", "cny")]);
  for (const x of ["請 5 天，躺 16 天", "2/11（四）", "1/5（二）凌晨 0:00", "推算", "https://judyxi.github.io/long-weekend?n=5&m=long"]) assert.ok(t.includes(x), x);
  assert.ok(S.saleText(T.rowOf("tra-east", "cny")).includes("1/3（日）晚上過 12 點"));
  const paid = S.payText("tra", TODAY, TODAY + 9, Y.deadline("tra", TODAY, TODAY + 9));
  assert.ok(paid.includes("12/24") && paid.includes("?pay=tra.2026-12-23.2027-01-01#pay"));
  assert.equal(label(day("2028-01-02")), "2028/1/2（日）");
});
test("高鐵官網沒寫幾點：傳出去的字都要講是照往年推的，台鐵有寫就不用", () => {
  const [hsr, tra] = [T.rowOf("thsr", "cny"), T.rowOf("tra-east", "cny")];
  assert.match(S.saleText(hsr), /0:00 是照往年推的/);
  assert.doesNotMatch(S.saleText(tra), /推的/);
  assert.match(S.planText({ n: 5, mode: "long", mine: [] }, one(5).breaks, [hsr]), /0:00 是照往年推的/);
  assert.ok(S.saleText(tra).endsWith("?sale=tra-east.cny#sale") && S.saleText(hsr).endsWith("?sale=thsr.cny#sale"));
  for (const s of T.SALES.filter((x) => x.line === "thsr" && T.opensAt(x) > NOW)) assert.match(lines(all.get(I.saleFile(s))).join(), /年度表只寫日期/);
});
