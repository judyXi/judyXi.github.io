import type { Metadata } from "next";
import BentoFate from "./BentoFate";
import { GAME_TITLE, GAME_URL } from "./fate";
import "./font.css";
import "./bento-fate.css";

const title = `${GAME_TITLE}：你是什麼坐命？`;
const description = "夾幾樣菜，阿姨看一眼，就知道你是什麼命。有人是滷蛋坐命，有人是三色豆坐命。";
const image = {
  url: "https://judyxi.github.io/images/bento-fate/share.png",
  width: 1200,
  height: 630,
  alt: "戴廚師帽的布偶貓端著便當，旁邊寫著：你是什麼坐命？",
};

export const metadata: Metadata = {
  title: `${GAME_TITLE} — Judy's Blog`,
  description,
  alternates: { canonical: GAME_URL },
  openGraph: { title, description, url: GAME_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function BentoFatePage() {
  return <BentoFate />;
}
