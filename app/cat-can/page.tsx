import type { Metadata } from "next";
import { FEED } from "@/lib/seo";
import { SITE } from "@/lib/site";
import CatCan from "./CatCan";
import { GAME_TITLE, GAME_URL } from "./game";
import "./font.css";
import "./cat-can.css";

const description = "手指劃一刀，把罐頭分給四隻貓。少吃的那隻會記仇。一局一分鐘，玩完有一張能存、能傳給朋友的記仇簿。";
const image = {
  url: "https://judyxi.github.io/images/cat-can/share.png",
  width: 1200,
  height: 630,
  alt: "四隻貓盯著一盤切歪的罐頭肉，少吃的那隻正在瞪你",
};

export const metadata: Metadata = {
  title: `${GAME_TITLE} — Judy's Blog`,
  description,
  alternates: { canonical: GAME_URL, ...FEED },
  openGraph: { title: `${GAME_TITLE}：少吃的那隻會記仇`, description, url: GAME_URL, siteName: SITE.name, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: `${GAME_TITLE}：少吃的那隻會記仇`, description, images: [image] },
};

export default function CatCanPage() {
  return <CatCan />;
}
