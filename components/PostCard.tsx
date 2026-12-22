import Link from "next/link";
import type { PostCardData } from "@/lib/posts";

/**
 * 文章卡片。手機上是一列（左圖右字），電腦上是直的卡片。
 * row：不管多寬都用一列的樣子（文章最後的「接著看」）
 */
export default function PostCard({ post, row = false, heading: H = "h3" }: { post: PostCardData; row?: boolean; heading?: "h2" | "h3" }) {
  return (
    <Link href={`/blog/${post.slug}`} className={`post-card post-item group ${row ? "post-item-row" : ""}`}>
      <span className="post-item-pic">
        {post.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.image} alt="" loading="lazy" decoding="async" />
        ) : (
          <span className="font-heading text-3xl text-[#2D3A31]/25" aria-hidden="true">{post.category[0]}</span>
        )}
      </span>
      <span className="post-item-text">
        <H className="post-item-title font-heading group-hover:text-link">{post.title}</H>
        <span className="post-item-excerpt">{post.excerpt}</span>
        <span className="post-item-meta">
          {post.category}<span aria-hidden="true">・</span>{post.date.replace(/-/g, "/")}
          <span className="post-item-time"><span aria-hidden="true">・</span>{post.readTime} 分鐘</span>
        </span>
      </span>
    </Link>
  );
}
