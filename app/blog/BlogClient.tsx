"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import PostCard from "@/components/PostCard";
import type { Post } from "@/lib/posts";

interface Props {
  posts: Post[];
  categories: string[];
}

export default function BlogClient({ posts, categories }: Props) {
  const [activeCategory, setActiveCategory] = useState("全部");
  // 支援從首頁 /blog?category=xxx 直接帶入分類
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("category");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (c && categories.includes(c)) setActiveCategory(c);
  }, [categories]);
  const [searchQuery,    setSearchQuery]    = useState("");

  // 選分類時同步網址，重新整理或分享連結才會停在同一個分類
  const choose = (cat: string) => {
    setActiveCategory(cat);
    window.history.replaceState(null, "", cat === "全部" ? "/blog" : `/blog?category=${encodeURIComponent(cat)}`);
  };

  const filtered = posts.filter((p) => {
    const matchCat    = activeCategory === "全部" || p.category === activeCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch = q === "" ||
      [p.title, p.excerpt, ...p.tags].some((t) => t.toLowerCase().includes(q));
    return matchCat && matchSearch;
  });

  return (
    <div>
      {/* ─── PAGE HEADER ─────────────────────────────── */}
      <section className="relative py-12 lg:py-16 paper-grain overflow-hidden">
        <div className="absolute top-10 right-20 w-72 h-72 bg-[#DCCFC2]/20 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-56 h-56 bg-[#8C9A84]/8 rounded-full blur-3xl" />
        <div className="relative max-w-6xl mx-auto px-6 sm:px-8">
          <span className="text-xs tracking-[0.2em] uppercase text-muted block mb-4 font-medium">
            All Posts
          </span>
          <h1 className="font-heading text-4xl sm:text-5xl lg:text-6xl font-bold text-[#2D3A31] mb-4">
            所有文章
          </h1>
          <p className="text-lg text-text max-w-lg">
            {posts.length > 0
              ? `${posts.length} 篇文章，持續更新中。`
              : "文章正在同步中..."}
          </p>
        </div>
      </section>

      <div className="divider-botanical" />

      {/* ─── FILTERS ─────────────────────────────────── */}
      <section className="bg-[#F9F8F4]/95 backdrop-blur-md md:sticky md:top-16 z-40 border-b border-[#8C9A84]/20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-4">
          <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
            {/* Category Pills */}
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button key={cat} type="button" aria-pressed={activeCategory === cat} onClick={() => choose(cat)} className="chip">
                  {cat}
                  <small>{cat === "全部" ? posts.length : posts.filter((p) => p.category === cat).length}</small>
                </button>
              ))}
            </div>
            {/* Search */}
            <div className="flex items-center border border-[#8C9A84]/40 rounded-xl bg-white shadow-soft-sm w-full md:w-72 shrink-0 hover:border-[#C27B66] focus-within:border-[#C27B66] focus-within:ring-4 focus-within:ring-[#C27B66]/20 transition">
              <Search size={18} className="ml-3.5 shrink-0 text-muted" />
              <input
                type="search"
                aria-label="搜尋文章"
                placeholder="搜尋標題、摘要、標籤"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="min-w-0 flex-1 px-3 py-2.5 bg-transparent text-base focus:outline-none focus-visible:outline-none placeholder:text-muted/70"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ─── POSTS GRID ──────────────────────────────── */}
      <section className="py-10 lg:py-14">
        <div className="max-w-6xl mx-auto px-6 sm:px-8">
          {posts.length === 0 ? (
            <div className="text-center py-24 bg-white rounded-3xl shadow-soft-sm">
              <span className="block text-5xl mb-4">🌿</span>
              <p className="font-heading text-2xl font-bold text-[#2D3A31]">還沒有找到文章</p>
              <p className="text-text mt-2 max-w-md mx-auto text-sm">
                請確認 Obsidian BLOG 資料夾裡有 .md 檔案。
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-24 bg-white rounded-3xl shadow-soft-sm">
              <span className="block text-5xl mb-4">🔍</span>
              <p className="font-heading text-2xl font-bold text-[#2D3A31]">找不到相關文章</p>
              <p className="text-text mt-2 text-sm">換個關鍵字試試看吧</p>
            </div>
          ) : (
            <>
              <p className="text-base text-muted mb-8">
                共 {filtered.length} 篇文章
              </p>
              <div className="card-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                {filtered.map((post) => (
                  <div key={post.slug}>
                    <PostCard post={post} />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
