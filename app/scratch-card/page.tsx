import type { Metadata } from "next";
import localFont from "next/font/local";
import ScratchCard from "./ScratchCard";
import Sources from "./Sources";
import { PAGE_URL, TITLE } from "./copy";
import "./scratch.css";

const display = localFont({ src: "./fonts/display.woff2", weight: "900", variable: "--sc-display", display: "swap" });

const description = "先在手機上刮個過癮，刮一張或整本都行，看看會輸多少、夠加幾次雞腿。全部是模擬，不用錢，也不能兌獎。";
const image = {
  url: "https://judyxi.github.io/images/scratch-card/share.png",
  width: 1200,
  height: 630,
  alt: "布偶貓趴在一張模擬刮刮樂上，票價 $2,000，刮開中 $1,000。旁邊寫著 $2,000 的刮一整本，平均輸 $9,501",
};

export const metadata: Metadata = {
  title: `${TITLE} — Judy's Blog`,
  description,
  openGraph: { title: TITLE, description, url: PAGE_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: TITLE, description, images: [image] },
};

export default function ScratchCardPage() {
  return (
    <div className={display.variable}>
      <ScratchCard>
        <Sources />
      </ScratchCard>
    </div>
  );
}
