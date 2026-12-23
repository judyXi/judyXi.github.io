"use client";

import { preload } from "react-dom";

/**
 * 網頁一打開就先抓這幾張圖，不用等程式跑起來。慢的網路可以早好幾秒開始玩。
 * 一定要是 client 元件：在 server 元件裡叫 preload，會跟著連結預先載入，害每一頁都偷偷下載別頁的圖。
 */
export default function PreloadImages({ src }: { src: readonly string[] }) {
  src.forEach((s) => preload(s, { as: "image" }));
  return null;
}
