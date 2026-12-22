import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import BriefBuilder from "./BriefBuilder";

const description =
  "把「幫我整理一下筆記」變成一張 AI 看得懂、做完也驗得了收的交辦單。免登入、不連 AI，填寫和複製都在你的瀏覽器裡完成。";

const image = {
  url: "https://judyxi.github.io/images/tools/ai-brief.png",
  width: 1200,
  height: 630,
  alt: "「幫我整理一下筆記」這句話，變成一張有目標、脈絡、驗收標準、紅線、回報格式的交辦單",
};

export const metadata: Metadata = {
  title: "AI 派工單產生器 — Judy's Blog",
  description,
  openGraph: {
    title: "AI 派工單產生器",
    description,
    url: "https://judyxi.github.io/ai-brief",
    type: "website",
    locale: "zh_TW",
    images: [image],
  },
  twitter: { card: "summary_large_image", title: "AI 派工單產生器", description, images: [image] },
};

const steps = [
  { title: "填五格", body: "沒頭緒就先點一個範例，看填好長什麼樣子。" },
  { title: "看預覽、改到滿意", body: "交辦單會即時排好，電腦在右邊、手機在下面。想改字也可以直接改。" },
  { title: "複製、貼給 AI", body: "貼到 ChatGPT、Claude、Gemini 的對話框送出。做完照第 3 格一條條驗收。" },
];

const faqs = [
  {
    q: "我填的內容會被傳去哪裡嗎？",
    a: "不會。這頁沒有後台，也不連任何 AI。內容只存在這台裝置的瀏覽器，切去 AI 那邊再回來時還在；按「清空重填」就會刪掉。",
  },
  {
    q: "可以貼給哪個 AI？",
    a: "能打字聊天的都可以，例如 ChatGPT、Claude、Gemini。用網頁或手機 App 聊天時，AI 打不開你電腦裡的檔案，請把資料內容直接貼在交辦單下面。",
  },
  {
    q: "每件小事都要寫交辦單嗎？",
    a: "不用。問一句就能答的事，直接問就好。要它做好幾步、或你在意成品長什麼樣子的事，才值得花兩分鐘填。",
  },
];

export default function AiBriefPage() {
  return (
    <div className="min-h-screen">
      {/* ─── HERO ──────────────────────────────────── */}
      <section className="relative overflow-hidden paper-grain">
        <div className="absolute right-10 top-16 h-64 w-64 rounded-full bg-[#DCCFC2]/25 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10 lg:py-14">
          <AllToolsLink className="mb-2 py-2 text-link" />
          <h1 className="mb-5 font-heading text-4xl font-bold leading-[1.35] text-[#2D3A31] sm:text-5xl">
            AI 派工單產生器
          </h1>
          <p className="max-w-2xl text-lg leading-[1.9] text-text">
            把「幫我整理一下筆記」這種一句話，變成一張 AI 看得懂、你做完也驗得了收的交辦單。
          </p>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted">
            不用登入，這頁也不連任何 AI。你填的字只存在這台裝置的瀏覽器，不會上傳。
          </p>

          <div className="mt-6 grid max-w-4xl gap-3 sm:mt-8 sm:grid-cols-2 sm:gap-4">
            <div className="rounded-2xl border border-[#8C9A84]/30 bg-[#FFFEF9]/80 p-5">
              <span className="mb-1 block text-sm font-medium text-muted">原本</span>
              <p className="font-heading text-xl font-bold text-[#2D3A31]">「幫我整理一下筆記」</p>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-text">
                AI 會很認真地做，只是做出來的不一定是你要的；說做完了，你也不知道怎麼檢查。
              </p>
            </div>
            <div className="rounded-2xl border border-[#C27B66]/35 bg-white p-5 shadow-soft-sm">
              <span className="mb-1 block text-sm font-medium text-[#8F4531]">填完五格</span>
              <p className="font-heading text-xl font-bold text-[#2D3A31]">目標・脈絡・驗收標準・紅線・回報格式</p>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-text">
                AI 知道做到哪裡算完成、哪些事不准碰；你收到回報，也知道一條條怎麼核對。
              </p>
            </div>
          </div>

          <p className="mt-5 text-base leading-relaxed text-text">
            你平常怎麼交代？{" "}
            <Link href="/ai-oops" className="inline-flex items-center gap-2 py-1 font-medium text-link">
              先玩約 1 分鐘的小測驗，看自己常漏哪一句 <ArrowRight size={14} className="shrink-0" aria-hidden="true" />
            </Link>
          </p>

          <ol className="mt-8 hidden max-w-4xl gap-4 sm:grid sm:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2D3A31] text-sm font-bold text-[#F9F8F4]"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <div>
                  <p className="font-medium text-[#2D3A31]">
                    <span className="sr-only">步驟 {i + 1}：</span>
                    {s.title}
                  </p>
                  <p className="text-[0.9375rem] leading-relaxed text-text">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="divider-botanical" />
      </section>

      {/* ─── 工具本體 ─────────────────────────────── */}
      <section className="py-10 lg:py-14">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <BriefBuilder />
        </div>
      </section>

      {/* ─── 常見問題 ─────────────────────────────── */}
      <section className="pb-16 lg:pb-20">
        <div className="mx-auto max-w-[44.5rem] px-5 sm:px-8">
          <h2 className="mb-6 font-heading text-2xl font-bold text-[#2D3A31]">常見問題</h2>
          <div className="space-y-3">
            {faqs.map((f) => (
              <details key={f.q} className="group rounded-2xl bg-white p-5 shadow-soft-sm">
                <summary className="cursor-pointer list-none text-lg font-medium text-[#2D3A31] marker:hidden">
                  <span className="mr-2 inline-block text-link transition-transform group-open:rotate-90" aria-hidden="true">
                    ›
                  </span>
                  {f.q}
                </summary>
                <p className="mt-3 text-base leading-relaxed text-text">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
