import Image from "next/image";
import Link from "next/link";
import BradburyList from "@/components/BradburyList";
import { pageMeta } from "@/lib/seo";
import { GOAL, KINDS, entryTitle, getEntries, getStats, pieceLabel } from "@/lib/bradbury";

export const metadata = pageMeta({
  title: "閱讀挑戰",
  description: "每天讀一篇就算一天，短篇、散文、詩三選一，讀更多是加碼；累計 1000 天。",
  path: "/bradbury",
});

export default function BradburyPage() {
  const entries = getEntries();
  const { days, counts } = getStats(entries);
  const items = entries.map((e) => ({
    date: e.date,
    day: e.day,
    title: entryTitle(e),
    works: KINDS.flatMap(({ key, label }) => {
      const p = e.pieces[key];
      return p ? [`${pieceLabel(e, key, label)}｜${p.author}〈${p.title}〉`] : [];
    }).join("　"),
    summary: e.summary,
    tags: e.tags,
  }));

  return (
    <div className="min-h-screen">
      <section className="paper-grain overflow-hidden bg-[#DCCFC2]/20">
        <div className="relative max-w-[47rem] mx-auto px-5 sm:px-8 py-10 lg:py-14">
          <div className="flex items-center gap-5 mb-6">
            <Image
              src="/images/blog-avatar-cat-small.webp"
              alt="戴圓框眼鏡的女生抱著布偶貓的插畫"
              width={80}
              height={80}
              className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-full object-cover"
            />
            <div className="min-w-0">
              <span className="block text-sm tracking-[0.2em] uppercase text-muted font-medium">
                Bradbury Challenge
              </span>
              <h1 className="font-heading text-3xl sm:text-5xl font-bold text-[#2D3A31]">閱讀挑戰</h1>
            </div>
          </div>
          <p className="text-lg text-text">
            每天讀一篇就算一天，短篇、散文、詩三選一，讀更多是加碼；累計 1000 天。
          </p>
          <Link href="/bradbury/about" className="inline-block mt-2 text-base text-link hover:underline">
            這個挑戰是什麼？
          </Link>

          <div className="mt-8 bg-white rounded-3xl p-6 shadow-soft-sm">
            <p className="font-heading text-[#2D3A31]">
              已讀 <span className="text-4xl font-bold text-link">{days}</span> / {GOAL}
            </p>
            <div className="mt-3 h-2 rounded-full bg-[#EDE6DD] overflow-hidden">
              <div className="h-full bg-[#8C9A84]" style={{ width: `${Math.min(100, (days / GOAL) * 100)}%` }} />
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
              {counts.map(({ label, count }) => (
                <div key={label}>
                  <dt className="text-base text-muted">{label === "詩" ? "詩篇" : label}</dt>
                  <dd className="font-heading text-2xl font-bold text-[#2D3A31]">{count}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <div className="divider-botanical" />

      <div className="max-w-[47rem] mx-auto px-5 sm:px-8 py-12 lg:py-16">
        {items.length ? (
          <BradburyList items={items} />
        ) : (
          <div className="bg-white rounded-3xl px-6 py-12 text-center shadow-soft-sm">
            <p className="font-heading text-xl font-bold text-[#2D3A31]">還沒有紀錄</p>
            <p className="mt-2 text-base text-text">從 2026-12-07 開始。</p>
          </div>
        )}
      </div>
    </div>
  );
}
