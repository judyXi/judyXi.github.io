import type { Metadata } from "next";
import { GAME_TITLE, GAME_URL } from "./game";
import PreloadImages from "@/components/PreloadImages";
import { FIRST } from "./art";
import OfferingCat from "./OfferingCat";
import "./font.css";
import "./offering-cat.css";

const title = `${GAME_TITLE}：阿嬤一睜眼，你就是招財貓`;
const description = "阿嬤在拜拜，桌上有雞。按住就伸手，放開就不動。阿嬤睜眼的時候，你最好是一隻招財貓。一炷香，60 秒。";
const image = {
  url: "https://judyxi.github.io/images/offering-cat/share.png",
  width: 1200,
  height: 630,
  alt: "阿嬤睜大眼睛，看著一隻手上拿著魚的招財貓",
};

export const metadata: Metadata = {
  title: `${GAME_TITLE} — Judy's Blog`,
  description,
  alternates: { canonical: GAME_URL },
  openGraph: { title, description, url: GAME_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function OfferingCatPage() {
  return (
    <>
      <PreloadImages src={FIRST} />
      <OfferingCat />
    </>
  );
}
