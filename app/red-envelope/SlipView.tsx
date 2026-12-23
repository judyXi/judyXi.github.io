"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { saveImage, type SaveHow } from "./device";
import { slipText, type Slip } from "./money";
import { FILE_NAME, SIZE, makeSlip, type Made } from "./slip-image";

const SAID: Record<SaveHow, string> = {
  shared: "",
  cancelled: "",
  downloaded: "圖開始下載了。沒看到的話，在圖上按右鍵或長按也能存。",
  hold: "這裡不能直接存。長按圖片試試，沒反應就截圖。",
};

/** 整個畫面只有小抄：拿給櫃台看的時候，名單不會露出來 */
export default function SlipView({ slip, onClose }: { slip: Slip; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState("");
  const busy = useRef(false);
  const text = slipText(slip);

  useEffect(() => {
    let live = true;
    makeSlip(slip).then((m) => live && setMade(m), () => live && setFailed(true));
    return () => { live = false; };
    // text 就是 slip 的全部內容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // 用 layout effect：要趁小抄還在畫面上時關掉，游標才會回到原本按的那顆按鈕
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const from = document.activeElement as HTMLElement | null;
    try {
      el.showModal();
    } catch {
      el.setAttribute("open", ""); // 很舊的手機沒有 showModal，靠樣式蓋滿整頁
    }
    document.documentElement.classList.add("re-locked");
    return () => {
      document.documentElement.classList.remove("re-locked");
      if (el.open) el.close();
      from?.focus?.({ preventScroll: true });
    };
  }, []);

  async function onSave() {
    if (!made || busy.current) return;
    busy.current = true;
    let how: SaveHow = "hold";
    try {
      how = await saveImage(made.blob, FILE_NAME);
    } catch { /* 存不了就教長按 */ }
    setNote(SAID[how]);
    // 連點好幾下，也只下載一張
    window.setTimeout(() => { busy.current = false; }, how === "downloaded" ? 1500 : 0);
  }

  return (
    <dialog ref={box} className="re-view" aria-label="給櫃台看的換鈔小抄" onCancel={(e) => { e.preventDefault(); onClose(); }} onClose={onClose}>
      <div className="re-view-in">
        <div className="re-view-pic" aria-busy={!made && !failed}>
          {made ? (
            // eslint-disable-next-line @next/next/no-img-element -- 現場畫出來的圖
            <img src={made.src} width={SIZE.w} height={SIZE.h} alt={text} />
          ) : failed ? (
            <p className="re-view-plain">{text}</p>
          ) : (
            <p role="status">畫小抄中…</p>
          )}
        </div>
        <div className="re-view-bar">
          <p role="status">{note || (failed ? "這個瀏覽器畫不出圖，直接把上面這段給櫃台看。" : "拿給櫃台看這張就好，沒有名字和每包多少。")}</p>
          <div>
            <button type="button" className="re-btn re-btn-line" onClick={onClose}><ArrowLeft size={18} aria-hidden="true" />回名單</button>
            {!failed && <button type="button" className="re-btn re-btn-gold" onClick={onSave} aria-disabled={!made}><Download size={18} aria-hidden="true" />存成圖</button>}
          </div>
        </div>
      </div>
    </dialog>
  );
}
