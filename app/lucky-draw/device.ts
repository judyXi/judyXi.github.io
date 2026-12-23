"use client";

import { useEffect, useSyncExternalStore } from "react";

type AnyDoc = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => void };
type AnyEl = HTMLElement & { webkitRequestFullscreen?: () => void };

// ── 全螢幕 ─────────────────────────────────────────────
// 只看瀏覽器給不給用，不猜機型。iPhone 的瀏覽器都不給，所以抽獎畫面本來就蓋滿整頁
const canFull = () => {
  const d = document as AnyDoc;
  const el = document.documentElement as AnyEl;
  return !!((d.fullscreenEnabled && el.requestFullscreen) || (d.webkitFullscreenEnabled && el.webkitRequestFullscreen));
};
const isFull = () => !!(document.fullscreenElement ?? (document as AnyDoc).webkitFullscreenElement);
export async function toggleFullscreen() {
  const el = document.documentElement as AnyEl;
  const d = document as AnyDoc;
  try {
    if (isFull()) await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.());
    else if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else el.webkitRequestFullscreen?.();
  } catch {
    // 瀏覽器不肯就算了，畫面本來就是滿的
  }
}
export function leaveFullscreen() {
  if (isFull()) void toggleFullscreen();
}
function onFull(f: () => void) {
  document.addEventListener("fullscreenchange", f);
  document.addEventListener("webkitfullscreenchange", f);
  return () => {
    document.removeEventListener("fullscreenchange", f);
    document.removeEventListener("webkitfullscreenchange", f);
  };
}
export const useFullscreen = () => useSyncExternalStore(onFull, isFull, () => false);
const never = () => () => {};
export const useCanFullscreen = () => useSyncExternalStore(never, canFull, () => false);

const media = (q: string) => ({
  subscribe(f: () => void) {
    const m = window.matchMedia(q);
    m.addEventListener?.("change", f);
    return () => m.removeEventListener?.("change", f);
  },
  get: () => window.matchMedia(q).matches,
});
const calm = media("(prefers-reduced-motion: reduce)");
export const useCalm = () => useSyncExternalStore(calm.subscribe, calm.get, () => false);
export const isCalm = () => calm.get();

// ── 蓋滿整頁、螢幕保持亮著 ─────────────────────────────
/** 抽獎和遊戲畫面開著的時候：後面的網頁點不到、不會捲動；手機和筆電不會自己變暗 */
export function useTakeover() {
  useEffect(() => {
    const html = document.documentElement;
    // 選單、頁尾，還有總頁上線後最下面的「再逛逛」
    const others = document.querySelectorAll<HTMLElement>("body > :not(main, script, style)");
    others.forEach((el) => (el.inert = true));
    html.classList.add("ld-open");
    html.classList.remove("ld-boot");

    let live = true;
    let lock: WakeLockSentinel | null = null;
    const hold = async () => {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (live) lock = got;
        else void got.release().catch(() => {});
      } catch {
        // 省電模式不給，螢幕照系統設定變暗
      }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    document.addEventListener("pointerup", hold);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", hold);
      document.removeEventListener("pointerup", hold);
      void lock?.release().catch(() => {});
      others.forEach((el) => (el.inert = false));
      html.classList.remove("ld-open");
    };
  }, []);
}

// ── 帶走 ───────────────────────────────────────────────
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 有些 App 內建瀏覽器不給用，改走舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  // 對話框開著時，外面的東西選不到，所以要放在對話框裡面
  (document.querySelector("dialog[open]") ?? document.body).appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}
export function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
