"use client";

import { useRef, useState } from "react";
import { ArrowRight, Brush, Check, Copy, Download, Hand, ImagePlus, Minus, Plus, Send, SquareDashed, SquarePlus, Trash2, Undo2 } from "lucide-react";
import type { Tool } from "./board";
import type { Result } from "./photo";
import { core, stampText, type Look, type Missing, type Words } from "./scene";

const PURPOSES = ["租屋簽約", "申辦門號", "銀行開戶", "到職報到"];
const label = "mb-1 block text-base font-bold";
const h2 = "text-xl font-bold leading-snug outline-none";

type Heading = React.RefObject<HTMLHeadingElement | null>;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 有些 App 內建瀏覽器不給用，改走舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export function AskFirst({ words, className = "" }: { words?: Words; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const filled = words && core("to", words.to) && core("purpose", words.purpose);
  const text = `想先確認一下：我給的證件影本會印上${filled ? `「${stampText(words)}」` : "交給誰、做什麼用和日期"}，用不到的欄位會塗黑，這樣可以收嗎？有哪幾欄一定要看得到？`;
  return (
    <div className={className}>
      <p className="rounded-xl bg-[#F1F4FA] px-4 py-3 text-base leading-[1.75] text-[#1B1B19] [overflow-wrap:anywhere]">{text}</p>
      <button type="button" className="iw-btn iw-line mt-2.5 !min-h-11 !py-1.5 !text-base" onClick={async () => setState((await copyText(text)) ? "done" : "fail")}>
        {state === "done" ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        <span aria-live="polite">{state === "done" ? "複製好了" : state === "fail" ? "複製不了，請長按上面那段" : "複製這段去問"}</span>
      </button>
    </div>
  );
}

/** 單選鈕照慣例用左右鍵換：Tab 只停在選到的那一個 */
function radioKeys(e: React.KeyboardEvent<HTMLElement>) {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const all = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'));
  const next = all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length];
  next?.focus();
  next?.click();
}

function Seg<T extends string>({ name, value, options, onPick }: { name: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="iw-row grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2">
      <span className="text-base font-bold">{name}</span>
      <div className="iw-seg" role="radiogroup" aria-label={name} onKeyDown={radioKeys}>
        {options.map(([v, t]) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} className="iw-tool" onClick={() => onPick(v)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── 1 寫用途 ─────────────────────────────────────────
export function TextPanel({
  words,
  look,
  missing,
  sample,
  shrunk,
  headingRef,
  onWords,
  onLook,
  onNext,
}: {
  words: Words;
  look: Look;
  missing: Missing | null;
  sample: boolean;
  shrunk: string;
  headingRef: Heading;
  onWords: (p: Partial<Words>) => void;
  onLook: (p: Partial<Look>) => void;
  onNext: () => void;
}) {
  const field = (key: "to" | "purpose" | "date") => ({
    id: `iw-${key}`,
    className: "iw-input",
    value: words[key],
    "aria-invalid": missing?.field === key || undefined,
    "aria-describedby": missing?.field === key ? "iw-missing" : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onWords({ [key]: e.target.value }),
    // 有些瀏覽器的進階拼字檢查會把打的字送去雲端，關掉
    spellCheck: false,
    autoCorrect: "off",
    autoCapitalize: "off",
  });
  const why = (key: "to" | "purpose" | "date") =>
    missing?.field === key && (
      <p id="iw-missing" role="alert" className="mt-1 text-[0.9375rem] font-bold leading-relaxed text-[#B3261E]">
        {missing.why}
      </p>
    );
  return (
    <form
      noValidate
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        onNext();
      }}
    >
      <h2 ref={headingRef} tabIndex={-1} className={h2}>
        這張要給誰、做什麼用？
      </h2>
      {sample && <p className="mt-1 text-[0.9375rem] leading-relaxed text-[#4A5568]">這是假證件，字也先幫你填好了，隨便改改看。</p>}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3.5">
        <div>
          <label htmlFor="iw-to" className={label}>
            交給誰
          </label>
          <input
            {...field("to")}
            type="text"
            placeholder="例如：王房東"
            enterKeyHint="next"
            onKeyDown={(e) => {
              // 鍵盤上寫的是「下一個」，就真的到下一格；選字時的 Enter 不算
              if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
              e.preventDefault();
              document.getElementById("iw-purpose")?.focus();
            }}
          />
          {why("to")}
        </div>
        <div>
          <label htmlFor="iw-purpose" className={label}>
            拿去做什麼
          </label>
          <input {...field("purpose")} type="text" placeholder="例如：租屋簽約" enterKeyHint="done" />
          {why("purpose")}
          <div className="iw-chips mt-2" role="group" aria-label="常用的用途">
            {PURPOSES.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={words.purpose === p}
                className="iw-tool !min-w-0 border border-[#A9B7CE] !px-0.5 !text-[0.9375rem]"
                onClick={() => onWords({ purpose: p })}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="iw-date" className={label}>
            日期
          </label>
          <input {...field("date")} type="date" min="1950-01-01" max="2199-12-31" />
          {why("date")}
        </div>
      </div>

      <details className="mt-3.5 rounded-xl border border-[#D5DDEA] px-[16px] py-2">
        <summary className="cursor-pointer py-1 text-base font-bold">字太大、太淡？調一下</summary>
        <div className="grid gap-2 py-2">
          <Seg name="大小" value={look.size} options={[["s", "小"], ["m", "中"], ["l", "大"]]} onPick={(size) => onLook({ size })} />
          <Seg name="深淺" value={look.tone} options={[["light", "淡"], ["mid", "中"], ["dark", "深"]]} onPick={(tone) => onLook({ tone })} />
          <Seg name="顏色" value={look.color} options={[["red", "紅"], ["blue", "藍"], ["black", "黑"]]} onPick={(color) => onLook({ color })} />
        </div>
      </details>

      <button type="submit" className="iw-btn iw-blue mt-4 w-full">
        下一步，遮欄位
        <ArrowRight size={19} aria-hidden="true" />
      </button>
      {shrunk && <p className="mt-2 text-center text-sm leading-relaxed text-[#4A5568]">照片很大，存出來會縮成 {shrunk}，字還是看得清楚。</p>}
    </form>
  );
}

// ─── 2 遮欄位 ─────────────────────────────────────────
export function CoverPanel({
  tool,
  brush,
  zoom,
  selected,
  count,
  canUndo,
  baking,
  headingRef,
  onTool,
  onBrush,
  onZoom,
  onAddBox,
  onDelete,
  onUndo,
  onClear,
  onNext,
}: {
  tool: Tool;
  brush: number;
  zoom: number;
  selected: boolean;
  count: number;
  canUndo: boolean;
  baking: boolean;
  headingRef: Heading;
  onTool: (t: Tool) => void;
  onBrush: (n: number) => void;
  onZoom: (f: number) => void;
  onAddBox: () => void;
  onDelete: () => void;
  onUndo: () => void;
  onClear: () => void;
  onNext: () => void;
}) {
  const tools: [Tool, string, typeof Brush][] = [
    ["brush", "塗黑", Brush],
    ["box", "拉框", SquareDashed],
    ["pan", "移動", Hand],
  ];
  const tip = {
    brush: "在照片上劃過去就塗黑。兩指或按「＋」放大，塗得更準。",
    box: selected ? "拖四個圓點改大小，按住黑框可以移動。" : "從欄位的一角拉到對角。點一下黑框可以再調整。",
    pan: zoom > 1 ? "拖著照片移動，看別的地方。" : "先按「＋」放大，才能拖著照片移動。",
  }[tool];
  return (
    <div>
      <h2 ref={headingRef} tabIndex={-1} className={h2}>
        不用給的欄位，塗掉
      </h2>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <div className="iw-seg min-w-[min(100%,13.25rem)] flex-1" role="radiogroup" aria-label="工具" onKeyDown={radioKeys}>
          {tools.map(([t, name, Icon]) => (
            <button key={t} type="button" role="radio" aria-checked={tool === t} tabIndex={tool === t ? 0 : -1} className="iw-tool" onClick={() => onTool(t)}>
              <Icon size={18} aria-hidden="true" />
              {name}
            </button>
          ))}
        </div>
        <div className="flex items-center rounded-2xl bg-[#E6EEFA] p-1 text-[#17305E]" role="group" aria-label="縮放">
          <button type="button" className="iw-tool !min-w-10 !px-1.5" aria-label="縮小" disabled={zoom <= 1} onClick={() => onZoom(1 / 1.6)}>
            <Minus size={19} aria-hidden="true" />
          </button>
          <button type="button" className="iw-tool !min-w-10 !px-1.5" aria-label="放大" disabled={zoom >= 10} onClick={() => onZoom(1.6)}>
            <Plus size={19} aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="mt-2 min-h-[3.2em] text-[0.9375rem] leading-relaxed text-[#4A5568] sm:min-h-0">{tip}</p>

      {tool === "brush" && (
        <label className="flex flex-wrap items-center gap-x-3 text-base font-bold">
          <span className="shrink-0">粗細</span>
          <input type="range" className="iw-range" min={8} max={60} step={2} value={brush} onChange={(e) => onBrush(+e.target.value)} />
          <span aria-hidden="true" className="flex h-[60px] w-[60px] shrink-0 items-center justify-center">
            <span className="rounded-full bg-black" style={{ width: brush, height: brush }} />
          </span>
        </label>
      )}
      {tool === "box" && (
        <div className="flex min-h-[3.75rem] flex-wrap items-center gap-2">
          <button type="button" className="iw-tool !whitespace-normal border border-[#A9B7CE]" onClick={onAddBox}>
            <SquarePlus size={18} aria-hidden="true" />
            直接加一個框
          </button>
          {selected && (
            <button type="button" className="iw-tool border border-[#A9B7CE] text-[#B3261E]" onClick={onDelete}>
              <Trash2 size={18} aria-hidden="true" />
              刪掉這個
            </button>
          )}
        </div>
      )}
      {tool === "pan" && <div className="min-h-[3.75rem]" />}

      <div className="mt-1 flex flex-wrap items-center gap-2">
        <button type="button" className="iw-tool border border-[#A9B7CE]" disabled={!canUndo} onClick={onUndo}>
          <Undo2 size={18} aria-hidden="true" />
          復原
        </button>
        <button type="button" className="iw-tool border border-[#A9B7CE]" disabled={!count} onClick={onClear}>
          全部擦掉
        </button>
      </div>

      <button type="button" className="iw-btn iw-blue mt-4 w-full" disabled={baking} onClick={onNext}>
        {baking ? "存檔並檢查中…" : count ? "做好了，看成品" : "沒有要遮的，看成品"}
        {!baking && <ArrowRight size={19} aria-hidden="true" />}
      </button>
      <p className="mt-2 text-center text-[0.9375rem] leading-relaxed text-[#4A5568]">哪幾欄要留著，先問對方最準。</p>
    </div>
  );
}

// ─── 3 存下來 ─────────────────────────────────────────
export function DoneView({
  result,
  words,
  sample,
  env,
  error,
  opening,
  headingRef,
  onSaved,
  onBack,
  onClear,
}: {
  result: Result;
  words: Words;
  sample: boolean;
  env: { app: "line" | "other" | null; ios: boolean; share: boolean };
  error: string;
  opening: boolean;
  headingRef: Heading;
  onSaved: () => void;
  onBack: () => void;
  onClear: () => void;
}) {
  const [big, setBig] = useState(false);
  const [note, setNote] = useState("");
  const sharing = useRef(false);
  const viaShare = env.ios && env.share;

  async function share() {
    if (sharing.current) return; // 選單已經開著，連點第二下會被瀏覽器當成錯誤
    sharing.current = true;
    setNote("");
    try {
      await navigator.share({ files: [result.file] });
      onSaved();
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote("分享選單打不開。長按這張成品圖，再選儲存試試。");
    } finally {
      sharing.current = false;
    }
  }

  function saveClicked(e: React.MouseEvent) {
    // iPhone 直接下載會跑進「檔案」App，走分享選單、選「儲存影像」才會進相簿
    if (viaShare) {
      e.preventDefault();
      void share();
      return;
    }
    if (!env.app) onSaved(); // App 裡常常存不了，不能當作存好了
    setNote(
      env.app
        ? "沒看到存好的提示？長按這張成品圖，再選儲存。還是不行，就用瀏覽器打開這頁再做一次。"
        : "開始存了。去下載資料夾或相簿打開看一眼，再傳出去。",
    );
  }

  const facts = [
    ...(result.covered ? ["黑框是直接畫進圖裡的，底下的字沒有留著"] : []),
    "檔案裡沒有拍攝時間、地點和縮圖",
    "整張圖在你的裝置上做好，沒有上傳",
  ];

  return (
    <div className="iw-wrap">
      <div className="iw-work mt-2">
        <div className="iw-stage">
          <div className="iw-final" data-big={big || undefined} tabIndex={big ? 0 : -1} role="group" aria-label="成品，放大後可以捲動">
            {/* eslint-disable-next-line @next/next/no-img-element -- 這是剛做好的檔案本身，不能再經過別的處理 */}
            <img src={result.url} width={result.w} height={result.h} alt={`成品：證件影本，斜斜印上「${stampText(words)}」${result.covered ? "，部分欄位已塗黑" : ""}`} />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-2">
            <button type="button" className="iw-tool hover:bg-white/15" aria-pressed={big} onClick={() => setBig(!big)}>
              {big ? <Minus size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
              {big ? "看整張" : "放大檢查"}
            </button>
            <button type="button" className="iw-tool hover:bg-white/15" onClick={onBack}>
              <Undo2 size={18} aria-hidden="true" />
              回去修改
            </button>
          </div>
        </div>

        <div className="iw-panel rounded-2xl bg-white text-[#1B1B19]">
          {error && (
            <p role="alert" className="mb-3 rounded-xl bg-[#FFF0D6] px-4 py-2.5 text-base font-bold leading-relaxed text-[#6B2A12]">
              {error}
            </p>
          )}
          <h2 ref={headingRef} tabIndex={-1} className={h2}>
            這張就是成品，放大看一遍再存
          </h2>
          <div className={`mt-3 grid gap-2.5 ${!viaShare && env.share ? "grid-cols-2" : ""}`}>
            <a href={result.url} download={result.file.name} className="iw-btn iw-blue !px-3" onClick={saveClicked}>
              <Download size={19} aria-hidden="true" />
              {viaShare ? "存圖片或傳出去" : "存圖片"}
            </a>
            {!viaShare && env.share && (
              <button type="button" className="iw-btn iw-line !px-3" onClick={share}>
                <Send size={18} aria-hidden="true" />
                傳出去
              </button>
            )}
          </div>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-[#4A5568]" role="status">
            {note || (viaShare ? "選「儲存影像」就會進相簿。也可以長按圖片儲存。" : "手機也可以長按圖片儲存。")}
          </p>

          <ul className="mt-3 grid gap-1 border-t border-[#D5DDEA] pt-3 text-base leading-relaxed">
            {facts.map((t) => (
              <li key={t} className="flex gap-2">
                <Check size={18} className="mt-1 shrink-0 text-[#1E7A46]" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>

          {!sample && (
            <div className="mt-4 border-t border-[#D5DDEA] pt-4">
              <h3 className="text-[1.0625rem] font-bold">還沒問過對方？先傳這段</h3>
              <AskFirst words={words} className="mt-2" />
            </div>
          )}

          <div className="mt-4 grid gap-2 border-t border-[#D5DDEA] pt-4">
            <label htmlFor="iw-file" className="iw-btn iw-line">
              <ImagePlus size={19} aria-hidden="true" />
              {opening ? "照片打開中…" : sample ? "換成我的照片" : "再做一張（例如反面）"}
            </label>
            <button type="button" className="iw-tool !whitespace-normal text-[#4A5568] underline underline-offset-4" onClick={onClear}>
              做完了，照片和字都清掉
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
