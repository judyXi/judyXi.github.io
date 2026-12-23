"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { Check, ChevronRight, Copy, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { Drum, Mark } from "./Drum";
import { Symbol } from "./Symbol";
import { CHECKED, SOURCES, SYSTEMS, TOOL_TITLE, optionsOf, sourceOf, systemOf, type Group, type GroupId, type Option, type Slot, type SlotId, type SystemId } from "./labels";
import { EMPTY, choose, clear, marksOf, read, restore, setOf, setTwo, shareText, switchTo, type State } from "./read";

// 切去別頁、不小心重新整理，點過的還在；關掉分頁就清掉
const STORAGE_KEY = "care-label:v1";

/** 網路慢時，畫面還沒接上就先點的，接上後要留著 */
function readEarly(root: HTMLElement | null) {
  const picks: [GroupId, string][] = [];
  const two = !!root?.querySelector(".cl-two input:checked");
  let slot: SlotId | null = null;
  let system: SystemId | null = null;
  root?.querySelectorAll<HTMLInputElement>("input[type=radio]:checked").forEach((r) => {
    if (r.name === "cl-slot") slot = r.value as SlotId;
    else if (r.name === "cl-system") system = r.value as SystemId;
    else picks.push([r.name.replace("cl-", "") as GroupId, r.value]);
  });
  return { picks, two, slot, system };
}

async function copyText(value: string): Promise<boolean> {
  try {
    // 有些 App 內建瀏覽器會一直不回應，等一秒就當作不行
    await Promise.race([navigator.clipboard.writeText(value), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 1000))]);
    return true;
  } catch {
    // 改走舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = value;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, value.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    // 真的不行就請使用者長按複製
  }
  ta.remove();
  return ok;
}

const done = (s: State, slot: Slot) => slot.groups.some((g) => marksOf(s).picks[g.id]);

export default function CareLabel() {
  const [s, setS] = useState<State>(EMPTY);
  const [slotId, setSlotId] = useState<SlotId>("wash");
  const [loaded, setLoaded] = useState(false);
  const [note, setNote] = useState("");
  const [seen, setSeen] = useState(true);
  const [here, setHere] = useState(true);
  const root = useRef<HTMLElement>(null);
  const machine = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const hold = useRef<number | null>(null);
  const pressed = useRef({ at: -1000, x: 0, y: 0 });

  useEffect(() => {
    let state = EMPTY;
    try {
      state = restore(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null")) ?? EMPTY;
    } catch {
      // 存檔壞了就從頭來
    }
    const early = readEarly(root.current);
    if (early.system && early.system !== "tw") state = switchTo(state, early.system).state;
    for (const [g, p] of early.picks) state = choose(state, g, p);
    if (early.two && early.system !== "jpold") state = setTwo(state, true);
    setS(() => state);
    if (early.slot && systemOf(state.system).slots.some((x) => x.id === early.slot)) setSlotId(early.slot);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // 無痕模式等情況存不了，不影響使用
    }
  }, [s, loaded]);

  // 結論變長會把洗衣機撐高。白標要留在手指底下，不然連點兩下，第二下會點到別枚
  const update = (f: (old: State) => State) => {
    hold.current = tag.current?.getBoundingClientRect().top ?? null;
    setS(f);
  };
  useLayoutEffect(() => {
    if (hold.current === null || !tag.current) return;
    const moved = tag.current.getBoundingClientRect().top - hold.current;
    hold.current = null;
    if (Math.abs(moved) >= 1) window.scrollBy({ top: moved, behavior: "instant" });
  }, [s]);

  // 洗衣機滑出畫面時，結論改放在最底下那條
  useEffect(() => {
    const el = machine.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSeen(e.intersectionRatio > 0.55), { threshold: [0, 0.55, 1], rootMargin: "-64px 0px 0px 0px" });
    io.observe(el);
    // 滑到下面看出處時，那條就收起來
    const page = new IntersectionObserver(([e]) => setHere(e.isIntersecting), { rootMargin: "-64px 0px -120px 0px" });
    page.observe(root.current!);
    return () => {
      io.disconnect();
      page.disconnect();
    };
  }, []);

  const system = systemOf(s.system);
  const slot = system.slots.find((x) => x.id === slotId) ?? system.slots[0];
  const marks = marksOf(s);
  const r = read(s);
  const started = r.rows.length > 0;
  const limit = r.max !== null && r.level !== "ask";
  // 能不能機洗最要緊，水洗還沒點就先帶去水洗
  const next = [system.slots[0], ...system.slots.slice(system.slots.indexOf(slot) + 1), ...system.slots].find((x) => x !== slot && !done(s, x));

  const go = (id: SlotId) => {
    setSlotId(id);
    machine.current?.scrollIntoView({ block: "start" });
    // 按過的鈕會換掉，焦點要跟到新的那一類，用鍵盤的人才接得下去
    root.current?.querySelector<HTMLInputElement>(`input[name="cl-slot"][value="${id}"]`)?.focus({ preventScroll: true });
  };

  // 按了鈕，畫面會跳走或變短；手快多點的那一下會落在別枚圖案上，變成替人亂選。
  // 兩個水盆可以複選時，多點一下會變成取消。所以同一個位置緊接著的不算
  function skipRepeat(e: MouseEvent) {
    const last = pressed.current;
    const now = { at: e.timeStamp, x: e.clientX, y: e.clientY };
    if (e.detail > 0 && now.at - last.at < 600 && Math.hypot(now.x - last.x, now.y - last.y) < 30) {
      pressed.current = now;
      e.preventDefault();
      e.stopPropagation();
    } else pressed.current = (e.target as Element).closest("button, input[type=checkbox]") ? now : { at: -1000, x: 0, y: 0 };
  }

  function change(id: SystemId) {
    if (id === s.system) return;
    const { state, dropped } = switchTo(s, id);
    update(() => state);
    if (!systemOf(id).slots.some((x) => x.id === slotId)) setSlotId("wash");
    const kept = Object.keys(marksOf(state).picks).length > 0;
    const redrawn = setOf(id) !== setOf(s.system);
    let say = "";
    if (dropped.length) say = `${systemOf(id).name}沒有你剛剛點的那枚，請重新點：${dropped.join("、")}。`;
    else if (kept) say = redrawn ? `換回${systemOf(id).name}，剛剛點過的還在。` : `已經改照${systemOf(id).name}的規定翻。`;
    else if (started && redrawn) say = "圖案不同，要重新點。切回去，點過的還在。";
    setNote(say);
  }

  function showAll() {
    detail.current?.scrollIntoView({ block: "start" });
    detail.current?.querySelector("h2")?.focus({ preventScroll: true });
  }

  function again() {
    setS((old) => ({ ...EMPTY, system: old.system }));
    setNote("");
    go("wash");
  }

  return (
    // Safari 用方向鍵換選項後會把焦點框收掉，所以自己記現在是不是用鍵盤
    <section
      ref={root}
      className="cl px-[12px] pb-10 pt-3 sm:px-8 sm:pb-16 sm:pt-8"
      onKeyDown={(e) => { e.currentTarget.dataset.keys = "true"; }}
      onPointerDown={(e) => { delete e.currentTarget.dataset.keys; }}
      onClickCapture={skipRepeat}
    >
      <div className="mx-auto max-w-[35rem] lg:max-w-[66rem]">
        <AllToolsLink className="px-1 py-1" />
        <div className="cl-cols">
          <div className="cl-left">
            <div className="cl-head px-1">
              <h1>{TOOL_TITLE}</h1>
              <p><span>對著衣服，</span><span>點一樣的圖案。</span></p>
            </div>

            <div ref={tag} className="cl-tag">
              <fieldset className="cl-systems">
                <legend className="sr-only">這是哪裡的洗標？</legend>
                {SYSTEMS.map((x) => (
                  <label key={x.id}>
                    <input type="radio" name="cl-system" value={x.id} checked={s.system === x.id} onChange={() => change(x.id)} />
                    <span>
                      <b>{x.name}</b>
                      <small>{x.years}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              <p className="cl-help" role="status">{note || system.help}</p>

              <fieldset className="cl-slots" style={{ gridTemplateColumns: `repeat(${system.slots.length}, minmax(0, 1fr))` }}>
                <legend className="sr-only">要看哪一種圖案？</legend>
                {system.slots.map((x) => (
                  <SlotTab key={x.id} slot={x} on={x === slot} s={s} onPick={() => setSlotId(x.id)} />
                ))}
              </fieldset>

              <div className="cl-panel" key={`${s.system}-${slot.id}`}>
                <h2>
                  {slot.shape}
                  <span>{slot.tip}</span>
                </h2>
                {slot.groups.map((g) => (
                  <Choices key={g.id} group={g} s={s} update={update} />
                ))}
                {slot.id === "wash" && (
                  <label className="cl-two">
                    <input type="checkbox" checked={marks.two} onChange={(e) => update((old) => setTwo(old, e.target.checked))} />
                    <span>標籤上有兩個不同的水盆{marks.two && "：兩枚都點"}</span>
                  </label>
                )}
                {system.never && slot.id === "line" && <p className="cl-never">{system.never}</p>}
                {started &&
                  (next ? (
                    <button type="button" className="cl-next" onClick={() => go(next.id)}>
                      <Symbol art={next.art} />
                      <span>下一枚：{next.shape}<span className="inline-block">（{next.name}）</span></span>
                      <ChevronRight size={20} aria-hidden="true" />
                    </button>
                  ) : (
                    <button type="button" className="cl-next" onClick={showAll}>
                      <span>{r.left.length ? "看整張翻譯" : "點完了，看整張翻譯"}</span>
                      <ChevronRight size={20} aria-hidden="true" />
                    </button>
                  ))}
              </div>
            </div>
          </div>

          <div className="cl-side">
            <div ref={machine} className="cl-washer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/care-label/cat-awake.webp" alt="" width={577} height={617} className="cl-cat" data-on={r.level !== "can"} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/care-label/cat-asleep.webp" alt="" width={577} height={617} className="cl-cat" data-on={r.level === "can"} />
              <div className="cl-face" data-level={r.level}>
                <div className="cl-say" aria-live="polite" aria-atomic="true">
                  <p className="cl-title">
                    {r.level !== "wait" && <Mark level={r.level} />}
                    {r.title.split(/(?<=，)/).map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </p>
                  <p className="cl-sub">{r.sub}</p>
                </div>
                <Drum level={r.level} cycle={r.cycle} className="cl-drum" />
                {(r.briefs.length > 0 || limit) && (
                  <div className="cl-more">
                    {r.briefs.length > 0 && <p className="font-bold">{r.briefs.join("・")}</p>}
                    {limit && <p>{r.max} 度是上限，水溫更低也可以。</p>}
                  </div>
                )}
              </div>
            </div>

            <div ref={detail} className="cl-detail">
              {started && <Detail s={s} go={go} again={again} />}
            </div>
          </div>
        </div>
      </div>

      {/* 網路慢，程式還沒到就先點的人：先說收到了。點了才由 CSS 叫出來 */}
      {!loaded && <p className="cl-mini cl-slow" data-level="wait"><span>點到了，答案還在下載。</span><span>太久就重新整理。</span></p>}
      {started && !seen && here && (
        <button type="button" className="cl-mini" data-level={r.level} onClick={() => go(slot.id)}>
          <Mark level={r.level} />
          <span className="min-w-0 flex-1">
            {r.title}
            {limit && <small>最高 {r.max} 度{r.cycle ? `・${r.cycle === 2 ? "最輕柔洗程" : s.system === "jpold" ? "弱水流" : "溫和洗程"}` : ""}</small>}
          </span>
        </button>
      )}
    </section>
  );
}

/** 格子窄，放不下時只在詞的中間換行：「兩條／直線」，不要「兩條直／線」 */
const wrap = (text: string) =>
  text.replace(/(＋|陰涼處?|兩條(?=[直橫]))/g, "$1|").split("|").map((t, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {t}
    </Fragment>
  ));

const label = (o: Option) => o.cap.filter(Boolean).join("，");

function SlotTab({ slot, on, s, onPick }: { slot: Slot; on: boolean; s: State; onPick: () => void }) {
  const { picks, wash2 } = marksOf(s);
  const shown: Option[] = [];
  let unknown = false;
  for (const g of slot.groups) {
    const pick = picks[g.id];
    if (pick === "unclear" || pick === "absent") unknown = true;
    for (const id of [pick, g.id === "wash" ? wash2 : null]) {
      const o = optionsOf(g).find((x) => x.id === id);
      if (o) shown.push(o);
    }
  }
  const state = shown.length ? `，選了 ${shown.map(label).join("和")}` : unknown ? "，不確定" : "";
  return (
    <label>
      <input type="radio" name="cl-slot" value={slot.id} checked={on} onChange={onPick} aria-label={`${slot.shape}，${slot.name}${state}`} />
      <span data-done={shown.length > 0 ? "yes" : unknown ? "unknown" : "no"}>
        <i data-many={shown.length > 1}>
          {shown.length ? shown.map((o) => <Symbol key={o.id} art={o.art} />) : <Symbol art={slot.art} />}
          {!shown.length && unknown && <em>?</em>}
        </i>
        <b>{slot.name}</b>
      </span>
    </label>
  );
}

function Choices({ group, s, update }: { group: Group; s: State; update: (f: (old: State) => State) => void }) {
  const { picks, two, wash2 } = marksOf(s);
  const now = picks[group.id];
  const multi = group.id === "wash" && two;
  const pick = (id: string) => update((old) => choose(old, group.id, id));
  return (
    <fieldset className="cl-group">
      <legend className={group.title ? "cl-sec" : "sr-only"}>{group.title ?? group.name}</legend>
      {group.sections.map((sec, i) => (
        <div key={i}>
          {sec.title && <p className="cl-sec">{sec.title}</p>}
          {sec.heads && (
            <p className="cl-heads" aria-hidden="true">
              {sec.heads.map((h) => (
                <span key={h}>{h}</span>
              ))}
            </p>
          )}
          <div className="cl-grid" data-n={sec.options.length}>
            {sec.options.map((o) => (
              <label key={o.id}>
                <input type={multi ? "checkbox" : "radio"} name={`cl-${group.id}`} value={o.id} checked={now === o.id || (multi && wash2 === o.id)} onChange={() => pick(o.id)} aria-label={label(o)} />
                <span>
                  <Symbol art={o.art} />
                  <b>{wrap(o.cap[0])}</b>
                  {o.cap[1] && <small>{wrap(o.cap[1])}</small>}
                </span>
              </label>
            ))}
          </div>
        </div>
      ))}
      <div className="cl-unsure">
        {(
          [
            ["unclear", "看不清楚／都不像"],
            ["absent", "標籤沒有這枚"],
          ] as const
        ).map(([id, text]) => (
          <label key={id}>
            <input type="radio" name={`cl-${group.id}`} value={id} checked={now === id} onChange={() => pick(id)} />
            <span>{text}</span>
          </label>
        ))}
        {now && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.closest("fieldset")?.querySelector("input")?.focus({ preventScroll: true });
              update((old) => clear(old, group.id));
            }}
          >
            清掉，重新點
          </button>
        )}
      </div>
    </fieldset>
  );
}

function Detail({ s, go, again }: { s: State; go: (id: SlotId) => void; again: () => void }) {
  const [said, setSaid] = useState("");
  const [failed, setFailed] = useState(false);
  const r = read(s);
  const system = systemOf(s.system);
  const slotOf = (g: Group) => system.slots.find((x) => x.groups.includes(g))!;

  async function send() {
    const text = shareText(s);
    setFailed(false);
    // 電腦版瀏覽器也有系統分享，但跳出來的視窗沒有 LINE，複製比較快
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    if (await copyText(text)) {
      setSaid("複製好了，貼到 LINE 就行");
      setTimeout(() => setSaid(""), 3000);
    } else setFailed(true);
  }

  return (
    <div className="cl-sheet">
      <h2 tabIndex={-1}>這張洗標的意思</h2>
      {r.notes.map((n) => (
        <p key={n} className="cl-note">{n}</p>
      ))}
      <ul>
        {r.rows.map((row) => (
          <li key={row.group.id}>
            <span className="cl-row-art">{row.options.length ? row.options.map((o) => <Symbol key={o.id} art={o.art} />) : <em>?</em>}</span>
            <div className="min-w-0">
              <h3>{row.group.name}</h3>
              {row.options.length ? row.options.map((o) => <Meaning key={o.id} o={o} system={s.system} />) : <p>{row.text}</p>}
            </div>
          </li>
        ))}
      </ul>
      {system.never && <p className="cl-never">{system.never}</p>}
      {r.left.length > 0 && (
        <div className="cl-left-over">
          <p>還沒點，所以不知道：</p>
          <div>
            {r.left.map((g) => (
              <button key={g.id} type="button" onClick={() => go(slotOf(g).id)}>
                {g.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="cl-actions">
        <button type="button" className="cl-btn cl-btn-dark" onClick={send}>
          {said ? <Check size={18} aria-hidden="true" /> : <Send size={18} aria-hidden="true" />} 傳給家人
        </button>
        <button type="button" className="cl-btn" onClick={again}>
          <RotateCcw size={18} aria-hidden="true" /> 再翻一件
        </button>
      </div>
      <p role="status" className="cl-said">{said}</p>
      {failed && (
        <div className="cl-failed">
          <p className="font-bold"><Copy size={16} aria-hidden="true" className="mr-1 inline" />這個瀏覽器不給複製，長按下面這段：</p>
          <textarea readOnly rows={6} value={shareText(s)} onFocus={(e) => e.target.select()} aria-label="要傳給家人的文字" />
        </div>
      )}
    </div>
  );
}

function Meaning({ o, system }: { o: Option; system: SystemId }) {
  const src = SOURCES[sourceOf(system, o.id)];
  return (
    <>
      <p>{o.text}</p>
      {o.aside && <p className="cl-aside">{o.aside}</p>}
      <details>
        <summary>看官方原文</summary>
        <p lang={system === "tw" ? undefined : "ja"}>「{o.official}」</p>
        <p>
          <a href={src.url} target="_blank" rel="noopener noreferrer">{src.who}（{src.when}）</a>，{CHECKED.replaceAll("-", "/")} 核對
        </p>
      </details>
    </>
  );
}
