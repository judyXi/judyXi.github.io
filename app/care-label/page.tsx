import type { Metadata } from "next";
import CareLabel from "./CareLabel";
import Sources from "./Sources";
import { TOOL_TITLE, TOOL_URL } from "./labels";
import "./care-label.css";

const title = `${TOOL_TITLE}：這件能不能丟洗衣機？`;
const description = "對著衣服點一樣的圖案，第一句就告訴你能不能丟洗衣機，再看水溫、洗程、烘乾和熨燙。台灣、日本新舊洗標都對過官方原文。";
const image = {
  url: "https://judyxi.github.io/images/care-label/share.png",
  width: 1200,
  height: 630,
  alt: "布偶貓睡在洗衣機上，衣服洗標畫著水盆 30 和一條線，旁邊寫著可以丟洗衣機",
};

export const metadata: Metadata = {
  title: `${title} — Judy's Blog`,
  description,
  openGraph: { title, description, url: TOOL_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function CareLabelPage() {
  return (
    <>
      <CareLabel />
      <Sources />
    </>
  );
}
