import { getPosts, categories, toCard } from "@/lib/posts";
import { pageMeta } from "@/lib/seo";
import BlogClient from "./BlogClient";

export const metadata = pageMeta({
  title: "所有文章",
  description: "AI 工具實測、工作流筆記、Kindle 改造和讀書心得，照主題挑，也可以直接搜尋。",
  path: "/blog",
});

export default async function BlogPage() {
  const posts = getPosts().map(toCard);
  return <BlogClient posts={posts} categories={categories} />;
}
