import Link from "next/link";
import { categories, type Post } from "@/lib/posts";

interface Props {
  posts: Post[]; // 已依發布日期新→舊排序
  currentSlug: string;
}

export default function PostSidebar({ posts, currentSlug }: Props) {
  const latest = posts.filter((p) => p.slug !== currentSlug).slice(0, 5);

  return (
    <aside
      aria-label="側欄"
      className="min-w-0 space-y-8 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
    >
      <section>
        <h2 className="font-heading text-lg font-bold text-[#2D3A31] pb-3 border-b border-[#8C9A84]/30">
          最新文章
        </h2>
        <ul className="divide-y divide-[#8C9A84]/15">
          {latest.map((p) => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`} className="group flex gap-3 py-3">
                {p.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.coverImage}
                    alt=""
                    loading="lazy"
                    className="w-14 h-14 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <span className={`w-14 h-14 shrink-0 rounded-xl ${p.coverColor}`} />
                )}
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-[#2D3A31] group-hover:text-[#C27B66] transition-colors duration-300">
                    {p.title}
                  </span>
                  <span className="block mt-1 text-xs text-[#8C9A84]">{p.date.replace(/-/g, "/")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="font-heading text-lg font-bold text-[#2D3A31] pb-3 border-b border-[#8C9A84]/30">
          分類
        </h2>
        <ul className="divide-y divide-[#8C9A84]/15">
          {categories
            .filter((c) => c !== "全部")
            .map((c) => (
              <li key={c}>
                <Link
                  href={`/blog?category=${encodeURIComponent(c)}`}
                  className="flex items-center justify-between py-2 text-sm text-[#2D3A31]/70 hover:text-[#C27B66] transition-colors duration-300"
                >
                  <span>{c}</span>
                  <span className="text-xs text-[#8C9A84]">
                    {posts.filter((p) => p.category === c).length} 篇
                  </span>
                </Link>
              </li>
            ))}
        </ul>
      </section>
    </aside>
  );
}
