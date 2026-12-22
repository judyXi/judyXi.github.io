import type { Metadata } from "next";
import LandlordRules from "./LandlordRules";
import MeterSplit from "./MeterSplit";
import { TOOL_TITLE, TOOL_URL } from "./split";
import "./meter.css";

const description = "填台電帳單和各房讀數，算出每個人付多少。公電、換表、沒抄到、住一半搬走都能算，一鍵複製貼進 LINE，連誰多付 1 元都說得清楚。";
const image = {
  url: "https://judyxi.github.io/images/meter-split/share.png",
  width: 1200,
  height: 630,
  alt: "晚上的房子剖面，一個人皺眉看電費單、貓坐在走廊燈下、室友吹著冷氣。1,000 元三個人分，誰多付 1 元？",
};

export const metadata: Metadata = {
  title: `${TOOL_TITLE} — Judy's Blog`,
  description,
  openGraph: { title: TOOL_TITLE, description, url: TOOL_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: TOOL_TITLE, description, images: [image] },
};

export default function MeterSplitPage() {
  return (
    <>
      <MeterSplit />
      <LandlordRules />
    </>
  );
}
