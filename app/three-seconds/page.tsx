import type { Metadata } from "next";
import PreloadImages from "@/components/PreloadImages";
import ThreeSeconds from "./ThreeSeconds";
import { FIRST, artSrc } from "./art";
import { GAME_TITLE, GAME_URL } from "./game";
import "./font.css";
import "./three-seconds.css";

const title = `${GAME_TITLE}：你能撐幾關？`;
const description = "戳珍奶、追垃圾車、推紅包、不回老闆訊息。每件事只給你三秒，越來越快。";
const image = {
  url: "https://judyxi.github.io/images/three-seconds/share.png",
  width: 1200,
  height: 630,
  alt: "穿著藍白拖的布偶貓，一手珍奶、一手垃圾，正在趕路",
};

export const metadata: Metadata = {
  title: `${GAME_TITLE} — Judy's Blog`,
  description,
  alternates: { canonical: GAME_URL },
  openGraph: { title, description, url: GAME_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function ThreeSecondsPage() {
  return (
    <>
      <PreloadImages src={FIRST.map(artSrc)} />
      <ThreeSeconds />
    </>
  );
}
