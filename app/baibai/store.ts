// 目前的清單放在這裡，順便存進這台裝置。畫面用 useSyncExternalStore 讀，匯出的靜態頁先照預設值畫。
import { dayOf, firstDay, type DayId } from "./days";
import { EMPTY, STORAGE_KEY, adopt, clashes, fromHash, parseSaved, toggle, type Incoming, type State } from "./list";

export type Snap = {
  s: State;
  /** 已經讀完存檔，可以相信畫面上的內容 */
  ready: boolean;
  /** 這台裝置存不進去，例如無痕模式 */
  noSave: boolean;
  /** 收到別人的清單，但自己那天也動過，等使用者選 */
  ask: Incoming | null;
  /** 台灣今天的日期，YYYY-MM-DD */
  today: string;
};

const FIRST: Snap = { s: EMPTY, ready: false, noSave: false, ask: null, today: "" };
let snap = FIRST;
const subs = new Set<() => void>();
const put = (next: Partial<Snap>) => {
  snap = { ...snap, ...next };
  subs.forEach((f) => f());
};

export const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const getSnap = () => snap;
export const getFirst = () => FIRST;

const read = (): State | null => {
  try {
    return parseSaved(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
};
const write = (s: State): boolean => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
};

/** 台灣時間的今天。人在國外也照台灣算 */
export const todayInTaiwan = (now = Date.now()) => new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);

export function update(change: (s: State) => State) {
  const s = change(snap.s);
  if (s !== snap.s) put({ s, noSave: !write(s) });
}

export function answer(take: boolean) {
  const got = snap.ask;
  if (!got) return;
  put({ ask: null });
  cleanUrl();
  if (take) update((s) => adopt(s, got));
}

// Next 把「這一頁是誰」記在 history.state 裡。改網址時弄丟了，去別頁再按上一頁就會卡住，所以要留著
let nav: unknown = null;
const keepNav = (url: string) => history.replaceState(history.state ?? nav, "", url);
const cleanUrl = () => keepNav(location.pathname + location.search);

/** 網址帶著清單就收下來，收完把網址清乾淨，重新整理才不會又蓋回去。還沒選要用哪份之前先留著 */
function takeHash(s: State): { s: State; ask: Incoming | null } {
  const got = fromHash(location.hash);
  if (!got) return { s, ask: null };
  if (clashes(s, got)) return { s: adopt(s, { ...got, state: null, days: [] }), ask: got };
  cleanUrl();
  return { s: adopt(s, got), ask: null };
}

/** 程式還沒載完就先點了的，不要讓它白點 */
function early(root: HTMLElement | null) {
  const picked = (name: string) => root?.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
  const day = picked("bb-day");
  const table = picked("bb-table");
  return {
    day: day && day !== EMPTY.day ? (day as DayId) : null,
    table: table && table !== dayOf(EMPTY.day).tables[0].id ? table : null,
    done: [...(root?.querySelectorAll<HTMLInputElement>("input[data-key]:checked") ?? [])].map((i) => i.dataset.key!.split("/")),
  };
}

export function start(root: HTMLElement | null) {
  const today = todayInTaiwan();
  nav = history.state;
  const tapped = snap.ready ? null : early(root);
  // 存不進去的時候，舊存檔是過期的，以畫面上這份為準
  let s = (snap.ready && snap.noSave ? null : read()) ?? (snap.ready ? snap.s : { ...EMPTY, day: firstDay(today) });
  const got = takeHash(s);
  s = got.s;
  if (tapped) {
    for (const [table, item] of tapped.done) s = toggle(s, table, item, true);
    if (tapped.done.length) s = { ...s, day: EMPTY.day, at: { ...s.at, [EMPTY.day]: dayOf(EMPTY.day).tables[0].id } };
    if (tapped.table) s = { ...s, day: EMPTY.day, at: { ...s.at, [EMPTY.day]: tapped.table } };
    if (tapped.day) s = { ...s, day: tapped.day };
  }
  put({ s, ask: got.ask, today, ready: true, noSave: !write(s) });

  // 另一個分頁改了，這裡跟著改；正在看哪天哪桌不要被帶走
  const sync = () => {
    const other = snap.noSave ? null : read();
    const now = todayInTaiwan();
    if (other) put({ s: { ...other, day: snap.s.day, at: snap.s.at }, today: now });
    else if (now !== snap.today) put({ today: now });
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) sync();
  };
  const onShow = () => {
    if (document.visibilityState === "visible") sync();
  };
  const onHash = () => {
    if (!history.state) keepNav(location.href);
    const next = takeHash(snap.s);
    if (next.s !== snap.s || next.ask) put({ ...next, noSave: !write(next.s) });
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("hashchange", onHash);
  document.addEventListener("visibilitychange", onShow);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("hashchange", onHash);
    document.removeEventListener("visibilitychange", onShow);
  };
}
