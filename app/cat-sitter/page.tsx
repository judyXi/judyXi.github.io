import type { Metadata } from "next";
import CatSitter from "./CatSitter";
import { PAGE_URL, TITLE } from "./sheet";
import "./font.css";
import "./cat-sitter.css";

const description = "出門前填一次，每隻貓一張圖：怎麼認、幾點餵、躲在哪、出事找誰。可以傳 LINE，也能印成 A4。個性警告還能單獨拿去曬。";
const image = {
  url: "https://judyxi.github.io/images/cat-sitter/share.png",
  width: 1200,
  height: 630,
  alt: "一隻白灰長毛貓坐在打開的行李箱裡不肯走，旁邊是牠的交接單和個性警告：聽到開罐聲，會裝成還沒吃過",
};

export const metadata: Metadata = {
  title: `${TITLE} — Judy's Blog`,
  description,
  alternates: { canonical: PAGE_URL },
  openGraph: { title: TITLE, description, url: PAGE_URL, type: "website", locale: "zh_TW", images: [image] },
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

const gets = [
  { src: "sample-phone", w: 720, h: 2456, title: "手機圖", body: "一隻一張，直接傳 LINE。", alt: "蠻尼的手機版交接單範例" },
  { src: "sample-a4", w: 720, h: 1018, title: "A4", body: "印出來貼冰箱，餵過就打勾。", alt: "蠻尼的 A4 交接單範例，右邊有每天打勾的格子" },
  { src: "sample-brag", w: 720, h: 900, title: "個性警告", body: "單獨一張，可以拿去曬。上面沒有電話。", alt: "蠻尼的個性警告範例：聽到開罐聲，會裝成還沒吃過" },
];

const faqs = [
  { q: "填的東西會傳去哪裡？", a: "哪裡都不去。照片、電話、交代的事，都在你的瀏覽器裡排成圖。頁面打開後切成飛航模式，一樣填得完、存得下來。" },
  { q: "下次出門要重填嗎？", a: "同一支手機、同一個瀏覽器打開，填過的還在，改日期就好。但 iPhone 的 Safari 可能會清掉一個禮拜沒打開的網頁資料，所以做好的圖要存起來。不想留，在「全家共用」最下面按「全部清掉」。" },
  { q: "吃藥的事可以寫嗎？", a: "可以，照獸醫交代的寫在「這隻要注意的事」。你寫什麼就印什麼，這頁不會幫你判斷，也不會多加建議。" },
  { q: "鑰匙和門鎖密碼怎麼交代？", a: "當面給，或打電話講。圖會被轉傳，也可能一直留在別人的手機裡。" },
  { q: "沒有印表機怎麼辦？", a: "到「A4 列印」按「存 PDF」，拿去超商的機器印。每隻貓一頁。" },
];

export default function CatSitterPage() {
  return (
    <>
      {process.env.NODE_ENV === "production" && <meta httpEquiv="Content-Security-Policy" content={CSP} />}
      <CatSitter
        after={
          <>
            <section className="cs-gets" aria-labelledby="cs-gets">
              <h2 id="cs-gets" className="cs-h1 cs-sign">填一次，拿到三種圖</h2>
              <ul>
                {gets.map((g) => (
                  <li key={g.src} data-kind={g.src}>
                    <div>
                      {/* eslint-disable-next-line @next/next/no-img-element -- 範例成品 */}
                      <img src={`/images/cat-sitter/${g.src}.webp`} alt={g.alt} width={g.w} height={g.h} loading="lazy" />
                    </div>
                    <h3 className="cs-sign">{g.title}</h3>
                    <p>{g.body}</p>
                  </li>
                ))}
              </ul>
              <p className="cs-meta">範例裡的電話和醫院都是假的。</p>
            </section>
            <section className="cs-faq" aria-labelledby="cs-faq">
              <h2 id="cs-faq" className="cs-h1 cs-sign">你可能想問</h2>
              {faqs.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </section>
          </>
        }
      />
    </>
  );
}
