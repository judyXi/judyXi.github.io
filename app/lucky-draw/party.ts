// 一場抽獎的資料和每一個動作。純函式：給舊的狀態，回傳新的狀態。
// 三條不能破的規矩：
// 1. 一個人手上最多一個有效的獎。
// 2. 一個獎發出去的份數，不會超過名額。
// 3. 抽到誰，在按下開始的那一刻就決定並記下來。動畫只是演出，重新整理也不會改變結果。
// 檢查：node --test scripts/lucky-draw/logic.test.mjs
import type { Entry, PrizeEntry } from "./roster";
import { MAX_SEATS, sameKey, tidy } from "./roster";

export type Person = {
  id: string;
  name: string;
  tag: string;
  /** 辨認同一個人用 */
  key: string;
  /** 不在抽獎池：人不在、放棄，或主持人先拿掉 */
  out: boolean;
};
export type Prize = { id: string; name: string; seats: number; bonus: boolean };
/** won 有效；back 取消，人放回抽獎池；gone 取消，人不再抽 */
export type WinState = "won" | "back" | "gone";
export type Win = { id: string; prizeId: string; personId: string; at: number; state: WinState };
/** 正在台上的這一抽。shown 是揭曉了沒有 */
export type Batch = { id: string; prizeId: string; winIds: string[]; shown: boolean };
export type Party = {
  v: 1;
  /** 每改一次加一，兩個分頁同時開著時用來分先後 */
  rev: number;
  seq: number;
  title: string;
  people: Person[];
  prizes: Prize[];
  wins: Win[];
  batch: Batch | null;
  /** 台上現在是哪個獎 */
  prizeId: string;
};
/** 一次最多抽幾位。再多，後排就看不清楚名字 */
export const MAX_AT_ONCE = 20;

// ── 看 ─────────────────────────────────────────────────
export const activeWins = (p: Party, prizeId?: string) => p.wins.filter((w) => w.state === "won" && (!prizeId || w.prizeId === prizeId));
export const winOf = (p: Party, personId: string) => p.wins.find((w) => w.personId === personId && w.state === "won");
export function pool(p: Party): Person[] {
  const taken = new Set(activeWins(p).map((w) => w.personId));
  return p.people.filter((x) => !x.out && !taken.has(x.id));
}
export const prizeOf = (p: Party, id: string) => p.prizes.find((x) => x.id === id);
export const personOf = (p: Party, id: string) => p.people.find((x) => x.id === id);
export const openSeats = (p: Party, prizeId: string) => Math.max(0, (prizeOf(p, prizeId)?.seats ?? 0) - activeWins(p, prizeId).length);
export const totalSeats = (p: Party) => p.prizes.reduce((n, x) => n + x.seats, 0);
export const nameTag = (x: Pick<Person, "name" | "tag">) => (x.tag ? `${x.name}（${x.tag}）` : x.name);
/** 還沒揭曉的得主不能先露出來 */
export const isSecret = (p: Party, winId: string) => !!p.batch && !p.batch.shown && p.batch.winIds.includes(winId);
/** 從現在這個獎往後找，第一個還有名額的；後面都沒有就從頭找 */
export function nextPrize(p: Party, from = p.prizeId): Prize | undefined {
  const at = Math.max(0, p.prizes.findIndex((x) => x.id === from));
  return [...p.prizes.slice(at), ...p.prizes.slice(0, at)].find((x) => openSeats(p, x.id) > 0);
}

// ── 隨機 ───────────────────────────────────────────────
/** 0 到 n-1，每個數字機會完全一樣。用瀏覽器內建的加密等級亂數，除不盡的尾數丟掉重來 */
export function fairInt(n: number, fill: (a: Uint32Array<ArrayBuffer>) => void = (a) => crypto.getRandomValues(a)): number {
  if (n <= 1) return 0;
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  const box = new Uint32Array(1);
  do fill(box);
  while (box[0] >= limit);
  return box[0] % n;
}

// ── 做 ─────────────────────────────────────────────────
const touch = (p: Party, next: Partial<Party>): Party => ({ ...p, ...next, rev: p.rev + 1 });

export function createParty(title: string, people: Entry[], prizes: PrizeEntry[]): Party {
  const ps = people.map((x, i) => ({ id: `p${i + 1}`, name: x.name, tag: x.tag, key: x.key, out: false }));
  const zs = prizes.map((x, i) => ({ id: `z${i + 1}`, name: x.name, seats: x.seats, bonus: false }));
  return { v: 1, rev: 1, seq: Math.max(ps.length, zs.length) + 1, title: tidy(title), people: ps, prizes: zs, wins: [], batch: null, prizeId: zs[0]?.id ?? "" };
}

/** 主持人自己設成不抽的人（老闆、已經離職的），不是抽到了才發現不在的 */
export function heldOut(p: Party): Person[] {
  const absent = new Set(p.wins.filter((w) => w.state === "gone").map((w) => w.personId));
  return p.people.filter((x) => x.out && !absent.has(x.id));
}
/** 同一份名單從頭抽：得主清掉，抽到不在的人放回來。主持人自己設成不抽的，還是不抽 */
export function restart(p: Party): Party {
  const held = new Set(heldOut(p).map((x) => x.id));
  return touch(p, { wins: [], batch: null, prizeId: p.prizes[0].id, people: p.people.map((x) => ({ ...x, out: held.has(x.id) })) });
}

/** 抽。結果當場寫進紀錄，標成還沒揭曉。抽不了就回傳原本的狀態 */
export function draw(p: Party, count: number, pick: (n: number) => number = fairInt, now = Date.now()): Party {
  if (p.batch) return p;
  const left = pool(p);
  const n = Math.min(Math.floor(count), openSeats(p, p.prizeId), left.length, MAX_AT_ONCE);
  if (!(n >= 1)) return p;
  let seq = p.seq;
  const wins: Win[] = [];
  for (let i = 0; i < n; i++) {
    const [who] = left.splice(pick(left.length), 1);
    wins.push({ id: `w${seq++}`, prizeId: p.prizeId, personId: who.id, at: now, state: "won" });
  }
  return touch(p, { seq: seq + 1, wins: [...p.wins, ...wins], batch: { id: `b${seq}`, prizeId: p.prizeId, winIds: wins.map((w) => w.id), shown: false } });
}
export function reveal(p: Party, batchId: string): Party {
  return p.batch?.id === batchId && !p.batch.shown ? touch(p, { batch: { ...p.batch, shown: true } }) : p;
}
/** 收起台上的得主，回到準備抽的畫面。這個獎抽完了就跳到下一個 */
export function clearStage(p: Party): Party {
  if (p.batch && !p.batch.shown) return p;
  const to = openSeats(p, p.prizeId) > 0 ? p.prizeId : (nextPrize(p)?.id ?? p.prizeId);
  return p.batch || to !== p.prizeId ? touch(p, { batch: null, prizeId: to }) : p;
}
export function selectPrize(p: Party, prizeId: string): Party {
  if (!prizeOf(p, prizeId) || (p.batch && !p.batch.shown) || (p.prizeId === prizeId && !p.batch)) return p;
  return touch(p, { prizeId, batch: null });
}

/** 取消得主。how 決定這個人回不回抽獎池，名額一定會空出來 */
export function cancelWin(p: Party, winId: string, how: "back" | "gone"): Party {
  const win = p.wins.find((w) => w.id === winId);
  if (!win || win.state !== "won" || isSecret(p, winId)) return p;
  const wins = p.wins.map((w) => (w.id === winId ? { ...w, state: how } : w));
  const people = p.people.map((x) => (x.id === win.personId ? { ...x, out: how === "gone" } : x));
  // 台上這一批全都取消了，就回到準備抽的畫面，直接補抽
  const keep = p.batch?.winIds.some((id) => wins.find((w) => w.id === id)?.state === "won");
  return touch(p, { wins, people, batch: p.batch && !keep ? null : p.batch, prizeId: p.batch && !keep ? win.prizeId : p.prizeId });
}
/** 「我在！我在廁所！」：名額還沒補抽走，就把獎還給他 */
export function canRestore(p: Party, winId: string): "" | "full" | "has" | "no" {
  const win = p.wins.find((w) => w.id === winId);
  if (!win || win.state === "won" || !personOf(p, win.personId) || !prizeOf(p, win.prizeId)) return "no";
  if (winOf(p, win.personId)) return "has";
  // 還沒揭曉的那一抽也佔名額，而且不能先講出來
  return openSeats(p, win.prizeId) > 0 ? "" : "full";
}
export function restoreWin(p: Party, winId: string): Party {
  if (canRestore(p, winId)) return p;
  const win = p.wins.find((w) => w.id === winId)!;
  return touch(p, { wins: p.wins.map((w) => (w.id === winId ? { ...w, state: "won" as const } : w)), people: p.people.map((x) => (x.id === win.personId ? { ...x, out: false } : x)) });
}

/** 主持人把人拿出、放回抽獎池。已經中獎的人不用動 */
export function setOut(p: Party, personId: string, out: boolean): Party {
  const x = personOf(p, personId);
  if (!x || x.out === out || (out && winOf(p, personId))) return p;
  return touch(p, { people: p.people.map((y) => (y.id === personId ? { ...y, out } : y)) });
}
export function renamePerson(p: Party, personId: string, name: string, tag: string): Party {
  const n = tidy(name);
  if (!n || !personOf(p, personId)) return p;
  return touch(p, { people: p.people.map((x) => (x.id === personId ? { ...x, name: n, tag: tidy(tag) } : x)) });
}
/** 遲到的人補進來。已經在名單上的不會重複加，回傳是誰 */
export function addPeople(p: Party, entries: Entry[]): { party: Party; added: Person[]; already: string[] } {
  const have = new Set(p.people.flatMap((x) => [x.key, sameKey(x.name + "\u0001" + x.tag)]));
  const names = new Set(p.people.map((x) => sameKey(x.name)));
  const added: Person[] = [];
  const already: string[] = [];
  let seq = p.seq;
  for (const e of entries) {
    // 名字一樣、又沒有別的資料可以分，就當成同一個人
    if (have.has(e.key) || (e.hint && have.has(sameKey(e.name + "\u0001" + e.hint))) || (names.has(sameKey(e.name)) && !e.tag && e.key === sameKey(e.name))) {
      already.push(e.name);
      continue;
    }
    const tag = e.tag || (names.has(sameKey(e.name)) ? e.hint : "");
    added.push({ id: `p${seq++}`, name: e.name, tag, key: e.key, out: false });
    have.add(e.key);
  }
  return { party: added.length ? touch(p, { seq, people: [...p.people, ...added] }) : p, added, already };
}

/** 新增獎項，排在現在這個獎後面 */
export function addPrizes(p: Party, entries: { name: string; seats: number }[], goThere: boolean): Party {
  if (!entries.length) return p;
  let seq = p.seq;
  const fresh = entries.map((x) => ({ id: `z${seq++}`, name: tidy(x.name), seats: x.seats, bonus: true })).filter((x) => x.name);
  if (!fresh.length) return p;
  const at = p.prizes.findIndex((x) => x.id === p.prizeId) + 1;
  const prizes = [...p.prizes.slice(0, at), ...fresh, ...p.prizes.slice(at)];
  const jump = goThere && (!p.batch || p.batch.shown);
  return touch(p, { seq, prizes, prizeId: jump ? fresh[0].id : p.prizeId, batch: jump ? null : p.batch });
}
/** 名額加減。已經發出去的收不回來，所以不會低於已中的人數 */
export function changeSeats(p: Party, prizeId: string, by: number): Party {
  const z = prizeOf(p, prizeId);
  if (!z) return p;
  const seats = Math.min(MAX_SEATS, Math.max(1, activeWins(p, prizeId).length, z.seats + by));
  return seats === z.seats ? p : touch(p, { prizes: p.prizes.map((x) => (x.id === prizeId ? { ...x, seats } : x)) });
}
export function renamePrize(p: Party, prizeId: string, name: string): Party {
  const n = tidy(name);
  return n && prizeOf(p, prizeId) ? touch(p, { prizes: p.prizes.map((x) => (x.id === prizeId ? { ...x, name: n } : x)) }) : p;
}
export function movePrize(p: Party, prizeId: string, by: -1 | 1): Party {
  const i = p.prizes.findIndex((x) => x.id === prizeId);
  const j = i + by;
  if (i < 0 || j < 0 || j >= p.prizes.length) return p;
  const prizes = p.prizes.slice();
  [prizes[i], prizes[j]] = [prizes[j], prizes[i]];
  return touch(p, { prizes });
}
/** 只有還沒抽過的獎能刪 */
export function removePrize(p: Party, prizeId: string): Party {
  if (p.prizes.length < 2 || !prizeOf(p, prizeId) || p.wins.some((w) => w.prizeId === prizeId)) return p;
  const at = p.prizes.findIndex((x) => x.id === prizeId);
  const prizes = p.prizes.filter((x) => x.id !== prizeId);
  return touch(p, { prizes, prizeId: p.prizeId === prizeId ? prizes[Math.min(at, prizes.length - 1)].id : p.prizeId });
}

// ── 對帳 ───────────────────────────────────────────────
/** 逐條核對。回傳對不起來的地方，空的就是沒問題 */
export function audit(p: Party): string[] {
  const bad: string[] = [];
  const once = (list: { id: string }[], what: string) => {
    if (new Set(list.map((x) => x.id)).size !== list.length) bad.push(`${what}編號重複`);
  };
  once(p.people, "參加者");
  once(p.prizes, "獎項");
  once(p.wins, "得獎紀錄");
  const held = new Map<string, number>();
  for (const w of activeWins(p)) held.set(w.personId, (held.get(w.personId) ?? 0) + 1);
  for (const [id, n] of held) if (n > 1) bad.push(`${personOf(p, id)?.name ?? id} 有 ${n} 個有效的獎`);
  for (const z of p.prizes) if (activeWins(p, z.id).length > z.seats) bad.push(`${z.name} 發了 ${activeWins(p, z.id).length} 份，名額只有 ${z.seats}`);
  for (const w of p.wins) if (!personOf(p, w.personId) || !prizeOf(p, w.prizeId)) bad.push(`紀錄 ${w.id} 對不到人或獎項`);
  for (const x of p.people) if (x.out && winOf(p, x.id)) bad.push(`${x.name} 有獎，卻不在抽獎池外的名單裡對得起來`);
  if (!prizeOf(p, p.prizeId)) bad.push("台上的獎項不存在");
  if (p.batch && p.batch.winIds.some((id) => !p.wins.some((w) => w.id === id))) bad.push("台上的得主不在紀錄裡");
  const sum = pool(p).length + activeWins(p).length + p.people.filter((x) => x.out).length;
  if (sum !== p.people.length) bad.push(`待抽、已中、不抽加起來 ${sum} 人，名單有 ${p.people.length} 人`);
  return bad;
}

/** 從瀏覽器讀回來的東西先檢查過。形狀不對或帳對不起來就不用 */
export function readParty(d: unknown): Party | null {
  const p = d as Party | null;
  const str = (x: unknown): x is string => typeof x === "string";
  if (!p || typeof p !== "object" || p.v !== 1 || !Array.isArray(p.people) || !Array.isArray(p.prizes) || !Array.isArray(p.wins) || !p.prizes.length) return null;
  if (![p.rev, p.seq].every(Number.isFinite) || !str(p.title) || !str(p.prizeId)) return null;
  if (!p.people.every((x) => x && str(x.id) && str(x.name) && str(x.tag) && str(x.key) && typeof x.out === "boolean")) return null;
  if (!p.prizes.every((x) => x && str(x.id) && str(x.name) && Number.isInteger(x.seats) && x.seats >= 1)) return null;
  if (!p.wins.every((x) => x && str(x.id) && str(x.prizeId) && str(x.personId) && ["won", "back", "gone"].includes(x.state))) return null;
  if (p.batch !== null && !(str(p.batch?.id) && Array.isArray(p.batch.winIds) && typeof p.batch.shown === "boolean")) return null;
  return audit(p).length ? null : p;
}

// ── 帶走 ───────────────────────────────────────────────
export function winnersText(p: Party, url: string): string {
  const rows = p.prizes.flatMap((z) => {
    const names = activeWins(p, z.id).filter((w) => !isSecret(p, w.id)).map((w) => nameTag(personOf(p, w.personId)!));
    return names.length ? [`【${z.name}】`, names.join("、")] : [];
  });
  return [`${p.title || "尾牙"}得獎名單`, "", ...(rows.length ? rows : ["還沒開始抽"]), "", `用轉桌抽獎抽出來的：${url}`].join("\n");
}
/** 這筆得獎現在怎麼了。畫面上的得獎名單和存出去的檔案用同一句 */
export function stateText(p: Party, w: Win): string {
  if (w.state === "won") return "得獎";
  if (w.state === "back") return "取消，已放回抽獎池";
  return personOf(p, w.personId)?.out ? "取消，沒有放回抽獎池" : "取消，後來又放回抽獎池";
}
export function winnersCsv(p: Party): string {
  // 開頭是 = + - @ 的字，Excel 會當成公式，前面補一個單引號
  const cell = (s: string) => `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  const time = (t: number) => new Date(t).toLocaleTimeString("zh-TW", { hour12: false });
  const rows = p.wins.filter((w) => !isSecret(p, w.id)).map((w) => {
    const who = personOf(p, w.personId)!;
    return [prizeOf(p, w.prizeId)?.name ?? "", who.name, who.tag, stateText(p, w), time(w.at)];
  });
  return "\uFEFF" + [["獎項", "姓名", "辨識", "狀態", "抽出時間"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
