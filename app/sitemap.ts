import fs from "fs";
import path from "path";
import type { MetadataRoute } from "next";
import { getPosts } from "@/lib/posts";
import { SITE_URL, postUrl } from "@/lib/answer";

// 靜態匯出時在 build 產生 /sitemap.xml，給 Google Search Console 提交用。
// 只列正式文章；本機草稿預覽（BLOG_PREVIEW=1）的草稿不列。
export const dynamic = "force-static";

// app/ 底下第一層有 page.tsx 的頁面（例如 /about、/bradbury，之後新增的頁面也會自動列進來）。
// 標了 noindex 的頁面、標籤頁不列；/blog 另外處理。
const SKIP = new Set(["blog", "tags"]);
function topLevelPages(): string[] {
  const appDir = path.join(process.cwd(), "app");
  return fs.readdirSync(appDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !SKIP.has(d.name) && !/^[[(_@.]/.test(d.name))
    .filter((d) => {
      // 閱讀挑戰的頁面叫 page.bradbury.tsx，開關打開才列
      const page = path.join(appDir, d.name, process.env.BRADBURY_SHOW && d.name === "bradbury" ? "page.bradbury.tsx" : "page.tsx");
      return fs.existsSync(page) && !fs.readFileSync(page, "utf8").includes("noindex");
    })
    .map((d) => d.name)
    .sort();
}

export default function sitemap(): MetadataRoute.Sitemap {
  const posts = getPosts().filter((p) => !p.preview);
  const newest = posts.map((p) => p.updated || p.date).sort().pop();
  return [
    { url: `${SITE_URL}/`, ...(newest ? { lastModified: newest } : {}) },
    { url: `${SITE_URL}/blog`, ...(newest ? { lastModified: newest } : {}) },
    ...topLevelPages().map((name) => ({ url: `${SITE_URL}/${name}` })),
    ...posts.map((p) => ({
      url: postUrl(p.slug),
      lastModified: [p.updated, p.checked, p.date].filter(Boolean).sort().pop(),
    })),
  ];
}
