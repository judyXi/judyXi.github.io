"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { Cat, NoteTag, PairOf600, Teller, type Mood } from "./art";
import { calm } from "./device";
import { MAX_BUDGET, MAX_PACKS, MONEY_LEN, NOTES, NOTE_SHORT, TOOL_TITLE, budgetOf, packName, plan, readMoney, sheets, slipOf, tidyMoney, yuan, type Pack } from "./money";
import PackRow from "./PackRow";
import { warmUp } from "./slip-image";
import SlipView from "./SlipView";
import { EMPTY, STORAGE_KEY, isEmpty, load, newId, nextName, sample, save, type Saved } from "./store";

const WHO = ["爸爸", "媽媽", "公公", "婆婆", "岳父", "岳母", "阿公", "阿嬤", "小孩"];
/** 程式還沒載好就先點的，page.tsx 那一小段會記下來，載好再補上 */
type Early = Window & { __reEarly?: string[]; __reReady?: boolean };
const SAMPLE = "*sample";
const VIEW = "slip";
const viewing = () => (window.history.state as { re?: string } | null)?.re === VIEW;

/** 有滑鼠的電腦。手機上不要自己跳鍵盤 */
const hasMouse = () => window.matchMedia("(hover: hover)").matches;

/** 帶到那一格，游標也放進去 */
function go(id: string) {
  const el = document.getElementById(id);
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
}

const withPack = (d: Saved, who: string): Saved =>
  d.packs.length >= MAX_PACKS ? d : { ...d, packs: [{ id: newId(d.packs), name: nextName(d.packs, who), amount: "", thick: false }, ...d.packs] };

export default function RedEnvelope() {
  /** mine：這一頁自己改的才存。從存檔讀來的不寫回去，不然開著兩個分頁，慢半拍的那頁會把打到一半的舊名單蓋回來 */
  const [{ data, mine }, setBox] = useState<{ data: Saved; mine: boolean }>({ data: EMPTY, mine: false });
  const setData = useCallback((fn: (d: Saved) => Saved) => setBox((b) => {
    const next = fn(b.data);
    return next === b.data ? b : { data: next, mine: true };
  }), []);
  const [kept, setKept] = useState(true);
  const [undo, setUndo] = useState<{ msg: string; was: Saved } | null>(null);
  const [focus, setFocus] = useState("");
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState("");
  const goTo = useRef("");
  const last = useRef({ at: 0, x: 0, y: 0, el: null as Element | null });
  const { packs, budget } = data;

  const reload = useCallback(() => {
    setBox({ data: load(), mine: false });
    setUndo(null);
  }, []);

  useEffect(() => {
    const was = load();
    let d = was;
    const w = window as Early;
    for (const who of w.__reEarly ?? []) d = who === SAMPLE ? (isEmpty(d) ? sample() : d) : withPack(d, who);
    w.__reEarly = [];
    w.__reReady = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 名單存在瀏覽器裡，只能載入後讀
    setBox({ data: d, mine: d !== was });
    document.documentElement.classList.remove("re-back");
    // 看著小抄時重新整理，就直接回到小抄
    if (viewing()) {
      if (plan(d.packs).cash > 0) setOpen(true);
      else window.history.replaceState({ ...window.history.state, re: "" }, "");
    }
    const onStore = (e: StorageEvent) => { if (e.key === STORAGE_KEY || e.key === null) reload(); };
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) reload(); };
    const onPop = () => setOpen(viewing());
    window.addEventListener("storage", onStore);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("popstate", onPop);
    return () => {
      w.__reReady = false;
      window.removeEventListener("storage", onStore);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("popstate", onPop);
    };
  }, [reload]);

  useEffect(() => {
    if (!mine) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 存不存得進去，寫了才知道
    setKept(save(data));
  }, [data, mine]);

  const p = useMemo(() => plan(packs), [packs]);
  const slip = useMemo(() => slipOf(p), [p]);
  const b = useMemo(() => budgetOf(budget, p.total), [budget, p.total]);
  const ready = p.cash > 0;
  const showing = open && ready;

  useEffect(() => { if (ready) warmUp(); }, [ready]);

  // 小抄沒東西可看了（按了下一頁、別的分頁清空）就真的關掉。不然等一下填新金額，小抄會自己跳出來
  useEffect(() => {
    if (!open || ready) return;
    if (viewing()) window.history.replaceState({ ...window.history.state, re: "" }, "");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 名單被清空後才知道要關
    setOpen(false);
  }, [open, ready]);

  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 12_000);
    return () => window.clearTimeout(t);
  }, [undo]);

  // 要等新的那一包畫出來，游標才放得進去
  useEffect(() => {
    if (!goTo.current) return;
    go(goTo.current);
    goTo.current = "";
  });

  function change(fn: (d: Saved) => Saved, msg = "") {
    setUndo(msg ? { msg, was: data } : null);
    setData(fn);
  }
  const edit = (id: string, part: Partial<Pack>) => change((d) => ({ ...d, packs: d.packs.map((x) => (x.id === id ? { ...x, ...part } : x)) }));

  function add(who: string) {
    if (packs.length >= MAX_PACKS) return;
    const id = newId(packs);
    setFresh(id);
    if (!who) goTo.current = `${id}-name`;
    change((d) => withPack(d, who));
  }
  function again(from: Pack) {
    const id = newId(packs);
    setFresh(id);
    change((d) => {
      const at = d.packs.findIndex((x) => x.id === from.id);
      if (at < 0 || d.packs.length >= MAX_PACKS) return d;
      const one: Pack = { ...from, id: newId(d.packs), name: nextName(d.packs, from.name.trim()) };
      return { ...d, packs: [...d.packs.slice(0, at + 1), one, ...d.packs.slice(at + 1)] };
    });
  }
  function remove(x: Pack, at: number, keyboard: boolean) {
    // 用鍵盤刪的，游標留在下一包，不要跳回頁首。用滑鼠刪的不要動，畫面才不會跳
    const next = packs[at + 1] ?? packs[at - 1];
    if (keyboard && hasMouse()) goTo.current = next ? `${next.id}-amount` : "re-add";
    change((d) => ({ ...d, packs: d.packs.filter((y) => y.id !== x.id) }), `刪掉「${packName(x, at)}」了`);
  }

  function openSlip() {
    if (open || !ready) return;
    setUndo(null);
    window.history.pushState({ re: VIEW }, "");
    setOpen(true);
  }
  const closeSlip = useCallback(() => {
    setOpen(false);
    if (viewing()) window.history.back();
  }, []);

  /** 畫面一變，連點的第二下會落在別的按鈕上（像刪掉這包，手指下變成下一包的叉叉），那一下不算 */
  function guard(e: React.MouseEvent) {
    const el = (e.target as Element).closest("button, a, input, label");
    const was = last.current;
    last.current = { at: e.timeStamp, x: e.clientX, y: e.clientY, el };
    if (e.detail === 0 || !was.el || el === was.el) return;
    // detail 是瀏覽器自己數的連點次數：手機卡住、晚一點才處理也不會漏。iPhone 不數，就看時間
    if ((e.detail > 1 || e.timeStamp - was.at < 380) && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 30) {
      e.preventDefault();
      e.stopPropagation();
      last.current = was; // 三連點、四連點也一樣擋
    }
  }
  function onKeyDown(e: React.KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (e.key !== "Enter") return;
    // 按著不放會一直重複，刪除鍵就會一路刪下去
    if (e.repeat) return e.preventDefault();
    // 229：Safari 選字按的 Enter 不算 isComposing，要看這個
    if (e.nativeEvent.isComposing || e.keyCode === 229 || !el.matches("input")) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll<HTMLInputElement>("input")];
    let next: HTMLElement | null | undefined = all[all.indexOf(el as HTMLInputElement) + 1];
    const at = packs.findIndex((x) => el.id === `${x.id}-amount`);
    if (at >= 0) {
      // 金額填完，直接到下一包還沒填的金額。都填了就收起鍵盤，不要把人帶離名單
      const empty = [...packs.slice(at + 1), ...packs.slice(0, at)].find((x) => readMoney(x.amount).state === "empty");
      next = empty ? document.getElementById(`${empty.id}-amount`) : hasMouse() ? document.getElementById("re-budget") : null;
    }
    if (next) next.focus();
    else el.blur();
  }

  const names = (list: typeof p.lines) => list.slice(0, 3).map((l) => packName(l.pack, l.at)).join("、") + (list.length > 3 ? `等 ${list.length} 包` : "");
  function jump() {
    const first = p.waiting[0];
    if (first) go(`${first.pack.id}-amount`);
  }
  const over = b.left !== null && b.left < 0;
  const mood: Mood = b.left === null || !p.bags ? "calm" : over ? "worry" : "glad";
  const left = b.left === null ? "" : over ? `超過預算 ${yuan(-b.left)} 元` : b.left === 0 ? "預算剛好用完" : `預算還剩 ${yuan(b.left)} 元`;
  const blank = isEmpty(data);
  const full = packs.length >= MAX_PACKS;

  return (
    <div className="re" onClickCapture={guard} onKeyDown={onKeyDown} onFocus={(e) => setFocus((e.target as HTMLElement).id)} onBlur={() => setFocus("")}>
      <section className="re-top">
        <div className="re-head">
          <div className="re-title">
            <AllToolsLink className="py-1 text-[#8A211B]" />
            <h1>{TOOL_TITLE.slice(0, 4)}<br />{TOOL_TITLE.slice(4)}</h1>
            <p>點要給誰、包多少，去銀行換幾張馬上知道。</p>
          </div>
          <Teller className="re-teller" />
        </div>
        <div className="re-desk">
          <div className="re-desk-in">
            <h2 id="re-who">要包給誰？<span>點一下加一包</span></h2>
            <div className="re-who" role="group" aria-labelledby="re-who">
              {WHO.map((who) => {
                const n = packs.filter((x) => x.name.trim() === who || x.name.trim().startsWith(`${who} `)).length;
                return (
                  <button key={who} type="button" data-who={who} onClick={() => add(who)} disabled={full} aria-label={n ? `${who}，已經加了 ${n} 包` : `加${who}`}>
                    {who}{n > 0 && <b aria-hidden="true">{n}</b>}
                  </button>
                );
              })}
              <button type="button" id="re-add" data-who="" onClick={() => add("")} disabled={full}><Plus size={17} aria-hidden="true" />自己寫</button>
            </div>
          </div>
        </div>
      </section>

      <div className="re-body" data-blank={blank || undefined}>
        {blank ? (
          <section className="re-why">
            <h2>兩包各 600 元，換 1,200 元就好？</h2>
            <div>
              <figure>
                <PairOf600 good={false} />
                <figcaption><b data-no>✕ 這樣換</b>1 張千元、2 張百元。錢剛好，可是包不出來。</figcaption>
              </figure>
              <figure>
                <PairOf600 good />
                <figcaption><b>○ 要這樣換</b>2 張五百、2 張百元。每一包都剛好。</figcaption>
              </figure>
            </div>
            <p>這裡會一包一包拆好，再告訴你總共換幾張。</p>
            <button type="button" className="re-btn re-btn-line" data-who={SAMPLE} onClick={() => { setFresh(""); change(sample, "這三包是範例，看完按「清空」"); }}>放三包範例看看</button>
          </section>
        ) : (
          <>
            <section className="re-list" aria-labelledby="re-t1">
              <div className="re-list-head">
                <h2 id="re-t1">紅包名單</h2>
                <button type="button" className="re-link" onClick={() => change(() => EMPTY, "名單和預算都清空了")}><Trash2 size={15} aria-hidden="true" />清空</button>
              </div>
              {packs.length ? (
                <ul>
                  {p.lines.map((l) => (
                    <PackRow
                      key={l.pack.id} line={l} focus={focus} fresh={fresh === l.pack.id} canAdd={!full}
                      onName={(name) => edit(l.pack.id, { name })} onAmount={(amount) => edit(l.pack.id, { amount })}
                      onTidy={() => { const t = tidyMoney(l.pack.amount); if (t !== l.pack.amount) setData((d) => ({ ...d, packs: d.packs.map((x) => (x.id === l.pack.id ? { ...x, amount: t } : x)) })); }}
                      onPick={(v) => edit(l.pack.id, { amount: yuan(v) })} onThick={() => edit(l.pack.id, { thick: !l.pack.thick })}
                      onAgain={() => again(l.pack)} onRemove={(keyboard) => remove(l.pack, l.at, keyboard)}
                    />
                  ))}
                </ul>
              ) : <p className="re-none">名單是空的。從上面點要給誰。</p>}
              {full && <p className="re-fine">最多 {MAX_PACKS} 包。</p>}
              <p className="re-fine" data-warn={!kept || undefined}>
                {kept ? "名單只存在你現在用的這個瀏覽器裡，不會上傳，網址裡也沒有。從 LINE 打開的，下次也要從 LINE 打開才看得到。" : "這個瀏覽器不讓網頁存東西，關掉名單就沒了。先把小抄存成圖。"}
              </p>
              {ready && (
                <div className="re-dock">
                  <p>
                    <b>{p.bags} 包 {yuan(p.total)} 元</b>
                    {p.waiting.length ? <button type="button" onClick={jump}>{p.waiting.length} 包還沒算進去</button>
                      : left ? <span data-over={over || undefined}>{left}</span>
                      : <button type="button" onClick={() => go("re-budget")}>填預算</button>}
                  </p>
                  <div>
                    {NOTES.map((n) => <span key={n} data-zero={!p.counts[n] || undefined}><NoteTag note={n} /><span className="sr-only">{NOTE_SHORT[n]}鈔</span><b><i aria-hidden="true">×</i>{yuan(p.counts[n])}</b><span className="sr-only">張</span></span>)}
                    <button type="button" className="re-btn re-btn-gold" onClick={openSlip}>看小抄</button>
                  </div>
                </div>
              )}
            </section>

            <section className="re-sum" aria-labelledby="re-t2">
              <div className="re-card">
                <Cat mood={mood} className="re-cat" />
                <h2 id="re-t2">總共要準備</h2>
                <p className="re-total"><b>{yuan(p.total)}</b> 元</p>
                <p className="re-bags"><b>{p.bags}</b> 個紅包袋</p>
                <div className="re-budget">
                  <label htmlFor="re-budget">今年預算</label>
                  <span className="re-money" data-bad={(b.money.state === "bad" && focus !== "re-budget") || undefined}>
                    <input id="re-budget" type="text" inputMode="numeric" autoComplete="off" enterKeyHint="done" maxLength={MONEY_LEN} placeholder="不填也可以" value={budget}
                      onChange={(e) => { const v = e.target.value; change((d) => ({ ...d, budget: v })); }}
                      onBlur={() => { const t = tidyMoney(budget, MAX_BUDGET); if (t !== budget) setData((d) => ({ ...d, budget: t })); }}
                      aria-describedby="re-left" />
                    <i aria-hidden="true">元</i>
                  </span>
                </div>
                <div id="re-left">
                  {b.money.state === "bad" && focus !== "re-budget" && <p className="re-say">{b.money.why.replace("0 元包不了，填多一點或刪掉這包", "預算要大於 0，沒有預算就空著")}</p>}
                  {b.money.state === "ok" && (
                    <>
                      <p className="re-left" data-over={over || undefined}>{left}</p>
                      <span className="re-bar" data-over={over || undefined} aria-hidden="true"><i style={{ width: `${Math.min(100, (p.total / b.money.value) * 100)}%` }} /></span>
                    </>
                  )}
                </div>
                {p.waiting.length > 0 && <p className="re-say"><span>{names(p.waiting)}的金額還沒填好，先沒算進去。</span> <button type="button" className="re-link" onClick={jump}>去填</button></p>}
                {p.short.map((l) => <p key={l.pack.id} className="re-say">{packName(l.pack, l.at)}這包 {l.money.state === "ok" && yuan(l.money.value)} 元，鈔票還差 {l.short} 元。</p>)}
              </div>

              <div className="re-paper">
                <h2>去銀行換這些</h2>
                <ul>
                  {NOTES.map((n) => <li key={n} data-n={n} data-zero={!p.counts[n] || undefined}><NoteTag note={n} /><span className="sr-only">{NOTE_SHORT[n]}鈔</span><span><b>{yuan(p.counts[n])}</b> 張</span></li>)}
                </ul>
                <p className="re-paper-sum"><span>一共 {yuan(sheets(p.counts))} 張</span><b>{yuan(p.cash)} 元</b></p>
                {p.naive && (
                  <p className="re-tip">
                    直接拿 {yuan(p.cash)} 元去換，會是{NOTES.filter((n) => p.naive![n]).map((n) => `${NOTE_SHORT[n]} ${yuan(p.naive![n])} 張`).join("、")}。錢一樣，可是有人的包不出來。上面是一包一包拆好才加的。
                  </p>
                )}
                <button type="button" className="re-btn re-btn-gold" onClick={openSlip} disabled={!ready}>打開給櫃台看的小抄</button>
                <p className="re-fine">一張大字的圖，可以存起來。上面只有張數和總額，沒有名字，也沒有每包多少。</p>
              </div>
            </section>
          </>
        )}
      </div>

      {undo && (
        <div className="re-toast" role="status" data-dock={ready || undefined}>
          <span>{undo.msg}</span>
          <button type="button" onClick={() => { setData(() => undo.was); setUndo(null); }}>復原</button>
        </div>
      )}
      {showing && <SlipView slip={slip} onClose={closeSlip} />}
    </div>
  );
}
