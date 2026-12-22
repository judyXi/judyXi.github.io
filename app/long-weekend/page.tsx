import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import LongWeekend from "./LongWeekend";
import { SITE } from "./ics";
import "./weekend.css";

const title = "2027 請幾天，躺幾天？";
const description = "填還能請幾天假，看 2027 哪幾天請最划算、能連休多久。高鐵、台鐵連假車票哪天開賣，提醒直接放進行事曆。";
const image = {
  url: `${SITE}/images/long-weekend/share.png`,
  width: 1200,
  height: 630,
  alt: "一隻布偶貓躺在 16 格日曆上，寫著請 5 天、躺 16 天",
};

const meta = pageMeta({ title, description, path: "/long-weekend" });
export const metadata: Metadata = {
  ...meta,
  openGraph: { ...meta.openGraph, images: [image] },
  twitter: { ...meta.twitter, images: [image] },
};

export default function LongWeekendPage() {
  return <LongWeekend />;
}
