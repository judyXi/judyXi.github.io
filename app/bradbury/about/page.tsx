import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ title: "關於閱讀挑戰", description: "Bradbury 閱讀挑戰是什麼。", path: "/bradbury/about" });

const heading = "font-heading text-[1.5rem] font-bold text-[#2D3A31] mb-4";

export default function BradburyAboutPage() {
  return (
    <div className="min-h-screen max-w-[44.5rem] mx-auto px-5 sm:px-8 py-10 lg:py-14">
      <Link href="/bradbury" className="inline-flex items-center gap-2 text-base text-muted hover:text-link mb-6">
        <ArrowLeft size={14} />
        閱讀挑戰
      </Link>
      <h1 className="font-heading text-[1.75rem] sm:text-[2.375rem] leading-normal font-bold text-[#2D3A31] mb-8">這個挑戰是什麼</h1>

      <div className="reading space-y-10">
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
              className="text-link hover:underline"
            >
              觀看原演講（YouTube，約 8 分 43 秒起）
            </a>
          </p>
          <p>他還建議每週寫一篇短篇、一年寫 52 篇；這裡目前只做閱讀。</p>
        </section>
        <section>
          <h2 className={heading}>我的做法</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li>每天讀一篇就算一天，短篇、散文、詩三選一，讀更多是加碼。</li>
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
