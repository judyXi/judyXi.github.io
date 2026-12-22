// 解答頁（frontmatter layout: answer）共用邏輯：FAQ 擷取、結構化資料、短片狀態。
// FAQ 結構化資料一律從頁面上看得到的「## 常見問題」段落產生，兩邊不會對不上。
import type { Post, VideoInfo } from "@/lib/posts";

export const SITE_URL = "https://judyxi.github.io";
export const AUTHOR = { name: "Judy", url: `${SITE_URL}/about` };

export function postUrl(slug: string): string {
  return `${SITE_URL}/blog/${slug}`;
}

// ── 把一段 Markdown 變成純文字（給結構化資料用）────────
export function plainText(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*|==|~~|`/g, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export interface FaqItem {
  question: string;
  answer: string; // 純文字
}

// 「## 常見問題」（或 ## FAQ）底下，每個 ### 是一題，到下一個 ### 或 ## 為止是答案
export function extractFaq(content: string): FaqItem[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const items: FaqItem[] = [];
  let inFaq = false;
  let fenced = false;
  let current: { q: string; a: string[] } | null = null;
  const flush = () => {
    if (current) {
      const answer = plainText(current.a.join("\n"));
      if (current.q && answer) items.push({ question: plainText(current.q), answer });
    }
    current = null;
  };
  for (const line of lines) {
    if (line.startsWith("```")) fenced = !fenced;
    if (fenced) { if (current) current.a.push(line); continue; }
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      flush();
      inFaq = /常見問題|FAQ/i.test(h2[1]);
      continue;
    }
    if (!inFaq) continue;
    const h3 = line.match(/^###\s+(.+)$/);
    if (h3) { flush(); current = { q: h3[1].trim(), a: [] }; continue; }
    if (/^#{1}\s/.test(line)) { flush(); inFaq = false; continue; }
    if (current) current.a.push(line);
  }
  flush();
  return items;
}

// ── 時間：frontmatter 寫台北時間 "YYYY-MM-DD HH:mm"（也接受完整 ISO）────
export function taipeiTime(value: string): Date | null {
  const v = value.trim();
  if (!v) return null;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/);
  const d = m
    ? new Date(`${m[1]}T${(m[2] || "00").padStart(2, "0")}:${m[3] || "00"}:00+08:00`)
    : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
export function formatTaipei(d: Date, withTime = true): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  const day = new Date(`${get("year")}-${get("month")}-${get("day")}T00:00:00Z`).getUTCDay();
  const date = `${get("year")}/${get("month")}/${get("day")}（${WEEK[day]}）`;
  return withTime ? `${date} ${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}` : date;
}

export function formatDate(value?: string): string {
  return value ? value.replace(/-/g, "/") : "";
}

// ── 短片要怎麼出現 ─────────────────────────────────────
//  play     ：確認已公開（video_status: public）→ 可直接播放
//  upcoming ：還在排程，現在還沒到公開時間 → 只寫「幾月幾日上線」，不放播放器
//  channel  ：時間過了但還沒確認公開，或狀態不明 → 只放頻道連結，不放可能失效的播放器
export type VideoMode = "play" | "upcoming" | "channel";
export function videoMode(video: VideoInfo, now: Date = new Date()): VideoMode {
  if (video.status === "public") return "play";
  const at = taipeiTime(video.publicAt);
  if (video.status === "scheduled" && at && at.getTime() > now.getTime()) return "upcoming";
  return "channel";
}

export function shortsUrl(id: string): string {
  return `https://www.youtube.com/shorts/${id}`;
}

// ── 結構化資料（Article＋FAQPage＋已公開才加 VideoObject）────
export function answerJsonLd(post: Post, faq: FaqItem[]): object {
  const url = postUrl(post.slug);
  const published = post.publishedDate || post.date;
  const modified = [post.updated, post.checked, published].filter(Boolean).sort().pop() || published;
  const graph: object[] = [
    {
      "@type": "Article",
      "@id": `${url}#article`,
      headline: post.title,
      description: post.excerpt,
      inLanguage: "zh-Hant-TW",
      datePublished: published,
      dateModified: modified,
      author: { "@type": "Person", name: AUTHOR.name, url: AUTHOR.url },
      mainEntityOfPage: url,
      ...(post.coverImage ? { image: new URL(post.coverImage, SITE_URL).toString() } : {}),
      keywords: post.tags.join(", "),
    },
  ];
  if (faq.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      inLanguage: "zh-Hant-TW",
      mainEntity: faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    });
  }
  const v = post.video;
  if (v && videoMode(v) === "play") {
    const at = taipeiTime(v.publicAt);
    graph.push({
      "@type": "VideoObject",
      "@id": `${url}#video`,
      name: v.title || post.title,
      description: post.excerpt,
      thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      ...(at ? { uploadDate: at.toISOString() } : {}),
      embedUrl: `https://www.youtube.com/embed/${v.id}`,
      url: shortsUrl(v.id),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

// JSON-LD 放進 <script> 前先把 < 換掉，避免內容裡的字串被當成 HTML
export function jsonLdString(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
