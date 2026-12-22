"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { day, iso, label, realDay, taipeiMidnight, taipeiToday, yearOf, type Day } from "./calendar";
import { AddToCalendar, Out } from "./Cal";
import { useAbroad, useEarly, useLoadedAt, useNow } from "./hooks";
import { googlePay, googleSale, payFile, payRemindAt, restFile, saleFile } from "./ics";
import { CopyButton, IMG } from "./parts";
import { PAY, STUCK, deadline, payBy, payQuery, payWhy, type Company } from "./pay";
import { payText, saleText } from "./share";
import {
  HOLIDAY_NAMES,
  LINES,
  TRA_MOVED,
  firstHoliday,
  leftText,
  lineOf,
  nightBefore,
  opensAt,
  rowForTrip,
  rowOf,
  rowsOf,
  saleQuery,
  statusOf,
  timeLeft,
  type HolidayId,
  type LineId,
  type Row,
  type Sale,
  type Status,
} from "./trains";

const FROM = day("2026-12-01");
const TO = day("2028-01-31");
const START = Date.parse("2026-12-23T00:00:00+08:00");

/** 日期格子的值。清空、打到一半、超出範圍都回 null */
function pick(value: string): Day | null {
  const d = realDay(value);
  return d !== null && d >= FROM && d <= TO ? d : null;
}

const STATUS_NAME: Record<Status, string> = { unknown: "還沒公告", waiting: "還沒開賣", open: "已開賣", over: "過了" };

function SaleTicket({ row, now }: { row: Row; now: number | null }) {
  const line = lineOf(row.line);
  const status = statusOf(row, now ?? START);
  const name = HOLIDAY_NAMES[row.holiday];
  const east = row.line === "tra-east" && row.holiday === "cny" && status !== "over";
  const there = useAbroad(row.opens === null ? null : opensAt(row));
  // 幾點開賣是推的，當天官網要是還不能訂，得說得出為什麼
  const early = line.clock && row.opens !== null && status === "open" && now !== null && now < opensAt(row) + 86_400_000;
  return (
    <div className={`lw-ticket lw-ticket-${status}`} aria-live="polite">
      <p className="lw-ticket-top">
        <span>
          {line.name}　<b>{name}</b>
        </span>
        <span className="lw-stamp">{STATUS_NAME[status]}</span>
      </p>
      {row.opens === null ? (
        <>
          <p className="lw-when lw-when-none">{status === "over" ? "過完了" : "還沒公告"}</p>
          <p className="lw-night">
            {status === "over" ? `${name}已經過了。` : `${line.company}的 2027 年開賣表裡還沒有${name}。官網公告以後才會有日期，這裡不先猜。`}
          </p>
        </>
      ) : (
        <>
          <p className="lw-when">
            <b>{label(row.opens, false)}</b>
            <span>{label(row.opens).replace(label(row.opens, false), "")}凌晨</span>
            <b>0:00</b>
            {line.clock && status === "waiting" && <small className="lw-guess">官網只寫日期，0:00 是照往年推的</small>}
          </p>
          {status === "waiting" ? (
            <p className="lw-night">
              就是 <mark>{nightBefore(row)}</mark>
              <span>不是 {label(row.opens, false)} 晚上</span>
            </p>
          ) : (
            <p className="lw-night">{status === "open" ? "已經開賣了，直接去訂。" : "這個連假過完了。"}</p>
          )}
          {early && <p className="lw-note">{line.clock!.short}還不能訂的話，先看一下高鐵官網的公告。</p>}
          {status === "waiting" && there && (
            <p className="lw-note">
              上面是台灣時間。換成你手機的時間，是 <b>{there}</b>。
            </p>
          )}
          <dl className="lw-facts">
            <div>
              <dt>買得到</dt>
              <dd>
                {label(row.from)}到 {label(row.to)}的車票
              </dd>
            </div>
            <div>
              <dt>適用</dt>
              <dd>{line.area}</dd>
            </div>
          </dl>
          {status === "waiting" && now !== null && <Countdown sale={row} now={now} />}
          {status === "waiting" && (
            <>
              <AddToCalendar file={saleFile(row)} google={googleSale(row)} name={`${line.name}${name}`} back={`?${saleQuery(row)}#sale`} steps />
              <p className="lw-tip">
                手機行事曆會在{there && "台灣時間的"}前一晚 9 點和 11 點 50 分各響一次。Google 日曆照你自己的通知設定，存之前看一下通知有沒有開。
              </p>
            </>
          )}
          {status === "open" && (
            <div className="lw-cal-row">
              <Out href={line.book.url} className="lw-btn lw-btn-main">
                去{line.book.name}
              </Out>
              <a href="#pay" className="lw-btn">
                訂到了，看幾號前付錢
              </a>
            </div>
          )}
        </>
      )}
      {row.line !== "thsr" && row.holiday === "cny" && status === "waiting" && (
        <p className="lw-note">台鐵在表上註明：春節的日期會照核定的疏運計畫調整。開賣前一天再點原文看一次。</p>
      )}
      {line.clock && status === "waiting" && (
        <p className="lw-note">
          {line.clock.text} <Out href={line.clock.url}>{line.clock.name}</Out>
        </p>
      )}
      {east && <p className="lw-note">春節另外有花蓮、台東的實名制列車，開賣日不一樣，2027 年的還沒公告。</p>}
      <p className="lw-source">
        <Out href={line.source.url}>{line.source.name}</Out>
        <span>{line.source.checked} 查證・台灣時間</span>
      </p>
      {status === "waiting" && row.opens !== null && (
        <CopyButton className="lw-link lw-copy" name="複製這張，傳給同行的人" text={() => saleText(row)} />
      )}
    </div>
  );
}

function Countdown({ sale, now }: { sale: Sale; now: number }) {
  const left = timeLeft(opensAt(sale), now);
  const soon = left.days === 0 && left.hours === 0 && left.minutes < 10;
  return (
    <p className="lw-count" role="timer" aria-live="off">
      還有 <b>{leftText(left)}</b>
      {soon && <span>先登入，票量和站名都選好</span>}
    </p>
  );
}

function AllRows({ line, now, onPick }: { line: LineId; now: number; onPick: (h: HolidayId) => void }) {
  const list = rowsOf(line);
  const next = list.find((r): r is Sale => r.opens !== null && statusOf(r, now) === "waiting" && opensAt(r) > now);
  const first = list.filter((r): r is Sale => r.opens !== null && opensAt(r) > now).sort((a, b) => a.opens - b.opens)[0] ?? next;
  return (
    <details className="lw-all">
      <summary>{lineOf(line).name}全年開賣日一次看</summary>
      <div className="lw-table">
        <table>
          <thead>
            <tr>
              <th scope="col">連假</th>
              <th scope="col">{lineOf(line).clock ? "哪天開賣" : "0:00 開賣"}</th>
              <th scope="col">買得到的車票</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const s = statusOf(r, now);
              return (
                <tr key={r.holiday} className={s === "over" || s === "open" ? "lw-done" : ""}>
                  <th scope="row">
                    <button type="button" onClick={() => onPick(r.holiday)}>
                      {HOLIDAY_NAMES[r.holiday]}
                    </button>
                  </th>
                  {r.opens === null ? (
                    <td colSpan={2}>還沒公告</td>
                  ) : (
                    <>
                      <td>
                        {label(r.opens)}
                        {s === "open" ? <small>已開賣</small> : s === "over" ? <small>過了</small> : null}
                      </td>
                      <td>
                        {label(r.from, false)}–{label(r.to, false)}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {lineOf(line).clock && <p className="lw-tip">{lineOf(line).clock!.short}</p>}
      {first && (
        <AddToCalendar file={restFile(first)} google={googleSale(first)} name="全年開賣" back={`?${saleQuery(first)}#sale`} />
      )}
      {first && <p className="lw-tip">「加進手機行事曆」會把還沒開賣的全部放進去。Google 日曆一次只能加一個，按了會先加最近的{HOLIDAY_NAMES[first.holiday]}。</p>}
    </details>
  );
}

/** 從 LINE 換到手機瀏覽器、傳給別人時，選好的日期跟著網址走 */
function fromPayQuery(search: string): { company: Company; booked: string; trip: string } | null {
  const m = (new URLSearchParams(search).get("pay") ?? "").match(/^(thsr|tra)\.(\d{4}-\d{2}-\d{2})\.(\d{4}-\d{2}-\d{2})$/);
  return m && pick(m[2]) !== null && pick(m[3]) !== null ? { company: m[1] as Company, booked: m[2], trip: m[3] } : null;
}

function PayCard({ line, sale, trip, today, search }: { line: LineId; sale: Sale | null; trip: Day | null; today: Day; search: string }) {
  const now = useNow();
  const sent = fromPayQuery(search);
  const [companyPick, setCompany] = useState<Company | null>(null);
  const [bookedPick, setBooked] = useState<string | null>(null);
  const [tripPick, setTrip] = useState<string | null>(null);
  const company = companyPick ?? sent?.company ?? null;
  const bookedText = bookedPick ?? sent?.booked ?? null;
  const tripText = tripPick ?? sent?.trip ?? null;
  const who: Company = company ?? (line === "thsr" ? "thsr" : "tra");
  const rule = PAY[who];
  const firstBooked = sale && sale.opens > today ? sale.opens : today;
  const booked = bookedText === null ? firstBooked : pick(bookedText);
  const going = tripText === null ? (trip ?? (sale && sale.to >= firstBooked ? Math.max(sale.from, firstBooked) : firstBooked + 28)) : pick(tripText);
  const d = booked !== null && going !== null ? deadline(who, booked, going) : null;
  const bookedShown = bookedText ?? iso(firstBooked);
  const tripShown = tripText ?? (going === null ? "" : iso(going));
  const bookedRef = useEarly(bookedShown, setBooked);
  const tripRef = useEarly(tripShown, setTrip);
  const there = useAbroad(d?.kind === "day" ? taipeiMidnight(d.by + 1) : null);
  return (
    <div className="lw-pay">
      <div className="lw-seg" role="group" aria-label="訂到哪一家">
        {(["thsr", "tra"] as const).map((c) => (
          <button key={c} type="button" aria-pressed={who === c} onClick={() => setCompany(c)}>
            我訂到{PAY[c].company}
          </button>
        ))}
      </div>
      {rule.checked === null ? (
        <div className="lw-paybig">
          <p className="lw-payline">看訂位紀錄上寫的付款期限</p>
          <p>訂位成功的畫面和訂位紀錄都會寫最晚哪一天付。{rule.company}的付款規則我們還沒對到官網原文，先不替你算。</p>
          <Out href={rule.record.url} className="lw-btn lw-btn-main">
            查{rule.record.name}
          </Out>
        </div>
      ) : (
        <>
          <div className="lw-dates">
            <label>
              哪天訂到的
              <input ref={bookedRef} type="date" autoComplete="off" min={iso(FROM)} max={iso(TO)} value={bookedShown} onChange={(e) => setBooked(e.target.value)} />
            </label>
            <label>
              哪天搭車
              <input ref={tripRef} type="date" autoComplete="off" min={iso(FROM)} max={iso(TO)} value={tripShown} onChange={(e) => setTrip(e.target.value)} />
            </label>
          </div>
          <div className="lw-paybig" aria-live="polite">
            {d === null || booked === null || going === null ? (
              <p className="lw-payline lw-payline-no">{bookedShown && tripShown ? "只能算 2026/12 到 2028/1 的日期，請再選一次" : "兩格都選好日期，就會算給你看"}</p>
            ) : d.kind === "wrong" ? (
              <p className="lw-payline lw-payline-no">搭車日比訂票日還早，看一下是不是選反了</p>
            ) : (
              <>
                <p className="lw-payfrom">
                  {label(booked)}訂的{rule.company}票
                </p>
                <p className="lw-payline">{d.kind === "departure" ? `${rule.sameDay}付完` : payBy(who, d.by)}</p>
                <p>
                  {d.kind === "departure" ? "當天訂、當天搭，建議訂到就付。" : payWhy(who, booked, going, d.by)}
                  沒付錢，座位就會放掉。
                </p>
                {there && d.kind === "day" && (
                  <p className="lw-note">
                    這是台灣的日期。{label(d.by)}過完的時候，你手機的時間是 <b>{there}</b>。
                  </p>
                )}
                {d.kind === "day" && d.by === today && <p className="lw-note">就是今天。</p>}
                {d.kind === "day" && d.by < today && <p className="lw-note">這個期限已經過了，先去訂票紀錄看座位還在不在。</p>}
                {d.kind === "day" && now !== null && payRemindAt(d.by) > now && (
                  <AddToCalendar make={() => payFile(who, booked, d.by)} google={googlePay(who, booked, d.by)} name={`${rule.company}付款期限`} back={`?${payQuery(who, booked, going)}#pay`} />
                )}
                <CopyButton className="lw-link lw-copy" name="複製這句，傳給訂票的人" text={() => payText(who, booked, going, d)} />
              </>
            )}
          </div>
          <details className="lw-quotes">
            <summary>官網原文（{rule.checked} 查證）</summary>
            <ul>
              {rule.source.quotes.map((q) => (
                <li key={q}>「{q}」</li>
              ))}
            </ul>
            <Out href={rule.source.url}>{rule.source.name}</Out>
          </details>
          <p className="lw-tip">訂票紀錄上寫的跟這裡不一樣，就照訂票紀錄。</p>
        </>
      )}

      <h3 id="stuck">卡住了怎麼辦</h3>
      <div className="lw-stuck">
        {STUCK[who].list.map((h) => (
          <details key={`${who}${h.q}`}>
            <summary>{h.q}</summary>
            <p>{h.a}</p>
            {h.quote && <p className="lw-quote">官網寫：「{h.quote}」</p>}
            {h.link && <Out href={h.link.url}>{h.link.name}</Out>}
          </details>
        ))}
        {STUCK[who].source && (
          <p className="lw-source">
            <Out href={STUCK[who].source!.url}>{STUCK[who].source!.name}</Out>
            <span>{PAY[who].checked} 查證</span>
          </p>
        )}
      </div>
    </div>
  );
}

/** 平常日什麼時候開放訂，照官網的話講，不替人推日期 */
const USUAL: Record<Company, string> = {
  thsr: "平常的車票，官網寫 29 天內的都能訂（搭車當天也算一天），每逢週五、週六可以多訂到四週後的週日。",
  tra: "平常的車票，官網寫搭車前四週（28 天）開始訂，每逢週五可以多訂到四週後的週日。",
};

/** 選的那天不在連假開賣表裡 */
function NoSale({ line, trip, today }: { line: LineId; trip: Day | null; today: Day }) {
  const { company, book } = lineOf(line);
  const who: Company = line === "thsr" ? "thsr" : "tra";
  const old = trip !== null && trip >= today && yearOf(trip) === 2026;
  return (
    <div className="lw-ticket" aria-live="polite">
      <p className="lw-when lw-when-none">{trip === null ? "這天查不到" : label(trip)}</p>
      <p className="lw-night">
        {trip === null
          ? "請重新選一次日期，這裡只查得到 2026/12 到 2028/1。"
          : trip < today
            ? "這天已經過了。"
            : old
              ? "2026 年的車票都已經開賣了，直接去訂。"
              : `不在${company}的連假開賣表裡。${USUAL[who]}`}
      </p>
      {old ? (
        <div className="lw-cal-row">
          <Out href={book.url} className="lw-btn lw-btn-main">
            去{book.name}
          </Out>
        </div>
      ) : (
        trip !== null &&
        trip >= today && (
          <p className="lw-source">
            <Out href={PAY[who].source.url}>{who === "thsr" ? "高鐵〈網路訂票〉訂位受理時間" : "臺鐵〈網路購票〉可訂票日期"}</Out>
          </p>
        )
      )}
    </div>
  );
}

type Props = {
  line: LineId;
  holiday: HolidayId | null;
  tripText: string;
  onTrip: (value: string) => void;
  onPick: (h: HolidayId | null, l: LineId, keepTrip?: boolean) => void;
};

export function Tickets({ line, holiday, tripText, onTrip, onPick }: Props) {
  const now = useNow();
  const t = now ?? START;
  const loadedAt = useLoadedAt();
  const today = taipeiToday(t);
  const tripRef = useEarly("", onTrip);
  const search = useSyncExternalStore(() => () => {}, () => window.location.search, () => "");
  const trip = pick(tripText);
  const rows = rowsOf(line);
  const byTrip = trip === null ? undefined : rowForTrip(line, trip);
  const chosen = (byTrip ? byTrip.holiday : holiday && rowOf(line, holiday) ? holiday : null) ?? firstHoliday(line, loadedAt);
  const row = rowOf(line, chosen)!;
  const lost = tripText !== "" && !byTrip;
  const choose = (h: HolidayId) => onPick(h, line);
  return (
    <>
      <section id="sale" className="lw-green" aria-labelledby="sale-title">
        <div className="lw-wrap">
          <h2 id="sale-title">返鄉車票哪天開賣？</h2>
          <div className="lw-two">
            <div>
              <p className="lw-ask">搭什麼</p>
              <div className="lw-chips" role="group" aria-label="搭什麼車">
                {LINES.map((l) => (
                  <button key={l.id} type="button" aria-pressed={l.id === line} onClick={() => onPick(holiday, l.id, true)}>
                    {l.name}
                  </button>
                ))}
              </div>
              {line === "tra-east" && <p className="lw-tip">到宜蘭、花蓮、台東，或走南迴的選這個。</p>}
              <p className="lw-ask">哪個連假</p>
              <div className="lw-chips lw-chips-small" role="group" aria-label="哪個連假">
                {rows
                  .filter((r) => statusOf(r, t) !== "over")
                  .map((r) => (
                    <button key={r.holiday} type="button" aria-pressed={!lost && r.holiday === chosen} onClick={() => choose(r.holiday)}>
                      {HOLIDAY_NAMES[r.holiday]}
                    </button>
                  ))}
              </div>
              <label className="lw-trip">
                或直接選搭車那天
                <input ref={tripRef} type="date" autoComplete="off" min={iso(FROM)} max={iso(TO)} value={tripText} onChange={(e) => onTrip(e.target.value)} />
              </label>
              {line !== "thsr" && (
                <p className="lw-moved">
                  台鐵換網址了，舊的 railway.gov.tw 預計 2027/1/1 停用，書籤記得改成 www.trc.com.tw。
                  <Out href={TRA_MOVED.url}>看公告</Out>
                </p>
              )}
            </div>
            <div className="lw-window">
              <Image src={`${IMG}/station-cat.webp`} width={546} height={640} alt="戴站長帽的布偶貓趴在車票上" className="lw-station" />
              {lost ? (
                <NoSale line={line} trip={trip} today={today} />
              ) : (
                <SaleTicket key={`${line}${chosen}`} row={row} now={now} />
              )}
            </div>
            <AllRows key={line} line={line} now={t} onPick={choose} />
          </div>
        </div>
      </section>

      <section id="pay" className="lw-wrap lw-section" aria-labelledby="pay-title">
        <h2 id="pay-title">搶到了，幾號前要付錢？</h2>
        <PayCard key={`${line}${chosen}${tripText}`} line={line} sale={row.opens === null ? null : row} trip={trip} today={today} search={search} />
      </section>
    </>
  );
}
