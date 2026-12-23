import type { Metadata } from "next";
import DrawTaiwan from "./DrawTaiwan";
import { GAME_TITLE, GAME_URL } from "./game";
import "./font.css";
import "./draw-taiwan.css";

const title = `${GAME_TITLE}：看過幾千次了，你畫得出來嗎？`;
const description = "一筆畫完，放手就算分。沒畫好的縣市會掉到海裡，看看你家有沒有畫到。";
const image = {
  url: "https://judyxi.github.io/images/draw-taiwan/share.png",
  width: 1200,
  height: 630,
  alt: "拿著鉛筆的布偶貓，旁邊是牠畫的、不太像的台灣",
};

export const metadata: Metadata = {
  title: `${GAME_TITLE} — Judy's Blog`,
  description,
  alternates: { canonical: GAME_URL },
  openGraph: { title, description, url: GAME_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function DrawTaiwanPage() {
  return <DrawTaiwan />;
}
