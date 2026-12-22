"use client";

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { ArrowRight, Eraser, PencilLine, Shuffle, Undo2 } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { THEMES } from "./art";
import Board, { Burst } from "./Board";
import { CELLS, GAME_TITLE, almost, borrow, countOf, decode, faceOf, linesOf, tally } from "./rules";
import { PEEK } from "./card";
import { DECKS, DECK_IDS, type DeckId } from "./decks";
import { calm, textZoom } from "./device";
import Editor from "./Editor";
import Result, { warmUp } from "./Result";
import { START, STORAGE_KEY, cardNow, isApart, isFull, reduce, toSave } from "./store";
import { BINGO_SOUNDS } from "./sound";
import { SoundButton, useGameSound } from "./sound/SoundButton";

type View = "play" | "result" | "edit";
/** 換畫面以後，這段時間內的點擊不收。連點的第二下才不會按到剛出現的東西 */
const SETTLE_MS = 350;
const TEAR_MS = 520;

const viewNow = (): View => {
  const v = (window.history.state as { bingo?: View } | null)?.bingo;
  return v === "result" || v === "edit" ? v : "play";
};

/** 離 2027 還有多久。最後一小時開始讀秒 */
function useCountdown(): string {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 時間只能在使用者的手機上看
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return "";
  const left = new Date(2027, 0, 1).getTime() - now;
  if (left <= 0) return "2026 撕完了，2027 快樂";
  const s = Math.ceil(left / 1000);
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60];
  if (s <= 60) return `離 2027 還有 ${s} 秒`;
  if (s < 3600) return `離 2027 還有 ${m} 分 ${s % 60} 秒`;
  return d ? `離 2027 還有 ${d} 天 ${h} 小時` : `離 2027 還有 ${h} 小時 ${m} 分`;
}

export default function BingoGame() {
  const [s, act] = useReducer(reduce, START);
  const [view, setView] = useState<View>("play");
  const [editing, setEditing] = useState(false);
  const [cell, setCell] = useState<number | null>(null);
  const [tearing, setTearing] = useState(false);
  const sound = useGameSound(BINGO_SOUNDS);
  const root = useRef<HTMLDivElement>(null);
  const deaf = useRef(0);
  const started = useRef(false);
  const heard = useRef(0);
  const was = useRef<View>("play");
  const back = useRef<HTMLElement | null>(null);
  /** 正在撕紙的計時器；已經按了上一頁、還沒退完 */
  const tear = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const card = cardNow(s);
  const theme = THEMES[s.deck];
  const lines = linesOf(card.marks);
  const count = countOf(card.marks);
  const near = almost(s.deck, card);
  const apart = isApart(s);
  const mine = s.deck === "mine";
  const blanks = mine && !apart ? Array.from({ length: CELLS }, (_, i) => i).filter((i) => !card.edits[i]) : [];
  const words = !mine || blanks.length < CELLS;
  const countdown = useCountdown();

  // ── 讀檔、存檔、網址 ─────────────────────────────────
  useEffect(() => {
    const load = () => {
      let saved: unknown = null;
      try {
        saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
      } catch {
        // 讀不到就從空白開始
      }
      const hash = window.location.hash;
      act({ type: "load", saved, hash });
      if (decode(/^#m=([^&]*)/.exec(hash)?.[1] ?? "")) {
        // 自己的卡已經收進來了。網址清乾淨，不然之後重新整理會蓋回舊的。
        // 等一下再改：太早動，網站自己的上一頁紀錄還沒接好，按上一頁會整頁重新載入
        const clean = window.location.pathname + window.location.search;
        const again = viewNow() === "result";
        setTimeout(() => {
          window.history.replaceState(again ? { bingo: "result" } : {}, "", clean);
          if (!again) window.history.pushState({ bingo: "result" }, "");
        }, 0);
        setView("result");
        return;
      }
      setView(viewNow() === "edit" ? "play" : viewNow());
    };
    load();
    let seen = window.location.hash;
    // 撕到一半離開或換頁，就當作沒撕
    const stop = () => {
      clearTimeout(tear.current);
      setTearing(false);
    };
    const onHash = () => {
      // 回顧頁自己會改網址，上一頁下一頁也會走到這裡。只有真的換了一條連結才重讀
      const hash = window.location.hash;
      if (viewNow() !== "play" || !hash || hash === seen) return;
      seen = hash;
      stop();
      load();
    };
    const onPop = () => {
      stop();
      clearTimeout(leaving.current);
      leaving.current = undefined;
      setView(viewNow());
    };
    // 網路慢的時候，按了選單還要等一下才換頁
    const onLink = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest("a[href]") && !root.current?.contains(t)) stop();
    };
    document.addEventListener("click", onLink, true);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("popstate", onPop);
    return () => {
      clearTimeout(tear.current);
      document.removeEventListener("click", onLink, true);
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  useEffect(() => {
    if (!s.ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, toSave(s));
    } catch {
      // 無痕模式等情況存不了，不影響玩
    }
  }, [s]);

  useEffect(() => {
    const t = setTimeout(warmUp, 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    const set = () => el.style.setProperty("--bn-tz", textZoom().toFixed(3));
    set();
    window.addEventListener("resize", set);
    return () => {
      window.removeEventListener("resize", set);
      el.style.removeProperty("--bn-tz");
    };
  }, []);

  // ── 聲音和震動 ───────────────────────────────────────
  useEffect(() => {
    const { id, kind, fresh } = s.talk;
    if (!started.current || id === heard.current) return;
    heard.current = id;
    const name = kind === "stamp" ? "press" : kind === "off" ? "bad" : kind === "full" || fresh.length > 1 ? "special" : kind === "line" ? "good" : null;
    if (!name) return;
    // 第一下的時候聲音檔可能還在解開，等一下下；太晚就算了
    let tries = 0;
    const go = () => {
      if (!sound.play(name) && ++tries < 5) setTimeout(go, 45);
    };
    go();
    if (kind !== "off" && !calm()) navigator.vibrate?.(fresh.length > 1 ? [18, 40, 18, 40, 30] : fresh.length ? [18, 40, 24] : 12);
  }, [s.talk, sound]);

  // ── 換畫面 ───────────────────────────────────────────
  // 要趕在新畫面看得到之前，所以是 layout
  useLayoutEffect(() => {
    if (view === was.current) return;
    const from = was.current;
    was.current = view;
    deaf.current = performance.now() + SETTLE_MS;
    if (view === "result") {
      window.scrollTo({ top: 0, behavior: "instant" });
      root.current?.querySelector("h1")?.focus({ preventScroll: true });
    } else if (from === "result") {
      window.scrollTo({ top: 0, behavior: "instant" });
    } else if (from === "edit") {
      back.current?.focus({ preventScroll: true });
    }
  }, [view]);

  const hush = useCallback((e: React.MouseEvent) => {
    // 看手指按下去的時間。畫圖的時候手機會頓一下，排隊的點擊晚一點才送到
    const at = e.timeStamp;
    if (at < deaf.current) {
      // 還在連點的話，等手停下來再開始收
      if (was.current === "result") deaf.current = at + SETTLE_MS;
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  function openResult() {
    if (tearing) return;
    if (!words) return act({ type: "white" });
    const go = () => {
      setTearing(false);
      setEditing(false);
      window.history.pushState({ bingo: "result" }, "");
      setView("result");
    };
    if (started.current) sound.play("end");
    if (calm()) return go();
    setTearing(true);
    // 撕的時候什麼都不收，不然撕到一半換了一套，出來的會是另一張
    deaf.current = performance.now() + TEAR_MS + SETTLE_MS;
    tear.current = setTimeout(go, TEAR_MS);
  }
  /** 回到格子。是自己按進來的就用上一頁，紀錄才不會越疊越多 */
  function leaveView() {
    if (viewNow() === "play") return setView("play");
    // 上一頁要等一下才會真的退。這時候又按一次，不能再退一步，會整個離開這裡
    if (leaving.current) return;
    leaving.current = setTimeout(() => (leaving.current = undefined), 1500);
    window.history.back();
  }

  function pressCell(i: number) {
    if (!s.ready || tearing) return;
    const words = faceOf(s.deck, card.edits, i).text;
    if ((editing || (mine && !words)) && !apart) {
      back.current = document.activeElement as HTMLElement;
      setCell(i);
      window.history.pushState({ bingo: "edit" }, "");
      setView("edit");
      return;
    }
    if (!started.current) {
      started.current = true;
      heard.current = s.talk.id;
      sound.start();
    }
    act({ type: "press", cell: i });
  }
  function write(text: string, next: boolean) {
    if (cell === null) return;
    act({ type: "write", cell, text });
    const to = next ? blanks.find((i) => i > cell) ?? blanks.find((i) => i !== cell) : undefined;
    if (to !== undefined) setCell(to);
    else leaveView();
  }
  function toDeck(d: DeckId) {
    setEditing(false);
    act({ type: "deck", deck: d });
    if (view === "result") leaveView();
  }
  function leaveFriend() {
    window.history.replaceState({}, "", window.location.pathname);
    act({ type: "leave" });
  }

  const skin = { "--sky": theme.sky, "--city": theme.city, "--ink": theme.ink, "--stamp": theme.stamp, "--tint": theme.tint, "--strip": theme.strip, "--spark": theme.sparks[0] } as React.CSSProperties;

  if (view === "result") {
    return (
      <div ref={root} className="bn" style={skin} onClickCapture={hush}>
        <Result deck={s.deck} card={card} cards={s.cards} friend={s.friend?.deck === s.deck ? s.friend : null} apart={apart} sound={sound} onBack={leaveView} onDeck={toDeck} />
      </div>
    );
  }

  const { talk } = s;
  return (
    <div ref={root} className="bn" style={skin} onClickCapture={hush}>
      <Burst className="bn-far bn-far-1" />
      <Burst className="bn-far bn-far-2" />
      <div className="bn-wrap bn-play">
        <header className="bn-head">
          <div className="bn-top">
            <AllToolsLink className="bn-back" />
            <SoundButton sound={sound} className="bn-sound" />
          </div>
          <h1>{GAME_TITLE}</h1>
          <div className="bn-tabs" role="group" aria-label="選一套格子">
            {DECK_IDS.map((d) => (
              <button key={d} type="button" aria-pressed={s.deck === d} disabled={!s.ready} onClick={() => s.deck !== d && toDeck(d)}>
                {DECKS[d].tab}
              </button>
            ))}
          </div>
        </header>

        <div className="bn-board">
          <div className="bn-paper" data-tear={tearing || undefined} data-shake={talk.fresh.length > 1 ? talk.id % 2 : undefined}>
            <p className="bn-strip">
              <i aria-hidden="true" />
              <span suppressHydrationWarning>{countdown}</span>
              <i aria-hidden="true" />
            </p>
            <div className="bn-under" aria-hidden="true">
              <span>2027 年 1 月</span>
              <b>1</b>
              <span>星期五　元旦</span>
            </div>
            <Board deck={s.deck} card={card} talk={talk} near={near} editing={editing} apart={apart} ready={s.ready} onPress={pressCell} />
          </div>
          <div className="bn-tools">
            {apart ? (
              <button type="button" onClick={leaveFriend}>
                <Undo2 size={17} aria-hidden="true" />
                回到我自己那張
              </button>
            ) : (
              <>
                {blanks.length > 0 && (
                  <button type="button" onClick={() => act({ type: "fill", texts: borrow(Object.values(card.edits), blanks.length) })}>
                    <Shuffle size={17} aria-hidden="true" />
                    幫我填滿
                  </button>
                )}
                {words && (
                  <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
                    <PencilLine size={17} aria-hidden="true" />
                    {editing ? "改好了" : "改格子的字"}
                  </button>
                )}
                {editing && Object.keys(card.edits).length > 0 && (
                  <button type="button" onClick={() => act({ type: "blank" })}>
                    <Eraser size={17} aria-hidden="true" />
                    {mine ? "整張清空" : "全部換回原本的"}
                  </button>
                )}
              </>
            )}
            {s.undo?.deck === s.deck ? (
              <button type="button" onClick={() => act({ type: "undo" })}>
                <Undo2 size={17} aria-hidden="true" />
                救回剛剛那張
              </button>
            ) : (
              !editing &&
              count > 0 && (
                <button type="button" onClick={() => act({ type: "clear" })}>
                  <Eraser size={17} aria-hidden="true" />
                  章全部拿掉
                </button>
              )
            )}
          </div>
        </div>

        <div className="bn-bar">
          <div className="bn-say" data-kind={talk.kind}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 小圖，不用另外處理 */}
            <img src={PEEK.src} alt="" width={PEEK.w} height={PEEK.h} />
            {/* 會唸出來的是外面這層，不能跟著 key 換掉 */}
            <div aria-live="polite">
              <p key={talk.id}>
                {!s.ready ? (
                  "格子印刷中…"
                ) : editing && view !== "edit" && talk.kind !== "note" ? (
                  "點一格就能改字，改好按「改好了」。"
                ) : (
                  <>
                    {talk.names.length > 0 && <b>{talk.names.length > 1 && talk.kind === "line" ? `一格連了 ${talk.names.length} 條！` : `${talk.names[0]}${talk.kind === "line" ? "，連起來了！" : "！"}`}</b>}
                    {talk.say}
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="bn-go">
            <span className="bn-tally" data-hot={lines.length > 0 || undefined}>{count ? tally(count, lines.length) : "還沒蓋章"}</span>
            <button type="button" className="bn-btn" onClick={openResult} disabled={!s.ready} aria-disabled={!words || tearing}>
              撕下來看回顧
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      {isFull(card.marks) && talk.kind === "full" && (
        <div key={talk.id} className="bn-party" aria-hidden="true">
          {theme.sparks.concat(theme.sparks).map((c, i) => (
            <Burst key={i} style={{ color: c, left: `${(i * 37 + 8) % 92}%`, top: `${(i * 23 + 6) % 70}%`, animationDelay: `${i * 0.16}s` }} />
          ))}
        </div>
      )}
      {view === "edit" && cell !== null && (
        <Editor
          key={cell}
          deck={s.deck}
          card={card}
          cell={cell}
          nextBlank={blanks.find((i) => i !== cell) ?? null}
          onSave={write}
          onClose={leaveView}
        />
      )}
    </div>
  );
}
