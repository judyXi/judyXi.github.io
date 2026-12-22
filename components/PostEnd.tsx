import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import PostCard from "@/components/PostCard";
import ShareButton from "@/components/ShareButton";
import ToolCard from "@/components/ToolCard";
import { postUrl } from "@/lib/answer";
import { relatedPosts, tagSlug, toCard, type Post } from "@/lib/posts";
import { SITE } from "@/lib/site";
import { toolForPost } from "@/lib/tools";

const h2 = "font-heading text-[1.375rem] font-bold text-[#2D3A31] mb-4";

/** 文章讀完之後：標籤和分享 → 接著看 → 一個工具 → 這是誰寫的 */
export default function PostEnd({ post, all }: { post: Post; all: Post[] }) {
  const next = relatedPosts(post, all);
  const pick = toolForPost(post.tags);

  return (
    <div className="mt-14 grid gap-12">
      <div className="border-t border-[#8C9A84]/30 pt-6">
        <div className="flex flex-wrap items-center gap-2">
          {post.tags.map((tag) => <Link key={tag} href={`/tags/${tagSlug(tag)}`} className="chip">#{tag}</Link>)}
        </div>
        <div className="mt-4"><ShareButton title={post.title} url={postUrl(post.slug)} /></div>
      </div>

      {next.length > 0 && (
        <section>
          <h2 className={h2}>接著看</h2>
          <ul className="grid gap-3">
            {next.map((p) => <li key={p.slug} className="flex"><PostCard post={toCard(p)} row /></li>)}
          </ul>
          <Link href="/blog" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-link">
            全部 {all.length} 篇文章 <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </section>
      )}

      {pick && (
        <section>
          <h2 className={h2}>{pick.matched ? "這篇用得到的小工具" : "看完休息一下"}</h2>
          <ToolCard tool={pick.tool} row />
        </section>
      )}

      <section aria-label="關於作者" className="flex items-start gap-4 rounded-3xl bg-[#EDE6DD]/60 p-5 sm:p-6">
        <Image src="/images/blog-avatar-cat-small.webp" alt="" width={72} height={72} className="h-16 w-16 shrink-0 rounded-full object-cover sm:h-[4.5rem] sm:w-[4.5rem]" />
        <div className="min-w-0">
          <p className="font-heading text-lg font-bold text-[#2D3A31]">嗨，我是 Judy</p>
          <p className="mt-1 text-base leading-[1.8] text-text">養了四隻貓，喜歡看書也喜歡學新事物。這裡記錄我的閱讀心得、工具實測和工作流筆記。</p>
          <p className="mt-1 flex flex-wrap gap-x-4 text-base">
            <Link href="/about" className="inline-flex min-h-11 items-center font-medium text-link">多認識我一點</Link>
            <a href={SITE.social.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-link">Instagram</a>
          </p>
        </div>
      </section>
    </div>
  );
}
