import Link from "next/link";
import type { Tool } from "@/lib/tools";

/** 工具卡片。手機上是一列（左圖右字），電腦上圖在上面 */
export default function ToolCard({ tool, row = false, fresh = false, eager = false, heading: H = "h3" }: { tool: Tool; row?: boolean; fresh?: boolean; eager?: boolean; heading?: "h2" | "h3" }) {
  return (
    <Link href={tool.href} className={`post-card tool-item group ${row ? "tool-item-row" : ""}`}>
      <span className="tool-item-pic">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tool.image.src} alt="" width={1200} height={630} loading={eager ? "eager" : "lazy"} decoding="async" />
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
