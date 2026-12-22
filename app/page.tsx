import Link from "next/link";
import { ArrowRight } from "lucide-react";
import PostCard from "@/components/PostCard";
import Image from "next/image";
import { getPosts, getTags, categories } from "@/lib/posts";
import { TOOLS, TOOLS_PATH } from "@/lib/tools";
import { TEMPLATE_LINK } from "./ai-brief/template-link";

const offers = [
  ...TOOLS.map((t) => ({
    href: t.href, tag: t.tag, title: t.name, body: t.intro, cta: t.cta, note: t.time, external: false,
  })),
  {
    href: TEMPLATE_LINK.url,
    tag: "範本",
    title: "AI 員工交辦範本",
    body: "常為同一件事糾正 AI？16 條規則範例，複製後改成你自己的。",
    cta: "到 Portaly 看範本",
    note: `${TEMPLATE_LINK.price}・${TEMPLATE_LINK.format}`,
    external: true,
  },
];

export default async function HomePage() {
  const posts    = getPosts();
  // 優先用 frontmatter featured: true，沒有就用最新的一篇
  const featured = posts.find((p) => p.featured) || posts[0] || null;
  const recent   = posts.filter((p) => p.slug !== featured?.slug).slice(0, 6);

  return (
    <div className="overflow-x-hidden">

      {/* ─── HERO ────────────────────────────────────────── */}
      <section className="relative paper-grain overflow-hidden">
        {/* Decorative elements */}
        <div className="absolute top-20 right-10 w-72 h-72 bg-[#8C9A84]/8 rounded-full blur-3xl" />
        <div className="absolute bottom-10 left-10 w-56 h-56 bg-[#DCCFC2]/30 rounded-full blur-3xl" />

        <div className="relative max-w-6xl mx-auto px-6 sm:px-8 py-14 lg:py-20 flex flex-col-reverse md:flex-row md:items-center md:justify-between gap-8">
          <div className="max-w-2xl">
            <p className="text-sm font-medium tracking-[0.2em] uppercase text-muted mb-6 animate-fade-in">
              Personal Blog
            </p>

            <h1 className="font-heading font-bold leading-[1.35] mb-6 animate-slide-up">
              <span className="block text-4xl sm:text-5xl lg:text-6xl text-[#2D3A31]">用文字</span>
              <span className="block text-4xl sm:text-5xl lg:text-6xl text-link italic mt-2">記錄生活</span>
              <span className="block text-4xl sm:text-5xl lg:text-6xl text-[#2D3A31] mt-2">每個瞬間</span>
            </h1>

            <p className="text-lg text-text leading-[1.9] max-w-md mb-8">
              分享閱讀心得、生活隨筆與靈感碎片。在文字裡找到安靜的力量。
            </p>

            <div className="flex flex-wrap gap-4 items-center">
              <Link
                href="/blog"
                className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#2D3A31] text-[#F9F8F4] rounded-full text-base font-medium tracking-wide btn-botanical hover:bg-[#C27B66] transition-colors duration-500"
              >
                開始閱讀 <ArrowRight size={16} />
              </Link>
              <Link
                href="/about"
                className="inline-flex items-center gap-2 px-7 py-3.5 border border-[#2D3A31]/20 text-[#2D3A31] rounded-full text-base font-medium tracking-wide btn-botanical hover:border-[#C27B66] hover:text-link transition-all duration-500"
              >
                關於我
              </Link>
            </div>
            {/* 選單收進漢堡鈕的寬度，第一屏補一個看得到的入口 */}
            <Link
              href="/ai-brief"
              className="lg:hidden mt-4 inline-flex items-center gap-2 py-2 text-base font-medium text-link"
            >
              免費工具：AI 派工單產生器 <ArrowRight size={14} />
            </Link>
            <Link
              href="/ai-oops"
              className="lg:hidden flex w-fit items-center gap-2 py-2 text-base font-medium text-link"
            >
              小測驗：你的 AI 員工有多容易翻車？ <ArrowRight size={14} />
            </Link>
          </div>
          <Image
            src="/images/blog-avatar-cat.webp"
            alt="戴圓框眼鏡的女生抱著布偶貓的插畫"
            width={288}
            height={288}
            priority
            className="w-32 h-32 md:w-72 md:h-72 shrink-0 rounded-full object-cover shadow-soft-lg"
          />
        </div>

        {/* Botanical divider */}
        <div className="divider-botanical" />
      </section>

      {/* ─── FEATURED POST ───────────────────────────────── */}
      {featured && (
        <section className="py-12 lg:py-16">
          <div className="max-w-6xl mx-auto px-6 sm:px-8">
            <Link href={`/blog/${featured.slug}`} className="group block">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 bg-white rounded-3xl overflow-hidden shadow-soft-md post-card">
                {/* Decorative area */}
                <div className="relative h-64 lg:h-auto min-h-[280px] bg-[#DCCFC2]/30 overflow-hidden">
                  {featured.coverImage ? (
                    <img
                      src={featured.coverImage}
                      alt={featured.title}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-40 h-56 bg-white/50 rounded-t-full" />
                    </div>
                  )}
                  <span className="absolute top-6 left-6 z-10 px-3 py-1.5 bg-[#C27B66] text-[#F9F8F4] rounded-full text-sm font-medium tracking-wide">
                    精選文章
                  </span>
                </div>
                {/* Content */}
                <div className="p-8 lg:p-12 flex flex-col justify-center">
                  <span className="text-sm tracking-[0.2em] uppercase text-muted mb-4 font-medium">
                    {featured.category}
                  </span>
                  <h2 className="font-heading text-2xl lg:text-[2rem] font-bold leading-[1.5] text-[#2D3A31] mb-4 group-hover:text-link transition-colors duration-500">
                    {featured.title}
                  </h2>
                  <p className="text-text leading-[1.9] mb-6">
                    {featured.excerpt}
                  </p>
                  <div className="flex items-center gap-2 text-base font-medium text-link group-hover:gap-3 transition-all duration-500">
                    閱讀全文 <ArrowRight size={14} />
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </section>
      )}

      {/* ─── 小測驗・免費工具・範本 ───────────────────────────── */}
      <section aria-label="小測驗、免費工具與範本" className="pb-12 lg:pb-16">
        <div className="max-w-6xl mx-auto px-6 sm:px-8 grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
          {offers.map(({ href, tag, title, body, cta, note, external }) => (
            <Link
              key={href}
              href={href}
              {...(external && { target: "_blank", rel: "noopener noreferrer" })}
              className="post-card group flex flex-col rounded-3xl bg-white px-6 py-5 lg:px-8 lg:py-6 shadow-soft-sm"
            >
              <span className="text-sm tracking-[0.2em] text-muted font-medium">{tag}</span>
              <h2 className="mt-1 font-heading text-xl font-bold leading-[1.5] text-[#2D3A31] group-hover:text-link transition-colors duration-500">
                {title}
              </h2>
              <p className="mt-1 text-base leading-[1.8] text-text">{body}</p>
              <span className="mt-auto flex flex-wrap items-center justify-between gap-x-4 pt-3">
                <span className="flex items-center gap-2 text-base font-medium text-link group-hover:gap-3 transition-all duration-500">
                  {cta} <ArrowRight size={14} />
                </span>
                {note && <span className="text-[0.9375rem] text-muted">{note}</span>}
              </span>
            </Link>
          ))}
        </div>
        <div className="max-w-6xl mx-auto mt-3 px-6 sm:px-8">
          <Link
            href={TOOLS_PATH}
            className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-link hover:gap-3 transition-all duration-500"
          >
            看全部免費工具 <ArrowRight size={14} />
          </Link>
        </div>
      </section>

      {/* ─── RECENT POSTS ────────────────────────────────── */}
      <section className="pb-16 lg:pb-20">
        <div className="max-w-6xl mx-auto px-6 sm:px-8">
          <div className="flex items-end justify-between mb-12">
            <div>
              <span className="text-sm tracking-[0.2em] uppercase text-muted mb-3 block font-medium">Recent</span>
              <h2 className="font-heading text-3xl sm:text-4xl font-bold text-[#2D3A31]">最新文章</h2>
            </div>
            <Link
              href="/blog"
              className="hidden sm:inline-flex items-center gap-2 text-base font-medium text-link hover:gap-3 transition-all duration-500"
            >
              全部文章 <ArrowRight size={14} />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {recent.map((post) => (
              <div key={post.slug}>
                <PostCard post={post} />
              </div>
            ))}
          </div>
          <div className="mt-12 sm:hidden text-center">
            <Link
              href="/blog"
              className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#2D3A31] text-[#F9F8F4] rounded-full text-base font-medium tracking-wide btn-botanical"
            >
              查看全部文章 <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* ─── CATEGORIES ──────────────────────────────────── */}
      <section className="py-16 bg-[#2D3A31] relative paper-grain overflow-hidden">
        <div className="relative max-w-6xl mx-auto px-5 sm:px-8">
          <h2 className="font-heading text-3xl font-bold text-[#F9F8F4] mb-8 text-center">探索分類</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {categories.filter((c) => c !== "全部").map((cat) => (
              <Link
                key={cat}
                href={`/blog?category=${encodeURIComponent(cat)}`}
                className="flex flex-col items-center justify-center py-7 px-4 rounded-2xl border border-[#F9F8F4]/20 text-center hover:bg-[#F9F8F4]/10 hover:border-[#C27B66] transition-colors duration-300"
              >
                <span className="font-heading text-xl text-[#F9F8F4]">{cat}</span>
                <span className="text-sm text-[#B6C2AE]">{posts.filter((p) => p.category === cat).length} 篇</span>
              </Link>
            ))}
          </div>

          <h2 className="font-heading text-2xl font-bold text-[#F9F8F4] mt-14 mb-5 text-center">常寫的標籤</h2>
          <div className="flex flex-wrap justify-center gap-2.5">
            {getTags(posts).slice(0, 14).map((t) => (
              <Link key={t.slug} href={`/tags/${t.slug}`} className="chip">
                #{t.name} <small>{t.posts.length}</small>
              </Link>
            ))}
            <Link href="/tags" className="chip">全部標籤 →</Link>
          </div>
        </div>
      </section>

    </div>
  );
}
