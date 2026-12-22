import type { Metadata } from "next";
import PowerBankCheck from "./PowerBankCheck";
import RuleBook from "./RuleBook";
import { TOOL_TITLE, TOOL_URL } from "./rules";
import "./power-bank.css";

const description = "照外殼上印的填一格，就知道可以帶、要先問航空公司，還是不能帶。2027 元旦前後、日韓港澳和大陸的規定都對過官方原文。";
const image = {
  url: "https://judyxi.github.io/images/power-bank/share.png",
  width: 1200,
  height: 630,
  alt: "行動電源背面印著 20000mAh 3.7V 和輸出 5V，要看的是 3.7V 那一組",
};

export const metadata: Metadata = {
  title: `${TOOL_TITLE} — Judy's Blog`,
  description,
  openGraph: { title: TOOL_TITLE, description, url: TOOL_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: TOOL_TITLE, description, images: [image] },
};

export default function PowerBankPage() {
  return (
    <>
      <PowerBankCheck />
      <RuleBook />
    </>
  );
}
