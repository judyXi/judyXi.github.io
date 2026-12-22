// 跟這支手機、這個瀏覽器有關的小事：字被放大幾倍、圖到了沒。
import { useCallback, useState } from "react";

/**
 * 手機把系統字級調大時，LINE 這類內建瀏覽器會把網頁上每個字再放大一次。
 * 量出放大幾倍，場景裡的字除回來，才不會蓋住分數或跑出畫面。場景外的字照樣放大。
 */
export function textScale(): number {
  const el = document.createElement("div");
  el.textContent = "口";
  el.style.cssText = "position:absolute;visibility:hidden;width:9em;font-size:100px;line-height:1";
  document.body.append(el);
  const k = el.offsetHeight / 100;
  el.remove();
  return k > 1 && k < 5 ? k : 1;
}

/** 畫面上那張圖真的畫出來了沒。黑眼珠要等臉到了才能畫，不然會飄在半空中 */
export function useArrived() {
  const [here, setHere] = useState(false);
  const arrived = useCallback(() => setHere(true), []);
  // 圖可能比 React 早到，那就收不到 onLoad，掛上去的時候先看一眼
  const look = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth) setHere(true);
  }, []);
  return [here, { ref: look, onLoad: arrived }] as const;
}
