import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import PostCard from "@/components/PostCard";
import { getTags } from "@/lib/posts";

interface Props {
  params: Promise<{ tag: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return getTags().map((t) => ({ tag: t.slug }));
}

export async function generateMetadata({ params }: Props) {
  const { tag } = await params;
  const found = getTags().find((t) => t.slug === tag);
  return { title: found ? `#${found.name} — Judy's Blog` : "找不到標籤" };
}

export default async function TagPage({ params }: Props) {
  const { tag } = await params;
  const tags = getTags();
  const found = tags.find((t) => t.slug === tag);
  if (!found) notFound();

  return (
    <div className="min-h-screen max-w-6xl mx-auto px-5 sm:px-8 py-12 lg:py-16">
      <Link href="/tags" className="inline-flex items-center gap-2 text-base text-muted hover:text-link mb-4">
        <ArrowLeft size={16} />
        所有標籤
      </Link>
      <h1 className="font-heading text-[2rem] sm:text-[2.5rem] font-bold text-[#2D3A31] break-words">#{found.name}</h1>
      <p className="text-lg text-text mb-8">{found.posts.length} 篇文章</p>
      <div className="card-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
        {found.posts.map((p) => (
          <PostCard key={p.slug} post={p} />
        ))}
      </div>
      <h2 className="side-title mt-16 mb-4">其他標籤</h2>
      <div className="flex flex-wrap gap-2">
        {tags.filter((t) => t.slug !== found.slug).slice(0, 16).map((t) => (
          <Link key={t.slug} href={`/tags/${t.slug}`} className="chip">
            #{t.name} <small>{t.posts.length}</small>
          </Link>
        ))}
      </div>
    </div>
  );
}
