import type { Metadata } from "next";
import { TOOL_TITLE, TOOL_URL } from "./money";
import Notice from "./Notice";
import RedEnvelope from "./RedEnvelope";
import { STORAGE_KEY } from "./store";
import "./red-envelope.css";

const description = "點要給誰、包多少，馬上知道總預算剩多少、要幾個紅包袋、千元五百百元各換幾張。到銀行只給櫃台看張數，名單留在自己手機。";
const image = {
  url: "https://judyxi.github.io/images/red-envelope/share.png",
  width: 1200,
  height: 630,
  alt: "布偶貓趴在換鈔櫃台上。兩包各 600 元，換 1 張千元和 2 張百元包不出來，要換 2 張五百和 2 張百元。",
};

export const metadata: Metadata = {
  title: `${TOOL_TITLE} — Judy's Blog`,
  description,
  alternates: { canonical: TOOL_URL },
  openGraph: { title: TOOL_TITLE, description, url: TOOL_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: TOOL_TITLE, description, images: [image] },
};

// 網路慢的時候：先點的按鈕記下來，等程式載好再補上；有存過名單的，先不要閃一下空白說明
const EARLY = `(()=>{var w=window;w.__reEarly=[];w.__reReady=false;document.addEventListener("click",function(e){var b=!w.__reReady&&e.target.closest&&e.target.closest("[data-who]");if(b){w.__reEarly.push(b.dataset.who);b.classList.add("re-early")}},true);try{if(localStorage.getItem(${JSON.stringify(STORAGE_KEY)}))document.documentElement.classList.add("re-back")}catch(e){}})()`;

export default function RedEnvelopePage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      <RedEnvelope />
      <Notice />
    </>
  );
}
