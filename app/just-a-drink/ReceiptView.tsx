"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Download, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { Clerk } from "./Art";
import { drawReceipt } from "./draw-receipt";
import { GAME_URL, SHOP_BRANCH, SHOP_NAME, missedOf, popsicleOf, queueOf, receiptOf, type Receipt, type Row, type State } from "./game";
import { Lineup, lineupCats } from "./Scene";

const FILE_NAME = "我只是想買個東西-收據.png";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 有些 App 內建瀏覽器不給用，改走舊方法
  }
  const from = document.activeElement as HTMLElement | null;
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  // 焦點還給原本那顆按鈕，用鍵盤的人才不會被丟回頁首
  from?.focus({ preventScroll: true });
  return ok;
}

/** 使用者自己關掉分享選單，或選單已經開著又按一次，都不用說什麼 */
const isQuiet = (err: unknown) => ["AbortError", "InvalidStateError"].includes((err as Error)?.name);

type Made = { url: string; file: File };

export default function ReceiptView({ s, onRestart, mute }: { s: State; onRestart: () => void; mute: ReactNode }) {
  const r = useMemo(() => receiptOf(s), [s]);
  const missed = useMemo(() => missedOf(s), [s]);
  const lineup = useRef<SVGSVGElement>(null);
  const [made, setMade] = useState<Made | "failed" | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    let live = true;
    let url = "";
    drawReceipt(r, lineup.current!.outerHTML, lineupCats(queueOf(s)))
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setMade({ url, file: new File([blob], FILE_NAME, { type: "image/png" }) });
      })
      .catch(() => live && setMade("failed"));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [r, s]);

  const pic = made && made !== "failed" ? made : null;
  const canShareFile = () => !!pic && !!navigator.canShare?.({ files: [pic.file] });

  // 電腦和 Android 直接下載；iPhone 下載會跑進「檔案」App，改開分享選單，選「儲存影像」才會進相簿
  async function save(e: React.MouseEvent) {
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!ios || !canShareFile()) return;
    e.preventDefault();
    try {
      await navigator.share({ files: [pic!.file] });
    } catch (err) {
      if (!isQuiet(err)) setNote("沒存成。長按上面的圖片，或直接截圖都可以。");
    }
  }

  async function send() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(canShareFile() ? { files: [pic!.file], text: r.share } : { text: r.share });
        return;
      } catch (err) {
        if (isQuiet(err)) return;
      }
    }
    setNote((await copyText(r.share)) ? "結果和網址都複製好了，貼上就能傳。" : `複製不了，請手動複製：${GAME_URL}`);
  }

  return (
    <section className="px-4 pb-14 pt-3 text-[#1F2B25] sm:px-8 sm:pt-8 lg:pb-20">
      <div className="mx-auto flex max-w-[30rem] items-start justify-between lg:max-w-5xl">
        <AllToolsLink className="-mt-1 mb-2 py-1 text-link sm:mb-4" />
        {mute}
      </div>
      <div className="mx-auto grid max-w-[30rem] gap-8 lg:max-w-5xl lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:gap-14">
        <div className="min-w-0">
          <h1 data-say="" tabIndex={-1} className="sr-only">
            結完帳了。{r.headline.join("，")}。
          </h1>
          {made === "failed" ? (
            <ReceiptText r={r} />
          ) : (
            <>
              <div className="jd-printer">
                {pic ? (
                  // eslint-disable-next-line @next/next/no-img-element -- 當場畫的圖，不經過 next/image
                  <img src={pic.url} alt={`收據：${r.headline.join("，")}`} className="jd-printed" />
                ) : (
                  <p>收據列印中…</p>
                )}
              </div>
              <ReceiptText r={r} hidden />
            </>
          )}
          <svg ref={lineup} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 240" width="1080" height="240" className="hidden" aria-hidden="true">
            <Lineup count={queueOf(s)} melt={popsicleOf(s)} drink={s.drink} hot={s.perks.includes("heat")} />
          </svg>
          <div className={`mt-4 grid gap-3 ${made === "failed" ? "" : "grid-cols-2"}`}>
            {pic ? (
              <a href={pic.url} download={FILE_NAME} onClick={save} className="jd-btn jd-dark">
                <Download size={18} aria-hidden="true" />
                存收據
              </a>
            ) : made === "failed" ? null : (
              <button type="button" disabled className="jd-btn jd-dark opacity-50">
                <Download size={18} aria-hidden="true" />
                存收據
              </button>
            )}
            <button type="button" onClick={send} className="jd-btn jd-no">
              <Send size={17} aria-hidden="true" />
              傳給朋友
            </button>
          </div>
          <p className="mt-2.5 text-center text-[0.9375rem] leading-relaxed text-muted" aria-live="polite">
            {note || (made === "failed" ? "這個瀏覽器畫不出圖片，直接截圖就好。" : "沒反應的話，長按圖片或直接截圖都可以。")}
          </p>
        </div>

        <div className="min-w-0 lg:pt-4">
          <div className="jd-clerk">
            <svg viewBox="-46 -126 92 126" aria-hidden="true">
              <Clerk mood="smile" />
            </svg>
            <p>
              <span className="sr-only">店員說：</span>
              其實我也不想問，是它規定的。
              <small>下次真的被問到，記得店員也是照著念。</small>
            </p>
          </div>

          {missed.length > 0 && (
            <div className="mt-7">
              <h2 className="text-[1.1875rem] font-bold leading-snug">這趟沒看到的</h2>
              <ul className="mt-2 grid gap-1.5 text-[1.0625rem] leading-relaxed">
                {missed.map((m) => (
                  <li key={m} className="flex gap-2.5">
                    <span aria-hidden="true" className="mt-[.65em] h-2 w-2 shrink-0 rounded-full bg-[#EC7352]" />
                    {m}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button type="button" onClick={onRestart} className="jd-btn jd-yes mt-5 w-full sm:w-auto sm:px-10">
            <RotateCcw size={18} aria-hidden="true" />
            再買一瓶
          </button>

          <p className="mt-8 border-t border-[#8C9A84]/40 pt-5 text-base leading-relaxed">
            還有時間的話，換你當主管：
            <Link href="/ai-oops" className="inline-flex min-h-11 items-center gap-1.5 font-bold text-link underline underline-offset-4">
              你的 AI 員工有多容易翻車？
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

/** 文字版收據：給螢幕報讀用，畫不出圖的時候就直接顯示 */
function ReceiptText({ r, hidden = false }: { r: Receipt; hidden?: boolean }) {
  const rows = (list: Row[]) =>
    list.map((x) => (
      <div key={x.label}>
        <dt>
          {x.label}
          {x.note && <small>{x.note}</small>}
        </dt>
        <dd>{x.value}</dd>
      </div>
    ));
  return (
    <div className={hidden ? "sr-only" : "jd-paper"}>
      <p>
        <b>{SHOP_NAME}</b>
        <small>{SHOP_BRANCH}</small>
      </p>
      <dl>
        {rows(r.goods)}
        <div className="jd-sum">
          <dt>合計</dt>
          <dd>{r.total} 元</dd>
        </div>
        {r.planned && rows([{ label: "本來只要", value: `${r.planned} 元` }])}
      </dl>
      <dl>{rows(r.trip)}</dl>
      {r.extras.length > 0 && (
        <>
          <p>
            <small>順便得到</small>
          </p>
          <dl>{rows(r.extras)}</dl>
        </>
      )}
      <p>
        <strong>{r.title}</strong>
        {r.comment}
      </p>
      <p>
        <small>本店不存在，收據不能報帳。</small>
      </p>
    </div>
  );
}
