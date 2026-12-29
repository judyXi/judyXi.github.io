"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import Image from "next/image";
import { TOOLS_PATH, isNavActive } from "@/lib/tools";

const navLinks = [
  { href: "/",       label: "首頁" },
  { href: "/blog",   label: "文章" },
  { href: "/tags",   label: "標籤" },
  ...(process.env.BRADBURY_SHOW ? [{ href: "/bradbury", label: "閱讀挑戰" }] : []),
  { href: TOOLS_PATH, label: "免費工具" },
  { href: "/services", label: "接案服務" },
  { href: "/about",  label: "關於" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // 放不放得下，看「選單有幾個字寬」（@min-[..rem]）而不是螢幕幾 px：手機把字調大兩倍時，選單會自己收起來，不會撐出畫面
  return (
    <header className="@container sticky top-0 z-50 bg-[#F9F8F4]/90 backdrop-blur-md border-b border-[#8C9A84]/20 transition-all duration-500">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-3">

        {/* Logo */}
        <Link href="/" className="flex min-w-0 items-center gap-2.5 group">
          <Image src="/images/blog-avatar-cat-small.webp" alt="" width={40} height={40} className="w-10 h-10 shrink-0 rounded-full object-cover" />
          <span className="font-heading min-w-0 truncate text-xl sm:text-2xl font-bold tracking-tight text-[#2D3A31] group-hover:text-link transition-colors duration-500">
            Judy&apos;s Blog
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden @min-[62rem]:flex items-center gap-1.5">
          {navLinks.map(({ href, label }) => {
            const active = isNavActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                className={`
                  whitespace-nowrap px-3.5 py-1.5 rounded-full text-base font-medium tracking-wide transition-colors duration-200
                  ${active
                    ? "bg-[#2D3A31] text-[#F9F8F4]"
                    : "text-text hover:bg-[#EDE6DD] hover:text-[#2D3A31]"
                  }
                `}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {/* 手機：最常被找的工具放在外面，不用先開選單 */}
        <Link
          href={TOOLS_PATH}
          aria-current={isNavActive(pathname, TOOLS_PATH) ? "page" : undefined}
          className={`ml-auto hidden @min-[21.875rem]:inline-flex @min-[62rem]:!hidden min-h-9 items-center whitespace-nowrap rounded-full px-3.5 text-[0.9375rem] font-medium transition-colors ${
            isNavActive(pathname, TOOLS_PATH) ? "bg-[#2D3A31] text-[#F9F8F4]" : "bg-[#EDE6DD] text-[#2D3A31]"
          }`}
        >
          免費工具
        </Link>
        <button
          className="@min-[62rem]:hidden w-11 h-11 -mr-2 shrink-0 flex items-center justify-center rounded-full text-[#2D3A31] hover:bg-[#8C9A84]/10 transition-colors duration-300"
          onClick={() => setOpen(!open)}
          aria-label={open ? "關閉選單" : "打開選單"}
          aria-expanded={open}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Mobile Menu */}
      {open && (
        <div className="@min-[62rem]:hidden bg-[#F9F8F4] border-t border-[#8C9A84]/20 animate-fade-in">
          {navLinks.map(({ href, label }) => {
            const active = isNavActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className={`block px-6 py-4 text-lg font-medium tracking-wide border-b border-[#8C9A84]/10 transition-colors duration-300
                  ${active ? "text-link bg-[#DCCFC2]/20" : "text-text hover:text-[#2D3A31] hover:bg-[#DCCFC2]/10"}
                `}
              >
                {label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
