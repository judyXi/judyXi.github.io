"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Link2, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { drawCard, toBlob } from "./card";
import {
  ENDINGS, ENDING_IDS, GAME_TITLE, GAME_URL, bestQuote, encodeShare, endingOf, quoteText, sceneOf, statsLine,
  type EndingId, type Quote, type Shared,
} from "./game";
import { Say } from "./Say";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

const FILE_NAME = "神明還沒吃完.png";
/** 結果頁剛出現先不收點擊；還在連點的話，要停手這麼久才開始收，最多等到 GATE_MAX_MS */
const GATE_MS = 700;
const GATE_QUIET_MS = 400;
const GATE_MAX_MS = 5000;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 有些 App 內建瀏覽器不給用，改走舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:-9999px";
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
  return ok;
}

type Made = { key: string; url: string; blob: Blob };

/** 把結果卡畫出來。畫到一半又換了別句，舊的那張直接丟掉 */
function useCard(shared: Shared) {
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState("");
  const key = encodeShare(shared);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { canvas, report } = await drawCard(shared);
        const blob = await toBlob(canvas);
        const url = canvas.toDataURL("image/png");
        if (!live) return;
        setMade({ key, url, blob });
        setFailed("");
        window.dispatchEvent(new CustomEvent("offering-cat:card", { detail: { key, ...report } }));
      } catch {
        if (live) setFailed(key);
      }
    })();
    return () => {
      live = false;
    };
    // key 就是 shared 的全部內容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { card: made?.key === key ? made : null, failed: failed === key };
}

/** children 是這一頁最重要的按鈕，緊接在卡片下面，不用捲就看得到 */
function CardPanel({ shared, guest, children }: { shared: Shared; guest: boolean; children: React.ReactNode }) {
  const { card, failed } = useCard(shared);
  const [note, setNote] = useState<{ key: string; text: string; open?: string } | null>(null);
  const [copied, setCopied] = useState("");
  const words = useRef<HTMLParagraphElement>(null);
  // 說明出現在畫面外，看起來就像按了沒反應
  useEffect(() => {
    if (note) words.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [note]);
  const ending = ENDINGS[endingOf(shared)];
  const key = encodeShare(shared);
  const link = `${GAME_URL}?r=${key}`;
  const shown = note?.key === key ? note : null;
  const alt = `${ending.title}。${ending.how}阿嬤說：「${sceneOf(shared).line}」${statsLine(shared)}。`;

  const file = useMemo(() => (card ? new File([card.blob], FILE_NAME, { type: "image/png" }) : null), [card]);
  const canShareFile = () => !!file && !!navigator.canShare?.({ files: [file] });

  /** 電腦和一般手機瀏覽器直接下載；iPhone 走分享選單才進得了相簿；App 內建瀏覽器給另開的辦法 */
  async function save(e: React.MouseEvent) {
    const ua = navigator.userAgent;
    const ios = /iP(hone|ad|od)/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
    const inApp = / Line\/|FBAN|FBAV|Instagram|Barcelona|Threads/i.test(ua);
    if ((ios || inApp) && canShareFile()) {
      e.preventDefault();
      try {
        await navigator.share({ files: [file!] });
        return;
      } catch (err) {
        // 自己關掉選單就不用處理；打不開選單的，往下給別的辦法
        if ((err as Error).name === "AbortError") return;
      }
    }
    if (ios || inApp) {
      e.preventDefault();
      const line = / Line\//i.test(ua);
      setNote({
        key,
        text: inApp && !line ? "這裡存不了圖。直接截圖，或從右上角選單改用瀏覽器打開再存。" : "長按圖片可以儲存。按了沒反應，就直接截圖。",
        open: line ? `${window.location.origin}${window.location.pathname}?r=${key}&openExternalBrowser=1` : undefined,
      });
    }
  }

  async function send() {
    const did = shared.dishes ? `偷吃了 ${shared.bites} 口` : "一口都沒吃到";
    const text = guest
      ? `阿嬤在拜拜，有隻貓${did}，結局是「${ending.title}」。${link}`
      : `阿嬤在拜拜，我${did}，結局是「${ending.title}」。換你伸手：${link}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(canShareFile() ? { files: [file!], text } : { text });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    setNote({ key, text: (await copyText(text)) ? "文字和網址複製好了，貼給朋友就行。" : `複製不了，請手動複製：${link}` });
  }

  async function copy() {
    if (await copyText(link)) setCopied(key);
    else setNote({ key, text: `複製不了，請手動複製：${link}` });
  }

  return (
    <div className="oc-cardside">
      <div className="oc-cardbox" aria-busy={!card && !failed}>
        {card ? (
          // eslint-disable-next-line @next/next/no-img-element -- 現場畫出來的圖，不經過 next/image
          <img src={card.url} alt={alt} width={1080} height={1440} />
        ) : (
          <p role="status">{failed ? "這裡畫不出圖，下面的文字也可以截圖。" : "貓在蓋手印…"}</p>
        )}
      </div>
      {children}
      <div className="oc-cardbtns">
        <a className="oc-btn oc-btn-dark" href={card?.url} download={FILE_NAME} onClick={save} aria-disabled={!card} role={card ? undefined : "link"}>
          <Download size={18} aria-hidden="true" />
          存圖片
        </a>
        <button type="button" className="oc-btn" onClick={send}>
          <Send size={17} aria-hidden="true" />
          傳給朋友
        </button>
      </div>
      <p className="oc-note" aria-live="polite" ref={words}>
        {shown?.text ?? "也可以長按圖片儲存。"}
        {shown?.open && (
          <a href={shown.open} target="_blank" rel="noopener noreferrer">
            用手機瀏覽器打開這張卡
          </a>
        )}
        <button type="button" onClick={copy}>
          {copied === key ? <Check size={15} aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />}
          {copied === key ? "網址複製好了" : "只複製網址"}
        </button>
      </p>
    </div>
  );
}

const quoteCode = (quote: Quote) => encodeShare({ bites: 0, dishes: 0, lucky: 0, caught: 0, touched: false, quote });

type Props = {
  last: { shared: Shared; quotes: Quote[]; before: number };
  ends: readonly EndingId[];
  sound: GameSound;
  onRestart: () => void;
  store: (result: string, quotes: string[], before: number) => void;
};
/** before 是這一局以前的最高紀錄 */
export function ResultView({ last, ends, sound, onRestart, store }: Props) {
  const { quotes, before } = last;
  const [pick, setPick] = useState(() => {
    const now = last.shared.quote;
    const at = now ? quotes.findIndex((q) => quoteCode(q) === quoteCode(now)) : -1;
    return at >= 0 ? at : bestQuote(quotes);
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const shared: Shared = { ...last.shared, quote: quotes[pick] ?? last.shared.quote };
  const id = endingOf(shared);
  const ending = ENDINGS[id];
  const key = encodeShare(shared);

  // 換一句也要記得，重新整理後還是同一張
  useEffect(() => {
    store(key, quotes.map(quoteCode), before);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const gate = useRef<{ at: number; last: number } | null>(null);
  /** 香燒完時手還按著，會按到剛出現的按鈕，先擋下來 */
  function settle(e: React.MouseEvent) {
    const g = gate.current;
    if (!g) return;
    const now = e.timeStamp;
    // 上限用現在的時間算：就算瀏覽器給的點擊時間不準，也不會一直按不動
    if (performance.now() - g.at < GATE_MAX_MS && (now - g.at < GATE_MS || now - g.last < GATE_QUIET_MS)) {
      g.last = now;
      e.preventDefault();
      e.stopPropagation();
    } else gate.current = null;
  }
  useEffect(() => {
    const now = performance.now();
    gate.current = { at: now, last: now };
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
    // 空白鍵還按著就到結果頁，瀏覽器會一直往下捲，等放開再說
    const hold = (e: KeyboardEvent) => {
      if (e.repeat) e.preventDefault();
      else off();
    };
    const off = () => {
      window.removeEventListener("keydown", hold);
      window.removeEventListener("keyup", off);
    };
    window.addEventListener("keydown", hold);
    window.addEventListener("keyup", off);
    return off;
  }, []);

  return (
    <section className="oc-result" onClickCapture={settle}>
      <div className="oc-row">
        <AllToolsLink className="oc-back" />
        <SoundButton sound={sound} className="oc-round" />
      </div>
      <div className="oc-cols">
        <CardPanel shared={shared} guest={false}>
          <button type="button" className="oc-btn oc-btn-gold" onClick={onRestart}>
            <RotateCcw size={19} aria-hidden="true" />
            再偷一次
          </button>
        </CardPanel>
        <div className="oc-story">
          <h1 ref={heading} tabIndex={-1}>
            <small>今天的結局</small>
            {ending.title}
          </h1>
          <p className="oc-how"><Say text={ending.how} /></p>
          <p className="oc-best" data-new={shared.bites > before || undefined}>
            吃了 <b>{shared.bites}</b> 口
            <span>{shared.bites > before ? (before ? `破紀錄，以前最多 ${before} 口` : "先記下來，下次來破") : before > 0 && `最多吃過 ${before} 口`}</span>
          </p>
          <p className="oc-stats">
            裝招財貓 {shared.lucky} 次，被抓 {shared.caught} 次
          </p>

          {quotes.length > 0 && (
            <>
              <h2>阿嬤對著招財貓說</h2>
              <p className="oc-hint">點一句，換它上結果卡。</p>
              <ul className="oc-quotes">
                {quotes.map((q, i) => (
                  <li key={quoteCode(q)}>
                    <button type="button" aria-pressed={i === pick} onClick={() => setPick(i)}>
                      <Say text={quoteText(q) ?? ""} />
                      {i === pick && <em>在卡片上</em>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h2>
            {ENDING_IDS.length} 種結局，看過 {ends.length} 種
          </h2>
          <ul className="oc-ends">
            {ENDING_IDS.map((e) => (
              <li key={e} data-got={ends.includes(e) || undefined} data-now={e === id || undefined}>
                {ends.includes(e) ? ENDINGS[e].title : "？？？"}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** 朋友傳來的網址：先看他的結果卡，再換自己伸手 */
export function Guest({ shared, ready, sound, onStart }: { shared: Shared; ready: boolean; sound: GameSound; onStart: () => void }) {
  const ending = ENDINGS[endingOf(shared)];
  return (
    <section className="oc-result oc-guest">
      <div className="oc-row">
        <AllToolsLink className="oc-back" />
        <SoundButton sound={sound} className="oc-round" />
      </div>
      <div className="oc-cols">
        <CardPanel shared={shared} guest>
          <button type="button" className="oc-btn oc-btn-gold" onClick={onStart} disabled={!ready}>
            {ready ? "換我伸手" : "貓在暖身…"}
          </button>
        </CardPanel>
        <div className="oc-story">
          <h1>
            <small>朋友家的貓</small>
            {ending.title}
          </h1>
          <p className="oc-how"><Say text={ending.how} /></p>
          <p className="oc-stats">{statsLine(shared)}</p>
          <p className="oc-hint"><Say text={`${GAME_TITLE}：阿嬤在拜拜，桌上有雞。按住就伸手，放開就裝成招財貓。`} /></p>
        </div>
      </div>
    </section>
  );
}
