"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Check, Copy, Mail } from "lucide-react";

type PkgId = "A" | "B" | "C" | "?";

const PKG_NAMES: Record<PkgId, string> = {
  A: "A｜表單與試算表自動化",
  B: "B｜小店一頁式網站",
  C: "C｜AI 工作流與筆記整理",
  "?": "還不確定，想先聊聊",
};

const HINTS: Record<PkgId, { now: string; volume: string }> = {
  A: { now: "例：客人私訊下單，我抄到筆記本，週三晚上再算數量", volume: "例：一週大約 30 張單／20 個預約" },
  B: { now: "例：只有 IG，客人常問營業時間和怎麼訂位", volume: "例：想放菜單 10 樣、3 張店內照片" },
  C: { now: "例：LINE、備忘錄、相簿各一堆，每週日晚上整理", volume: "例：一週大約 50 則訊息、10 張收據" },
  "?": { now: "例：每天最花時間的是回訊息和對帳", volume: "例：一週大約花 3 小時在這件事" },
};

// 從示範頁點「我也想要這個」過來時，網址會帶 ?pkg=A，先幫忙選好（靜態輸出時先當作沒帶）
const noSubscribe = () => () => {};
function readUrlPkg(): PkgId | null {
  const p = new URLSearchParams(window.location.search).get("pkg");
  return p === "A" || p === "B" || p === "C" ? p : null;
}

export default function InquiryBuilder({ email }: { email: string }) {
  const urlPkg = useSyncExternalStore(noSubscribe, readUrlPkg, () => null);
  const [picked, setPkg] = useState<PkgId | null>(null);
  const pkg: PkgId = picked ?? urlPkg ?? "A";
  const [shop, setShop] = useState("");
  const [now, setNow] = useState("");
  const [volume, setVolume] = useState("");
  const [when, setWhen] = useState("");
  const [copied, setCopied] = useState(false);

  const body = useMemo(
    () =>
      [
        "Judy 你好：",
        "",
        `我想詢問：${PKG_NAMES[pkg]}`,
        `・店名／行業：${shop.trim() || "（之後補）"}`,
        `・現在怎麼做：${now.trim() || "（之後補）"}`,
        `・大概的量：${volume.trim() || "（之後補）"}`,
        `・希望什麼時候開始用：${when.trim() || "（之後補）"}`,
        "",
        "（這封信沒有附客人的個資。）",
      ].join("\n"),
    [pkg, shop, now, volume, when],
  );
  const subject = `詢價｜${pkg === "?" ? "接案服務" : PKG_NAMES[pkg]}`;
  const mailto = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
    } catch {
      const t = document.createElement("textarea");
      t.value = `${subject}\n\n${body}`;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const field = "w-full rounded-xl border border-[#8C9A84]/40 bg-white px-3.5 py-2.5 text-base text-[#2D3A31] placeholder:text-[#8A9582] focus:border-[#C27B66]";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <p className="mb-2 text-base font-bold text-[#2D3A31]">想問哪一種？</p>
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="選套餐">
          {(Object.keys(PKG_NAMES) as PkgId[]).map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={pkg === k} onClick={() => setPkg(k)}>
              {PKG_NAMES[k]}
            </button>
          ))}
        </div>
        <label className="mb-1 block text-base font-bold text-[#2D3A31]" htmlFor="iq-shop">店名或行業</label>
        <input id="iq-shop" className={`${field} mb-4`} value={shop} onChange={(e) => setShop(e.target.value)} placeholder="例：社區甜點工作室" />
        <label className="mb-1 block text-base font-bold text-[#2D3A31]" htmlFor="iq-now">現在怎麼做？最想省掉哪一步？</label>
        <textarea id="iq-now" className={`${field} mb-4 min-h-[84px]`} value={now} onChange={(e) => setNow(e.target.value)} placeholder={HINTS[pkg].now} />
        <label className="mb-1 block text-base font-bold text-[#2D3A31]" htmlFor="iq-vol">大概的量</label>
        <input id="iq-vol" className={`${field} mb-4`} value={volume} onChange={(e) => setVolume(e.target.value)} placeholder={HINTS[pkg].volume} />
        <label className="mb-1 block text-base font-bold text-[#2D3A31]" htmlFor="iq-when">希望什麼時候開始用</label>
        <input id="iq-when" className={field} value={when} onChange={(e) => setWhen(e.target.value)} placeholder="例：一個月內、過年前" />
      </div>

      <div>
        <p className="mb-2 text-base font-bold text-[#2D3A31]">會寄出的內容（可以先看過）</p>
        <div className="rounded-2xl border border-[#8C9A84]/30 bg-white p-4 shadow-soft-sm">
          <p className="mb-2 text-sm text-muted">主旨：{subject}</p>
          <pre className="whitespace-pre-wrap break-words font-sans text-base leading-relaxed text-text">{body}</pre>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href={mailto}
            className="inline-flex items-center gap-2 rounded-full bg-[#2D3A31] px-6 py-3 text-base font-medium text-[#F9F8F4] transition-colors duration-300 hover:bg-[#C27B66]"
          >
            <Mail size={16} /> 用 Email 寄出
          </a>
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-2 rounded-full border border-[#2D3A31]/25 px-6 py-3 text-base font-medium text-[#2D3A31] transition-colors duration-300 hover:border-[#C27B66] hover:text-link"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "已複製" : "複製內容"}
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          按「用 Email 寄出」會打開你手機或電腦的郵件程式，內容已經填好，按送出才會寄。沒有反應的話，按「複製內容」，再寄到{" "}
          <a href={`mailto:${email}`} className="break-all text-link underline underline-offset-4">{email}</a>。
        </p>
      </div>
    </div>
  );
}
