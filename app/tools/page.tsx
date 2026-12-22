import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TOOLS } from "@/lib/tools";
import { TEMPLATE_LINK } from "../ai-brief/template-link";

const title = "免費工具";
const description = "Judy 做的小工具，打開就能用。不用登入，全部免費。";
const image = {
  url: "https://judyxi.github.io/images/tools/share.png",
  width: 1200,
  height: 630,
  alt: "Judy's Blog 的免費工具，不用登入，打開就能用",
};

export const metadata: Metadata = {
  title: `${title} — Judy's Blog`,
  description,
  openGraph: { title, description, url: "https://judyxi.github.io/tools", type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function ToolsPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 pb-16 pt-5 sm:px-8 sm:pt-12 lg:pb-20">
      <h1 className="font-heading text-3xl font-bold leading-[1.35] text-[#2D3A31] sm:text-5xl">{title}</h1>
      <p className="mt-1 text-base leading-[1.7] text-text sm:mt-3 sm:text-lg">
        打開就能用，不用登入，全部免費。
      </p>

      <ul className="mt-4 grid gap-4 sm:mt-9 md:grid-cols-2 lg:gap-8">
        {TOOLS.map((t) => (
          <li key={t.href} className="flex">
            <Link
              href={t.href}
              className="post-card group flex w-full flex-col overflow-hidden rounded-3xl bg-white shadow-soft-sm"
            >
              <Image
                src={t.image.src}
                alt={t.image.alt}
                width={1200}
                height={630}
                priority
                className="aspect-[2/1] w-full object-cover sm:aspect-[1200/630]"
              />
              <span className="flex flex-1 flex-col px-5 pb-4 pt-3 sm:px-7 sm:pb-7 sm:pt-5">
                <h2 className="font-heading text-xl font-bold leading-normal text-[#2D3A31] sm:text-2xl">{t.name}</h2>
                <span className="mt-0.5 text-balance text-base leading-[1.7] text-text sm:mt-1.5 sm:text-[1.0625rem]">{t.help}</span>
                <span className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-3 sm:pt-5">
                  <span className="text-[0.9375rem] text-muted">
                    {t.size}・{t.time}
                  </span>
                  <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#2D3A31] px-6 text-base font-medium text-[#F9F8F4] transition-colors group-hover:bg-[#9E4F39]">
                    {t.cta} <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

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
