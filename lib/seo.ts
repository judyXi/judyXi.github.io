// 每一頁給搜尋引擎、LINE、Threads 看的資料都從這裡出去，不用每頁各寫一套。
import type { Metadata } from "next";
import { AUTHOR, SITE_URL, postUrl } from "@/lib/answer";
import { shareImage } from "@/lib/images";
import type { Post } from "@/lib/posts";
import { SITE } from "@/lib/site";
import { TOOLS, TOOLS_PATH, type Tool } from "@/lib/tools";

export const SHARE_IMAGE = { url: `${SITE_URL}/images/share.png`, width: 1200, height: 630, alt: "Judy's Blog：戴圓框眼鏡的女生抱著布偶貓" };
/** 訂閱用的網址，每一頁的 head 都要有，閱讀器才找得到 */
export const FEED = { types: { "application/rss+xml": [{ url: `${SITE_URL}/feed.xml`, title: SITE.name }] } };

export function pageMeta({ title, description, path, fullTitle }: { title: string; description: string; path: string; fullTitle?: string }): Metadata {
  const url = `${SITE_URL}${path}`;
  return {
    title: fullTitle ?? `${title} — ${SITE.name}`,
    description,
    alternates: { canonical: url, ...FEED },
    openGraph: { title, description, url, siteName: SITE.name, type: "website", locale: "zh_TW", images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE] },
  };
}

/** 文章的預覽圖：封面做成的 1200×630；還沒做的用原封面；沒有封面用全站那張 */
export function postImage(post: Post) {
  const made = shareImage(post.coverImage);
  if (made) return { url: SITE_URL + made, width: 1200, height: 630, alt: post.title };
  return post.coverImage ? { url: new URL(post.coverImage, SITE_URL).toString(), alt: post.title } : SHARE_IMAGE;
}

const person = {
  "@type": "Person",
  "@id": `${SITE_URL}/about#judy`,
  name: AUTHOR.name,
  url: AUTHOR.url,
  image: `${SITE_URL}/images/blog-avatar-cat.webp`,
  sameAs: Object.values(SITE.social),
};
const graph = (...items: object[]) => ({ "@context": "https://schema.org", "@graph": items });
const crumbs = (...steps: [string, string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: steps.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE_URL + path })),
});

export const homeJsonLd = () => graph(
  { "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: SITE.name, url: `${SITE_URL}/`, description: SITE.description, inLanguage: "zh-Hant-TW", publisher: { "@id": person["@id"] } },
  person,
);

export const aboutJsonLd = () => graph({ "@type": "ProfilePage", url: AUTHOR.url, mainEntity: person });

/** 一般文章。解答頁有自己的一份（lib/answer.ts） */
export function postJsonLd(post: Post) {
  const url = postUrl(post.slug);
  const published = post.publishedDate || post.date;
  return graph(
    {
      "@type": "BlogPosting",
      "@id": `${url}#article`,
      headline: post.title,
      description: post.excerpt,
      inLanguage: "zh-Hant-TW",
      datePublished: published,
      dateModified: post.updated || published,
      image: [postImage(post).url],
      author: { "@type": "Person", "@id": person["@id"], name: AUTHOR.name, url: AUTHOR.url },
      mainEntityOfPage: url,
      articleSection: post.category,
      keywords: post.tags.join(", "),
    },
    crumbs(["首頁", "/"], ["文章", "/blog"], [post.title, `/blog/${post.slug}`]),
  );
}

export const toolsJsonLd = (tools: Tool[] = TOOLS) => graph(
  {
    "@type": "ItemList",
    name: "免費工具",
    numberOfItems: tools.length,
    itemListElement: tools.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: SITE_URL + t.href })),
  },
  crumbs(["首頁", "/"], ["免費工具", TOOLS_PATH]),
);
