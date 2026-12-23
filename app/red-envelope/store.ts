// 名單的存檔。只放在這台裝置的瀏覽器裡，不上傳，也不放進網址。
import { MAX_PACKS, MONEY_LEN, NAME_MAX, type Pack } from "./money";

export const STORAGE_KEY = "red-envelope:v1";
export type Saved = { packs: Pack[]; budget: string };
export const EMPTY: Saved = { packs: [], budget: "" };
export const isEmpty = (d: Saved) => d.packs.length === 0 && d.budget === "";

/** 用過的編號不再用，刪掉再加才不會搞混 */
export function newId(packs: Pack[]): string {
  return `p${Math.max(0, ...packs.map((p) => Number(p.id.slice(1)) || 0)) + 1}`;
}

/** 同一種稱呼第二包起加號碼：小孩、小孩 2、小孩 3 */
export function nextName(packs: Pack[], who: string): string {
  if (!who) return "";
  const base = who.replace(/ \d+$/, "");
  const used = new Set(packs.map((p) => p.name.trim()));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const name = `${[...base].slice(0, NAME_MAX - String(n).length - 1).join("")} ${n}`;
    if (!used.has(name)) return name;
  }
}

/** 範例：三包剛好把三種鈔票都用到 */
export const sample = (): Saved => ({
  budget: "12,000",
  packs: [
    { id: "p1", name: "媽媽", amount: "6,000", thick: false },
    { id: "p2", name: "阿公", amount: "3,600", thick: false },
    { id: "p3", name: "姪子", amount: "600", thick: false },
  ],
});

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** 存檔壞掉或被改過，也只會少幾包，不會整頁打不開 */
export function parseSaved(raw: string | null): Saved {
  let d: unknown;
  try {
    d = JSON.parse(raw ?? "null");
  } catch {
    return EMPTY;
  }
  if (!d || typeof d !== "object") return EMPTY;
  const { packs, budget } = d as Record<string, unknown>;
  const seen = new Set<string>();
  const list = (Array.isArray(packs) ? packs : []).flatMap((x): Pack[] => {
    if (!x || typeof x !== "object") return [];
    const p = x as Record<string, unknown>;
    if (typeof p.id !== "string" || !/^p\d{1,9}$/.test(p.id) || seen.has(p.id)) return [];
    seen.add(p.id);
    return [{ id: p.id, name: text(p.name, NAME_MAX * 2), amount: text(p.amount, MONEY_LEN), thick: p.thick === true }];
  });
  return { packs: list.slice(0, MAX_PACKS), budget: text(budget, MONEY_LEN) };
}

export function load(): Saved {
  try {
    return parseSaved(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return EMPTY;
  }
}

/** 空的就整筆刪掉，不留東西。回傳有沒有存成功 */
export function save(d: Saved): boolean {
  try {
    if (isEmpty(d)) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}
