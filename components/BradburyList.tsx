"use client";

import Link from "next/link";
import { useState } from "react";

export interface BradburyItem {
  date: string;
  day: number;
  title: string;
  works: string;
  summary: string;
  tags: string[];
}

export default function BradburyList({ items }: { items: BradburyItem[] }) {
  const [tag, setTag] = useState("");
  const tags = [...new Set(items.flatMap((i) => i.tags))];

  // 沒選標籤：最新一篇做成卡片，其餘列清單；有選標籤：符合的全部列清單
  const latest = tag ? null : items[0];
  const rest = tag ? items.filter((i) => i.tags.includes(tag)) : items.slice(1);

  return (
    <>
      {latest && (
        <section className="mb-12">
          <h2 className="font-heading text-xl font-bold text-[#2D3A31] mb-4">最新一篇</h2>
          <Link
            href={`/bradbury/${latest.date}`}
            className="group block bg-white rounded-3xl p-6 sm:p-8 shadow-soft-sm card-botanical"
          >
            <p className="text-xs text-[#8C9A84] mb-2">
              第 {latest.day} 天・{latest.date.replace(/-/g, "/")}
            </p>
            <h3 className="font-heading text-2xl font-bold text-[#2D3A31] break-words group-hover:text-[#C27B66] transition-colors duration-300">
              {latest.title}
            </h3>
            <p className="mt-3 text-sm text-[#2D3A31]/60 break-words">{latest.works}</p>
            {latest.summary && (
              <p className="mt-3 text-[#2D3A31]/70 line-clamp-3 break-words">{latest.summary}</p>
            )}
          </Link>
        </section>
      )}

      <section className="mb-12">
        <h2 className="font-heading text-xl font-bold text-[#2D3A31] pb-3 border-b border-[#8C9A84]/30">
          {tag ? `#${tag}` : "更早的紀錄"}
        </h2>
        {rest.length ? (
          <ul className="divide-y divide-[#8C9A84]/15">
            {rest.map((i) => (
              <li key={i.date}>
                <Link href={`/bradbury/${i.date}`} className="group flex flex-col sm:flex-row sm:gap-5 py-4">
                  <span className="shrink-0 text-xs sm:text-sm text-[#8C9A84] sm:w-44">
                    第 {i.day} 天・{i.date.replace(/-/g, "/")}
                  </span>
                  <span className="min-w-0 break-words font-semibold text-[#2D3A31] group-hover:text-[#C27B66]">
                    {i.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-sm text-[#2D3A31]/50">還沒有更早的紀錄。</p>
        )}
      </section>

      <section>
        <h2 className="font-heading text-xl font-bold text-[#2D3A31] mb-4">標籤</h2>
        {tags.length ? (
          <div className="flex flex-wrap gap-2">
            {["", ...tags].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tag === t}
                onClick={() => setTag(t)}
                className={`max-w-full break-all px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors duration-300 ${
                  tag === t ? "bg-[#2D3A31] text-[#F9F8F4]" : "bg-[#8C9A84]/10 text-[#2D3A31]/70 hover:bg-[#8C9A84]/20"
                }`}
              >
                {t ? `#${t}` : "全部"}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#2D3A31]/50">還沒有標籤。</p>
        )}
      </section>
    </>
  );
}
