"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Link2, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { artSrc } from "./art";
import { WU_COLOR, drawCard, toBlob } from "./card";
import { COLOR_OF, DISHES, ELEMENTS, type DishId } from "./dishes";
import { FATE_IDS, GAME_URL, encode, isDish, nameOf, pairUp, palaceOf, read, sauceLine, starsOf, type Boxed, type FateId } from "./fate";
import { DISH_LINES } from "./lines";
import { Say } from "./Say";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

const FILE_NAME = "便當命盤.png";
/** 結果頁剛出現先不收點擊；還在連點的話，要停手這麼久才開始收，最多等到 GATE_MAX_MS */
const GATE_MS = 700;
const GATE_QUIET_MS = 400;
const GATE_MAX_MS = 5000;
/** 同一顆按鈕，這麼短的時間內只算按一次 */
const TWICE_MS = 800;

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
/** 把結果卡畫出來。畫到一半換了別張，舊的那張直接丟掉 */
function useCard(b: Boxed) {
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState("");
  const key = encode(b);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { canvas, report } = await drawCard(b);
        const blob = await toBlob(canvas);
        const url = canvas.toDataURL("image/png");
        if (!live) return;
        setMade({ key, url, blob });
        setFailed("");
        window.dispatchEvent(new CustomEvent("bento-fate:card", { detail: { key, ...report } }));
      } catch {
        if (live) setFailed(key);
      }
    })();
    return () => {
      live = false;
    };
    // key 就是 b 的全部內容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { card: made?.key === key ? made : null, failed: failed === key };
}

/** children 是這一頁最重要的按鈕，緊接在卡片下面，不用捲就看得到 */
function CardPanel({ b, guest, children }: { b: Boxed; guest: boolean; children: React.ReactNode }) {
  const { card, failed } = useCard(b);
  const [note, setNote] = useState<{ text: string; open?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const words = useRef<HTMLParagraphElement>(null);
  const pressed = useRef({ what: "", at: 0 });
  /** 連點第二下。分享選單正在打開，再開一次會出錯，還會跳出「複製好了」 */
  const twice = (what: string) => {
    const [now, was] = [performance.now(), pressed.current];
    pressed.current = { what, at: now };
    return was.what === what && now - was.at < TWICE_MS;
  };
  // 說明出現在畫面外，看起來就像按了沒反應
  useEffect(() => {
    if (note) words.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [note]);
  const key = encode(b);
  const link = `${GAME_URL}?r=${key}`;
  const f = read(b);
  const alt = `${f.title}。口頭禪：${f.say}。${f.line}`;

  const file = useMemo(() => (card ? new File([card.blob], FILE_NAME, { type: "image/png" }) : null), [card]);
  const canShareFile = () => !!file && !!navigator.canShare?.({ files: [file] });

  /** 電腦和一般手機瀏覽器直接下載；iPhone 走分享選單才進得了相簿；App 內建瀏覽器給另開的辦法 */
  async function save(e: React.MouseEvent) {
    if (twice("save")) return e.preventDefault();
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
    if (twice("send")) return;
    const text = `${guest ? "有人" : "我"}是${f.title}，口頭禪是「${f.say}」。你也去夾一個便當，看你是什麼命：${link}`;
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
    <div className="bf-cardside">
      <div className="bf-cardbox" aria-busy={!card && !failed}>
        {card ? (
          // eslint-disable-next-line @next/next/no-img-element -- 現場畫出來的圖，不經過 next/image
          <img src={card.url} alt={alt} width={1080} height={1440} />
        ) : (
          <p role="status">{failed ? "這裡畫不出圖，下面的文字也可以截圖。" : "阿姨在寫蓋子…"}</p>
        )}
      </div>
      {children}
      <div className="bf-cardbtns">
        <a className="bf-btn bf-btn-dark" href={card?.url} download={FILE_NAME} onClick={save} aria-disabled={!card} role={card ? undefined : "link"}>
          <Download size={18} aria-hidden="true" />
          存圖片
        </a>
        <button type="button" className="bf-btn" onClick={send}>
          <Send size={17} aria-hidden="true" />
          傳給朋友
        </button>
      </div>
      <p className="bf-note" aria-live="polite" ref={words}>
        {note?.text ?? <span className="bf-touch">也可以長按圖片儲存。</span>}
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

/** 坐命的那一樣。飯沒有圖，就畫一碗 */
function Face({ id }: { id: FateId }) {
  // eslint-disable-next-line @next/next/no-img-element -- 去背插畫
  return <img src={artSrc(id)} alt="" width={400} height={264} loading="lazy" draggable={false} />;
}

/** 阿姨看到什麼。朋友的網址打開，看到的是朋友那一句 */
function Seen({ b }: { b: Boxed }) {
  const f = read(b);
  return (
    <>
      <h2>阿姨看到的</h2>
      <div className="bf-saw">
        {/* eslint-disable-next-line @next/next/no-img-element -- 去背插畫 */}
        <img src={artSrc("boss-side")} alt="" width={386} height={520} loading="lazy" draggable={false} />
        <p><Say text={f.saw} /><span className="bf-price"><Say text={f.priceLine} /></span></p>
      </div>
    </>
  );
}

/** 四個宮、五行、阿姨看到什麼 */
function Chart({ b }: { b: Boxed }) {
  const f = read(b);
  return (
    <>
      <h2>你的便當這樣看</h2>
      <ul className="bf-palaces">
        {f.palaces.map((p) => (
          <li key={p.cell} data-empty={!p.dishes.length || undefined}>
            <p className="bf-palace">
              <b>{palaceOf(p.cell).name}</b>
              <span>{palaceOf(p.cell).who}</span>
            </p>
            <div>
              <p className="bf-star">{starsOf(p)}</p>
              <p><Say text={p.line} /></p>
              {p.sauce && <p className="bf-soft"><Say text={sauceLine(p.cell)} /></p>}
            </div>
          </li>
        ))}
      </ul>

      <h2>{f.wuTitle}</h2>
      <ul className="bf-wu">
        {ELEMENTS.map((e) => (
          <li key={e} data-none={!f.wu[e] || undefined}>
            <b style={{ background: WU_COLOR[e] }}>{e}</b>
            <span>{COLOR_OF[e]}色 {f.wu[e]} 份</span>
          </li>
        ))}
      </ul>
      <p className="bf-line"><Say text={f.wuLine} /></p>

      <Seen b={b} />
    </>
  );
}

const Source = () => (
  <p className="bf-source">
    好玩而已，不是算命。宮位的名字借自《紫微斗數全書》，五色配五行出自《黃帝內經．素問》，相生相剋的順序出自《春秋繁露》。紫微斗數本來要看出生的年月日時，我們只看你夾了什麼；哪樣菜代表什麼，是我們自己編的。
  </p>
);

type Props = {
  mine: Boxed;
  /** 朋友的便當。從朋友的網址來玩才有 */
  pal: Boxed | null;
  /** 剛剛包好的，不是重新整理回來的 */
  fresh: boolean;
  got: readonly FateId[];
  /** 下一盒賣的菜 */
  next: readonly DishId[];
  sound: GameSound;
  onRestart: () => void;
};
export function ResultView({ mine, pal, fresh, got, next, sound, onRestart }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const gate = useRef<{ at: number; last: number } | null>(null);
  /** 想跳過動畫連點的人，會按到剛出現的按鈕，先擋下來 */
  function settle(e: React.MouseEvent) {
    const g = gate.current;
    // 靜音鈕不擋：聲音正在響，按了就要馬上安靜
    if (!g || (e.target as Element).closest("[aria-pressed]")) return;
    const now = e.timeStamp;
    // 上限用現在的時間算：就算瀏覽器給的點擊時間不準，也不會一直按不動
    if (performance.now() - g.at < GATE_MAX_MS && (now - g.at < GATE_MS || now - g.last < GATE_QUIET_MS)) {
      g.last = now;
      e.preventDefault();
      e.stopPropagation();
    } else gate.current = null;
  }
  // 要趕在畫面出來之前擋好，不然剛出現的那一瞬間還是按得到
  useLayoutEffect(() => {
    if (!fresh) return;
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
  }, [fresh]);

  const f = read(mine);
  const pair = pal && pairUp(mine, pal);
  /** 下一盒有、還沒坐過的，挑三樣講 */
  const news = next.filter((d) => !got.includes(d)).slice(0, 3);
  return (
    <section className="bf-result" onClickCapture={settle}>
      <div className="bf-row">
        <AllToolsLink className="bf-back" />
        <SoundButton sound={sound} className="bf-round" />
      </div>
      <div className="bf-cols">
        <CardPanel b={mine} guest={false}>
          <button type="button" className="bf-btn bf-btn-red" onClick={onRestart}>
            <RotateCcw size={19} aria-hidden="true" />
            再夾一個
          </button>
        </CardPanel>
        <div className="bf-story">
          <h1 ref={heading} tabIndex={-1}>
            <small>{isDish(f.id) ? `你的命宮放了${f.name}` : "你的命宮只有飯"}，你是</small>
            {f.title}
          </h1>
          <p className="bf-line"><Say text={f.line} /></p>
          {f.with.length > 0 && <p className="bf-soft"><Say text={`命宮裡還有${f.with.map((d) => DISHES[d].name).join("、")}，所以你有時候也會說「${DISH_LINES[f.with[0]].say}」${/[？！]$/.test(DISH_LINES[f.with[0]].say) ? "" : "。"}`} /></p>}
          {f.sauced && <p className="bf-soft"><Say text={sauceLine("ming")} /></p>}
          {pair && (
            <div className="bf-pair">
              <h2>跟朋友併桌：{pair.title}</h2>
              <p className="bf-two" aria-hidden="true">
                <span><Face id={f.id} />你</span>
                <span><Face id={read(pal).id} />朋友</span>
              </p>
              <p className="bf-line"><Say text={pair.line} /></p>
              <p><Say text={pair.swap} /></p>
            </div>
          )}
          <Chart b={mine} />

          <h2>{FATE_IDS.length} 種命，坐過 {got.length} 種</h2>
          <ul className="bf-all">
            {FATE_IDS.map((id) => (
              <li key={id} data-got={got.includes(id) || undefined} data-now={id === f.id || undefined}>
                <Face id={id} />
                {got.includes(id) ? nameOf(id) : <span className="sr-only">還沒坐過</span>}
              </li>
            ))}
          </ul>
          <div className="bf-more">
            {news.length > 0 && <p><Say text={`下一盒有${news.map((d) => DISHES[d].name).join("、")}，你${news.length > 1 ? "都" : ""}還沒坐過。`} /></p>}
            <button type="button" className="bf-btn bf-btn-red" onClick={onRestart}>
              <RotateCcw size={19} aria-hidden="true" />
              再夾一個
            </button>
          </div>
          <Source />
        </div>
      </div>
    </section>
  );
}

/** 朋友傳來的網址：先看朋友是什麼命，再換自己 */
export function Guest({ pal, ready, sound, onStart }: { pal: Boxed; ready: boolean; sound: GameSound; onStart: () => void }) {
  const f = read(pal);
  return (
    <section className="bf-result bf-guest">
      <div className="bf-row">
        <AllToolsLink className="bf-back" />
        <SoundButton sound={sound} className="bf-round" />
      </div>
      <div className="bf-cols">
        <CardPanel b={pal} guest>
          <button type="button" className="bf-btn bf-btn-red" onClick={onStart} disabled={!ready}>
            {ready ? "換我夾一個" : "阿姨在補菜…"}
          </button>
        </CardPanel>
        <div className="bf-story">
          <h1>
            <small>朋友夾了一個便當，是</small>
            {f.title}
          </h1>
          <p className="bf-line"><Say text={f.line} /></p>
          <Seen b={pal} />
          <p className="bf-hint"><Say text="換你夾幾樣菜，阿姨看一眼，就知道你是什麼命。夾完還會告訴你，兩個人併桌合不合。" /></p>
          <Source />
        </div>
      </div>
    </section>
  );
}
