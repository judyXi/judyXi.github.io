"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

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
  // 支援從單日頁的標籤帶 /bradbury?tag=xxx 進來
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tag");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (t) setTag(t);
  }, []);

  // 沒選標籤：最新一篇做成卡片，其餘列清單；有選標籤：符合的全部列清單
  const latest = tag ? null : items[0];
  const rest = tag ? items.filter((i) => i.tags.includes(tag)) : items.slice(1);

  return (
    <>
      {tags.length > 0 && (
        <div role="group" aria-label="用標籤篩選" className="flex flex-wrap gap-2 mb-10">
          {["", ...tags].map((t) => (
            <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(t)} className="chip">
              {t ? `#${t}` : "全部"}
              <small>{t ? items.filter((i) => i.tags.includes(t)).length : items.length}</small>
            </button>
          ))}
        </div>
      )}

      {latest && (
        <section className="mb-12">
          <h2 className="font-heading text-xl font-bold text-[#2D3A31] mb-4">最新一篇</h2>
          <Link
            href={`/bradbury/${latest.date}`}
            className="group block bg-white rounded-3xl p-6 sm:p-8 shadow-soft-sm post-card"
          >
            <p className="text-base text-muted mb-2">
              第 {latest.day} 天・{latest.date.replace(/-/g, "/")}
            </p>
            <h3 className="font-heading text-[1.75rem] leading-normal font-bold text-[#2D3A31] break-words group-hover:text-link transition-colors duration-300">
              {latest.title}
            </h3>
            <p className="mt-3 text-base text-muted break-words">{latest.works}</p>
            {latest.summary && (
              <p className="mt-3 text-lg leading-[1.9] text-text line-clamp-3 break-words">{latest.summary}</p>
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
                <Link href={`/bradbury/${i.date}`} className="group side-row !flex-col sm:!flex-row !items-start sm:!items-baseline !justify-start sm:!gap-5 !py-4">
                  <span className="shrink-0 text-base text-muted sm:w-48">
                    第 {i.day} 天・{i.date.replace(/-/g, "/")}
                  </span>
                  <span className="min-w-0 break-words text-lg font-semibold text-[#2D3A31] group-hover:text-link">
                    {i.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-base text-muted">還沒有更早的紀錄。</p>
        )}
      </section>

    </>
  );
}
