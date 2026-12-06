import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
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
    <html lang="zh-TW" className="h-full">
      <body className="min-h-full flex flex-col bg-[#F9F8F4] font-sans antialiased text-[#2D3A31]">
        <Navbar />
        <main className="flex-1">{children}</main>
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
