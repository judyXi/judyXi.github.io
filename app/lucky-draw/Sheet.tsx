"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

/** 從下面升上來的面板。用瀏覽器內建的 dialog：全螢幕也蓋得住，Esc、Tab 都照規矩 */
export default function Sheet({ title, onClose, children, narrow }: { title: string; onClose: () => void; children: React.ReactNode; narrow?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    // 有標記的輸入框直接能打字；其他面板焦點放在面板本身，手機才不會一打開就跳鍵盤
    (d.querySelector<HTMLElement>("[data-first]") ?? d).focus();
    const back = (e: Event) => {
      e.preventDefault();
      close.current();
    };
    d.addEventListener("cancel", back);
    return () => {
      d.removeEventListener("cancel", back);
      if (d.open) d.close();
    };
  }, []);
  return (
    <dialog ref={ref} className="ld-sheet" data-narrow={narrow ? "" : undefined} aria-labelledby={id} tabIndex={-1} onPointerDown={(e) => e.target === ref.current && onClose()}>
      <div>
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="ld-x" onClick={onClose} aria-label="關閉">
            <X size={24} aria-hidden="true" />
          </button>
        </header>
        <div className="ld-body">{children}</div>
      </div>
    </dialog>
  );
}
