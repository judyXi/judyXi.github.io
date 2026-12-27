"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Eraser, ExternalLink, Paintbrush, RotateCcw } from "lucide-react";
import {
  CASES, CELLS, CHECKED_ON, COLS, DENOMS, ROWS, SOURCES, judge, money, percent,
  type Cause, type Denom, type Look, type NoteInput, type Pieces, type Verdict,
} from "./rules";

// ── 鈔票圖：20 × 10 格，true 是還在 ─────────────────────
type Cells = boolean[];
const FULL: Cells = Array(CELLS).fill(true);
const count = (c: Cells) => c.reduce((n, v) => n + (v ? 1 : 0), 0);

// 拉桿從右下角開始缺，加一點不規則，看起來像真的撕掉一塊
const TEAR = Array.from({ length: CELLS }, (_, i) => {
  const x = i % COLS;
  const y = Math.floor(i / COLS);
  const rough = Math.sin(x * 2.1 + y * 1.3) * 0.55 + Math.sin(x * 0.9 - y * 2.7) * 0.4;
  return { i, d: (COLS - 1 - x) + (ROWS - 1 - y) * 0.8 + rough };
})
  .sort((a, b) => a.d - b.d)
  .map((q) => q.i);
function torn(kept: number): Cells {
  const c = FULL.slice();
  for (let k = 0; k < CELLS - kept; k++) c[TEAR[k]] = false;
  return c;
}

const COLOR: Record<Denom, { bg: string; line: string; ink: string }> = {
  100: { bg: "#F6D9D3", line: "#D99A8D", ink: "#8E3B2B" },
  200: { bg: "#D9E8D6", line: "#9DBD97", ink: "#3C6638" },
  500: { bg: "#EADBC8", line: "#C4A67F", ink: "#6F4E26" },
  1000: { bg: "#D6E3EF", line: "#98B5D1", ink: "#2F557B" },
  2000: { bg: "#E3DAEE", line: "#B4A0CD", ink: "#5A3F80" },
};

const PIECES: { id: Pieces; label: string }[] = [
  { id: "one", label: "一張，缺角或破洞" },
  { id: "all", label: "撕成幾片，全都在" },
  { id: "some", label: "撕成幾片，少了一些" },
  { id: "mismatch", label: "太碎，或拼不起來" },
];
const LOOKS: { id: Look; label: string }[] = [
  { id: "clear", label: "看得清楚" },
  { id: "stained", label: "髒了、燻黑，但認得出來" },
  { id: "unclear", label: "燒焦、糊掉，看不出真假或張數" },
];
const CAUSES: { id: Cause; label: string }[] = [
  { id: "accident", label: "不小心弄壞" },
  { id: "unsure", label: "小孩剪的、寵物咬的，不確定" },
  { id: "deliberate", label: "故意剪、塗改、剝掉一面" },
];
const QUICK = [
  { kept: 200, label: "整張" },
  { kept: 180, label: "九成" },
  { kept: 150, label: "四分之三" },
  { kept: 100, label: "一半" },
  { kept: 80, label: "四成" },
];

interface Form {
  denom: Denom;
  pieces: Pieces;
  look: Look;
  cause: Cause;
  voided: boolean;
  /** 黏成一團，看不出剩多少 */
  blind: boolean;
}

export default function Calculator() {
  const [form, setForm] = useState<Form>({ denom: 1000, pieces: "one", look: "clear", cause: "accident", voided: false, blind: false });
  const [cells, setCells] = useState<Cells>(FULL);
  const [mending, setMending] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState(false);

  // 網路慢時，畫面還沒接上就先點的選項、先拉的拉桿，接上後要留著
  useEffect(() => {
    const el = top.current;
    if (!el) return;
    const radio = <T extends string>(name: string, list: { id: T }[]) => {
      const v = el.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
      return list.find((o) => o.id === v)?.id;
    };
    const denom = Number(el.querySelector<HTMLInputElement>('input[name="哪一張鈔票"]:checked')?.value);
    const boxes = [...el.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].map((b) => b.checked);
    const early = Number(el.querySelector<HTMLInputElement>("#kept")?.value ?? CELLS);
    setForm((f) => ({
      denom: DENOMS.find((d) => d === denom) ?? f.denom,
      pieces: radio("破成什麼樣", PIECES) ?? f.pieces,
      look: radio("看得清楚嗎", LOOKS) ?? f.look,
      cause: radio("怎麼壞的", CAUSES) ?? f.cause,
      blind: boxes[0] ?? f.blind,
      voided: boxes[1] ?? f.voided,
    }));
    if (early < CELLS) setCells(torn(early));
  }, []);

  // 金額條：上面的工具在畫面裡、結果那塊還沒出現，才顯示
  useEffect(() => {
    const tool = top.current;
    const box = answer.current;
    if (!tool || !box || typeof IntersectionObserver === "undefined") return;
    const see = { tool: false, box: false };
    const io = new IntersectionObserver((list) => {
      for (const e of list) see[e.target === box ? "box" : "tool"] = e.isIntersecting;
      setBar(see.tool && !see.box);
    }, { rootMargin: "-64px 0px -88px 0px" });
    io.observe(tool);
    io.observe(box);
    return () => io.disconnect();
  }, []);

  const kept = count(cells);
  const byArea = form.pieces === "one" || form.pieces === "some";
  const result = useMemo(() => {
    const input: NoteInput = { denom: form.denom, pieces: form.pieces, look: form.look, cause: form.cause, voided: form.voided, kept: byArea && form.blind ? null : kept };
    return judge(input);
  }, [form, kept, byArea]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const tryCase = (c: NoteInput) => {
    setForm({ denom: c.denom, pieces: c.pieces, look: c.look, cause: c.cause, voided: c.voided, blind: c.kept === null });
    setCells(torn(c.kept ?? CELLS));
    setMending(false);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const reset = () => {
    setForm((f) => ({ ...f, pieces: "one", look: "clear", cause: "accident", voided: false, blind: false }));
    setCells(FULL);
    setMending(false);
  };

  return (
    <>
      <div ref={top} className="grid scroll-mt-20 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10">
        {/* ── 手上的鈔票 ── */}
        <div className="space-y-5 rounded-3xl bg-white p-5 shadow-soft-sm sm:space-y-7 sm:p-7">
          <Pick label="哪一張鈔票" value={form.denom} onChange={(v) => set("denom", v)} options={DENOMS.map((d) => ({ id: d, label: d.toLocaleString("en-US") }))} layout="row" />
          <section aria-labelledby="area-title">
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 sm:mb-2">
              <h2 id="area-title" className="text-lg font-bold text-[#2D3A31]">剩下多少</h2>
              {byArea && !form.blind && (
                <output className="font-heading text-2xl font-bold lining-nums text-[#2D3A31]" data-testid="percent">{percent(kept)}</output>
              )}
            </div>
            {byArea && !form.blind && (
              <p className="mb-2 text-base text-muted sm:mb-3">用手指或滑鼠，把缺的地方塗掉。</p>
            )}
            {!byArea && (
              <p className="mb-3 text-base text-muted">{form.pieces === "all" ? "每一片都在，不用塗。" : "拼不起來，就不看剩多少了。"}</p>
            )}
            <Note denom={form.denom} pieces={form.pieces} look={form.look} blind={byArea && form.blind} cells={cells} mending={mending} onPaint={setCells} />

            {byArea && (
              <>
                {!form.blind && (
                  <>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Tool on={!mending} onClick={() => setMending(false)}><Eraser size={17} aria-hidden="true" /> 塗掉</Tool>
                      <Tool on={mending} onClick={() => setMending(true)}><Paintbrush size={17} aria-hidden="true" /> 補回來</Tool>
                      <button type="button" onClick={() => setCells(FULL)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-base font-medium text-link">
                        <RotateCcw size={16} aria-hidden="true" /> 重畫
                      </button>
                    </div>
                    <AreaSlider kept={kept} onChange={(k) => setCells(torn(k))} />
                    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="快速選剩下多少">
                      {QUICK.map((q) => (
                        <button
                          key={q.kept}
                          type="button"
                          aria-pressed={kept === q.kept}
                          onClick={() => setCells(torn(q.kept))}
                          className={`min-h-11 rounded-full border px-4 text-base transition-colors ${kept === q.kept ? "border-[#2D3A31] bg-[#EDE6DD] font-medium text-[#2D3A31]" : "border-[#8C9A84]/40 text-text hover:border-[#C27B66]"}`}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <Check checked={form.blind} onChange={(v) => set("blind", v)}>黏成一團、燒成一疊，看不出剩多少</Check>
              </>
            )}
          </section>

          <Pick label="破成什麼樣" value={form.pieces} onChange={(v) => set("pieces", v)} options={PIECES} layout="wide" />
          <Pick label="看得清楚嗎" value={form.look} onChange={(v) => set("look", v)} options={LOOKS} layout="wide" />
          <div>
            <Pick label="怎麼壞的" value={form.cause} onChange={(v) => set("cause", v)} options={CAUSES} layout="wide" />
            <Check checked={form.voided} onChange={(v) => set("voided", v)}>這是樣本券，或已經作廢的鈔票</Check>
          </div>
          <button type="button" onClick={reset} className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-link">
            <RotateCcw size={16} aria-hidden="true" /> 全部重來
          </button>
        </div>

        <div ref={answer} className="scroll-mt-20 lg:sticky lg:top-24 lg:self-start">
          <Result v={result} denom={form.denom} />
        </div>
      </div>

      {/* 手機上選項比較長，金額固定在下面，塗的時候就看得到；滑到結果那塊就收起來 */}
      <div data-testid="bar" className={`fixed inset-x-0 bottom-0 z-10 border-t border-[#8C9A84]/30 bg-[#F9F8F4]/95 px-5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur transition-opacity sm:px-8 lg:hidden print:hidden ${bar ? "" : "invisible opacity-0"}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <p className="min-w-0" aria-hidden="true">
            <span className="block text-sm leading-snug text-text">{result.headline}</span>
            <span className="block font-heading text-2xl font-bold lining-nums leading-tight text-[#2D3A31]">{amountText(result)}</span>
          </p>
          <button type="button" onClick={() => answer.current?.scrollIntoView({ behavior: "smooth", block: "start" })} className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full bg-[#2D3A31] px-5 text-base font-medium text-[#F9F8F4]">
            看下一步 <ArrowDown size={17} aria-hidden="true" />
          </button>
        </div>
      </div>

      <section className="mt-14" aria-labelledby="cases-title">
        <h2 id="cases-title" className="font-heading text-2xl font-bold text-[#2D3A31]">常見的 8 種情況</h2>
        <p className="mt-1 text-base text-muted">點一下，上面就會幫你填好。</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CASES.map((c) => (
            <button
              key={c.title}
              type="button"
              onClick={() => tryCase(c.input)}
              data-testid="case"
              className="flex flex-col rounded-2xl bg-white p-5 text-left shadow-soft-sm transition-shadow hover:shadow-soft-md"
            >
              <span className="text-lg font-bold leading-snug text-[#2D3A31]">{c.title}</span>
              <span className="mt-1 text-base text-muted">{c.detail}</span>
              <span className="mt-auto pt-3 font-heading text-xl font-bold lining-nums text-link">{amountText(judge(c.input))}</span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

function amountText(v: Verdict): string {
  if (v.amount !== null) return money(v.amount);
  return `最多 ${money(v.high)}`;
}

function Result({ v, denom }: { v: Verdict; denom: Denom }) {
  const tone = v.kind === "none" ? "bg-[#5C4A44]" : v.kind === "full" || v.kind === "half" ? "bg-[#2D3A31]" : "bg-[#7A4B2B]";
  const unsure = v.amount === null;
  const seen = new Set<string>();
  const basis = v.basis.filter((b) => !seen.has(b.article + b.says) && seen.add(b.article + b.says));
  return (
    <section aria-label="試算結果" className="overflow-hidden rounded-3xl bg-white shadow-soft-md" data-testid="result" data-kind={v.kind}>
      <div className={`${tone} px-6 py-6 text-[#F9F8F4]`} aria-live="polite">
        <p className="text-base text-[#F9F8F4]/85">{denom.toLocaleString("en-US")} 元鈔票，{unsure ? "這種情況" : "大概能換"}</p>
        <p className="mt-1 font-heading text-4xl font-bold lining-nums leading-tight" data-testid="amount">{amountText(v)}</p>
        <p className="mt-2 text-lg font-medium" data-testid="headline">{v.headline}</p>
      </div>
      <div className="space-y-6 p-6">
        <div>
          <h3 className="font-bold text-[#2D3A31]">為什麼</h3>
          {v.reasons.map((r) => <p key={r} className="mt-1 text-text">{r}</p>)}
          {v.cautions.map((c) => (
            <p key={c} className="mt-3 rounded-xl bg-[#F7ECE6] px-4 py-3 text-base text-[#7A3A28]">{c}</p>
          ))}
        </div>
        <div>
          <h3 className="font-bold text-[#2D3A31]">接下來怎麼做</h3>
          <ol className="mt-2 space-y-2">
            {v.steps.map((s, i) => (
              <li key={s} className="flex gap-3 text-text">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EDE6DD] text-sm font-bold text-[#2D3A31]" aria-hidden="true">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="border-t border-[#8C9A84]/25 pt-5">
          <h3 className="font-bold text-[#2D3A31]">照哪一條規定</h3>
          <p className="text-base text-muted">點條號看原文。</p>
          <ul className="mt-2 space-y-2 text-base">
            {basis.map((b) => (
              <li key={b.article + b.says}>
                <a href={SOURCES[b.source].url} target="_blank" rel="noopener noreferrer" className="font-medium text-link underline underline-offset-4">{b.article}</a>
                <span className="text-text">：{b.says}</span>
              </li>
            ))}
          </ul>
          <a href={SOURCES.faq.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 text-base font-medium text-link">
            中央銀行怎麼說 <ExternalLink size={15} aria-hidden="true" />
          </a>
          <p className="text-base text-muted">核對日期：{CHECKED_ON.replaceAll("-", "/")}。這裡是先幫你估，實際換多少，銀行看了才算數。</p>
        </div>
      </div>
    </section>
  );
}

// ── 鈔票圖 ─────────────────────────────────────
function Note({ denom, pieces, look, blind, cells, mending, onPaint }: {
  denom: Denom; pieces: Pieces; look: Look; blind: boolean; cells: Cells; mending: boolean; onPaint: (f: (c: Cells) => Cells) => void;
}) {
  const last = useRef<{ x: number; y: number } | null>(null);
  const paintable = !blind && (pieces === "one" || pieces === "some");
  const c = COLOR[denom];
  const whole = pieces === "all" || blind;

  const paint = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const to = { x: ((e.clientX - r.left) / r.width) * COLS, y: ((e.clientY - r.top) / r.height) * ROWS };
    const from = last.current ?? to;
    last.current = to;
    // 滑得快的時候中間補點，不會斷斷續續
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 0.5));
    onPaint((old) => {
      const next = old.slice();
      for (let k = 0; k <= n; k++) {
        const px = from.x + ((to.x - from.x) * k) / n;
        const py = from.y + ((to.y - from.y) * k) / n;
        for (let y = Math.max(0, Math.floor(py - 1)); y <= Math.min(ROWS - 1, Math.floor(py + 1)); y++)
          for (let x = Math.max(0, Math.floor(px - 1)); x <= Math.min(COLS - 1, Math.floor(px + 1)); x++)
            if (Math.hypot(x + 0.5 - px, y + 0.5 - py) < 0.8) next[y * COLS + x] = mending;
      }
      return next;
    });
  };

  return (
    <svg
      viewBox={`0 0 ${COLS} ${ROWS}`}
      role="img"
      aria-label={blind ? "看不出剩多少的鈔票" : `${denom} 元鈔票示意圖，剩下 ${whole ? "100%" : percent(count(cells))}`}
      data-testid="note"
      className={`block w-full select-none rounded-lg bg-[#F9F8F4] ${paintable ? "cursor-crosshair touch-none" : ""}`}
      onPointerDown={paintable ? (e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = null; paint(e); } : undefined}
      onPointerMove={paintable ? (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) paint(e); } : undefined}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
    >
      <defs>
        <mask id="note-left">
          <rect width={COLS} height={ROWS} rx="0.45" fill="#fff" />
          {!whole && cells.map((v, i) => !v && <rect key={i} x={(i % COLS) - 0.02} y={Math.floor(i / COLS) - 0.02} width="1.04" height="1.04" fill="#000" shapeRendering="crispEdges" />)}
        </mask>
      </defs>
      <rect x="0.06" y="0.06" width={COLS - 0.12} height={ROWS - 0.12} rx="0.4" fill="none" stroke="#8C9A84" strokeWidth="0.1" strokeDasharray="0.35 0.3" />
      <g mask="url(#note-left)">
        <rect width={COLS} height={ROWS} fill={c.bg} />
        <rect x="0.6" y="0.6" width={COLS - 1.2} height={ROWS - 1.2} rx="0.3" fill="none" stroke={c.line} strokeWidth="0.14" />
        <circle cx="5" cy="5" r="2.7" fill="none" stroke={c.line} strokeWidth="0.14" />
        <circle cx="5" cy="5" r="2.1" fill={c.line} opacity="0.35" />
        {[2.1, 3.1, 7.1, 8.1].map((y) => <path key={y} d={`M9.4 ${y}H18.4`} stroke={c.line} strokeWidth="0.12" />)}
        <text x="13.9" y="6.05" textAnchor="middle" fontSize="2.9" fontWeight="700" fill={c.ink} className="font-heading lining-nums">{denom}</text>
        {look !== "clear" && <rect width={COLS} height={ROWS} fill="#3A2A1E" opacity={look === "stained" ? 0.18 : 0.55} />}
        {pieces !== "one" && (
          <path d="M6.6 -0.2L7.3 1.9 6.5 3.7 7.6 5.6 6.8 7.9 7.4 10.2M13.6 -0.2L12.9 2.2 13.9 4.4 12.8 6.7 13.7 8.6 13.2 10.2" fill="none" stroke="#F9F8F4" strokeWidth={pieces === "mismatch" ? 0.9 : 0.32} />
        )}
        {pieces === "mismatch" && <path d="M-0.2 4.7L6.9 5.6 13.4 4.1 20.2 5.4M3.2 -0.2L2.7 10.2M17 -0.2L16.6 10.2" fill="none" stroke="#F9F8F4" strokeWidth="0.8" />}
      </g>
      {blind && <text x={COLS / 2} y="6.2" textAnchor="middle" fontSize="3.4" fontWeight="700" fill="#2D3A31">？</text>}
    </svg>
  );
}

function AreaSlider({ kept, onChange }: { kept: number; onChange: (k: number) => void }) {
  return (
    <div className="mt-4">
      <label htmlFor="kept" className="sr-only">剩下的面積，百分比</label>
      <input
        id="kept"
        type="range"
        min={0}
        max={CELLS}
        step={1}
        value={kept}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={`剩下 ${percent(kept)}`}
        className="block h-11 w-full cursor-pointer accent-[#9E4F39]"
      />
      <div className="grid grid-cols-[2fr_1fr_1fr] gap-0.5 px-2 text-center text-sm font-medium text-[#2D3A31]" aria-hidden="true">
        <span className="rounded-l-full bg-[#E4DDD8] py-1">不能換</span>
        <span className="bg-[#EBD3C4] py-1">換一半</span>
        <span className="rounded-r-full bg-[#CFDCC8] py-1">換全額</span>
      </div>
      <div className="relative mx-2 mt-1 h-5 text-sm text-muted" aria-hidden="true">
        <span className="absolute left-1/2 -translate-x-1/2">50%</span>
        <span className="absolute left-3/4 -translate-x-1/2">75%</span>
      </div>
    </div>
  );
}

// ── 小零件 ─────────────────────────────────────
function Pick<T extends string | number>({ label, value, options, onChange, layout }: {
  label: string; value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void; layout: "row" | "wide";
}) {
  const row = layout === "row";
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-lg font-bold text-[#2D3A31]">{label}</legend>
      <div className={row ? "grid grid-cols-5 gap-1.5 sm:gap-2" : "grid gap-2 sm:grid-cols-2"}>
        {options.map((o) => (
          <label
            key={o.id}
            className={`flex min-h-12 cursor-pointer items-center rounded-2xl border border-[#8C9A84]/40 py-2 ${row ? "justify-center px-0.5 lining-nums" : "px-4"} text-base leading-snug text-text transition-colors has-checked:border-[#2D3A31] has-checked:bg-[#2D3A31] has-checked:font-medium has-checked:text-[#F9F8F4] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#C27B66]`}
          >
            <input type="radio" name={label} value={o.id} checked={o.id === value} onChange={() => onChange(o.id)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-base text-text">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#9E4F39]" />
      {children}
    </label>
  );
}

function Tool({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base transition-colors ${on ? "bg-[#2D3A31] font-medium text-[#F9F8F4]" : "bg-[#EDE6DD] text-text"}`}
    >
      {children}
    </button>
  );
}
