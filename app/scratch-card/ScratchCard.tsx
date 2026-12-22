"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import Bill from "./Bill";
import BookRun from "./BookRun";
import Coat from "./Coat";
import { ART, FAKE, TITLE, say } from "./copy";
import { Flakes } from "./flakes";
import { EMPTY, LEG, MAX_SLIPS, bookLeft, canFinish, canTake, finishBook, lastSlip, money, pack, reveal, rowsOf, signed, sumUp, take, unpack, type Game } from "./ledger";
import { Cat, IMG, MOODS, Tally, TicketFace, type Mood } from "./parts";
import { sound, useMuted } from "./sound";
import { TICKETS, TICKET_IDS, kindOf, ticketOf, type TicketId } from "./tickets";

type View = "table" | "run" | "bill";
/** 玩到一半離開、重新整理都接得回來；關掉分頁就清掉 */
const STORAGE_KEY = "scratch-card:v1";
const BILL_HASH = "#bill";
/** 剛發一張、剛翻開，這麼短的時間內再按，當作是手抖連點 */
const SETTLE_MS = 350;

function readSaved(): { game: Game; pick: TicketId; leg: number } | null {
  try {
    const d = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null") as { game?: string; pick?: string; leg?: number } | null;
    const game = unpack(d?.game ?? null);
    if (!game) return null;
    const pick = TICKET_IDS.find((id) => id === d?.pick) ?? lastSlip(game)!.id;
    const leg = Number(d?.leg);
    return { game, pick, leg: leg >= LEG.min && leg <= LEG.max && leg % LEG.step === 0 ? leg : LEG.base };
  } catch {
    return null;
  }
}

export default function ScratchCard({ children }: { children: React.ReactNode }) {
  const [game, setGame] = useState<Game>(EMPTY);
  const [pick, setPick] = useState<TicketId>("p2000");
  const [view, setViewState] = useState<View>("table");
  const [run, setRun] = useState<{ id: TicketId; book: number; from: number; done: boolean } | null>(null);
  const [leg, setLeg] = useState(LEG.base);
  const [fresh, setFresh] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const muted = useMuted();

  // 連點的時候，下一下會比畫面更新還早到，所以帳本另外留一份最新的
  const book = useRef<Game>(EMPTY);
  const at = useRef<View>("table");
  const busy = useRef(false);
  const lastAct = useRef(-SETTLE_MS);
  const stage = useRef<HTMLDivElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  const dust = useRef<HTMLCanvasElement>(null);
  const flakes = useRef<Flakes | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const commit = useCallback((next: Game) => {
    book.current = next;
    setGame(next);
  }, []);
  const setView = useCallback((next: View) => {
    at.current = next;
    setViewState(next);
  }, []);

  useEffect(() => {
    const saved = readSaved();
    const wantBill = window.location.hash === BILL_HASH;
    /* eslint-disable react-hooks/set-state-in-effect -- 瀏覽器儲存只能在載入後讀 */
    if (saved) {
      const showBill = wantBill;
      commit(showBill ? reveal(saved.game) : saved.game);
      setPick(saved.pick);
      setLeg(saved.leg);
      if (showBill) setView("bill");
    } else if (wantBill) {
      // 別人傳來的網址帶著 #bill，這裡沒有帳單可看，從頭開始
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    sound.warm();
    // 五張表情先抓好，刮開的那一刻才不會慢半拍
    for (const m of MOODS) new Image().src = `${IMG}/peek-${m}.webp`;
    // 票裡和帳單要用的圖晚一點再抓，不跟第一眼搶網路。抓好之後斷網也看得到
    const later = setTimeout(() => {
      for (const a of ART) new Image().src = `${IMG}/${a}.webp`;
    }, 1500);
    return () => {
      clearTimeout(later);
      sound.leave();
    };
  }, [commit, setView]);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (game.slips.length) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ game: pack(game), pick, leg }));
      else window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // 無痕模式等情況存不了，不影響玩
    }
  }, [game, pick, leg, loaded]);

  // 上一頁、下一頁：在帳單和票之間切換
  useEffect(() => {
    const onHash = () => {
      const bill = window.location.hash === BILL_HASH && book.current.slips.length > 0;
      moved.current = true;
      setFresh(false);
      if (bill) commit(reveal(book.current));
      // 清掉之後按下一頁，網址又帶著 #bill。不拿掉的話，下次的帳單會跟它同一個網址，「回去看票」就按不動
      else if (window.location.hash === BILL_HASH) window.history.replaceState(window.history.state, "", window.location.pathname);
      busy.current = false;
      setRun(null);
      setView(bill ? "bill" : "table");
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [commit, setView]);

  useEffect(() => {
    if (view === "bill" || !air.current || !dust.current) return;
    const f = new Flakes(air.current, dust.current);
    flakes.current = f;
    const onSize = () => f.resize();
    window.addEventListener("resize", onSize);
    return () => {
      window.removeEventListener("resize", onSize);
      f.stop();
      flakes.current = null;
    };
  }, [view]);

  // 換畫面後，把焦點和捲動位置帶到新的內容
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (view === "bill") heading.current?.focus({ preventScroll: true });
  }, [view]);

  const started = game.slips.length > 0;
  const cur = lastSlip(game);
  const sum = useMemo(() => sumUp(game), [game]);
  const id = started && view === "table" ? cur!.id : pick;
  const ticket = ticketOf(id);
  const rows = useMemo(() => rowsOf(game.slips), [game]);
  const row = rows[rows.length - 1];
  const kind = cur && game.open ? kindOf(ticketOf(cur.id).price, cur.prize) : null;
  const mood: Mood = !kind ? "normal" : kind === "more" ? "happy" : kind === "even" ? "relief" : kind === "less" ? "doubt" : "worry";
  const left = bookLeft(game, pick);
  const full = game.slips.length >= MAX_SLIPS;

  function deal() {
    sound.begin();
    const next = take(book.current, pick);
    if (next === book.current) return;
    lastAct.current = performance.now();
    sound.cue("take");
    moved.current = view === "run";
    setView("table");
    setRun(null);
    commit(next);
  }

  const finish = useCallback((how: "hand" | "button") => {
    const g = book.current;
    if (g.open) return;
    const slip = lastSlip(g)!;
    lastAct.current = performance.now();
    sound.swipe(1);
    sound.cue(kindOf(ticketOf(slip.id).price, slip.prize));
    const box = air.current?.getBoundingClientRect(), panel = stage.current?.querySelector(".sc-panel")?.getBoundingClientRect();
    if (box && panel)
      for (let i = 0; i < (how === "hand" ? 14 : 34); i++)
        flakes.current?.drop(panel.left - box.left + Math.random() * panel.width, panel.top - box.top + Math.random() * panel.height, 2, 0, 0, 20);
    commit(reveal(g));
  }, [commit]);

  function main() {
    if (at.current === "bill" || busy.current || performance.now() - lastAct.current < SETTLE_MS) return;
    if (!book.current.open) {
      sound.begin();
      finish("button");
    } else deal();
  }

  /** 整本連刮一開始和一結束，按鈕會換位置。連點的第二下會落在另一顆上面，不算 */
  const shifting = () => at.current === "run" && performance.now() - lastAct.current < SETTLE_MS;

  function wholeBook() {
    const g = book.current;
    if (at.current === "bill" || busy.current || shifting() || !canFinish(g, pick)) return;
    busy.current = true;
    lastAct.current = performance.now();
    sound.begin();
    const next = finishBook(g, pick);
    // 這一本從哪一張開始：同一款、同一本的才算
    const all = rowsOf(next.slips);
    const last = all[all.length - 1];
    const mine = all.filter((r) => r.id === pick && r.book === last.book);
    setRun({ id: pick, book: last.book, from: mine.length - bookLeft(g, pick), done: false });
    moved.current = true;
    setView("run");
    commit(next);
  }

  function stop() {
    // 連點兩下只記一次，不然要按兩次上一頁才回得去
    if (!book.current.slips.length || at.current === "bill" || shifting()) return;
    busy.current = false;
    commit(reveal(book.current));
    sound.settle();
    setRun(null);
    setFresh(true);
    moved.current = true;
    setView("bill");
    window.history.pushState(window.history.state, "", BILL_HASH);
  }

  function back() {
    // 從票那邊走過來的，就等於按上一頁；直接打開帳單網址的，沒有上一頁可以回
    if (fresh) window.history.back();
    else {
      window.history.replaceState(window.history.state, "", window.location.pathname);
      moved.current = true;
      setView("table");
    }
  }

  function again() {
    commit(EMPTY);
    moved.current = true;
    setRun(null);
    setView("table");
    if (fresh) window.history.back();
    else window.history.replaceState(window.history.state, "", window.location.pathname);
    setFresh(false);
  }

  const runRows = useMemo(() => (run ? rows.filter((r) => r.id === run.id && r.book === run.book) : []), [run, rows]);
  const beforeRun = useMemo(() => {
    const skip = new Set(runRows);
    const rest = rows.filter((r) => !skip.has(r));
    return { spent: rest.reduce((n, r) => n + r.price, 0), back: rest.reduce((n, r) => n + r.prize, 0), count: rest.length };
  }, [rows, runRows]);
  const running = view === "run" && !!run && !run.done;
  const endRun = useCallback(() => {
    busy.current = false;
    lastAct.current = performance.now();
    setRun((r) => (r && !r.done ? { ...r, done: true } : r));
  }, []);

  const spoken = running
    ? "貓正在刮整本"
    : view === "run"
      ? `整本刮完。目前花了 ${money(sum.spent)}，拿回 ${money(sum.back)}，輸贏 ${signed(sum.net)}`
      : cur && game.open
        ? `第 ${game.slips.length} 張，${cur.prize ? `中 ${money(cur.prize)}` : "沒中"}。目前輸贏 ${signed(sum.net)}`
        : cur
          ? `拿到第 ${game.slips.length} 張，還沒刮開`
          : "";
  const said = cur ? say(cur.id, ticketOf(cur.id).price, cur.prize, game.slips.length - 1) : undefined;

  return (
    <div ref={top} className="sc-root" data-ready={loaded || undefined}>
      <div className={`sc-table${started ? "" : " is-start"}`}>
        <div className="sc-wrap">
          <div className="sc-bar">
            <AllToolsLink className="sc-tools" />
            <button type="button" className="sc-mute" onClick={sound.toggle} aria-pressed={!muted} aria-label={muted ? "聲音關著，按一下打開" : "聲音開著，按一下關掉"}>
              {muted ? <VolumeX size={21} aria-hidden="true" /> : <Volume2 size={21} aria-hidden="true" />}
            </button>
          </div>

          {view === "bill" ? (
            <Bill game={game} leg={leg} onLeg={(n) => setLeg(Math.min(LEG.max, Math.max(LEG.min, n)))} onBack={back} onAgain={again} fresh={fresh} headingRef={heading} />
          ) : (
            <>
              <h1 ref={heading} tabIndex={-1} className={started ? "sc-title is-small" : "sc-title"}>
                <span>{TITLE.slice(0, 5)}</span>
                <span>{TITLE.slice(5)}</span>
              </h1>
              {!started && <p className="sc-sub">先在這裡刮個過癮，看看會輸多少。</p>}

              {view === "run" && run ? (
                <BookRun key={`${run.id}:${run.book}:${run.from}`} rows={runRows} from={run.from} before={beforeRun} done={run.done} onDone={endRun} />
              ) : (
                <>
                  {started && <Tally sum={sum} />}
                  <div ref={stage} className="sc-stage">
                    <canvas ref={dust} className="sc-dust" aria-hidden="true" />
                    <Cat mood={mood} />
                    <TicketFace
                      key={started ? game.slips.length : `start-${pick}`}
                      ticket={ticket}
                      said={said}
                      open={game.open}
                      className={started ? "is-dealt" : ""}
                      foot={started ? `第 ${row.book} 本・第 ${row.no} 張` : `一本 ${ticket.pack} 張，${money(ticket.pack * ticket.price)}`}
                    >
                      <Coat
                        seal={started ? String(game.slips.length) : `start-${pick}`}
                        open={started && game.open}
                        locked={!started}
                        label={started ? "用手指刮開" : ""}
                        onTouch={sound.begin}
                        onRub={(p) => {
                          sound.rub(Math.hypot(p.vx, p.vy));
                          stage.current?.style.setProperty("--lean", String(Math.max(-1, Math.min(1, (p.x / p.width) * 2 - 1))));
                          const box = air.current?.getBoundingClientRect(), panel = stage.current?.querySelector(".sc-panel")?.getBoundingClientRect();
                          if (box && panel && p.fresh) flakes.current?.drop(panel.left - box.left + p.x, panel.top - box.top + p.y, Math.min(7, 1 + p.fresh), p.vx, p.vy, 26);
                        }}
                        onDone={() => finish("hand")}
                      />
                      {!started && (
                        <button type="button" className="sc-start" onClick={deal}>
                          <span>
                            開始刮
                            <small>用模擬的 {money(ticket.price)}</small>
                          </span>
                        </button>
                      )}
                    </TicketFace>
                    <canvas ref={air} className="sc-air" aria-hidden="true" />
                  </div>
                </>
              )}

              {started && (
                <div className={`sc-acts${view === "run" && !running ? " is-after" : ""}`}>
                  {running ? (
                    <button type="button" className="sc-btn is-wide" onClick={endRun}>
                      直接看結果
                    </button>
                  ) : (
                    <>
                      <button type="button" className="sc-btn is-wide" onClick={main} disabled={game.open && !canTake(game)}>
                        {game.open ? `再刮一張 ${money(ticketOf(pick).price)}` : "懶得刮，直接翻開"}
                      </button>
                      <button type="button" className="sc-btn is-line" onClick={wholeBook} disabled={!canFinish(game, pick)}>
                        {left === 0 ? "這是最後一張" : left === ticketOf(pick).pack ? "整本刮完" : "這本刮完"}
                        <small>{left === 0 ? "刮完就整本了" : `${left} 張 ${money(left * ticketOf(pick).price)}`}</small>
                      </button>
                    </>
                  )}
                  <button type="button" className={`sc-btn is-main${running ? " is-wide" : ""}`} onClick={stop}>
                    收手看帳單
                  </button>
                </div>
              )}
              {full && <p className="sc-note">一輪最多 {MAX_SLIPS.toLocaleString("en-US")} 張，貓爪也鈍了。先看帳單吧。</p>}
              {!full && !running && left > 0 && !canFinish(game, pick) && (
                <p className="sc-note">
                  一輪最多 {MAX_SLIPS.toLocaleString("en-US")} 張，剩 {MAX_SLIPS - game.slips.length} 張，不夠刮完一本。先看帳單吧。
                </p>
              )}

              <div className="sc-picks" role="group" aria-label={started ? "換一種面額" : "選一種面額"}>
                {TICKETS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`is-${t.id}`}
                    aria-pressed={pick === t.id}
                    disabled={!game.open || running}
                    onClick={() => setPick(t.id)}
                  >
                    {money(t.price)}
                  </button>
                ))}
              </div>
              <p className="sc-foot">{started && !game.open ? "手上這張刮開之後，才能換面額。" : `全部是${FAKE}，也不用錢。`}</p>
            </>
          )}
          <p className="sr-only" aria-live="polite">
            {spoken}
          </p>
        </div>
      </div>
      {children}
    </div>
  );
}
