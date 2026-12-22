import type { Metadata } from "next";
import StampTool from "./StampTool";
import { AskFirst } from "./Panels";
import { heroSvg } from "./art";
import "./stamp.css";

const TITLE = "證件影本用途浮水印";
const description = "租屋、辦門號要交證件影本？選照片，填給誰、做什麼用，用途就斜斜鋪滿整張。不用給的欄位用手指塗黑，照片不會上傳。";
const url = "https://judyxi.github.io/id-watermark";
const image = {
  url: "https://judyxi.github.io/images/id-watermark/share.png",
  width: 1200,
  height: 630,
  alt: "一張假的示範證件，斜斜鋪滿「僅供 王房東 租屋簽約使用」，證號和住址被貓掌用麥克筆塗黑",
};

export const metadata: Metadata = {
  title: `${TITLE} — Judy's Blog`,
  description,
  openGraph: { title: TITLE, description, url, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: TITLE, description, images: [image] },
};

// 請瀏覽器幫忙把關：這頁的程式只能連自己的網站，不能把東西送去別的地方，也不能載入別人的程式。
// 字型樣式是全站共用的，所以放行 Google Fonts。以後網站開了流量統計，這一頁不會被統計到，這是故意的。
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' blob: data:",
  "connect-src 'self'",
  "form-action 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
].join("; ");

const faqs = [
  {
    q: "照片會傳到哪裡？",
    a: "哪裡都不去。選照片、寫字、塗黑、存檔，都在你的瀏覽器裡做完。照片和你填的字也不會存在這頁，重新整理或關掉就沒了，做好記得先存圖。",
  },
  {
    q: "怎麼自己確認真的沒上傳？",
    a: "等頁面出現「載好了」，把手機切成飛航模式，再選照片。一樣做得完、存得下來。只有一件事不行：斷網時重新整理，頁面要重新下載，會打不開。",
  },
  {
    q: "印了用途，就不怕被亂用嗎？",
    a: "不能保證。浮水印有可能被修掉，這頁也沒辦法保證法律效力。它能做的，是讓看到的人知道這張原本要給誰、做什麼用、哪一天給的。",
  },
  {
    q: "對方說不收有浮水印或塗黑的，怎麼辦？",
    a: "有些單位要看完整的影本，所以最好先問。可以問哪幾欄一定要看得到，也可以問能不能當面看正本就好。",
  },
  {
    q: "為什麼是塗黑，不是打馬賽克？",
    a: "馬賽克和模糊有機會被還原。這裡是把那一塊直接畫成全黑，再存成一張新的圖，底下的字不在檔案裡。",
  },
];

export default function IdWatermarkPage() {
  return (
    <>
      {process.env.NODE_ENV === "production" && <meta httpEquiv="Content-Security-Policy" content={CSP} />}
      <StampTool hero={<div dangerouslySetInnerHTML={{ __html: heroSvg() }} />} />
      <div className="iw mx-auto grid max-w-[36rem] gap-8 px-5 pb-16 pt-8 text-[#1B1B19] sm:px-8 lg:max-w-6xl lg:grid-cols-2 lg:gap-14 lg:pb-20 lg:pt-14">
        <section aria-labelledby="iw-ask">
          <h2 id="iw-ask" className="text-[1.375rem] font-bold leading-snug sm:text-[1.625rem]">
            給之前，先問對方收不收
          </h2>
          <p className="mb-3 mt-1.5 text-base leading-[1.8]">有些單位要完整的影本，有浮水印或塗黑就會退件。先問一句，省得重來。</p>
          <AskFirst />
        </section>
        <section aria-labelledby="iw-faq">
          <h2 id="iw-faq" className="mb-3 text-[1.375rem] font-bold leading-snug sm:text-[1.625rem]">
            你可能想問
          </h2>
          <div className="grid gap-2.5">
            {faqs.map((f) => (
              <details key={f.q} className="group rounded-2xl bg-white px-4 py-3 shadow-soft-sm sm:px-5">
                <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 text-[1.0625rem] font-bold leading-normal [&::-webkit-details-marker]:hidden">
                  <span className="inline-block text-[#17407F] transition-transform group-open:rotate-90" aria-hidden="true">
                    ›
                  </span>
                  {f.q}
                </summary>
                <p className="mt-1.5 text-base leading-[1.8]">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
