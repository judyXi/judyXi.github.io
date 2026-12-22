// 貼進 LINE 的那段話，還有畫面上共用的算式寫法。
// 每個人那一行都是可以直接按計算機的算式，照著按會得到同一個數字。
import { TOOL_URL, ZERO, kwhText, type Payer, type Result, type RoomUse } from "./split";

export const yuan = (n: number | bigint) => n.toLocaleString("en-US");
const dayText = (iso: string) => `${+iso.slice(0, 4)}/${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
export const shortDay = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
export function periodText(start: string, end: string) {
  return `${dayText(start)}–${start.slice(0, 4) === end.slice(0, 4) ? shortDay(end) : dayText(end)}`;
}

/** 還沒去掉小數的金額。除不盡的後面加「…」，不四捨五入，跟計算機按出來的前幾位一樣 */
export function exactYuan(p: Pick<Payer, "floor" | "rest">, den: bigint, digits: number): string {
  if (p.rest === ZERO) return yuan(p.floor);
  const scale = BigInt(`1${"0".repeat(digits)}`);
  const dec = ((p.rest * scale) / den).toString().padStart(digits, "0");
  return (p.rest * scale) % den === ZERO ? `${yuan(p.floor)}.${dec.replace(/0+$/, "")}` : `${yuan(p.floor)}.${dec}…`;
}

/** 電表上的數字，照表面寫，不加千分位 */
export const readingText = (v: bigint) => kwhText(v).replaceAll(",", "");

/** 平均一度多少錢，只給人參考，算錢不用這個四捨五入過的數字 */
export const unitPrice = (r: Result) => (Number((BigInt(r.amount) * BigInt(100_000)) / r.kwh) / 1000).toFixed(2);

export const SHARE_NAME = {
  days: { title: "每人每天一份", hint: "住半個月算半個月" },
  room: { title: "每間一份", hint: "不管住幾個人" },
  use: { title: "用越多分越多", hint: "照各自的度數" },
  heads: { title: "不看天數平分", hint: "有住過就算一份" },
} as const;

/** 這次實際的分法叫什麼：大家都住滿時，每人每天一份就是照人數分 */
export const shareTitle = (r: Result): string => (r.share === "days" && r.sameDays ? "照人數分" : SHARE_NAME[r.share].title);

/** 這個人占幾份：畫面和 LINE 用同一種寫法 */
export function shareFraction(r: Result, p: Payer): string {
  return r.share === "use" ? `${kwhText(p.weight)}/${kwhText(r.weightSum)}` : `${p.weight}/${r.weightSum}`;
}

/** 份數怎麼來的 */
export function shareReason(r: Result): string {
  const total = r.share === "use" ? `${kwhText(r.weightSum)} 度` : `${yuan(r.weightSum)} 份`;
  if (r.share === "use") return `照各自的度數分，合計 ${total}`;
  const plain = r.sameDays || r.share === "heads";
  const each = r.payers.map((p) => {
    if (r.share === "room") return `${p.name} ${plain ? "1 份" : `${p.days} 天`}`;
    return `${p.name} ${plain ? `${p.heads} 人` : p.heads > 1 ? `${p.heads} 人×${p.days} 天` : `${p.days} 天`}`;
  });
  const same = r.payers.every((p) => p.weight === r.payers[0].weight);
  if (same) return plain && r.payers[0].weight === BigInt(1) ? `${r.payers.length} ${r.share === "room" ? "間" : "人"}各 1 份，共 ${total}` : `大家一樣多，共 ${total}`;
  return `${each.join("、")}，共 ${total}`;
}

/** 可以直接按計算機的算式，不含答案 */
export function formula(r: Result, p: Payer): string {
  const a = yuan(r.amount);
  if (r.mode === "even") return `${a}×${shareFraction(r, p)}`;
  if (r.over) return `${a}×${kwhText(p.own)}÷${kwhText(r.read + r.est)}`;
  const mine = r.pub === ZERO ? kwhText(p.own) : `(${kwhText(p.own)}＋${kwhText(r.pub)}×${shareFraction(r, p)})`;
  return `${a}×${mine}÷${kwhText(r.kwh)}`;
}

/** 這一間的度數怎麼來的 */
export function roomReason(r: Result, u: RoomUse): string {
  const total = `${kwhText(u.total)} 度`;
  if (u.from === "est") {
    if (!u.avg) return `估 ${total}（沒抄到，大家談好的度數）`;
    const unit = r.days === null ? "人" : "人天";
    return `估 ${total}（沒抄到。照其他房平均：${kwhText(u.avg.use)} 度÷${u.avg.base} ${unit}×${u.avg.mine} ${unit}，取到 0.1 度）`;
  }
  return `${u.segs.map((g) => `${g.label && `${g.label} `}${readingText(g.from)}→${readingText(g.to)}`).join("、")}＝${total}（實抄${u.segs.length > 1 ? "，換過表，兩段相加" : ""}${u.carry ? `，上期讀數含之前估過的 ${kwhText(u.carry)} 度` : ""}）`;
}

export function splitReason(r: Result, u: RoomUse): string | null {
  const [a, b] = r.payers.filter((p) => p.room === u.room);
  if (!b) return null;
  const parts = `${a.name} ${kwhText(a.own)} 度、${b.name} ${kwhText(b.own)} 度`;
  const days = `${a.name}住到 ${shortDay(a.to)}，${b.name}從 ${shortDay(b.from)} 起`;
  if (!u.splitByDays) return `${days}，照交接那天的讀數拆：${parts}（實抄）`;
  const unit = a.heads > 1 || b.heads > 1 ? "人天" : "天";
  return `${days}，交接那天沒抄表，照 ${u.splitByDays.first} ${unit}比 ${u.splitByDays.next} ${unit}拆：${parts}（估算）`;
}

const names = (r: Result, ids: string[]) => ids.map((id) => r.payers.find((p) => p.id === id)!.name);

/** 零頭怎麼分，一句一句講 */
export function remainderLines(r: Result): string[] {
  if (r.left === 0) return ["每個人剛好都是整數，沒有零頭要分。"];
  const extra = r.payers.filter((p) => p.extra);
  const floors = r.amount - r.left;
  const out = [`每個人先去掉小數，加起來 ${yuan(floors)} 元，離帳單還差 ${r.left} 元。`];
  if (!r.tie.length) {
    out.push(`小數最大的先補 1 元：${extra.map((p) => p.name).join("、")}。`);
    return out;
  }
  const sure = extra.filter((p) => !r.tie.includes(p.id));
  const tied = extra.filter((p) => r.tie.includes(p.id));
  if (sure.length) out.push(`小數最大的先補 1 元：${sure.map((p) => p.name).join("、")}。`);
  const starter = r.first === r.payers[0].id ? "照名單順序補" : `說好這次從${names(r, [r.first])[0]}開始，照名單順序補`;
  out.push(`${names(r, r.tie).join("、")}的小數一樣大，${starter}，所以${tied.map((p) => p.name).join("、")}多付 1 元。下期可以換人。`);
  return out;
}

/** 一間好幾個人合付時，每個人拿多少出來 */
export function perHead(p: Pick<Payer, "pay" | "heads">): string | null {
  if (p.heads < 2) return null;
  const low = Math.floor(p.pay / p.heads);
  const more = p.pay % p.heads;
  if (more === 0) return `${p.heads} 人平分，每人 ${yuan(low)} 元`;
  return `${p.heads} 人平分，${more} 人出 ${yuan(low + 1)} 元、${p.heads - more} 人出 ${yuan(low)} 元`;
}

/** 度數是估的有誰 */
export const estimated = (r: Result) => r.payers.filter((p) => p.ownFrom === "est").map((p) => p.name);

// ── 跟上一次貼出去的比 ────────────────────────────────

export type Version = { amount: number; period: string; est: boolean; pays: [id: string, name: string, pay: number][] };
export const versionOf = (r: Result): Version => ({
  amount: r.amount,
  period: r.start && `${r.start}/${r.end}`,
  est: r.payers.some((p) => p.ownFrom === "est"),
  pays: r.payers.map((p) => [p.id, p.name, p.pay]),
});
export const sameVersion = (a: Version, b: Version) =>
  a.amount === b.amount && a.pays.length === b.pays.length && a.pays.every(([id, , pay], i) => b.pays[i][0] === id && b.pays[i][2] === pay);

/** 兩版是不是同一張帳單。日期沒填、金額又不一樣就不確定：可能是打錯改正，也可能已經是下個月 */
export function sameBill(a: Version, b: Version): "yes" | "maybe" | "no" {
  if (a.amount === b.amount || (a.period && a.period === b.period)) return "yes";
  return a.period && b.period ? "no" : "maybe";
}

/** 每個人跟上一版差多少；都沒變就是空的 */
export function changes(before: Version, now: Version): string[] {
  const old = new Map(before.pays.map(([id, , pay]) => [id, pay]));
  const out: string[] = [];
  for (const [id, name, pay] of now.pays) {
    const was = old.get(id);
    if (was === undefined) out.push(`${name} 新加入，付 ${yuan(pay)} 元`);
    else if (was !== pay) out.push(`${name} ${yuan(was)}→${yuan(pay)} 元，${pay > was ? `多 ${yuan(pay - was)}` : `少 ${yuan(was - pay)}`} 元`);
  }
  for (const [id, name, pay] of before.pays) if (!now.pays.some((p) => p[0] === id)) out.push(`${name} 不在這一版，上一版是 ${yuan(pay)} 元`);
  return out;
}

export function lineText(r: Result, before: Version | null = null): string {
  const out: string[] = [];
  const diff = before ? changes(before, versionOf(r)) : [];
  out.push(diff.length ? "【電費分帳・更正版】" : "【電費分帳】");
  if (r.start) out.push(`${periodText(r.start, r.end)}，共 ${r.days} 天`);
  out.push(r.mode === "even" ? `帳單 ${yuan(r.amount)} 元` : `帳單 ${yuan(r.amount)} 元、${kwhText(r.kwh)} 度`);

  out.push("", "■ 每人付多少");
  for (const p of r.payers) {
    const each = perHead(p);
    out.push(`${p.name} ${yuan(p.pay)} 元${each ? `（${each}）` : ""}`);
  }
  out.push(`合計 ${yuan(r.amount)} 元，跟帳單一樣`);
  const guessed = estimated(r);
  if (guessed.length) out.push(`※ ${guessed.join("、")}的度數有估算，之後有抄到讀數再重算一版`);

  if (diff.length) {
    out.push("", "■ 跟上一版差多少", ...diff);
    if (before!.amount !== r.amount) out.push(`帳單金額 ${yuan(before!.amount)}→${yuan(r.amount)} 元`);
    out.push("已經照上一版付的，多退少補就好");
  }

  if (r.mode === "meters") {
    out.push("", "■ 各房用幾度");
    for (const u of r.rooms) {
      const who = r.payers.filter((p) => p.room === u.room);
      out.push(`${who.map((p) => p.name).join("／")} ${roomReason(r, u)}`);
      const split = splitReason(r, u);
      if (split) out.push(`　${split}`);
    }
    if (r.over) {
      out.push("", "■ 公電", `各房加起來 ${kwhText(r.read + r.est)} 度，比帳單的 ${kwhText(r.kwh)} 度多，這期不另外算公電。大家說好照各房度數的比例分整張帳單（議定）`);
    } else {
      const minus = r.rooms.map((u) => kwhText(u.total)).join("−");
      out.push("", "■ 公電（走廊燈、冰箱這些大家一起用的）", `${kwhText(r.kwh)}${minus && `−${minus}`}＝${kwhText(r.pub)} 度${r.rooms.some((u) => u.from === "est") ? "（估的度數已經先扣掉，不會再收一次）" : ""}`);
      if (r.pub > ZERO) out.push(`分法（議定）：${shareTitle(r)}`, shareReason(r));
    }
    out.push("", "■ 換成錢", r.over ? "帳單金額×自己的度數÷各房合計" : r.pub > ZERO ? "帳單金額×(自己的度數＋公電×份數)÷總度數" : "帳單金額×自己的度數÷總度數");
  } else {
    out.push("", "■ 怎麼算", `分法（議定）：${shareTitle(r)}`, shareReason(r));
  }
  for (const p of r.payers) out.push(`${p.name} ${formula(r, p)}＝${exactYuan(p, r.den, r.digits)}`);

  out.push("", "■ 零頭", ...remainderLines(r), "", `自己算算看：${TOOL_URL}`);
  return out.join("\n");
}
