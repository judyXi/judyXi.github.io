"use client";

import type { ImgHTMLAttributes } from "react";

/**
 * 第一個畫面就會看到的圖，馬上載。
 * 一定要是 client 元件：寫在 server 元件裡的「馬上載」圖，會跟著連結預先載入，害每一頁都偷偷下載別頁的大圖。
 */
export default function EagerImg({ alt = "", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={alt} loading="eager" />;
}
