"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { IMG } from "./info";

/** 過年本 12 頁，順序照 PDF。file 的號碼是 PDF 第幾頁（第 1 頁是封面） */
const pages = ["大掃除", "貼春聯", "逛年貨大街", "包水餃", "蒸年糕", "圍爐", "發紅包", "看電視", "看煙火", "走春", "搓湯圓", "提燈籠"].map((name, i) => ({ name, file: i + 2 }));
const FIRST = 4;
const round = "flex h-12 w-12 items-center justify-center rounded-full bg-[#2D3A31] text-[#F9F8F4] hover:bg-[#9E4F39]";

/* eslint-disable @next/next/no-img-element -- 靜態匯出沒有圖片最佳化，尺寸和格式都已經備好 */
export default function Preview() {
  const box = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const step = (n: number) => setAt((i) => ((i ?? 0) + n + pages.length) % pages.length);
  const shown = at === null ? null : pages[at];

  return (
    <div className="mt-4">
      {/* 沒展開的 8 張不放進畫面，就不會下載。大圖點了才載那一張 */}
      <ul id="ny-pages" className="grid grid-cols-4 gap-2 sm:gap-3" aria-label="台灣過年著色本內頁試看">
        {pages.slice(0, all ? pages.length : FIRST).map((p, i) => (
          <li key={p.file}>
            <button type="button" className="block w-full" aria-label={`放大看：${p.name}`} onClick={() => { setAt(i); box.current?.showModal(); }}>
              <img src={`${IMG}/ny-${p.file}.webp`} alt={`內頁預覽：${p.name}`} width={280} height={396} loading="lazy" className="h-auto w-full rounded-lg border border-[#8C9A84]/30 bg-white" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" aria-expanded={all} aria-controls="ny-pages" onClick={() => setAll(!all)} className="mt-1 inline-flex min-h-11 items-center text-base font-medium text-link underline underline-offset-4">
        {all ? "收起來" : `看全部 ${pages.length} 頁`}
      </button>

      <dialog
        ref={box}
        aria-label="放大看內頁"
        onClose={() => setAt(null)}
        onClick={(e) => e.target === box.current && box.current.close()}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); }}
        className="m-auto max-w-[min(94vw,34rem)] rounded-2xl bg-[#F9F8F4] p-3 backdrop:bg-black/70"
      >
        {shown && (
          <>
            <img src={`${IMG}/ny-big-${shown.file}.webp`} alt={shown.name} width={700} height={990} className="mx-auto h-auto max-h-[72dvh] w-auto max-w-full rounded-lg bg-white" />
            <div className="mt-3 flex items-center justify-between gap-2">
              <button type="button" aria-label="上一頁" onClick={() => step(-1)} className={round}><ChevronLeft aria-hidden="true" /></button>
              <p className="text-center text-base text-text">{shown.name}<br />{(at ?? 0) + 1} / {pages.length}</p>
              <button type="button" aria-label="下一頁" onClick={() => step(1)} className={round}><ChevronRight aria-hidden="true" /></button>
              <button type="button" aria-label="關閉" onClick={() => box.current?.close()} className={round}><X aria-hidden="true" /></button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
