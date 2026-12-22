import Image from "next/image";
import Link from "next/link";
import { TOOLS_PATH } from "@/lib/tools";

export const metadata = { title: "找不到這一頁 — Judy's Blog" };

export default function NotFound() {
  const link = "inline-flex min-h-12 items-center rounded-full px-6 text-base font-medium transition-colors";
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-5 py-16 text-center">
      <Image src="/images/blog-avatar-cat.webp" alt="" width={160} height={160} className="h-40 w-40 rounded-full object-cover" />
      <h1 className="mt-6 font-heading text-3xl font-bold leading-[1.4] text-[#2D3A31]">找不到這一頁</h1>
      <p className="mt-2 text-lg leading-[1.8] text-text">網址可能少了幾個字。從這裡繼續逛吧。</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className={`${link} bg-[#2D3A31] text-[#F9F8F4] hover:bg-[#9E4F39]`}>回首頁</Link>
        <Link href={TOOLS_PATH} className={`${link} border border-[#2D3A31]/25 text-[#2D3A31] hover:text-link`}>逛免費工具</Link>
        <Link href="/blog" className={`${link} border border-[#2D3A31]/25 text-[#2D3A31] hover:text-link`}>看文章</Link>
      </div>
    </div>
  );
}
