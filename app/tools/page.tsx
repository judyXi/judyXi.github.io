import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import JsonLd from "@/components/JsonLd";
import ToolCard from "@/components/ToolCard";
import { pageMeta, toolsJsonLd } from "@/lib/seo";
import { TOOLS, TOOLS_PATH, isNew, toolGroups } from "@/lib/tools";
import { TEMPLATE_LINK } from "../ai-brief/template-link";

const title = "免費工具";
const description = "Judy 做的小工具，打開就能用。不用登入，全部免費。";
const image = {
  url: "https://judyxi.github.io/images/tools/share.png",
  width: 1200,
  height: 630,
  alt: "Judy's Blog 的免費工具，不用登入，打開就能用",
};

const meta = pageMeta({ title, description, path: TOOLS_PATH });
export const metadata: Metadata = {
  ...meta,
  openGraph: { ...meta.openGraph, images: [image] },
  twitter: { ...meta.twitter, images: [image] },
};

export default function ToolsPage() {
  const groups = toolGroups();
  const split = groups.length > 1;
  let shown = 0;

  return (
    <div className="mx-auto max-w-6xl px-5 pb-16 pt-5 sm:px-8 sm:pt-12 lg:pb-20">
      <JsonLd data={toolsJsonLd()} />
      <h1 className="font-heading text-3xl font-bold leading-[1.35] text-[#2D3A31] sm:text-5xl">{title}</h1>
      <p className="mt-1 text-base leading-[1.7] text-text sm:mt-3 sm:text-lg">
        打開就能用，不用登入，全部免費。
      </p>

      {split && (
        <nav aria-label="工具分類" className="mt-4 flex flex-wrap gap-2.5 sm:mt-6">
          {groups.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="chip !px-5 !py-2 !text-[1.0625rem] font-medium">
              {g.title} <small>{g.tools.length}</small>
            </a>
          ))}
        </nav>
      )}

      {groups.map((g) => (
        <section key={g.id} id={g.id} aria-label={g.title || title} className="scroll-mt-20 pt-6 sm:pt-10">
          {split && (
            <div className="mb-3 sm:mb-5">
              <h2 className="font-heading text-[1.625rem] font-bold leading-[1.4] text-[#2D3A31] sm:text-[2rem]">{g.title}</h2>
              <p className="text-base text-muted">{g.note}</p>
            </div>
          )}
          <ul className={`grid gap-3 sm:grid-cols-2 sm:gap-5 lg:gap-6 ${split ? "lg:grid-cols-3" : ""}`}>
            {g.tools.map((t) => (
              <li key={t.href} className="flex">
                <ToolCard tool={t} fresh={isNew(t)} eager={shown++ < 4} heading={split ? "h3" : "h2"} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="mt-12 max-w-[44.5rem] border-t border-[#8C9A84]/30 pt-7 sm:mt-14">
        <h2 className="font-heading text-xl font-bold text-[#2D3A31]">同一句話講到第三次？</h2>
        <p className="mt-2 text-base leading-[1.8] text-text">
          那就該寫成長期規則。《AI 員工交辦範本》裡有 16 條規則檔起手範例，複製後改成你自己的。
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-4">
          <a
            href={TEMPLATE_LINK.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-link underline underline-offset-4"
          >
            看《AI 員工交辦範本》
            <ArrowRight size={16} aria-hidden="true" />
            <span className="sr-only">（開新分頁，到 Portaly 商品頁）</span>
          </a>
          <span className="text-[0.9375rem] text-muted">
            {TEMPLATE_LINK.price}・{TEMPLATE_LINK.format}
          </span>
        </p>
      </section>
    </div>
  );
}
