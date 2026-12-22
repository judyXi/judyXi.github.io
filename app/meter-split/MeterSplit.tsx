"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Plus, RotateCcw } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { Bulb, House } from "./art";
import { DateBox, FormCtx, NumberBox, Say, fieldId } from "./fields";
import { SHARE_NAME, changes, lineText, sameBill, sameVersion, shareReason, versionOf, yuan } from "./message";
import { ResultView, Todo, UsageBar, type CopyState } from "./Result";
import RoomCard, { roomColor } from "./RoomCard";
import { MAX_ROOMS, TOOL_TITLE, ZERO, compute, dayNumber, effectiveShare, isoDay, kwhText, patch, payerNames, unnamed, type Form, type Mode, type Room, type ShareBy } from "./split";
import { STORAGE_KEY, emptyForm, emptyRoom, freeHue, isBlankForm, newRoomId, nextPeriod, parseSaved, sampleForm, type Saved } from "./store";

const EMPTY: Saved = { form: emptyForm(), last: null, before: null };
const SHARES: ShareBy[] = ["days", "room", "use", "heads"];

async function copyText(text: string): Promise<boolean> {
  try {
    // 有些 App 內建瀏覽器會一直不回應，等一秒就當作不行
    await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 1000))]);
    return true;
  } catch {
    // 不給用就改走舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/** 網路慢時，畫面還沒接上就先打的字、先選的選項，接上後要留著 */
function withEarly(form: Form, root: HTMLElement | null): Form {
  let f = form;
  root?.querySelectorAll<HTMLInputElement>("input[data-f]").forEach((el) => {
    const v = el.value;
    if (v && v !== el.defaultValue) f = patch(f, el.dataset.f!, v);
  });
  const pick = (name: string) => root?.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
  if (pick("ms-mode") === "even") f = { ...f, mode: "even" };
  const share = pick("ms-share") as ShareBy | undefined;
  if (share && share !== "days") f = { ...f, share };
  return f;
}

type Tap = { at: number; count: number; big: number };
/** 這一下是不是連點的第二下。看的是手指按下的時間，手機卡住、晚一點才處理也不會算錯 */
function tooSoon(tap: { current: Tap }) {
  const { at, count, big } = tap.current;
  if (count > 1 || at - big < 600) return true;
  tap.current.big = at;
  return false;
}

/** 帶到那一格，游標也放進去 */
function jump(field: string) {
  const el = document.getElementById(fieldId(field));
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

const roc = (iso: string) => `${+iso.slice(0, 4) - 1911}/${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;

export default function MeterSplit() {
  const [data, setData] = useState<Saved>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [undo, setUndo] = useState<{ msg: string; was: Saved } | null>(null);
  const [focus, setFocus] = useState("");
  const [copy, setCopy] = useState<CopyState>("idle");
  // null：還沒自己選過，同一張帳單才預設一起貼
  const [diffPick, setDiffPick] = useState<boolean | null>(null);
  const [canShare, setCanShare] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const goTo = useRef("");
  const pressing = useRef(false);
  const later = useRef(0);
  const tap = useRef<Tap>({ at: 0, count: 0, big: -1000 });
  const { form, last, before } = data;

  useEffect(() => {
    let saved: Saved | null = null;
    try {
      saved = parseSaved(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      saved = null;
    }
    const base = saved ?? EMPTY;
    // 瀏覽器儲存只能在載入後讀
    setData({ ...base, form: withEarly(base.form, root.current) });
    setCanShare(typeof navigator.share === "function");
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // 無痕模式等情況存不了，不影響這次使用
    }
  }, [data, loaded]);

  useEffect(() => {
    const down = () => { pressing.current = true; };
    const up = () => { pressing.current = false; };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.clearTimeout(later.current);
    };
  }, []);

  // 離開一格才說它哪裡不對。等手指放開再說，不然訊息冒出來會把正要按的按鈕推走
  function focusOn(f: string) {
    window.clearTimeout(later.current);
    const go = () => {
      if (pressing.current) later.current = window.setTimeout(go, 40);
      else setFocus(f);
    };
    later.current = window.setTimeout(go, 60);
  }

  // 加一間、換下一期之後，帶到新的那一格
  useEffect(() => {
    if (!goTo.current) return;
    const f = goTo.current === "last" ? `${data.form.rooms[data.form.rooms.length - 1].id}.name` : goTo.current;
    goTo.current = "";
    jump(f);
  }, [data]);

  const { issues, rooms, usage, result } = useMemo(() => compute(form), [form]);
  const names = useMemo(() => payerNames(form), [form]);
  const meters = form.mode === "meters";
  const share = effectiveShare(form);
  const blank = isBlankForm(form);
  const now = result && versionOf(result);
  // 同一版再按一次複製，內容要跟剛剛一樣，所以比的是「再上一版」
  const older = now && last ? (sameVersion(last, now) ? before : last) : null;
  const same = older && now ? sameBill(older, now) : "no";
  const base = same === "no" ? null : older;
  const withDiff = diffPick ?? same === "yes";
  const diff = base && now ? changes(base, now) : [];

  function change(fn: (f: Form) => Form) {
    setData((d) => ({ ...d, form: fn(d.form) }));
    setCopy("idle");
    setUndo(null);
  }
  /** 刪掉、清空、換範例這種大動作，可以復原。連點兩下只算一次：畫面一變，第二下會按到別的東西 */
  function changeWithUndo(msg: string, fn: (d: Saved) => Saved) {
    if (tooSoon(tap)) return;
    setUndo({ msg, was: data });
    setData(fn);
    setCopy("idle");
  }

  function set(field: string, value: string) {
    change((f) => {
      let out = patch(f, field, value);
      // 前一位搬走的隔天，先當作後來的人住進來那天
      const room = field.endsWith(".to") && out.rooms.find((r) => field === `${r.id}.to`);
      const to = dayNumber(value);
      if (room && room.next && to !== null) {
        const old = dayNumber(f.rooms.find((r) => r.id === room.id)!.to);
        if (!room.next.from || (old !== null && room.next.from === isoDay(old + 1))) out = patch(out, `${room.id}.next.from`, isoDay(to + 1));
      }
      return out;
    });
  }

  function editRoom(id: string, p: Partial<Room>, msg?: string) {
    const fn = (f: Form): Form => ({ ...f, rooms: f.rooms.map((r) => (r.id === id ? { ...r, ...p } : r)) });
    if (msg) changeWithUndo(msg, (d) => ({ ...d, form: fn(d.form) }));
    else change(fn);
  }

  function addRoom() {
    goTo.current = "last";
    change((f) => {
      if (f.rooms.length >= MAX_ROOMS) return f;
      const id = newRoomId(f.rooms, [...(last?.pays ?? []), ...(before?.pays ?? [])].map((p) => p[0]));
      return { ...f, rooms: [...f.rooms, emptyRoom(id, freeHue(f.rooms))] };
    });
  }

  function removeRoom(r: Room) {
    changeWithUndo(`刪掉「${names.find((n) => n.id === r.id)!.name}」了`, (d) => ({ ...d, form: { ...d.form, rooms: d.form.rooms.filter((x) => x.id !== r.id) } }));
  }

  function remember() {
    if (!now || JSON.stringify(form) === JSON.stringify(sampleForm(form.mode))) return;
    setData((d) => (d.last && sameVersion(d.last, now) ? { ...d, last: now } : { ...d, before: d.last, last: now }));
  }

  const message = result ? lineText(result, withDiff ? base : null) : "";
  async function onCopy() {
    const ok = await copyText(message);
    setCopy(ok ? "done" : "fail");
    if (ok) remember();
    else {
      // 幫忙先選起來，長按就能複製
      const el = document.getElementById("ms-text");
      if (el) window.getSelection()?.selectAllChildren(el);
    }
  }
  /** 按鈕不能用、自己長按複製整段的人，也算貼出去了，之後改數字才比得出差多少 */
  function onManualCopy() {
    if ((window.getSelection()?.toString().length ?? 0) < message.length * 0.9) return;
    setCopy("done");
    remember();
  }
  async function onShare() {
    try {
      await navigator.share({ text: message });
      remember();
    } catch (e) {
      if ((e as Error).name !== "AbortError") await onCopy();
    }
  }

  function toNext() {
    if (!result) return;
    changeWithUndo("換到下一期了", (d) => ({ form: nextPeriod(d.form, result), last: null, before: null }));
    setDiffPick(null);
    goTo.current = "amount";
  }

  // 按 Enter 跳到下一格
  function onKeyDown(e: React.KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !el.matches("input[data-f]")) return;
    e.preventDefault();
    const all = [...root.current!.querySelectorAll<HTMLInputElement>("input[data-f]")];
    const next = all[all.indexOf(el as HTMLInputElement) + 1];
    if (next) next.focus();
    else heading.current?.focus();
  }

  const fix = issues.filter((i) => i.level === "fix");
  const need = issues.filter((i) => i.level === "need");
  const period = dayNumber(form.start) !== null && dayNumber(form.end) !== null && dayNumber(form.end)! >= dayNumber(form.start)! ? `民國 ${roc(form.start)}～${roc(form.end)}，共 ${dayNumber(form.end)! - dayNumber(form.start)! + 1} 天` : "";
  // 只填一天不會擋住計算，但貼出去的話裡不會有期間
  const half = !!form.start !== !!form.end && !issues.some((i) => i.field === "start" || i.field === "end");
  const parts = usage && [
    ...usage.rooms.map((u) => ({
      id: form.rooms[u.room].id,
      name: names.filter((n) => n.id === form.rooms[u.room].id || n.id === `${form.rooms[u.room].id}:next`).map((n) => n.name).join("／"),
      v: u.total,
      color: roomColor(form.rooms[u.room]),
      est: u.from === "est",
    })),
    ...(usage.over ? [] : [{ id: "pub", name: "公電", v: usage.pub, color: "#22393F", est: false, pub: true }]),
  ];

  return (
    <FormCtx value={{ set, focus, issues }}>
      <div
        ref={root}
        className="ms"
        onKeyDown={onKeyDown}
        onClickCapture={(e) => { tap.current = { ...tap.current, at: e.timeStamp, count: e.detail }; }}
        onFocus={(e) => focusOn((e.target as HTMLElement).dataset?.f ?? "")}
        onBlur={() => focusOn("")}
      >
        <section className="ms-sky">
          <div className="ms-head">
            <div>
              <AllToolsLink className="py-1 text-[#FFE3A0]" />
              <h1>{TOOL_TITLE}</h1>
              <p>填帳單和讀數，算好直接貼進 LINE。<span>每一筆都能照著算回去。</span></p>
            </div>
            <House className="ms-home" />
          </div>
        </section>

        <div className="ms-body">
          <div className="ms-house">
            <section className="ms-floor" aria-labelledby="ms-t1">
              <div className="ms-mode" role="radiogroup" aria-label="你們家有沒有分表">
                {([["meters", "每間有分表", "照讀數算"], ["even", "沒有分表", "整張一起分"]] as [Mode, string, string][]).map(([v, t, s]) => (
                  <label key={v}>
                    <input type="radio" name="ms-mode" value={v} checked={form.mode === v} onChange={() => change((f) => ({ ...f, mode: v }))} />
                    <span><b>{t}</b><small>{s}</small></span>
                  </label>
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-3">
                <h2 id="ms-t1" className="ms-h2">台電帳單</h2>
                {blank ? (
                  <button type="button" className="ms-link" onClick={() => changeWithUndo("換成範例了", () => ({ form: sampleForm(form.mode), last: null, before: null }))}>看範例</button>
                ) : (
                  <button type="button" className="ms-link" onClick={() => changeWithUndo("全部清空了", () => ({ ...EMPTY, form: { ...emptyForm(), mode: form.mode } }))}>
                    <RotateCcw size={15} aria-hidden="true" />清空
                  </button>
                )}
              </div>
              <div className="ms-bill">
                <div className={meters ? "ms-two" : ""}>
                  <NumberBox f="amount" label="應繳總金額" unit="元" whole value={form.amount} />
                  {meters && <NumberBox f="kwh" label="用電度數" unit="度" value={form.kwh} hint="帳單上的「計費度數」" />}
                </div>
                <p className="mt-3 text-[0.9375rem] font-bold">計費期間<span className="font-normal text-[#51615F]">（有人沒住滿才要填）</span></p>
                <div className="ms-dates mt-1">
                  <DateBox f="start" label="從" value={form.start} />
                  <DateBox f="end" label="到" value={form.end} min={form.start} />
                </div>
                {period && <p className="ms-hint">{period}</p>}
                {half && <p className="ms-hint">再填「{form.start ? "到" : "從"}」，貼出去的話才會寫是哪一期。</p>}
              </div>
            </section>

            <section className="ms-floor" aria-labelledby="ms-t2">
              <h2 id="ms-t2" className="ms-h2">{meters ? "各房讀數" : "有誰要分"}</h2>
              <ul className="mt-3 grid gap-3">
                {form.rooms.map((r, i) => (
                  <RoomCard
                    key={r.id} room={r} at={i} form={form} use={rooms.find((u) => u.room === i)} names={names}
                    edit={(p, msg) => editRoom(r.id, p, msg)} remove={form.rooms.length > 1 ? () => removeRoom(r) : null}
                  />
                ))}
              </ul>
              {form.rooms.length < MAX_ROOMS ? (
                <button type="button" onClick={addRoom} className="ms-btn-light mt-3 w-full">
                  <Plus size={18} aria-hidden="true" />{meters ? "加一間" : "加一個人"}
                </button>
              ) : (
                <p className="ms-hint mt-3">最多 {MAX_ROOMS} {meters ? "間" : "位"}。</p>
              )}
            </section>

            <section className="ms-floor" aria-labelledby="ms-t3">
              <h2 id="ms-t3" className="ms-h2 flex items-center gap-2">
                {meters && <Bulb lit={!!usage && usage.pub > ZERO} className="h-9 w-9" />}
                {meters ? "公電怎麼分" : "整張帳單怎麼分"}
              </h2>
              {meters && (
                <div className="mt-2">
                  {usage && parts ? (
                    <>
                      <p className="mb-2.5 text-base leading-[1.7]">
                        {usage.over ? (
                          <>各房加起來 {kwhText(usage.read + usage.est)} 度，比帳單 {kwhText(usage.kwh)} 度多。說好這期不算公電，照各房比例分。 <button type="button" className="ms-link" onClick={() => change((f) => ({ ...f, overOk: "" }))}>先不要，回去核對</button></>
                        ) : (
                          <>帳單 {kwhText(usage.kwh)} 度，扣掉各房 {kwhText(usage.read + usage.est)} 度，剩下 <b className="text-[1.125rem]">{kwhText(usage.pub)} 度</b>是走廊燈、冰箱這些一起用的。</>
                        )}
                      </p>
                      <UsageBar parts={parts} total={usage.over ? usage.read + usage.est : usage.kwh} />
                    </>
                  ) : (
                    <p className="text-base leading-[1.7]">公電就是走廊燈、冰箱、洗衣機這些大家一起用的。讀數填完，這裡會算出有幾度。</p>
                  )}
                  <Say f="share" />
                </div>
              )}
              {!usage?.over && (
                <div className="ms-shares" role="radiogroup" aria-labelledby="ms-t3" id={fieldId("share")} tabIndex={-1}>
                  {SHARES.filter((s) => meters || s !== "use").map((s) => (
                    <label key={s}>
                      <input type="radio" name="ms-share" value={s} checked={share === s} onChange={() => change((f) => ({ ...f, share: s }))} />
                      <span><b>{SHARE_NAME[s].title}</b><small>{SHARE_NAME[s].hint}</small></span>
                    </label>
                  ))}
                </div>
              )}
              {result && !result.over && (result.mode === "even" || result.pub > ZERO) && <p className="ms-hint">{shareReason(result)}</p>}
            </section>

            {(undo || !blank) && <div className={`ms-dock ${undo ? "ms-dock-undo" : ""}`}>
              {undo ? (
                <span role="status" className="flex min-w-0 flex-1 items-center gap-1">
                  <span className="truncate">{undo.msg}</span>
                  <button type="button" className="ms-undo" onClick={() => { setData(undo.was); setUndo(null); setCopy("idle"); }}>復原</button>
                </span>
              ) : (
                <span className="min-w-0 flex-1 truncate">
                  {fix.length ? `有 ${fix.length} 個地方對不起來` : need.length ? `還差 ${need.length} 格` : result?.payers.map((p) => `${p.name} ${yuan(p.pay)}`).join("・")}
                </span>
              )}
              {!blank && (
                <button type="button" className="ms-go" onClick={() => (fix.length || need.length ? jump((fix[0] ?? need[0]).field) : (heading.current?.focus({ preventScroll: true }), document.getElementById("ms-result")?.scrollIntoView({ block: "start" })))}>
                  {fix.length ? "帶我去改" : need.length ? "帶我去填" : "看結果"}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              )}
            </div>}
          </div>

          <section id="ms-result" className="ms-result" aria-label="結果">
            {result ? (
              <ResultView
                r={result} form={form} base={base} diff={diff} withDiff={withDiff} onWithDiff={(on) => { setDiffPick(on); setCopy("idle"); }}
                onFirst={(id) => change((f) => ({ ...f, first: id }))} copy={copy} onCopy={onCopy} onManualCopy={onManualCopy} blankName={unnamed(form)} onJump={jump} onShare={canShare ? onShare : null} onNext={toNext} headingRef={heading}
              />
            ) : (
              <Todo issues={issues} blank={blank} onJump={jump} onOver={(more) => change((f) => ({ ...f, overOk: more }))} onSample={() => changeWithUndo("換成範例了", () => ({ form: sampleForm(form.mode), last: null, before: null }))} />
            )}
          </section>
        </div>
      </div>
    </FormCtx>
  );
}
