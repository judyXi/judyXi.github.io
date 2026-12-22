"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ImageDown, Share2 } from "lucide-react";
import { drawPlan, headline } from "./draw";
import { usePlace } from "./hooks";
import type { Break } from "./plan";

type Pic = { url: string; file: File; high: number };

/** 做成圖片。直接顯示在頁面上，App 裡不能下載時還能長按存 */
export function PictureButton({ breaks }: { breaks: Break[] }) {
  const place = usePlace();
  const [pic, setPic] = useState<Pic | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "fail">("idle");
  const url = useRef<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);

  const make = async () => {
    if (state === "busy") return;
    setState("busy");
    try {
      const { blob, high } = await drawPlan(breaks);
      if (!alive.current) return;
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(blob);
      setPic({ url: url.current, file: new File([blob], "2027連假.png", { type: "image/png" }), high });
      setState("idle");
    } catch {
      if (alive.current) setState("fail");
    }
  };
  const canShare = pic !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [pic.file] });
  return (
    <>
      <button type="button" className="lw-btn" onClick={make} disabled={state === "busy"}>
        <ImageDown size={18} aria-hidden="true" />
        {state === "busy" ? "畫圖中…" : "存成圖片"}
      </button>
      <span className="sr-only" aria-live="polite">
        {pic ? "圖片做好了，在下面" : ""}
      </span>
      {state === "fail" && <p className="lw-tip lw-wide">圖片沒畫成功，可能是網路斷了。連上再按一次，或先截圖。</p>}
      {pic && (
        <div className="lw-pic">
          {/* eslint-disable-next-line @next/next/no-img-element -- 當場畫的圖，沒有網址可以最佳化 */}
          <img src={pic.url} width={1080} height={pic.high} alt={headline(breaks).filter(Boolean).join("，")} />
          <p>{place === "web" ? "按下載，或長按圖片存起來。" : "長按圖片就能存。這個 App 不給存的話，截圖也可以。"}</p>
          <div className="lw-cal-row">
            {place === "web" && (
              <a className="lw-btn" href={pic.url} download="2027連假.png">
                <Download size={18} aria-hidden="true" />
                下載
              </a>
            )}
            {canShare && (
              <button
                type="button"
                className="lw-btn"
                onClick={() => {
                  // 自己關掉分享視窗也會丟錯，不用理
                  navigator.share({ files: [pic.file] }).catch(() => undefined);
                }}
              >
                <Share2 size={18} aria-hidden="true" />
                傳給別人
              </button>
            )}
            <button type="button" className="lw-btn" onClick={() => setPic(null)}>
              收起來
            </button>
          </div>
        </div>
      )}
    </>
  );
}
