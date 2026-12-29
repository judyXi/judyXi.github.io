import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import EagerImg from "@/components/EagerImg";
import { SITE_URL } from "@/lib/answer";
import Download from "./Download";
import { IMG, NEW_YEAR_URL, newYearReady } from "./info";

// 過年本的購買網址沒填好，不准上線。本機預覽照常 build
if (!newYearReady && process.env.GITHUB_ACTIONS) throw new Error("app/coloring/info.ts 的 NEW_YEAR_URL 還沒填，不能上線");

const title = "台灣著色本：免費下載 2 頁 PDF";
const description = "早餐店和貼春聯 2 頁粗線著色頁，A4 PDF 免費下載。喜歡再買整本：過年本 12 頁、日常本 24 頁。";
const url = `${SITE_URL}/coloring`;
const image = { url: `${SITE_URL}${IMG}/share.png`, width: 1200, height: 630, alt: "台灣過年著色本和台灣日常著色本的封面" };

export const metadata: Metadata = {
  title: `${title} — Judy's Blog`,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

const free = [
  { id: "breakfast", name: "早餐店", alt: "免費著色頁：貓咪老闆在早餐店煎台前煎東西" },
  { id: "couplets", name: "貼春聯", alt: "免費著色頁：兔子站在凳子上，在大門貼春聯" },
];

const books = [
  {
    id: "new-year",
    name: "台灣過年著色本",
    pages: "12 頁",
    price: "NT$79",
    url: newYearReady ? NEW_YEAR_URL : "",
    text: "大掃除、貼春聯、包水餃、圍爐、發紅包、走春、提燈籠。彩色封面加 12 頁著色頁。",
    cover: "cover-ny",
    previews: [["ny-5", "包水餃"], ["ny-7", "圍爐"], ["ny-8", "發紅包"], ["ny-11", "走春"]],
  },
  {
    id: "daily",
    name: "台灣日常著色本",
    pages: "24 頁",
    price: "NT$99",
    url: "https://portaly.cc/julife927/product/Ue10ww5o1Uwpivmg5gL6",
    text: "早餐店、柑仔店、珍奶店、廟口、夜市小推車、放天燈。24 頁，每頁都不一樣。",
    cover: "cover-daily",
    previews: [["daily-7", "珍奶店"], ["daily-14", "中秋烤肉"], ["daily-19", "提燈籠"], ["daily-24", "放天燈"]],
  },
];

const notes = [
  "電子檔（PDF），不會寄實體書。",
  "A4、黑白列印，大小選 100%。家裡沒有印表機，把 PDF 存到手機，拿去超商印。",
  "圖是用 AI 協助製作。",
  "自己和家人可以印，想印幾次都行。不可以轉賣，也不要把檔案或印出來的紙轉傳給別人。",
];

const h2 = "font-heading text-2xl font-bold leading-[1.4] text-[#2D3A31] sm:text-[2rem]";
const wrap = "mx-auto max-w-6xl px-5 sm:px-8";
const frame = "h-auto w-full rounded-lg border border-[#8C9A84]/30 bg-white";

/* eslint-disable @next/next/no-img-element -- 靜態匯出沒有圖片最佳化，尺寸和格式都已經備好 */
export default function ColoringPage() {
  return (
    <div className="min-h-screen">
      <section className={`${wrap} grid gap-7 py-6 sm:py-10 lg:grid-cols-[.9fr_1.1fr] lg:items-center lg:gap-12`}>
        <div>
          <AllToolsLink />
          <h1 className="mt-2 font-heading text-4xl font-bold leading-[1.35] text-[#2D3A31] sm:text-5xl">台灣著色本</h1>
          <p className="mt-3 text-lg leading-[1.8] text-text">先印 2 頁塗塗看，喜歡再買整本。</p>
          <Download />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-6">
          {free.map((p) => (
            <figure key={p.id}>
              <EagerImg src={`${IMG}/free-${p.id}.webp`} alt={p.alt} width={595} height={842} className={`${frame} shadow-soft-md`} />
              <figcaption className="mt-2 text-center text-base text-text">{p.name}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <div className="divider-botanical" />

      {books.map((b) => (
        <section key={b.id} id={b.id} aria-labelledby={`${b.id}-title`} className={`${wrap} scroll-mt-20 pt-10 lg:pt-14`}>
          <div className="grid gap-6 rounded-3xl bg-white p-5 shadow-soft-sm sm:p-8 lg:grid-cols-[.8fr_1.2fr] lg:gap-10">
            <img src={`${IMG}/${b.cover}.webp`} alt={`${b.name}封面`} width={720} height={720} loading="lazy" className="mx-auto h-auto w-full max-w-sm rounded-2xl" />
            <div className="min-w-0">
              <h2 id={`${b.id}-title`} className={h2}>{b.name}</h2>
              <p className="mt-1 text-lg font-medium text-[#2D3A31]">{b.pages}・{b.price}</p>
              <p className="mt-2 text-text">{b.text}</p>
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={`${b.name}內頁預覽`}>
                {b.previews.map(([file, name]) => (
                  <li key={file}>
                    <img src={`${IMG}/${file}.webp`} alt={`內頁預覽：${name}`} width={280} height={396} loading="lazy" className={frame} />
                  </li>
                ))}
              </ul>
              {b.url ? (
                <a
                  href={b.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-botanical mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2D3A31] px-7 py-3 text-lg font-medium text-[#F9F8F4] hover:bg-[#9E4F39] sm:inline-flex sm:w-auto"
                >
                  到 Portaly 買 {b.price}
                  <ArrowRight size={18} aria-hidden="true" />
                  <span className="sr-only">（開新分頁）</span>
                </a>
              ) : (
                <p className="mt-5 rounded-2xl border-2 border-dashed border-[#9E4F39] px-5 py-3 text-center text-base font-bold text-[#9E4F39]">
                  待填：購買連結還沒放上
                </p>
              )}
            </div>
          </div>
        </section>
      ))}

      <section className={`${wrap} py-10 lg:py-14`}>
        <h2 className={h2}>買之前看一下</h2>
        <ul className="mt-4 max-w-[44rem] list-disc space-y-2 pl-5 text-text">
          {notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      </section>
    </div>
  );
}
