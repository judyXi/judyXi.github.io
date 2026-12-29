import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import EagerImg from "@/components/EagerImg";
import { SITE_URL } from "@/lib/answer";
import Download from "./Download";
import { DAILY_SAMPLE_PDF, IMG, NEW_YEAR_PDF } from "./info";
import Preview from "./Preview";

const title = "台灣過年著色本 12 頁整本免費下載";
const description = "過年本 12 頁整本免費，A4 PDF 直接下載、不用留資料。大掃除、貼春聯、圍爐、走春、提燈籠。另有日常本 24 頁 NT$99。";
const url = `${SITE_URL}/coloring`;
const image = { url: `${SITE_URL}${IMG}/share.png`, width: 1200, height: 630, alt: "台灣過年著色本和台灣日常著色本的封面" };

export const metadata: Metadata = {
  title: `${title} — Judy's Blog`,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

const hero = [
  { file: "free-couplets", name: "貼春聯", alt: "過年本內頁：兔子站在凳子上，在大門貼春聯" },
  { file: "ny-lantern", name: "提燈籠", alt: "過年本內頁：小羊在橋邊提著魚燈籠" },
];

const dailyPreviews = [["daily-7", "珍奶店"], ["daily-14", "中秋烤肉"], ["daily-19", "提燈籠"], ["daily-24", "放天燈"]];
const DAILY_BUY = "https://portaly.cc/julife927/product/Ue10ww5o1Uwpivmg5gL6";

const notes = [
  {
    title: "兩本都一樣",
    items: [
      "電子檔（PDF），不會寄實體書。",
      "A4、黑白列印，大小選 100%。家裡沒有印表機，把 PDF 存到手機，拿去超商印。",
      "圖是用 AI 協助製作。",
    ],
  },
  {
    title: "過年本（免費）",
    items: [
      "第 1 頁是彩色封面，只想印著色頁，就選第 2 到 13 頁。",
      "自己、家人、學校班級都可以印，想印幾次都行。",
      "不可以轉賣，不要把檔案重新上傳到別的地方。要分享，就傳這一頁的網址。",
    ],
  },
  {
    title: "日常本（NT$99，試印頁也一樣）",
    items: [
      "自己和家人可以印，想印幾次都行。",
      "不可以轉賣，也不要把檔案或印出來的紙轉傳給別人。",
    ],
  },
];

const h2 = "font-heading text-2xl font-bold leading-[1.4] text-[#2D3A31] sm:text-[2rem]";
const wrap = "mx-auto max-w-6xl px-5 sm:px-8";
const frame = "h-auto w-full rounded-lg border border-[#8C9A84]/30 bg-white";

const card = "grid gap-6 rounded-3xl bg-white p-5 shadow-soft-sm sm:p-8 lg:grid-cols-[.8fr_1.2fr] lg:gap-10";

function Cover({ file, name }: { file: string; name: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${IMG}/${file}.webp`} alt={`${name}封面`} width={720} height={720} loading="lazy" className="mx-auto h-auto w-full max-w-sm self-start rounded-2xl" />;
}

/* eslint-disable @next/next/no-img-element -- 靜態匯出沒有圖片最佳化，尺寸和格式都已經備好 */
export default function ColoringPage() {
  return (
    <div className="min-h-screen">
      <section className={`${wrap} grid gap-7 py-6 sm:py-10 lg:grid-cols-[.9fr_1.1fr] lg:items-center lg:gap-12`}>
        <div>
          <AllToolsLink />
          <h1 className="mt-2 font-heading text-4xl font-bold leading-[1.35] text-[#2D3A31] sm:text-5xl">台灣著色本</h1>
          <p className="mt-3 mb-5 text-lg leading-[1.8] text-text">過年本 12 頁整本免費，印出來就能塗。</p>
          <Download href={NEW_YEAR_PDF} label="免費下載過年本 12 頁" />
          <p className="mt-2 text-base text-muted">A4 PDF・黑白就能印・不用留資料</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-6">
          {hero.map((p) => (
            <figure key={p.file}>
              <EagerImg src={`${IMG}/${p.file}.webp`} alt={p.alt} width={595} height={842} className={`${frame} shadow-soft-md`} />
              <figcaption className="mt-2 text-center text-base text-text">{p.name}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <div className="divider-botanical" />

      <section id="new-year" aria-labelledby="new-year-title" className={`${wrap} scroll-mt-20 pt-10 lg:pt-14`}>
        <div className={card}>
          <Cover file="cover-ny" name="台灣過年著色本" />
          <div className="min-w-0">
            <h2 id="new-year-title" className={h2}>台灣過年著色本</h2>
            <p className="mt-1 text-lg font-medium text-[#2D3A31]">12 頁・免費</p>
            <p className="mt-2 text-text">大掃除、貼春聯、包水餃、圍爐、發紅包、走春、提燈籠。彩色封面加 12 頁著色頁。</p>
            <Preview />
            <div className="mt-4">
              <Download href={NEW_YEAR_PDF} label="免費下載 12 頁 PDF" />
            </div>
          </div>
        </div>
      </section>

      <section id="daily" aria-labelledby="daily-title" className={`${wrap} scroll-mt-20 pt-10 lg:pt-14`}>
        <div className={card}>
          <Cover file="cover-daily" name="台灣日常著色本" />
          <div className="min-w-0">
            <h2 id="daily-title" className={h2}>台灣日常著色本</h2>
            <p className="mt-1 text-lg font-medium text-[#2D3A31]">24 頁・NT$99</p>
            <p className="mt-2 text-text">早餐店、柑仔店、珍奶店、廟口、夜市小推車、放天燈。24 頁，每頁都不一樣。</p>
            <ul className="mt-4 grid grid-cols-4 gap-2 sm:gap-3" aria-label="台灣日常著色本內頁預覽">
              {dailyPreviews.map(([file, name]) => (
                <li key={file}>
                  <img src={`${IMG}/${file}.webp`} alt={`內頁預覽：${name}`} width={280} height={396} loading="lazy" className={frame} />
                </li>
              ))}
            </ul>
            <div className="mt-5 flex items-center gap-4">
              <img src={`${IMG}/free-breakfast.webp`} alt="試印頁：貓咪老闆在早餐店煎台前煎東西" width={595} height={842} loading="lazy" className="h-auto w-20 shrink-0 rounded-md border border-[#8C9A84]/30 bg-white" />
              <p className="text-text"><b className="text-[#2D3A31]">先印 1 頁試試</b><br />早餐店那一頁，不用錢。</p>
            </div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
              <Download href={DAILY_SAMPLE_PDF} label="下載早餐店 1 頁" quiet image={{ src: `${IMG}/free-breakfast.png`, save: "coloring-breakfast.png", label: "改存圖片" }} />
              <a
                href={DAILY_BUY}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-botanical flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#2D3A31] px-7 py-3 text-lg font-medium text-[#F9F8F4] hover:bg-[#9E4F39]"
              >
                買整本 NT$99
                <ArrowRight size={18} aria-hidden="true" />
                <span className="sr-only">（開新分頁，到 Portaly）</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className={`${wrap} py-10 lg:py-14`}>
        <h2 className={h2}>印之前看一下</h2>
        <div className="mt-4 max-w-[44rem] space-y-5">
          {notes.map((n) => (
            <div key={n.title}>
              <h3 className="font-bold text-[#2D3A31]">{n.title}</h3>
              <ul className="mt-1 list-disc space-y-2 pl-5 text-text">
                {n.items.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
