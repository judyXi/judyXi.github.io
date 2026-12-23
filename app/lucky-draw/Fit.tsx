"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

// 把字排到格子裡最大。先量字寬、自己決定在哪裡換行，才能保證長名字和怪字都不會被切掉。

const LINE = 1.16;
const DENSE = /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF\u{20000}-\u{3FFFF}]|\p{Extended_Pictographic}/u;
const CLOSE = /^[，。、！？：；）」』】》…,.!?:;)\]]+$/;

/** 照人眼看到的一個字一個字切，表情符號不會被切開 */
export function letters(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) return Array.from(new Intl.Segmenter("zh-TW", { granularity: "grapheme" }).segment(text), (s) => s.segment);
  return Array.from(text);
}
/** 台上最多放這麼寬（以中文字計，英數一個算 0.6），超過就用刪節號。完整的名字在得獎名單裡還是看得到 */
export function clip(text: string, max: number): string {
  const all = letters(text);
  const wide = (c: string) => (DENSE.test(c) ? 1 : 0.6);
  let room = max;
  if (all.every((c) => (room -= wide(c)) >= 0)) return text;
  room = max - 1;
  return all.filter((c) => (room -= wide(c)) >= 0).join("").trimEnd() + "…";
}

/** 「拉夫拉斯・巴力克」這種名字，換行只換在中間那一點 */
const DOT = /[・·‧•]/;
function tokens(text: string): string[] {
  if (DOT.test(text)) return text.match(/[^・·‧•]+[・·‧•]*|[・·‧•]+/g) ?? [text];
  const out: string[] = [];
  let word = "";
  const flush = () => {
    if (word) out.push(word);
    word = "";
  };
  for (const c of letters(text)) {
    if (c === " " || (c === "-" && word)) {
      word += c;
      flush();
    } else if (CLOSE.test(c) && (word || out.length)) {
      if (word) word += c;
      else out[out.length - 1] += c;
    } else if (DENSE.test(c)) {
      flush();
      out.push(c);
    } else word += c;
  }
  flush();
  return out;
}

let pen: CanvasRenderingContext2D | null = null;
let family = "";
const widths = new Map<string, number>();
/** 這段字在 1px 字級時有多寬 */
function measure(text: string): number {
  const old = widths.get(text);
  if (old !== undefined) return old;
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return text.length;
  family ||= getComputedStyle(document.body).fontFamily;
  pen.font = `700 100px ${family}`;
  const w = pen.measureText(text).width / 100;
  if (widths.size > 6000) widths.clear();
  widths.set(text, w);
  return w;
}

/** 這段字有幾個中文字寬 */
export const ems = (text: string) => measure(text);
/** 這個名字最多排幾行。中文名字不拆，英文全名、族語名字才換行，後排才看得清楚 */
export const nameLines = (name: string) => (letters(name).length > 7 ? 3 : 1);

export type Laid = { size: number; lines: string[] };
export function layout(text: string, w: number, h: number, maxLines: number): Laid {
  let best: Laid = { size: 0, lines: [text] };
  if (!(w > 0 && h > 0) || !text) return best;
  let parts = tokens(text);
  // 一個英文單字就比格子寬很多，才准從中間切
  if (parts.some((t) => measure(t) > (measure(text) / maxLines) * 1.5) && letters(text).length > 14) parts = letters(text);
  const pack = (limit: number) => {
    const lines: string[] = [];
    let line = "";
    for (const t of parts) {
      if (line && measure((line + t).trimEnd()) > limit + 0.001) {
        lines.push(line.trimEnd());
        line = t;
      } else line += t;
    }
    lines.push(line.trimEnd());
    return lines;
  };
  const longest = Math.max(...parts.map((t) => measure(t.trimEnd())));
  const all = measure(text);
  for (let n = 1; n <= maxLines; n++) {
    let lo = longest;
    let hi = all;
    if (n > 1) {
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (pack(mid).length <= n) hi = mid;
        else lo = mid;
      }
    }
    const lines = pack(hi);
    const wide = Math.max(...lines.map(measure));
    const size = Math.min((w / wide) * 0.985, h / (lines.length * LINE));
    // 行數少的比較好讀，要大上兩成才值得多一行
    if (size > best.size * (n > 1 ? 1.2 : 1)) best = { size, lines };
  }
  return best;
}

// 網路字型晚到的話，字寬會變，要重新量
let tick = 0;
const fontSubs = new Set<() => void>();
function onFonts() {
  widths.clear();
  tick++;
  fontSubs.forEach((f) => f());
}
function subscribe(f: () => void) {
  if (!fontSubs.size) document.fonts?.addEventListener?.("loadingdone", onFonts);
  fontSubs.add(f);
  return () => {
    fontSubs.delete(f);
    if (!fontSubs.size) document.fonts?.removeEventListener?.("loadingdone", onFonts);
  };
}
export const useFontTick = () => useSyncExternalStore(subscribe, () => tick, () => 0);
/** 先把等一下會出現的字都抓下來，揭曉的那一刻才不會跳一下 */
export function preloadGlyphs(text: string) {
  const chars = Array.from(new Set(text)).join("").slice(0, 4000);
  if (chars) document.fonts?.load?.(`700 40px ${getComputedStyle(document.body).fontFamily}`, chars).catch(() => {});
}

/** 量格子大小 */
export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setBox((b) => (Math.abs(b.w - el.clientWidth) < 1 && Math.abs(b.h - el.clientHeight) < 1 ? b : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

/** 填滿外框的大字 */
export function Fit({ text, lines = 1, max = 60, cap = Infinity, className = "" }: { text: string; lines?: number; max?: number; cap?: number; className?: string }) {
  const [ref, box] = useBox<HTMLDivElement>();
  useFontTick();
  const shown = clip(text, max);
  const fit = layout(shown, box.w, box.h, lines);
  const size = Math.min(fit.size, cap);
  return (
    <div ref={ref} className={`ld-fit ${className}`}>
      {size > 0 && (
        <span style={{ fontSize: size, lineHeight: LINE }} data-fit>
          {fit.lines.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </span>
      )}
    </div>
  );
}
