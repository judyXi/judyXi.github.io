import Toc from "@/components/Toc";
import type { Heading } from "@/components/MarkdownContent";

/** 文章開頭的目錄。先收著，讓第一段早一點出現；電腦右邊另外有跟著捲的目錄 */
export default function TocBox({ headings }: { headings: Heading[] }) {
  return (
    <details className="mb-8 rounded-2xl border border-[#8C9A84]/35 bg-[#FFFEF9] px-3 py-3 sm:px-5">
      <summary className="cursor-pointer px-2 font-heading text-lg font-bold text-[#2D3A31]">
        文章目錄（{headings.length} 段）
      </summary>
      <div className="mt-2">
        <Toc headings={headings} />
      </div>
    </details>
  );
}
