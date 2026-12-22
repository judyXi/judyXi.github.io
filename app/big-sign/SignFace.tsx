"use client";

import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { LINE, fitSign, langOf, type Fit, type Measure } from "./fit";
import { HINTS } from "./phrases";
import type { Sign } from "./sign";

// 日文、韓文用手機內建的字型，漢字的寫法才對；其他跟網站同一套
const FONTS: Record<ReturnType<typeof langOf>, string> = {
  "zh-TW": '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif',
  en: '"Noto Sans TC","Helvetica Neue",Arial,sans-serif',
  ja: '"Hiragino Sans","Noto Sans JP","Yu Gothic","Meiryo","Noto Sans TC",sans-serif',
  ko: '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic","Noto Sans TC",sans-serif',
};
const fontOf = (text: string) => FONTS[langOf(text)];

let ctx: CanvasRenderingContext2D | null = null;
function measureWith(font: string): Measure {
  const seen = new Map<string, number>();
  return (text) => {
    let w = seen.get(text);
    if (w === undefined) {
      ctx ??= document.createElement("canvas").getContext("2d");
      if (!ctx) return Array.from(text).length;
      ctx.font = `700 100px ${font}`;
      // 多留 1%，免得四捨五入後剛好擠出去
      w = (ctx.measureText(text).width / 100) * 1.01;
      seen.set(text, w);
    }
    return w;
  };
}

export function fitFor(sign: Sign, width: number, height: number): Fit {
  return fitSign({
    text: sign.text,
    note: sign.note,
    width,
    height,
    measure: measureWith(fontOf(sign.text)),
    measureNote: measureWith(fontOf(sign.note)),
    hints: HINTS,
  });
}

// 網路字型晚到時，英文和數字的寬度會變，要重算一次
let fontTick = 0;
function onFonts(cb: () => void) {
  const f = document.fonts;
  if (!f) return () => {};
  let on = true;
  const bump = () => {
    fontTick++;
    cb();
  };
  f.addEventListener?.("loadingdone", bump);
  // 開始聽之前字型可能就到了，再補算一次
  f.ready?.then(() => on && bump());
  return () => {
    on = false;
    f.removeEventListener?.("loadingdone", bump);
  };
}
export const useFontTick = () => useSyncExternalStore(onFonts, () => fontTick, () => 0);

/** 牌面：在 width × height 裡把字放到最大。字的顏色跟外層一樣 */
export default function SignFace({ sign, width, height, onFit }: { sign: Sign; width: number; height: number; onFit?: (fit: Fit) => void }) {
  const tick = useFontTick();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 字型載完（tick 變了）要重算
  const fit = useMemo(() => fitFor(sign, width, height), [sign, width, height, tick]);
  const box = useRef<HTMLDivElement>(null);

  // 算完再量一次實際畫出來的大小，真的超出就等比縮小。
  // 手機把系統字級調大時，LINE 這類內建瀏覽器會把所有字再放大一次，不只變寬，也會變高
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const lines = el.querySelectorAll<HTMLElement>("[data-line]");
    let k = 1;
    el.style.setProperty("--k", "1");
    const check = () => {
      let wide = 0;
      for (const line of lines) wide = Math.max(wide, line.offsetWidth / k);
      const tall = (el.offsetHeight - fit.gap) / k;
      const room = Math.max(1, Math.max(height, fit.height) - fit.gap);
      const fits = Math.min(wide > width ? width / wide : 1, !fit.overflow && tall > room + 1 ? room / tall : 1);
      const next = Math.floor(fits * 1000) / 1000;
      if (Math.abs(next - k) < 0.004) return;
      k = next;
      el.style.setProperty("--k", String(k));
    };
    check();
    onFit?.(fit);
    // 字型換掉的那一刻，寬度會變，馬上再量
    const ro = new ResizeObserver(check);
    lines.forEach((l) => ro.observe(l));
    return () => ro.disconnect();
  }, [fit, width, height, onFit]);

  return (
    <div ref={box} className="bs-face">
      <p lang={langOf(sign.text)} style={{ fontFamily: fontOf(sign.text), fontSize: `calc(${fit.size}px * var(--k, 1))`, lineHeight: LINE }}>
        {fit.lines.map((l, i) => (
          <span key={i} className="bs-line">
            <span data-line="" dir="auto">
              {l || "\u00A0"}
            </span>
          </span>
        ))}
      </p>
      {fit.noteLines.length > 0 && (
        <p
          className="bs-note"
          lang={langOf(sign.note)}
          style={{ fontFamily: fontOf(sign.note), fontSize: `calc(${fit.noteSize}px * var(--k, 1))`, lineHeight: 1.35, marginTop: fit.gap }}
        >
          {fit.noteLines.map((l, i) => (
            <span key={i} className="bs-line">
              <span data-line="" dir="auto">
                {l || "\u00A0"}
              </span>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
