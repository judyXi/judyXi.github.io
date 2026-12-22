import type { Metadata } from "next";
import JustADrink from "./JustADrink";
import { GAME_TITLE, GAME_URL } from "./game";
import "./drink.css";

const description = "拿一瓶飲料去結帳，一路擋掉會員、集點、加購和 App。最後拿到一張收據，寫著你花了多久、說了幾次不用謝謝。";
const image = {
  url: "https://judyxi.github.io/images/just-a-drink/share.png",
  width: 1200,
  height: 630,
  alt: "拿著一瓶飲料站在結帳機前面，後面排了一整排人在嘆氣",
};

export const metadata: Metadata = {
  title: `${GAME_TITLE} — Judy's Blog`,
  description,
  openGraph: { title: GAME_TITLE, description, url: GAME_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: GAME_TITLE, description, images: [image] },
};

export default function JustADrinkPage() {
  return <JustADrink />;
}
