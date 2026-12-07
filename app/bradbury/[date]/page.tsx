import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { KINDS, entryTitle, getEntries, type Entry } from "@/lib/bradbury";

interface Props {
  params: Promise<{ date: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const dates = getEntries().map((e) => ({ date: e.date }));
  // output: export 不接受空陣列；沒有任何公開日子時放一個會 404 的佔位
  return dates.length ? dates : [{ date: "none" }];
}

export async function generateMetadata({ params }: Props) {
  const { date } = await params;
  const entry = getEntries().find((e) => e.date === date);
  return { title: entry ? `${entryTitle(entry)} — 閱讀挑戰` : "找不到紀錄" };
}

const heading = "font-heading text-xl font-bold text-[#2D3A31] mb-4";

function DayLink({ entry, label, right }: { entry: Entry; label: string; right?: boolean }) {
  return (
    <Link
      href={`/bradbury/${entry.date}`}
      className={`group flex flex-col gap-1 p-5 bg-white rounded-2xl shadow-soft-sm card-botanical ${right ? "text-right sm:col-start-2" : ""}`}
    >
      <span className="text-xs text-[#8C9A84]">{label}</span>
      <span className="font-heading font-bold break-words text-[#2D3A31] group-hover:text-[#C27B66]">
        {entryTitle(entry)}
      </span>
    </Link>
  );
}

export default async function BradburyDayPage({ params }: Props) {
  const { date } = await params;
  const entries = getEntries();
  const idx = entries.findIndex((e) => e.date === date);
  if (idx === -1) notFound();
  const entry = entries[idx];
  const older = entries[idx + 1];
  const newer = entries[idx - 1];

  return (
    <article className="min-h-screen">
      <div className="paper-grain overflow-hidden bg-[#DCCFC2]/20">
        <div className="relative max-w-3xl mx-auto px-6 sm:px-8 py-14 lg:py-20">
          <Link href="/bradbury" className="inline-flex items-center gap-2 text-sm text-[#8C9A84] hover:text-[#C27B66] mb-6">
            <ArrowLeft size={14} />
            閱讀挑戰
          </Link>
          <p className="text-xs tracking-[0.2em] text-[#8C9A84] font-medium mb-3">
            第 {entry.day} 天・{entry.date.replace(/-/g, "/")}
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold leading-snug text-[#2D3A31] break-words">
            {entryTitle(entry)}
          </h1>
        </div>
      </div>
      <div className="divider-botanical" />

      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-12 space-y-12">
        <section>
          <h2 className={heading}>今天讀了什麼</h2>
          <ul className="bg-white rounded-3xl px-6 py-2 shadow-soft-sm divide-y divide-[#8C9A84]/15">
            {KINDS.map(({ key, label }) => {
              const p = entry.pieces[key];
              if (!p) return null;
              return (
                <li key={key} className="py-4 flex gap-4">
                  <span className="shrink-0 w-10 text-sm text-[#8C9A84]">{label}</span>
                  <span className="min-w-0 flex-1 break-words">
                    <span className="block font-semibold text-[#2D3A31]">〈{p.title}〉</span>
                    <span className="block text-sm text-[#2D3A31]/60">{p.author}</span>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-[#C27B66] hover:underline"
                    >
                      原文連結 <ExternalLink size={13} />
                    </a>
                  </span>
                  <span className="shrink-0 text-xs text-[#8C9A84]">{p.read ? "✓ 已讀" : "還沒讀"}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h2 className={heading}>三篇心得</h2>
          <div className="space-y-6">
            {KINDS.map(({ key, label }) => (
              <div key={key} className="border-l-2 border-[#8C9A84]/40 pl-4">
                <h3 className="text-sm font-semibold text-[#8C9A84]">
                  {label}
                  {entry.pieces[key] && `・〈${entry.pieces[key].title}〉`}
                </h3>
                {entry.notes[key] ? (
                  <p className="mt-1 whitespace-pre-line break-words text-[#2D3A31]/80 leading-[1.9]">
                    {entry.notes[key]}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-[#2D3A31]/40">還沒寫。</p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className={heading}>今日小結</h2>
          {entry.summary ? (
            <p className="whitespace-pre-line break-words text-[#2D3A31]/80 leading-[1.9]">{entry.summary}</p>
          ) : (
            <p className="text-sm text-[#2D3A31]/40">還沒寫。</p>
          )}
          {entry.tags.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {entry.tags.map((t) => (
                <span key={t} className="max-w-full break-all px-3 py-1.5 bg-[#8C9A84]/10 text-[#2D3A31]/60 rounded-full text-xs font-medium">
                  #{t}
                </span>
              ))}
            </div>
          )}
        </section>

        <nav aria-label="前後天" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {older && <DayLink entry={older} label="← 前一天" />}
          {newer && <DayLink entry={newer} label="後一天 →" right />}
          {!older && !newer && (
            <p className="sm:col-span-2 text-center text-sm text-[#2D3A31]/40">目前只有這一天。</p>
          )}
        </nav>
      </div>
    </article>
  );
}
