"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { ArrowRight, Pause, Play as PlayIcon } from "lucide-react";
import { CAT_SIZE, catSrc } from "./art/cats";
import { BREAK_FROM } from "./cues";
import {
  FINAL_MS, GIFT, GIFT_EVERY, GUARD_MS, LOW, ROUND_MS,
  getQuestion, gradeOf, heatOf, prizeOf, quickOf, tell, type Game, type Grade,
} from "./game";
import type { Look } from "./art/People";
import { Phrases } from "./Phrases";
import { PEOPLE, QUICK_REPLIES, askerName, type QuickKind, type WhoId } from "./questions";
import { Stage } from "./Stage";

/** 不管瀏覽器給的點擊時間準不準，過了這麼久一定收 */
const GUARD_MAX_MS = 1200;
/** 兩下隔不到這麼久，算同一次連點 */
const TAP_GAP_MS = 280;

export type PauseReason = "away" | "back" | "manual";

type Props = {
  game: Game;
  paused: PauseReason | null;
  /** 這一題還能想多久 */
  patience: React.RefObject<HTMLElement | null>;
  /** 多久之後自動換下一題 */
  nextBar: React.RefObject<HTMLElement | null>;
  onAnswer: (slot: number) => void;
  onCat: () => void;
  onNext: () => void;
  onPause: () => void;
  onResume: () => void;
  onQuit: () => void;
  /** 靜音鈕 */
  mute: React.ReactNode;
};

const OVER = {
  time: ["90 秒到！", "紅包發完了，可以下桌。"],
  calm: ["理智用完了", "起身收碗，廚房裡沒有人問問題。"],
  peace: ["整桌安靜了", "現在聽得到電視在演什麼。"],
} as const;

/** 連問開始的大字，一格一塊，放不下的時候整塊換行；下面是規則 */
const RUSH: Record<QuickKind, { title: string[]; rule: string }> = {
  siege: { title: ["全桌圍攻！"], rule: "短短回一句就好，同一句不要連講兩次。" },
  bell: { title: ["叮咚！", "有人來了！"], rule: "外送員也想問，同一句不要連講兩次。" },
  door: { title: ["都站起來了", "還在問！"], rule: "隨便回，同一句不要連講兩次。" },
};
/** 連問完的大字和一句話：全擋下、差一點、沒擋住 */
const RUSH_END: Record<"siege" | "bell", Record<"perfect" | "good" | "bad", [string, string]>> = {
  siege: {
    perfect: ["全擋下來了！", "六句全部擋回去，整桌突然忙著夾菜。"],
    good: ["撐過去了！", "漏了一兩句，親戚也問累了。"],
    bad: ["被問到頭暈", "先夾塊肉，等一下還有。"],
  },
  bell: {
    perfect: ["送客成功！", "他騎走了，全桌才想到沒有人點外送。"],
    good: ["差一點點！", "漏了一句，他順便坐下來喝了一碗湯。"],
    bad: ["他坐下了", "他說下一單不急，自己先去拿了筷子。"],
  },
};

const PAUSED = {
  away: ["離開座位了", "時間停在這裡，沒有人趁機加問。"],
  back: ["位子還幫你留著", "剛才那一局停在這裡，接著坐下就好。"],
  manual: ["先喘口氣", "時間停住了，親戚也停住了。"],
} as const;

function Meter({ label, value, tone }: { label: string; value: number; tone: "peace" | "calm" }) {
  const v = Math.round(value);
  return (
    <div className="rl-meter" data-tone={tone} data-low={v <= LOW || undefined}>
      <span>{label}</span>
      <i role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}>
        {/* 後面那條慢一步才縮，看得出剛剛掉了多少 */}
        <em style={{ transform: `scaleX(${v / 100})` }} />
        <b style={{ transform: `scaleX(${v / 100})` }} />
      </i>
    </div>
  );
}

/** 連擊：每一下亮一盞燈籠，五盞全亮就有紅包 */
function Combo({ chain, broke }: { chain: number; broke: boolean }) {
  const lit = chain === 0 ? 0 : ((chain - 1) % GIFT_EVERY) + 1;
  return (
    <div className="rl-combo" data-hot={chain >= GIFT_EVERY || undefined} data-broke={broke || undefined}>
      <span>連擊</span>
      <i aria-hidden="true">
        {Array.from({ length: GIFT_EVERY }, (_, i) => (
          <svg key={i} viewBox="0 0 20 24" data-lit={i < lit || undefined}>
            <path d="M10 1v4M10 19v4" />
            <rect x="2" y="5" width="16" height="14" rx="6.500" />
          </svg>
        ))}
      </i>
      <b key={chain}>{chain}</b>
    </div>
  );
}

const STAMP: Record<Grade, string> = { win: "漂亮！", hold: "擋下", flop: "踩雷！", silent: "沒接到", cat: "貓來了" };

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");

const isUp = (g: Grade) => g === "win" || g === "hold" || g === "cat";

export default function Play({ game, paused, patience, nextBar, onAnswer, onCat, onNext, onPause, onResume, onQuit, mute }: Props) {
  const { phase } = game;
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const resumeBtn = useRef<HTMLButtonElement>(null);
  const q = getQuestion(game.q);
  const last = game.log[game.log.length - 1];
  const { rush } = game;
  const quick = rush ? quickOf(rush) : null;
  const reacting = !rush && phase !== "ask" && last;
  const told = reacting ? tell(last) : null;
  const grade = reacting ? gradeOf(last) : null;
  const heat = heatOf(game);
  // 最後十秒：剛到就縮一下，之後一秒比一秒緊，到 1 為止
  const tight = phase === "over" || phase === "done" ? 0 : Math.max(0, (FINAL_MS / 1000 + 1 - Math.ceil(game.left / 1000)) / (FINAL_MS / 1000));
  const marks = rush?.marks ?? [];
  const lastMark = marks[marks.length - 1];
  // 打中或失手的那一下。單數雙數各有一個名字，連續兩次動畫才會重跑
  const hit = phase === "react" && grade
    ? { win: "win", cat: "win", hold: "hold", flop: "flop", silent: "flop" }[grade]
    : phase === "rush" && marks.length ? (lastMark ? "block" : "miss") : undefined;
  const fx = hit && `${hit}-${(rush ? marks.length : game.log.length) % 2}`;
  const who = quick ? quick.who : q.who;
  // 外送員擠在中間偏右，兩個位子之間
  const seat = who === "rider" ? 2.45 : who ? game.cast.indexOf(who) : 2;
  const secs = Math.ceil(game.left / 1000);
  const course = game.left > ROUND_MS * 0.62 ? 0 : game.left > ROUND_MS * 0.28 ? 1 : 2;
  const step = `${game.run}-${game.log.length}-${phase}-${rush?.at ?? ""}`;

  // 字放很大或畫面很矮，一頁塞不下的時候，先縮小中間的插圖，不用捲就按得到回答
  useLayoutEffect(() => {
    const el = board.current;
    if (!el) return;
    el.scrollTop = 0;
    if (el.scrollHeight > el.clientHeight + 1) el.setAttribute("data-tight", "");
    const again = () => {
      el.removeAttribute("data-tight");
      if (el.scrollHeight > el.clientHeight + 1) el.setAttribute("data-tight", "");
    };
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [step]);

  // 剛按「回座繼續」的一瞬間不收別的點擊，不然連點會直接按到後面的回答。
  // 看的是手指點下去的時間，手機很卡、晚一點才處理到也擋得住。
  // 有人會連點三四下：擋掉一下，就從那一下重新算，等手停了才收
  const satAt = useRef(-GUARD_MAX_MS);
  const lastTap = useRef(-GUARD_MAX_MS);
  const tooSoon = (at: number) => {
    if (performance.now() - satAt.current >= GUARD_MAX_MS) return false;
    if (at - satAt.current >= GUARD_MS && at - lastTap.current >= TAP_GAP_MS) return false;
    lastTap.current = at;
    return true;
  };
  function sitDown() {
    onResume();
    // 打開聲音會卡一下，等它好了才開始算，不然保護的時間會被吃掉
    satAt.current = performance.now();
  }

  // 換題時按鈕會消失，把焦點留在遊戲裡，用鍵盤的人才不會跳回網頁最上面
  useEffect(() => {
    if (!paused) root.current?.focus({ preventScroll: true });
  }, [step, paused]);
  useEffect(() => {
    if (paused) resumeBtn.current?.focus({ preventScroll: true });
  }, [paused]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const key = e.key.toLowerCase();
      if (paused) {
        if (key === "escape" || key === "p") onResume();
        return;
      }
      if (tooSoon(e.timeStamp)) return;
      if (key === "escape" || key === "p") onPause();
      else if (key === "1" || key === "2" || key === "3") onAnswer(Number(key) - 1);
      else if (key === "c" || key === "4") onCat();
      else if ((key === " " || key === "enter") && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        onNext();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, onAnswer, onCat, onNext, onPause, onResume]);

  const visit = rush?.kind === "bell";
  const kind = rush && rush.kind !== "door" ? rush.kind : null;
  const score = kind && phase === "rush-out" ? game[kind] : null;
  const prize = kind && score ? prizeOf(kind, score) : 0;
  const perfect = !!score && score.hits === score.total;
  const how = perfect ? "perfect" : prize ? "good" : "bad";
  // 連問的時候，被擋回去的親戚一路保持吃鱉的樣子
  const faces = rush
    ? game.cast.map((w): Look => {
        if (phase === "over") return marks.filter(Boolean).length * 2 >= marks.length ? "ko" : "happy";
        // 外送員來的時候，親戚一開始也搞不清楚他是誰，後來都在看戲
        if (visit) return phase === "rush-in" || perfect || !marks.length ? "puzzled" : lastMark ? "happy" : "smug";
        if (phase === "rush-out") return perfect ? "ko" : prize ? "sweat" : "smug";
        if (phase === "rush-in") return "ask";
        if (!quick?.who || quick.who === w) return "ask";
        const n = rush.list.length;
        for (let i = marks.length - 1; i >= Math.max(0, marks.length - 4); i--) {
          const at = rush.at - (marks.length - i);
          if (rush.list[at % n].split("-")[1] === w) return marks[i] ? "ko" : "smug";
        }
        return "wait";
      })
    : undefined;
  const look = !told ? "ask" : grade === "win" ? (told.mood === "happy" ? "joy" : "ko") : told.mood;
  const gift = (phase === "react" && !!last?.gift) || (phase === "rush" && !!kind && !!lastMark && game.chain % GIFT_EVERY === 0) || (visit && perfect);
  const rider: Look | undefined = !visit ? undefined : phase === "rush-out" ? ({ perfect: "ko", good: "happy", bad: "smug" } as const)[how] : "ask";

  return (
    <div
      className="rl-play"
      ref={root}
      tabIndex={-1}
      role="region"
      aria-label="圍爐進行中"
      data-phase={phase}
      data-heat={heat}
      data-fx={fx}
      data-final={tight > 0 || undefined}
      data-last={(tight > 0 && secs <= 3) || undefined}
      style={{ "--tight": tight } as React.CSSProperties}
      onClickCapture={(e) => { if (!paused && tooSoon(e.timeStamp)) e.stopPropagation(); }}
    >
      <div className="rl-board" ref={board} inert={!!paused}>
        <div className="rl-hud">
          <p className="rl-secs" data-low={secs <= 10 || undefined}>
            <span className="sr-only">還剩</span>
            <b key={secs <= 10 ? secs : "calm"}>{secs}</b>秒
          </p>
          <div className="rl-meters">
            <Meter label="和氣" value={game.peace} tone="peace" />
            <Meter label="理智" value={game.calm} tone="calm" />
            <Combo chain={game.chain} broke={phase === "react" && !!last && (last.broke ?? 0) >= BREAK_FROM} />
          </div>
          <div className="rl-hudbtns">
            {mute}
            <button type="button" className="rl-round" onClick={onPause} aria-label="暫停">
              <Pause size={20} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="rl-talkbox">
          {rush && quick ? (
            phase === "rush" || phase === "over" ? (
              <div className="rl-ask rl-ask-quick" key={`${game.run}-${rush.kind}-${rush.at}`} style={{ "--seat": seat } as React.CSSProperties} data-all={!quick.who || undefined}>
                <p className="rl-who"><b>{quick.who ? askerName(quick.who) : "全桌一起"}</b></p>
                <p className="rl-q">{quick.ask}</p>
                <i className="rl-patience" aria-hidden="true" data-off={phase === "over" || undefined}><b ref={patience} /></i>
              </div>
            ) : (
              <div className="rl-banner" key={`${game.run}-${phase}`} role="status">
                <p>
                  {(phase === "rush-in" ? RUSH[rush.kind].title : kind ? [RUSH_END[kind][how][0]] : []).map((x) => <span key={x}>{x}</span>)}
                </p>
              </div>
            )
          ) : (
            <div className="rl-ask" key={`${game.run}-${game.q}-${phase === "ask" ? game.log.length : game.log.length - 1}`} style={{ "--seat": seat } as React.CSSProperties}>
              <p className="rl-who">
                <b>{PEOPLE[q.who].name}</b>
                <span>{q.follow ? "還沒問完，繼續問" : PEOPLE[q.who].note}</span>
              </p>
              <p className="rl-q"><Phrases text={q.ask} /></p>
              <i className="rl-patience" aria-hidden="true" data-off={phase !== "ask" || undefined}>
                <b ref={patience} />
              </i>
            </div>
          )}
        </div>

        <Stage
          cast={game.cast}
          asker={(who === "rider" ? undefined : who ?? undefined) as WhoId | undefined}
          look={look}
          mood={told?.mood}
          faces={faces}
          all={!visit && (phase === "rush-in" || (phase === "rush" && !quick?.who))}
          shower={kind === "siege" && perfect ? 2 : gift ? 1 : 0}
          rider={rider}
          gone={visit && perfect}
          course={course}
          cat={!rush && phase !== "ask" && last?.reply === "cat" ? "walk" : undefined}
        >
          {phase === "react" && grade && (
            <p className="rl-stamp" key={step} data-grade={grade} data-side={seat > 2 ? "left" : undefined} style={{ "--seat": seat } as React.CSSProperties}>
              {last.stale ? "又這招！" : STAMP[grade]}
              {game.chain > 1 && isUp(grade) && <b>{game.chain} 連擊</b>}
            </p>
          )}
        </Stage>

        <div className="rl-panel">
          {phase === "ask" && (
            <div className="rl-answers" key={step}>
              {game.order.map((pick, slot) => (
                <button key={pick} type="button" className="rl-answer" onClick={() => onAnswer(slot)}>
                  <kbd aria-hidden="true">{slot + 1}</kbd>
                  <span><Phrases text={q.answers[pick].say} /></span>
                </button>
              ))}
              <button type="button" className="rl-catbtn" onClick={onCat} disabled={game.catUsed}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={catSrc("head")} width={CAT_SIZE.head[0]} height={CAT_SIZE.head[1]} alt="" />
                {game.catUsed ? "貓去睡了" : "放貓打斷他們"}
                {!game.catUsed && <small>只有一次</small>}
              </button>
            </div>
          )}
          {(phase === "rush-in" || phase === "rush") && rush && (
            <div className="rl-rush" key={`${game.run}-${rush.kind}`}>
              <p className="rl-rule">
                <Phrases text={RUSH[rush.kind].rule} />
              </p>
              <div className="rl-quick">
                {game.order.map((pick, slot) => (
                  <button key={pick} type="button" onClick={() => onAnswer(slot)} disabled={phase === "rush-in"} data-used={(phase === "rush" && pick === rush.last) || undefined}>
                    <kbd aria-hidden="true">{slot + 1}</kbd>
                    {QUICK_REPLIES[rush.kind][pick]}
                  </button>
                ))}
              </div>
              {kind ? (
                <p className="rl-marks" role="img" aria-label={`擋下 ${marks.filter(Boolean).length} 句`}>
                  {rush.list.map((id, i) => <i key={id} data-mark={i < marks.length ? (marks[i] ? "hit" : "miss") : i === marks.length && phase === "rush" ? "now" : undefined} />)}
                </p>
              ) : (
                <p className="rl-tally">擋下 <b key={marks.length}>{marks.filter(Boolean).length}</b> 句</p>
              )}
            </div>
          )}
          {phase === "rush-out" && kind && score && (
            <div className="rl-over rl-siege" key={step} role="status">
              <p>擋下 {score.hits} 句</p>
              <span><Phrases text={RUSH_END[kind][how][1]} /></span>
              {prize > 0 && <b>和氣、理智各 +{prize}</b>}
            </div>
          )}
          {phase === "react" && told && last && (
            <div className="rl-react" key={step} aria-live="polite">
              <p className="rl-say" data-quiet={told.quiet || undefined}>
                <span className="sr-only">你說：</span>
                <Phrases text={told.say} />
              </p>
              <p className="rl-after"><Phrases text={told.after} /></p>
              <p className="rl-delta">
                <span data-tone="peace">和氣 {signed(last.peace)}</span>
                <span data-tone="calm">理智 {signed(last.calm)}</span>
                {last.stale && <em>同一招連用三次，被看出來了</em>}
                {last.gift && <em>{game.chain} 連擊，紅包 +{GIFT}</em>}
                {(last.broke ?? 0) >= BREAK_FROM && <em>{last.broke} 連擊斷了</em>}
              </p>
              <button type="button" className="rl-next" onClick={onNext}>
                <i aria-hidden="true" ref={nextBar} />
                {game.peace <= 0 || game.calm <= 0 ? "後來呢" : "下一題"}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}
          {phase === "over" && game.end && (
            <div className="rl-over" key={step} role="status">
              <p>{OVER[game.end][0]}</p>
              <span><Phrases text={OVER[game.end][1]} /></span>
            </div>
          )}
        </div>
      </div>
      <div className="rl-close" aria-hidden="true" />

      {paused && (
        <div className="rl-paused" role="dialog" aria-modal="true" aria-labelledby="rl-paused-title">
          <div>
            <h2 id="rl-paused-title">{PAUSED[paused][0]}</h2>
            <p><Phrases text={PAUSED[paused][1]} /></p>
            <p className="rl-left">還剩 {secs} 秒</p>
            <button type="button" ref={resumeBtn} className="rl-btn rl-btn-main" onClick={sitDown}>
              <PlayIcon size={18} aria-hidden="true" />
              回座繼續
            </button>
            <button type="button" className="rl-textbtn" onClick={onQuit}>
              不吃了，回到開頭
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
