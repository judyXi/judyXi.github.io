import type { Metadata } from "next";
import BingoGame from "./BingoGame";
import { GAME_TITLE, GAME_URL } from "./rules";
import "./font.css";
import "./bingo.css";

const description = "上班、養貓、台灣日常三張賓果，中了就蓋章。蓋完看你的年度回顧，存成限動或貼文，問朋友中幾格。";
const image = {
  url: "https://judyxi.github.io/images/bingo/share.png",
  width: 1200,
  height: 630,
  alt: "一張蓋了章、連成線的 2026 日曆賓果，布偶貓舉著肉球準備再蓋一格",
};

export const metadata: Metadata = {
  title: `${GAME_TITLE} — Judy's Blog`,
  description,
  openGraph: { title: GAME_TITLE, description, url: GAME_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: GAME_TITLE, description, images: [image] },
};

export default function BingoPage() {
  return <BingoGame />;
}
