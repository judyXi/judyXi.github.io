"use client";

import { useEffectEvent, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { CHECKED_ON, day, label, taipeiMidnight, taipeiToday, type Day } from "./calendar";

// 切到別的 App 再回來、從上一頁回來，計時器可能停過，要馬上對一次時間
function every(ms: number) {
  return (tell: () => void) => {
    const t = window.setInterval(tell, ms);
    document.addEventListener("visibilitychange", tell);
    window.addEventListener("pageshow", tell);
    window.addEventListener("focus", tell);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", tell);
      window.removeEventListener("pageshow", tell);
      window.removeEventListener("focus", tell);
    };
  };
}
const slow = every(20_000);
const fast = every(1000);

/** 台灣今天。伺服器先做好的畫面用查證日，手機接手後換成真的今天 */
export const useToday = (): Day => useSyncExternalStore(slow, () => taipeiToday(Date.now()), () => day(CHECKED_ON));
/** 現在（毫秒，每秒跳一次）。還沒接手前是 null，畫面就先不倒數 */
export const useNow = (): number | null => useSyncExternalStore(fast, () => Math.floor(Date.now() / 1000) * 1000, () => null);

const LOADED = typeof window === "undefined" ? 0 : Date.now();
/** 打開頁面的時間，不會跳。先選哪個連假看這個，倒數到 0:00 時車票才不會自己換成下一檔 */
export const useLoadedAt = (): number => useSyncExternalStore(() => () => {}, () => LOADED, () => taipeiMidnight(day(CHECKED_ON)));

/** 網路慢時，程式還沒到就先打的字、先選的日期，接手後要算進去。shown 是伺服器先畫好的值 */
export function useEarly(shown: string, apply: (value: string) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const check = useEffectEvent(() => {
    const value = ref.current?.value;
    if (value !== undefined && value !== shown) apply(value);
  });
  useLayoutEffect(() => check(), []);
  return ref;
}

/** 手機不在台灣時區時，換成手機那邊的時間，例如 1/4（一）08:00。跟台灣一樣的時區回 null */
export function useAbroad(at: number | null): string | null {
  return useSyncExternalStore(() => () => {}, () => (at === null ? null : abroad(at)), () => null);
}
function abroad(at: number): string | null {
  const d = new Date(at);
  if (d.getTimezoneOffset() === -480) return null;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${label(day(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`))}${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** 拿掉網址上用過的參數，重新整理才不會跳回朋友傳來的那份。只拿自己的，別的留著 */
export function dropParams(...names: string[]) {
  const u = new URL(window.location.href);
  if (!names.some((n) => u.searchParams.has(n))) return;
  names.forEach((n) => u.searchParams.delete(n));
  window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
}

/** 上面的內容變高變矮時，手指按著的地方不要跑掉，連點才不會點到別天 */
export function hold(el: HTMLElement, change: () => void) {
  const before = el.getBoundingClientRect().top;
  flushSync(change);
  const moved = el.getBoundingClientRect().top - before;
  if (Math.abs(moved) > 0.5) window.scrollBy({ top: moved, behavior: "instant" });
}

export type Place = "line" | "app" | "web";
/** LINE 有參數可以換到手機瀏覽器；其他 App（Threads、IG、FB）只能請人自己換 */
const place = (): Place => {
  const ua = navigator.userAgent;
  if (/\bLine\//i.test(ua)) return "line";
  return /FBAN|FBAV|Instagram|Barcelona|Threads|MicroMessenger/i.test(ua) ? "app" : "web";
};
export const usePlace = (): Place => useSyncExternalStore(() => () => {}, place, () => "web");

/** LINE 認得這個參數，會改用 Safari 或 Chrome 打開 */
export function outside(path: string): string {
  const u = new URL(path, window.location.href);
  u.searchParams.set("openExternalBrowser", "1");
  return u.href;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      // 有些 App 內建瀏覽器會一直不回應，等一秒就當作不行
      await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => window.setTimeout(() => no(new Error("timeout")), 1000))]);
      return true;
    }
  } catch {
    // 有些 App 內建瀏覽器不給用，改走下面的舊方法
  }
  const back = document.activeElement;
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:-9999px;font-size:16px";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  if (back instanceof HTMLElement) back.focus({ preventScroll: true });
  return ok;
}
