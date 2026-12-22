"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Download, Link2, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { BACK, PEEK, SIZES, drawCard, fontsReady, type Format, type Pictures } from "./card";
import { GAME_URL, SIDE, compare, encode, headingOf, linesOf, countOf, recapOf, shareText, tally, textOf, type Card, type Recap, type Sent } from "./rules";
import { DECKS, DECK_IDS, type DeckId } from "./decks";
import { calm, copyText, isInApp, isIos, isLine } from "./device";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

const FILE: Record<Format, string> = { story: "我的2026賓果-限動.png", post: "我的2026賓果-貼文.png" };
type Made = { key: string; src: string; url: string; file: File };

let pictures: Promise<Pictures> | null = null;
/** 貓的圖。載不到就畫沒有貓的版本，圖一定出得來 */
function loadPictures(): Promise<Pictures> {
  const one = async (src: string) => {
    const img = new Image();
    img.src = src;
    return Promise.race([img.decode().then(() => img, () => null), new Promise<null>((ok) => setTimeout(() => ok(null), 4000))]);
  };
  pictures ??= Promise.all([one(PEEK.src), one(BACK.src)]).then(([peek, back]) => {
    if (!peek || !back) pictures = null; // 這次沒載到，下次再試
    return { peek, back };
  });
  return pictures;
}

/** 還在蓋章的時候就先把圖和字型抓好，等一下斷網也存得到圖 */
export function warmUp() {
  void loadPictures();
  void fontsReady("年度回顧", "宜忌");
}

/** 兩種尺寸一起畫好放著，按下去才能馬上存 */
function useImages(deck: DeckId, card: Card, recap: Recap) {
  const key = encode({ deck, ...card });
  const [made, setMade] = useState<Partial<Record<Format, Made>>>({});
  const [failed, setFailed] = useState("");
  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    (async () => {
      try {
        const cells = Array.from({ length: SIDE * SIDE }, (_, i) => textOf(deck, card.edits, i)).join("");
        const heads = `${headingOf(deck)}${recap.title.name}宜忌`;
        const [pics, fonts] = await Promise.all([loadPictures(), fontsReady(`${cells}${recap.title.say}${recap.lines.map((l) => l.say).join("")}${recap.yi.join("")}${recap.ji.join("")}${tally(recap.count, recap.lines.length)}換你來蓋：judyxi.github.io/bingo`, heads)]);
        for (const format of ["story", "post"] as const) {
          if (!live) return;
          const { canvas, report } = drawCard(deck, card, recap, format, pics, fonts);
          const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no blob"))), "image/png"));
          // 預覽用 data 網址，手機長按才存得到；下載用 blob
          const src = canvas.toDataURL("image/png");
          canvas.width = canvas.height = 0; // 舊 iPhone 的畫布記憶體很小，用完就還
          if (!live) return;
          const url = URL.createObjectURL(blob);
          urls.push(url);
          setMade((m) => ({ ...m, [format]: { key, src, url, file: new File([blob], FILE[format], { type: "image/png" }) } }));
          window.dispatchEvent(new CustomEvent("bingo:image", { detail: { key, format, ...report } }));
        }
      } catch {
        if (live) setFailed(key);
      }
    })();
    return () => {
      live = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
    // key 就是 deck 和 card 的全部內容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const get = (f: Format) => (made[f]?.key === key ? made[f] : undefined);
  return { get, failed: failed === key };
}

type Props = {
  deck: DeckId;
  card: Card;
  cards: Record<DeckId, Card>;
  friend: Sent | null;
  sound: GameSound;
  /** 這張是朋友自己寫的題目 */
  apart: boolean;
  onBack: () => void;
  onDeck: (d: DeckId) => void;
};

export default function Result({ deck, card, cards, friend, apart, sound, onBack, onDeck }: Props) {
  const recap = useMemo(() => recapOf(deck, card), [deck, card]);
  const { get, failed } = useImages(deck, card, recap);
  const [format, setFormat] = useState<Format>("story");
  const [note, setNote] = useState<{ text: string; open?: string; pick?: string } | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  const image = get(format);
  const link = `${GAME_URL}#c=${encode({ deck, ...card })}`;
  const text = shareText(deck, recap, apart);
  /** 換一個瀏覽器打開時帶著走：我這張，還有正在比的朋友那張 */
  const carry = `#m=${encode({ deck, ...card })}${friend && !apart ? `&c=${encode(friend)}` : ""}`;
  const line = isLine();
  // 朋友只出題、自己沒蓋的，沒有東西可以比
  const vs = friend && (friend.marks || deck !== "mine") ? compare(deck, card, friend) : null;

  // 在 App 裡面存不了圖的時候，使用者會從選單改用外面的瀏覽器打開，網址先帶好這張卡
  useEffect(() => {
    if (isInApp() && !apart) window.history.replaceState(window.history.state, "", carry);
  }, [carry, apart]);

  // 說明出現在按鈕下面，手機上常常在畫面外，捲過去才看得到
  useEffect(() => {
    if (note) tip.current?.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
  }, [note]);

  async function save(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!image) return e.preventDefault();
    const app = isInApp();
    if (isIos() || app) {
      e.preventDefault();
      // iPhone 直接下載會跑進「檔案」，走分享選單的「儲存影像」才進得了相簿
      if (navigator.canShare?.({ files: [image.file] })) {
        try {
          await navigator.share({ files: [image.file] });
          return;
        } catch (err) {
          if ((err as Error).name === "AbortError") return;
        }
      }
      setNote(
        line
          ? { text: "LINE 裡面不能直接存圖。先長按圖片試試，不行就按這裡，蓋好的章會一起帶過去：", open: `${window.location.origin}/bingo?openExternalBrowser=1${carry}` }
          : { text: app ? "這個 App 裡面不能直接存圖。長按圖片試試，或從右上角選單改用瀏覽器打開，章都會在。" : "長按圖片就能存。沒反應的話，直接截圖也可以。" },
      );
      return;
    }
    setNote({ text: `${SIZES[format].label}圖開始下載了。沒看到的話，長按圖片（電腦按右鍵）也能存。` });
  }

  async function send() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: `${text}\n${link}` });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    copy(`${text}\n${link}`, "複製好了，貼給朋友就行。對方蓋完會看到你們一起中哪幾格。");
  }
  async function copy(what: string, done: string) {
    setNote((await copyText(what)) ? { text: done } : { text: "這裡不能自動複製，長按下面這段，全選再複製：", pick: what });
  }

  return (
    <div className="bn-wrap bn-result">
      <div className="bn-top">
        <button type="button" className="bn-again" onClick={onBack}>
          <ArrowLeft size={18} aria-hidden="true" />
          回去繼續蓋
        </button>
        <SoundButton sound={sound} className="bn-sound" />
      </div>

      <div className="bn-cols">
        <div className="bn-show">
          <h1 tabIndex={-1} className="bn-sr">
            我的 2026 年度回顧：{recap.title.name}
          </h1>
          <div className="bn-sizes" role="group" aria-label="圖片尺寸">
            {(["story", "post"] as const).map((f) => (
              <button key={f} type="button" aria-pressed={f === format} onClick={() => { setFormat(f); setNote(null); }}>
                <i data-f={f} aria-hidden="true" />
                {SIZES[f].label} {SIZES[f].ratio}
              </button>
            ))}
          </div>
          <div className="bn-preview" data-f={format} style={{ aspectRatio: `${SIZES[format].w} / ${SIZES[format].h}` }} aria-busy={!image && !failed}>
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element -- 現場畫出來的圖
              <img src={image.src} width={SIZES[format].w} height={SIZES[format].h} alt={`${headingOf(deck)}，${tally(recap.count, recap.lines.length)}。${recap.title.name}。${recap.lines[0]?.say ?? recap.title.say}宜${recap.yi.join("、")}，忌${recap.ji.join("、")}。`} />
            ) : (
              <p role="status">{failed ? "這個瀏覽器畫不出圖。下面的文字版也可以截圖。" : "印刷中…"}</p>
            )}
          </div>
          <div className="bn-do">
            <a className="bn-btn" href={image?.url} download={FILE[format]} role={image ? undefined : "link"} aria-disabled={!image} onClick={save}>
              <Download size={19} aria-hidden="true" />
              存{SIZES[format].label}圖
            </a>
            {line ? (
              <a className="bn-btn bn-btn-light" href={`https://line.me/R/share?text=${encodeURIComponent(`${text}\n${link}`)}`} target="_blank" rel="noopener noreferrer">
                <Send size={18} aria-hidden="true" />
                問朋友中幾格
              </a>
            ) : (
              <button type="button" className="bn-btn bn-btn-light" onClick={send}>
                <Send size={18} aria-hidden="true" />
                問朋友中幾格
              </button>
            )}
          </div>
          <div ref={tip} className="bn-note" aria-live="polite">
            {note?.text}
            {note?.open && (
              <a href={note.open} target="_blank" rel="noopener noreferrer">
                用手機瀏覽器打開
              </a>
            )}
            {note?.pick && <textarea readOnly rows={3} value={note.pick} aria-label="要傳給朋友的文字和連結" onFocus={(e) => e.currentTarget.select()} />}
            <button type="button" onClick={() => copy(link, "連結複製好了。可以貼在限動的連結貼圖，也可以直接傳給朋友。")}>
              <Link2 size={16} aria-hidden="true" />
              複製連結
            </button>
          </div>
        </div>

        <div className="bn-sheet">
          {vs && (
            <section className="bn-vs">
              <h2>{vs.both.length ? `你跟朋友一起中 ${vs.both.length} 格` : "你跟朋友沒有中到同一格"}</h2>
              {vs.both.length > 0 ? (
                <ul>
                  {vs.both.slice(0, 6).map((i) => (
                    <li key={i}>{textOf(deck, card.edits, i)}</li>
                  ))}
                  {vs.both.length > 6 && <li>還有 {vs.both.length - 6} 格</li>}
                </ul>
              ) : (
                <p>{vs.count && recap.count ? "你們到底是怎麼變朋友的？" : vs.count || recap.count ? "有一個人今年過得太平靜了。" : "兩個人今年都過得很平靜。"}</p>
              )}
              {vs.only.length > 0 && (
                <p>
                  只有朋友中：{vs.only.slice(0, 3).map((i) => `「${textOf(deck, friend!.edits, i)}」`).join("")}
                  {vs.only.length > 3 && `，還有 ${vs.only.length - 3} 格`}
                </p>
              )}
            </section>
          )}

          <section>
            <p className="bn-kicker">2026 年度回顧</p>
            <h2 className="bn-title">{recap.title.name}</h2>
            <p>{recap.title.say}</p>
          </section>

          {recap.lines.length > 0 && (
            <section>
              <h3>{recap.lines.length === 12 ? "十二條線全連" : `連起來的 ${recap.lines.length} 條線`}</h3>
              <dl className="bn-list">
                {recap.lines.map((l) => (
                  <div key={l.id}>
                    <dt>{l.name}</dt>
                    <dd>{l.say}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {recap.scenes.length > 0 && (
            <section>
              <h3>今年的名場面</h3>
              <ol className="bn-scenes">
                {recap.scenes.map((s) => (
                  <li key={s.cell}>
                    <b>{s.text}</b>
                    <span>{s.say}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="bn-yiji">
            <p>
              <b>宜</b>
              {recap.yi.join("、")}
            </p>
            <p>
              <b data-ji>忌</b>
              {recap.ji.join("、")}
            </p>
          </section>

          <section className="bn-more">
            <h3>再蓋一張</h3>
            <div>
              {DECK_IDS.filter((d) => d !== deck).map((d) => {
                const n = countOf(cards[d].marks);
                return (
                  <button key={d} type="button" onClick={() => onDeck(d)}>
                    {d === "mine" ? "自己寫一張" : DECKS[d].name}
                    <small>{n ? tally(n, linesOf(cards[d].marks).length) : d === "mine" ? "寫朋友才懂的" : "還沒蓋"}</small>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
      <AllToolsLink className="bn-back bn-all" />
    </div>
  );
}
