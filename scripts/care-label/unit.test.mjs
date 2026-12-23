// 洗標翻譯的檢查：node --test scripts/care-label/unit.test.mjs
// 預期答案先照官方原文列在 EXPECT，再逐枚對。改規定時先改這裡，再改 app/care-label/labels.ts。
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { load } from "./ts.mjs";

const { SYSTEMS, SOURCES, CHECKED, groupsOf, optionsOf, sourceOf } = await load("labels.ts");
const { EMPTY, choose, clear, marksOf, read, restore, setTwo, shareText, switchTo } = await load("read.ts");
const { Symbol } = await load("Symbol.tsx");

// ── 官方原文 → 預期答案 ────────────────────────────────
// 圖案的寫法：外框:內容。_ 一條線、= 兩條線、x 打叉、. .. ... 點數、| || 直線、- -- 橫線、/ 陰涼處的斜線
const MODERN_WASH = {
  "tub:95": ["can", 95, 0], "tub:70": ["can", 70, 0], "tub:60": ["can", 60, 0], "tub:60_": ["can", 60, 1],
  "tub:50": ["can", 50, 0], "tub:50_": ["can", 50, 1],
  "tub:40": ["can", 40, 0], "tub:40_": ["can", 40, 1], "tub:40=": ["can", 40, 2],
  "tub:30": ["can", 30, 0], "tub:30_": ["can", 30, 1], "tub:30=": ["can", 30, 2],
  "tub:hand": ["hand", 40, null], "tub:x": ["no", null, null],
};
const LINES = {
  "square:|": ["掛起來晾乾"], "square:||": ["不要脫水", "掛著滴乾"], "square:-": ["攤平晾乾"], "square:--": ["不要脫水", "攤平滴乾"],
  "square:/|": ["陰涼處", "晾乾"], "square:/||": ["不要脫水", "陰涼處", "掛著滴乾"], "square:/-": ["陰涼處", "攤平晾乾"], "square:/--": ["不要脫水", "陰涼處", "攤平滴乾"],
};
const CIRCLES = {
  "circle:P": ["可以送乾洗", "一般程序"], "circle:P_": ["可以送乾洗", "溫和"], "circle:F": ["可以送乾洗", "只能用 F"], "circle:F_": ["可以送乾洗", "只能用 F", "溫和"], "circle:x": ["不能乾洗"],
  "circle:W": ["專業濕洗", "一般程序"], "circle:W_": ["專業濕洗", "溫和"], "circle:W=": ["專業濕洗", "極輕柔"], "circle:Wx": ["不能做專業濕洗"],
};
const EXPECT = {
  // 標準檢驗局〈服飾標示基準洗燙處理方法之洗標圖案〉
  tw: {
    wash: MODERN_WASH,
    rest: {
      "triangle:": ["哪一種漂白劑都行"], "triangle:x": ["不能漂白"], "triangle:slash": ["只能用含氧", "漂白水不行"],
      "tumble:..": ["可以烘", "80 度"], "tumble:.": ["低溫", "60 度"], "tumble:x": ["不能用烘衣機"],
      ...LINES,
      "iron:...": ["200 度"], "iron:..": ["150 度"], "iron:.": ["110 度", "不要用蒸氣"], "iron:x": ["不能熨"],
      ...CIRCLES,
    },
  },
  // 消費者廳 JIS L 0001（2016/12 起，2024/8 修正）
  jp: {
    wash: { ...MODERN_WASH, "tub:hand_": ["hand", 30, null] },
    rest: {
      "triangle:": ["含氯、含氧的都行"], "triangle:x": ["不能漂白"], "triangle:slash": ["只能用含氧", "漂白水不行"],
      "tumble:..": ["可以烘", "80 度"], "tumble:.": ["低溫", "60 度"], "tumble:x": ["不能用烘衣機"],
      ...LINES,
      "iron:...": ["200 度"], "iron:..": ["150 度"], "iron:.": ["110 度", "不要用蒸氣"], "iron:.nosteam": ["120 度", "不要用蒸氣"], "iron:x": ["不能熨"],
      ...CIRCLES,
    },
  },
  // 消費者廳 JIS L 0217（2016/11 以前）
  jpold: {
    wash: {
      "washer:95": ["can", 95, 0], "washer:60": ["can", 60, 0], "washer:40": ["can", 40, 0], "washer:弱40": ["can", 40, 1], "washer:弱30": ["can", 30, 1],
      "oldtub:30hand": ["hand", 30, null], "oldtub:x": ["no", null, null],
    },
    rest: {
      "flask:エンソ": ["可以用含氯"], "flask:エンソx": ["不能用含氯", "舊標沒有寫"],
      "oldiron:高": ["210 度"], "oldiron:中": ["160 度"], "oldiron:低": ["120 度"], "oldiron:x": ["不能熨"],
      "oldcircle:ドライ": ["可以送乾洗"], "oldcircle:ドライセキユ系": ["只能用石油系"], "oldcircle:ドライx": ["不能乾洗"],
      "twist:ヨワク": ["輕輕擰", "時間要短"], "twist:x": ["不能擰", "不要脫水"],
      "shirt:": ["掛起來晾乾"], "shirt:/": ["陰涼處", "掛起來"], "shirt:平": ["攤平晾乾"], "shirt:平/": ["陰涼處", "攤平晾乾"],
    },
  },
};

/** 把圖案寫成上面那種記號。外框、數字、線、點、叉只要差一樣，記號就不同 */
function sign({ base, mark = "", hand, bars, dots, lines, shade, slashes, noSteam, x }) {
  const inner = { v: "|", vv: "||", h: "-", hh: "--" }[lines] ?? "";
  const s = base === "shirt" ? `${mark}${shade ? "/" : ""}` : `${shade ? "/" : ""}${inner}${mark}`;
  return `${base}:${s}${hand ? "hand" : ""}${slashes ? "slash" : ""}${".".repeat(dots ?? 0)}${noSteam ? "nosteam" : ""}${["", "_", "="][bars ?? 0]}${x ? "x" : ""}`;
}
const all = (system) => groupsOf(system).flatMap((g) => optionsOf(g).map((o) => ({ g: g.id, o })));
const at = (system) => ({ ...EMPTY, system });
const picks = (system, ...list) => list.reduce((s, [g, id]) => choose(s, g, id), at(system));

for (const { id: system, name } of SYSTEMS) {
  test(`${name}：圖案一枚不多、一枚不少，記號不重複`, () => {
    const mine = all(system).map(({ o }) => sign(o.art));
    assert.equal(new Set(mine).size, mine.length);
    assert.deepEqual([...mine].sort(), [...Object.keys(EXPECT[system].wash), ...Object.keys(EXPECT[system].rest)].sort());
  });

  test(`${name}：逐枚點過，答案跟原文一樣`, () => {
    for (const { g, o } of all(system)) {
      const key = sign(o.art);
      const r = read(picks(system, [g, o.id]));
      if (g === "wash") {
        const [level, max, cycle] = EXPECT[system].wash[key];
        assert.deepEqual([r.level, r.max, r.cycle], [level, max, cycle], key);
        if (max) assert.match(r.sub, new RegExp(`最高 ${max} 度`), key);
      } else {
        assert.equal(r.level, "wait", `${key} 跟能不能機洗無關`);
        for (const w of EXPECT[system].rest[key]) assert.ok(r.rows[0].text.includes(w), `${key}：${r.rows[0].text} 少了「${w}」`);
      }
    }
  });

  test(`${name}：每一枚都有原文、出處和核對日`, () => {
    for (const { o } of all(system)) {
      assert.ok(o.official.length > 3, o.id);
      assert.match(SOURCES[sourceOf(system, o.id)].url, /^https:\/\/(www\.bsmi\.gov\.tw|www\.caa\.go\.jp)\//, o.id);
    }
    assert.match(CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  });
}

// ── 成對：只差一條線、一個點、一個外框 ──────────────────

const PAIRS = [
  ["tw", "m30", "m30-1"], ["tw", "m30-1", "m30-2"], ["tw", "m40", "m40-1"], ["tw", "m40-1", "m40-2"], ["tw", "m50", "m50-1"], ["tw", "m60", "m60-1"], ["tw", "m50", "m60"], ["tw", "m30", "m50"],
  ["jp", "hand", "hand-1"], ["tw", "t-1", "t-2"], ["tw", "i-1", "i-2"], ["tw", "i-2", "i-3"], ["jp", "i-1", "i-1-dry"],
  ["tw", "l-v", "l-vv"], ["tw", "l-h", "l-hh"], ["tw", "l-v", "l-sv"], ["tw", "l-vv", "l-svv"], ["tw", "l-h", "l-sh"], ["tw", "l-hh", "l-shh"], ["tw", "l-v", "l-h"], ["tw", "l-vv", "l-hh"],
  ["tw", "b-any", "b-oxy"], ["tw", "b-any", "b-x"], ["tw", "d-P", "d-P1"], ["tw", "d-F", "d-F1"], ["tw", "d-P", "d-F"], ["tw", "w-W", "w-W1"], ["tw", "w-W1", "w-W2"], ["tw", "d-x", "w-x"],
  ["tw", "t-x", "d-x"], ["tw", "t-x", "nowash"], ["tw", "t-1", "l-v"],
  ["jpold", "o103", "o104"], ["jpold", "o104", "o105"], ["jpold", "o106", "o107"], ["jpold", "o601", "o602"], ["jpold", "o601", "o603"], ["jpold", "o603", "o604"], ["jpold", "o401", "o402"], ["jpold", "o201", "o202"],
];

// 頁面上最小的圖案是 28px（一格放兩枚時），兩倍螢幕上是 56 點
test("成對的圖案縮到頁面上最小的 28px 還是差得出來，意思也不一樣", async () => {
  const draw = async (art, size) => {
    const svg = renderToStaticMarkup(createElement(Symbol, { art })).replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${Math.round(size * 1.04)}" color="#000" `).replaceAll("var(--font-body, sans-serif)", "sans-serif").replaceAll("var(--cl-paper, #fff)", "#fff");
    return sharp(Buffer.from(svg)).flatten({ background: "#fff" }).greyscale().raw().toBuffer();
  };
  await Promise.all(PAIRS.map(async ([system, a, b]) => {
    const [x, y] = [a, b].map((id) => all(system).find(({ o }) => o.id === id).o);
    assert.notEqual(x.text, y.text, `${a} ${b}`);
    const [p, q] = await Promise.all([draw(x.art, 56), draw(y.art, 56)]);
    // 差超過一半灰階的點才算看得出來
    const n = p.reduce((sum, v, i) => sum + (Math.abs(v - q[i]) > 110 ? 1 : 0), 0);
    assert.ok(n >= 24, `${a} 和 ${b} 只差 ${n} 個點`);
  }));
});

// ── 沒看到水盆就不說可以 ───────────────────────────────

test("只選圓形、再選方框裡的圓，都不說可以機洗；補上手洗後沒有留下洗程", () => {
  let s = picks("tw", ["dryclean", "d-P"]);
  assert.equal(read(s).level, "wait");
  s = choose(s, "tumble", "t-2");
  const mid = read(s);
  assert.equal(mid.level, "wait");
  assert.deepEqual([mid.max, mid.cycle], [null, null]);
  assert.doesNotMatch(mid.title + mid.sub, /可以|洗程/);
  s = choose(s, "wash", "hand");
  const end = read(s);
  assert.deepEqual([end.level, end.max, end.cycle], ["hand", 40, null]);
  assert.doesNotMatch(end.title + end.sub, /洗程/);
});

test("其他圖案怎麼選，水盆沒點之前一律不說可以", () => {
  for (const { id } of SYSTEMS) {
    const s = groupsOf(id).filter((g) => g.id !== "wash").reduce((acc, g) => choose(acc, g.id, optionsOf(g)[0].id), at(id));
    assert.equal(read(s).level, "wait", id);
  }
});

test("機洗改成手洗、打叉、看不清楚、沒有這枚，水溫和洗程都跟著換掉", () => {
  const s = picks("tw", ["wash", "m60-1"]);
  assert.deepEqual([read(s).max, read(s).cycle], [60, 1]);
  for (const [p, level, max] of [["hand", "hand", 40], ["nowash", "no", null], ["unclear", "ask", null], ["absent", "ask", null]]) {
    const r = read(choose(s, "wash", p));
    assert.deepEqual([r.level, r.max, r.cycle], [level, max, null], p);
    assert.doesNotMatch(r.sub, /60 度|洗程（/, p);
  }
  assert.equal(read(clear(s, "wash")).level, "wait");
});

test("看不清楚的那枚維持不知道，不影響別的，也會寫在要傳的字裡", () => {
  const s = picks("tw", ["wash", "m30"], ["iron", "unclear"], ["bleach", "absent"]);
  const r = read(s);
  assert.equal(r.level, "can");
  assert.deepEqual(r.briefs, ["漂白沒標", "熨燙認不出來"]);
  assert.match(r.rows.find((x) => x.group.id === "iron").text, /不要用別的圖案猜/);
  assert.match(shareText(s), /熨燙認不出來/);
  assert.match(shareText(s), /還沒看：烘衣機、晾乾、乾洗、專業濕洗。/);
});

// ── 兩枚要一起看 ───────────────────────────────────────

test("滴乾：機洗、手洗都會提醒不要脫水；一般晾乾不提", () => {
  for (const line of ["l-vv", "l-hh", "l-svv", "l-shh"]) {
    assert.match(read(picks("tw", ["wash", "m30-2"], ["line", line])).sub, /不要脫水/, line);
    assert.match(read(picks("jp", ["wash", "hand-1"], ["line", line])).sub, /不要擰/, line);
  }
  assert.doesNotMatch(read(picks("tw", ["wash", "m30-2"], ["line", "l-v"])).sub, /脫水/);
  assert.match(read(picks("jpold", ["wash", "o103"], ["wring", "o501"])).sub, /脫水時間要短/);
  assert.match(read(picks("jpold", ["wash", "o103"], ["wring", "o502"])).sub, /不要脫水/);
});

test("水洗打叉、W 可以：講清楚 W 是洗衣店的事", () => {
  const r = read(picks("tw", ["wash", "nowash"], ["wetclean", "w-W1"]));
  assert.equal(r.level, "no");
  assert.match(r.notes.join(), /洗衣店/);
});

test("水洗打叉卻可以烘，三種洗法全打叉，都有提醒", () => {
  assert.match(read(picks("tw", ["wash", "nowash"], ["tumble", "t-1"])).notes.join(), /兜不攏/);
  assert.match(read(picks("jp", ["wash", "nowash"], ["dryclean", "d-x"], ["wetclean", "w-x"])).notes.join(), /先問/);
});

test("兩個水盆：一律照嚴的，有一邊不能機洗就不亮綠燈", () => {
  const two = (a, b, system = "tw") => read(choose(setTwo(picks(system, ["wash", a]), true), "wash", b));
  assert.deepEqual(((r) => [r.level, r.max, r.cycle])(two("m40", "m30-1")), ["can", 30, 1]);
  assert.deepEqual(((r) => [r.level, r.max, r.cycle])(two("m30", "m40-2")), ["can", 30, 2]);
  assert.deepEqual(((r) => [r.level, r.max, r.cycle])(two("m30", "hand")), ["ask", 30, null]);
  assert.deepEqual(((r) => [r.level, r.max, r.cycle])(two("nowash", "m60")), ["ask", null, null]);
  assert.equal(two("hand", "nowash").level, "no");
  assert.deepEqual(((r) => [r.level, r.max])(two("hand", "hand-1", "jp")), ["hand", 30]);
});

test("兩個水盆：第三枚換掉第二枚；再點一次拿掉；取消勾選只留第一枚；選看不清楚就清成一枚", () => {
  let s = choose(setTwo(picks("tw", ["wash", "m40"]), true), "wash", "hand");
  s = choose(s, "wash", "nowash");
  assert.deepEqual([marksOf(s).picks.wash, marksOf(s).wash2], ["m40", "nowash"]);
  const one = choose(s, "wash", "m40");
  assert.deepEqual([marksOf(one).picks.wash, marksOf(one).wash2], ["nowash", null]);
  assert.equal(read(setTwo(s, false)).level, "can");
  assert.deepEqual([marksOf(choose(s, "wash", "unclear")).two, read(choose(s, "wash", "unclear")).level], [false, "ask"]);
});

test("認不出來、沒有水洗圖案：不說可以，也告訴人接下來怎麼辦（只印英文字的就照字做）", () => {
  for (const { id } of SYSTEMS) for (const p of ["unclear", "absent"]) {
    const r = read(picks(id, ["wash", p]));
    assert.equal(r.level, "ask", `${id} ${p}`);
    assert.match(r.title, /先別丟洗衣機/);
    assert.match(r.sub, /翻翻有沒有第二張標，有寫字就照字做，都沒有就問店家、品牌。$/);
  }
});

test("日本舊標的ヨワク：手洗要說輕輕擰，不能只提脫水", () => {
  const byHand = read(picks("jpold", ["wash", "o106"], ["wring", "o501"]));
  assert.match(byHand.sub, /輕輕擰/);
  assert.match(byHand.sub, /脫水時間要短/);
  assert.deepEqual(byHand.briefs, ["輕輕擰、脫水要短"]);
});

test("台灣的手洗：底下多一條線是日本的 30 度那枚，要講清楚", () => {
  const o = read(picks("tw", ["wash", "hand"])).rows[0].options[0];
  assert.equal(o.cap[0], "手，沒有線");
  assert.match(o.aside, /一條線.*30 度.*日本新標/);
});

// ── 切換國家、存檔 ─────────────────────────────────────

test("台灣換日本新標：同一枚留著、解釋換掉；日本才有的換回台灣要重新點", () => {
  const tw = picks("tw", ["wash", "m40"], ["iron", "i-1"]);
  const { state: jp, dropped } = switchTo(tw, "jp");
  assert.deepEqual(dropped, []);
  assert.equal(read(jp).level, "can");
  assert.match(read(jp).rows.find((r) => r.group.id === "iron").options[0].aside, /120 度/);
  const only = choose(choose(jp, "wash", "hand-1"), "iron", "i-1-dry");
  assert.equal(read(only).max, 30);
  const back = switchTo(only, "tw");
  assert.deepEqual(back.dropped.sort(), ["水洗", "熨燙"].sort());
  assert.equal(read(back.state).level, "wait", "拿掉水洗後不能留著舊結論");
});

test("換到日本舊標：不把新標的答案帶過去；切回來還在", () => {
  const { state: old } = switchTo(picks("tw", ["wash", "m40"], ["bleach", "b-x"]), "jpold");
  assert.equal(read(old).level, "wait");
  assert.equal(read(old).rows.length, 0);
  assert.equal(read(switchTo(choose(old, "wash", "o107"), "tw").state).level, "can");
});

test("別國的圖案、亂寫的代號點不進去", () => {
  assert.equal(read(choose(EMPTY, "wash", "hand-1")).level, "wait");
  assert.equal(read(choose(EMPTY, "wash", "o103")).level, "wait");
  assert.equal(read(choose(EMPTY, "wring", "o501")).rows.length, 0);
});

test("存檔壞掉只留認得的，存過再讀一模一樣", () => {
  for (const bad of [null, 3, "x", [], {}, { system: "us" }]) assert.equal(restore(bad), null);
  const odd = restore({ system: "tw", sets: { modern: { picks: { wash: "o103", iron: 5, zzz: "m30", bleach: "b-x" }, two: true, wash2: "m30" } } });
  assert.deepEqual(marksOf(odd), { picks: { bleach: "b-x" }, two: true, wash2: null });
  assert.equal(read(restore({ system: "jpold" })).level, "wait");
  const s = choose(setTwo(picks("jp", ["wash", "m40"], ["line", "l-shh"]), true), "wash", "hand-1");
  assert.deepEqual(restore(JSON.parse(JSON.stringify(s))), s);
});

test("傳給家人的字：第一行就是結論，附國別和網址", () => {
  const lines = shareText(picks("tw", ["wash", "m30-1"], ["tumble", "t-x"])).split("\n");
  assert.equal(lines[0], "這件衣服：可以丟洗衣機。");
  assert.match(lines[1], /30 度.*溫和/);
  assert.match(lines.at(-1), /台灣洗標.*https:\/\/judyxi\.github\.io\/care-label$/);
  assert.match(shareText(picks("jp", ["wash", "m40"])), /（照日本新標翻的）/);
  assert.match(shareText(picks("jpold", ["wash", "o103"])), /（照日本舊標翻的）/);
});
