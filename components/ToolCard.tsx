import Link from "next/link";
import EagerImg from "@/components/EagerImg";
import { cardImage, type Tool } from "@/lib/tools";

/** 工具卡片。手機上是一列（左圖右字），電腦上圖在上面 */
export default function ToolCard({ tool, row = false, fresh = false, eager = false, heading: H = "h3" }: { tool: Tool; row?: boolean; fresh?: boolean; eager?: boolean; heading?: "h2" | "h3" }) {
  // 手機那欄 7.75rem（globals.css 的 .tool-item-pic）。電腦最寬 345px，故意寫大一點，瀏覽器才會挑夠大的往下縮，字才清楚
  const sizes = row ? "7.75rem" : "(min-width: 640px) 26rem, 7.75rem";
  const pic = { ...cardImage(tool.image.src), sizes, alt: "", width: 1200, height: 630, decoding: "async" } as const;
  return (
    <Link href={tool.href} className={`post-card tool-item group ${row ? "tool-item-row" : ""}`}>
      <span className="tool-item-pic">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {eager ? <EagerImg {...pic} /> : <img {...pic} alt="" loading="lazy" />}
      </span>
      <span className="tool-item-text">
        <H className="tool-item-name font-heading group-hover:text-link">
          {tool.name}
          {fresh && <span className="tool-item-new">新</span>}
        </H>
        <span className="tool-item-help">{tool.help}</span>
        <span className="tool-item-meta">{tool.size}・{tool.time}</span>
      </span>
    </Link>
  );
}
