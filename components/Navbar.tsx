"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import Image from "next/image";

const navLinks = [
  { href: "/",       label: "首頁" },
  { href: "/blog",   label: "文章" },
  { href: "/tags",   label: "標籤" },
  { href: "/bradbury", label: "閱讀挑戰" },
  { href: "/ai-brief", label: "免費工具" },
  { href: "/services", label: "接案服務" },
  { href: "/about",  label: "關於" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 bg-[#F9F8F4]/90 backdrop-blur-md border-b border-[#8C9A84]/20 transition-all duration-500">
      <div className="max-w-6xl mx-auto px-6 sm:px-8 h-16 flex items-center justify-between gap-4">

        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          <Image src="/images/blog-avatar-cat-small.webp" alt="" width={40} height={40} className="w-10 h-10 rounded-full object-cover" />
          <span className="font-heading text-2xl font-bold tracking-tight text-[#2D3A31] group-hover:text-link transition-colors duration-500">
            Judy&apos;s Blog
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1.5">
          {navLinks.map(({ href, label }) => {
            const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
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

        {/* Mobile Hamburger */}
        <button
          className="lg:hidden w-10 h-10 flex items-center justify-center rounded-full text-[#2D3A31] hover:bg-[#8C9A84]/10 transition-colors duration-300"
          onClick={() => setOpen(!open)}
          aria-label="開關選單"
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Mobile Menu */}
      {open && (
        <div className="lg:hidden bg-[#F9F8F4] border-t border-[#8C9A84]/20 animate-fade-in">
          {navLinks.map(({ href, label }) => {
            const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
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
