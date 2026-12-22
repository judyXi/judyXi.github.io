"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Minus, Plus, Printer, Send, ShoppingBasket, Table2 } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import Board, { Tick } from "./Board";
import Paper from "./Paper";
import Src from "./Src";
import {
  BASIS_LABEL, DAYS, FACT_LABEL, FIRE_SHORT, GENERAL, TOOL_TITLE, TOOL_URL, dateOf, dayOf, daysBetween, monthOf, shortDate, titleOf, weekday,
  type Day, type DayId, type Fact, type Table,
} from "./days";
import {
  MAX_NAME, MAX_OWN, addOwn, cleanName, clearChecks, daySum, headline, plainText, resetDay, rowsOf, setOff, setQty, sumFor, toBuy, toHash, toHashAll, toggle, touched, usedTables, uses,
  type Row, type State,
} from "./list";
import { answer, getFirst, getSnap, start, subscribe, update } from "./store";

type Toast = { text: string; undo?: State };
type Pop = "" | "print" | "share" | "copy";

/** 目前在哪個 App 裡面。LINE、FB、IG 自己的瀏覽器通常叫不出列印 */
const inApp = () => {
  const ua = navigator.userAgent;
  if (/\bLine\//i.test(ua)) return "line";
  return /FBAN|FBAV|FB_IAB|Instagram|Barcelona|Threads/i.test(ua) ? "other" : "";
};

async function copy(text: string): Promise<boolean> {
  try {
    // 有些內建瀏覽器會一直不回應，等 1 秒就換舊方法
    await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(no, 1000))]);
    return true;
  } catch {
    const box = document.createElement("textarea");
    box.value = text;
    box.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(box);
    box.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    box.remove();
    return ok;
  }
}

function FactLine({ label, f }: { label: string; f: Fact }) {
  return (
    <div className="bb-fact">
      <dt>{label}</dt>
      <dd>{f.text} <span className="bb-chip" data-basis={f.basis}>{FACT_LABEL[f.basis]}</span></dd>
    </div>
  );
}

/** 「也有人這樣」：跟多數說法不同的，一條一條列出來，後面掛出處 */
function Others({ t, rows }: { t: Table; rows: Row[] }) {
  const list = [
    ...(t.when.alts ?? []).map((a) => ({ of: "幾點", ...a })),
    ...(t.where.alts ?? []).map((a) => ({ of: "在哪", ...a })),
    ...rows.flatMap((r) => (r.alts ?? []).map((a) => ({ of: r.short ?? r.name, ...a }))),
  ];
  const loose = rows.filter((r) => r.basis === "start" && !r.keep).map((r) => r.short ?? r.name);
  const tips = GENERAL.filter((_, i) => rows.some((r) => [r.id === "meat", r.id === "meat5", r.id.startsWith("meat"), r.id === "fruit"][i]));
  return (
    <div className="bb-others">
      {list.length > 0 && (
        <section>
          <h4>也有人這樣</h4>
          <ul>{list.map((a, i) => <li key={i}><b>{a.of}</b><span>{a.text} <Src ids={a.src} /></span></li>)}</ul>
        </section>
      )}
      {!t.clear && (
        <section>
          <h4>擺的時候</h4>
          <ul>
            {tips.map((g) => { const [of, text] = g.text.split("："); return <li key={of}><b>{of}</b><span>{text} <Src ids={g.src} /></span></li>; })}
            {loose.length > 0 && <li><b>份數</b><span>{loose.join("、")}查不到固定說法，先寫一個好準備的數。</span></li>}
            <li><b>用火</b><span>{FIRE_SHORT.text} <Src ids={FIRE_SHORT.src} /> <a href="#bb-fire">燒金紙、爐火看這裡</a></span></li>
          </ul>
        </section>
      )}
      <details className="bb-basis">
        <summary>這桌照哪些資料寫的</summary>
        <ul>
          <li><b>幾點</b><Src ids={t.when.src} full /></li>
          <li><b>在哪</b><Src ids={t.where.src} full /></li>
          {rows.filter((r) => r.src.length).map((r) => <li key={r.key}><b>{r.short ?? r.name}</b><Src ids={r.src} full /></li>)}
        </ul>
      </details>
    </div>
  );
}

function ItemRow({ t, r, all, edit, onCheck, change }: {
  t: Table; r: Row; all?: string; edit: boolean; onCheck: (on: boolean) => void; change: (f: (s: State) => State) => void;
}) {
  const id = `bb-${t.id}-${r.id}`;
  if (edit) {
    return (
      <li className="bb-item bb-item-edit" data-off={r.off || undefined}>
        <span className="bb-name"><b>{r.name}</b>{r.off && <small>這桌不擺</small>}</span>
        {!r.off && (
          <span className="bb-step" role="group" aria-label={`${r.name}的份數`}>
            <button type="button" aria-label={`${r.name}少一${r.unit}`} disabled={r.qty <= 1} onClick={() => change((s) => setQty(s, t.id, r.id, r.qty - 1))}><Minus size={18} aria-hidden="true" /></button>
            <output>{r.qty}<small>{r.unit}</small></output>
            <button type="button" aria-label={`${r.name}多一${r.unit}`} disabled={r.qty >= 99} onClick={() => change((s) => setQty(s, t.id, r.id, r.qty + 1))}><Plus size={18} aria-hidden="true" /></button>
          </span>
        )}
        <button type="button" className="bb-mini" onClick={() => change((s) => setOff(s, t.id, r.id, !r.off))} aria-label={`${r.name}${r.off ? "要擺" : r.mine ? "刪掉" : "不擺"}`}>
          {r.off ? "要擺" : r.mine ? "刪掉" : "不擺"}
        </button>
      </li>
    );
  }
  return (
    <li className="bb-item" data-done={r.done || undefined}>
      <label>
        <input type="checkbox" className="bb-hide" autoComplete="off" data-key={r.key} checked={r.done} onChange={(e) => onCheck(e.target.checked)} aria-labelledby={`${id}-n ${id}-q`} aria-describedby={`${id}-t`} />
        <span className="bb-box" aria-hidden="true"><Tick on={r.done} /></span>
        <span className="bb-name">
          <b id={`${id}-n`}>{r.name}</b>
          <small id={`${id}-t`}>
            {r.keep && <span className="bb-chip" data-basis="keep">不用買</span>}
            {!r.mine && !r.changed && r.basis === "split" && <span className="bb-chip" data-basis="split">{BASIS_LABEL.split}</span>}
            {r.changed && <span className="bb-chip" data-basis="keep">照我家的</span>}
            {r.tip}
          </small>
        </span>
        <span className="bb-qty" id={`${id}-q`}>
          <span><b>{r.qty}</b>{r.unit}</span>
          {all && <small>{all}</small>}
        </span>
      </label>
    </li>
  );
}

function AddOwn({ t, s, change, say }: { t: Table; s: State; change: (f: (s: State) => State) => void; say: (t: Toast | null) => void }) {
  const [name, setName] = useState("");
  const [bad, setBad] = useState("");
  const full = s.own.filter((o) => o.table === t.id).length >= MAX_OWN;
  const add = (e: FormEvent) => {
    e.preventDefault();
    const clean = cleanName(name);
    if (!clean) return setBad("先打名字，例如：滷蛋");
    if (full) return setBad(`一桌最多加 ${MAX_OWN} 樣，先刪掉一樣再加`);
    setBad("");
    setName("");
    change((x) => addOwn(x, t.id, name));
    const whole = name.replace(/\s+/g, " ").trim();
    say({ text: [...clean].length < [...whole].length ? `名字太長，只留前面 ${MAX_NAME} 個字：${clean}` : `加好了：${clean}` });
  };
  return (
    <form className="bb-add" onSubmit={add} noValidate>
      <label htmlFor="bb-own">我家還會擺</label>
      <div>
        <input id="bb-own" type="text" value={name} placeholder="例如：滷蛋" autoComplete="off" enterKeyHint="done" aria-invalid={bad ? true : undefined} aria-describedby={bad ? "bb-own-bad" : undefined} onChange={(e) => { setName(e.target.value); setBad(""); }} />
        <button type="submit" className="bb-btn">加進這桌</button>
      </div>
      {bad && <p id="bb-own-bad" role="alert">{bad}</p>}
    </form>
  );
}

export default function Baibai({ children }: { children?: ReactNode }) {
  const { s, ready, noSave, ask, today } = useSyncExternalStore(subscribe, getSnap, getFirst);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const popBox = useRef<HTMLDivElement>(null);
  const [whole, setWhole] = useState(false);
  const [edit, setEdit] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pop, setPop] = useState<Pop>("");
  const [app, setApp] = useState("");
  /** 複製被擋住時，整段字攤開來讓人自己選 */
  const [manual, setManual] = useState("");
  const [paper, setPaper] = useState<"day" | "all">("day");

  useEffect(() => start(root.current), []);
  // 列印的樣式只管這一頁，離開就拿掉
  useEffect(() => {
    document.documentElement.dataset.baibai = "";
    return () => { delete document.documentElement.dataset.baibai; };
  }, []);
  // 小視窗：打開就把焦點帶進去；按 Esc 或點外面會關掉。Safari 點按鈕不會移焦點，所以 Esc 要整頁都聽
  useEffect(() => {
    if (!pop) return;
    popBox.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      root.current?.querySelector<HTMLElement>(".bb-bar-in [aria-expanded=true]")?.focus({ preventScroll: true });
      setPop("");
    };
    const away = (e: PointerEvent) => { if (!(e.target as Element).closest?.(".bb-bar")) setPop(""); };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", away);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", away);
    };
  }, [pop]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), toast.undo ? 9000 : 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const d: Day = dayOf(s.day);
  const t: Table = d.tables.find((x) => x.id === s.at[d.id]) ?? d.tables[0];
  const rows = rowsOf(s, t);
  const sum = daySum(s, d);
  const buy = toBuy(s, d);
  const left = buy.filter((r) => !r.done).length;
  const used = usedTables(s, d);
  const mine = uses(s, t);
  const full = rows.length > 0 && rows.every((r) => r.done);
  const allBought = buy.length > 0 && left === 0;
  const next = used[used.findIndex((x) => x.id === t.id) + 1];
  const over = today > DAYS[DAYS.length - 1].date;
  const away = today && !over ? daysBetween(today, d.date) : null;
  const optional = d.tables.filter((x) => x.optional && !uses(s, x));

  const change = (f: (s: State) => State) => { setToast(null); update(f); };
  const toTop = () => requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
  const pickDay = (day: DayId) => { setPop(""); setPaper("day"); setEdit(false); change((x) => ({ ...x, day })); };
  const pickTable = (id: string) => { setPop(""); setWhole(false); change((x) => ({ ...x, at: { ...x.at, [x.day]: id } })); };
  const wipe = (text: string, f: (s: State) => State) => { const undo = s; update(f); setToast({ text, undo }); };

  const link = () => `${TOOL_URL}${toHash(s, d, t.id)}`;
  const openPop = (which: Pop) => { setApp(inApp()); setPop(pop === which ? "" : which); };

  const print = (scope: "day" | "all") => {
    flushSync(() => { setPaper(scope); setPop(""); setToast(null); });
    try { window.print(); } catch { setToast({ text: "這裡叫不出列印。用 Safari 或 Chrome 打開再印。" }); }
  };
  const send = async () => {
    const text = plainText(s, d, link());
    // 電腦的系統分享沒有 LINE，直接複製比較快
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); setPop(""); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    await copyOr(text, "清單複製好了，貼給家人吧");
  };
  const copyOr = async (text: string, ok: string) => {
    if (await copy(text)) { setPop(""); setToast({ text: ok }); return; }
    setToast(null);
    setManual(text);
    setPop("copy");
  };
  // 換瀏覽器是同一個人接著用，六天都帶走
  const copyLink = () => copyOr(`${TOOL_URL}${toHashAll(s, d, t.id)}`, "連結複製好了，貼到 Safari 或 Chrome 打開");

  return (
    <div className="bb" ref={root} data-ready={ready || undefined}>
      <div className="bb-tool">
        <header className="bb-head">
          <AllToolsLink className="bb-back" />
          <h1>{TOOL_TITLE}</h1>
          <p className="bb-first"><b>家裡長輩說的優先。</b>沒人可以問，再照這張。</p>
        </header>

        <div className="bb-cal">
          <div className="bb-cat" aria-hidden="true" data-happy={full || allBought || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/baibai/cat-awake.webp" alt="" width={786} height={731} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/baibai/cat-happy.webp" alt="" width={786} height={731} />
          </div>
          <div className="bb-rail" />
          <fieldset className="bb-days">
            <legend className="bb-hide">哪一天要拜</legend>
            {DAYS.map((x) => (
              <label key={x.id} className="bb-day">
                <input type="radio" className="bb-hide" name="bb-day" autoComplete="off" value={x.id} checked={d.id === x.id} onChange={() => pickDay(x.id)} aria-label={`${x.name}，${monthOf(x.date)} 月 ${dateOf(x.date)} 日星期${weekday(x.date)}，農曆${x.lunar}`} />
                <span className="bb-day-page" aria-hidden="true">
                  <b className="bb-day-name">{x.name}</b>
                  <span className="bb-day-date"><span>{monthOf(x.date)}<i>/</i>{dateOf(x.date)}</span><small>週{weekday(x.date)}</small></span>
                  <span className="bb-day-sub">{x.lunar}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </div>

        {over && <p className="bb-note" role="note">2027 年這幾天都過了。供品可以參考，日期要重新查。</p>}
        {ask && (
          <div className="bb-note" role="alertdialog" aria-label="收到一份清單">
            <p>收到一份{ask.days.map((x) => dayOf(x).name).join("、")}的清單。你自己{ask.days.length > 1 ? "也" : "那天也"}改過，要用哪一份？</p>
            <div className="bb-btns">
              <button type="button" className="bb-btn" onClick={() => { const undo = s; answer(true); setToast({ text: "換成收到的那份了", undo }); }}>用收到的</button>
              <button type="button" className="bb-btn bb-btn-line" onClick={() => answer(false)}>留我的</button>
            </div>
          </div>
        )}
        {noSave && <p className="bb-note" role="note">這個瀏覽器不讓網頁存東西，關掉就會不見。可以先按下面的「傳給家人」存一份。</p>}

        <section className="bb-panel" ref={panel} aria-label={`${d.name}的準備清單`}>
          <div className="bb-title">
            <p className="bb-when">
              <b>{d.name}</b> {shortDate(d.date)}　農曆{d.lunar}
              {away !== null && away >= 0 && <span className="bb-away">{away === 0 ? "就是今天" : away === 1 ? "明天" : `還有 ${away} 天`}</span>}
            </p>
            <h2>{headline(s, d)}</h2>
          </div>

          {!whole && d.tables.length > 1 && (
            <fieldset className="bb-tabs" style={{ "--n": d.tables.length } as React.CSSProperties}>
              <legend className="bb-hide">拜哪一桌</legend>
              {d.tables.map((x) => {
                const list = rowsOf(s, x);
                const done = list.filter((r) => r.done).length;
                const on = uses(s, x);
                return (
                  <label key={x.id} className="bb-tab" data-look={x.look} data-idle={!on || undefined}>
                    <input type="radio" className="bb-hide" name="bb-table" autoComplete="off" value={x.id} checked={t.id === x.id} onChange={() => pickTable(x.id)} aria-label={`${x.who}${x.hint ? `，${x.hint}` : ""}，${on ? `勾了 ${done} 樣，共 ${list.length} 樣` : "沒算進今天"}`} />
                    <span className="bb-tab-face" aria-hidden="true">
                      <b>{x.who.replace("・", " ")}</b>
                      <small>{on ? (list.length && done === list.length ? "齊了 ✓" : `${done}/${list.length}`) : x.optional ? x.hint : "不拜"}</small>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}
          <div className="bb-daynote">
            <p>{d.note} {d.noteSrc && <Src ids={d.noteSrc} />}</p>
            {optional.length > 0 && !whole && <p className="bb-maybe">{optional.map((x) => (x.id === "fifth-wealth" ? "開店、開工的，有些會另外拜財神。" : `有些人家這天還會拜${x.who}，問一下家裡。`))}</p>}
          </div>

          {whole ? (
            <div className="bb-whole">
              <p className="bb-whole-top">{buy.length === 0 ? "今天沒有要買的。" : left ? `要買 ${buy.length} 樣，還差 ${left} 樣。` : "都買齊了，回家擺吧。"}{buy.length > 0 && "同一樣東西好幾桌都要的，右邊會寫整天共幾個，或幾桌都要。"}</p>
              {used.map((x) => {
                const list = rowsOf(s, x);
                const shop = list.filter((r) => !r.keep);
                const keep = list.filter((r) => r.keep);
                const row = (r: Row) => <ItemRow key={r.key} t={x} r={r} all={x.clear ? undefined : sumFor(sum, r)} edit={false} change={change} onCheck={(on) => change((z) => toggle(z, x.id, r.id, on))} />;
                return (
                  <section key={x.id} className="bb-group" data-look={x.look}>
                    <h3><span>{x.who}</span><small>{x.clear ? "收下來" : "要買"} {shop.filter((r) => r.done).length}/{shop.length}</small></h3>
                    <p className="bb-group-when">{x.when.text}</p>
                    <ul className="bb-list">{shop.map(row)}</ul>
                    {keep.length > 0 && <><p className="bb-keep">家裡有的、留著的，出門不用買</p><ul className="bb-list">{keep.map(row)}</ul></>}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="bb-one">
              <div className="bb-left">
                <h3 className="bb-who">{titleOf(t)}{t.hint && !t.optional && <small>{t.hint}</small>}</h3>
                {!t.clear && (
                  <label className="bb-use">
                    <input type="checkbox" className="bb-hide" role="switch" checked={mine} onChange={(e) => change((x) => ({ ...x, use: { ...x.use, [t.id]: e.target.checked } }))} />
                    <span className="bb-switch" aria-hidden="true" />
                    <span>{t.optional ? (t.id === "fifth-wealth" ? "今天要拜財神" : "我家這天有拜") : "我家有拜這桌"}{!mine && <small>沒開的不算進桌數，也不會印出來</small>}</span>
                  </label>
                )}
                {t.lead && <p className="bb-lead">{t.lead} {t.leadSrc && <Src ids={t.leadSrc} />}</p>}
                <dl className="bb-facts"><FactLine label="幾點" f={t.when} /><FactLine label="在哪" f={t.where} /></dl>
                <Board t={t} rows={rows} onTap={(item) => change((x) => toggle(x, t.id, item))} />
                <p className="bb-small">{t.clear ? "收下一樣點一樣。" : "備好一樣點一樣。位置是示意，照家裡習慣挪。"}</p>
              </div>
              <div className="bb-right">
                <div className="bb-list-head">
                  <h3>{t.clear ? "要收的" : "這桌要擺的"}<small>{rows.filter((r) => r.done).length}/{rows.length}</small></h3>
                  <button type="button" className="bb-mini" aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? "改好了" : "照我家的改"}</button>
                </div>
                {!t.clear && <p className="bb-small">份數照多數說法。標「沒有共識」的，每家差很多。</p>}
                <ul className="bb-list">
                  {rowsOf(s, t, edit).map((r) => <ItemRow key={r.key} t={t} r={r} all={t.clear || !mine ? undefined : sumFor(sum, r)} edit={edit} change={change} onCheck={(on) => change((x) => toggle(x, t.id, r.id, on))} />)}
                  {!edit && rows.length === 0 && <li className="bb-none">{t.clear && rowsOf(s, t, true).length === 0 ? "除夕和初一都沒擺這幾樣，今天不用收。" : "這桌的東西都拿掉了。按「照我家的改」可以加回來。"}</li>}
                </ul>
                {edit && <AddOwn key={t.id} t={t} s={s} change={change} say={setToast} />}
                {next && !edit && <button type="button" className="bb-next" onClick={() => { pickTable(next.id); toTop(); }}><span>看下一桌：<b>{next.who}</b></span><span aria-hidden="true">→</span></button>}
                <Others t={t} rows={rows} />
              </div>
            </div>
          )}
          {touched(s, d) && (
            <p className="bb-reset">
              {s.done.some((k) => d.tables.some((x) => k.startsWith(`${x.id}/`))) && <button type="button" onClick={() => wipe(`${d.name}的勾都拿掉了`, (x) => clearChecks(x, d))}>{d.name}的勾全部拿掉</button>}
              <button type="button" onClick={() => wipe(`${d.name}改回一開始的樣子了`, (x) => resetDay(x, d))}>{d.name}改回一開始的樣子</button>
            </p>
          )}
        </section>

        <div className="bb-bar">
          {pop === "print" && (
            <div className="bb-pop" ref={popBox} tabIndex={-1} role="group" aria-label="列印">
              {app === "line" && <><p>LINE 裡面多半叫不出列印。先用手機的瀏覽器打開，六天勾好的、改過的都會一起帶過去。</p><a className="bb-btn" href={`?openExternalBrowser=1${toHashAll(s, d, t.id)}`}>用瀏覽器打開</a><button type="button" className="bb-btn bb-btn-line" onClick={copyLink}>複製連結</button></>}
              {app === "other" && <><p>這個 App 裡面多半叫不出列印。點右上角「⋯」，選「在瀏覽器開啟」；或複製連結，貼到 Safari、Chrome。</p><button type="button" className="bb-btn" onClick={copyLink}>複製連結</button></>}
              {!app && <p>紙上有桌面圖、份數和打勾格，勾過的會一起印。黑白印也看得懂。</p>}
              <button type="button" className={`bb-btn ${app ? "bb-btn-line" : ""}`} onClick={() => print("day")}>印{d.name}</button>
              <button type="button" className="bb-btn bb-btn-line" onClick={() => print("all")}>六天都印</button>
            </div>
          )}
          {pop === "share" && (
            <div className="bb-pop" ref={popBox} tabIndex={-1} role="group" aria-label="傳給家人">
              <p>傳出去的是{d.name}現在的樣子。之後各勾各的，不會同步。</p>
              <button type="button" className="bb-btn" onClick={send}>傳{d.name}的清單</button>
            </div>
          )}
          {pop === "copy" && (
            <div className="bb-pop" ref={popBox} tabIndex={-1} role="group" aria-label="自己複製">
              <p>這裡複製不了。長按下面的{/^https:/.test(manual) ? "網址，全選再複製。" : "字，全選再複製；或是截圖傳給家人。"}</p>
              <textarea readOnly value={manual} aria-label="要複製的字" onFocus={(e) => e.target.select()} />
              <button type="button" className="bb-btn bb-btn-line" onClick={() => setPop("")}>關掉</button>
            </div>
          )}
          <div className="bb-toast" role="status">
            {toast && <p><span>{toast.text}</span>{toast.undo && <button type="button" onClick={() => { const back = toast.undo!; setToast(null); update(() => back); }}>復原</button>}</p>}
          </div>
          <div className="bb-bar-in">
            <button type="button" className="bb-bar-main" aria-pressed={whole} onClick={() => { setPop(""); setEdit(false); setWhole(!whole); toTop(); }}>
              {whole ? <Table2 size={20} aria-hidden="true" /> : <ShoppingBasket size={20} aria-hidden="true" />}
              <span>{whole ? "看怎麼擺" : buy.length ? "買菜清單" : "整天清單"}{buy.length > 0 && <small>{left ? `還差 ${left} 樣` : "買齊了"}</small>}</span>
            </button>
            <button type="button" aria-expanded={pop === "print"} onClick={() => openPop("print")}><Printer size={20} aria-hidden="true" /><span>列印</span></button>
            <button type="button" aria-expanded={pop === "share"} onClick={() => openPop("share")}><Send size={20} aria-hidden="true" /><span>傳給家人</span></button>
          </div>
        </div>
      </div>
      {children}
      {ready && <Paper s={s} days={paper === "all" ? DAYS : [d]} />}
    </div>
  );
}
