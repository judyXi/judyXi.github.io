"use client";

import { useEffect, useRef } from "react";
import Toc from "@/components/Toc";
import type { Heading } from "@/components/MarkdownContent";

// 文章開頭的目錄：桌機預設展開，手機預設收合（不然一打開整頁都是目錄）
export default function TocBox({ headings }: { headings: Heading[] }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.open = window.matchMedia("(min-width: 640px)").matches;
  }, []);

  return (
    <details ref={ref} className="mb-10 rounded-2xl border border-[#8C9A84]/35 bg-[#FFFEF9] px-3 py-3 sm:px-5">
      <summary className="cursor-pointer px-2 font-heading text-lg font-bold text-[#2D3A31]">
        文章目錄（{headings.length} 段）
      </summary>
      <div className="mt-2">
        <Toc headings={headings} />
      </div>
    </details>
  );
}
