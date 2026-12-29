"use client";

import { useSyncExternalStore } from "react";
import { Download as Arrow } from "lucide-react";
import { isInApp, isLine } from "../red-packet-cards/device";
import { IMG, PDF } from "./info";

const never = () => () => {};
type Where = "" | "line" | "app";
const where = (): Where => (isLine() ? "line" : isInApp() ? "app" : "");
const pictures = [
  { file: "free-breakfast.png", save: "coloring-breakfast.png", label: "早餐店圖片" },
  { file: "free-couplets.png", save: "coloring-couplets.png", label: "貼春聯圖片" },
];
const textLink = "inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4";

/** 按一下就下載。LINE 裡面存不了檔，網址後面加一段，LINE 就會換到手機的瀏覽器開 */
export default function Download() {
  const app = useSyncExternalStore<Where>(never, where, () => "");
  const out = app === "line" ? "?openExternalBrowser=1" : "";

  return (
    <div className="mt-5">
      <a
        href={PDF + out}
        download
        className="btn-botanical flex w-full items-center justify-center gap-2 rounded-full bg-[#2D3A31] px-8 py-4 text-lg font-medium text-[#F9F8F4] hover:bg-[#9E4F39] sm:inline-flex sm:w-auto"
      >
        <Arrow size={20} aria-hidden="true" />
        免費下載 2 頁 PDF
      </a>
      <p className="mt-2 text-base text-muted">A4・黑白就能印・不用留資料</p>
      <p className="flex flex-wrap items-center gap-x-4 text-base text-text">
        <span className="w-full sm:w-auto">打不開？改存圖片：</span>
        {pictures.map((p) => (
          <a key={p.file} href={`${IMG}/${p.file}${out}`} download={p.save} className={textLink}>{p.label}</a>
        ))}
      </p>
      {app && (
        <p className="text-base text-muted">
          {app === "line" ? "會換到手機的瀏覽器打開。沒反應的話，點角落的選單，選「使用預設瀏覽器開啟」。" : "在 App 裡面常常存不了。點角落的「⋯」，改用瀏覽器打開這一頁，再按一次。"}
        </p>
      )}
    </div>
  );
}
