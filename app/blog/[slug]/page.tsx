import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Clock, Calendar, Tag } from "lucide-react";
import { getPosts, getPostBySlug, getAllSlugs, tagSlug } from "@/lib/posts";
import MarkdownContent, { getHeadings } from "@/components/MarkdownContent";
import TocBox from "@/components/TocBox";
import PostSidebar from "@/components/PostSidebar";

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
  return {
    title: `${post.title} — Judy's Blog`,
    description: post.excerpt,
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  const all   = getPosts();
  const idx   = all.findIndex((p) => p.slug === slug);
  const prevPost = idx > 0              ? all[idx - 1] : null;
  const nextPost = idx < all.length - 1 ? all[idx + 1] : null;

  // Obsidian accepts body text immediately after a heading. Normalize that
  // case so the body line is not rendered as part of the heading on the blog.
  const normalized = post.content.replace(/^(#{1,3}\s+[^\n]+)\n(?=\S)/gm, "$1\n\n");
  const headings = getHeadings(normalized).filter((h) => h.level <= 3);

  return (
    <article className="min-h-screen">

      {/* ─── COVER ───────────────────────────────────── */}
      <div className="relative overflow-hidden bg-[#DCCFC2]/20 paper-grain">
        {/* Decorative blobs */}
        <div className="absolute top-10 right-20 w-80 h-80 bg-[#8C9A84]/8 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-56 h-56 bg-[#DCCFC2]/20 rounded-full blur-3xl" />

        <div className="relative max-w-[44.5rem] lg:max-w-[68rem] mx-auto px-5 sm:px-8 py-10 lg:py-16">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-base text-muted hover:text-link transition-colors duration-300 mb-6"
          >
            <ArrowLeft size={14} />
            所有文章
          </Link>

          <div className="flex flex-wrap gap-2 mb-5">
            <Link href={`/blog?category=${encodeURIComponent(post.category)}`} className="chip !bg-[#2D3A31] !text-[#F9F8F4] !border-[#2D3A31]">
              {post.category}
            </Link>
            {post.tags.slice(0, 3).map((tag) => (
              <Link key={tag} href={`/tags/${tagSlug(tag)}`} className="chip">#{tag}</Link>
            ))}
          </div>

          <h1 className="font-heading text-[1.75rem] sm:text-[2.25rem] lg:text-[2.5rem] font-bold leading-[1.5] text-[#2D3A31] mb-5 max-w-[56rem] break-words">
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
        </div>
      </div>

      <div className="divider-botanical" />

      {/* ─── CONTENT ─────────────────────────────────── */}
      {/* 桌機：文章左（約 42rem）＋側欄右（18rem）；窄螢幕：側欄在文章下方 */}
      <div className="post-layout max-w-[44.5rem] lg:max-w-[68rem] mx-auto px-5 sm:px-8 py-10 lg:py-14 grid grid-cols-1 gap-16 lg:grid-cols-[minmax(0,40.5rem)_18rem] lg:justify-between lg:gap-10">
      <div className="min-w-0">
        {post.excerpt && (
          <div className="reading bg-[#EDE6DD]/60 rounded-2xl p-5 sm:p-6 mb-8 border border-[#DCCFC2]">
            <p>{post.excerpt}</p>
          </div>
        )}

        {headings.length > 1 && (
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

        {/* Tags */}
        <div className="mt-16 pt-8">
          <div className="divider-botanical mb-8" />
          <div className="flex items-center gap-2 flex-wrap">
            <Tag size={18} className="text-muted" />
            {post.tags.map((tag) => (
              <Link key={tag} href={`/tags/${tagSlug(tag)}`} className="chip">#{tag}</Link>
            ))}
          </div>
        </div>
      </div>

        <PostSidebar posts={all} currentSlug={post.slug} headings={headings} />
      </div>

      {/* ─── PREV / NEXT ─────────────────────────────── */}
      {(prevPost || nextPost) && (
        <div className="bg-[#F9F8F4]">
          <div className="divider-botanical" />
          <div className="max-w-3xl mx-auto px-6 sm:px-8 py-12">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {prevPost ? (
                <Link
                  href={`/blog/${prevPost.slug}`}
                  className="group flex flex-col gap-2 p-6 bg-white rounded-2xl shadow-soft-sm post-card"
                >
                  <span className="text-sm tracking-[0.1em] text-muted font-medium">← 上一篇</span>
                  <span className="font-heading text-lg leading-relaxed font-bold text-[#2D3A31] group-hover:text-link transition-colors duration-500">
                    {prevPost.title}
                  </span>
                </Link>
              ) : <div />}
              {nextPost && (
                <Link
                  href={`/blog/${nextPost.slug}`}
                  className="group flex flex-col gap-2 p-6 bg-white rounded-2xl shadow-soft-sm post-card text-right"
                >
                  <span className="text-sm tracking-[0.1em] text-muted font-medium">下一篇 →</span>
                  <span className="font-heading text-lg leading-relaxed font-bold text-[#2D3A31] group-hover:text-link transition-colors duration-500">
                    {nextPost.title}
                  </span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── BACK ────────────────────────────────────── */}
      <div className="bg-[#DCCFC2]/15 py-12 text-center">
        <Link
          href="/blog"
          className="inline-flex items-center gap-3 px-8 py-4 bg-[#2D3A31] text-[#F9F8F4] rounded-full text-base font-medium tracking-wide btn-botanical hover:bg-[#C27B66] transition-colors duration-500"
        >
          <ArrowLeft size={16} />
          返回所有文章
        </Link>
      </div>

    </article>
  );
}
