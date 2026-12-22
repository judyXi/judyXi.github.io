import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { pageMeta } from "@/lib/seo";
import { KINDS, entryTitle, getEntries, pieceLabel, type Entry } from "@/lib/bradbury";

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
  if (!entry) return { title: "找不到紀錄" };
  const title = entryTitle(entry);
  return pageMeta({
    title,
    fullTitle: `${title} — 閱讀挑戰`,
    description: entry.summary || `閱讀挑戰第 ${entry.day} 天：${title}`,
    path: `/bradbury/${entry.date}`,
  });
}

const heading = "font-heading text-[1.5rem] font-bold text-[#2D3A31] mb-5";

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="reading">
      {text.split("\n").filter((l) => l.trim()).map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </div>
  );
}

function DayLink({ entry, label, right }: { entry: Entry; label: string; right?: boolean }) {
  return (
    <Link
      href={`/bradbury/${entry.date}`}
      className={`group flex flex-col gap-1 p-5 bg-white rounded-2xl shadow-soft-sm post-card ${right ? "text-right sm:col-start-2" : ""}`}
    >
      <span className="text-sm text-muted">{label}</span>
      <span className="font-heading text-lg font-bold break-words text-[#2D3A31] group-hover:text-link">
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
  const written = KINDS.filter(({ key }) => entry.notes[key]?.trim());

  return (
    <article className="min-h-screen">
      <div className="paper-grain overflow-hidden bg-[#DCCFC2]/20">
        <div className="relative max-w-[44.5rem] mx-auto px-5 sm:px-8 py-10 lg:py-14">
          <Link href="/bradbury" className="inline-flex items-center gap-2 text-base text-muted hover:text-link mb-6">
            <ArrowLeft size={14} />
            閱讀挑戰
          </Link>
          <p className="text-base text-muted font-medium mb-3">
            第 {entry.day} 天・{entry.date.replace(/-/g, "/")}
          </p>
          <h1 className="font-heading text-[1.75rem] sm:text-[2.375rem] font-bold leading-[1.5] text-[#2D3A31] break-words">
            {entryTitle(entry)}
          </h1>
        </div>
      </div>
      <div className="divider-botanical" />

      <div className="max-w-[44.5rem] mx-auto px-5 sm:px-8 py-12 space-y-12">
        <section>
          <h2 className={heading}>今天讀了什麼</h2>
          <ul className="bg-white rounded-3xl px-5 sm:px-6 py-2 shadow-soft-sm divide-y divide-[#8C9A84]/15">
            {KINDS.map(({ key, label }) => {
              const p = entry.pieces[key];
              if (!p) return null;
              return (
                <li key={key} className="py-4 flex gap-4">
                  <span className="shrink-0 w-10 text-base text-muted">{pieceLabel(entry, key, label)}</span>
                  <span className="min-w-0 flex-1 break-words">
                    <span className="block text-lg font-semibold text-[#2D3A31]">〈{p.title}〉</span>
                    <span className="block text-base text-text">{p.author}</span>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-base text-link hover:underline"
                    >
                      原文連結 <ExternalLink size={13} />
                    </a>
                  </span>
                  <span className="shrink-0 text-sm text-muted">{p.read ? "✓ 已讀" : "還沒讀"}</span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* 只放有寫的：沒寫的那篇心得、今日小結都不出現 */}
        {written.length > 0 && (
          <section>
            <h2 className={heading}>今天的心得</h2>
            <div className="space-y-10">
              {written.map(({ key, label }) => (
                <div key={key}>
                  <h3 className="mb-4 rounded-r-lg border-l-4 border-[#8C9A84] bg-[#EDEEE6] px-4 py-2 text-xl font-bold leading-relaxed text-[#2D3A31] break-words">
                    {pieceLabel(entry, key, label)}
                    {entry.pieces[key] && `｜〈${entry.pieces[key].title}〉`}
                  </h3>
                  <Paragraphs text={entry.notes[key]} />
                </div>
              ))}
            </div>
          </section>
        )}

        {(entry.summary || entry.tags.length > 0) && (
          <section>
            {entry.summary && (
              <>
                <h2 className={heading}>今日小結</h2>
                <Paragraphs text={entry.summary} />
              </>
            )}
            {entry.tags.length > 0 && (
              <div className={`${entry.summary ? "mt-6 " : ""}flex flex-wrap gap-2`}>
                {entry.tags.map((t) => (
                  <Link key={t} href={`/bradbury?tag=${encodeURIComponent(t)}`} className="chip">
                    #{t}
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        <nav aria-label="前後天" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {older && <DayLink entry={older} label="← 前一天" />}
          {newer && <DayLink entry={newer} label="後一天 →" right />}
          {!older && !newer && (
            <p className="sm:col-span-2 text-center text-base text-muted">目前只有這一天。</p>
          )}
        </nav>
      </div>
    </article>
  );
}
