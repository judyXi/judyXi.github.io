import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import JsonLd from "@/components/JsonLd";
import PostCard from "@/components/PostCard";
import ToolCard from "@/components/ToolCard";
import { getEntries } from "@/lib/bradbury";
import { categories, getPosts, getTags, toCard } from "@/lib/posts";
import { homeJsonLd, pageMeta } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { TOOLS, TOOLS_PATH, isNew } from "@/lib/tools";
import { TEMPLATE_LINK } from "./ai-brief/template-link";

export const metadata: Metadata = pageMeta({
  title: SITE.name,
  fullTitle: `${SITE.name}｜免費小工具、AI 實測、讀書筆記`,
  description: SITE.description,
  path: "/",
});

const wrap = "mx-auto max-w-6xl px-5 sm:px-8";
const h2 = "font-heading text-[1.625rem] font-bold leading-[1.4] text-[#2D3A31] sm:text-[2rem]";
const more = "inline-flex min-h-11 shrink-0 items-center gap-1.5 text-base font-medium text-link";

function Head({ title, href, label }: { title: string; href?: string; label?: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4 sm:mb-6">
      <h2 className={h2}>{title}</h2>
      {href && <Link href={href} className={more}>{label} <ArrowRight size={15} aria-hidden="true" /></Link>}
    </div>
  );
}

export default function HomePage() {
  const posts = getPosts();
  // 置頂：frontmatter 寫 featured: true 的那篇排第一，沒有就照新到舊
  const pinned = posts.find((p) => p.featured);
  const latest = [...(pinned ? [pinned] : []), ...posts.filter((p) => p !== pinned)].slice(0, 3);
  const start = SITE.startHere.flatMap((slug) => posts.find((p) => p.slug === slug && !latest.includes(p)) ?? []);
  const tools = TOOLS.slice(0, 5);
  const older = TOOLS.slice(5);
  const days = process.env.BRADBURY_SHOW ? getEntries() : [];

  return (
    <div className="overflow-x-clip">
      <JsonLd data={homeJsonLd()} />

      {/* ─── 第一眼：這是誰、這裡有什麼、從哪裡開始 ─────────── */}
      <section className="paper-grain relative overflow-hidden">
        <div className="absolute right-10 top-20 h-72 w-72 rounded-full bg-[#8C9A84]/10 blur-3xl" aria-hidden="true" />
        <div className={`${wrap} relative flex flex-col gap-4 py-7 md:flex-row-reverse md:items-center md:justify-between md:gap-10 md:py-14`}>
          <div className="flex items-center gap-4 md:block">
            <Image
              src="/images/blog-avatar-cat.webp"
              alt="戴圓框眼鏡的女生抱著布偶貓的插畫"
              width={288}
              height={288}
              priority
              className="h-24 w-24 shrink-0 rounded-full object-cover shadow-soft-lg md:h-72 md:w-72"
            />
            <p className="text-lg leading-[1.7] text-text md:hidden">嗨，我是 Judy，<br />養了四隻貓。</p>
          </div>
          <div className="max-w-[38rem]">
            <p className="mb-2 hidden text-lg text-text md:block">嗨，我是 Judy，養了四隻貓。</p>
            <h1 className="font-heading text-[clamp(1.5rem,8vw,1.875rem)] font-bold leading-[1.45] text-[#2D3A31] sm:text-[2.5rem] lg:text-[3rem]">
              <span className="block">一個人帶<span className="text-link">一群 AI</span> 做事，</span>
              <span className="block">邊做邊記</span>
            </h1>
            <p className="mt-3 max-w-[34rem] text-[1.0625rem] leading-[1.85] text-text sm:text-lg">
              做出來的小工具都放在這裡，打開就能用，免費、不用登入。文章是我的 AI 實測、工作流筆記和閱讀心得。
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href={TOOLS_PATH} className="btn-botanical inline-flex min-h-12 items-center gap-2 rounded-full bg-[#2D3A31] px-6 text-base font-medium text-[#F9F8F4] hover:bg-[#9E4F39]">
                逛免費工具 <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/blog" className="btn-botanical inline-flex min-h-12 items-center gap-2 rounded-full border border-[#2D3A31]/25 px-6 text-base font-medium text-[#2D3A31] hover:border-[#C27B66] hover:text-link">
                看文章
              </Link>
            </div>
          </div>
        </div>
        <div className="divider-botanical" />
      </section>

      {/* ─── 工具 ─────────────────────────────────────────── */}
      <section className={`${wrap} pt-9 lg:pt-14`}>
        <Head title="免費工具" href={TOOLS_PATH} label={`全部 ${TOOLS.length} 個`} />
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
          {tools.map((t) => <li key={t.href} className="flex"><ToolCard tool={t} fresh={isNew(t)} /></li>)}
          <li className="flex">
            <a
              href={TEMPLATE_LINK.url}
              target="_blank"
              rel="noopener noreferrer"
              className="post-card group flex w-full flex-col justify-center rounded-[1.25rem] bg-[#EDE6DD]/60 px-5 py-4 sm:rounded-3xl sm:px-7 sm:py-6"
            >
              <span className="text-[0.9375rem] text-muted">想要現成的規則</span>
              <h3 className="font-heading text-[1.0625rem] font-bold leading-normal text-[#2D3A31] group-hover:text-link sm:text-xl">AI 員工交辦範本</h3>
              <span className="mt-0.5 text-[0.9375rem] leading-[1.7] text-text sm:text-base">常為同一件事糾正 AI？16 條規則範例，複製後改成你自己的。</span>
              <span className="mt-1 text-[0.875rem] text-muted sm:mt-3 sm:text-[0.9375rem]">{TEMPLATE_LINK.price}・{TEMPLATE_LINK.format}・到 Portaly 看<span className="sr-only">（開新分頁）</span></span>
            </a>
          </li>
        </ul>
        {/* 卡片只放最新的 5 個，其他的留一行字，每個工具從首頁都點得到 */}
        {older.length > 0 && (
          <ul aria-label="其他免費工具" className="mt-3 flex flex-wrap items-center gap-x-5 text-base sm:mt-4">
            <li className="text-muted" aria-hidden="true">還有</li>
            {older.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="inline-flex min-h-11 items-center font-medium text-link underline-offset-4 hover:underline">{t.name}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ─── 最新文章 ─────────────────────────────────────── */}
      <section className={`${wrap} pt-12 lg:pt-16`}>
        <Head title="最新文章" href="/blog" label={`全部 ${posts.length} 篇`} />
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
          {latest.map((p) => <li key={p.slug} className="flex"><PostCard post={toCard(p)} /></li>)}
        </ul>
      </section>

      {/* ─── 第一次來 ─────────────────────────────────────── */}
      {start.length > 0 && (
        <section className={`${wrap} pt-12 lg:pt-16`}>
          <Head title={`第一次來，先看這 ${start.length} 篇`} />
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
            {start.map((p) => <li key={p.slug} className="flex"><PostCard post={toCard(p)} /></li>)}
          </ul>
        </section>
      )}

      {/* ─── 閱讀挑戰 ─────────────────────────────────────── */}
      {days.length > 0 && (
        <section className={`${wrap} pt-12 lg:pt-16`}>
          <Link href="/bradbury" className="post-card group flex flex-wrap items-center justify-between gap-x-8 gap-y-2 rounded-3xl bg-white px-5 py-5 shadow-soft-sm sm:px-8 sm:py-6">
            <span className="min-w-0">
              <h2 className="font-heading text-xl font-bold text-[#2D3A31] group-hover:text-link">閱讀挑戰：每天讀一篇，累計 1000 天</h2>
              <span className="text-base text-text">短篇、散文、詩三選一，讀完就記下來。</span>
            </span>
            <span className="inline-flex items-center gap-2 text-base font-medium text-link">
              已經讀到第 {days[0].day} 天 <ArrowRight size={15} aria-hidden="true" />
            </span>
          </Link>
        </section>
      )}

      {/* ─── 分類和標籤 ───────────────────────────────────── */}
      <section className="mt-14 bg-[#2D3A31] py-12 lg:mt-20 lg:py-14">
        <div className={wrap}>
          <h2 className="mb-5 font-heading text-2xl font-bold text-[#F9F8F4]">照主題找文章</h2>
          <div className="flex flex-wrap gap-2.5">
            {categories.filter((c) => c !== "全部").map((c) => (
              <Link key={c} href={`/blog?category=${encodeURIComponent(c)}`} className="chip !border-transparent !bg-[#F9F8F4] !px-5 !py-2 !text-[1.0625rem] font-medium">
                {c} <small>{posts.filter((p) => p.category === c).length}</small>
              </Link>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-2.5">
            {getTags(posts).slice(0, 12).map((t) => (
              <Link key={t.slug} href={`/tags/${t.slug}`} className="chip">#{t.name} <small>{t.posts.length}</small></Link>
            ))}
            <Link href="/tags" className="chip">全部標籤 →</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
