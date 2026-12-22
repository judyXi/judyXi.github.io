import { SITE_URL, postUrl } from "@/lib/answer";
import { getPosts } from "@/lib/posts";
import { postImage } from "@/lib/seo";
import { SITE } from "@/lib/site";

// 訂閱用的 /feed.xml，build 時產生。用閱讀器訂閱的人，有新文章會自己收到。
export const dynamic = "force-static";

const x = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const when = (d: string) => new Date(`${d}T09:00:00+08:00`).toUTCString();

export function GET() {
  const posts = getPosts().filter((p) => !p.preview);
  const items = posts.map((p) => `<item>
<title>${x(p.title)}</title>
<link>${postUrl(p.slug)}</link>
<guid isPermaLink="true">${postUrl(p.slug)}</guid>
<pubDate>${when(p.date)}</pubDate>
<category>${x(p.category)}</category>
<description>${x(`<p><img src="${postImage(p).url}" alt=""></p><p>${x(p.excerpt)}</p><p><a href="${postUrl(p.slug)}">讀全文</a></p>`)}</description>
</item>`);
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${x(SITE.name)}</title>
<link>${SITE_URL}/</link>
<atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>
<description>${x(SITE.description)}</description>
<language>zh-TW</language>
${posts[0] ? `<lastBuildDate>${when(posts[0].date)}</lastBuildDate>\n` : ""}${items.join("\n")}
</channel></rss>
`;
  return new Response(body, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
