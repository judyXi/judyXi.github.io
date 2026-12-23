"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import Home from "./Home";
import Stage from "./Stage";
import Games, { GAMES, type GameId } from "./games/Games";
import { leaveFullscreen } from "./device";
import { useChecked, useParty } from "./store";

export type View = "home" | "draw" | GameId;
const VIEWS: View[] = ["draw", ...GAMES.map((g) => g.id)];
const readView = (): View => VIEWS.find((v) => window.location.hash === `#${v}`) ?? "home";

// 網址後面的 #draw、#quiz 就是現在開著哪個畫面，所以重新整理、上一頁、傳連結都會停在對的地方
const listeners = new Set<() => void>();
/** 正在退回準備頁。瀏覽器過一下才真的退，這中間再按一次「離開」不能多退一頁，不然會跳出這個網站 */
let leaving = 0;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (leaving = 0));
function subscribe(f: () => void) {
  listeners.add(f);
  window.addEventListener("popstate", f);
  window.addEventListener("hashchange", f);
  return () => {
    listeners.delete(f);
    window.removeEventListener("popstate", f);
    window.removeEventListener("hashchange", f);
  };
}
function go(to: View) {
  const now = readView();
  if (to === now) return;
  const { pathname, search } = window.location;
  if (to === "home") {
    // 從準備頁進來的就退回去，不要越疊越多層
    if ((window.history.state as { ld?: number } | null)?.ld) {
      if (Date.now() - leaving < 1000) return;
      leaving = Date.now();
      return window.history.back();
    }
    window.history.replaceState(null, "", pathname + search);
  } else if (now === "home") window.history.pushState({ ld: 1 }, "", `#${to}`);
  else window.history.replaceState({ ld: (window.history.state as { ld?: number } | null)?.ld }, "", `#${to}`);
  listeners.forEach((f) => f());
}

export default function LuckyDraw() {
  const view = useSyncExternalStore<View | undefined>(subscribe, readView, () => undefined);
  const party = useParty();
  const checked = useChecked();
  const home = useCallback(() => go("home"), []);
  // 傳來的 #draw 連結，但這台裝置沒有名單：回到準備頁
  const lost = view === "draw" && party === null && checked;
  useEffect(() => {
    if (lost) go("home");
    if (view === "home" || lost) document.documentElement.classList.remove("ld-boot");
  }, [view, lost]);
  // 抽獎和遊戲來回切，全螢幕要留著；回到準備頁才離開
  useEffect(() => {
    if (view === "home") leaveFullscreen();
  }, [view]);
  // 有新版的離線備份就換上。餐廳沒網路時，開過一次的電腦還是能抽
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const on = () => void navigator.serviceWorker.register("/lucky-draw-sw.js", { scope: "/lucky-draw" }).catch(() => {});
    if (document.readyState === "complete") on();
    else window.addEventListener("load", on, { once: true });
    return () => window.removeEventListener("load", on);
  }, []);

  if (view === "draw" && party && checked) return <Stage party={party} onHome={home} onGames={() => go("password")} />;
  if (view && view !== "home" && view !== "draw") return <Games id={view} drawing={!!party} onGo={go} />;
  return <Home onGo={go} />;
}
