// 把點過的圖案翻成一句話。只看點過的，沒點到的一律當作不知道。
import { TOOL_URL, groupsOf, optionsOf, systemOf, type Group, type GroupId, type Option, type SystemId, type Wash } from "./labels";

/** unclear：看不清楚或沒有一樣的；absent：標籤上沒有這一枚 */
export type Pick = string;
export type Picks = Partial<Record<GroupId, Pick>>;
/** 台灣和日本新標的圖案一樣，共用一份；日本舊標長得不同，自己一份 */
export type SetId = "modern" | "old";
export type Marks = { picks: Picks; two: boolean; wash2: string | null };
export type State = { system: SystemId; sets: Record<SetId, Marks> };

export const NO_MARKS: Marks = { picks: {}, two: false, wash2: null };
export const EMPTY: State = { system: "tw", sets: { modern: NO_MARKS, old: NO_MARKS } };

export const setOf = (system: SystemId): SetId => (system === "jpold" ? "old" : "modern");
export const marksOf = (s: State) => s.sets[setOf(s.system)];
const withMarks = (s: State, marks: Marks): State => ({ ...s, sets: { ...s.sets, [setOf(s.system)]: marks } });

const find = (system: SystemId, group: GroupId, pick: Pick | null | undefined): Option | undefined => {
  const g = pick && groupsOf(system).find((x) => x.id === group);
  return g ? optionsOf(g).find((o) => o.id === pick) : undefined;
};
const valid = (system: SystemId, group: GroupId, pick: Pick) =>
  groupsOf(system).some((g) => g.id === group) && (pick === "unclear" || pick === "absent" || !!find(system, group, pick));

/** 點一枚。平常是換掉原本那枚；勾了「兩個水盆」時，水盆可以留兩枚 */
export function choose(s: State, group: GroupId, pick: Pick): State {
  if (!valid(s.system, group, pick)) return s;
  const m = marksOf(s);
  const plain = pick !== "unclear" && pick !== "absent";
  if (group !== "wash" || !m.two || !plain) {
    const reset = group === "wash" ? { two: false, wash2: null } : {};
    return withMarks(s, { ...m, ...reset, picks: { ...m.picks, [group]: pick } });
  }
  const first = find(s.system, "wash", m.picks.wash);
  if (!first) return withMarks(s, { ...m, picks: { ...m.picks, wash: pick }, wash2: null });
  if (pick === m.picks.wash) {
    // 再點一次就拿掉，剩下的那枚補上來
    const picks = { ...m.picks };
    if (m.wash2) picks.wash = m.wash2;
    else delete picks.wash;
    return withMarks(s, { ...m, picks, wash2: null });
  }
  return withMarks(s, { ...m, wash2: pick === m.wash2 ? null : pick });
}

export function clear(s: State, group: GroupId): State {
  const m = marksOf(s);
  const picks = { ...m.picks };
  delete picks[group];
  return withMarks(s, { ...m, picks, ...(group === "wash" ? { two: false, wash2: null } : {}) });
}

export const setTwo = (s: State, two: boolean): State => withMarks(s, { ...marksOf(s), two, wash2: null });

/** 換國家：新的那邊沒有的圖案要拿掉，並回報拿掉哪幾類 */
export function switchTo(s: State, system: SystemId): { state: State; dropped: string[] } {
  const next = { ...s, system };
  const m = marksOf(next);
  const picks: Picks = {};
  const dropped: string[] = [];
  for (const [g, p] of Object.entries(m.picks) as [GroupId, Pick][]) {
    if (valid(system, g, p)) picks[g] = p;
    else dropped.push(groupsOf(s.system).find((x) => x.id === g)?.name ?? g);
  }
  let { two, wash2 } = m;
  if (wash2 && !valid(system, "wash", wash2)) {
    wash2 = null;
    if (!dropped.includes("水洗")) dropped.push("水洗");
  }
  if (!picks.wash && wash2) [picks.wash, wash2] = [wash2, null];
  if (picks.wash === undefined) two = false;
  return { state: withMarks(next, { picks, two, wash2 }), dropped };
}

/** 存檔壞掉或被改過，也只留認得的 */
export function restore(raw: unknown): State | null {
  const d = raw as Partial<State> | null;
  if (!d || typeof d !== "object" || !["tw", "jp", "jpold"].includes(d.system as string)) return null;
  const system = d.system as SystemId;
  const read = (set: SetId): Marks => {
    const as: SystemId = set === "old" ? "jpold" : system === "jpold" ? "jp" : system;
    const m = d.sets?.[set];
    const picks: Picks = {};
    for (const [g, p] of Object.entries(m?.picks ?? {}) as [GroupId, unknown][]) if (typeof p === "string" && valid(as, g, p)) picks[g] = p;
    const first = find(as, "wash", picks.wash);
    const two = m?.two === true && (!picks.wash || !!first);
    const wash2 = two && first && typeof m?.wash2 === "string" && m.wash2 !== picks.wash && find(as, "wash", m.wash2) ? m.wash2 : null;
    return { picks, two, wash2 };
  };
  return { system, sets: { modern: read("modern"), old: read("old") } };
}

export type Level = "wait" | "can" | "hand" | "no" | "ask";
export type Row = { group: Group; pick: Pick; options: Option[]; text: string };
export type Reading = {
  level: Level;
  title: string;
  sub: string;
  /** 其他限制的短句 */
  briefs: string[];
  /** 兩枚圖案要一起看才知道的事 */
  notes: string[];
  rows: Row[];
  /** 還沒點的 */
  left: Group[];
  cycle: 0 | 1 | 2 | null;
  max: number | null;
};

/** 沒有水盆可以對的時候。很多國外的標只印字，照字做就對了 */
const ASK = "翻翻有沒有第二張標，有寫字就照字做，都沒有就問店家、品牌。";

const PROGRAM = ["選一般洗程", "選溫和的洗程（柔洗、弱洗）", "選最輕柔的洗程"] as const;
const OLD_PROGRAM = ["選一般洗程", "選弱水流"] as const;

/** 兩枚水盆不一樣時，照比較嚴的：不能洗 > 手洗 > 機洗，水溫取低的，洗程取輕的 */
function stricter(a: Wash, b: Wash): Wash {
  if (a.how === "no" || b.how === "no") return { how: "no" };
  const max = Math.min(a.max, b.max);
  if (a.how === "hand" || b.how === "hand") return { how: "hand", max };
  return { how: "machine", max, cycle: Math.max(a.cycle, b.cycle) as 0 | 1 | 2 };
}

const machineText = (w: Extract<Wash, { how: "machine" }>, old: boolean) => `水溫最高 ${w.max} 度，${old ? OLD_PROGRAM[w.cycle as 0 | 1] : PROGRAM[w.cycle]}。`;

export function read(s: State): Reading {
  const { picks, wash2 } = marksOf(s);
  const old = s.system === "jpold";
  const groups = groupsOf(s.system);
  const rows: Row[] = [];
  for (const group of groups) {
    const pick = picks[group.id];
    if (!pick) continue;
    if (pick === "absent") rows.push({ group, pick, options: [], text: group.absent });
    else if (pick === "unclear") rows.push({ group, pick, options: [], text: "這一枚認不出來，就當作不知道，不要用別的圖案猜。" });
    else {
      const o = find(s.system, group.id, pick);
      if (!o) continue;
      const other = group.id === "wash" ? find(s.system, "wash", wash2) : undefined;
      rows.push({ group, pick, options: other ? [o, other] : [o], text: o.text });
    }
  }
  const left = groups.filter((g) => !rows.some((r) => r.group === g));
  const picked = (id: GroupId) => rows.find((r) => r.group.id === id);
  const option = (id: GroupId) => picked(id)?.options[0];

  // 洗完怎麼脫水，寫在晾乾或「擰」那一枚上
  const spin = option("wring")?.spin ?? option("line")?.spin;
  const notes: string[] = [];
  const briefs = rows.filter((r) => r.group.id !== "wash").map((r) => (r.options[0] ? r.options[0].brief : `${r.group.name}${r.pick === "absent" ? "沒標" : "認不出來"}`));
  const base = { briefs, notes, rows, left, cycle: null, max: null } as const;

  const wash = picked("wash");
  if (!wash) {
    return rows.length
      ? { ...base, level: "wait", title: old ? "先別丟，還沒看水洗那枚" : "先別丟，還沒看到水盆", sub: `你點的都沒說能不能機洗。找找${old ? "像洗衣機或水盆的" : "水盆"}那一枚。` }
      : { ...base, level: "wait", title: "能不能丟洗衣機？", sub: old ? "先點跟衣服上一樣的洗衣機或水盆。" : "先點跟衣服上一樣的水盆。" };
  }
  if (wash.pick === "unclear") {
    return { ...base, level: "ask", title: "認不出這一枚，先別丟洗衣機", sub: `別的圖案推不出這一枚。${ASK}` };
  }
  if (wash.pick === "absent") {
    const why = old
      ? "日本舊標不能省略這一枚，可能是磨掉了。"
      : s.system === "jp"
        ? "日本規定沒印的等於沒禁止，但水溫和洗程都看不到，也可能是磨掉了。"
        : "台灣規定一定要標水洗，這張可能不完整。";
    return { ...base, level: "ask", title: "沒有水洗圖案，先別丟洗衣機", sub: `${why}${ASK}` };
  }

  const [a, b] = wash.options.map((o) => o.wash!);
  const w = b ? stricter(a, b) : a;
  const drain = spin === "no" ? (w.how === "hand" ? "洗完不要擰、不要脫水。" : "洗完不要脫水。") : spin === "short" ? (w.how === "hand" ? "輕輕擰就好，脫水時間要短。" : "脫水時間要短。") : "";

  const tumble = option("tumble");
  if (w.how === "no") {
    const dry = option("dryclean");
    const wet = option("wetclean");
    if (dry?.tone === "no" && wet?.tone === "no") notes.push("水洗、乾洗、濕洗都打叉。這件要怎麼清，先問品牌或洗衣店。");
    else if (wet && wet.tone !== "no") notes.push("W 是洗衣店的專業濕洗，在家還是不能水洗。");
    if (tumble && tumble.tone !== "no") notes.push("水洗打叉，方框卻說可以烘。這兩枚兜不攏，先照「不能水洗」，再問店家。");
  }
  const all = { ...base, max: w.how === "no" ? null : w.max, cycle: w.how === "machine" ? w.cycle : null };

  if (b) {
    if (a.how === "machine" && b.how === "machine") {
      return { ...all, level: "can", title: "可以丟洗衣機，照嚴的那枚", sub: `兩枚都能機洗，兩邊都顧到：${machineText(w as Extract<Wash, { how: "machine" }>, old)}${drain}` };
    }
    if (a.how !== "machine" && b.how !== "machine") {
      return a.how === b.how
        ? { ...all, level: a.how, title: "不要丟洗衣機，用手洗", sub: `兩個水盆的水溫不一樣，照低的：最高 ${all.max} 度。${drain}` }
        : { ...all, level: "no", title: "不能丟洗衣機", sub: "一個水盆說手洗，一個打叉。先照打叉的，不要水洗，再問店家。" };
    }
    return {
      ...all,
      level: "ask",
      title: "兩枚不一樣，先別丟洗衣機",
      sub: w.how === "no" ? "一個可以機洗，一個打叉。找出哪一張是這件的；分不出來就先不要水洗。" : `一個可以機洗，一個只能手洗。找出哪一張是這件的；分不出來就手洗，水溫最高 ${w.max} 度。`,
    };
  }
  if (w.how === "no") return { ...all, level: "no", title: "不能丟洗衣機，手洗也不行", sub: "水盆打叉，就是在家不能水洗。" };
  if (w.how === "hand") return { ...all, level: "hand", title: "不要丟洗衣機，用手洗", sub: `水溫最高 ${w.max} 度。${drain}` };
  const also = old && w.cycle === 1 ? "輕輕手洗也可以。" : "";
  return { ...all, level: "can", title: "可以丟洗衣機", sub: `${machineText(w, old)}${also}${drain}` };
}

/** 傳給家人的那段字 */
export function shareText(s: State): string {
  const r = read(s);
  const names = r.left.map((g) => g.name);
  return [
    `這件衣服：${r.title}。`.replace("？。", "？"),
    r.sub,
    ...(r.max !== null ? ["水溫是上限，更低也可以。"] : []),
    ...(r.briefs.length ? [`其他：${r.briefs.join("、")}。`] : []),
    ...r.notes,
    ...(names.length ? [`還沒看：${names.join("、")}。`] : []),
    `（照${s.system === "tw" ? "台灣洗標" : systemOf(s.system).name}翻的）${TOOL_URL}`,
  ].join("\n");
}
