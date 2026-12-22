"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Link2, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { embedCats } from "./art/cats";
import { EndingScene } from "./art/Endings";
import { Relative } from "./art/People";
import { drawCard, toBlob } from "./card";
import {
  ENDINGS, ENDING_IDS, GAME_TITLE, GAME_URL, encodeShare, shareOf, starOf, statsLine, tell,
  type EndingId, type Game, type Shared,
} from "./game";
import { Phrases } from "./Phrases";
import { PEOPLE, RIDER } from "./questions";
import { CREDITS } from "./sound/credits";

const FILE_NAME = "除夕圍爐戰報.png";
/** 結果頁剛出現先不收點擊；還在連點的話，要停手這麼久才開始收，最多等到 GATE_MAX_MS */
const GATE_MS = 700;
const GATE_QUIET_MS = 400;
const GATE_MAX_MS = 2500;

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

/** 把結果卡畫出來。畫的順序如果被後面的蓋過去，舊的那張直接丟掉 */
function useCard(shared: Shared, art: React.RefObject<HTMLDivElement | null>) {
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState("");
  const key = encodeShare(shared);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [scene, face] = [...(art.current?.querySelectorAll("svg") ?? [])].map((s) => new XMLSerializer().serializeToString(s));
        const { canvas, report } = await drawCard(shared, { scene: await embedCats(scene), face });
        const blob = await toBlob(canvas);
        const url = canvas.toDataURL("image/png");
        if (!live) return;
        setMade({ key, url, blob });
        setFailed("");
        window.dispatchEvent(new CustomEvent("relatives:card", { detail: { key, ...report } }));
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

function CardPanel({ shared, guest }: { shared: Shared; guest: boolean }) {
  const art = useRef<HTMLDivElement>(null);
  const { card, failed } = useCard(shared, art);
  const [note, setNote] = useState<{ key: string; text: string; open?: string } | null>(null);
  const [copied, setCopied] = useState("");
  const ending = ENDINGS[shared.ending];
  const told = tell(shared);
  const key = encodeShare(shared);
  const link = `${GAME_URL}?r=${key}`;
  const shown = note?.key === key ? note : null;
  const alt = `${ending.title}。${ending.how}${PEOPLE[told.who].name}問：「${told.ask}」回答：「${told.say}」${told.after}${statsLine(shared)}。`;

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
    const text = guest
      ? `除夕圍爐，撐過 90 秒。這桌的結局是「${ending.title}」。${link}`
      : `除夕圍爐，我的下場是「${ending.title}」。換你坐下：${link}`;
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
    <div className="rl-cardside">
      <div className="rl-cardbox" aria-busy={!card && !failed}>
        {card ? (
          // eslint-disable-next-line @next/next/no-img-element -- 現場畫出來的圖，不經過 next/image
          <img src={card.url} alt={alt} width={1080} height={1440} />
        ) : (
          <p role="status">{failed ? "這支手機畫不出圖，下面的文字版也可以截圖。" : "正在寫戰報…"}</p>
        )}
      </div>
      <div ref={art} hidden>
        <EndingScene id={shared.ending} />
        <svg xmlns="http://www.w3.org/2000/svg" viewBox={told.who === "kid" ? "40 82 120 120" : "34 24 132 132"} width="240" height="240">
          <Relative who={told.who} look={told.mood} />
        </svg>
      </div>
      <div className="rl-cardbtns">
        <a
          className="rl-btn rl-btn-main"
          href={card?.url}
          download={FILE_NAME}
          onClick={save}
          aria-disabled={!card}
          role={card ? undefined : "link"}
        >
          <Download size={18} aria-hidden="true" />
          存圖片
        </a>
        <button type="button" className="rl-btn" onClick={send}>
          <Send size={17} aria-hidden="true" />
          傳給朋友
        </button>
      </div>
      <p className="rl-note" aria-live="polite">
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

/** before 是這一局以前的最高連擊 */
export function Result({ game, ends, before, onRestart }: { game: Game; ends: readonly EndingId[]; before: number; onRestart: () => void }) {
  const [pick, setPick] = useState(() => starOf(game));
  const heading = useRef<HTMLHeadingElement>(null);
  const shared = shareOf(game, pick);
  const ending = ENDINGS[shared.ending];

  const gate = useRef<{ at: number; last: number } | null>(null);
  /** 倒數歸零時手還在連點，會按到剛出現的「傳給朋友」或回總頁的連結，先擋下來 */
  function settle(e: React.MouseEvent) {
    const g = gate.current;
    if (!g) return;
    // 看手指點下去的時間；手機很卡、晚一點才處理到也擋得住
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

  return (
    <section className="rl-result" onClickCapture={settle}>
      <AllToolsLink className="rl-back" />
      <div className="rl-cols">
        <CardPanel shared={shared} guest={false} />
        <div className="rl-story">
          <h1 ref={heading} tabIndex={-1}>
            <small>今年的下場</small>
            {ending.title}
          </h1>
          <p className="rl-more"><Phrases text={ending.more} /></p>
          <p className="rl-stats">
            {statsLine(shared)}
            <br />
            桌上和氣剩 {Math.round(game.peace)}，自己理智剩 {Math.round(game.calm)}
            {game.siege && (
              <>
                <br />
                全桌圍攻 {game.siege.total} 句，擋下 {game.siege.hits} 句
              </>
            )}
            {game.bell && (
              <>
                <br />
                {RIDER}問 {game.bell.total} 句，擋下 {game.bell.hits} 句
              </>
            )}
          </p>
          <p className="rl-best" data-new={game.best > before || undefined}>
            最高 <b>{game.best}</b> 連擊
            <span>{game.best > before ? (before ? `破紀錄了，上次是 ${before}` : "先記下來，下次來破") : `你的紀錄是 ${before}`}</span>
          </p>
          <button type="button" className="rl-btn rl-btn-red" onClick={onRestart}>
            <RotateCcw size={18} aria-hidden="true" />
            再圍一次爐
          </button>

          <h2>今晚實錄</h2>
          <p className="rl-hint">點一題，換它上結果卡。{game.quick > 0 && "連問的短句沒有列進來。"}</p>
          <ol className="rl-log">
            {game.log.map((e, i) => {
              const t = tell(e);
              return (
                <li key={i}>
                  <button type="button" aria-pressed={i === pick} onClick={() => setPick(i)}>
                    <span className="rl-log-q">
                      <b>{PEOPLE[t.who].name}</b>
                      <Phrases text={t.ask} />
                    </span>
                    <span className="rl-log-a" data-quiet={t.quiet || undefined}><Phrases text={t.say} /></span>
                    <span className="rl-log-z"><Phrases text={t.after} /></span>
                    {i === pick && <em>在卡片上</em>}
                  </button>
                </li>
              );
            })}
          </ol>

          <h2>十種下場，看過 {ends.length} 種</h2>
          <ul className="rl-ends">
            {ENDING_IDS.map((id) => (
              <li key={id} data-got={ends.includes(id) || undefined} data-now={id === shared.ending || undefined}>
                {ends.includes(id) ? ENDINGS[id].title : "？？？"}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Credits />
    </section>
  );
}

function Credits() {
  return (
    <p className="rl-credit">
      {CREDITS.map((c) => (
        <span key={c.url}>
          {c.what}：
          <a href={c.url} target="_blank" rel="noopener noreferrer">{c.name}</a>
          {c.by}
        </span>
      ))}
      <span>都是 CC0，剪過、調過音量。</span>
    </p>
  );
}

/** 朋友傳來的網址：先看他的結果卡，再換自己坐下 */
export function Guest({ shared, ready, onStart }: { shared: Shared; ready: boolean; onStart: () => void }) {
  const ending = ENDINGS[shared.ending];
  return (
    <section className="rl-result rl-guest">
      <AllToolsLink className="rl-back" />
      <div className="rl-cols">
        <CardPanel shared={shared} guest />
        <div className="rl-story">
          <h1>
            <small>有人剛從這桌下來</small>
            {ending.title}
          </h1>
          <p className="rl-more"><Phrases text={ending.guest ?? ending.more} /></p>
          <p className="rl-stats">{statsLine(shared)}</p>
          <button type="button" className="rl-btn rl-btn-red" onClick={onStart} disabled={!ready}>
            換我坐下
          </button>
          <p className="rl-hint"><Phrases text={`${GAME_TITLE}：親戚一直問，選一句回他，撐過 90 秒。`} /></p>
        </div>
      </div>
    </section>
  );
}
