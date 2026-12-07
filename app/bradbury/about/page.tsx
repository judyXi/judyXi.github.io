import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "關於閱讀挑戰 — Judy's Blog",
  description: "Bradbury 閱讀挑戰是什麼。",
};

const heading = "font-heading text-xl font-bold text-[#2D3A31] mb-3";

export default function BradburyAboutPage() {
  return (
    <div className="min-h-screen max-w-3xl mx-auto px-6 sm:px-8 py-14 lg:py-20">
      <Link href="/bradbury" className="inline-flex items-center gap-2 text-sm text-[#8C9A84] hover:text-[#C27B66] mb-6">
        <ArrowLeft size={14} />
        閱讀挑戰
      </Link>
      <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#2D3A31] mb-8">這個挑戰是什麼</h1>

      <div className="space-y-8 text-[#2D3A31]/75 leading-[1.9]">
        <section>
          <h2 className={heading}>來源</h2>
          <p>
            這個做法來自作家 Ray Bradbury 2001 年在 Point Loma Nazarene University 第六屆 Writer&apos;s Symposium by the Sea 的演講〈Telling the Truth〉。他建議寫作者：接下來一千個晚上，每天睡前讀一篇短篇小說、一首詩、一篇散文。
          </p>
          <p>
            <a
              href="https://www.youtube.com/watch?v=_W-r7ABrMYU&t=523s"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#C27B66] hover:underline"
            >
              觀看原演講（YouTube，約 8 分 43 秒起）
            </a>
          </p>
          <p>他還建議每週寫一篇短篇、一年寫 52 篇；這裡目前只做閱讀。</p>
        </section>
        <section>
          <h2 className={heading}>我的做法</h2>
          <ul className="list-disc pl-5">
            <li>每天一篇短篇、一篇散文、一首詩。</li>
            <li>目標是累計 1000 天。</li>
            <li>漏讀不歸零，只累計實際讀了的日子。</li>
            <li>這裡只放原文連結和我的心得，不轉載作品全文。</li>
          </ul>
        </section>
        <section>
          <h2 className={heading}>開始日期</h2>
          <p>從 2026-12-07 開始。</p>
        </section>
      </div>
    </div>
  );
}
