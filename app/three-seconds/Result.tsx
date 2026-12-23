"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Link2, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { USES, art, load } from "./art";
import { drawCard, fontReady, toBlob } from "./card";
import { GAME_URL, encodeShare, nextTier, tierOf, type Shared } from "./game";
import { BOX, LEVEL_IDS, type LevelId } from "./levels";
import { LINES } from "./lines";
import { posed } from "./pose";
import { Say } from "./Say";
import { paint } from "./scenes";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

const FILE_NAME = "三秒台灣.png";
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

const lastFail = (s: Shared) => s.fails[s.fails.length - 1];

type Made = { key: string; url: string; blob: Blob };
/** 把結果卡畫出來。畫到一半換了別張，舊的那張直接丟掉 */
function useCard(s: Shared) {
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState("");
  const key = encodeShare(s);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { canvas, report } = await drawCard(s);
        const blob = await toBlob(canvas);
        const url = canvas.toDataURL("image/png");
        if (!live) return;
        setMade({ key, url, blob });
        setFailed("");
        window.dispatchEvent(new CustomEvent("three-seconds:card", { detail: { key, ...report } }));
      } catch {
        if (live) setFailed(key);
      }
    })();
    return () => {
      live = false;
    };
    // key 就是 s 的全部內容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { card: made?.key === key ? made : null, failed: failed === key };
}

/** children 是這一頁最重要的按鈕，緊接在卡片下面，不用捲就看得到 */
function CardPanel({ s, guest, children }: { s: Shared; guest: boolean; children: React.ReactNode }) {
  const { card, failed } = useCard(s);
  const [note, setNote] = useState<{ text: string; open?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const words = useRef<HTMLParagraphElement>(null);
  // 說明出現在畫面外，看起來就像按了沒反應
  useEffect(() => {
    if (note) words.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [note]);
  const key = encodeShare(s);
  const link = `${GAME_URL}?r=${key}`;
  const f = lastFail(s);
  const alt = `在台灣撐了 ${s.n} 關，${tierOf(s.n).name}。最後敗給${LINES[f.id].foe}：${LINES[f.id].why[f.why]}`;

  const file = useMemo(() => (card ? new File([card.blob], FILE_NAME, { type: "image/png" }) : null), [card]);
  const canShareFile = () => !!file && !!navigator.canShare?.({ files: [file] });

  /** 電腦和一般手機瀏覽器直接下載；iPhone 走分享選單才進得了相簿；App 內建瀏覽器給另開的辦法 */
  async function save(e: React.MouseEvent) {
    const ua = navigator.userAgent;
    const ios = /iP(hone|ad|od)/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
    // 「; wv」是安卓各種 App 裡面的瀏覽器，下載通常沒有反應
    const inApp = / Line\/|FBAN|FBAV|Instagram|Barcelona|Threads|Twitter|; wv\)/i.test(ua);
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
        text: inApp && !line ? "這裡存不了圖。直接截圖，或從右上角選單改用瀏覽器打開再存。" : "長按圖片可以儲存。按了沒反應，就直接截圖。",
        open: line ? `${window.location.origin}${window.location.pathname}?r=${key}&openExternalBrowser=1` : undefined,
      });
    }
  }

  async function send() {
    const text = `${guest ? "有人" : "我"}在台灣撐了 ${s.n} 關，最後敗給${LINES[f.id].foe}。每關三秒，換你：${link}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(canShareFile() ? { files: [file!], text } : { text });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    setNote({ text: (await copyText(text)) ? "文字和網址複製好了，貼給朋友就行。" : `複製不了，請手動複製：${link}` });
  }

  async function copy() {
    if (await copyText(link)) setCopied(true);
    else setNote({ text: `複製不了，請手動複製：${link}` });
  }

  return (
    <div className="ts-cardside">
      <div className="ts-cardbox" aria-busy={!card && !failed}>
        {card ? (
          // eslint-disable-next-line @next/next/no-img-element -- 現場畫出來的圖，不經過 next/image
          <img src={card.url} alt={alt} width={1080} height={1440} />
        ) : (
          <p role="status">{failed ? "這裡畫不出圖，下面的文字也可以截圖。" : "貓在洗照片…"}</p>
        )}
      </div>
      {children}
      <div className="ts-cardbtns">
        <a className="ts-btn ts-btn-dark" href={card?.url} download={FILE_NAME} onClick={save} aria-disabled={!card} role={card ? undefined : "link"}>
          <Download size={18} aria-hidden="true" />
          存圖片
        </a>
        <button type="button" className="ts-btn" onClick={send}>
          <Send size={17} aria-hidden="true" />
          傳給朋友
        </button>
      </div>
      <p className="ts-note" aria-live="polite" ref={words}>
        {note?.text ?? "也可以長按圖片儲存。"}
        {note?.open && (
          <a href={note.open} target="_blank" rel="noopener noreferrer">
            用手機瀏覽器打開這張卡
          </a>
        )}
        <button type="button" onClick={copy}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />}
          {copied ? "網址複製好了" : "只複製網址"}
        </button>
      </p>
    </div>
  );
}

/** 一格小小的關卡畫面 */
function Thumb({ id, on }: { id: LevelId; on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void Promise.all([fontReady("福帳單放假回覆"), ...USES[id].map(load)]).then(() => {
      const cv = ref.current;
      const c = cv?.getContext("2d");
      if (!live || !cv || !c) return;
      const k = cv.width / BOX.w;
      c.setTransform(k, 0, 0, k, 0, (cv.height - BOX.h * k) * 0.6);
      const y = ((cv.height - BOX.h * k) * 0.6) / k;
      paint({ c, v: { x0: 0, y0: -y, x1: BOX.w, y1: cv.height / k - y }, art, clock: 0.62 }, id, posed(id, null));
    });
    return () => {
      live = false;
    };
  }, [id, on]);
  return on ? <canvas ref={ref} width={216} height={270} aria-hidden="true" /> : <i aria-hidden="true">？</i>;
}

type Props = {
  shared: Shared;
  /** 這一次以前的最高紀錄 */
  before: number;
  rival: number | null;
  passed: readonly LevelId[];
  sound: GameSound;
  onRestart: () => void;
};
export function ResultView({ shared, before, rival, passed, sound, onRestart }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const gate = useRef<{ at: number; last: number } | null>(null);
  /** 最後那一關連點，會按到剛出現的按鈕，先擋下來 */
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
  // 按鈕一放上去就要擋。用 useEffect 會等畫面畫完才開始擋，手機一忙，中間那一下就直接跳進下一局
  useLayoutEffect(() => {
    const now = performance.now();
    gate.current = { at: now, last: now };
  }, []);
  useEffect(() => {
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

  const { n } = shared;
  const tier = tierOf(n);
  const next = nextTier(n);
  const better = n > before;
  return (
    <section className="ts-result" onClickCapture={settle}>
      <div className="ts-row">
        <AllToolsLink className="ts-back" />
        <SoundButton sound={sound} className="ts-round" />
      </div>
      <div className="ts-cols">
        <CardPanel s={shared} guest={false}>
          <button type="button" className="ts-btn ts-btn-red" onClick={onRestart}>
            <RotateCcw size={19} aria-hidden="true" />
            再撐一次
          </button>
        </CardPanel>
        <div className="ts-story">
          <h1 ref={heading} tabIndex={-1}>
            <small>撐過 {n} 關，你是</small>
            {tier.name}
          </h1>
          <p className="ts-how"><Say text={tier.line} /></p>
          {next && <p className="ts-next">再撐 {next.from - n} 關，就是{next.name}。</p>}
          <p className="ts-best" data-new={(better && n > 0) || undefined}>
            <span>{n === 0 ? "先看懂再動手，下一次就會了" : better ? (before ? `破紀錄，上次最多 ${before} 關` : "先記下來，下次來破") : n === before ? "跟最高紀錄一樣，差一點" : `最多撐過 ${before} 關`}</span>
          </p>
          {rival !== null && (
            <p className="ts-rival">
              <Say text={n > rival ? `朋友撐了 ${rival} 關，你多 ${n - rival} 關。可以傳回去了。` : n === rival ? `朋友也是 ${rival} 關，平手。` : `朋友撐了 ${rival} 關，還差 ${rival - n} 關。`} />
            </p>
          )}

          <h2>拖鞋是這樣掉的</h2>
          <ol className="ts-fails">
            {shared.fails.map((f, i) => (
              <li key={i} data-last={i === shared.fails.length - 1 || undefined}>
                <b>{LINES[f.id].name}</b>
                <span><Say text={LINES[f.id].why[f.why]} /></span>
              </li>
            ))}
          </ol>

          <h2>{LEVEL_IDS.length} 件小事，過了 {passed.length} 件</h2>
          <ul className="ts-levels">
            {LEVEL_IDS.map((id) => (
              <li key={id} data-got={passed.includes(id) || undefined}>
                <Thumb id={id} on={passed.includes(id)} />
                {passed.includes(id) ? LINES[id].name : "還沒過"}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** 朋友傳來的網址：先看他敗給什麼，再換自己 */
export function Guest({ shared, ready, sound, onStart }: { shared: Shared; ready: boolean; sound: GameSound; onStart: () => void }) {
  const { n } = shared;
  const f = lastFail(shared);
  return (
    <section className="ts-result ts-guest">
      <div className="ts-row">
        <AllToolsLink className="ts-back" />
        <SoundButton sound={sound} className="ts-round" />
      </div>
      <div className="ts-cols">
        <CardPanel s={shared} guest>
          <button type="button" className="ts-btn ts-btn-red" onClick={onStart} disabled={!ready}>
            {ready ? "換我撐撐看" : "貓在穿拖鞋…"}
          </button>
        </CardPanel>
        <div className="ts-story">
          <h1>
            <small>朋友在台灣撐了 {n} 關，</small>
            敗給{LINES[f.id].foe}
          </h1>
          <p className="ts-how"><Say text={LINES[f.id].why[f.why]} /></p>
          <p className="ts-hint"><Say text="看到指令就動手，每件事三秒，越後面越快。三隻拖鞋掉光就結束，大概一分鐘。" /></p>
        </div>
      </div>
    </section>
  );
}
