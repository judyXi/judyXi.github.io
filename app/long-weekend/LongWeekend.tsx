"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { ArrowDown, Minus, Plus } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { CHECKED_ON, DGPA, LONG_HOLIDAYS, dateOf, holidaysIn, label, monthOf, spanText, type Day } from "./calendar";
import { AddToCalendar, Out } from "./Cal";
import { dropParams, useEarly, useNow, useToday } from "./hooks";
import { breaksFile, googleBreak } from "./ics";
import { CatStrip, CopyButton } from "./parts";
import { PictureButton } from "./Picture";
import {
  DEFAULT_STATE,
  MAX_LEAVE,
  STORAGE_KEY,
  STYLES,
  breaksFrom,
  clampLeave,
  fewest,
  fromQuery,
  fromSaved,
  lengthOf,
  makePlan,
  readLeave,
  toQuery,
  toSaved,
  type Break,
  type State,
} from "./plan";
import { planText } from "./share";
import { Tickets } from "./Tickets";
import { HOLIDAY_NAMES, fromSaleQuery, lineOf, nextSales, nightBefore, justOpened, opensAt, rowOf, statusOf, timeLeft, leftText, type HolidayId, type LineId, type Sale } from "./trains";
import { YearView, monthOfFirst } from "./YearView";

const never = () => () => {};
const readSaved = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // 有些瀏覽器的無痕模式不給存
  }
};
const START = Date.parse(`${CHECKED_ON}T00:00:00+08:00`);

function goTo(id: string) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}

/** 要請的日子。超過 8 天就把連著的併成一段，不然一整面都是標籤 */
function Leaves({ days }: { days: Day[] }) {
  const runs: [Day, Day][] = [];
  for (const d of days) {
    const last = runs[runs.length - 1];
    if (days.length > 8 && last && last[1] === d - 1) last[1] = d;
    else runs.push([d, d]);
  }
  return (
    <p className="lw-leaves">
      <span>要請</span>
      {runs.map(([a, b]) => (
        <b key={a}>{spanText(a, b)}</b>
      ))}
    </p>
  );
}

/** 這段連假碰到哪個節日，就帶去看那一檔車票 */
function TicketLinks({ b, onPick }: { b: Break; onPick: (h: HolidayId) => void }) {
  const list = holidaysIn(b.start, b.end);
  if (!list.length) return null;
  return (
    <p className="lw-toticket">
      {list.map((h) => (
        <button key={h.id} type="button" className="lw-link" onClick={() => onPick(h.id as HolidayId)}>
          {HOLIDAY_NAMES[h.id as HolidayId]}車票哪天開賣
          <ArrowDown size={14} aria-hidden="true" />
        </button>
      ))}
    </p>
  );
}

/** 最上面那條：下一波搶票是什麼時候。點下去要看到同一張票，不能是別家的日期 */
function NextSale({ line, onPick }: { line: LineId; onPick: (h: HolidayId, l: LineId) => void }) {
  const now = useNow();
  const fresh = justOpened(now ?? START);
  const list = fresh.length ? fresh : nextSales(now ?? START);
  if (!list.length) return null;
  const s = list[0];
  const names = [...new Set(list.map((x) => (x.line === "thsr" ? "高鐵" : lineOf(x.line).name)))];
  const clock = fresh.length ? undefined : list.map((x) => lineOf(x.line).clock).find(Boolean);
  const who = names.length === 3 ? "高鐵、台鐵" : names.includes("台鐵・西部") && names.includes("台鐵・東部、跨線") ? "台鐵" : names.join("、");
  return (
    <a href="#sale" className="lw-next" onClick={() => onPick(s.holiday, (list.find((x) => x.line === line) ?? s).line)}>
      <span>
        {fresh.length ? (
          <b>剛剛開賣了</b>
        ) : (
          <>
            <b>下一波搶票</b> {nightBefore(s)}
          </>
        )}
      </span>
      <span>
        <span className="lw-gap">
          {who}
          {HOLIDAY_NAMES[s.holiday]}票
        </span>
        {now !== null && !fresh.length && <i>還有 {leftText(timeLeft(opensAt(s), now)).split(" ").slice(0, 2).join(" ")}</i>}
        {clock && <small>{clock.short}</small>}
      </span>
      <ArrowDown size={16} aria-hidden="true" />
    </a>
  );
}

function LeaveInput({ n, onChange, onEarly }: { n: number; onChange: (n: number) => void; onEarly: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const typed = useEarly(String(n), (v) => {
    const early = readLeave(v).n;
    if (early !== null) onEarly(early);
  });
  const pulled = useEarly(String(n), (v) => onEarly(Number(v)));
  const note = draft === null ? "" : readLeave(draft).note;
  const set = (x: number) => {
    setDraft(null);
    onChange(clampLeave(x));
  };
  return (
    <div className="lw-input">
      <label htmlFor="lw-n">能請幾天假？</label>
      <div className="lw-step">
        <button type="button" onClick={() => set(n - 1)} disabled={n <= 0} aria-label="少一天">
          <Minus size={22} aria-hidden="true" />
        </button>
        <span className="lw-num">
          <input
            id="lw-n"
            ref={typed}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={40}
            value={draft ?? String(n)}
            aria-describedby="lw-n-note"
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              setDraft(e.target.value);
              const r = readLeave(e.target.value);
              if (r.n !== null) onChange(r.n);
            }}
            onBlur={() => setDraft(null)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                set(n + (e.key === "ArrowUp" ? 1 : -1));
              }
            }}
          />
          <span aria-hidden="true">天</span>
        </span>
        <button type="button" onClick={() => set(n + 1)} disabled={n >= MAX_LEAVE} aria-label="多一天">
          <Plus size={22} aria-hidden="true" />
        </button>
      </div>
      <input
        type="range"
        ref={pulled}
        autoComplete="off"
        className="lw-range"
        min={0}
        max={MAX_LEAVE}
        step={1}
        value={n}
        aria-label="拖拉選天數"
        style={{ "--at": `${(n / MAX_LEAVE) * 100}%` } as React.CSSProperties}
        onChange={(e) => set(Number(e.target.value))}
      />
      <p id="lw-n-note" className="lw-notes" aria-live="polite">
        {note}
      </p>
    </div>
  );
}

function NoLeave({ today, onPick }: { today: Day; onPick: (h: HolidayId) => void }) {
  const list = LONG_HOLIDAYS.filter((h) => h.end >= today);
  return (
    <>
      <h2 className="lw-result">一天都不請，也有 {list.length} 次連假</h2>
      <ul className="lw-free">
        {list.map((h) => (
          <li key={h.id}>
            <b>{h.name}</b>
            <span>
              {label(h.start)}到 {label(h.end)}
            </span>
            <span>放 {h.end - h.start + 1} 天</span>
            <button type="button" className="lw-link" onClick={() => onPick(h.id as HolidayId)} aria-label={`${h.name}車票哪天開賣`}>
              車票
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function LongWeekend() {
  const today = useToday();
  const search = useSyncExternalStore(never, () => window.location.search, () => "");
  const saved = useSyncExternalStore(never, readSaved, () => null);
  // 自己改過 → 別人傳來的網址 → 上次存的 → 預設
  const [edited, setEdited] = useState<State | null>(null);
  const shared = useMemo(() => fromQuery(search), [search]);
  const kept = useMemo(() => fromSaved(saved), [saved]);
  const state = edited ?? shared ?? kept ?? DEFAULT_STATE;
  const { n, mode, mine } = state;

  const sentSale = useMemo(() => fromSaleQuery(search), [search]);
  const [linePick, setLinePick] = useState<LineId | null>(null);
  const [holidayPick, setHoliday] = useState<HolidayId | null>(null);
  const [trip, setTrip] = useState("");
  const line = linePick ?? sentSale?.line ?? "thsr";
  const holiday = holidayPick ?? sentSale?.holiday ?? null;
  /** 自己選過車票，就不再照朋友傳來的那張。選了連假，之前填的搭車日也要清掉，不然會蓋過去 */
  const pickSale = (h: HolidayId | null, l: LineId, keepTrip = false) => {
    setLinePick(l);
    setHoliday(h);
    if (!keepTrip) setTrip("");
    dropParams("sale", "pay");
  };
  const [month, setMonth] = useState<number | null | undefined>(undefined);

  const commit = (next: State) => {
    setEdited(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, toSaved(next));
    } catch {
      // 存不了就算了，這次照樣能用
    }
    // 改過就不是朋友傳來的那份了。車票和付款的參數要留著，不然下面那張卡會跳回預設的日期
    dropParams("n", "m", "d");
  };

  const plan = useMemo(() => (mode === "mine" ? null : makePlan(mode, n, today)), [mode, n, today]);
  const breaks = useMemo(() => plan?.breaks ?? breaksFrom(mine), [plan, mine]);
  const leaves = useMemo(() => breaks.flatMap((b) => b.leaves), [breaks]);
  const leaveSet = useMemo(() => new Set(leaves), [leaves]);
  const total = breaks.reduce((sum, b) => sum + lengthOf(b), 0);
  const need = plan && n > 0 && !breaks.length && mode !== "long" && mode !== "mine" ? fewest(mode, today) : null;
  const open = month === undefined ? monthOfFirst(leaves) : month;

  const toTicket = (h: HolidayId) => {
    pickSale(h, line);
    goTo("sale");
  };
  const toggle = (d: Day) => {
    setMonth(monthOf(d));
    const next = leaveSet.has(d) ? leaves.filter((x) => x !== d) : [...leaves, d].sort((a, b) => a - b);
    commit({ n, mode: "mine", mine: next });
  };
  /** 複製的文字附上這幾段碰到的、還沒開賣的車票 */
  const sales = () => {
    const now = Date.now();
    return breaks
      .flatMap((b) => holidaysIn(b.start, b.end))
      .map((h) => rowOf(line, h.id as HolidayId))
      .filter((r): r is Sale => !!r && r.opens !== null && statusOf(r, now) === "waiting");
  };
  const link = `?${toQuery(state)}#plan`;

  return (
    <div className="lw">
      <section className="lw-hero">
        <div className="lw-wrap">
          <AllToolsLink className="lw-back" />
          <div className="lw-top">
            <div>
              <h1>
                <span>2027 請幾天，</span>
                <span>躺幾天？</span>
              </h1>
              <NextSale line={line} onPick={pickSale} />
            </div>
            <LeaveInput
              n={n}
              onChange={(x) => commit({ n: x, mode, mine })}
              onEarly={(x) => commit({ ...(fromQuery(window.location.search) ?? fromSaved(readSaved()) ?? DEFAULT_STATE), n: x })}
            />
          </div>

          <div className="lw-styles" role="group" aria-label="想怎麼放">
            {STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={mode === s.id}
                onClick={() => {
                  setMonth(undefined);
                  commit({ n, mode: s.id, mine });
                }}
              >
                <b>{s.name}</b>
                <small>{s.hint}</small>
              </button>
            ))}
            {(mode === "mine" || mine.length > 0) && (
              <button type="button" aria-pressed={mode === "mine"} onClick={() => commit({ n, mode: "mine", mine })}>
                <b>我自己排的</b>
                <small>{mine.length} 天</small>
              </button>
            )}
          </div>

          <div id="plan" className="lw-plan">
            {n === 0 && mode !== "mine" ? (
              <NoLeave today={today} onPick={toTicket} />
            ) : breaks.length === 0 ? (
              <div className="lw-none">
                <h2 className="lw-result">{mode === "mine" ? "還沒挑日子" : need ? `${n} 天還不夠這樣排` : "今年排不出來了"}</h2>
                {mode === "mine" ? (
                  <p>在下面的月曆點上班日，要請的假就會排進來。</p>
                ) : need ? (
                  <>
                    <p>
                      「{STYLES.find((s) => s.id === mode)!.name}」最少要請 {need} 天。
                    </p>
                    <button type="button" className="lw-btn lw-btn-main" onClick={() => commit({ n: need, mode, mine })}>
                      用 {need} 天排看看
                    </button>
                  </>
                ) : (
                  <p>2027 年剩下的日子，已經沒有可以接起來的連假。</p>
                )}
              </div>
            ) : (
              <>
                <h2 className="lw-result" aria-live="polite">
                  <span>
                    請 <em>{leaves.length}</em> 天，
                  </span>
                  <span>
                    躺 <em>{breaks.length > 1 ? breaks.length : total}</em> {breaks.length > 1 ? "次" : "天"}
                  </span>
                  {breaks.length > 1 && <small>加起來 {total} 天</small>}
                </h2>
                {mode === "mine" && leaves.length > n && (
                  <p className="lw-over">
                    你填的是 {n} 天，這樣排多了 {leaves.length - n} 天。
                  </p>
                )}
                {mode === "mine" && leaves.length < n && <p>你填的是 {n} 天，還可以在下面的月曆再點 {n - leaves.length} 天。</p>}
                <ol className={breaks.length > 1 ? "lw-breaks lw-many" : "lw-breaks"}>
                  {breaks.map((b) => (
                    <li key={`${b.start}`}>
                      <CatStrip b={b} quiet={breaks.length > 1} />
                      <p className="lw-when-line">
                        <b>
                          {spanText(b.start, b.end)}
                        </b>
                        {breaks.length > 1 && <span>請 {b.leaves.length} 天，躺 {lengthOf(b)} 天</span>}
                      </p>
                      <Leaves days={b.leaves} />
                      <TicketLinks b={b} onPick={toTicket} />
                    </li>
                  ))}
                </ol>
                {plan && plan.left > 0 && <p className="lw-left">還剩 {plan.left} 天假沒用到，可以留著臨時請。</p>}
                {plan && plan.same.length > 0 && (
                  <p className="lw-same">
                    一樣躺 {total} 天，也可以改成這段：
                    {plan.same.slice(0, 2).map((b) => (
                      <button key={b.start} type="button" className="lw-link" onClick={() => commit({ n, mode: "mine", mine: b.leaves })}>
                        {label(b.start, false)} 到 {label(b.end, false)}
                      </button>
                    ))}
                  </p>
                )}
                <div className="lw-actions">
                  <CopyButton name="複製，傳給旅伴" text={() => planText(state, breaks, sales())} />
                  <PictureButton key={leaves.join()} breaks={breaks} />
                  <details className="lw-more">
                    <summary>放進行事曆</summary>
                    <AddToCalendar make={() => breaksFile(breaks)} google={breaks.length === 1 ? googleBreak(breaks[0]) : undefined} name="2027連休" back={link} steps />
                    {breaks.length > 1 && (
                      <p className="lw-tip">
                        Google 日曆一次加一段：
                        {breaks.map((b) => (
                          <Out key={b.start} href={googleBreak(b)}>
                            {label(b.start, false)} 那段
                          </Out>
                        ))}
                      </p>
                    )}
                  </details>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="lw-wrap lw-section lw-cols" aria-labelledby="year-title">
        <div>
          <h2 id="year-title">整年攤開看</h2>
          <p className="lw-lead">點月份打開月曆，再點上班日，就能自己加假、拿掉假。</p>
          <ul className="lw-legend">
            <li>
              <i className="lw-off" />
              公告放假
            </li>
            <li>
              <i className="lw-week" />
              週末
            </li>
            <li>
              <i className="lw-leave" />
              建議請假
            </li>
            <li>
              <i className="lw-work" />
              上班
            </li>
          </ul>
          <YearView leaves={leaveSet} breaks={breaks} today={today} open={open} onOpen={setMonth} onToggle={toggle} />
          {mode === "mine" && mine.length > 0 && (
            <button
              type="button"
              className="lw-link lw-copy"
              onClick={() => {
                setMonth(undefined);
                commit({ n, mode: "long", mine: [] });
              }}
            >
              清掉我排的，回到建議
            </button>
          )}
        </div>
        <aside className="lw-who" aria-labelledby="who-title">
          <h3 id="who-title">綠色是公告，紅色是建議</h3>
          <p>
            綠色照人事行政總處公告的 116 年（2027）辦公日曆，全年放 {DGPA.days} 天，<b>沒有補班日</b>。紅色是我們推算的，請假前先跟公司確認。
          </p>
          <ul>
            <li>
              <b>公務人員</b>照這份放。
            </li>
            <li>
              <b>一般公司</b>要照勞動部的規定，排班、輪班的看公司班表。
            </li>
            <li>
              <b>學校</b>看自己學校的行事曆。
            </li>
          </ul>
          <p className="lw-source">
            <Out href={DGPA.source.url}>人事總處：116 年辦公日曆表</Out>
            <Out href={DGPA.press.url}>人事總處新聞稿</Out>
            <span>{CHECKED_ON} 逐日核對</span>
          </p>
          <details className="lw-quotes">
            <summary>官網怎麼寫適用對象</summary>
            <ul>
              <li>「{DGPA.scope}」</li>
              <li>「{DGPA.labor}」</li>
              <li>「{DGPA.school}」</li>
            </ul>
          </details>
        </aside>
      </section>

      <Tickets line={line} holiday={holiday} tripText={trip} onTrip={setTrip} onPick={pickSale} />

      <section className="lw-wrap lw-section lw-end">
        <h2>還沒公告的，等官網出來才會寫</h2>
        <ul>
          <li>高鐵：母親節、端午、中秋、教師節的開賣日，還有春節幾點開賣。</li>
          <li>台鐵：端午、中秋的開賣日，還有春節花東實名制列車。</li>
          <li>春節的日期，兩家都可能照疏運計畫再調整。</li>
          <li>2028 年的辦公日曆，所以跨年連假只算到 2028/1/{dateOf(LONG_HOLIDAYS[LONG_HOLIDAYS.length - 1].end)}。</li>
        </ul>
        <p>免登入。你填的天數和日期只存在這台裝置，不會上傳。</p>
      </section>
    </div>
  );
}
