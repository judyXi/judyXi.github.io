import type { Metadata } from "next";
import "./globals.css";
import BackButtonFix from "@/components/BackButtonFix";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MoreTools, { type ToolRead } from "@/components/MoreTools";
import { SITE_URL } from "@/lib/answer";
import { getPosts, relatedToTool } from "@/lib/posts";
import { FEED, SHARE_IMAGE } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

const FONT_CSS =
  "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,500;1,600;1,700&family=Source+Sans+3:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,500&family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@400;600;700&display=swap";
// 字型樣式表有 200KB，直接用 link 會擋住整頁，慢網路要多等好幾秒。
// 改由這一小段放進去：文字先用系統字型出現，字型好了再換（寬度對齊的替身字型在 globals.css）。
// 先標成「列印用」，載好才換成全部：iPhone 的瀏覽器會等樣式表，Google 一直不回應時整頁空白，列印用的就不等。
const LOAD_FONTS = `{const l=document.createElement("link");l.rel="stylesheet";l.media="print";l.onload=()=>{l.media="all"};l.href=${JSON.stringify(FONT_CSS)};document.head.appendChild(l)}`;

// 每頁自己有寫就用自己的；沒寫的頁，至少貼到 LINE 還有圖和一句介紹
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE.name,
  description: SITE.description,
  alternates: FEED,
  openGraph: { siteName: SITE.name, type: "website", locale: "zh_TW", images: [SHARE_IMAGE] },
  twitter: { card: "summary_large_image", images: [SHARE_IMAGE] },
};

// 每個工具頁最下面帶一篇有關的文章
const posts = getPosts();
const reads: Record<string, ToolRead> = Object.fromEntries(TOOLS.flatMap((t) => {
  const p = relatedToTool(t.topics, posts);
  return p ? [[t.href, { href: `/blog/${p.slug}`, title: p.title }]] : [];
}));

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-TW" className="h-full" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: LOAD_FONTS }} />
        <noscript>
          <link rel="stylesheet" href={FONT_CSS} />
        </noscript>
      </head>
      <body className="min-h-full flex flex-col bg-[#F9F8F4] font-sans antialiased text-[#2D3A31]">
        <BackButtonFix />
        <Navbar />
        <main className="flex-1">{children}</main>
        <MoreTools reads={reads} />
        <Footer />
        {SITE.analytics.goatcounterCode && (
          <script
            async
            data-goatcounter={`https://${SITE.analytics.goatcounterCode}.goatcounter.com/count`}
            src="https://gc.zgo.at/count.js"
          />
        )}
        {SITE.analytics.cloudflareToken && (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: SITE.analytics.cloudflareToken })}
          />
        )}
      </body>
    </html>
  );
}
