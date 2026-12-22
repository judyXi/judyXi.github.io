import fs from "fs";
import os from "os";
import path from "path";
import { thumb } from "@/lib/images";

// ── Obsidian BLOG 資料夾路徑 ──────────────────────────
// Windows 反斜線 & 正斜線都支援
// 優先使用 Obsidian 路徑，不存在時 fallback 到專案內的 content/blog/
const RAW_PATH = process.env.OBSIDIAN_BLOG_PATH || "";
const OBSIDIAN_DIR = RAW_PATH.replace(/\\/g, "/");
const LOCAL_DIR = path.join(process.cwd(), "content", "blog");
const BLOG_DIR = (OBSIDIAN_DIR && fs.existsSync(OBSIDIAN_DIR)) ? OBSIDIAN_DIR : LOCAL_DIR;

// ── 本機草稿預覽（BLOG_PREVIEW=1 才開）──────────────────
// 只在自己電腦看：另外讀 vault 草稿資料夾裡 layout: answer 的草稿，頁面會掛「草稿預覽」。
// 正式 build（GitHub Actions、deploy）不設這個變數，草稿不會出現。
// vault 名稱用跳脫碼寫，避免出現在公開 repo 的文字裡；位置可用 ANSWER_DRAFTS_DIR 覆蓋。
const PREVIEW = process.env.BLOG_PREVIEW === "1";
const VAULT = "\u8166\u888B\u74DC\u74DC";
const DRAFTS_DIR = process.env.ANSWER_DRAFTS_DIR
  || path.join(os.homedir(), "Documents", VAULT, "創作", "Blog");

// ── 類型定義 ───────────────────────────────────────────
export interface VideoInfo {
  id: string;
  title: string;
  publicAt: string;               // 台北時間 "YYYY-MM-DD HH:mm"
  status: "public" | "scheduled" | "unknown";
}

export interface Post {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  /** 沒寫摘要、直接拿第一段來用：文章頁就不要再放一次，不然同一段會看到兩遍 */
  excerptFromBody: boolean;
  content: string;
  date: string;
  readTime: number;
  category: string;
  coverColor: string;
  coverImage: string;
  tags: string[];
  featured?: boolean;
  // ── 解答頁（layout: answer）用 ──
  layout?: string;
  publishedDate?: string;         // publish-date（沒有就是 date）
  updated?: string;               // 內容最後更新日
  checked?: string;               // 法規／官方資料最後查核日
  video?: VideoInfo | null;
  preview?: boolean;              // 本機草稿預覽，不會上線
}

// ── Obsidian 圖片名稱 → public 檔名（自動轉換）──────
function toSafeImageName(obsidianName: string): string {
  return obsidianName.replace(/\s+/g, "-").toLowerCase();
}

// ── frontmatter 解析 ──────────────────────────────────
type FM = {
  title?: string;
  date?: string;
  "publish-date"?: string;
  tags?: string[];
  excerpt?: string;
  category?: string;
  featured?: boolean;
  slug?: string;
  layout?: string;
  blog_status?: string;
  status?: string;
  updated?: string;
  checked?: string;
  video_id?: string;
  video_title?: string;
  video_public_at?: string;
  video_status?: string;
};
// 新欄位才去掉 YAML 引號，舊欄位維持原本讀法
const unquote = (v: string) => v.replace(/^(["'])(.*)\1$/, "$2").trim();
const EXTRA_KEYS = ["layout", "blog_status", "status", "updated", "checked",
  "video_id", "video_title", "video_public_at", "video_status"] as const;
function parseFrontmatter(raw: string): { data: FM; content: string } {
  // 移除 BOM
  const cleaned = raw.replace(/^\uFEFF/, "");
  // Windows 換行統一
  const text = cleaned.replace(/\r\n/g, "\n");

  if (!text.startsWith("---")) return { data: {}, content: text };
  const end = text.indexOf("\n---", 3);
  if (end === -1) return { data: {}, content: text };

  const fmStr = text.slice(3, end).trim();
  const content = text.slice(end + 4).trim();
  const data: FM = {};

  const lines = fmStr.split("\n");
  let currentKey = "";
  for (const line of lines) {
    // YAML 列表項（如 tags 底下的 - 寵物）
    if (line.match(/^\s+-\s+/) && currentKey === "tags") {
      if (!data.tags) data.tags = [];
      data.tags.push(line.replace(/^\s+-\s+/, "").trim());
      continue;
    }
    const ci = line.indexOf(":");
    if (ci === -1) continue;
    const key = line.slice(0, ci).trim();
    const val = line.slice(ci + 1).trim();
    currentKey = key;
    if (key === "tags" && val) {
      // 行內格式 [寵物, 貓咪]
      data.tags = val.replace(/^\[/, "").replace(/\]$/, "")
        .split(",").map((v) => v.trim()).filter(Boolean);
    } else if (key === "title") data.title = val;
    else if (key === "date") data.date = val;
    else if (key === "publish-date") data["publish-date"] = val;
    else if (key === "excerpt") data.excerpt = val;
    else if (key === "category") data.category = val;
    else if (key === "featured") data.featured = val === "true";
    else if (key === "slug") data.slug = val;
    else if ((EXTRA_KEYS as readonly string[]).includes(key)) data[key as (typeof EXTRA_KEYS)[number]] = unquote(val);
  }
  return { data, content };
}

// Content between these markers remains visible in Obsidian but is private on the blog.
function removePrivateBlocks(content: string): string {
  return content
    .replace(/<!--\s*blog-private-start\s*-->[\s\S]*?<!--\s*blog-private-end\s*-->/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ── 將 Obsidian 圖片語法轉成 HTML img 標籤 ──────────
// 支援 ![[image.png]]、![[image.png|273]]、![alt](url) 三種格式
function convertImageEmbeds(content: string): string {
  return content
    // Obsidian ![[image.ext]] or ![[image.ext|size]]
    .replace(
      /!?\[\[([^\]|]+\.(png|jpg|jpeg|webp|gif))(?:\|[^\]]+)?\]\]/gi,
      (_, filename) => `\n\n<img src="/images/${toSafeImageName(filename)}" alt="${filename}" />\n\n`
    )
    // Standard Markdown ![alt](url) — strip Obsidian size hash (#400x300 etc.)
    .replace(
      /!\[([^\]]*)\]\(([^)\s]+)\)/g,
      (_, alt, url) => {
        const cleanUrl = url.replace(/#[^)]*$/, "");
        return `\n\n<img src="${cleanUrl}" alt="${alt}" />\n\n`;
      }
    )
    .replace(/\n{3,}/g, "\n\n");
}

// ── 從 processedContent 取第一張圖片 URL ─────────────
function extractCoverImage(content: string): string {
  const m = content.match(/<img\s+src="([^"]+)"/i);
  return m ? m[1] : "";
}

// ── 清除摘要中的 ** 符號和 HTML 標籤 ────────────────
function cleanExcerpt(text: string): string {
  return text.replace(/\*\*/g, "").replace(/<[^>]+>/g, "").trim();
}

// ── slug 產生（純 ASCII，避免 Turbopack bug）─────────
function simpleHash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h) + s.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h).toString(36);
}
function toSlug(title: string, filename: string): string {
  const a = title.toLowerCase().replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-")
    .replace(/^-|-$/g, "").substring(0, 60);
  if (a) return a;
  const b = filename.replace(/\.md$/i, "").toLowerCase()
    .replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (b) return b;
  return "post-" + simpleHash(title);
}

// ── 從內容取標題 ─────────────────────────────────────
function extractTitle(content: string, filename: string): string {
  const m = content.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : filename.replace(/\.md$/i, "");
}

// ── 從內容取摘要 ─────────────────────────────────────
function extractExcerpt(content: string): string {
  for (const line of content.split("\n")) {
    const t = line.trim();
    // 跳過標題、圖片、分隔線、HTML 標籤
    if (t && !t.startsWith("#") && !t.startsWith("!") && !t.startsWith("---") && !t.startsWith("<img") && !t.startsWith("<")) {
      const clean = cleanExcerpt(t);
      if (clean) return clean.length > 120 ? clean.substring(0, 120) + "…" : clean;
    }
  }
  return "";
}

// ── 從檔名取日期 ─────────────────────────────────────
function extractDate(filename: string, filePath: string): string {
  const m = filename.match(/(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  try { return fs.statSync(filePath).mtime.toISOString().split("T")[0]; }
  catch { return new Date().toISOString().split("T")[0]; }
}

// ── 閱讀時間 ─────────────────────────────────────────
function calcReadTime(text: string): number {
  return Math.max(1, Math.ceil(text.replace(/\s+/g, "").length / 400));
}

// ── 封面顏色（Botanical 配色）─────────────────────────
const COVER: Record<string, string> = {
  設計: "bg-[#8C9A84]/15",  旅行: "bg-[#DCCFC2]/30",  生活: "bg-[#C27B66]/10",
  美食: "bg-[#C27B66]/15",  閱讀: "bg-[#DCCFC2]/40",  攝影: "bg-[#8C9A84]/10",
  寵物: "bg-[#DCCFC2]/30",  健康: "bg-[#8C9A84]/15",  AI: "bg-[#8C9A84]/15",
  科技: "bg-[#8C9A84]/15",
};
const FALLBACK = ["bg-[#DCCFC2]/30", "bg-[#8C9A84]/15", "bg-[#C27B66]/10"];
function coverColor(tags: string[], i: number): string {
  for (const t of tags) { if (COVER[t]) return COVER[t]; }
  return FALLBACK[i % FALLBACK.length];
}

// ── 分類：frontmatter 有 category 就用，否則依 tags 判斷 ──
// 「生活解答」只有在真的有文章時才出現在分類列（見檔案最後的 categories）
const BASE_CATEGORIES = ["全部", "AI 觀察", "工具與工作流", "閱讀"];
// 「其他」也一樣：真的有文章掉進去才出現，免得那篇在分類列裡點不到
const OPTIONAL_CATEGORIES = ["生活解答", "其他"];
const READING_TAGS = ["閱讀", "閱讀心得", "書評", "臺灣文學"];
const TOOL_TAGS = ["教學", "kindle", "koreader", "obsidian", "第二大腦", "grok bot", "claude", "ai工具", "本地端部署", "comfyui"];
const AI_TAGS = ["ai", "創業", "職涯", "自我成長", "一人公司"];
function categoryFromTags(tags: string[]): string {
  const lower = tags.map((t) => t.toLowerCase());
  const has = (list: string[]) => lower.some((t) => list.includes(t));
  if (has(READING_TAGS)) return "閱讀";
  if (has(TOOL_TAGS)) return "工具與工作流";
  if (has(AI_TAGS)) return "AI 觀察";
  return "其他";
}

// ── 草稿判斷：和 deploy／sync 腳本同一套（status 或 blog_status 為 draft）──
function isDraft(fm: FM): boolean {
  return [fm.blog_status, fm.status].some((v) => /^draft\s*(#.*)?$/i.test(v || ""));
}

function videoFrom(fm: FM): VideoInfo | null {
  const id = (fm.video_id || "").trim();
  if (!/^[\w-]{11}$/.test(id)) return null;
  const status = fm.video_status === "public" || fm.video_status === "scheduled" ? fm.video_status : "unknown";
  return { id, title: fm.video_title || "", publicAt: fm.video_public_at || "", status };
}

function readPost(fp: string, fn: string, i: number, preview: boolean): Post | null {
  const raw = fs.readFileSync(fp, "utf-8");
  const { data: fm, content: rawContent } = parseFrontmatter(raw);
  // 安全網：草稿就算被放進正式資料夾也不上線（本機預覽另外讀）
  if (!preview && isDraft(fm)) {
    console.log("[Obsidian] 略過草稿:", fn);
    return null;
  }
  const content = removePrivateBlocks(rawContent);
  const title = fm.title || extractTitle(content, fn);
  const processedContent = convertImageEmbeds(content);
  const excerpt = fm.excerpt
    ? cleanExcerpt(fm.excerpt)
    : extractExcerpt(processedContent);
  const rawDate = fm.date || extractDate(fn, fp);
  // 顯示用日期：優先用 publish-date，沒有就用 date
  const displayDate = fm["publish-date"] || rawDate;
  const tags = fm.tags || [];
  const category = fm.category || categoryFromTags(tags);
  return {
    id: fn.replace(/\.md$/i, ""),
    // frontmatter 有 slug（英文網址）就用，否則從標題／檔名產生
    slug: (fm.slug && toSlug(fm.slug, "")) || toSlug(title, fn),
    title,
    excerpt,
    excerptFromBody: !fm.excerpt,
    content: processedContent,
    date: displayDate,
    readTime: calcReadTime(processedContent),
    category,
    coverColor: coverColor(tags, i),
    coverImage: extractCoverImage(processedContent),
    tags,
    featured: fm.featured === true,
    layout: fm.layout,
    publishedDate: displayDate,
    updated: fm.updated || undefined,
    checked: fm.checked || undefined,
    video: videoFrom(fm),
    preview,
  };
}

// 本機預覽：vault 草稿資料夾裡 layout: answer 而且還是 draft 的檔案
function previewDraftSources(): { fp: string; fn: string; preview: boolean }[] {
  if (!fs.existsSync(DRAFTS_DIR)) {
    console.warn("[Preview] 找不到草稿資料夾:", DRAFTS_DIR);
    return [];
  }
  const found = fs.readdirSync(DRAFTS_DIR)
    .filter((fn) => fn.toLowerCase().endsWith(".md"))
    .map((fn) => ({ fp: path.join(DRAFTS_DIR, fn), fn, preview: true }))
    .filter(({ fp }) => {
      const { data } = parseFrontmatter(fs.readFileSync(fp, "utf-8"));
      return data.layout === "answer" && isDraft(data);
    });
  console.log("[Preview] 草稿預覽", found.length, "篇:", found.map((f) => f.fn));
  return found;
}

// ─────────────────────────────────────────────────────
// 主要函式
// ─────────────────────────────────────────────────────
export function getPosts(): Post[] {
  try {
    console.log("[Obsidian] PATH =", BLOG_DIR);

    if (!fs.existsSync(BLOG_DIR)) {
      console.warn("[Obsidian] ❌ 資料夾不存在:", BLOG_DIR);
      const parent = path.dirname(BLOG_DIR);
      if (fs.existsSync(parent)) {
        console.log("[Obsidian] 上層有:", fs.readdirSync(parent));
      } else {
        console.log("[Obsidian] 上層也不存在:", parent);
      }
      return [];
    }

    const all = fs.readdirSync(BLOG_DIR);
    const files = all.filter((f) => f.toLowerCase().endsWith(".md"));
    console.log("[Obsidian] ✅", files.length, "篇 .md，全部檔案:", all);

    const sources = files.map((fn) => ({ fp: path.join(BLOG_DIR, fn), fn, preview: false }));
    if (PREVIEW) sources.push(...previewDraftSources());

    const posts = sources
      .map((src, i) => readPost(src.fp, src.fn, i, src.preview))
      .filter((p): p is Post => p !== null)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    // slug 重複時，日期較舊的保留原 slug（舊網址不變），較新的加 -2、-3…
    const dedupe = [...posts].reverse();
    const used = new Set<string>();
    for (const p of dedupe) {
      let slug = p.slug, n = 2;
      while (used.has(slug)) slug = `${p.slug}-${n++}`;
      used.add(slug);
      p.slug = slug;
    }
    return posts;
  } catch (err) {
    console.error("[Obsidian] getPosts error:", err);
    return [];
  }
}

export function getPostBySlug(slug: string): Post | null {
  return getPosts().find((p) => p.slug === slug) ?? null;
}

export function getAllSlugs(): string[] {
  return getPosts().map((p) => p.slug);
}


// ── 列表卡片 ─────────────────────────────────────────
/** 列表只需要這些；整篇內文不要跟著送到讀者的手機 */
export interface PostCardData {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  category: string;
  tags: string[];
  readTime: number;
  image: string;
}

export const toCard = (p: Post): PostCardData => ({
  slug: p.slug, title: p.title, excerpt: p.excerpt, date: p.date, category: p.category,
  tags: p.tags, readTime: p.readTime, image: p.coverImage && thumb(p.coverImage),
});

/** 看完這篇，接著看哪幾篇：標籤越像越前面（很多篇都有的標籤比較不算數），同分的先放新的 */
export function relatedPosts(post: Post, all: Post[] = getPosts(), count = 3): Post[] {
  const used = new Map<string, number>();
  for (const p of all) for (const t of new Set(p.tags.map(tagSlug))) used.set(t, (used.get(t) ?? 0) + 1);
  const mine = new Set(post.tags.map(tagSlug));
  const score = (p: Post) =>
    [...new Set(p.tags.map(tagSlug))].reduce((sum, t) => sum + (mine.has(t) ? 1 / used.get(t)! : 0), 0) + (p.category === post.category ? 0.3 : 0);
  return all.filter((p) => p.slug !== post.slug)
    .map((p) => ({ p, s: score(p) }))
    .sort((a, b) => b.s - a.s || (a.p.date < b.p.date ? 1 : -1))
    .slice(0, count).map(({ p }) => p);
}

/** 跟某個工具最有關的一篇（看工具清單的 topics），沒有就不推薦 */
export function relatedToTool(topics: string[] = [], all: Post[] = getPosts()): Post | null {
  const want = new Set(topics.map(tagSlug));
  const hits = (p: Post) => p.tags.filter((t) => want.has(tagSlug(t))).length;
  const best = [...all].sort((a, b) => hits(b) - hits(a) || (a.date < b.date ? 1 : -1))[0];
  return best && hits(best) ? best : null;
}

// ── 標籤 ─────────────────────────────────────────────
// 大小寫不同視為同一個標籤；網址用 ASCII（中文用雜湊），避免靜態匯出的路徑問題
export function tagSlug(tag: string): string {
  const t = tag.trim().toLowerCase();
  return /^[a-z0-9 -]+$/.test(t) ? t.replace(/\s+/g, "-") : "t-" + simpleHash(t);
}

export interface Tag {
  slug: string;
  name: string;
  posts: Post[];
}

export function getTags(posts: Post[] = getPosts()): Tag[] {
  const map = new Map<string, Tag>();
  for (const p of posts) {
    for (const name of p.tags) {
      const slug = tagSlug(name);
      const tag = map.get(slug) ?? { slug, name, posts: [] };
      if (!tag.posts.includes(p)) tag.posts.push(p);
      map.set(slug, tag);
    }
  }
  return [...map.values()].sort((a, b) => b.posts.length - a.posts.length || a.name.localeCompare(b.name, "zh-Hant"));
}

// ── 分類列 ───────────────────────────────────────────
// 固定分類＋有文章才出現的分類（例如「生活解答」第一篇上線前不會出現空分類）
export const categories: string[] = (() => {
  const used = new Set(getPosts().map((p) => p.category));
  return [...BASE_CATEGORIES, ...OPTIONAL_CATEGORIES.filter((c) => used.has(c))];
})();
