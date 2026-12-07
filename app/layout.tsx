import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PreviewSwitch from "@/components/PreviewSwitch";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Judy's Blog — 用文字記錄每個瞬間",
  description: "閱讀心得、AI 與自動化工作流筆記的個人部落格",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-TW" className="h-full" data-scroll-behavior="smooth">
      <head>
        {/* 寫在 CSS 的 @import 會在 build 時被丟掉，字型要用 link 載入 */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,500;1,600;1,700&family=Source+Sans+3:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,500&family=Noto+Sans+TC:wght@400;500;700&family=Source+Serif+4:wght@400;600;700&family=Noto+Serif+TC:wght@400;600;700&display=swap" precedence="default" />
      </head>
      <body className="min-h-full flex flex-col bg-[#F9F8F4] font-sans antialiased text-[#2D3A31]">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
        {process.env.NEXT_PUBLIC_DESIGN_SWITCH === "1" && <PreviewSwitch />}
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
