"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

/** 只放一顆：手機叫出系統的分享（LINE、Threads 都在裡面），沒有的就複製連結 */
export default function ShareButton({ title, url }: { title: string; url: string }) {
  const [said, setSaid] = useState("");

  async function share() {
    // 電腦版瀏覽器也有系統分享，但跳出來的視窗沒有 LINE，複製連結比較快
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title, url }); return; }
      catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; }
    catch {
      const t = document.createElement("textarea");
      t.value = url;
      t.style.position = "fixed";
      document.body.appendChild(t);
      t.select();
      ok = document.execCommand("copy");
      t.remove();
    }
    setSaid(ok ? "連結複製好了，貼給朋友吧" : `複製不了，請長按這個網址：${url}`);
    if (ok) setTimeout(() => setSaid(""), 3000);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <button
        type="button"
        onClick={share}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#2D3A31]/25 bg-[#FFFEF9] px-5 text-base font-medium text-[#2D3A31] transition-colors hover:border-[#C27B66] hover:text-link"
      >
        {said ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />} 傳給朋友
      </button>
      <span role="status" className="break-all text-[0.9375rem] text-muted">{said}</span>
    </span>
  );
}
