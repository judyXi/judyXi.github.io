import type { Metadata } from "next";
import BigSign from "./BigSign";
import { BOOT_SCRIPT, SIGN_TITLE, SIGN_URL } from "./sign";
import "./sign.css";

const description = "打幾個字，整支手機就是一塊大字牌。接機、請司機看地址、不方便開口時，舉起來就好。不用登入，還能把同一張牌傳給朋友。";
const image = {
  url: "https://judyxi.github.io/images/big-sign/share.png",
  width: 1200,
  height: 630,
  alt: "戴眼鏡的女生和布偶貓一起舉著黃色大牌子，上面寫著「手機變大字牌」",
};

export const metadata: Metadata = {
  title: `${SIGN_TITLE} — Judy's Blog`,
  description,
  // iPhone 會把牌子上的電話、日期自動變成連結，字變藍色，點下去還會跳出撥號
  formatDetection: { telephone: false, date: false, address: false, email: false },
  openGraph: { title: SIGN_TITLE, description, url: SIGN_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: SIGN_TITLE, description, images: [image] },
};

export default function BigSignPage() {
  return (
    <>
      {/* 從分享連結進來時，程式還沒載完就先把字擺出來。裡面的字由 BOOT_SCRIPT 放，React 不要管 */}
      <div id="bs-boot" className="bs-boot" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "<p></p><p></p>" }} />
      <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      <BigSign />
    </>
  );
}
