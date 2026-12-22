import type { Metadata } from "next";
import Relatives from "./Relatives";
import { GAME_TITLE, GAME_URL } from "./game";
import "./font.css";
import "./relatives.css";

const description = "除夕圍爐，親戚一直問，三句裡選一句回他，撐過 90 秒。玩完有一張能存、能傳給朋友的圍爐戰報。";
const image = {
  url: "https://judyxi.github.io/images/relatives/share.png",
  width: 1200,
  height: 630,
  alt: "圍爐桌上，親戚同時問年終、對象和買房，被問的人端出一條魚，貓正往魚走過去",
};

export const metadata: Metadata = {
  title: `${GAME_TITLE} — Judy's Blog`,
  description,
  alternates: { canonical: GAME_URL },
  openGraph: { title: `${GAME_TITLE}：除夕圍爐撐過 90 秒`, description, url: GAME_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: `${GAME_TITLE}：除夕圍爐撐過 90 秒`, description, images: [image] },
};

export default function RelativesPage() {
  return <Relatives />;
}
