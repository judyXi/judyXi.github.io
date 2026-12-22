"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { COATS, type CoatId } from "./cats";
import { cropBox } from "./draw";
import { ICONS, LINE, type IconId } from "./icons";
import type { Crop } from "./sheet";
import { letters } from "./text";

export function Icon({ id, size = 24, paper = "transparent", className }: { id: IconId; size?: number; paper?: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      {ICONS[id].map(([kind, d], i) =>
        kind === "f" ? (
          <path key={i} d={d} fill="currentColor" />
        ) : (
          <path key={i} d={d} fill="none" stroke={kind === "s" ? "currentColor" : paper} strokeWidth={LINE} strokeLinecap="round" strokeLinejoin="round" />
        ),
      )}
    </svg>
  );
}

/** 菱形危險標示 */
export function Diamond({ id }: { id: IconId }) {
  return (
    <span className="cs-diamond" aria-hidden="true">
      <Icon id={id} paper="#FFF7E8" />
    </span>
  );
}

/** 貓的方形照片。裁切算法跟存出來的圖同一個，畫面上看到哪裡就印哪裡 */
export function CatPic({ url, coat, crop, alt }: { url: string | null; coat: CoatId; crop: Crop; alt: string }) {
  const [dim, setDim] = useState<{ url: string; w: number; h: number } | null>(null);
  if (!url) {
    // eslint-disable-next-line @next/next/no-img-element -- 小張靜態插圖
    return <img className="cs-pic" src={COATS[coat].src} alt={alt} width={300} height={300} draggable={false} />;
  }
  let style: React.CSSProperties = { inset: 0, width: "100%", height: "100%", objectFit: "cover" };
  if (dim?.url === url) {
    const { sx, sy, side } = cropBox(crop, dim.w, dim.h);
    style = { left: `${(-sx / side) * 100}%`, top: `${(-sy / side) * 100}%`, width: `${(dim.w / side) * 100}%`, height: `${(dim.h / side) * 100}%` };
  }
  return (
    <span className="cs-pic">
      {/* eslint-disable-next-line @next/next/no-img-element -- 使用者自己裝置裡的照片，不能經過別的處理 */}
      <img
        key={url}
        src={url}
        alt={alt}
        style={style}
        draggable={false}
        onLoad={(e) => setDim({ url, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
      />
    </span>
  );
}

type FieldProps = {
  label: string;
  value: string;
  max: number;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: React.ReactNode;
  warn?: React.ReactNode;
  hideLabel?: boolean;
  id?: string;
  autoComplete?: string;
  inputMode?: "text" | "tel";
  rows?: number;
};

type Box = HTMLInputElement | HTMLTextAreaElement;

/**
 * 字數滿了，瀏覽器會自己把後面切掉，不會說。交代「只能半顆」剛好被切掉就糟了，所以一定要講。
 * 貼上、語音、輸入法、拖進來、鍵盤上面的建議，都要抓得到。
 */
function useLimit(ref: React.RefObject<Box | null>, value: string, max: number) {
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    let base = 0; // 輸入法開始選字之前有幾個字
    let over = false; // 這一下塞不進去
    let picking = false; // 輸入法還在選字
    const rest = () => t.value.length - ((t.selectionEnd ?? 0) - (t.selectionStart ?? 0));
    const check = (now: number, add: string) => { if (add && now + add.replace(/\r\n/g, "\n").length > max) { over = true; setCut(true); } };
    const before = (e: Event) => {
      const { inputType = "", data, dataTransfer } = e as InputEvent;
      if (picking || !inputType.startsWith("insert") || inputType === "insertCompositionText") return;
      // Safari 滿格時給的是空字串，當作有一個字進不來
      check(rest(), data || dataTransfer?.getData("text/plain") || "\n");
    };
    const typed = (e: Event) => { if (!picking) check(rest(), (e as InputEvent).data ?? ""); };
    const start = () => { base = rest(); picking = true; };
    const end = (e: Event) => { picking = false; check(base, (e as CompositionEvent).data); };
    const input = () => {
      if (!over && !picking && t.value.length < max) setCut(false); // 自己刪短了，就不用再提醒
      over = false;
    };
    const paste = (e: Event) => check(rest(), (e as ClipboardEvent).clipboardData?.getData("text") ?? "");
    const on: [string, (e: Event) => void][] = [["beforeinput", before], ["textInput", typed], ["compositionstart", start], ["compositionend", end], ["paste", paste], ["input", input]];
    for (const [k, f] of on) t.addEventListener(k, f);
    return () => { for (const [k, f] of on) t.removeEventListener(k, f); };
  }, [ref, max]);
  const left = max - value.length;
  // iPhone 的語音輸入有時先切掉才通知，看不出來有沒有少，所以滿格一律講
  if (cut || left <= 0) {
    const end = letters(value).slice(-8).join("").trim();
    return { note: `${cut ? `太長了，只放得下 ${max} 個字，後面的沒有放進來。` : `寫滿 ${max} 個字了，再多放不進來。`}現在最後面是「${end}」，看有沒有斷掉。`, bad: true };
  }
  return { note: left <= max * 0.2 ? `還能寫 ${left} 個字` : "", bad: false };
}

function Wrap({ id, p, note, bad, children }: { id: string; p: FieldProps; note: string; bad: boolean; children: React.ReactNode }) {
  return (
    <div className="cs-field">
      <label htmlFor={id} className={p.hideLabel ? "sr-only" : "cs-label"}>
        {p.label}
      </label>
      {p.hint && (
        <p className="cs-hint" id={`${id}-h`}>
          {p.hint}
        </p>
      )}
      {children}
      {note && (
        <p className={bad ? "cs-alert" : "cs-count"} role={bad ? "alert" : "status"}>
          {note}
        </p>
      )}
      {p.warn}
    </div>
  );
}

// 有些瀏覽器的進階拼字檢查會把打的字送去雲端，全部關掉
const quiet = { autoCapitalize: "off", autoCorrect: "off", spellCheck: false } as const;

export function Line(p: FieldProps) {
  const auto = useId();
  const id = p.id ?? auto;
  const ref = useRef<HTMLInputElement>(null);
  const limit = useLimit(ref, p.value, p.max);
  return (
    <Wrap id={id} p={p} {...limit}>
      <input
        id={id}
        ref={ref}
        type="text"
        className="cs-input"
        value={p.value}
        maxLength={p.max}
        placeholder={p.placeholder}
        autoComplete={p.autoComplete ?? "off"}
        inputMode={p.inputMode}
        aria-describedby={p.hint ? `${id}-h` : undefined}
        onChange={(e) => p.onChange(e.target.value)}
        {...quiet}
      />
    </Wrap>
  );
}

/** 會跟著內容長高的文字框 */
export function Area(p: FieldProps) {
  const auto = useId();
  const id = p.id ?? auto;
  const ref = useRef<HTMLTextAreaElement>(null);
  const limit = useLimit(ref, p.value, p.max);
  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight + 4}px`;
  }, [p.value]);
  return (
    <Wrap id={id} p={p} {...limit}>
      <textarea
        id={id}
        ref={ref}
        rows={p.rows ?? 2}
        className="cs-input cs-area"
        value={p.value}
        maxLength={p.max}
        placeholder={p.placeholder}
        autoComplete="off"
        aria-describedby={p.hint ? `${id}-h` : undefined}
        onChange={(e) => p.onChange(e.target.value)}
        {...quiet}
      />
    </Wrap>
  );
}
