"use client";

import { useSyncExternalStore } from "react";
import { backup, lastBackup } from "./backup";
import { readParty, type Party } from "./party";
import { readGames, type Games } from "./games/rules";

// 存在這台裝置的瀏覽器裡。每做一個動作就立刻寫進去，誤按重新整理、當機、關掉分頁都接得回來。
// 兩個分頁同時開著時，動手前先讀最新的那一份再改，才不會兩邊各抽各的、同一個獎發兩次。
// 抽獎和名單另外多存一份防跳電，見 backup.ts。

function createStore<T>(key: string, read: (d: unknown) => T, blank: () => T, twice = false) {
  let value: T | undefined;
  let raw: string | null = null;
  /** 第幾版，用時間當號碼，越大越新。兩份備份比的就是這個 */
  let at = 0;
  const atKey = `${key}:at`;
  /** 存得進去嗎。無痕模式、空間滿了會存不了，要讓主持人知道 */
  let safe = true;
  const subs = new Set<() => void>();
  const tell = () => subs.forEach((f) => f());

  function parse(text: string | null): T {
    if (text === null) return blank();
    try {
      return read(JSON.parse(text));
    } catch {
      return read(null);
    }
  }
  function savedAt(): number {
    try {
      return Number(window.localStorage.getItem(atKey)) || 0;
    } catch {
      return 0;
    }
  }
  /** 看看存的那份有沒有被別的分頁改過 */
  function pull(): T {
    let now: string | null = raw;
    try {
      now = window.localStorage.getItem(key);
      if (value === undefined) safe = true;
    } catch {
      safe = false;
    }
    // 被清掉了但畫面還在：以畫面上的為準，下一個動作會再存回去
    if (value === undefined || (now !== raw && now !== null)) {
      value = parse(now);
      raw = now;
    }
    return value;
  }
  function write(text: string | null) {
    try {
      if (text === null) {
        raw = null;
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, text);
        raw = text;
      }
      if (twice) window.localStorage.setItem(atKey, String(at));
      safe = true;
    } catch {
      safe = false;
    }
  }
  function push(next: T) {
    value = next;
    const text = next === null ? null : JSON.stringify(next);
    at = Math.max(at + 1, savedAt() + 1, Date.now());
    write(text);
    if (twice) void backup(key, { at, text });
  }
  /** 剛打開頁面：另一份備份比較新，代表上次還沒寫到硬碟就斷電了，換成那一份 */
  async function restore() {
    const last = await lastBackup(key);
    if (!last || last.at <= Math.max(at, savedAt())) return;
    const next = last.text === null ? blank() : parse(last.text);
    // 備份壞了就不用，留著原本那份
    if (last.text !== null && next === null) return;
    value = next;
    at = last.at;
    write(last.text);
    tell();
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key !== key && e.key !== null) return;
    // 看現在存著的，不看通知裡附的：兩邊同時寫的時候，通知可能是舊的
    let now = e.newValue;
    try {
      now = window.localStorage.getItem(key);
    } catch {
      // 讀不到就用通知裡的
    }
    if (now === raw) return;
    raw = now;
    value = now === null ? blank() : parse(now);
    tell();
  };
  /** 切走再回來、按上一頁回來，中間可能錯過別的分頁的通知，重新看一次 */
  const onBack = () => {
    const before = value;
    if (pull() !== before) tell();
  };

  return {
    get: () => value ?? pull(),
    safe: () => safe,
    /** 讀最新的、改、存。回傳改完的樣子 */
    update(fn: (now: T) => T): T {
      const before = value;
      const now = pull();
      const next = fn(now);
      if (next !== now) push(next);
      if (next !== before) tell();
      return next;
    },
    restore,
    subscribe(f: () => void) {
      if (!subs.size) {
        window.addEventListener("storage", onStorage);
        window.addEventListener("pageshow", onBack);
        document.addEventListener("visibilitychange", onBack);
      }
      subs.add(f);
      return () => {
        subs.delete(f);
        if (subs.size) return;
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("pageshow", onBack);
        document.removeEventListener("visibilitychange", onBack);
      };
    },
  };
}

export type Pace = "quick" | "normal" | "long" | "manual";
export type Setup = { v: 1; title: string; roster: string; prizes: string; nameCol: number | null; tagCol: number | null; pace: Pace };
export const blankSetup = (): Setup => ({ v: 1, title: "", roster: "", prizes: "", nameCol: null, tagCol: null, pace: "normal" });
const PACES: Pace[] = ["quick", "normal", "long", "manual"];
function readSetup(d: unknown): Setup {
  const s = d as Partial<Setup> | null;
  const b = blankSetup();
  if (!s || typeof s !== "object" || s.v !== 1) return b;
  const text = (x: unknown) => (typeof x === "string" ? x : "");
  const col = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 0 ? x : null);
  return { v: 1, title: text(s.title), roster: text(s.roster), prizes: text(s.prizes), nameCol: col(s.nameCol), tagCol: col(s.tagCol), pace: PACES.includes(s.pace as Pace) ? (s.pace as Pace) : "normal" };
}

export const setupStore = createStore<Setup>("lucky-draw:setup:v1", readSetup, blankSetup, true);
export const partyStore = createStore<Party | null>("lucky-draw:party:v1", readParty, () => null, true);
export const gamesStore = createStore<Games>("lucky-draw:games:v1", readGames, () => readGames(null));

// 打開頁面先對過兩份備份，再讓人上台。正常幾十毫秒，最多等一秒半
let checked = false;
const waiters = new Set<() => void>();
if (typeof window !== "undefined") {
  const slow = new Promise((done) => setTimeout(done, 1500));
  void Promise.race([Promise.all([partyStore.restore(), setupStore.restore()]), slow])
    .catch(() => {})
    .then(() => {
      checked = true;
      waiters.forEach((f) => f());
    });
}
const onChecked = (f: () => void) => {
  waiters.add(f);
  return () => void waiters.delete(f);
};
export const useChecked = () => useSyncExternalStore(onChecked, () => checked, () => false);

const nothing = () => undefined;
/** 還沒進瀏覽器之前是 undefined */
export const useSetup = () => useSyncExternalStore<Setup | undefined>(setupStore.subscribe, setupStore.get, nothing);
export const useParty = () => useSyncExternalStore<Party | null | undefined>(partyStore.subscribe, partyStore.get, nothing);
export const useGames = () => useSyncExternalStore<Games | undefined>(gamesStore.subscribe, gamesStore.get, nothing);
export const useSafe = () => useSyncExternalStore(partyStore.subscribe, () => partyStore.safe() && setupStore.safe(), () => true);
