"use client";

import { useEffect, useState } from "react";

// 只在改版預覽用（NEXT_PUBLIC_DESIGN_SWITCH=1）；選定後整個檔案刪掉
const OPTIONS = [
  { key: "font", label: "內文字體", values: [["sans", "黑體"], ["serif", "明體"]] },
  { key: "side", label: "文章側欄", values: [["right", "右邊"], ["left", "左邊"]] },
  { key: "cards", label: "文章卡片", values: [["grid", "格狀"], ["list", "橫列"]] },
] as const;

export default function PreviewSwitch() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Record<string, string>>({ font: "sans", side: "right", cards: "grid" });

  // 網址 ?font=serif 之類可以直接指定，其次用上次選的
  useEffect(() => {
    let saved: Record<string, string> = {};
    try { saved = JSON.parse(localStorage.getItem("design-preview") || "{}"); } catch {}
    const query = new URLSearchParams(window.location.search);
    for (const o of OPTIONS) {
      const v = query.get(o.key);
      if (v) saved[o.key] = v;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPicked((p) => ({ ...p, ...saved }));
  }, []);

  useEffect(() => {
    for (const [k, v] of Object.entries(picked)) document.documentElement.dataset[k] = v;
  }, [picked]);

  const pick = (key: string, value: string) => {
    const next = { ...picked, [key]: value };
    setPicked(next);
    try { localStorage.setItem("design-preview", JSON.stringify(next)); } catch {}
  };

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2">
      {open && (
        <div className="w-64 rounded-2xl border border-[#8C9A84]/40 bg-[#FFFEF9] p-4 shadow-soft-xl">
          {OPTIONS.map((o) => (
            <div key={o.key} className="mb-3 last:mb-0">
              <p className="text-sm text-muted">{o.label}</p>
              <div className="flex gap-2">
                {o.values.map(([v, text]) => (
                  <button key={v} type="button" aria-pressed={picked[o.key] === v} onClick={() => pick(o.key, v)} className="chip">
                    {text}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="chip shadow-soft-lg !border-[#C27B66]">
        預覽 A/B
      </button>
    </div>
  );
}
