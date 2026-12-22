import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import JsonLd from "@/components/JsonLd";
import { aboutJsonLd, pageMeta } from "@/lib/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMeta({
  title: "關於我",
  description: "嗨，我是 Judy，養了四隻貓，喜歡看書也喜歡學新事物。做冷知識短影音，也研究怎麼用自動化和 AI 把事情變簡單。",
  path: "/about",
});

export default function AboutPage() {
  return (
    <div className="min-h-screen">
      <JsonLd data={aboutJsonLd()} />

      {/* ─── HEADER ──────────────────────────────────── */}
      <section className="relative py-12 lg:py-16 paper-grain overflow-hidden">
        <div className="absolute top-20 right-20 w-72 h-72 bg-[#DCCFC2]/20 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-20 w-56 h-56 bg-[#8C9A84]/8 rounded-full blur-3xl" />

        <div className="relative max-w-[44.5rem] mx-auto px-5 sm:px-8">
          <span className="text-xs tracking-[0.2em] uppercase text-muted block mb-4 font-medium">About</span>
          <h1 className="font-heading text-4xl sm:text-5xl lg:text-6xl font-bold text-[#2D3A31] mb-6">
            關於我
          </h1>
          <p className="text-lg text-text max-w-lg leading-[1.9]">
            做冷知識短影音，也研究怎麼用自動化和 AI 把事情變簡單。
          </p>
        </div>
      </section>

      <div className="divider-botanical" />

      {/* ─── CONTENT ─────────────────────────────────── */}
      <section className="py-12 lg:py-16">
        <div className="max-w-[44.5rem] mx-auto px-5 sm:px-8">

          <div className="flex flex-col items-center gap-8 mb-14">
            {/* Avatar area */}
            <div className="flex justify-center">
              <div className="w-48 h-48 rounded-full overflow-hidden">
                <Image
                  src="/images/blog-avatar-cat.webp"
                  alt="戴圓框眼鏡的女生抱著布偶貓的插畫"
                  width={192}
                  height={192}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Bio */}
            <div className="reading w-full">
              <h2 className="font-heading text-2xl font-bold text-[#2D3A31] mb-4">Judy</h2>
              <p>
                嗨，我是 Judy，養了四隻貓，喜歡看書也喜歡學新事物。
              </p>
              <p>
                我經營 YouTube Shorts 冷知識頻道「蠻尼也讀」，把有趣的小知識整理成一分鐘內看得完的短影片；同時也持續研究自動化與 AI 工作流，想知道一個人能把多少重複的事交給工具。另外還經營著一點小生意。
              </p>
              <p>
                這裡記錄我的閱讀心得、工具實測和工作流筆記，希望你也能從中找到可以直接拿去用的東西。
              </p>
            </div>
          </div>

          {/* Contact */}
          <div id="contact" className="reading bg-white rounded-3xl p-6 sm:p-8 shadow-soft-sm mb-16 scroll-mt-24">
            <h3 className="font-heading text-xl font-bold text-[#2D3A31] mb-4">聯絡我</h3>
            <p>合作、交流或單純想打聲招呼，都歡迎來信。</p>
            <a
              href={`mailto:${SITE.email}`}
              className="inline-flex items-center gap-2 text-link hover:underline break-all"
            >
              <Mail size={16} /> {SITE.email}
            </a>
            <div className="flex flex-wrap gap-4 mt-6 text-base">
              <a href={SITE.social.youtube} target="_blank" rel="noopener noreferrer" className="text-text hover:text-link">YouTube 蠻尼也讀</a>
              <a href={SITE.social.instagram} target="_blank" rel="noopener noreferrer" className="text-text hover:text-link">Instagram</a>
              <a href={SITE.social.x} target="_blank" rel="noopener noreferrer" className="text-text hover:text-link">X</a>
            </div>
          </div>

          {/* CTA */}
          <div className="text-center py-8">
            <p className="font-heading text-2xl font-bold text-[#2D3A31] mb-4">
              一起來逛逛
            </p>
            <p className="text-text mb-8">去文章頁看看我最新的筆記吧。</p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#2D3A31] text-[#F9F8F4] rounded-full text-base font-medium tracking-wide btn-botanical hover:bg-[#C27B66] transition-colors duration-500"
              >
                閱讀文章 <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}
