"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Maximize, Minimize, Pencil, RotateCw } from "lucide-react";
import SignFace, { fitFor, useFontTick } from "./SignFace";
import type { Fit } from "./fit";
import { SIGN_PATH, encodeSign, styleOf, type Sign } from "./sign";
import { canFullscreen, enterFullscreen, isLine, leaveFullscreen, useFullscreen, useView, useWakeLock, type Wake } from "./device";

const BAR_MS = 4000;
/** 別人傳來的牌多留一下，讓人看完「字是誰打的」 */
const BAR_MS_RECEIVED = 8000;

const WAKE_TEXT: Record<Wake, string> = {
  wait: "",
  on: "螢幕會保持亮著",
  off: "螢幕可能會自己變暗，快暗時點一下",
  none: "這個瀏覽器沒辦法讓螢幕一直亮，快暗時點一下",
};

/** 舉牌：整個畫面只有字。點一下叫出按鈕，過幾秒自己收起來 */
export default function SignView({ sign, received, onClose }: { sign: Sign; received: boolean; onClose: () => void }) {
  const view = useView();
  const { wake, retry } = useWakeLock();
  const full = useFullscreen();
  const [sideways, setSideways] = useState(false);
  const [bar, setBar] = useState(true);
  // 剛打開、轉向時字要直接到位；只有按鈕收起、叫回來那一下才用滑的
  const [glide, setGlide] = useState(false);
  const [fsFail, setFsFail] = useState(false);
  const [fit, setFit] = useState<Fit | null>(null);
  const [barH, setBarH] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const { bg, fg } = styleOf(sign.style);

  const showBar = useCallback(() => {
    setBar(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      // 用鍵盤操作的人還停在按鈕上，就先別收
      if (barRef.current?.querySelector(":focus-visible")) return;
      setGlide(true);
      setBar(false);
    }, received ? BAR_MS_RECEIVED : BAR_MS);
  }, [received]);

  // 進來、全螢幕切換、亮屏狀態變了，都把按鈕叫出來，讓人看到現在的實際狀態
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 要跟著外部狀態重新計時
    showBar();
  }, [showBar, full, wake]);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible") showBar();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.clearTimeout(timer.current);
    };
  }, [showBar]);

  // 蓋住整頁：後面的東西點不到，畫面邊緣和網址列也染成牌子的顏色
  useLayoutEffect(() => {
    document.getElementById("bs-boot")?.classList.remove("on");
    const html = document.documentElement;
    const others = document.querySelectorAll<HTMLElement>("body > :is(header, aside, footer)");
    const y = window.scrollY;
    others.forEach((el) => (el.inert = true));
    html.classList.add("bs-open");
    root.current?.focus({ preventScroll: true });
    return () => {
      others.forEach((el) => (el.inert = false));
      html.classList.remove("bs-open");
      leaveFullscreen();
      window.scrollTo({ top: y, behavior: "instant" });
    };
  }, []);
  useLayoutEffect(() => {
    const html = document.documentElement;
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = bg;
    document.head.appendChild(meta);
    html.style.setProperty("--bs-edge", bg);
    return () => {
      meta.remove();
      html.style.removeProperty("--bs-edge");
    };
  }, [bg]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "Tab" || e.key === "Enter" || e.key === " ") showBar();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose, showBar]);

  const upright = !!view && view.h > view.w;
  const turned = sideways && upright;
  const w = view ? (turned ? view.h : view.w) : 0;
  const h = view ? (turned ? view.w : view.h) : 0;
  const pad = Math.max(10, Math.min(w, h) * 0.035);
  const innerW = Math.max(1, w - pad * 2);
  const innerH = Math.max(1, h - pad * 2);
  const wideBar = w > 560;

  // 說明文字會變長變短、字型會晚到，按鈕列的高度要一直跟著量
  const shown = !!view;
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const read = () => setBarH(el.offsetHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown]);

  // 按鈕出現時，整塊字移到按鈕上方的正中間，放不下才縮小；換行位置不變
  const block = Math.min(fit?.height ?? 0, innerH);
  const room = h - barH - pad * 1.5;
  const k = bar && fit && !fit.overflow ? Math.min(1, room / Math.max(1, block)) : 1;
  const lift = bar && fit && !fit.overflow ? barH / 2 : 0;

  // 轉橫字會大多少，直接算給人看
  const tick = useFontTick();
  const [gain, setGain] = useState(1);
  useEffect(() => {
    if (!view || !upright) return;
    const now = fitFor(sign, view.w - pad * 2, view.h - pad * 2).size;
    const wide = fitFor(sign, view.h - pad * 2, view.w - pad * 2).size;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 要等瀏覽器量完字寬
    setGain(wide / now);
  }, [sign, view, upright, pad, tick]);

  async function toggleFull() {
    showBar();
    if (full) return leaveFullscreen();
    setFsFail(!(await enterFullscreen()));
  }

  function tapStage() {
    if (wake !== "on") retry();
    setGlide(true);
    if (bar) {
      window.clearTimeout(timer.current);
      setBar(false);
    } else showBar();
  }

  const status = [fsFail && "瀏覽器不讓網頁放到全螢幕", WAKE_TEXT[wake]].filter(Boolean).join("，");

  return (
    <div
      ref={root}
      className="bs-view"
      role="dialog"
      aria-modal="true"
      aria-label="大字牌"
      tabIndex={-1}
      style={{ background: bg, color: fg }}
      data-bar={bar ? "on" : "off"}
      data-wake={wake}
      data-style={sign.style}
    >
      {view && (
        <div
          className="bs-stage"
          data-turned={turned || undefined}
          style={{
            width: w,
            height: h,
            transform: turned ? `translate(${view.left + view.w}px, ${view.top}px) rotate(90deg)` : `translate(${view.left}px, ${view.top}px)`,
          }}
          onClick={tapStage}
        >
          <div className={fit?.overflow ? "bs-roll" : "bs-center"} data-turned={turned || undefined} style={{ padding: pad, paddingBottom: fit?.overflow ? barH + pad : pad }}>
            <div className="bs-block" data-glide={glide || undefined} onTransitionEnd={() => setGlide(false)} style={{ transform: `translateY(${-lift}px) scale(${k})` }}>
              <SignFace sign={sign} width={innerW} height={innerH} onFit={setFit} />
            </div>
          </div>
          <div ref={barRef} className="bs-bar" data-wide={wideBar || undefined} style={fit?.overflow ? { background: bg } : undefined} onClick={(e) => e.stopPropagation()} onPointerDown={showBar} onFocus={showBar}>
            <p className="bs-status" role="status">
              {received && <><b>牌上的字是傳連結給你的人打的，</b><b>不是網站公告。</b> </>}
              {status && <span>{status}。</span>} <span>點螢幕可收起或叫回按鈕。</span>
              {upright && !sideways && gain > 1.25 && <> <span>轉橫拿，字變 {gain.toFixed(1)} 倍大。</span></>}
              {received && isLine() && (
                <>
                  {" "}
                  <a href={`${SIGN_PATH}?openExternalBrowser=1${encodeSign(sign)}`}>改用瀏覽器開，字會更大</a>
                </>
              )}
            </p>
            <div className="bs-buttons">
              <button type="button" onClick={onClose}>
                <Pencil size={18} aria-hidden="true" />
                {received ? "做我的牌" : "改字"}
              </button>
              {upright && (
                <button
                  type="button"
                  aria-pressed={sideways}
                  onClick={() => {
                    setSideways(!sideways);
                    showBar();
                  }}
                >
                  <RotateCw size={18} aria-hidden="true" />
                  {sideways ? "轉回直的" : "轉橫"}
                </button>
              )}
              {canFullscreen() && (
                <button type="button" onClick={toggleFull}>
                  {full ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
                  {full ? "離開全螢幕" : "全螢幕"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
