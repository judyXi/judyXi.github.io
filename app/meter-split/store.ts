// 表單的初始值、範例、存檔讀回、換到下一期。
import { CARRY, MAX_HEADS, MAX_ROOMS, carryOf, cleanNumber, dayNumber, isoDay, plain, type Form, type Mode, type Next, type Result, type Room } from "./split";
import type { Version } from "./message";

/** 存在這台裝置的瀏覽器，下一期可以接著用 */
export const STORAGE_KEY = "meter-split:v1";
export const NAME_MAX = 20;

export type Saved = { form: Form; last: Version | null; before: Version | null };

export const emptyRoom = (id: string, hue = Number(id.slice(1)) - 1): Room => ({
  id, hue, name: "", heads: 1, prev: "", curr: "", swapped: false, oldEnd: "", newStart: "0", missing: false, estBy: "avg", est: "",
  partial: false, from: "", to: "", next: null, carry: "",
});
export const emptyNext = (): Next => ({ name: "", heads: 1, from: "", hand: "", handOn: "new" });
export const emptyForm = (): Form => ({
  mode: "meters", amount: "", kwh: "", start: "", end: "", rooms: ["r1", "r2", "r3"].map(emptyRoom), share: "days", overOk: "", first: "",
});

/** 用過的編號不再用，刪掉再加才不會跟上一版搞混 */
export function newRoomId(rooms: Room[], more: string[] = []): string {
  const used = [...rooms.map((r) => r.id), ...more].map((id) => Number(/^r(\d+)/.exec(id)?.[1] ?? 0));
  return `r${Math.max(0, ...used) + 1}`;
}

/** 還沒人用的第一個顏色 */
export const freeHue = (rooms: Room[]) => Array.from({ length: MAX_ROOMS }, (_, i) => i).find((i) => !rooms.some((r) => r.hue === i)) ?? 0;

/** 範例：一間照抄、一間中途搬走、一間換過表。選了「沒有分表」就看沒有分表的例子 */
export function sampleForm(mode: Mode = "meters"): Form {
  const [a, b, c] = ["r1", "r2", "r3"].map(emptyRoom);
  return {
    ...emptyForm(),
    mode,
    amount: "3280",
    kwh: "620",
    start: "2026-10-15",
    end: "2026-12-14",
    rooms: [
      { ...a, name: "阿明", prev: "1204", curr: "1384" },
      { ...b, name: "小美", prev: "880", curr: "958", partial: true, to: "2026-11-14" },
      { ...c, name: "阿德", prev: "2210", curr: "142", swapped: true, oldEnd: "2290" },
    ],
  };
}

export const isBlankForm = (f: Form) =>
  !f.amount && !f.kwh && !f.start && !f.end && f.rooms.every((r) => !r.name && !r.prev && !r.curr && !r.oldEnd && !r.est && !r.missing && !r.swapped && !r.partial && !r.next && r.heads === 1);

const text = (v: unknown, max = 40) => (typeof v === "string" ? v.slice(0, max) : "");
const oneOf = <T extends string>(v: unknown, list: readonly T[], other: T): T => (list.includes(v as T) ? (v as T) : other);
const heads = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_HEADS ? (v as number) : 1);
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : null);

function readVersion(v: unknown): Version | null {
  const d = obj(v);
  if (!d || !Number.isSafeInteger(d.amount) || !Array.isArray(d.pays)) return null;
  const pays = d.pays.filter((p): p is [string, string, number] => Array.isArray(p) && typeof p[0] === "string" && typeof p[1] === "string" && Number.isSafeInteger(p[2]));
  return pays.length === d.pays.length ? { amount: d.amount as number, period: text(d.period), est: d.est === true, pays: pays.map(([a, b, c]) => [a, b, c]) } : null;
}

/** 存檔壞掉或被改過，也只會變成空白，不會整頁掛掉 */
export function parseSaved(raw: string | null): Saved | null {
  let d: Record<string, unknown> | null = null;
  try {
    d = obj(JSON.parse(raw ?? "null"));
  } catch {
    return null;
  }
  const f = obj(d?.form);
  if (!f || !Array.isArray(f.rooms)) return null;
  const seen = new Set<string>();
  const rooms = f.rooms.slice(0, MAX_ROOMS).flatMap((x): Room[] => {
    const r = obj(x);
    if (!r || typeof r.id !== "string" || !/^r\d{1,6}$/.test(r.id) || seen.has(r.id)) return [];
    seen.add(r.id);
    const n = obj(r.next);
    return [{
      id: r.id, hue: Number.isInteger(r.hue) && (r.hue as number) >= 0 && (r.hue as number) < MAX_ROOMS ? (r.hue as number) : seen.size - 1, name: text(r.name), heads: heads(r.heads), prev: text(r.prev), curr: text(r.curr), swapped: r.swapped === true, oldEnd: text(r.oldEnd), newStart: text(r.newStart),
      missing: r.missing === true, estBy: oneOf(r.estBy, ["avg", "own"], "avg"), est: text(r.est), partial: r.partial === true && !n, from: text(r.from), to: text(r.to),
      carry: CARRY.test(text(r.carry)) ? text(r.carry) : "",
      next: n && { name: text(n.name), heads: heads(n.heads), from: text(n.from), hand: text(n.hand), handOn: oneOf(n.handOn, ["old", "new"], "new") },
    }];
  });
  return {
    form: {
      mode: oneOf(f.mode, ["meters", "even"], "meters"), amount: text(f.amount), kwh: text(f.kwh), start: text(f.start), end: text(f.end),
      rooms: rooms.length ? rooms : emptyForm().rooms, share: oneOf(f.share, ["days", "room", "use", "heads"], "days"), overOk: text(f.overOk), first: text(f.first),
    },
    last: readVersion(d!.last),
    before: readVersion(d!.before),
  };
}

/** 沒抄到、先估了 est 度：下一期的上期讀數要把估過的加進去，才不會等抄到了又收一次 */
function carryOver(r: Room, est: bigint): Pick<Room, "prev" | "carry"> {
  const old = carryOf(r);
  const known = /^\d{1,8}(\.\d{1,2})?$/.test(cleanNumber(r.prev));
  const guessed = (old?.added || (old && !known) ? old.est : BigInt(0)) + est;
  const last = old?.added ? plain(old.base!) : known ? cleanNumber(r.prev) : "";
  const carry = `${last}+${plain(guessed)}`;
  const base = carryOf({ carry, prev: "" })?.base ?? null;
  return { carry, prev: base === null ? "" : plain(base + guessed) };
}

/** 換到下一期：這期的本期讀數變成上期，搬走的人拿掉，多付過 1 元的人排到後面 */
export function nextPeriod(form: Form, result: Result): Form {
  const end = dayNumber(form.end);
  const rooms = form.rooms.flatMap((r, i): Room[] => {
    const est = r.missing && result.rooms.find((u) => u.room === i)?.total;
    const fresh: Room = { ...emptyRoom(r.id, r.hue), name: r.name, heads: r.heads, ...(est ? carryOver(r, est) : { prev: r.missing ? r.prev : r.curr }) };
    if (r.next) return [{ ...fresh, name: r.next.name, heads: r.next.heads }];
    const gone = r.partial && r.to !== "" && r.to !== form.end;
    if (!gone) return [fresh];
    return form.mode === "even" ? [] : [{ ...fresh, name: "", heads: 1 }];
  });
  let first = form.first;
  if (result.tie.length) {
    // 從這期開始補的人往下數，第一個一樣大卻還沒補到的，下期先補。已經搬走的跳過
    const from = Math.max(0, result.payers.findIndex((p) => p.id === result.first));
    const turn = [...result.payers.slice(from), ...result.payers.slice(0, from)];
    const waiting = turn.filter((p) => result.tie.includes(p.id) && !p.extra).map((p) => p.id.replace(":next", ""));
    first = waiting.find((id) => rooms.some((r) => r.id === id)) ?? "";
  }
  return {
    ...form, amount: "", kwh: "", start: end === null ? "" : isoDay(end + 1), end: "", overOk: "",
    rooms: rooms.length ? rooms : [emptyRoom("r1")], first: rooms.some((r) => r.id === first) ? first : "",
  };
}
