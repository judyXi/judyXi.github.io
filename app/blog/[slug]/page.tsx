import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Clock, Calendar } from "lucide-react";
import { getPosts, getPostBySlug, getAllSlugs, tagSlug } from "@/lib/posts";
import MarkdownContent, { getHeadings } from "@/components/MarkdownContent";
import TocBox from "@/components/TocBox";
import PostSidebar from "@/components/PostSidebar";
import PostEnd from "@/components/PostEnd";
import JsonLd from "@/components/JsonLd";
import { AnswerBadges, AnswerJsonLd, DraftBanner, ShortsBlock } from "@/components/answer/AnswerParts";
import { postUrl } from "@/lib/answer";
import { FEED, postImage, postJsonLd } from "@/lib/seo";
import { SITE } from "@/lib/site";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const slugs = getAllSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return { title: "找不到文章" };
  const url = postUrl(post.slug);
  return {
    title: `${post.title} — Judy's Blog`,
    description: post.excerpt,
    alternates: { canonical: url, ...FEED },
    openGraph: {
      type: "article",
      url,
      title: post.title,
      description: post.excerpt,
      siteName: SITE.name,
      locale: "zh_TW",
      publishedTime: post.publishedDate || post.date,
      ...(post.updated ? { modifiedTime: post.updated } : {}),
      images: [postImage(post)],
    },
    twitter: { card: "summary_large_image", title: post.title, description: post.excerpt, images: [postImage(post)] },
    // 本機草稿預覽不給搜尋引擎收
    ...(post.preview ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  const all = getPosts();

  // Obsidian accepts body text immediately after a heading. Normalize that
  // case so the body line is not rendered as part of the heading on the blog.
  const normalized = post.content.replace(/^(#{1,3}\s+[^\n]+)\n(?=\S)/gm, "$1\n\n");
  const headings = getHeadings(normalized).filter((h) => h.level <= 3);
  const isAnswer = post.layout === "answer";
  // 解答頁標題下的「官方資料查核」連到依據那一節
  const sourcesId = headings.find((h) => h.level === 2 && /依據|來源|查核/.test(h.text))?.id;

  return (
    <article className="min-h-screen">
      {isAnswer ? <AnswerJsonLd post={post} content={normalized} /> : <JsonLd data={postJsonLd(post)} />}
      {post.preview && <DraftBanner />}

      {/* ─── COVER ───────────────────────────────────── */}
      <div className="relative overflow-hidden bg-[#DCCFC2]/20 paper-grain">
        {/* Decorative blobs */}
        <div className="absolute top-10 right-20 w-80 h-80 bg-[#8C9A84]/8 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-56 h-56 bg-[#DCCFC2]/20 rounded-full blur-3xl" />

        <div className="relative max-w-[44.5rem] lg:max-w-[68rem] mx-auto px-5 sm:px-8 pt-5 pb-7 sm:py-9 lg:py-11">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-base text-muted hover:text-link transition-colors duration-300 min-h-11 mb-2"
          >
            <ArrowLeft size={14} />
            所有文章
          </Link>

          <div className="flex flex-wrap gap-2 mb-4">
            <Link href={`/blog?category=${encodeURIComponent(post.category)}`} className="chip !bg-[#2D3A31] !text-[#F9F8F4] !border-[#2D3A31]">
              {post.category}
            </Link>
            {post.tags.slice(0, 3).map((tag) => (
              <Link key={tag} href={`/tags/${tagSlug(tag)}`} className="chip !hidden sm:!inline-flex">#{tag}</Link>
            ))}
          </div>

          <h1 className="font-heading text-[1.75rem] sm:text-[2.25rem] lg:text-[2.5rem] font-bold leading-[1.5] text-[#2D3A31] mb-3 sm:mb-5 max-w-[56rem] text-balance break-words">
            {post.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-base text-muted">
            <div className="flex items-center gap-1.5">
              <Calendar size={14} />
              {post.date.replace(/-/g, "/")}
            </div>
            <div className="flex items-center gap-1.5">
              <Clock size={14} />
              閱讀約 {post.readTime} 分鐘
            </div>
          </div>
          {isAnswer && <AnswerBadges post={post} sourcesId={sourcesId} />}
        </div>
      </div>

      <div className="divider-botanical" />

      {/* ─── CONTENT ─────────────────────────────────── */}
      {/* 桌機：文章左（約 42rem）＋側欄右（18rem）；窄螢幕不放側欄，讀完直接接「接著看」 */}
      <div className="max-w-[44.5rem] lg:max-w-[68rem] mx-auto px-5 sm:px-8 pt-7 pb-14 lg:pt-11 lg:pb-20 grid grid-cols-1 lg:grid-cols-[minmax(0,40.5rem)_18rem] lg:justify-between lg:gap-10">
      <div className="min-w-0">
        {/* 解答頁的「先講答案」寫在內文最上面，摘要只給搜尋結果用，不重複顯示 */}
        {post.excerpt && !post.excerptFromBody && !isAnswer && (
          <div className="reading bg-[#EDE6DD]/60 rounded-2xl p-5 sm:p-6 mb-6 border border-[#DCCFC2]">
            <p>{post.excerpt}</p>
          </div>
        )}

        {/* 解答頁要讓答案出現在手機第一屏，目錄只留在桌機側欄 */}
        {headings.length > 1 && !isAnswer && (
          <TocBox headings={headings} />
        )}

        {post.content ? (
          <MarkdownContent content={normalized} />
        ) : (
          <div className="py-16 text-center bg-white rounded-3xl shadow-soft-sm">
            <p className="font-heading text-xl font-bold text-[#2D3A31]">文章內容讀取中...</p>
            <p className="text-text mt-2 text-sm">請確認 Obsidian 頁面裡有寫文章內容</p>
          </div>
        )}

        {isAnswer && <ShortsBlock post={post} />}

        <PostEnd post={post} all={all} />
      </div>

        <PostSidebar posts={all} currentSlug={post.slug} headings={headings} />
      </div>
    </article>
  );
}
