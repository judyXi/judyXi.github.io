"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ChevronDown, Copy, Download, MessageCircle, Play, RotateCcw, Share2 } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { SITE } from "@/lib/site";
import { cross, stampMask, tick } from "./art";
import bankFile from "./bank.json";
import { CARD, drawCard, lossLine } from "./card";
import Cat, { Shapes } from "./Cat";
import {
  EXAM_TITLE, NAME_MAX, POINTS, SIZE, TITLES, answerText, challengeUrl, cleanName, drawPaper, firstPaper, isHot, isRight, lossOf, money, readPaper, readScore, readSheet, runLine, runOf, scoreOf, shareText, weightOf,
  type Pick, type Question, type Run, type Sheet,
} from "./exam";
import { bills, buzz, calm, dust, flowers, shake } from "./fx";
import { sound } from "./sound";
import { Clock, Meter, SoundButton, Stamper } from "./Stage";

const BANK = bankFile.questions as Question[];
const CHECKED = bankFile.checked.replaceAll("-", "/");
const NOW = "life-exam:now";
const SEEN = "life-exam:seen";
const SIGNS = ["○", "✗"];

declare global {
  interface Window {
    /** 程式接手前先按的答案和先打的名字，page.tsx 那段小程式記的 */
    __lx?: { picks: string[]; name: string };
  }
}

// 有些瀏覽器會擋儲存空間，擋了照樣能玩，只是重新整理會從頭來
function load(store: "localStorage" | "sessionStorage", key: string): string | null {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}
function keep(store: "localStorage" | "sessionStorage", key: string, value: string) {
  try {
    window[store].setItem(key, value);
  } catch {
    /* 存不了就算了 */
  }
}
function readSeen(): string[] {
  try {
    const d = JSON.parse(load("localStorage", SEEN) ?? "[]");
    return Array.isArray(d) ? d.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

type Round = { paper: Question[]; sheet: Sheet };
const fresh = (paper: Question[], more: Partial<Sheet> = {}): Round => ({
  paper,
  sheet: { ids: paper.map((q) => q.id), picks: paper.map(() => null), name: "", from: null, link: "", swapped: false, ...more },
});

/** 接著寫、朋友傳來的同一張、第一次來、又來了 */
function begin(live: boolean): Round {
  if (!live) return fresh(firstPaper(BANK));
  const url = new URLSearchParams(window.location.search);
  const code = url.get("p") ?? "";
  const from = readScore(url.get("s"));
  // 同一張考卷可能有兩個朋友傳來，分數不同就當成新的一張
  const link = code && `${code}&s=${from ?? ""}`;
  const kept = readSheet(load("sessionStorage", NOW), BANK);
  if (kept && kept.sheet.link === link) return kept;
  const asked = readPaper(code, BANK);
  if (asked) return fresh(asked.paper, { from, link, swapped: from !== null && !asked.same });
  const seen = readSeen();
  return fresh(seen.length ? drawPaper(BANK, seen) : firstPaper(BANK), { link });
}

const PING = "life-exam:nav";
const onNav = (fn: () => void) => {
  for (const e of ["popstate", "hashchange", PING]) window.addEventListener(e, fn);
  return () => {
    for (const e of ["popstate", "hashchange", PING]) window.removeEventListener(e, fn);
  };
};
const ping = () => window.dispatchEvent(new Event(PING));
const never = () => () => {};
/** 答完到章落下的那一拍。最後一題多吊一下胃口；關閉動態效果的人沒有動畫可看，等短一點 */
const beatOf = (last: boolean) => (calm() ? 450 : last ? 1400 : 1000);
/** 章落下後先停一下讓人看清楚，再捲到「為什麼」。捲完之前不收點擊，手指才不會按歪 */
const LOOK = 240;
const SCROLLED = LOOK + 480;
/** 「下一題」剛變成「交卷」的這段時間不收，等不及一直按的人才看得到最後一題的解答 */
const TURNED = 500;
/** 手指按下去的時間。手機忙的時候點擊會排隊，等程式處理到才看時鐘就太晚了 */
const pressedAt = (e: React.MouseEvent) => Math.min(e.timeStamp, performance.now());
const toTop = () => window.scrollTo({ top: 0, behavior: "instant" });

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // LINE 內建瀏覽器常擋剪貼簿，退回舊方法
  }
  const back = document.activeElement as HTMLElement | null;
  const box = document.createElement("textarea");
  box.value = text;
  box.readOnly = true;
  box.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  document.body.append(box);
  box.focus({ preventScroll: true });
  box.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  box.remove();
  back?.focus({ preventScroll: true });
  return ok;
}

export default function LifeExam({ fontHref }: { fontHref: string }) {
  const live = useSyncExternalStore(never, () => true, () => false);
  useEffect(() => {
    // 字型最後才載，慢網路先看到題目
    for (const href of [fontHref, "https://fonts.googleapis.com/css2?family=Iansui&display=swap"]) {
      if ([...document.styleSheets].some((s) => s.href === href)) continue;
      document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href }));
    }
  }, [fontHref]);
  return <Desk live={live} />;
}

function Desk({ live }: { live: boolean }) {
  const [{ paper, sheet }, setRound] = useState<Round>(() => begin(live));
  // 程式接手那一刻換上真正的考卷；按鈕不重建，正按到一半也不會漏掉
  const [was, setWas] = useState(live);
  if (live !== was) {
    setWas(live);
    setRound(begin(live));
  }
  const [last, setLast] = useState<number | null>(null);
  /** 寫好了、章還沒蓋下來的那一題 */
  const [held, setHeld] = useState<{ i: number; pick: number; ms: number } | null>(null);
  /** 每題蓋章當下連對或連錯幾題 */
  const [runs, setRuns] = useState<Record<string, Run>>({});
  /** 剛按下交卷。重新整理、上一頁回來的成績單就不再重演一次 */
  const [handed, setHanded] = useState(false);
  const run = useRef<Run | null>(null);
  const hash = useSyncExternalStore(onNav, () => window.location.hash, () => "");
  const leaving = useRef(false);
  const lock = useRef(0);
  /** 這個時間以後才收「交卷」 */
  const redAt = useRef(0);
  /** 章落下之後，已經自己按去別題了 */
  const moved = useRef(false);
  const cards = useRef<(HTMLLIElement | null)[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const air = useRef<HTMLDivElement>(null);
  const purse = useRef<HTMLParagraphElement>(null);
  const falling = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const { picks } = sheet;
  const count = picks.filter((p) => p !== null).length;
  const done = count === SIZE;
  const report = done && hash === "#score";
  const score = scoreOf(paper, picks);

  useEffect(() => {
    if (live) keep("sessionStorage", NOW, JSON.stringify(sheet));
  }, [live, sheet]);

  // 網頁還在載入時先按的答案，補蓋章
  useEffect(() => {
    if (!live) return;
    const early = window.__lx;
    window.__lx = undefined;
    document.documentElement.classList.remove("lx-wait", "lx-slow");
    if (early?.name) setRound((r) => (r.sheet.name ? r : { ...r, sheet: { ...r.sheet, name: early.name.slice(0, 200) } }));
    if (early?.picks.length)
      setRound((r) => {
        if (r.sheet.picks.some((p) => p !== null) || r.sheet.link || r.paper.some((q, i) => q !== firstPaper(BANK)[i])) return r;
        const next = [...r.sheet.picks];
        for (const [i, p] of early.picks.map((x) => x.split(":").map(Number))) next[i] ??= p;
        return { ...r, sheet: { ...r.sheet, picks: next } };
      });
  }, [live]);

  // 還沒寫完就不該有 #score：有人把成績單那頁的網址直接傳出去，或再考一張後按下一頁。
  // 留著的話，最後一題一寫完就會跳走，看不到那題的解答
  useEffect(() => {
    if (!live || done || hash !== "#score" || leaving.current) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    ping();
  }, [live, done, hash]);

  // 看過的題目排到最後面，下次先出別題
  useEffect(() => {
    const now = paper.filter((_, i) => picks[i] !== null).map((q) => q.id);
    if (live && now.length) keep("localStorage", SEEN, JSON.stringify([...readSeen().filter((id) => !now.includes(id)), ...now].slice(-200)));
  }, [live, paper, picks]);

  // 換新考卷時退回前一頁，紀錄不會越疊越多
  useEffect(() => {
    const back = () => {
      // 用上一頁、下一頁走回來的成績單，不再演一次
      setHanded(false);
      if (!leaving.current) return;
      leaving.current = false;
      lock.current = performance.now() + 400;
      window.history.replaceState(null, "", window.location.pathname);
      ping();
      requestAnimationFrame(() => {
        toTop();
        heading.current?.focus({ preventScroll: true });
      });
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  function show(i: number, focus = true) {
    const card = cards.current[i];
    if (!card) return;
    moved.current = true;
    card.scrollIntoView({ block: "start", behavior: calm() ? "instant" : "smooth" });
    if (focus) card.querySelector<HTMLElement>(".lx-ask")?.focus({ preventScroll: true });
  }

  function answer(i: number, pick: number, at: number) {
    // 等章落下、畫面捲動的時候不收別題，連點的下一下才不會按錯
    if (picks[i] !== null || held || at < lock.current) return;
    const ms = beatOf(count === SIZE - 1);
    lock.current = performance.now() + ms + SCROLLED;
    setHeld({ i, pick, ms });
    falling.current = setTimeout(() => land(i, pick), ms);
    sound.begin();
    sound.cue("write");
    sound.hold();
  }

  /** 章落地：這一刻才批改 */
  function land(i: number, pick: number) {
    const q = paper[i];
    const ok = isRight(q, pick);
    const before = run.current ?? runOf(paper, picks);
    const now: Run = { ok, n: before.n && before.ok === ok ? before.n + 1 : 1 };
    const cost = ok ? 0 : (q.loss ?? 0);
    const weight = weightOf(q);
    run.current = now;
    moved.current = false;
    // 手機忙或剛切回來，章會晚一點才落下，從這一刻重新算
    lock.current = performance.now() + SCROLLED;
    if (count === SIZE - 1) redAt.current = performance.now() + TURNED;
    setRound((r) => (r.sheet.picks[i] !== null ? r : { ...r, sheet: { ...r.sheet, picks: r.sheet.picks.map((p, k) => (k === i ? pick : p)) } }));
    setRuns((r) => ({ ...r, [q.id]: now }));
    setLast(i);
    setHeld(null);
    sound.cue(isHot(now) ? "stamp-streak" : ok ? "stamp-right" : "stamp-wrong");
    sound.tense(count + 1, SIZE);
    buzz(weight);
    shake(desk.current, weight);
    if (weight >= 3) shake(bar.current, weight === 4 ? 1 : 0);
    if (isHot(now)) for (const ms of [170, 360]) setTimeout(() => shake(desk.current, 2), ms);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const card = cards.current[i];
        const told = card?.querySelector<HTMLElement>(".lx-told");
        if (!card || !told) return;
        const pad = card.querySelector(".lx-stamp");
        dust(air.current, pad, weight);
        if (ok && now.n >= 2) flowers(air.current, pad, now.n * 5);
        // 連錯越多題，錢飛得越兇
        if (cost) bills(air.current, purse.current, Math.min(4 + weight * 4 + (now.n - 1) * 6, 34), Math.min(500 + weight * 260 + (now.n - 1) * 250, 1700));
        // 正在打名字，或已經按去下一題，就別把人拉回來
        const busy = () => moved.current || document.activeElement instanceof HTMLInputElement;
        if (!busy()) told.focus({ preventScroll: true });
        // 先看清楚章，再把「為什麼」帶進畫面。題目不會被推出去
        setTimeout(() => {
          if (busy()) return;
          const floor = bar.current?.getBoundingClientRect().top ?? window.innerHeight;
          const need = told.getBoundingClientRect().bottom + 14 - floor;
          const room = card.getBoundingClientRect().top - 72;
          if (need > 0 && room > 0) window.scrollBy({ top: Math.min(need, room), behavior: calm() ? "instant" : "smooth" });
        }, calm() ? 0 : LOOK);
      }),
    );
  }
  useEffect(() => () => clearTimeout(falling.current), []);
  useEffect(() => {
    // 聲音檔排最後，字和圖都到了才抓
    const warm = () => sound.warm();
    if (document.readyState === "complete") warm();
    else window.addEventListener("load", warm, { once: true });
    return () => {
      window.removeEventListener("load", warm);
      sound.stop();
    };
  }, []);

  function submit(at: number) {
    if (!done || report) return;
    if (at < redAt.current) {
      redAt.current = Math.max(redAt.current, at + 400);
      return;
    }
    sound.handIn();
    setHanded(true);
    setLast(null);
    window.history.pushState({ lx: true }, "", `${window.location.pathname}${window.location.search}#score`);
    ping();
    toTop();
  }

  function again() {
    // 連點的第二下會落在新考卷上，別當成作答
    lock.current = performance.now() + 500;
    const name = sheet.name;
    setRound(fresh(drawPaper(BANK, readSeen(), sheet.ids), { name }));
    setLast(null);
    setRuns({});
    setHanded(false);
    run.current = null;
    sound.begin();
    if (report && window.history.state?.lx) {
      leaving.current = true;
      window.history.back();
      return;
    }
    window.history.replaceState(null, "", window.location.pathname);
    ping();
    toTop();
    heading.current?.focus({ preventScroll: true });
  }

  const setName = (name: string) => setRound((r) => ({ ...r, sheet: { ...r.sheet, name } }));
  const next = picks.findIndex((p) => p === null);

  if (report) return <Report paper={paper} picks={picks} name={sheet.name} from={sheet.from} fresh={handed} setName={setName} again={again} />;

  const part = (kind: Question["kind"]) =>
    paper.map((q, i) =>
      q.kind === kind ? (
        <Item key={q.id} q={q} no={i + 1} index={i} pick={picks[i]} held={held?.i === i ? held : null} just={last === i} run={runs[q.id]} onPick={(p, at) => answer(i, p, at)} box={(el) => { cards.current[i] = el; }} />
      ) : null,
    );

  return (
    <div className={`lx ${live ? "" : "lx-html"} ${held ? "lx-hush" : ""}`} style={{ "--stamp-mask": stampMask } as CSSProperties}>
      <div className="lx-desk" ref={desk}>
        <div className="lx-top">
          <AllToolsLink className="lx-back" />
          <Clock held={!!held} />
        </div>
        <div className="lx-paper">
          <Cat mood={held || last === null ? "calm" : isRight(paper[last], picks[last]) ? "pleased" : "stunned"} />
          <header className="lx-head">
            <h1 ref={heading} tabIndex={-1}>{EXAM_TITLE}</h1>
            <p>5 題，每題 {POINTS} 分。寫一題，蓋一個章。</p>
            <div className="lx-id">
              <NameField name={sheet.name} setName={setName} />
              <p className="lx-got">
                得分<b>{count ? score : ""}</b>
              </p>
            </div>
          </header>
          {sheet.from !== null && (
            <p className="lx-dare">
              朋友寫這張考了 <b>{sheet.from}</b> 分，換你。
              {sheet.swapped && <small>題庫更新過，有題目換掉了，跟朋友那張不完全一樣。</small>}
            </p>
          )}
          <section aria-labelledby="lx-tf">
            <h2 id="lx-tf">
              一、是非題<small>對的選 ○，錯的選 ✗</small>
            </h2>
            <ol className="lx-list">{part("tf")}</ol>
          </section>
          <section aria-labelledby="lx-who">
            <h2 id="lx-who">
              二、選擇題<small>圈出要負責的人</small>
            </h2>
            <ol className="lx-list">{part("who")}</ol>
          </section>
          <p className="lx-fine">
            這是遊戲，不是真的罰單，也不是法律意見。條文和金額核對到 {CHECKED}，實際怎麼罰，以當時的法規和主管機關認定為準。遊戲罰款是把你答錯、而且真的罰得到你的題目，用條文最低的金額加起來，不會有人來收。
          </p>
          <noscript>
            <p className="lx-dare">這張考卷要開啟 JavaScript 才能批改。</p>
          </noscript>
        </div>
      </div>
      <div className="lx-bar" ref={bar}>
        <div className="lx-bar-in">
          <p className="lx-late">
            題目沒載完整，網路穩一點再試。
            <button type="button" className="lx-retry" data-reload>重新整理</button>
          </p>
          <div className="lx-tally">
            <ol className="lx-slots" aria-label={`寫了 ${count} 題，共 ${SIZE} 題`}>
              {paper.map((q, i) => (
                <li key={q.id} aria-hidden="true">
                  {picks[i] === null ? i + 1 : <Mark ok={isRight(q, picks[i])} />}
                </li>
              ))}
            </ol>
            <Meter sum={lossOf(paper, picks)} jump={last !== null} box={purse} />
          </div>
          <SoundButton />
          {done ? (
            <button type="button" className="lx-go lx-go-red" onClick={(e) => submit(pressedAt(e))}>
              <span>交卷<span className="lx-more">，看成績</span></span>
            </button>
          ) : (
            <button type="button" className="lx-go" onClick={() => show(next)}>
              {count === 0 ? "開始寫" : next < Math.max(...picks.map((p, i) => (p === null ? -1 : i))) ? `補寫第 ${next + 1} 題` : "下一題"}
            </button>
          )}
        </div>
      </div>
      <div className="lx-air" ref={air} aria-hidden="true" />
    </div>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return (
    <svg className="lx-mark" viewBox="0 0 100 100" aria-hidden="true">
      <Shapes list={[ok ? tick : cross]} />
    </svg>
  );
}

function NameField({ name, setName }: { name: string; setName: (s: string) => void }) {
  return (
    <label className="lx-name">
      姓名
      <input
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, 200))}
        onBlur={(e) => setName(cleanName(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
        }}
        placeholder="可以不寫"
        autoComplete="off"
        enterKeyHint="done"
        title={`最多 ${NAME_MAX} 個字，只會出現在你的成績單上`}
      />
    </label>
  );
}

function Item({ q, no, index, pick, held, just, run, onPick, box }: { q: Question; no: number; index: number; pick: Pick; held: { pick: number; ms: number } | null; just: boolean; run?: Run; onPick: (p: number, at: number) => void; box: (el: HTMLLIElement | null) => void }) {
  const told = pick !== null;
  const ok = isRight(q, pick);
  const mine = held ? held.pick : pick;
  const cost = told && !ok ? (q.loss ?? 0) : 0;
  const streak = run ? runLine(run, cost) : "";
  const options = q.kind === "tf" ? SIGNS : q.options!;
  return (
    <li ref={box} className={`lx-q lx-q-${q.kind} ${told ? "lx-told-on" : ""} ${held ? "lx-held" : ""} ${just ? "lx-just" : ""}`} style={held ? ({ "--beat": `${held.ms}ms` } as CSSProperties) : undefined}>
      <div role="group" aria-labelledby={`lx-q${no}`}>
        <p className="lx-ask" id={`lx-q${no}`} tabIndex={-1}>
          <span className="lx-no">
            {no}.{told && <Mark ok={ok} />}
          </span>
          {q.q}
        </p>
        <div className="lx-row">
          <div className="lx-picks">
            {options.map((o, i) => (
              <button
                key={o}
                type="button"
                data-pick={`${index}:${i}`}
                suppressHydrationWarning
                className={`lx-pick ${mine === i ? "lx-mine" : ""} ${told && q.answer === i ? "lx-ans" : ""}`}
                aria-disabled={told || !!held}
                aria-pressed={mine === i}
                aria-label={q.kind === "tf" ? (i === 0 ? "○ 對" : "✗ 錯") : undefined}
                onClick={(e) => onPick(i, pressedAt(e))}
              >
                {q.kind === "who" && <span className="lx-num">{i + 1}</span>}
                <span>{o}</span>
              </button>
            ))}
          </div>
          <div className="lx-pad">
            {(held || just) && <Stamper down={!held} thrice={isHot(run)} />}
            {told ? (
              <div className={`lx-stamp lx-${q.stamp.tone}`} role="img" aria-label={`蓋章：${q.stamp.mark}，${q.stamp.text}`}>
                <b>{q.stamp.mark}</b>
                <span>{q.stamp.text}</span>
              </div>
            ) : (
              <span aria-hidden={!held} role={held ? "status" : undefined}>{held ? <em className="lx-sr">批改中</em> : "蓋章處"}</span>
            )}
          </div>
        </div>
      </div>
      {told && (
        <div className="lx-told" tabIndex={-1}>
          <p className="lx-verdict">
            {ok ? `答對，＋${POINTS} 分` : `答錯了，答案是 ${answerText(q)}`}
            {streak && <b className={`lx-run ${ok ? "lx-run-ok" : ""}`}>{streak}</b>}
          </p>
          {!ok && (
            <p className="lx-cost">
              {cost ? (
                <>
                  遊戲罰款 <b>＋{money(cost)} 元</b>
                  <small>用最低金額算，不是真的罰單</small>
                </>
              ) : (
                <small>遊戲罰款不變，{q.stamp.tone === "fine" ? "這張罰單不是開給你" : "這題沒有罰則"}</small>
              )}
            </p>
          )}
          <p className="lx-who">
            {q.stamp.tone === "fine" ? "會收到罰單的是：" : q.stamp.tone === "free" ? "可以這樣做的是：" : "這題在說的是："}
            <b>{q.stamp.who}</b>
          </p>
          <p>{q.why}</p>
          <p className="lx-extra">
            <b>{q.extra.label}</b>
            {q.extra.text}
          </p>
          {q.video && (
            <a className="lx-video" href={`https://youtube.com/shorts/${q.video.id}`} target="_blank" rel="noopener noreferrer">
              <Play size={18} aria-hidden="true" />
              <span>
                看短片：{q.video.title}
                <small>YouTube「蠻尼也讀」，會開新分頁</small>
              </span>
            </a>
          )}
          <details className="lx-law">
            <summary>
              <ChevronDown size={16} aria-hidden="true" />
              看條文原文
            </summary>
            <ul>
              {q.laws.map((l) => (
                <li key={l.label + l.quote}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>
                  <q>{l.quote}</q>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </li>
  );
}

function Report({ paper, picks, name, from, fresh, setName, again }: { paper: Question[]; picks: Pick[]; name: string; from: number | null; fresh: boolean; setName: (s: string) => void; again: () => void }) {
  const score = scoreOf(paper, picks);
  const title = TITLES[score];
  const loss = lossLine(paper, picks);
  const text = shareText(paper, score);
  const signed = cleanName(name);
  const [card, setCard] = useState<{ src: string; file: File } | null>(null);
  const [note, setNote] = useState("");
  /**
   * 成績單拍到桌上那 0.8 秒不收點擊，還在連點就再等一下，連點交卷才不會誤觸。
   * 比的是手指按下去的時間：手機忙的時候，點擊會排隊到成績單畫完才進來
   */
  const deaf = useRef(Infinity);
  const mash = (e: React.MouseEvent) => {
    const at = pressedAt(e);
    if (at >= deaf.current) return;
    e.preventDefault();
    e.stopPropagation();
    deaf.current = Math.max(deaf.current, at + 400);
  };
  const heading = useRef<HTMLHeadingElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const sheetBox = useRef<HTMLDivElement>(null);
  const air = useRef<HTMLDivElement>(null);
  const videos = paper.flatMap((q) => (q.video ? [q.video] : []));

  useEffect(() => {
    toTop();
    heading.current?.focus({ preventScroll: true });
    deaf.current = performance.now() + 800;
  }, []);

  // 成績單拍到桌上：考得好開花，照你的答案過日子會被罰就飛錢
  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => {
      shake(desk.current, 3);
      buzz(2);
      dust(air.current, sheetBox.current, 3);
      if (score >= 80) flowers(air.current, sheetBox.current, score === 100 ? 26 : 14);
      if (loss.sum) bills(air.current, sheetBox.current, Math.min(8 + Math.round(loss.sum / 3000), 24), 900);
    }, 290);
    return () => clearTimeout(t);
    // 只在交卷那一下演一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const cv = await drawCard(paper, picks, signed);
        const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, "image/png"));
        if (live && blob) setCard({ src: cv.toDataURL("image/png"), file: new File([blob], "life-exam.png", { type: "image/png" }) });
      } catch {
        if (live) setNote("成績單的圖畫不出來，先用下面的文字傳給朋友。");
      }
    }, card ? 400 : 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // card 只決定要不要等一下，不用因為它重畫
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper, picks, signed]);

  const inApp = () => /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|Barcelona|Threads|; wv\)/.test(navigator.userAgent);
  const canFile = () => !!card && !!navigator.canShare?.({ files: [card.file] });

  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(canFile() ? { files: [card!.file], text } : { text });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    copy();
  }
  async function copy() {
    setNote((await copyText(text)) ? "複製好了，貼到群組就行。朋友打開會是同一張考卷。" : `這裡不能自動複製，請長按選取：${challengeUrl(paper, score)}`);
  }
  async function save(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!card) return e.preventDefault();
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!canFile() || !(ios || inApp())) {
      // LINE、Threads 這些 App 裡的瀏覽器常常不能下載，按了沒反應，不能說存好了
      if (inApp()) {
        e.preventDefault();
        setNote("這裡不能直接下載。長按上面的成績單存圖，或是直接截圖。");
      } else setNote("圖開始下載了。沒看到的話，長按上面的成績單（電腦按右鍵）也能存。");
      return;
    }
    e.preventDefault();
    try {
      await navigator.share({ files: [card.file] });
    } catch (err) {
      if ((err as Error).name !== "AbortError") setNote("長按上面的成績單存圖，或是直接截圖。");
    }
  }

  return (
    <div className={`lx lx-report ${fresh ? "lx-fresh" : ""}`} onClickCapture={mash} style={{ "--stamp-mask": stampMask } as CSSProperties}>
      <div className="lx-desk" ref={desk}>
        <div className="lx-top">
          <AllToolsLink className="lx-back" />
          <SoundButton />
        </div>
        <h1 ref={heading} tabIndex={-1} className="lx-sr">
          成績單：{score} 分，{title.name}
        </h1>
        {from !== null && (
          <p className="lx-versus">
            朋友 <b>{from}</b> 分，你 <b>{score}</b> 分。{score > from ? "你贏了，快傳回去。" : score === from ? "平手，再寫一張分勝負。" : "輸了沒關係，下一張討回來。"}
          </p>
        )}
        <div className="lx-card" ref={sheetBox} style={{ aspectRatio: `${CARD.w} / ${CARD.h}` }}>
          {card ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.src} width={CARD.w} height={CARD.h} alt={`成績單：${score} 分，${title.name}。${title.line}${loss.text}。`} />
          ) : (
            <p>
              <b>{score}</b>
              {title.name}
              <small>成績單印製中…</small>
            </p>
          )}
        </div>
        <div className="lx-do">
          <button type="button" className="lx-go lx-go-red lx-wide" onClick={share}>
            <Share2 size={20} aria-hidden="true" />
            把成績單丟進群組
          </button>
          <a className="lx-go" href={`https://line.me/R/share?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={18} aria-hidden="true" />
            用 LINE 傳考卷
          </a>
          <button type="button" className="lx-go" onClick={copy}>
            <Copy size={18} aria-hidden="true" />
            複製考卷連結
          </button>
          <a className="lx-go" href={card?.src} download={`罰單考卷-${score}分.png`} aria-disabled={!card} onClick={save}>
            <Download size={18} aria-hidden="true" />
            存成績單
          </a>
          <button type="button" className="lx-go" onClick={again}>
            <RotateCcw size={18} aria-hidden="true" />
            再考一張
          </button>
          <p className="lx-note" role="status">{note}</p>
        </div>
        <div className="lx-paper lx-after">
          <NameField name={name} setName={setName} />
          <p className="lx-small">寫了名字，成績單會跟著改。名字只留在你這台裝置，不會上傳。</p>
          <h2>想知道為什麼</h2>
          {videos.map((v) => (
            <a key={v.id} className="lx-video" href={`https://youtube.com/shorts/${v.id}`} target="_blank" rel="noopener noreferrer">
              <Play size={18} aria-hidden="true" />
              <span>
                {v.title}
                <small>YouTube「蠻尼也讀」短片，會開新分頁</small>
              </span>
            </a>
          ))}
          {!videos.length && (
            <p>
              這張考卷的題目沒有對應短片。別的生活選擇題，在 YouTube
              <a href={SITE.social.youtube} target="_blank" rel="noopener noreferrer">「蠻尼也讀」</a>。
            </p>
          )}
          <button type="button" className="lx-look" onClick={() => window.history.state?.lx ? window.history.back() : (window.history.replaceState(null, "", window.location.pathname + window.location.search), ping(), toTop())}>
            回去看改好的考卷
          </button>
          {loss.sum > 0 && <p className="lx-small">罰款是遊戲裡的算法：答錯、而且真的罰得到你的題目，用條文最低的金額加起來。不是真的罰單，不會有人來收。</p>}
          <p className="lx-fine">這是遊戲，不是真的罰單，也不是法律意見。條文和金額核對到 {CHECKED}。</p>
        </div>
      </div>
      <div className="lx-air" ref={air} aria-hidden="true" />
    </div>
  );
}
