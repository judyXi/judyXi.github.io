"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * 讓「上一頁」不會卡住。
 *
 * 點頁面裡的 # 連結，或在同一個分頁貼上別人傳的 # 連結，瀏覽器會自己多記一筆，裡面沒有 Next 要的資料。
 * 之後去別頁再按上一頁，Next 看到那一筆是空的就什麼都不做：網址變回來了，畫面還停在別頁。
 * 所以一看到空的就補上。補晚了、畫面已經對不上網址，就重新載入那一頁。
 */
export default function BackButtonFix() {
  const pathname = usePathname();
  /** 畫面上現在是哪一頁。按上一頁時網址先變、畫面後變，不能只看網址 */
  const shown = useRef("");

  useEffect(() => {
    shown.current = window.location.pathname;
  }, [pathname]);

  useEffect(() => {
    const mend = () => {
      if (window.history.state) return;
      if (window.location.pathname === shown.current) window.history.replaceState(null, "", window.location.href);
      else window.location.reload();
    };
    window.addEventListener("popstate", mend);
    window.addEventListener("hashchange", mend);
    return () => {
      window.removeEventListener("popstate", mend);
      window.removeEventListener("hashchange", mend);
    };
  }, []);

  return null;
}
