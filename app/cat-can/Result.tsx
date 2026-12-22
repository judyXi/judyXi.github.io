"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Link2, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { MEAT, Tally } from "./art";
import { drawCard, toBlob } from "./card";
import { CATS, SEATS, catImage } from "./cats";
import { GAME_TITLE, GAME_URL, encodeShared, endingOf, fairness, isFair, plateName, reasonOf, sharedOf, storyOf, storyOfPlate, tallyOf, versusFriend, versusLast, worstOf, type Game, type Served } from "./game";
import type { LastGame } from "./CatCan";
import { Phrases } from "./Phrases";
import { pathOf } from "./slice";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

const FILE_NAME = "四隻貓分罐頭.png";
/** 結果頁剛出現先不收點擊；還在連劃的話，要停手這麼久才開始收，最多等到 GATE_MAX_MS */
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

type Made = { key: number; url: string; file: File };

function Card({ game, pick, link }: { game: Game; pick: number; link: string }) {
  const [made, setMade] = useState<Made | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  const [note, setNote] = useState<{ text: string; open?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const { log } = game;
  const story = useMemo(() => (log[pick] ? storyOfPlate(log[pick]) : null), [log, pick]);
  const ending = useMemo(() => endingOf(log), [log]);

  // 換一盤就重畫。慢的那張如果晚到，直接丟掉
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { canvas, report } = await drawCard(game, story);
        const file = new File([await toBlob(canvas)], FILE_NAME, { type: "image/png" });
        const url = canvas.toDataURL("image/png");
        if (!live) return;
        setMade({ key: pick, url, file });
        window.dispatchEvent(new CustomEvent("cat-can:card", { detail: { pick, ...report } }));
      } catch {
        if (live) setFailed(pick);
      }
    })();
    return () => {
      live = false;
    };
  }, [game, story, pick]);

  const card = made?.key === pick ? made : null;
  const canShareFile = () => !!card && !!navigator.canShare?.({ files: [card.file] });

  /** 電腦和一般手機瀏覽器直接下載；iPhone 走分享選單才進得了相簿；App 內建瀏覽器給另開的辦法 */
  async function save(e: React.MouseEvent) {
    if (!card) return e.preventDefault();
    const ua = navigator.userAgent;
    const ios = /iP(hone|ad|od)/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
    const inApp = / Line\/|FBAN|FBAV|Instagram|Barcelona|Threads/i.test(ua);
    if (!ios && !inApp) return;
    e.preventDefault();
    if (canShareFile()) {
      try {
        await navigator.share({ files: [card.file] });
        return;
      } catch (err) {
        // 自己關掉選單就不用處理；打不開選單的，往下給別的辦法
        if ((err as Error).name === "AbortError") return;
      }
    }
    const line = / Line\//i.test(ua);
    setNote({
      text: inApp && !line ? "這裡存不了圖，直接截圖最快。想存圖檔，下次從右上角選單改用瀏覽器打開再玩。" : "長按圖片可以儲存。按了沒反應，就直接截圖。",
      open: line ? `${window.location.origin}${window.location.pathname}?openExternalBrowser=1` : undefined,
    });
  }

  async function send() {
    const text = `我分罐頭的下場是「${ending.title}」。同一組罐頭，換你切：${link}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(canShareFile() ? { files: [card!.file], text } : { text });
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

  const alt = `${ending.title}。${ending.line}${story ? `${plateName(story.plate)}。${reasonOf(story)}` : ""}${tallyOf(log).map((t) => `${CATS[t.cat].name}${t.grudges ? `記了 ${t.grudges} 筆` : "沒意見"}`).join("，")}。`;

  return (
    <div className="cc-cardside">
      <div className="cc-cardbox" aria-busy={!card && failed !== pick}>
        {card ? (
          // eslint-disable-next-line @next/next/no-img-element -- 現場畫出來的圖，不經過 next/image
          <img src={card.url} alt={alt} width={1080} height={1440} />
        ) : (
          <p role="status">{failed === pick ? "這支手機畫不出圖，下面的記仇簿也可以截圖。" : "貓正在寫記仇簿…"}</p>
        )}
      </div>
      <div className="cc-cardbtns">
        <a className="cc-btn cc-btn-main" href={card?.url} download={FILE_NAME} onClick={save} aria-disabled={!card} role={card ? undefined : "link"}>
          <Download size={18} aria-hidden="true" />
          存圖片
        </a>
        <button type="button" className="cc-btn" onClick={send}>
          <Send size={17} aria-hidden="true" />
          傳給朋友
        </button>
      </div>
      <p className="cc-note" aria-live="polite">
        {note?.text ?? "也可以長按圖片儲存。"}
        {note?.open && (
          <a href={note.open} target="_blank" rel="noopener noreferrer">
            下一局改用手機瀏覽器玩
          </a>
        )}
        <button type="button" onClick={copy}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />}
          {copied ? "網址複製好了" : "只複製同一組罐頭的網址"}
        </button>
      </p>
    </div>
  );
}

/** 那盤切成什麼樣子，縮成一小張 */
function Mini({ plate }: { plate: Served }) {
  const sad = new Set(worstOf(plate).map((s) => s.cat));
  return (
    <svg viewBox="0 0 400 400" className="cc-mini" aria-hidden="true">
      <circle cx="200" cy="200" r="196" fill="#FFFDF6" stroke="#D8E5DE" strokeWidth="8" />
      {plate.shares.map((s) => s.parts.map((p, i) => (
        <path key={`${s.cat}${i}`} d={pathOf(p)} fillRule="evenodd" fill={sad.has(s.cat) ? "#D9553C" : MEAT.top} transform={`translate(${p.at[0]} ${p.at[1]})`} />
      )))}
    </svg>
  );
}

type Props = { game: Game; before: LastGame | null; best: LastGame | null; sound: GameSound; onRestart: () => void; onSame: () => void };

export default function Result({ game, before, best, sound, onRestart, onSame }: Props) {
  const { log } = game;
  const [pick, setPick] = useState(() => log.indexOf(storyOf(log)?.plate as Served));
  const heading = useRef<HTMLHeadingElement>(null);
  const ending = useMemo(() => endingOf(log), [log]);
  const tally = useMemo(() => tallyOf(log), [log]);
  const score = fairness(log);
  const link = `${GAME_URL}?c=${encodeShared(sharedOf(game))}`;
  const now = { score, plates: log.length };
  const versus = game.rival ? versusFriend(now, game.rival) : versusLast(now, before);

  const gate = useRef<{ at: number; last: number } | null>(null);
  /** 時間到的時候手還在劃，會按到剛出現的按鈕，先擋下來 */
  function settle(e: React.MouseEvent) {
    const g = gate.current;
    if (!g) return;
    const now = e.timeStamp;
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
    <section className="cc-result" onClickCapture={settle}>
      <div className="cc-intro-top">
        <AllToolsLink className="cc-back" />
        <SoundButton sound={sound} className="cc-round" />
      </div>
      <div className="cc-cols">
        <Card game={game} pick={pick} link={link} />
        <div className="cc-story">
          <h1 ref={heading} tabIndex={-1}>
            <small>{GAME_TITLE}，這局的下場</small>
            {ending.title}
          </h1>
          <p className="cc-line"><Phrases text={ending.line} /></p>
          <dl className="cc-stats">
            <div><dt>端出</dt><dd>{log.length}<small>盤</small></dd></div>
            <div><dt>公平度</dt><dd>{log.length ? score : "—"}</dd></div>
            <div><dt>最好的一局</dt><dd>{best ? best.score : "—"}</dd></div>
          </dl>
          {versus && <p className="cc-versus"><Phrases text={versus} /></p>}
          <button type="button" className="cc-btn cc-btn-main cc-btn-again" onClick={onRestart}>
            <RotateCcw size={18} aria-hidden="true" />
            {ending.id === "scale" ? "再切一局，證明不是運氣" : "再切一局，替自己平反"}
          </button>
          <button type="button" className="cc-btn-text" onClick={onSame}>
            同一組罐頭重切
          </button>

          <h2>記仇簿</h2>
          <ul className="cc-ledger">
            {tally.map((t) => (
              <li key={t.cat}>
                {/* eslint-disable-next-line @next/next/no-img-element -- 去背的小圖 */}
                <img src={catImage(t.cat, t.grudges ? "glare" : log.length ? "happy" : "watch")} alt="" width={440} height={440} />
                <b>{CATS[t.cat].name}</b>
                {t.grudges ? (
                  <>
                    <Tally n={t.grudges} className="cc-tally" />
                    <span>共少 {t.short} 公克</span>
                  </>
                ) : (
                  <span>{t.meals ? "沒意見" : "還沒吃到"}</span>
                )}
              </li>
            ))}
          </ul>

          {log.length > 0 && (
            <>
              <h2>每一盤</h2>
              <p className="cc-tip">點一盤，換它上圖。</p>
              <ol className="cc-plates">
                {log.map((p, i) => (
                  <li key={p.n}>
                    <button type="button" aria-pressed={i === pick} onClick={() => setPick(i)}>
                      <Mini plate={p} />
                      <span>
                        <b>{plateName(p)}</b>
                        <span>{SEATS.flatMap((c) => p.shares.filter((s) => s.cat === c)).map((s) => <i key={s.cat} data-sad={worstOf(p).includes(s) || undefined}>{CATS[s.cat].name} {s.grams}g</i>)}</span>
                        <em data-fair={isFair(p) || undefined}>{isFair(p) ? "公平" : `${worstOf(p).map((s) => CATS[s.cat].name).join("、")}${worstOf(p).length > 1 ? "都" : ""}少 ${worstOf(p)[0].short} 公克`}{i === pick ? "，在圖上" : ""}</em>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="cc-tip">公平度怎麼算：看每盤最少的那隻，拿到該拿的幾成，再把每盤平均。</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
