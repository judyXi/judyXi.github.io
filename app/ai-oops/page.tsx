import type { Metadata } from "next";
import OopsQuiz from "./OopsQuiz";
import { QUIZ_TITLE, QUIZ_URL } from "./quiz";
import "./oops.css";

const description = "交代 5 件辦公室小事，看 AI 交回什麼。約 1 分鐘，玩完有一張能存、能傳給同事的翻車報告。";
const image = {
  url: "https://judyxi.github.io/images/ai-oops/share.png",
  width: 1200,
  height: 630,
  alt: "AI 說「已發布」，打開粉專，只看見一行檔案路徑",
};

export const metadata: Metadata = {
  title: `${QUIZ_TITLE} — Judy's Blog`,
  description,
  openGraph: { title: QUIZ_TITLE, description, url: QUIZ_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: QUIZ_TITLE, description, images: [image] },
};

export default function AiOopsPage() {
  return <OopsQuiz />;
}
