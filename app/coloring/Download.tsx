"use client";

import { useSyncExternalStore } from "react";
import { Download as Arrow } from "lucide-react";
import { isInApp, isLine } from "../red-packet-cards/device";

const never = () => () => {};
type Where = "" | "line" | "app";
const where = (): Where => (isLine() ? "line" : isInApp() ? "app" : "");

const solid = "bg-[#2D3A31] text-[#F9F8F4] hover:bg-[#9E4F39]";
const outline = "border border-[#2D3A31]/35 text-[#2D3A31] hover:border-[#9E4F39] hover:text-link";

/**
 * 按一下就下載。LINE 裡面存不了檔，網址後面加一段，LINE 就會換到手機的瀏覽器開。
 * image 是打不開 PDF 時改存的圖片（只有 1 頁的才給）
 */
export default function Download({ href, label, quiet = false, image }: { href: string; label: string; quiet?: boolean; image?: { src: string; save: string; label: string } }) {
  const app = useSyncExternalStore<Where>(never, where, () => "");
  const out = app === "line" ? "?openExternalBrowser=1" : "";

  return (
    <div className="min-w-0">
      <a
        href={href + out}
        download
        className={`btn-botanical flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-7 py-3 text-lg font-medium sm:inline-flex sm:w-auto ${quiet ? outline : solid}`}
      >
        <Arrow size={20} aria-hidden="true" />
        {label}
      </a>
      {image && (
        <p className="text-base text-text">
          打不開？
          <a href={image.src + out} download={image.save} className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4">{image.label}</a>
        </p>
      )}
      {app && (
        <p className="mt-2 text-base text-muted">
          {app === "line" ? "會換到手機的瀏覽器打開。沒反應的話，點角落的選單，選「使用預設瀏覽器開啟」。" : "在 App 裡面常常存不了。點角落的「⋯」，改用瀏覽器打開這一頁，再按一次。"}
        </p>
      )}
    </div>
  );
}
