// 共用電表分電費：怎麼算。這裡只有計算，不碰畫面。
// 度數一律換成 0.01 度的整數、錢用分數記，全程沒有小數誤差，所以每一筆都能加回帳單總額。

export const TOOL_TITLE = "共用電表分電費";
export const TOOL_PATH = "/meter-split";
export const TOOL_URL = "https://judyxi.github.io/meter-split";
export const ZERO = BigInt(0);
export const MAX_ROOMS = 12;
export const MAX_HEADS = 9;

/** meters：每間有分表；even：沒有分表，整張帳單一起分 */
export type Mode = "meters" | "even";
/** 公電（或整張帳單）怎麼分 */
export type ShareBy = "days" | "room" | "use" | "heads";

export type Next = {
  name: string;
  heads: number;
  from: string;
  /** 交接那天的分表讀數，沒抄可以空著 */
  hand: string;
  /** 換過表的話，交接時看的是哪一顆 */
  handOn: "old" | "new";
};

export type Room = {
  id: string;
  /** 第幾個顏色。刪掉別間也不會換色 */
  hue: number;
  name: string;
  heads: number;
  prev: string;
  curr: string;
  swapped: boolean;
  oldEnd: string;
  newStart: string;
  missing: boolean;
  estBy: "avg" | "own";
  est: string;
  partial: boolean;
  from: string;
  to: string;
  next: Next | null;
  /** 之前沒抄到、先估過收了錢的度數："1204+150" 是最後抄到 1204、估過 150；"+150" 是不知道最後抄到幾度 */
  carry: string;
};

export type Form = {
  mode: Mode;
  amount: string;
  kwh: string;
  start: string;
  end: string;
  rooms: Room[];
  share: ShareBy;
  /** 分表加起來超過總表時，大家同意照比例分。記下當時超過多少，數字一變就要重新同意 */
  overOk: string;
  /** 小數一樣大時，從誰開始多付 1 元（空的就是名單第一位） */
  first: string;
};

export type Issue = {
  /** 要更正的欄位 */
  field: string;
  msg: string;
  /** need：還沒填；fix：填了但對不起來；note：可以算，提醒一下 */
  level: "need" | "fix" | "note";
  /** 哪一間的事 */
  who?: string;
  /** 也可能是這幾格的問題 */
  also?: string[];
  /** 可以選「都沒抄錯，照比例分」，值是超過的度數 */
  over?: string;
};

export type Payer = {
  id: string;
  room: number;
  name: string;
  heads: number;
  /** 住的天數；沒填計費期間又都住滿，就是 null */
  days: number | null;
  /** 沒住滿的人才有 */
  from: string;
  to: string;
  own: bigint;
  /** 自己的度數怎麼來的 */
  ownFrom: "read" | "est" | "none";
  weight: bigint;
  /** 應付金額＝num ÷ den，還沒處理零頭 */
  num: bigint;
  floor: bigint;
  /** 去掉小數後剩下的分子，比大小用 */
  rest: bigint;
  extra: boolean;
  pay: number;
};

export type RoomUse = {
  room: number;
  total: bigint;
  segs: { label: "" | "舊表" | "新表"; from: bigint; to: bigint }[];
  from: "read" | "est";
  /** 照其他房間平均估的算式 */
  avg: { use: bigint; base: number; mine: number } | null;
  /** 中途換人又沒抄交接讀數，照天數拆 */
  splitByDays: { first: number; next: number } | null;
  /** 上期讀數裡，有幾度是之前估過、已經收過錢的 */
  carry: bigint | null;
};

export type Result = {
  mode: Mode;
  share: ShareBy;
  amount: number;
  kwh: bigint;
  start: string;
  end: string;
  days: number | null;
  sameDays: boolean;
  rooms: RoomUse[];
  read: bigint;
  est: bigint;
  pub: bigint;
  over: boolean;
  payers: Payer[];
  den: bigint;
  weightSum: bigint;
  /** 去掉小數後，離帳單還差幾元 */
  left: number;
  /** 小數一樣大、有人補有人沒補的那幾位 */
  tie: string[];
  /** 小數一樣大時從誰開始 */
  first: string;
  /** 金額要顯示到小數第幾位，才看得出誰的小數比較大 */
  digits: number;
};

/** 帳單度數怎麼拆：讀數都齊了就有，不必等金額填好 */
export type Usage = { kwh: bigint; read: bigint; est: bigint; pub: bigint; over: boolean; rooms: RoomUse[] };

/** rooms：讀數填好的房間就有，不必等別間 */
export type Outcome = { issues: Issue[]; rooms: RoomUse[]; usage: Usage | null; result: Result | null };

// ── 讀數字和日期 ──────────────────────────────────────

/** 全形、千分位逗號、空白、單位都先拿掉。逗號不在千分位的位置就留著，像 12,5 可能是 12.5，不能當成 125 */
export function cleanNumber(raw: string): string {
  const s = raw
    .normalize("NFKC")
    .replace(/[\s_]/g, "")
    .replace(/、/g, ",")
    .replace(/^(NT\$|NTD|\$)/i, "")
    .replace(/(元整?|圓整?|度|kwh|kw|號)$/i, "");
  return /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s) ? s.replaceAll(",", "") : s;
}

type Num = { v: bigint; err?: undefined } | { v?: undefined; err: "empty" | string };

function readNumber(raw: string, decimals: number): Num {
  const s = cleanNumber(raw);
  if (s === "") return { err: "empty" };
  if (/^[-−–]\d/.test(s)) return { err: "不能是負數" };
  if (/^[\d.]*(,[\d.]*)+$/.test(s)) return { err: "逗號的位置不對，再看一次。小數點請用「.」" };
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return { err: "這格只能填數字" };
  const [int, dec = ""] = s.split(".");
  const tail = dec.replace(/0+$/, "");
  if (int.replace(/^0+/, "").length > 8) return { err: "數字太長了，再看一次" };
  if (tail.length > decimals) return { err: decimals === 0 ? "帳單金額是整數，不用小數" : `小數最多 ${decimals} 位` };
  return { v: BigInt((int || "0") + tail.padEnd(decimals, "0")) };
}

export const CARRY = /^(\d{0,8}(?:\.\d{1,2})?)\+(\d{1,8}(?:\.\d{1,2})?)$/;
/** 之前估過的度數。added：上期讀數是不是「最後抄到的＋估過的」，是的話就不會再收一次 */
export function carryOf(r: Pick<Room, "carry" | "prev">): { base: bigint | null; est: bigint; added: boolean } | null {
  const m = CARRY.exec(r.carry);
  if (!m) return null;
  const base = m[1] === "" ? null : readNumber(m[1], 2).v!;
  const est = readNumber(m[2], 2).v!;
  return { base, est, added: base !== null && readNumber(r.prev, 2).v === base + est };
}

const DAY = 86_400_000;
/** "2026-10-15" → 第幾天；不像日期就是 null */
export function dayNumber(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  return +m[1] >= 2000 && +m[1] < 2100 && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t / DAY : null;
}
/** 帳單印的是民國年，照著打 115 會變成西元 115 年 */
const badDay = (iso: string) => {
  const y = +(/^0(1\d\d)-/.exec(iso)?.[1] ?? 0);
  return y ? `年份要填西元，民國 ${y} 年是 ${y + 1911} 年` : "日期怪怪的，再選一次";
};
export const isoDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const md = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;

// ── 名字 ──────────────────────────────────────────────

const tidy = (s: string) => {
  const t = Array.from(s)
    .filter((c) => !/^[\uD800-\uDFFF]$/.test(c) && !/[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/.test(c))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  // 只有零寬空白這類看不見的字，等於沒填
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(t) ? t : "";
};
/** 還沒寫名字的第一格，貼出去會變成「第 1 間」 */
export function unnamed(form: Pick<Form, "rooms">): { field: string; count: number } | null {
  const list = form.rooms.flatMap((r) => [...(tidy(r.name) ? [] : [`${r.id}.name`]), ...(r.next && !tidy(r.next.name) ? [`${r.id}.next.name`] : [])]);
  return list.length ? { field: list[0], count: list.length } : null;
}

/** 每個付錢的人叫什麼。沒填就用順序；同名的加上號碼，貼出去才分得開 */
export function payerNames(form: Pick<Form, "mode" | "rooms">): { id: string; name: string; dup: boolean }[] {
  const unit = form.mode === "meters" ? "間" : "位";
  const list = form.rooms.flatMap((r, i) => {
    const own = tidy(r.name) || `第 ${i + 1} ${unit}`;
    return r.next ? [{ id: r.id, name: own }, { id: `${r.id}:next`, name: tidy(r.next.name) || `第 ${i + 1} ${unit}後來的人` }] : [{ id: r.id, name: own }];
  });
  const times = new Map<string, number>();
  for (const p of list) times.set(p.name, (times.get(p.name) ?? 0) + 1);
  const used = new Set(list.filter((p) => times.get(p.name) === 1).map((p) => p.name));
  return list.map((p) => {
    if (times.get(p.name) === 1) return { ...p, dup: false };
    let n = 1;
    while (used.has(`${p.name}(${n})`)) n++;
    used.add(`${p.name}(${n})`);
    return { id: p.id, name: `${p.name}(${n})`, dup: true };
  });
}

// ── 計算 ──────────────────────────────────────────────

/** 四捨五入到 0.1 度（單位是 0.01 度） */
const toTenth = (num: bigint, den: bigint) => ((num * BigInt(2) + den * BigInt(10)) / (den * BigInt(20))) * BigInt(10);

/** 度數，千分位、去掉尾巴的 0 */
export const kwhText = (v: bigint) => {
  const dec = (v % BigInt(100)).toString().padStart(2, "0").replace(/0+$/, "");
  return (v / BigInt(100)).toLocaleString("en-US") + (dec && `.${dec}`);
};

export const plain = (v: bigint) => kwhText(v).replaceAll(",", "");

/** 沒有分表時沒有用電量可以照，改回每人每天一份 */
export const effectiveShare = (form: Pick<Form, "mode" | "share">): ShareBy => (form.mode === "even" && form.share === "use" ? "days" : form.share);

export function compute(form: Form): Outcome {
  const top: Issue[] = [];
  const mid: Issue[] = [];
  const end: Issue[] = [];
  const meters = form.mode === "meters";
  const share = effectiveShare(form);
  const add = (list: Issue[], level: Issue["level"], field: string, msg: string, more: Partial<Issue> = {}) => list.push({ field, msg, level, ...more });

  // 帳單
  let amount: bigint | null = null;
  const a = readNumber(form.amount, 0);
  if (a.err === "empty") add(top, "need", "amount", "填帳單的應繳總金額");
  else if (a.err) add(top, "fix", "amount", a.err);
  else if (a.v === ZERO) add(top, "fix", "amount", "金額是 0 的話，這期不用分");
  else amount = a.v!;

  let kwh: bigint | null = null;
  if (meters) {
    const k = readNumber(form.kwh, 2);
    if (k.err === "empty") add(top, "need", "kwh", "填帳單的用電度數");
    else if (k.err) add(top, "fix", "kwh", k.err);
    else if (k.v === ZERO) add(top, "fix", "kwh", "帳單是 0 度就沒有用電量可以分，改選「沒有分表」一起分");
    else kwh = k.v!;
  }

  // 計費期間
  const someonePart = form.rooms.some((r) => r.partial || r.next);
  const s = dayNumber(form.start);
  const e = dayNumber(form.end);
  let days: number | null = null;
  if (form.start && s === null) add(top, "fix", "start", badDay(form.start));
  if (form.end && e === null) add(top, "fix", "end", badDay(form.end));
  if (s !== null && e !== null) {
    if (e < s) add(top, "fix", "end", "結束比開始還早，看一下是不是填反了", { also: ["start"] });
    else {
      days = e - s + 1;
      if (days > 100) add(top, "note", "end", `這樣是 ${days} 天。台電多半一兩個月一期，看一下年份和月份`);
      else if (days < 20) add(top, "note", "end", `這樣只有 ${days} 天。台電多半一兩個月一期，看一下日期`);
    }
  } else if (someonePart) {
    if (!form.start) add(top, "need", "start", "有人沒住滿，要有計費期間才算得出天數");
    if (!form.end) add(top, "need", "end", "有人沒住滿，要有計費期間才算得出天數");
  }

  // 每一間：誰住、住幾天、用幾度
  const names = payerNames(form);
  const nameOf = (id: string) => names.find((n) => n.id === id)!.name;
  type P = Pick<Payer, "id" | "room" | "name" | "heads" | "from" | "to"> & { stay: number | null };
  const people: P[] = [];
  const uses: { room: number; total: bigint | null; segs: RoomUse["segs"]; missing: boolean; own: bigint | null; hand: bigint | null }[] = [];

  form.rooms.forEach((r, i) => {
    const f = (k: string) => `${r.id}.${k}`;
    const base = { room: i, name: nameOf(r.id), heads: r.heads };
    let ok = true;
    const no = (...x: Parameters<typeof add> extends [unknown, ...infer R] ? R : never) => {
      ok = false;
      add(mid, ...x);
    };
    const before = mid.length;
    if (r.next) {
      const to = dayNumber(r.to);
      const from = dayNumber(r.next.from);
      if (days === null) ok = false;
      if (to === null) no(r.to ? "fix" : "need", f("to"), r.to ? badDay(r.to) : `填${base.name}住到哪一天`);
      else if (days !== null && (to < s! || to >= e!)) no("fix", f("to"), to >= e! ? `住到 ${md(r.to)} 就是住滿整期了，後面沒有天數留給下一位` : `比計費期間第一天（${md(form.start)}）還早`, { also: ["start", "end"] });
      if (from === null) no(r.next.from ? "fix" : "need", f("next.from"), r.next.from ? badDay(r.next.from) : "填後來的人哪天住進來");
      else if (days !== null && (from > e! || from < s!)) no("fix", f("next.from"), `不在計費期間 ${md(form.start)}–${md(form.end)} 裡面`, { also: ["start", "end"] });
      else if (to !== null && from <= to) no("fix", f("next.from"), `${md(r.next.from)} 還算在${base.name}那邊。同一天只能算一個人，後來的人最早從 ${md(isoDay(to + 1))} 起算`, { also: [f("to")] });
      people.push({ ...base, id: r.id, from: form.start, to: r.to, stay: ok ? to! - s! + 1 : null });
      people.push({ id: `${r.id}:next`, room: i, name: nameOf(`${r.id}:next`), heads: r.next.heads, from: r.next.from, to: form.end, stay: ok ? e! - from! + 1 : null });
    } else if (r.partial) {
      const from = r.from ? dayNumber(r.from) : s;
      const to = r.to ? dayNumber(r.to) : e;
      if (days === null) ok = false;
      if (!r.from && !r.to) no("need", f("to"), `填${base.name}住進來或搬走的日子`);
      if (r.from && from === null) no("fix", f("from"), badDay(r.from));
      if (r.to && to === null) no("fix", f("to"), badDay(r.to));
      if (days !== null && from !== null && to !== null) {
        const outside = (d: number) => d < s! || d > e!;
        if (r.from && outside(from)) no("fix", f("from"), `不在計費期間 ${md(form.start)}–${md(form.end)} 裡面`, { also: ["start", "end"] });
        if (r.to && outside(to)) no("fix", f("to"), `不在計費期間 ${md(form.start)}–${md(form.end)} 裡面`, { also: ["start", "end"] });
        if (ok && to < from) no("fix", f("to"), "搬走比住進來還早，看一下是不是填反了", { also: [f("from")] });
      }
      people.push({ ...base, id: r.id, from: r.from || form.start, to: r.to || form.end, stay: ok ? to! - from! + 1 : null });
    } else {
      people.push({ ...base, id: r.id, from: "", to: "", stay: days ?? 1 });
    }

    const tag = () => mid.slice(before).forEach((x) => (x.who = base.name));
    tag();
    if (!meters) return;
    if (r.missing) {
      let own: bigint | null = null;
      if (r.estBy === "own") {
        const n = readNumber(r.est, 2);
        if (n.err === "empty") add(mid, "need", f("est"), `填大家談好${base.name}算幾度`);
        else if (n.err) add(mid, "fix", f("est"), n.err);
        else own = n.v!;
      }
      tag();
      uses.push({ room: i, total: null, segs: [], missing: true, own, hand: null });
      return;
    }
    const read = (k: "prev" | "curr" | "oldEnd" | "newStart", what: string) => {
      const n = readNumber(r[k], 2);
      if (n.err === "empty") add(mid, "need", f(k), `填${what}`);
      else if (n.err) add(mid, "fix", f(k), n.err);
      return n.v ?? null;
    };
    const prev = read("prev", `${base.name}的上期讀數`);
    const oldEnd = r.swapped ? read("oldEnd", "舊表拆下來時的讀數") : null;
    const newStart = r.swapped ? read("newStart", "新表裝上時的讀數") : null;
    const curr = read("curr", `${base.name}的本期讀數`);
    let segs: RoomUse["segs"] = [];
    ok = true;
    if (r.swapped) {
      if (prev !== null && oldEnd !== null && oldEnd < prev) no("fix", f("oldEnd"), `舊表拆下時 ${plain(oldEnd)}，比上期 ${plain(prev)} 還小`, { also: [f("prev")] });
      if (newStart !== null && curr !== null && curr < newStart) no("fix", f("curr"), `新表本期 ${plain(curr)}，比裝上時 ${plain(newStart)} 還小`, { also: [f("newStart")] });
      if (ok && prev !== null && oldEnd !== null && newStart !== null && curr !== null) segs = [{ label: "舊表", from: prev, to: oldEnd }, { label: "新表", from: newStart, to: curr }];
    } else if (prev !== null && curr !== null) {
      const old = carryOf(r);
      if (curr < prev && old?.added && curr >= old.base!)
        add(mid, "fix", f("prev"), `本期 ${plain(curr)} 比上期 ${plain(prev)} 還小，是上期估太多了。上期讀數改成 ${plain(curr)}，多收的 ${plain(prev - curr)} 度另外退給${base.name}`, { also: [f("curr")] });
      else if (curr < prev) add(mid, "fix", f("curr"), `本期 ${plain(curr)} 比上期 ${plain(prev)} 還小。換過表或跳滿歸零，請按「換過表」`, { also: [f("prev")] });
      else segs = [{ label: "", from: prev, to: curr }];
    }
    const total = segs.length ? segs.reduce((t, g) => t + g.to - g.from, ZERO) : null;

    tag();

    // 中途換人：交接那天的讀數把這一間切成兩段
    let hand: bigint | null = null;
    if (r.next && cleanNumber(r.next.hand) !== "") {
      const h = readNumber(r.next.hand, 2);
      const seg = segs[r.swapped && r.next.handOn === "new" ? 1 : 0];
      if (h.err) add(mid, "fix", f("next.hand"), h.err);
      else if (seg) {
        if (h.v! < seg.from || h.v! > seg.to) add(mid, "fix", f("next.hand"), `交接讀數要在${seg.label} ${plain(seg.from)} 到 ${plain(seg.to)} 之間`, { also: [f("prev"), f("curr")] });
        else hand = seg === segs[1] ? segs[0].to - segs[0].from + h.v! - seg.from : h.v! - seg.from;
      }
      tag();
      // 填了但用不了，就不能默默改成照天數拆
      if (hand === null && total !== null) {
        uses.push({ room: i, total: null, segs, missing: false, own: null, hand: null });
        return;
      }
    }
    uses.push({ room: i, total, segs, missing: false, own: null, hand });
  });

  for (const n of names) if (n.dup) add(mid, "note", `${n.id.replace(":next", "")}.${n.id.endsWith(":next") ? "next.name" : "name"}`, `有人同名，貼出去會標成「${n.name}」`);
  if (form.rooms.length === 0) add(mid, "need", "rooms", meters ? "先加一間" : "先加一個人");

  const manDays = (room: number) => {
    const list = people.filter((p) => p.room === room);
    return list.some((p) => p.stay === null) ? null : list.reduce((t, p) => t + p.heads * p.stay!, 0);
  };

  // 沒抄到的房間：先從總表和其他分表的差額裡扣掉，剩下的才是公電
  const rooms: RoomUse[] = [];
  let read = ZERO;
  let est = ZERO;
  let pub = ZERO;
  let over = false;
  let usage: Usage | null = null;
  if (meters) {
    const known = uses.filter((u) => !u.missing);
    const allRead = known.every((u) => u.total !== null);
    read = known.reduce((t, u) => t + (u.total ?? ZERO), ZERO);
    const baseDays = known.map((u) => manDays(u.room));
    const base = baseDays.some((d) => d === null) ? null : (baseDays as number[]).reduce((t, d) => t + d, 0);
    let allEst = true;
    for (const u of uses) {
      const r = form.rooms[u.room];
      let avg: RoomUse["avg"] = null;
      let total = u.total;
      if (u.missing) {
        total = u.own;
        if (r.estBy === "avg") {
          const mine = manDays(u.room);
          if (known.length === 0) add(mid, "fix", `${r.id}.est`, "沒有一間有讀數，沒辦法照平均估。改填談好的度數，或改選「沒有分表」");
          else if (allRead && base && mine !== null) {
            avg = { use: read, base, mine };
            total = toTenth(read * BigInt(mine), BigInt(base));
          }
        }
        if (total === null) allEst = false;
        else est += total;
      }
      if (total !== null) {
        const pair = r.next ? people.filter((p) => p.room === u.room) : [];
        rooms.push({
          room: u.room,
          total,
          segs: u.segs,
          from: u.missing ? "est" : "read",
          avg,
          carry: !u.missing && carryOf(r)?.added ? carryOf(r)!.est : null,
          splitByDays: pair.length && u.hand === null && pair.every((p) => p.stay !== null) ? { first: pair[0].heads * pair[0].stay!, next: pair[1].heads * pair[1].stay! } : null,
        });
      }
    }
    if (kwh !== null && allRead && read > kwh) {
      const more = kwhText(read - kwh);
      over = form.overOk === more;
      if (over && allEst) usage = { kwh, read, est, pub: ZERO, over, rooms };
      if (!over)
        add(end, "fix", "kwh", `各房實抄加起來 ${kwhText(read)} 度，比帳單的 ${kwhText(kwh)} 度還多 ${more} 度。先核對帳單度數和每一間的讀數`, {
          also: known.map((u) => `${form.rooms[u.room].id}.curr`),
          over: more,
        });
    } else if (kwh !== null && allRead && allEst && read + est > kwh) {
      const guess = uses.filter((u) => u.missing).map((u) => `${form.rooms[u.room].id}.est`);
      add(end, "fix", guess[0], `估了 ${kwhText(est)} 度，可是帳單扣掉實抄只剩 ${kwhText(kwh - read)} 度。先核對帳單度數；沒抄錯的話，${uses.some((u) => u.missing && form.rooms[u.room].estBy === "avg") ? "改選「大家談好一個度數」，" : ""}把估的改小`, { also: [...guess.slice(1), "kwh"] });
    } else if (kwh !== null && allRead && allEst) {
      pub = kwh - read - est;
      if (rooms.length === uses.length && uses.length > 0) usage = { kwh, read, est, pub, over: false, rooms };
      if (pub * BigInt(2) > kwh && uses.length > 0) add(end, "note", "share", "公電超過總度數的一半。先看看有沒有哪一間抄錯，或是帳單算兩個月、分表只抄到一個月");
      if (share === "use" && read + est === ZERO) add(end, "fix", "share", "每一間都是 0 度，沒辦法照用電量分，換一種分法");
    }
  }

  const issues = [...top, ...mid, ...end];
  if (issues.some((x) => x.level !== "note") || amount === null) return { issues, rooms, usage, result: null };

  // 每個人的份數
  const stays = people.map((p) => p.stay!);
  const sameDays = stays.every((d) => d === stays[0]);
  const owns = new Map<string, bigint>();
  for (const u of rooms) {
    const pair = people.filter((p) => p.room === u.room);
    if (pair.length === 1) owns.set(pair[0].id, u.total);
    else {
      const hand = uses.find((x) => x.room === u.room)!.hand;
      const mine = hand ?? toTenth(u.total * BigInt(u.splitByDays!.first), BigInt(u.splitByDays!.first + u.splitByDays!.next));
      const first = mine > u.total ? u.total : mine;
      owns.set(pair[0].id, first);
      owns.set(pair[1].id, u.total - first);
    }
  }
  const weightOf = (p: P) =>
    share === "heads" ? BigInt(p.heads)
    : share === "use" ? owns.get(p.id)!
    : share === "room" ? BigInt(sameDays ? 1 : p.stay!)
    : BigInt(p.heads * (sameDays ? 1 : p.stay!));
  const weights = people.map(weightOf);
  const weightSum = weights.reduce((t, w) => t + w, ZERO);

  // 金額＝帳單金額 ×（自己的度數＋公電 × 份數／總份數）÷ 總度數，通分成同一個分母
  const used = read + est;
  const den = !meters ? weightSum : over ? used : kwh! * weightSum;
  const nums = people.map((p, i) => (!meters ? amount! * weights[i] : over ? amount! * owns.get(p.id)! : amount! * (owns.get(p.id)! * weightSum + pub * weights[i])));
  const floors = nums.map((n) => n / den);
  const rests = nums.map((n) => n % den);
  const left = Number(amount - floors.reduce((t, f) => t + f, ZERO));

  // 零頭：小數最大的先補 1 元；一樣大就照名單順序，從說好的那個人開始
  const start = Math.max(0, people.findIndex((p) => p.id === form.first));
  const turn = (i: number) => (i - start + people.length) % people.length;
  const order = people.map((_, i) => i).sort((x, y) => (rests[x] === rests[y] ? turn(x) - turn(y) : rests[x] > rests[y] ? -1 : 1));
  const lucky = new Set(order.slice(0, left));
  const edge = left > 0 ? rests[order[left - 1]] : null;
  const level = edge === null ? [] : people.filter((_, i) => rests[i] === edge);
  const tie = level.length && level.some((p) => !lucky.has(people.indexOf(p))) ? level.map((p) => p.id) : [];

  // 補和沒補的人，小數位數要多到看得出差別
  let digits = 2;
  const cut = (i: number) => (rests[i] * BigInt(`1${"0".repeat(digits)}`)) / den;
  if (left > 0 && !tie.length) while (digits < 9 && order.slice(left).some((i) => rests[i] > ZERO && cut(i) === cut(order[left - 1]))) digits++;

  return {
    issues,
    rooms,
    usage,
    result: {
      mode: form.mode,
      share,
      amount: Number(amount),
      kwh: kwh ?? ZERO,
      start: days === null ? "" : form.start,
      end: days === null ? "" : form.end,
      days,
      sameDays,
      rooms,
      read,
      est,
      pub,
      over,
      payers: people.map((p, i) => ({
        id: p.id,
        room: p.room,
        name: p.name,
        heads: p.heads,
        days: days === null ? null : p.stay,
        from: p.from,
        to: p.to,
        own: owns.get(p.id) ?? ZERO,
        ownFrom: !meters ? "none" : rooms.find((u) => u.room === p.room)!.from === "est" || rooms.find((u) => u.room === p.room)!.splitByDays ? "est" : "read",
        weight: weights[i],
        num: nums[i],
        floor: floors[i],
        rest: rests[i],
        extra: lucky.has(i),
        pay: Number(floors[i]) + (lucky.has(i) ? 1 : 0),
      })),
      den,
      weightSum,
      left,
      tie,
      first: people[start]?.id ?? "",
      digits,
    },
  };
}

/** 用欄位名字改一格，例如 "amount"、"r1.curr"、"r2.next.hand" */
export function patch(form: Form, field: string, value: string): Form {
  const [id, key, deep] = field.split(".");
  if (!key) return { ...form, [id]: value };
  return {
    ...form,
    rooms: form.rooms.map((r) => (r.id !== id ? r : key === "next" ? (r.next ? { ...r, next: { ...r.next, [deep]: value } } : r) : { ...r, [key]: value })),
  };
}
