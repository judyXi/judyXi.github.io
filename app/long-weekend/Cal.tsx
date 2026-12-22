"use client";

import { useState } from "react";
import { CalendarPlus, ExternalLink } from "lucide-react";
import { copyText, outside, usePlace } from "./hooks";

const BASE = "/long-weekend";

export function Out({ href, children, className = "lw-link" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <ExternalLink size={14} aria-hidden="true" />
      <span className="sr-only">（開新分頁）</span>
    </a>
  );
}

function save(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

type Props = {
  /** 網站上的固定檔案；沒有的話用 make 當場做 */
  file?: string;
  make?: () => string;
  google?: string;
  /** 存下來的檔名 */
  name: string;
  /** 換到手機瀏覽器時要回到哪裡，例如 ?n=5&m=long#plan */
  back: string;
  /** 要不要附「不會加」的步驟 */
  steps?: boolean;
};

const GOOGLE_HELP = "https://support.google.com/calendar/answer/37118?hl=zh-Hant&co=GENIE.Platform%3DDesktop";

function Steps() {
  return (
    <details className="lw-quotes">
      <summary>不會加？照這樣做</summary>
      <ul>
        <li>
          <b>iPhone</b>：用 Safari 開這頁，按「加進手機行事曆」，看到行程以後按加入。
        </li>
        <li>
          <b>Android</b>：按「加進 Google 日曆」，看一下日期，再按儲存。
        </li>
        <li>
          <b>電腦</b>：先按「加進手機行事曆」把檔案存下來。打開 Google 日曆的「設定」→「匯入及匯出」→「選擇電腦中的檔案」，選好要放哪一本，按「匯入」。
          <Out href={GOOGLE_HELP}>Google 官方說明</Out>
        </li>
        <li>加完點開行程看一次：日期對不對、通知有沒有開。</li>
      </ul>
    </details>
  );
}

/** 進行事曆的按鈕：手機行事曆＋Google 日曆 */
export function AddToCalendar({ file, make, google, name, back, steps = false }: Props) {
  const place = usePlace();
  const [copied, setCopied] = useState(false);
  const icon = <CalendarPlus size={18} aria-hidden="true" />;
  // 不加 download：手機瀏覽器才會直接問要不要加進行事曆
  const main = file ? (
    <a className="lw-btn lw-btn-main" href={`${BASE}/${file}`} onClick={(e) => place === "line" && (e.currentTarget.href = outside(`${BASE}/${file}`))}>
      {icon}
      加進手機行事曆
    </a>
  ) : place === "line" ? (
    // LINE 裡面存不了當場做的檔案，換到手機瀏覽器再按一次
    <a className="lw-btn lw-btn-main" href={`${BASE}${back}`} onClick={(e) => (e.currentTarget.href = outside(`${BASE}${back}`))}>
      {icon}
      換到手機瀏覽器再加
    </a>
  ) : (
    <button type="button" className="lw-btn lw-btn-main" onClick={() => make && save(make(), name)}>
      {icon}
      加進手機行事曆
    </button>
  );
  return (
    <div className="lw-cal">
      <div className="lw-cal-row">
        {main}
        {google && (
          <Out href={google} className="lw-btn">
            加進 Google 日曆
          </Out>
        )}
      </div>
      {place === "app" && (
        <p className="lw-tip">
          這個 App 裡可能打不開行事曆檔。點右上角選單的「用瀏覽器開啟」再按一次，或是
          <button type="button" className="lw-link" onClick={async () => setCopied(await copyText(`${window.location.origin}${BASE}${back}`))}>
            {copied ? "網址複製好了" : "複製網址"}
          </button>
          貼到 Safari、Chrome。
        </p>
      )}
      {steps && <Steps />}
    </div>
  );
}
