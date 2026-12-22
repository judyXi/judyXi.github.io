import React from "react";
import EagerImg from "@/components/EagerImg";
import { articleImage } from "@/lib/images";

/** 站內連結留在同一個分頁；外面的才開新分頁 */
const isOwn = (href: string) => /^(\/(?!\/)|#|https:\/\/judyxi\.github\.io(\/|$))/.test(href);
/** 貼圖時自動取的檔名不是圖片說明，不要唸給讀者聽 */
const altText = (alt: string) => (/^Pasted image|\.(png|jpe?g|webp|gif)(\||$)/i.test(alt) ? "" : alt);

function inline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|==[^=]+==|~~[^~]+~~|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("==") && part.endsWith("==")) return <mark key={i}>{part.slice(2, -2)}</mark>;
    if (part.startsWith("~~") && part.endsWith("~~")) return <del key={i}>{part.slice(2, -2)}</del>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) return <a key={i} href={link[2]} {...(!isOwn(link[2]) && { target: "_blank", rel: "noreferrer" })}>{link[1]}</a>;
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function cells(line: string) {
  return line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
}

export interface Heading {
  id: string;
  level: number;
  text: string;
}

// 與下面的渲染用同一套順序編號（h-1、h-2…），略過程式碼區塊
export function getHeadings(content: string): Heading[] {
  const found: Heading[] = [];
  let fenced = false;
  for (const line of content.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("```")) { fenced = !fenced; continue; }
    const m = !fenced && line.match(/^(#{2,6})\s+(.+)$/);
    if (m) {
      const text = m[2].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*|==|~~|`/g, "");
      found.push({ id: `h-${found.length + 1}`, level: m[1].length, text });
    }
  }
  return found;
}

export default function MarkdownContent({ content }: { content: string }) {
  let imageCount = 0;
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let headingCount = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const image = line.trim().match(/^<img src="([^"]+)" alt="([^"]*)" \/>$/);
    if (image) {
      // 第一張多半在第一個畫面裡，馬上載；後面的捲到附近才載
      const first = imageCount++ === 0;
      const pic = { ...articleImage(image[1]), sizes: "(max-width: 760px) 100vw, 648px", alt: altText(image[2]), decoding: "async" } as const;
      // eslint-disable-next-line @next/next/no-img-element
      blocks.push(<figure key={i} className="obsidian-image">{first ? <EagerImg {...pic} fetchPriority="high" /> : <img {...pic} alt={pic.alt} loading="lazy" />}</figure>);
      i++; continue;
    }

    const fence = line.match(/^```(.*)$/);
    if (fence) {
      const language = fence[1].trim();
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push(<pre key={i} data-language={language || undefined}><code>{code.join("\n")}</code></pre>);
      continue;
    }

    if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quote.push(lines[i++].replace(/^>\s?/, ""));
      const callout = quote[0]?.match(/^\[!([^\]]+)\]\s*(.*)$/i);
      blocks.push(callout ? (
        <aside key={i} className={`obsidian-callout callout-${callout[1].toLowerCase()}`}>
          {/* 解答頁的「先講答案」不加閃電圖示 */}
          <div className="callout-title">{callout[1].toLowerCase() === "answer" ? "" : "⚡ "}{callout[2] || callout[1]}</div>
          {quote.slice(1).length > 0 && <p>{inline(quote.slice(1).join("\n"))}</p>}
        </aside>
      ) : <blockquote key={i}>{quote.map((q, n) => <p key={n}>{inline(q)}</p>)}</blockquote>);
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const header = cells(line); i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(cells(lines[i++]));
      blocks.push(<div key={i} className="table-wrap"><table><thead><tr>{header.map((c, n) => <th key={n}>{inline(c)}</th>)}</tr></thead><tbody>{rows.map((row, r) => <tr key={r}>{row.map((c, n) => <td key={n}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      if (level > 1) blocks.push(React.createElement(`h${level}`, { key: i, id: `h-${++headingCount}` }, inline(heading[2])));
      i++; continue;
    }

    if (/^[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i])) items.push(lines[i++].replace(/^[-*+]\s+/, ""));
      blocks.push(<ul key={i}>{items.map((item, n) => <li key={n}>{inline(item)}</li>)}</ul>);
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\d+\.\s+/, ""));
      blocks.push(<ol key={i}>{items.map((item, n) => <li key={n}>{inline(item)}</li>)}</ol>);
      continue;
    }

    if (line.trim() === "---") { blocks.push(<hr key={i++} />); continue; }

    const paragraph = [line.trim()]; i++;
    while (i < lines.length && lines[i].trim() && !/^(#{1,6})\s|^```|^>|^[-*+]\s+|^\d+\.\s+|^<img /.test(lines[i])) paragraph.push(lines[i++].trim());
    blocks.push(<p key={i}>{inline(paragraph.join("\n"))}</p>);
  }
  return <div className="obsidian-content">{blocks}</div>;
}
