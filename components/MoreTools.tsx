"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import ToolCard from "@/components/ToolCard";
import { TOOLS, TOOLS_PATH, moreTools, toolAt } from "@/lib/tools";

export interface ToolRead { href: string; title: string }

/** 每個工具頁最下面的「再逛逛」。掛在全站版型上，工具加進清單就會自己出現，工具頁不用改 */
export default function MoreTools({ reads }: { reads: Record<string, ToolRead> }) {
  const tool = toolAt(usePathname());
  if (!tool) return null;
  const more = moreTools(tool.href);
  const read = reads[tool.href];
  if (!more.length && !read) return null;

  return (
    <aside aria-label="其他免費工具" className="no-print border-t border-[#8C9A84]/25 bg-[#F3F1EA] print:hidden">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 lg:py-12">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="font-heading text-[1.375rem] font-bold text-[#2D3A31]">再逛逛</h2>
          <Link href={TOOLS_PATH} className="inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-link">
            全部 {TOOLS.length} 個工具 <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {more.map((t) => <li key={t.href} className="flex"><ToolCard tool={t} row /></li>)}
        </ul>
        {read && (
          <p className="mt-5 text-base leading-[1.8] text-text">
            想多看一點：<Link href={read.href} className="font-medium text-link underline underline-offset-4">{read.title}</Link>
          </p>
        )}
      </div>
    </aside>
  );
}
