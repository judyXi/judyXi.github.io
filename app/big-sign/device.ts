"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type AnyDoc = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => void };
type AnyEl = HTMLElement & { webkitRequestFullscreen?: () => void };

// ── 全螢幕 ─────────────────────────────────────────────
// 只看瀏覽器給不給用，不猜機型。iPhone 的瀏覽器都不給（2026-12 查 MDN 相容表：Only available on iPad, not on iPhone）
export function canFullscreen(): boolean {
  const d = document as AnyDoc;
  const el = document.documentElement as AnyEl;
  return !!((d.fullscreenEnabled && el.requestFullscreen) || (d.webkitFullscreenEnabled && el.webkitRequestFullscreen));
}
const fsOn = () => !!(document.fullscreenElement ?? (document as AnyDoc).webkitFullscreenElement);

/** 要在按下去的當下呼叫。回傳有沒有成功 */
export async function enterFullscreen(): Promise<boolean> {
  if (!canFullscreen()) return false;
  if (fsOn()) return true;
  const el = document.documentElement as AnyEl;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else el.webkitRequestFullscreen?.();
    return true;
  } catch {
    return false;
  }
}
export function leaveFullscreen() {
  if (!fsOn()) return;
  try {
    const p = document.exitFullscreen ? document.exitFullscreen() : (document as AnyDoc).webkitExitFullscreen?.();
    p?.catch(() => {});
  } catch {
    // 已經不在全螢幕了
  }
}
function onFsChange(cb: () => void) {
  document.addEventListener("fullscreenchange", cb);
  document.addEventListener("webkitfullscreenchange", cb);
  return () => {
    document.removeEventListener("fullscreenchange", cb);
    document.removeEventListener("webkitfullscreenchange", cb);
  };
}
export const useFullscreen = () => useSyncExternalStore(onFsChange, fsOn, () => false);

// ── 螢幕保持亮著 ───────────────────────────────────────
// on 只有在系統真的給了、而且還沒收回時才成立；切到背景、省電模式都會被收回
export type Wake = "wait" | "on" | "off" | "none";
export const canWake = () => typeof navigator !== "undefined" && "wakeLock" in navigator;

export function useWakeLock(): { wake: Wake; retry: () => void } {
  const [wake, setWake] = useState<Wake>("wait");
  const lock = useRef<WakeLockSentinel | null>(null);
  const busy = useRef(false);
  const live = useRef(false);

  const retry = useCallback(async () => {
    if (!canWake()) {
      setWake("none");
      return;
    }
    if (busy.current || document.visibilityState !== "visible" || (lock.current && !lock.current.released)) return;
    busy.current = true;
    try {
      const got = await navigator.wakeLock.request("screen");
      if (!live.current) {
        got.release().catch(() => {});
        return;
      }
      lock.current = got;
      got.addEventListener("release", () => {
        if (lock.current !== got) return;
        lock.current = null;
        if (live.current) setWake("off");
      });
      setWake(got.released ? "off" : "on");
    } catch {
      if (live.current) setWake("off");
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    live.current = true;
     
    retry();
    const back = () => {
      if (document.visibilityState === "visible") retry();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    return () => {
      live.current = false;
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", back);
      const held = lock.current;
      lock.current = null;
      held?.release().catch(() => {});
    };
  }, [retry]);

  return { wake, retry };
}

// ── 真正看得到的範圍 ───────────────────────────────────
export type View = { top: number; left: number; w: number; h: number };

function readView(): View {
  const vv = window.visualViewport;
  // 兩指放大時 visualViewport 是放大後的小範圍，不能拿來排版
  if (!vv || vv.scale > 1.02) return { top: 0, left: 0, w: document.documentElement.clientWidth, h: window.innerHeight };
  return { top: vv.offsetTop, left: vv.offsetLeft, w: vv.width, h: vv.height };
}

/** 網址列伸縮、鍵盤收起、轉向、從背景回來都會變，全部重新量 */
export function useView(): View | null {
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    let raf = 0;
    const timers = new Set<number>();
    const read = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = readView();
        setView((v) => (v && Math.abs(v.w - next.w) < 0.5 && Math.abs(v.h - next.h) < 0.5 && Math.abs(v.top - next.top) < 0.5 && Math.abs(v.left - next.left) < 0.5 ? v : next));
      });
    };
    // 轉向和收鍵盤的動畫跑完前，手機回報的高度常常是舊的，所以過一下再量幾次
    const settle = () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      read();
      for (const ms of [120, 350, 700, 1200]) {
        const t = window.setTimeout(() => {
          timers.delete(t);
          read();
        }, ms);
        timers.add(t);
      }
    };
    const back = () => {
      if (document.visibilityState === "visible") settle();
    };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 畫面大小只能在瀏覽器裡量
    setView(readView());
    settle();
    const vv = window.visualViewport;
    window.addEventListener("resize", settle);
    window.addEventListener("orientationchange", settle);
    window.addEventListener("pageshow", back);
    document.addEventListener("visibilitychange", back);
    document.addEventListener("fullscreenchange", settle);
    vv?.addEventListener("resize", settle);
    vv?.addEventListener("scroll", read);
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((t) => clearTimeout(t));
      window.removeEventListener("resize", settle);
      window.removeEventListener("orientationchange", settle);
      window.removeEventListener("pageshow", back);
      document.removeEventListener("visibilitychange", back);
      document.removeEventListener("fullscreenchange", settle);
      vv?.removeEventListener("resize", settle);
      vv?.removeEventListener("scroll", read);
    };
  }, []);
  return view;
}

// ── 其他 ───────────────────────────────────────────────
const never = () => () => {};
/** 伺服器畫的那一版是 false，到了瀏覽器才是 true */
export const useInBrowser = () => useSyncExternalStore(never, () => true, () => false);
export const isLine = () => /\bLine\//.test(navigator.userAgent);
export const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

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
  ta.style.cssText = "position:fixed;top:-9999px;font-size:16px";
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
  return ok;
}
