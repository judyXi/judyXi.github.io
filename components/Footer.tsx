import Link from "next/link";
import { SITE } from "@/lib/site";
import { TOOLS_PATH } from "@/lib/tools";

export default function Footer() {
  return (
    <footer className="bg-[#2D3A31] text-[#F9F8F4]">
      {/* Main Footer */}
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-9 md:gap-12">

          {/* Brand */}
          <div className="md:col-span-1">
            <span className="font-heading text-2xl font-bold tracking-tight block mb-4">
              Judy&apos;s Blog
            </span>
            <p className="text-[#F9F8F4]/80 leading-loose text-base mb-6">
              一個人帶一群 AI 做事，邊做邊記。有免費小工具、AI 實測，也有讀書筆記。
            </p>
            {/* Social */}
            <div className="flex gap-3">
              {[
                { label: "IG", href: SITE.social.instagram, name: "Instagram" },
                { label: "X", href: SITE.social.x, name: "X" },
                { label: "YT", href: SITE.social.youtube, name: "YouTube 蠻尼也讀" },
                { label: "RSS", href: "/feed.xml", name: "RSS 訂閱：用閱讀器收新文章" },
              ].map(({ label, href, name }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={name}
                  className="w-11 h-11 flex items-center justify-center rounded-full border border-[#F9F8F4]/20 text-xs font-medium text-[#F9F8F4]/80 hover:bg-[#C27B66] hover:border-[#C27B66] hover:text-[#F9F8F4] transition-all duration-300"
                >
                  {label}
                </a>
              ))}
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-sm uppercase tracking-[0.2em] text-[#B6C2AE] mb-5 font-medium">
              導覽
            </h3>
            <ul className="grid grid-cols-2 gap-y-2 md:block md:space-y-2">
              {[
                { label: "首頁", href: "/" },
                { label: "所有文章", href: "/blog" },
                { label: "標籤", href: "/tags" },
                ...(process.env.BRADBURY_SHOW ? [{ label: "閱讀挑戰", href: "/bradbury" }] : []),
                { label: "免費工具", href: TOOLS_PATH },
                { label: "接案服務", href: "/services" },
                { label: "關於", href: "/about" },
                { label: "聯絡", href: "/about#contact" },
              ].map(({ label, href }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="text-base text-[#F9F8F4]/80 hover:text-[#C27B66] transition-colors duration-300"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-sm uppercase tracking-[0.2em] text-[#B6C2AE] mb-5 font-medium">
              聯絡
            </h3>
            <p className="text-base text-[#F9F8F4]/80 mb-4 leading-relaxed">
              合作、交流或想聊聊，歡迎來信。
            </p>
            <a
              href={`mailto:${SITE.email}`}
              className="text-base text-[#F9F8F4]/90 hover:text-[#C27B66] transition-colors duration-300 break-all"
            >
              {SITE.email}
            </a>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-[#F9F8F4]/10">
        <div className="max-w-6xl mx-auto px-6 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-[#F9F8F4]/70 text-sm">
            &copy; 2026 Judy. All rights reserved.
          </p>
          <p className="text-[#F9F8F4]/60 text-sm italic font-heading">
            Cultivated with care
          </p>
        </div>
      </div>
    </footer>
  );
}
