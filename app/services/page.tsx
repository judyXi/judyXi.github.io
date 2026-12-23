import Image from "next/image";
import { ArrowDown, ArrowRight, CirclePlay } from "lucide-react";
import InquiryBuilder from "@/components/InquiryBuilder";
import { pageMeta } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { FAQ, PACKAGES, PROCESS, SERVICES_SETTINGS, TONE_LABEL, type ServicePackage, type Tone } from "@/lib/services";

export const metadata = pageMeta({
  title: "接案服務：表單自動化、一頁式網站、AI 工作流",
  description: "幫小店把重複的事交給工具：Google 表單與試算表自動化、小店一頁式網站、AI 工作流與筆記整理。每一種都有可以先玩的示範。",
  path: "/services",
});

const TONE_CLASS: Record<Tone, string> = {
  ok: "bg-[#E2F2E7] text-[#2F6B45]",
  sim: "bg-[#E3EBF7] text-[#2F5590]",
  todo: "bg-[#FCEFC9] text-[#7A5300]",
};

function statusOf(p: ServicePackage) {
  if (p.verified && SERVICES_SETTINGS.formKitVerifiedOnGoogle) {
    const done = p.status.map((s) => (s.tone === "todo" ? { label: "已在 Google 帳號實際跑過", tone: "ok" as Tone } : s));
    return [...done, { label: p.verified.todo, tone: "todo" as Tone }];
  }
  return p.status;
}

const h2 = "font-heading text-[1.75rem] sm:text-[2.125rem] font-bold leading-snug text-[#2D3A31]";

export default function ServicesPage() {
  return (
    <div className="overflow-x-hidden">
      {/* ─── 開頭 ─────────────────────────────── */}
      <section className="relative paper-grain overflow-hidden">
        <div className="absolute top-16 right-10 h-64 w-64 rounded-full bg-[#DCCFC2]/30 blur-3xl" />
        <div className="relative mx-auto max-w-5xl px-5 py-12 sm:px-8 lg:py-16">
          <p className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-muted">Services</p>
          <h1 className="font-heading text-[2.125rem] font-bold leading-[1.35] text-[#2D3A31] sm:text-5xl">
            幫小店把重複的事，
            <br className="hidden sm:block" />
            交給表單、網站和 AI
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-[1.9] text-text">
            我是 Judy。我把小店每天手動做的事，像抄訂單、回「收到了」、算這週要做幾份、回答營業時間，做成會自己跑的流程。下面三種服務都有示範，可以先玩玩看，再決定要不要聊。
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#which" className="inline-flex items-center gap-2 rounded-full bg-[#2D3A31] px-7 py-3.5 text-base font-medium tracking-wide text-[#F9F8F4] btn-botanical hover:bg-[#C27B66]">
              看哪一種適合我 <ArrowDown size={16} />
            </a>
            <a href="#inquiry" className="inline-flex items-center gap-2 rounded-full border border-[#2D3A31]/20 px-7 py-3.5 text-base font-medium tracking-wide text-[#2D3A31] btn-botanical hover:border-[#C27B66] hover:text-link">
              直接詢價
            </a>
          </div>
        </div>
        <div className="divider-botanical" />
      </section>

      {/* ─── 你比較像哪一種 ─────────────────────── */}
      <section id="which" className="scroll-mt-20 py-12 lg:py-16">
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <h2 className={h2}>你最想先解決哪一件事？</h2>
          <p className="mt-2 text-text">點最像你的那一句，直接跳到對應的服務。</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {PACKAGES.map((p) => (
              <a
                key={p.id}
                href={`#pkg-${p.id.toLowerCase()}`}
                className="post-card group flex flex-col rounded-3xl bg-white p-6 shadow-soft-sm"
              >
                <span className="font-heading text-xl font-bold leading-relaxed text-[#2D3A31]">「{p.pain}」</span>
                <span className="mt-auto flex items-center gap-2 pt-4 text-base font-medium text-link">
                  {p.id}｜{p.name} <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                </span>
              </a>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>示範上的標示：</span>
            {(Object.keys(TONE_LABEL) as Tone[]).map((t) => (
              <span key={t} className={`rounded-full px-2.5 py-0.5 font-bold ${TONE_CLASS[t]}`}>{TONE_LABEL[t]}</span>
            ))}
            <span>綠色是實際跑過、有測試；藍色是畫面模擬；黃色是合作時才在你的帳號裡做。</span>
          </div>
        </div>
      </section>

      {/* ─── 三種服務 ─────────────────────────── */}
      {PACKAGES.map((p, i) => (
        <section key={p.id} id={`pkg-${p.id.toLowerCase()}`} className={`scroll-mt-20 py-12 lg:py-16 ${i % 2 === 0 ? "bg-white/70" : ""}`}>
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <p className="mb-2 text-sm font-medium uppercase tracking-[0.2em] text-muted">Package {p.id}</p>
            <h2 className={h2}>{p.id}｜{p.name}</h2>
            <p className="mt-3 max-w-3xl text-lg leading-[1.9] text-text">{p.short}</p>
            {/* 手機上示範卡片在很下面，先給一顆按鈕直接去玩 */}
            <a
              href={p.demos[0].href}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#2D3A31] px-5 py-2.5 text-base font-medium text-[#F9F8F4] transition-colors hover:bg-[#C27B66] lg:hidden"
            >
              <CirclePlay size={16} /> 先玩示範
            </a>

            <div className="mt-8 grid gap-8 lg:grid-cols-[1.05fr_.95fr]">
              <div className="reading space-y-7">
                <div>
                  <h3 className="mb-2 font-heading text-xl font-bold text-[#2D3A31]">適合</h3>
                  <ul className="list-disc space-y-1.5 pl-6 marker:text-[#9E4F39]">{p.fit.map((x) => <li key={x}>{x}</li>)}</ul>
                </div>
                <div>
                  <h3 className="mb-2 font-heading text-xl font-bold text-[#2D3A31]">你會拿到</h3>
                  <ul className="list-disc space-y-1.5 pl-6 marker:text-[#9E4F39]">{p.get.map((x) => <li key={x}>{x}</li>)}</ul>
                </div>
                <div>
                  <h3 className="mb-2 font-heading text-xl font-bold text-[#2D3A31]">費用怎麼估</h3>
                  <p className="!mb-2">依範圍報價，主要看這幾件事：</p>
                  <ul className="list-disc space-y-1.5 pl-6 marker:text-[#9E4F39]">{p.costFactors.map((x) => <li key={x}>{x}</li>)}</ul>
                  {SERVICES_SETTINGS.showPrices && <p className="!mt-3 !mb-0 font-bold text-[#2D3A31]">{p.price}</p>}
                </div>
                <div>
                  <h3 className="mb-2 font-heading text-xl font-bold text-[#2D3A31]">怎麼算完成</h3>
                  <p className="!mb-0">{p.accept}</p>
                  {p.extra && <p className="!mt-2 !mb-0 text-base text-muted">{p.extra}</p>}
                  {p.verified && SERVICES_SETTINGS.formKitVerifiedOnGoogle && (
                    <p className="!mt-2 !mb-0 text-base text-muted">{p.verified.note}</p>
                  )}
                </div>
              </div>

              <div>
                <div className="overflow-hidden rounded-3xl border border-[#8C9A84]/25 bg-white shadow-soft-md">
                  <a href={p.demos[0].href} aria-label={`打開示範：${p.demos[0].label}`} className="block">
                    <Image src={p.image.src} alt={p.image.alt} width={1200} height={750} className="aspect-[16/10] w-full object-cover object-top" />
                  </a>
                  <div className="p-5">
                    <p className="mb-3 flex items-center gap-2 font-heading text-lg font-bold text-[#2D3A31]">
                      <CirclePlay size={18} className="text-link" /> 先玩示範
                    </p>
                    <div className="space-y-2.5">
                      {p.demos.map((d) => (
                        <a key={d.href} href={d.href} className="group flex items-center justify-between gap-3 rounded-2xl border border-[#8C9A84]/30 px-4 py-3 transition-colors hover:border-[#C27B66] hover:bg-[#F7ECE6]">
                          <span>
                            <span className="block text-base font-bold text-[#2D3A31]">{d.label}</span>
                            <span className="block text-sm text-muted">{d.note}</span>
                          </span>
                          <ArrowRight size={16} className="shrink-0 text-link transition-transform group-hover:translate-x-1" />
                        </a>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {statusOf(p).map((s) => (
                        <span key={s.label} className={`rounded-full px-2.5 py-0.5 text-[0.8125rem] font-bold ${TONE_CLASS[s.tone]}`}>{s.label}</span>
                      ))}
                    </div>
                  </div>
                </div>
                <a href={`?pkg=${p.id}#inquiry`} className="mt-4 inline-flex items-center gap-2 text-base font-medium text-link hover:underline">
                  詢問 {p.id} 套餐 <ArrowRight size={15} />
                </a>
              </div>
            </div>
          </div>
        </section>
      ))}

      {/* ─── 合作流程 ─────────────────────────── */}
      <section className="py-12 lg:py-16">
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <h2 className={h2}>合作怎麼進行</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-5">
            {PROCESS.map((s, i) => (
              <li key={s.title} className="rounded-2xl bg-white p-5 shadow-soft-sm">
                <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#2D3A31] text-sm font-bold text-[#F9F8F4]">{i + 1}</span>
                <p className="font-heading text-lg font-bold text-[#2D3A31]">{s.title}</p>
                <p className="mt-1 text-base leading-relaxed text-text">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── 常見問題 ─────────────────────────── */}
      <section className="bg-white/70 py-12 lg:py-16">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <h2 className={h2}>常見問題</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="group rounded-2xl border border-[#8C9A84]/25 bg-white px-5 py-1 shadow-soft-sm">
                <summary className="cursor-pointer list-none py-3.5 text-lg font-bold text-[#2D3A31] marker:hidden">
                  <span className="mr-2 text-link group-open:hidden">＋</span><span className="mr-2 hidden text-link group-open:inline">－</span>{f.q}
                </summary>
                <p className="pb-4 text-base leading-[1.9] text-text">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ─── 詢價 ─────────────────────────────── */}
      <section id="inquiry" className="scroll-mt-20 py-12 lg:py-16">
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          <div className="rounded-3xl bg-[#F1ECE3] p-6 sm:p-10">
            <h2 className={h2}>詢價</h2>
            <p className="mt-2 mb-6 max-w-2xl text-text">
              填幾句現況就好，不用附客人的個資。下面會先組好一封信，你看過再寄；我回信時會附上範圍和報價。
            </p>
            <InquiryBuilder email={SITE.email} />
          </div>
        </div>
      </section>
    </div>
  );
}
