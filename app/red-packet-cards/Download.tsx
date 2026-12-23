"use client";

import { useState, useSyncExternalStore } from "react";
import { Download as Arrow } from "lucide-react";
import { isInApp, isLine } from "./device";
import { PDF, PNG } from "./info";
import Phrases from "./Phrases";

const never = () => () => {};
type Where = "" | "line" | "app";
const where = (): Where => (isLine() ? "line" : isInApp() ? "app" : "");

/** 點下去直接開 PDF。LINE 裡面開不了，網址後面加一段，LINE 就會換到手機的瀏覽器開 */
export default function Download({ dark = false, brief = false }: { dark?: boolean; brief?: boolean }) {
  const app = useSyncExternalStore<Where>(never, where, () => "");
  const [offline, setOffline] = useState(false);
  const out = app === "line" ? "?openExternalBrowser=1" : "";

  function check(e: React.MouseEvent) {
    const off = navigator.onLine === false;
    if (off) e.preventDefault();
    setOffline(off);
  }

  return (
    <div className="rpc-get" data-dark={dark || undefined}>
      <a className="rpc-btn rpc-btn-main" href={PDF + out} onClick={check}>
        <Arrow size={22} aria-hidden="true" />
        免費下載 PDF
      </a>
      {!brief && <p className="rpc-get-more">
        <span>一頁 A4，黑白就能印。</span><a href={PNG + out} onClick={check}>打不開？改用圖片</a>
      </p>}
      {app === "line" && <p className="rpc-get-more"><Phrases>會換到手機的瀏覽器打開。沒反應的話，點角落的選單，選「使用預設瀏覽器開啟」。</Phrases></p>}
      {app === "app" && <p className="rpc-get-more"><Phrases>在 App 裡面，PDF 常常打不開或存不了。點角落的「⋯」，改用瀏覽器打開這一頁，再按一次。</Phrases></p>}
      <p role="status" className="rpc-get-off">{offline ? "現在沒有網路，連上再按一次。" : ""}</p>
    </div>
  );
}
