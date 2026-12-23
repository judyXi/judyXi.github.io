"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Gift, House, List, Maximize, Minimize, PartyPopper, Trophy, Users, Volume2, VolumeX } from "lucide-react";
import { Cat, PlaceSetting, Turntable } from "./Art";
import Confetti from "./Confetti";
import { Fit, clip, ems, layout, letters, nameLines, preloadGlyphs, useBox, useFontTick } from "./Fit";
import { isCalm, toggleFullscreen, useCanFullscreen, useFullscreen, useTakeover } from "./device";
import { MAX_AT_ONCE, activeWins, clearStage, draw, nameTag, nextPrize, openSeats, personOf, pool, prizeOf, reveal, type Party, type Person } from "./party";
import { Bonus, Cancel, Help, People, Prizes, Winners, type PanelName } from "./Panels";
import { splitPrize } from "./roster";
import { sound, useSound } from "./sound";
import { partyStore, useSafe, useSetup, type Pace } from "./store";

/** roll 鼓聲中、land 翻牌中 */
type Run = { batchId: string; phase: "roll" | "land"; step: number };
type Phase = "idle" | "roll" | "land" | "won" | "sealed";

/** roll 轉多久；gap 蓋著牌停多久；step 每張隔多久；last 最後一張多等多久（毫秒） */
const TIME: Record<Pace, { roll: number; gap: number; step: number; last: number }> = {
  quick: { roll: 1600, gap: 350, step: 300, last: 250 },
  normal: { roll: 4600, gap: 650, step: 620, last: 700 },
  long: { roll: 8800, gap: 900, step: 950, last: 1500 },
  manual: { roll: Infinity, gap: 650, step: 700, last: 900 },
};
/** 連點、手抖：這麼短的時間內再按一次不算 */
const BOUNCE = 380;
/** 剛開始轉、剛揭曉的時候，先不理下一次按 */
const HOLD = 1300;
/** 一直按、兩個人輪流按：要停這麼久再按，才會收掉得主或開始抽下一個獎。不然會一路把獎抽光 */
const PAUSE = 700;
/** 台上的名字最長放這麼多（以中文字計）。英文全名約 60 個字母，超過才用刪節號 */
const NAME = 36;

/** 名字切成幾張牌：中文一個字一張，英文一個單字一張，太長就分三段 */
export function slices(name: string): string[] {
  const all = letters(name);
  if (all.length <= 5 && !/[A-Za-z0-9]/.test(name)) return all.filter((c) => c.trim());
  const words = name.match(/[^\s・·‧-]+[・·‧-]?/g) ?? [];
  if (words.length >= 2 && words.length <= 4) return words;
  if (all.length <= 3) return [name];
  const n = Math.ceil(all.length / 3);
  return [0, 1, 2].map((i) => all.slice(i * n, (i + 1) * n).join("")).filter((s) => s.trim());
}

export default function Stage({ party, onHome, onGames }: { party: Party; onHome: () => void; onGames: () => void }) {
  useTakeover();
  const setup = useSetup();
  const pace = setup?.pace ?? "normal";
  const safe = useSafe();
  const full = useFullscreen();
  const canFull = useCanFullscreen();
  const { muted } = useSound();
  const [run, setRun] = useState<Run | null>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [note, setNote] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({});
  /** 這一次是在這個分頁現場揭曉的，才放彩帶；重新整理回來看到的不放 */
  const [fresh, setFresh] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<number>());
  const lastPress = useRef(0);
  const since = useRef(0);

  const batch = party.batch;
  const live = run && batch && run.batchId === batch.id ? run : null;
  const phase: Phase = !batch ? "idle" : batch.shown ? "won" : (live?.phase ?? "sealed");
  const busy = phase === "roll" || phase === "land" || phase === "sealed";
  const prize = prizeOf(party, batch?.prizeId ?? party.prizeId)!;
  const inPool = useMemo(() => pool(party), [party]);
  const open = openSeats(party, prize.id);
  const most = Math.min(open, inPool.length, MAX_AT_ONCE);
  const count = Math.max(1, Math.min(most, counts[prize.id] ?? (prize.seats >= 5 ? 5 : 1)));
  const winners = batch ? batch.winIds.map((id) => ({ win: party.wins.find((w) => w.id === id)!, who: personOf(party, party.wins.find((w) => w.id === id)!.personId)! })) : [];

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current.clear();
  }, []);
  const later = useCallback((f: () => void, ms: number) => {
    const t = window.setTimeout(() => {
      timers.current.delete(t);
      f();
    }, ms);
    timers.current.add(t);
  }, []);
  useEffect(
    () => () => {
      clearTimers();
      sound.stop();
    },
    [clearTimers],
  );
  useEffect(() => {
    sound.warm();
    root.current?.focus({ preventScroll: true });
  }, []);
  // 別的分頁把這一抽收掉、揭曉了，這邊的鼓聲也要停
  const running = !!live && !batch?.shown;
  useEffect(() => {
    if (!running) return;
    return () => {
      clearTimers();
      sound.hush();
    };
  }, [running, clearTimers]);
  // 等一下會出現的字先抓好
  const everyName = party.people.length;
  useEffect(() => {
    const p = partyStore.get();
    if (p) preloadGlyphs(p.people.map(nameTag).join("") + p.prizes.map((z) => z.name).join("") + "恭喜得獎抽獎中");
  }, [everyName]);

  // ── 抽獎流程 ─────────────────────────────────────────
  function finish(batchId: string) {
    since.current = Date.now();
    clearTimers();
    setFresh(batchId);
    partyStore.update((p) => (p ? reveal(p, batchId) : p));
    sound.win();
  }
  function land(batchId: string, many: number, steps: number) {
    clearTimers();
    since.current = Date.now();
    setRun({ batchId, phase: "land", step: 0 });
    sound.hush();
    const t = TIME[pace];
    // 人多的時候翻快一點，整批不超過六秒
    const step = many > 1 ? Math.max(140, Math.min(t.step, 6000 / many)) : t.step;
    let at = t.gap;
    for (let i = 1; i <= steps; i++) {
      const last = i === steps;
      if (last && steps > 1) at += t.last;
      later(() => {
        if (last) return finish(batchId);
        setRun({ batchId, phase: "land", step: i });
        sound.flip(i === steps - 1);
      }, at);
      at += step;
    }
  }
  const stepsOf = (p: Party) => {
    const ids = p.batch?.winIds ?? [];
    if (ids.length !== 1) return ids.length;
    const who = personOf(p, p.wins.find((w) => w.id === ids[0])!.personId)!;
    return slices(clip(who.name, NAME)).length + (who.tag ? 1 : 0);
  };
  function begin() {
    if (most < 1) return;
    const before = party.rev;
    const now = partyStore.update((p) => (p ? draw(p, count) : p));
    // 另一個分頁剛好也在抽：這邊不重複抽，直接接它的結果
    if (!now?.batch || now.batch.shown || now.rev === before) return;
    const { id, winIds } = now.batch;
    setNote("");
    since.current = Date.now();
    setRun({ batchId: id, phase: "roll", step: 0 });
    sound.roll();
    const { roll } = TIME[pace];
    const span = Number.isFinite(roll) ? roll : 7000;
    later(() => sound.tense(1), span * 0.36);
    later(() => sound.tense(2), span * 0.7);
    if (Number.isFinite(roll)) later(() => land(id, winIds.length, stepsOf(now)), roll);
  }
  function next() {
    setFresh("");
    setRun(null);
    partyStore.update((p) => (p ? clearStage(p) : p));
  }
  /** 主持人的那一顆大按鈕：空白鍵、Enter、簡報筆、點一下，都走這裡 */
  function press() {
    const now = Date.now();
    const gap = now - lastPress.current;
    lastPress.current = now;
    if (gap < BOUNCE || panel) return;
    if (phase === "idle") {
      if (gap < PAUSE) return;
      if (open > 0) begin();
      else if (nextPrize(party)) next();
      else setPanel("winners");
    } else if (phase === "roll") {
      if (now - since.current > HOLD && batch) land(batch.id, batch.winIds.length, stepsOf(party));
    } else if (phase === "sealed" && batch) {
      sound.wake();
      land(batch.id, batch.winIds.length, stepsOf(party));
    } else if (phase === "won" && gap >= PAUSE && now - since.current > HOLD) next();
  }
  function openPanel(p: PanelName) {
    if (busy) return;
    setNote("");
    setPanel(p);
  }
  /** 特地去改人數，就不是手滑，下一次按馬上算數 */
  const setCount = (n: number) => {
    lastPress.current = 0;
    setCounts((c) => ({ ...c, [prize.id]: Math.max(1, Math.min(most, n)) }));
  };

  // ── 鍵盤 ─────────────────────────────────────────────
  const onKey = (e: KeyboardEvent) => {
    if (panel || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const at = e.target as HTMLElement | null;
    if (at?.closest("input, textarea, select, dialog")) return;
    // 簡報筆：往前的鍵（下一頁、→、↓）都是抽。往回的鍵（上一頁、←、↑）和黑畫面鍵 B 都不動作，
    // 在台上按錯，全公司都看得到。換獎、改人數、加碼用滑鼠按
    const pen = ["PageDown", "ArrowRight", "ArrowDown"].includes(e.key);
    if (pen || e.code === "Space" || e.key === "Enter") {
      // 用 Tab 走到別的按鈕上，空白鍵和 Enter 才讓那顆按鈕自己處理
      const other = at?.closest("button");
      if (other && !other.dataset.main && !pen) return;
      e.preventDefault();
      // 按住不放只算一次
      if (e.repeat) lastPress.current = Date.now();
      else press();
      return;
    }
    if (e.repeat) return;
    const act: Record<string, () => void> = {
      KeyX: () => openPanel(phase === "won" ? "cancel" : "winners"), Delete: () => openPanel(phase === "won" ? "cancel" : "winners"),
      KeyL: () => openPanel("winners"), KeyP: () => openPanel("prizes"), KeyN: () => openPanel("people"), KeyG: () => !busy && onGames(),
      KeyM: () => sound.toggle(), KeyF: () => void toggleFullscreen(), KeyH: () => openPanel("help"), Slash: () => openPanel("help"),
    };
    const f = act[e.code];
    if (!f) return;
    e.preventDefault();
    f();
  };
  const keyRef = useRef(onKey);
  useEffect(() => {
    keyRef.current = onKey;
  });
  useEffect(() => {
    const down = (e: KeyboardEvent) => keyRef.current(e);
    // 有些瀏覽器在放開空白鍵時才觸發按鈕，一起擋掉
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target as HTMLElement | null)?.closest("input, textarea, dialog, button:not([data-main])")) e.preventDefault();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // ── 按鈕列：滑鼠停幾秒就自己收起來，投影上只剩獎項和名字 ──
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let t = 0;
    const wake = () => {
      setQuiet(false);
      clearTimeout(t);
      t = window.setTimeout(() => {
        if (!root.current?.querySelector(".ld-bar :focus-visible")) setQuiet(true);
      }, 3500);
    };
    // 用 Tab 走到按鈕上的時候，按鈕要看得到
    const onTab = (e: KeyboardEvent) => e.key === "Tab" && wake();
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", onTab);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onTab);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, []);

  const cancelled = winners.filter((x) => x.win.state !== "won").length;
  const upNext = nextPrize(party);
  const label =
    phase === "roll" ? "停！" : phase === "land" ? "翻牌中" : phase === "sealed" ? "揭曉" : phase === "won"
      ? open > 0 && inPool.length > 0 ? (cancelled ? `補抽 ${Math.min(open, inPool.length)} 位` : `繼續抽，還有 ${open} 位`) : upNext && inPool.length > 0 ? "下一個獎" : "收起來"
      : open < 1 ? (upNext ? "下一個獎" : "看得獎名單") : count > 1 ? `開始抽 ${count} 位` : "開始抽";
  const stuck = phase === "idle" && open > 0 && most < 1;
  const { rank, item } = splitPrize(prize.name);
  const drawn = activeWins(party, prize.id).filter((w) => !batch?.winIds.includes(w.id)).map((w) => personOf(party, w.personId)!);
  const taken = activeWins(party).length - (busy ? winners.length : 0);
  const say = phase === "won" ? `${prize.name}，得獎的是 ${winners.filter((x) => x.win.state === "won").map((x) => nameTag(x.who)).join("、")}` : phase === "roll" ? "抽獎中" : "";

  return (
    <div
      ref={root}
      tabIndex={-1}
      className="ld-stage"
      data-phase={phase}
      data-quiet={quiet && !panel ? "" : undefined}
      data-many={winners.length > 1 ? "" : undefined}
      // 用滑鼠點過的按鈕不要留著焦點，不然下一次按空白鍵會變成再點它一次
      onClickCapture={(e) => {
        if (e.detail > 0 && !panel) (document.activeElement as HTMLElement | null)?.blur?.();
      }}
    >
      <div className="ld-rays" aria-hidden="true" />
      <PlaceSetting className="ld-seat ld-seat-1" />
      <PlaceSetting className="ld-seat ld-seat-2" />
      <PlaceSetting className="ld-seat ld-seat-3" />
      <PlaceSetting className="ld-seat ld-seat-4" />
      <Spinner phase={phase} />

      <p className="ld-chip ld-title">{clip(party.title || "尾牙抽獎", 18)}</p>
      <p className="ld-chip ld-tally">
        待抽 <b>{inPool.length + (busy ? winners.length : 0)}</b> 人<i>・</i>已中 <b>{taken}</b> 人
      </p>

      <section className="ld-plate" aria-label="抽獎">
        <Cat />
        {fresh === batch?.id && phase === "won" && <Confetti big={winners.length === 1} />}
        {phase === "idle" ? (
          <div className="ld-idle">
            <p className="ld-line" style={{ "--em": 4 } as React.CSSProperties}>{rank ? <b className="ld-rank">{rank}</b> : <span>{prize.bonus ? "加碼獎" : "現在要抽"}</span>}</p>
            <Fit text={item} lines={3} max={44} className="ld-main" />
            <div className="ld-foot">
              {note && (
                <p className="ld-note" role="status">
                  {note}
                </p>
              )}
              {stuck ? (
                <p>沒有人可以抽了。按「名單」補人，或把不抽的人放回來。</p>
              ) : open < 1 ? (
                <p>這個獎抽完了：{clip(drawn.map(nameTag).join("、"), 60)}</p>
              ) : (
                <>
                  <p>
                    {prize.seats === 1 ? "只有 1 位" : open === prize.seats ? `共 ${prize.seats} 位` : `共 ${prize.seats} 位，還有 ${open} 位`}
                    {inPool.length < open && <b>・待抽的只剩 {inPool.length} 人</b>}
                  </p>
                  {drawn.length > 0 && !note && <p className="ld-drawn">已抽出：{clip(drawn.map(nameTag).join("、"), 46)}</p>}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="ld-show">
            <p className="ld-line" style={{ "--em": ems(clip(item, 26)) + (rank ? ems(rank) + 1.4 : 0.4) } as React.CSSProperties}>
              {rank && <b className="ld-rank">{rank}</b>}
              <span>{clip(item, 26)}</span>
            </p>
            <div className="ld-main">
              {phase === "roll" ? <Flicker people={party.people} /> : phase === "sealed" ? <Fit text="結果已經抽好了" className="ld-fill" /> : winners.length > 1 ? <Many list={winners} step={phase === "won" ? Infinity : (live?.step ?? 0)} /> : <One who={winners[0].who} step={phase === "won" ? Infinity : (live?.step ?? 0)} void={winners[0].win.state !== "won"} />}
            </div>
            <p className="ld-foot" data-cheer={phase === "won" ? "" : undefined}>
              {phase === "roll" && (winners.length > 1 ? `抽獎中，這次抽 ${winners.length} 位` : "抽獎中")}
              {phase === "land" && (winners.length > 1 ? "一個一個來" : "是誰呢")}
              {phase === "sealed" && "剛剛抽到一半，得主沒有變。按揭曉就翻牌。"}
              {phase === "won" && (winners.length > 1 ? `恭喜這 ${winners.length - cancelled} 位！` : "恭喜得獎！")}
            </p>
          </div>
        )}
      </section>

      {!safe && <p className="ld-warn">這個瀏覽器存不了進度，重新整理就會不見。請換 Chrome、Edge 或 Safari。</p>}
      <p className="sr-only" role="status" aria-live="assertive">
        {say}
      </p>

      <div className="ld-bar">
        {phase === "idle" && open > 1 && most > 1 && (
          <div className="ld-count" role="group" aria-label="一次抽幾位">
            <button type="button" onClick={() => setCount(count - 1)} disabled={count <= 1} aria-label="少抽一位">
              −
            </button>
            <span>一次 {count} 位</span>
            <button type="button" onClick={() => setCount(count + 1)} disabled={count >= most} aria-label="多抽一位">
              ＋
            </button>
            {most > 2 && (
              <button type="button" className="ld-all" onClick={() => setCount(most)} disabled={count >= most}>
                {most}位
              </button>
            )}
          </div>
        )}
        {phase === "won" && (
          <button type="button" className="ld-second" onClick={() => openPanel("cancel")}>
            人不在？抽錯？
          </button>
        )}
        <button type="button" data-main="" className="ld-go" onClick={press} disabled={phase === "land" || stuck}>
          {label}
        </button>
        <nav className="ld-tools" aria-label="主持人工具">
          <Tool icon={<Gift />} text="加碼" onClick={() => openPanel("bonus")} off={busy} />
          <Tool icon={<List />} text="獎項" onClick={() => openPanel("prizes")} off={busy} />
          <Tool icon={<Trophy />} text="得獎" onClick={() => openPanel("winners")} off={busy} />
          <Tool icon={<Users />} text="名單" onClick={() => openPanel("people")} off={busy} />
          <Tool icon={<PartyPopper />} text="遊戲" onClick={onGames} off={busy} />
          <Tool icon={muted ? <VolumeX /> : <Volume2 />} text={muted ? "沒聲音" : "有聲音"} onClick={sound.toggle} pressed={!muted} />
          {canFull && <Tool icon={full ? <Minimize /> : <Maximize />} text={full ? "縮小" : "全螢幕"} onClick={() => void toggleFullscreen()} />}
          <Tool icon={<House />} text="離開" onClick={onHome} />
        </nav>
      </div>

      {panel === "bonus" && <Bonus party={party} onClose={() => setPanel(null)} onDone={setNote} />}
      {panel === "prizes" && <Prizes party={party} onClose={() => setPanel(null)} />}
      {panel === "winners" && <Winners party={party} onClose={() => setPanel(null)} onNote={setNote} />}
      {panel === "people" && <People party={party} onClose={() => setPanel(null)} />}
      {panel === "help" && <Help onClose={() => setPanel(null)} />}
      {panel === "cancel" && batch && (
        <Cancel
          party={party}
          ids={batch.winIds}
          onClose={() => setPanel(null)}
          onDone={(text) => {
            setNote(text);
            setPanel(null);
            setRun(null);
          }}
        />
      )}
    </div>
  );
}

function Tool({ icon, text, onClick, off, pressed }: { icon: React.ReactNode; text: string; onClick: () => void; off?: boolean; pressed?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={off} aria-pressed={pressed}>
      <span aria-hidden="true">{icon}</span>
      {text}
    </button>
  );
}

/** 轉桌：平常慢慢轉，抽的時候越轉越快，翻牌時停下來 */
function Spinner({ phase }: { phase: Phase }) {
  const el = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | null>(null);
  const speed = useRef(1);
  useEffect(() => {
    if (isCalm() || !el.current?.animate) return;
    const a = el.current.animate([{ transform: "translate(-50%,-50%) rotate(0deg)" }, { transform: "translate(-50%,-50%) rotate(360deg)" }], { duration: 90_000, iterations: Infinity });
    anim.current = a;
    return () => a.cancel();
  }, []);
  useEffect(() => {
    const a = anim.current;
    if (!a) return;
    const goal = phase === "roll" ? 26 : phase === "land" || phase === "sealed" ? 0.0001 : 1;
    // 起步慢慢加速，停的時候一秒內煞住。用 updatePlaybackRate 才不會每調一次就頓一下
    const t = window.setInterval(() => {
      const gap = goal - speed.current;
      const there = Math.abs(gap) < 0.02;
      speed.current = there ? goal : speed.current + gap * (phase === "roll" ? 0.045 : 0.16);
      a.updatePlaybackRate(speed.current);
      if (there) clearInterval(t);
    }, 50);
    return () => clearInterval(t);
  }, [phase]);
  return (
    <div ref={el} className="ld-turn">
      <Turntable />
    </div>
  );
}

/** 鼓聲中：名字一直換。只是演出，得主早就決定好了 */
function Flicker({ people }: { people: Person[] }) {
  const [ref, box] = useBox<HTMLDivElement>();
  const text = useRef<HTMLSpanElement>(null);
  const [calm] = useState(isCalm);
  useLayoutEffect(() => {
    if (calm || !box.w) return;
    let last = -1;
    const show = () => {
      if (!text.current) return;
      let i = Math.floor(Math.random() * people.length);
      if (i === last) i = (i + 1) % people.length;
      last = i;
      const name = clip(people[i].name, 14);
      text.current.style.fontSize = `${layout(name, box.w, box.h, 1).size}px`;
      text.current.textContent = name;
    };
    show();
    const t = window.setInterval(show, 75);
    return () => clearInterval(t);
  }, [people, box, calm]);
  return (
    <div ref={ref} className="ld-fit ld-fill ld-flick" aria-hidden="true">
      {calm ? <span style={{ fontSize: Math.min(box.h * 0.5, box.w * 0.18) }}>？？？</span> : <span ref={text} />}
    </div>
  );
}

/** 一位得主：一個字一張牌，一張一張翻開 */
function One({ who, step, void: gone }: { who: Person; step: number; void: boolean }) {
  const [ref, box] = useBox<HTMLDivElement>();
  const name = clip(who.name, NAME);
  const parts = slices(name);
  const done = step >= parts.length;
  const spaced = parts.length > 1 && parts.join("").length < letters(name).length;
  const tagH = who.tag ? box.h * 0.24 : 0;
  // 翻完之後照一般的字排；翻牌時每張牌的位置和翻完一樣，字不會跳
  const long = parts.length > 1 && letters(name).length > 9;
  const fit = layout(name, box.w * (long ? 1 : 0.96), box.h - tagH, long ? 3 : 1);
  const size = fit.size * (long && step !== Infinity ? 0.9 : 1);
  return (
    <div ref={ref} className="ld-one" data-void={gone ? "" : undefined}>
      {size > 0 && (
        <p className="ld-name" style={{ fontSize: size, gap: spaced ? "0 .26em" : 0 }} aria-hidden={step === Infinity ? undefined : true}>
          {long && step === Infinity
            ? fit.lines.map((l, i) => <span key={i} className="ld-row">{l}</span>)
            : parts.map((c, i) => (
                <span key={i} className="ld-card" data-up={step > i ? "" : undefined}>
                  <span>{c}</span>
                </span>
              ))}
        </p>
      )}
      {who.tag && (
        <div className="ld-who" style={{ height: tagH }} data-up={step > parts.length ? "" : undefined}>
          {step > parts.length ? <Fit text={who.tag} max={20} cap={tagH * 0.72} className="ld-fill" /> : done && <Fit text={`哪一位${clip(who.name, 8)}？`} cap={tagH * 0.62} className="ld-fill" />}
        </div>
      )}
    </div>
  );
}

/** 一次好幾位：排成格子，一張一張翻。長名字換行、佔兩三格，不會縮成一條看不見的小字，也不拖累別人 */
function Many({ list, step }: { list: { win: { id: string; state: string }; who: Person }[]; step: number }) {
  const [ref, box] = useBox<HTMLUListElement>();
  useFontTick();
  const names = list.map((x) => clip(x.who.name, NAME));
  const gap = Math.min(box.w, box.h) * 0.024;
  const wide = names.map(ems);
  const usual = Math.max(2, wide.slice().sort((a, b) => a - b)[Math.floor((names.length - 1) / 2)]);
  /** 一排放 cols 格時，每個人佔幾格、多大 */
  const plan = (cols: number) => {
    const spans = wide.map((w) => Math.min(cols, 3, Math.max(1, Math.round(w / (usual * 1.3)))));
    let rows = 1;
    let used = 0;
    for (const s of spans) {
      if (used + s > cols) {
        rows++;
        used = 0;
      }
      used += s;
    }
    const w = (box.w - gap * (cols - 1)) / cols;
    const h = (box.h - gap * (rows - 1)) / rows;
    const cells = names.map((name, i) => {
      const room = w * spans[i] + gap * (spans[i] - 1);
      return { room, ...layout(name, room * 0.92, h * (list[i].who.tag ? 0.68 : 0.92), nameLines(name)) };
    });
    const sizes = cells.map((c) => c.size).sort((a, b) => a - b);
    // 大部分的人（最小的那兩成除外）名字最大；差不多大的時候，挑最小的那個也比較大的排法
    return { h, cells, best: sizes[Math.floor(names.length * 0.2)], score: sizes[Math.floor(names.length * 0.2)] + sizes[0] * 0.5 };
  };
  let at = plan(1);
  for (let c = 2; c <= names.length && box.w; c++) {
    const p = plan(c);
    if (p.score > at.score * 1.02) at = p;
  }
  return (
    <ul ref={ref} className="ld-many" style={{ gap }}>
      {at.best > 0 &&
        list.map(({ win, who }, i) => {
          const { room, size, lines } = at.cells[i];
          const tag = clip(who.tag, 12);
          return (
            <li
              key={win.id}
              className="ld-card"
              data-up={step > i ? "" : undefined}
              data-void={win.state === "won" ? undefined : ""}
              // 少一點點，免得小數點進位後一排塞不下，整個往下擠
              style={{ width: Math.floor(room) - 1, height: Math.floor(at.h) - 1, fontSize: Math.min(at.best, size) }}
            >
              <span>
                {lines.map((l, k) => (
                  <i key={k}>{l}</i>
                ))}
                {tag && <small style={{ fontSize: Math.min(at.best * 0.42, at.h * 0.22, (room * 0.92) / ems(tag)) }}>{tag}</small>}
              </span>
            </li>
          );
        })}
    </ul>
  );
}
