import Link from "next/link";
import { categories, getTags, tagSlug, type Post } from "@/lib/posts";
import { thumb } from "@/lib/images";
import type { Heading } from "@/components/MarkdownContent";
import Toc from "@/components/Toc";

interface Props {
  posts: Post[]; // 已依發布日期新→舊排序
  currentSlug: string;
  headings: Heading[];
}

export default function PostSidebar({ posts, currentSlug, headings }: Props) {
  const latest = posts.filter((p) => p.slug !== currentSlug).slice(0, 5);
  const current = new Set(posts.find((p) => p.slug === currentSlug)?.tags.map(tagSlug));

  return (
    <aside aria-label="側欄" className="hidden min-w-0 lg:flex flex-col gap-10">
      <section>
        <h2 className="side-title">最新文章</h2>
        <ul className="divide-y divide-[#8C9A84]/20">
          {latest.map((p) => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`} className="side-row !justify-start !items-start">
                {p.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb(p.coverImage)} alt="" loading="lazy" className="w-14 h-14 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className={`w-14 h-14 shrink-0 rounded-xl ${p.coverColor}`} />
                )}
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words text-base leading-normal">{p.title}</span>
                  <span className="block text-sm text-muted">{p.date.replace(/-/g, "/")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="side-title">分類</h2>
        <ul className="pt-1">
          {categories
            .filter((c) => c !== "全部")
            .map((c) => (
              <li key={c}>
                <Link href={`/blog?category=${encodeURIComponent(c)}`} className="side-row text-base">
                  <span>{c}</span>
                  <span className="text-sm text-muted">{posts.filter((p) => p.category === c).length} 篇</span>
                </Link>
              </li>
            ))}
        </ul>
      </section>

      <section>
        <h2 className="side-title">標籤</h2>
        <div className="flex flex-wrap gap-2 pt-4">
          {getTags(posts).slice(0, 12).map((t) => (
            <Link key={t.slug} href={`/tags/${t.slug}`} className={`chip ${current.has(t.slug) ? "!border-[#C27B66]" : ""}`}>
              #{t.name} <small>{t.posts.length}</small>
            </Link>
          ))}
        </div>
        <Link href="/tags" className="inline-block mt-3 text-base text-link hover:underline">看全部標籤 →</Link>
      </section>

      {/* 跟著捲動的目錄（桌機） */}
      {headings.length > 1 && (
        <div className="hidden lg:block flex-1">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto">
            <h2 className="side-title mb-2">本文目錄</h2>
            <Toc headings={headings} spy />
          </div>
        </div>
      )}
    </aside>
  );
}
