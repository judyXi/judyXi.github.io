import type { Metadata } from "next";
import LuckyDraw from "./LuckyDraw";
import { PAGE_TITLE, PAGE_URL } from "./page-info";
import "./lucky.css";

const description = "貼上名單和獎項，接上投影就能抽。誤按重新整理也不會不見，空檔還有四個坐著就能玩的小遊戲。免登入、沒廣告。";
const image = {
  url: "https://judyxi.github.io/images/lucky-draw/share.png",
  width: 1200,
  height: 630,
  alt: "擺滿菜的紅色大圓桌，中間的白盤子上翻開了兩張牌，最後一張還蓋著",
};

export const metadata: Metadata = {
  title: `${PAGE_TITLE}：尾牙抽獎機＋坐著玩的小遊戲 — Judy's Blog`,
  description,
  openGraph: { title: PAGE_TITLE, description, url: PAGE_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: PAGE_TITLE, description, images: [image] },
};

// 抽到一半按到重新整理時，投影上不要先閃過準備頁
const boot = `try{if(/^#(draw|password|charades|quiz|bingo)$/.test(location.hash))document.documentElement.classList.add("ld-boot")}catch(e){}`;

export default function LuckyDrawPage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: boot }} />
      <LuckyDraw />
    </>
  );
}
