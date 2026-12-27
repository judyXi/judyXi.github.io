import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import JsonLd from "@/components/JsonLd";
import { SITE_URL } from "@/lib/answer";
import { SITE } from "@/lib/site";
import Calculator from "./Calculator";
import { CHECKED_ON, SOURCES } from "./rules";

const title = "破損鈔票計算機：缺角、撕破還能換多少";
const description = "把缺的地方塗掉，馬上知道這張鈔票能換全額、換一半，還是不能換，也告訴你去哪裡換。照中央銀行現在的規定算。";
const url = `${SITE_URL}/banknote`;
const image = {
  url: `${SITE_URL}/images/banknote/share.png`,
  width: 1200,
  height: 630,
  alt: "布偶貓皺著眉頭，看著一張缺了一大角的一千元。剩 60%，可以換 500 元",
};

export const metadata: Metadata = {
  title: `${title} — Judy's Blog`,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

const faqs = [
  {
    q: "一定要去臺灣銀行嗎？",
    a: "去臺灣銀行最確定，每家分行都可以，中央銀行的說明就是這樣寫的。其他銀行收不收，說明沒有寫，出門前先打電話問。",
  },
  {
    q: "撕成兩半，只找到一半呢？",
    a: "看手上那片有多大。有一半、但不到四分之三，換一半的錢；不到一半，不能換。兩片都在、拼得回一整張，就換全額。",
  },
  {
    q: "可以自己先用膠帶黏好嗎？",
    a: "先別黏。要送鑑定的鈔票，中央銀行請大家不要自己黏、自己拼。碎片全部帶去，給行員看就好。",
  },
  {
    q: "燒焦、泡爛，看不出真假怎麼辦？",
    a: "照原本的樣子帶去臺灣銀行。行員看不出來，會請你填申請書，鈔票再送中央印製廠鑑定，最後由中央銀行算能換多少。結果出來前，沒有人能保證換得到。",
  },
];

export default function BanknotePage() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "破損鈔票計算機",
      url,
      description,
      inLanguage: "zh-Hant-TW",
      applicationCategory: "FinanceApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "TWD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];
  const h2 = "font-heading text-2xl font-bold text-[#2D3A31]";
  return (
    <div className="min-h-screen">
      <JsonLd data={jsonLd} />
      <section className="mx-auto max-w-6xl px-5 pb-12 pt-5 sm:px-8 sm:pt-10 lg:pb-16">
        <div className="mb-4 max-w-2xl sm:mb-6 lg:mb-8">
          <AllToolsLink className="-mt-2 mb-1 py-2 text-link" />
          <h1 className="font-heading text-[2rem] font-bold leading-[1.3] text-[#2D3A31] sm:text-5xl sm:leading-[1.35]">這張破鈔票，<br className="sm:hidden" />還能換多少？</h1>
          <p className="mt-1.5 text-lg leading-[1.6] text-text sm:mt-3">把缺的地方塗掉，馬上算給你看。</p>
        </div>
        <Calculator />
      </section>

      <div className="divider-botanical" />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:px-8 lg:grid-cols-2 lg:gap-12 lg:py-14">
        <section>
          <h2 className={h2}>記兩條線就好：<span className="inline-block">四分之三、一半</span></h2>
          <ul className="mt-4 space-y-2 text-text">
            <li><b className="text-[#2D3A31]">剩四分之三以上：</b>換全額。</li>
            <li><b className="text-[#2D3A31]">剩一半以上、不到四分之三：</b>換一半。</li>
            <li><b className="text-[#2D3A31]">剩不到一半：</b>不能換。</li>
            <li><b className="text-[#2D3A31]">撕成幾片，但拼得回一整張：</b>換全額。</li>
          </ul>
          <p className="mt-4 text-text">剛好四分之三、剛好一半，都算在「以上」。</p>
        </section>
        <section>
          <h2 className={h2}>台灣生活選擇題</h2>
          <p className="mt-4 text-text">每天都會碰到、真的問起來又不太確定的事，我做成一分鐘的短片，你先選，我再講答案。</p>
          <div className="mt-2">
            <a href={SITE.social.youtube} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-link">
              到 YouTube「蠻尼也讀」看 <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </section>
      </div>

      <section className="mx-auto max-w-[44.5rem] px-5 pb-16 sm:px-8 lg:pb-20">
        <h2 className={`${h2} mb-6`}>常見問題</h2>
        <div className="space-y-3">
          {faqs.map((f) => (
            <details key={f.q} className="group rounded-2xl bg-white p-5 shadow-soft-sm">
              <summary className="cursor-pointer list-none text-lg font-medium text-[#2D3A31] marker:hidden">
                <span className="mr-2 inline-block text-link transition-transform group-open:rotate-90" aria-hidden="true">›</span>
                {f.q}
              </summary>
              <p className="mt-3 text-base leading-relaxed text-text">{f.a}</p>
            </details>
          ))}
        </div>
        <h2 className={`${h2} mb-3 mt-12`}>官方資料</h2>
        <ul className="space-y-1">
          {Object.values(SOURCES).map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1.5 text-base text-link underline underline-offset-4">{s.label}</a>
              <span className="text-base text-muted">（{s.by}）</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-base text-muted">{CHECKED_ON.replaceAll("-", "/")} 逐條對過原文。上面的鈔票是示意圖，不是真鈔的樣子。</p>
      </section>
    </div>
  );
}
