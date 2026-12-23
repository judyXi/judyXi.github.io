"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Link2, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { shapeSrc } from "./art";
import { drawCard, toBlob } from "./card";
import { FOUND_KM, GAME_TITLE, GAME_URL, ISLANDS, SHAPE_IDS, encode, judge, wetOf, type Drawing, type Report, type ShapeId } from "./game";
import { FLIPPED, ISLAND_HOMES, SHAPES, homeLine, islandLine, landLine, wetLine, whyLine } from "./lines";
import { Say } from "./Say";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

const FILE_NAME = "憑記憶畫台灣.png";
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

/** 這幾種本身就是台灣，不能說「像」 */
const NOT_LIKE: readonly ShapeId[] = ["taiwan", "flip", "lying"];
const quipOf = (r: Report) => (r.shape === "flip" && r.flip ? FLIPPED[r.flip] : SHAPES[r.shape].line);

type Made = { key: string; url: string; blob: Blob };
/** 把結果卡畫出來。畫到一半換了別張，舊的那張直接丟掉 */
function useCard(d: Drawing) {
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState("");
  const key = encode(d);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { canvas, report } = await drawCard(d);
        const blob = await toBlob(canvas);
        const url = canvas.toDataURL("image/png");
        if (!live) return;
        setMade({ key, url, blob });
        setFailed("");
        window.dispatchEvent(new CustomEvent("draw-taiwan:card", { detail: { key, ...report } }));
      } catch {
        if (live) setFailed(key);
      }
    })();
    return () => {
      live = false;
    };
    // key 就是 d 的全部內容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { card: made?.key === key ? made : null, failed: failed === key };
}

function CardPanel({ d, r, guest }: { d: Drawing; r: Report; guest: boolean }) {
  const { card, failed } = useCard(d);
  const [note, setNote] = useState<{ text: string; open?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const key = encode(d);
  const link = `${GAME_URL}?r=${key}`;
  const shape = SHAPES[r.shape];
  const wet = wetOf(r);
  const alt = `憑記憶畫的台灣：${shape.name}，${r.score.toFixed(1)} 分。${wetLine(wet)}`;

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
    const lost = wet.length === 0 ? "" : wet.length <= 2 ? `，還把${wet.join("和")}畫到海裡` : `，還把${wet[0]}等 ${wet.length} 個縣市畫到海裡`;
    const text = `${guest ? "有人" : "我"}憑記憶畫台灣，畫出${shape.one}，${r.score.toFixed(1)} 分${lost}。看看你家有沒有畫到：${link}`;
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
    <div className="dt-cardside">
      <div className="dt-cardbox" aria-busy={!card && !failed}>
        {card ? (
          // eslint-disable-next-line @next/next/no-img-element -- 現場畫出來的圖，不經過 next/image
          <img src={card.url} alt={alt} width={1080} height={1440} />
        ) : (
          <p role="status">{failed ? "這支手機畫不出圖，下面的文字也可以截圖。" : "貓在描海岸線…"}</p>
        )}
      </div>
      <div className="dt-cardbtns">
        <a className="dt-btn dt-btn-dark" href={card?.url} download={FILE_NAME} onClick={save} aria-disabled={!card} role={card ? undefined : "link"}>
          <Download size={18} aria-hidden="true" />
          存圖片
        </a>
        <button type="button" className="dt-btn" onClick={send}>
          <Send size={17} aria-hidden="true" />
          傳給朋友
        </button>
      </div>
      <p className="dt-note" aria-live="polite">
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

/** 選自己家，看畫到了沒 */
function Home({ r, guest }: { r: Report; guest: boolean }) {
  const [home, setHome] = useState<string | null>(null);
  const dry = r.counties.find((c) => c.n === home)?.dry ?? null;
  return (
    <section className="dt-home">
      <h2>你家有畫到嗎？</h2>
      <p className="dt-hint" aria-live="polite" data-on={!!home || undefined}>
        {home ? <Say text={homeLine(home, dry)} /> : guest ? "朋友畫的時候，不一定有想到你。選一下你家。" : "選一個縣市，看你有沒有畫到。"}
      </p>
      <ul className="dt-homes">
        {[...r.counties.map((c) => c.n), ...ISLAND_HOMES].map((n) => (
          <li key={n}>
            <button type="button" aria-pressed={n === home} onClick={() => setHome(n)}>
              {n}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Credits() {
  return (
    <p className="dt-credits">
      真的海岸線和縣市界線，用的是內政部國土測繪中心的
      <a href="https://data.gov.tw/dataset/7442" target="_blank" rel="noopener noreferrer">
        直轄市、縣市界線
      </a>
      （2025 年 3 月版，政府資料開放授權條款第 1 版），有簡化過。更遠和更小的島，這張圖放不下。
    </p>
  );
}

type Props = {
  drawing: Drawing;
  /** 這一次以前的最高分、第幾次畫 */
  before: number;
  plays: number;
  shapes: readonly ShapeId[];
  found: readonly number[];
  sound: GameSound;
  onRestart: () => void;
};
export function ResultView({ drawing, before, plays, shapes, found, sound, onRestart }: Props) {
  const r = judge(drawing);
  const heading = useRef<HTMLHeadingElement>(null);
  const gate = useRef<{ at: number; last: number } | null>(null);
  /** 快轉時連點，會按到剛出現的按鈕，先擋下來 */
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
  }, []);

  const better = r.score > before;
  return (
    <section className="dt-result" onClickCapture={settle}>
      <div className="dt-row">
        <AllToolsLink className="dt-back" />
        <SoundButton sound={sound} className="dt-round" />
      </div>
      <div className="dt-cols">
        <CardPanel d={drawing} r={r} guest={false} />
        <div className="dt-story">
          <h1 ref={heading} tabIndex={-1}>
            <small>{NOT_LIKE.includes(r.shape) ? "你畫出來的，" : "你畫的台灣，像"}</small>
            {SHAPES[r.shape].name}
          </h1>
          <p className="dt-how"><Say text={quipOf(r)} /></p>
          <p className="dt-best" data-new={better || undefined}>
            <b>{r.score.toFixed(1)}</b> 分
            <span>{better ? (before ? `破紀錄，上次最高 ${before.toFixed(1)}` : "先記下來，下次來破") : `最高 ${before.toFixed(1)}`}</span>
          </p>
          <ul className="dt-facts">
            <li>海岸線平均差 {r.off.toFixed(1)} 公里。</li>
            {whyLine(r.tilt, r.messy) && <li>{whyLine(r.tilt, r.messy)}</li>}
            <li>{landLine(r.extra, r.lost)}</li>
            {r.guess && <li>{islandLine(ISLANDS[r.guess.island].n, r.guess.km)}</li>}
          </ul>
          <button type="button" className="dt-btn dt-btn-gold" onClick={onRestart}>
            <RotateCcw size={19} aria-hidden="true" />
            {plays < 2 ? "看過答案了，再畫一次" : "再畫一次"}
          </button>

          <Home r={r} guest={false} />

          <h2>
            {SHAPE_IDS.length} 種台灣，畫過 {shapes.length} 種
          </h2>
          <ul className="dt-shapes">
            {SHAPE_IDS.map((s) => {
              const got = shapes.includes(s);
              return (
                <li key={s} data-got={got || undefined} data-now={s === r.shape || undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 去背插畫 */}
                  <img src={shapeSrc(s)} alt="" loading="lazy" />
                  {got ? SHAPES[s].name : "？？？"}
                </li>
              );
            })}
          </ul>

          <h2>
            離島找到 {found.length} 個
          </h2>
          <p className="dt-hint">點的地方差不到 {FOUND_KM} 公里，就算找到。每次問的不一樣。</p>
          <ul className="dt-isles">
            {ISLANDS.map((s, i) => (
              <li key={s.n} data-got={found.includes(i) || undefined}>
                {s.n}
              </li>
            ))}
          </ul>
          <Credits />
        </div>
      </div>
    </section>
  );
}

/** 朋友傳來的網址：先看他畫了什麼、自己家有沒有畫到，再換自己畫 */
export function Guest({ drawing, sound, onStart }: { drawing: Drawing; sound: GameSound; onStart: () => void }) {
  const r = judge(drawing);
  return (
    <section className="dt-result dt-guest">
      <div className="dt-row">
        <AllToolsLink className="dt-back" />
        <SoundButton sound={sound} className="dt-round" />
      </div>
      <div className="dt-cols">
        <CardPanel d={drawing} r={r} guest />
        <div className="dt-story">
          <h1>
            <small>{NOT_LIKE.includes(r.shape) ? "朋友畫出來的，" : "朋友畫的台灣，像"}</small>
            {SHAPES[r.shape].name}
          </h1>
          <p className="dt-how"><Say text={quipOf(r)} /></p>
          <Home r={r} guest />
          <button type="button" className="dt-btn dt-btn-gold" onClick={onStart}>
            換我畫
          </button>
          <p className="dt-hint"><Say text={`${GAME_TITLE}：一筆畫完，放手就算分。大概二十秒。`} /></p>
          <Credits />
        </div>
      </div>
    </section>
  );
}
