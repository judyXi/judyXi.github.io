import Link from "next/link";
import { getPosts, getTags } from "@/lib/posts";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ title: "標籤", description: "用標籤找 Judy 的文章：AI 工具、工作流、一人公司、第二大腦、閱讀心得。", path: "/tags" });

export default function TagsPage() {
  const tags = getTags(getPosts());
  const groups = [
    { title: "常寫的", list: tags.filter((t) => t.posts.length > 1) },
    { title: "其他", list: tags.filter((t) => t.posts.length === 1) },
  ];

  return (
    <div className="min-h-screen max-w-[44.5rem] mx-auto px-5 sm:px-8 py-12 lg:py-16">
      <h1 className="font-heading text-[2rem] sm:text-[2.5rem] font-bold text-[#2D3A31]">標籤</h1>
      <p className="text-lg text-text mb-10">共 {tags.length} 個標籤，點一個看相關文章。</p>
      {groups.map(({ title, list }) =>
        list.length ? (
          <section key={title} className="mb-10">
            <h2 className="side-title mb-4">{title}</h2>
            <div className="flex flex-wrap gap-3">
              {list.map((t) => (
                <Link key={t.slug} href={`/tags/${t.slug}`} className="chip !text-[1.0625rem]">
                  #{t.name} <small>{t.posts.length}</small>
                </Link>
              ))}
            </div>
          </section>
        ) : null,
      )}
    </div>
  );
}
