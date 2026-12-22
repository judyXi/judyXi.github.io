"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronRight, Copy, Link2, RotateCcw, Send, TriangleAlert } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { HoldersBack, HoldersFront } from "./Holders";
import SignFace, { fitFor, useFontTick } from "./SignFace";
import SignView from "./SignView";
import { LANGS, READY, SCENES, TRAVEL, plain, type LangId } from "./phrases";
import { MAX_CHARS, MAX_NOTE, SIGN_PATH, SIGN_TITLE, STYLES, cleanText, decodeSign, encodeSign, isBlank, limitText, linkFor, overBy, spotPrivate, styleOf, tidy, type Sign } from "./sign";
import { canFullscreen, canWake, copyText, enterFullscreen, isLine, isTouch, useInBrowser } from "./device";

// 打到一半重新整理，字還在；關掉分頁就清掉
const STORAGE_KEY = "big-sign:v1";
const EMPTY: Sign = { text: "", note: "", style: "y" };

const btnMain =
  "inline-flex min-h-[3.25rem] whitespace-nowrap items-center justify-center gap-2 rounded-full bg-[#FFD53D] px-6 text-lg font-bold text-[#1B1B19] transition-colors hover:bg-white active:scale-[.98]";
const btnGhost =
  "inline-flex min-h-[3.25rem] whitespace-nowrap items-center justify-center gap-2 rounded-full border-2 border-[#FFFEF9] px-5 text-base font-bold text-[#FFFEF9] transition-colors hover:bg-[#FFFEF9] hover:text-[#1B1B19] active:scale-[.98]";
const btnDark =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#1B1B19] px-5 text-base font-bold text-white transition-colors hover:bg-[#2F674B] active:scale-[.98]";

// ── 網址 # 後面就是牌子 ─────────────────────────────────
const HASH_EVENT = "bs:hash";
function onHash(cb: () => void) {
  for (const e of ["hashchange", "popstate", HASH_EVENT]) window.addEventListener(e, cb);
  return () => {
    for (const e of ["hashchange", "popstate", HASH_EVENT]) window.removeEventListener(e, cb);
  };
}
const useHash = () => useSyncExternalStore(onHash, () => window.location.hash, () => "");
/** 這一頁是我們自己從編輯畫面推進來的，按關閉就等於上一頁 */
const openedHere = () => !!(window.history.state as { bsOpened?: boolean } | null)?.bsOpened;

function readSaved(): Sign | null {
  try {
    const d = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof d?.text !== "string") return null;
    return { text: d.text.slice(0, 20000), note: typeof d.note === "string" ? d.note.slice(0, 2000) : "", style: styleOf(d.style).id };
  } catch {
    return null;
  }
}

/** 自己打的字：不是空的、不是現成牌，換掉之前要讓人換得回來 */
const isOwn = (draft: Sign, next: Sign) => !isBlank(draft.text) && !KNOWN.has(cleanText(draft.text)) && cleanText(draft.text) !== cleanText(next.text);

/** 按下舉牌、改字之後這麼久內，同一個位置的第二下不算。連點的第二下，會點到剛換上來的畫面 */
const QUIET_MS = 450;
const SAME_SPOT = 60;

export default function BigSign() {
  const ready = useInBrowser();
  const hash = useHash();
  const link = useMemo(() => decodeSign(hash), [hash]);
  const [draft, setDraft] = useState<Sign>(EMPTY);
  const [undo, setUndo] = useState<Sign | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [tip, setTip] = useState("");
  const [share, setShare] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const quiet = useRef(0);
  const lastTap = useRef<MouseEvent | null>(null);

  const open = link.state === "ok" ? link.sign : null;
  const received = ready && !!open && !openedHere();

  // 連點的第二下：手指點的才擋，鍵盤和輔助工具按的（detail 是 0）照常。
  // 進全螢幕時網頁會移動，每家瀏覽器報的座標又不一樣，所以網頁座標和螢幕座標有一個沒動就算同一個位置
  useEffect(() => {
    const block = (e: MouseEvent) => {
      const last = lastTap.current;
      const again =
        !!last &&
        Math.min(Math.hypot(e.screenX - last.screenX, e.screenY - last.screenY), Math.hypot(e.clientX - last.clientX, e.clientY - last.clientY)) < SAME_SPOT;
      if (e.detail === 0 || e.timeStamp > quiet.current || !again) {
        lastTap.current = e.detail === 0 ? null : e;
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("click", block, true);
    return () => window.removeEventListener("click", block, true);
  }, []);
  /* eslint-disable react-hooks/set-state-in-effect -- 瀏覽器儲存和網址只能在載入後讀 */
  useLayoutEffect(() => {
    const saved = readSaved();
    // 網路慢的時候，程式還沒到就先打了字，接手時要留著
    const typed = input.current?.value ?? "";
    const next = typed && typed !== saved?.text ? { ...(saved ?? EMPTY), text: limitText(typed, MAX_CHARS)[0] } : saved;
    if (next) {
      setDraft(next);
      setNoteOpen(!!next.note);
    }
    setLoaded(true);
  }, []);
  // 朋友傳來的牌子，關掉後直接留在編輯畫面，改幾個字就能用
  useEffect(() => {
    closing.current = false;
    if (!open || openedHere()) return;
    const mine = readSaved();
    setUndo(mine && isOwn(mine, open) ? mine : null);
    setDraft(open);
    setNoteOpen(!!open.note);
  }, [open]);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!loaded) return;
    try {
      if (draft.text || draft.note || draft.style !== EMPTY.style) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
      else window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // 無痕模式等情況存不了，不影響使用
    }
  }, [draft, loaded]);
  // 關掉牌子，焦點還給剛剛按的那顆按鈕（輸入框就算了，不然手機會跳出鍵盤）
  useEffect(() => {
    if (open) return;
    opener.current?.focus({ preventScroll: true });
    opener.current = null;
  }, [open]);
  // 壞掉的連結也要把開機畫面收掉
  useLayoutEffect(() => {
    if (ready && link.state !== "ok") document.getElementById("bs-boot")?.classList.remove("on");
  }, [ready, link.state]);

  // 從手指點下去的時間算，不是從程式處理到的時間算：手機慢的時候，第二下會排隊等很久
  const hush = () => {
    quiet.current = (lastTap.current?.timeStamp ?? -QUIET_MS) + QUIET_MS;
  };
  const holdUp = useCallback((sign: Sign) => {
    const code = encodeSign(sign);
    if (window.location.hash === code || decodeSign(window.location.hash).state === "ok") return;
    // iPhone 按按鈕不會自動收鍵盤，先收起來才量得到完整高度
    const from = document.activeElement;
    if (from instanceof HTMLTextAreaElement) from.blur();
    else opener.current = from as HTMLElement | null;
    if (isTouch()) void enterFullscreen();
    // 剛剛那條壞掉的連結不要留在上一頁，不然放下牌子又會看到警告
    if (decodeSign(window.location.hash).state === "broken") window.history.replaceState(null, "", SIGN_PATH);
    hush();
    window.history.pushState({ bsOpened: true }, "", code);
    window.dispatchEvent(new Event(HASH_EVENT));
  }, []);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    hush();
    const here = window.location.hash;
    const clear = () => {
      window.history.replaceState(null, "", SIGN_PATH);
      window.dispatchEvent(new Event(HASH_EVENT));
    };
    if (!openedHere()) return clear();
    window.history.back();
    // 萬一沒有上一頁可以回（例如分頁是複製出來的），自己收掉
    window.setTimeout(() => {
      if (window.location.hash === here && closing.current) clear();
    }, 500);
  }, []);

  function edit(patch: Partial<Sign>) {
    setDraft((d) => ({ ...d, ...patch }));
    setTip("");
    if (patch.text !== undefined) setUndo(null);
  }

  function type(value: string) {
    const [text, cut] = limitText(value, MAX_CHARS);
    edit({ text });
    if (cut) setTip(`一張牌最多 ${MAX_CHARS} 個字，後面的沒有放進來。`);
  }
  function typeNote(value: string) {
    const [text, cut] = limitText(value, MAX_NOTE);
    edit({ note: text });
    if (cut) setTip(`小字最多 ${MAX_NOTE} 個字，後面的沒有放進來。`);
  }

  function pick(sign: Sign, fill?: string) {
    if (isOwn(draft, sign)) setUndo(draft);
    const next = fill ? { ...sign, text: `${sign.text}\n` } : sign;
    setDraft(next);
    setNoteOpen(!!next.note);
    setShare(false);
    if (!fill) {
      setTip("");
      return holdUp(next);
    }
    setTip(fill);
    const el = input.current;
    if (!el) return;
    stage.current?.scrollIntoView({ block: "start", behavior: "instant" });
    el.focus({ preventScroll: true });
    // 等 React 把新的字放進去，再把游標移到最後一行
    requestAnimationFrame(() => el.setSelectionRange(next.text.length, next.text.length));
  }

  function hold() {
    if (isBlank(draft.text)) {
      setTip("先打幾個字，或點下面現成的牌。");
      input.current?.focus();
      return;
    }
    holdUp(draft);
  }

  const blank = isBlank(draft.text);

  return (
    <>
      {ready && open && <SignView key={hash} sign={open} received={received} onClose={close} />}
      <div inert={!!open} className="bs-page">
        <section className="bg-[#2F674B] pb-6 pt-2.5 text-[#FFFEF9] sm:pb-12 sm:pt-8">
          <div className="bs-hero mx-auto grid max-w-[35rem] grid-cols-[minmax(0,1fr)] px-4 sm:px-8 lg:max-w-6xl lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:gap-x-14">
            <div className="bs-hero-top lg:col-start-1 lg:row-start-1 lg:self-end">
              <AllToolsLink className="min-h-11" />
              <h1 className="text-[1.75rem] font-bold leading-snug sm:text-[2.75rem]">{SIGN_TITLE}</h1>
              <p className="text-[0.9375rem] leading-relaxed sm:mt-1 sm:text-lg">打幾個字，整支手機就是一塊牌子。</p>
            </div>

            <div ref={stage} className="bs-hero-card scroll-mt-16 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
              <Preview sign={draft} blank={blank} />
            </div>

            <div className="bs-hero-form mt-3 lg:col-start-1 lg:row-start-2 lg:mt-6">
              {link.state === "broken" && ready && (
                <p role="alert" className="mb-3 flex gap-2.5 rounded-2xl bg-[#FFFEF9] p-4 text-base leading-relaxed text-[#1B1B19]">
                  <TriangleAlert size={20} className="mt-1 shrink-0 text-[#C4281C]" aria-hidden="true" />
                  <span>這個連結不完整，可能傳的時候被切掉了。請對方按「複製連結」再傳一次。</span>
                </p>
              )}
              <label htmlFor="bs-text" className="sr-only">
                牌子上要寫什麼
              </label>
              <textarea
                id="bs-text"
                ref={input}
                className="bs-input"
                rows={2}
                value={draft.text}
                placeholder="在這裡打字，例如：歡迎回家！"
                autoComplete="off"
                spellCheck={false}
                aria-describedby="bs-tip"
                onChange={(e) => type(e.target.value)}
              />
              {noteOpen && (
                <>
                  <label htmlFor="bs-note" className="sr-only">
                    牌子下面的小字
                  </label>
                  <textarea
                    id="bs-note"
                    className="bs-input bs-input-note mt-2"
                    rows={1}
                    value={draft.note}
                    placeholder="下面的小字，例如：14:30 回來"
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => typeNote(e.target.value)}
                  />
                </>
              )}
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                <button type="button" onClick={hold} className={`${btnMain} flex-1`}>
                  舉牌
                </button>
                <button type="button" onClick={() => setShare(!share)} aria-expanded={share} aria-controls="bs-share" className={btnGhost}>
                  <Send size={17} aria-hidden="true" />
                  傳給朋友
                </button>
              </div>
              <p id="bs-tip" role="status" className="text-[0.9375rem] leading-relaxed [&:not(:empty)]:mt-2.5">
                {tip}
              </p>
              {undo && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(undo);
                    setNoteOpen(!!undo.note);
                    setUndo(null);
                    setTip("");
                  }}
                  className="inline-flex min-h-11 items-center gap-2 text-[0.9375rem] font-bold underline underline-offset-4"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  換回剛剛打的字
                </button>
              )}
              <div id="bs-share">{share && <SharePanel key={encodeSign(draft)} sign={draft} blank={blank} />}</div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                <div role="radiogroup" aria-label="牌子顏色" className="bs-swatches">
                  {STYLES.map((s) => (
                    <label key={s.id} className="bs-swatch" style={{ background: s.bg, color: s.fg }} title={s.name}>
                      <input type="radio" name="bs-style" value={s.id} checked={draft.style === s.id} onChange={() => edit({ style: s.id })} aria-label={s.name} />
                      <span aria-hidden="true">字</span>
                    </label>
                  ))}
                </div>
                {!noteOpen && (
                  <button type="button" onClick={() => setNoteOpen(true)} className="inline-flex min-h-11 items-center text-[0.9375rem] font-bold underline underline-offset-4">
                    加一行小字
                  </button>
                )}
              </div>
              {ready && !blank && <SizeHint sign={draft} />}
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[35rem] px-4 text-[#1B1B19] sm:px-8 lg:max-w-6xl">
          <section aria-labelledby="bs-ready" className="pt-7 sm:pt-12">
            <h2 id="bs-ready" className="text-[1.375rem] font-bold leading-snug sm:text-[1.75rem]">
              現成的牌，點一下就舉起來
            </h2>
            <ul className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-4 sm:mt-5 lg:grid-cols-4 lg:gap-5">
              {READY.map((r) => {
                const s = styleOf(r.style);
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      className="bs-mini"
                      style={{ background: s.bg, color: s.fg }}
                      onClick={() => pick({ text: plain(r.marked), note: "", style: r.style }, r.fill)}
                    >
                      <Parts marked={r.marked} />
                    </button>
                    <p className="mt-1.5 text-center text-sm leading-snug text-muted">
                      {r.use}
                      {r.fill && "，再補上地址"}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>

          <Travel onPick={pick} />
          {ready && <Limits />}
          <Sources />
        </div>
      </div>
    </>
  );
}

const KNOWN = new Set([...READY.map((r) => r.marked), ...LANGS.flatMap((l) => SCENES.map((s) => TRAVEL[l.id][s.id].marked))].map((m) => cleanText(plain(m))));

function Parts({ marked }: { marked: string }) {
  return marked.split("\n").map((line, i) => (
    <span key={i}>
      {line.split("|").map((p, j) => (
        <span key={j} className="bs-part">
          {p}
        </span>
      ))}
    </span>
  ));
}

/** 女生和貓舉著的那張牌，就是預覽 */
function Preview({ sign, blank }: { sign: Sign; blank: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { bg, fg } = styleOf(sign.style);
  const shown = useMemo(() => tidy(sign), [sign]);
  return (
    <div className="bs-held">
      <HoldersBack awake={!blank} />
      <div className="bs-card" style={{ background: bg, color: fg }}>
        <div className="bs-card-in" aria-hidden="true">
          <div ref={box} className="grid h-full w-full content-center overflow-hidden">
            {blank ? <p className="bs-hint">打幾個字</p> : size && <SignFace sign={shown} width={size.w} height={size.h} />}
          </div>
        </div>
      </div>
      <HoldersFront />
    </div>
  );
}

/** 用這支手機的實際大小算：轉橫會不會大很多、字是不是多到看不清楚 */
function SizeHint({ sign }: { sign: Sign }) {
  const tick = useFontTick();
  const [text, setText] = useState("");
  useEffect(() => {
    const read = () => {
      const [w, h] = [window.innerWidth, window.innerHeight].map((n) => n * 0.93);
      const clean = tidy(sign);
      const now = fitFor(clean, w, h).size;
      const wide = h > w ? fitFor(clean, h, w).size : now;
      if (Math.max(now, wide) < 40) setText("字有點多，站遠了會看不清楚。留最重要的幾個字就好。");
      else if (wide / now > 1.25) setText(`手機轉橫拿，字變 ${(wide / now).toFixed(1)} 倍大。`);
      else setText("");
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, [sign, tick]);
  return text ? <p className="mt-2.5 text-[0.9375rem] leading-relaxed">{text}</p> : null;
}

function SharePanel({ sign, blank }: { sign: Sign; blank: boolean }) {
  const [done, setDone] = useState<"" | "copied" | "fail">("");
  const base = `${window.location.origin}${SIGN_PATH}`;
  const url = linkFor(sign, base);
  const over = overBy(sign, base);
  const found = spotPrivate(`${sign.text}\n${sign.note}`);
  const system = typeof navigator.share === "function";

  async function copy() {
    setDone((await copyText(url)) ? "copied" : "fail");
  }
  async function send() {
    try {
      await navigator.share({ title: SIGN_TITLE, url });
    } catch (err) {
      if ((err as Error).name !== "AbortError") await copy();
    }
  }

  return (
    <div className="mt-3 rounded-2xl bg-[#FFFEF9] p-4 text-[#1B1B19] sm:p-5">
      {blank ? (
        <p className="text-base leading-relaxed">先打幾個字，才有東西可以傳。</p>
      ) : (
        <>
          <p className="text-base font-bold leading-relaxed">牌子上的字，全都寫在連結裡。</p>
          <p className="text-pretty text-[0.9375rem] leading-relaxed">
            拿到連結的人都看得到，也可能再轉傳。電話、住家地址、證件和訂位代號這些個資，先拿掉再傳。
          </p>
          {found.length > 0 && (
            <p className="mt-2 flex gap-2 rounded-xl bg-[#FDE7E3] px-3 py-2 text-[0.9375rem] font-bold leading-relaxed text-[#9B1C12]">
              <TriangleAlert size={18} className="mt-1 shrink-0" aria-hidden="true" />
              這張牌好像有{found.join("、")}，確定要給別人看再傳。
            </p>
          )}
          {over > 0 ? (
            <p role="alert" className="mt-2 rounded-xl bg-[#FFF1C4] px-3 py-2 text-[0.9375rem] leading-relaxed">
              <strong>字太多，連結裝不下。</strong>再刪掉大約 {over} 個字就能傳。舉牌不受影響，或截圖傳也行。
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button type="button" onClick={copy} className={`${btnDark} flex-1`}>
                {done === "copied" ? <Check size={18} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
                {done === "copied" ? "複製好了" : "複製連結"}
              </button>
              {system && (
                <button type="button" onClick={send} className={`${btnDark} flex-1`}>
                  <Link2 size={18} aria-hidden="true" />
                  選 App 傳
                </button>
              )}
            </div>
          )}
          <p role="status" className="text-[0.9375rem] leading-relaxed [&:not(:empty)]:mt-2">
            {done === "copied" && "貼給朋友，對方打開就是同一張牌。"}
            {done === "fail" && "這裡不能自動複製，長按下面這串自己複製："}
          </p>
          {done === "fail" && (
            <textarea readOnly rows={3} value={url} onFocus={(e) => e.target.select()} aria-label="分享連結" className="mt-1.5 w-full rounded-xl border border-[#8C9A84] bg-white p-2.5 text-base break-all" />
          )}
        </>
      )}
    </div>
  );
}

function Travel({ onPick }: { onPick: (sign: Sign, fill?: string) => void }) {
  const [lang, setLang] = useState<LangId>("ja");
  return (
    <section aria-labelledby="bs-travel" className="pt-10 sm:pt-14">
      <h2 id="bs-travel" className="text-[1.375rem] font-bold leading-snug sm:text-[1.75rem]">
        旅行用，外文給對方看
      </h2>
      <p className="mt-1 text-base leading-relaxed text-text">大字是外文，下面附一行中文，你也知道自己舉的是什麼。</p>
      <div role="radiogroup" aria-label="語言" className="mt-3.5 flex flex-wrap gap-2.5">
        {LANGS.map((l) => (
          <label key={l.id} className="chip relative min-h-11 px-5 text-base has-[:checked]:border-[#1B1B19] has-[:checked]:bg-[#1B1B19] has-[:checked]:font-bold has-[:checked]:text-white has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#C27B66]">
            <input type="radio" name="bs-lang" value={l.id} checked={lang === l.id} onChange={() => setLang(l.id)} className="absolute inset-0 m-0 cursor-pointer opacity-0" />
            {l.name}
          </label>
        ))}
      </div>
      <ul className="mt-3 rounded-3xl bg-white px-4 py-1.5 shadow-soft-sm sm:px-6 lg:grid lg:grid-cols-2 lg:gap-x-10">
        {SCENES.map((s) => {
          const p = TRAVEL[lang][s.id];
          const fill = "fill" in s ? s.fill : undefined;
          return (
            <li key={s.id} className="border-[#8C9A84]/30 [&+li]:border-t lg:[&:nth-child(2)]:border-t-0">
              <button type="button" className="bs-row" onClick={() => onPick({ text: plain(p.marked), note: s.zh, style: s.id === "ambulance" ? "r" : "y" }, fill)}>
                <span className="min-w-0 flex-1">
                  <span lang={lang} className="bs-row-big block text-xl font-bold leading-snug transition-colors">
                    <Parts marked={p.marked} />
                  </span>
                  <span className="mt-1 block text-base leading-snug">{s.zh}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted">{p.tip}</span>
                </span>
                <ChevronRight size={22} className="shrink-0 text-muted" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** 只講這支手機、這個瀏覽器做不做得到，做不到就給能照著做的辦法 */
function Limits() {
  const full = canFullscreen();
  const wake = canWake();
  return (
    <section aria-labelledby="bs-limits" className="pt-10 sm:pt-14">
      <h2 id="bs-limits" className="text-[1.375rem] font-bold leading-snug sm:text-[1.75rem]">
        舉牌前，先知道這三件事
      </h2>
      <dl className="mt-3.5 grid gap-3 text-base leading-[1.75] lg:grid-cols-3 lg:gap-5">
        <Fact name="放到全螢幕" ok={full}>
          {full
            ? "用手機舉牌時會自動放滿。被瀏覽器擋下來，就按牌子下面的「全螢幕」再試一次。"
            : "這個瀏覽器不讓網頁藏起網址列，iPhone 都是這樣。字會照看得到的範圍排，最後一行不會被切掉。用 Safari 的話，點搜尋欄左邊的按鈕，選「隱藏工具列」，牌子會再大一點；點螢幕最下面就會回來。"}
          {isLine() && " 你正在 LINE 裡面看，上下都有工具列。改用瀏覽器開，字會更大。"}
        </Fact>
        <Fact name="螢幕保持亮著" ok={wake}>
          {wake
            ? "舉牌時會請手機別關螢幕，有沒有成功會寫在牌子下面。省電模式、切到別的 App 都可能讓它失效；失效時，快變暗就點一下螢幕。"
            : "這個瀏覽器做不到。快變暗時點一下螢幕，或先把自動鎖定的時間調長。iPhone 在「設定」的「螢幕顯示與亮度」裡，選「自動鎖定」。"}
        </Fact>
        <Fact name="調螢幕亮度" ok={false}>
          網頁都調不了亮度。舉牌前自己拉到最亮，白天用黃底、白底，晚上用黑底，比較好認。
        </Fact>
      </dl>
      <p className="mt-4 text-base leading-[1.75] text-text">
        你打的字不會上傳到這個網站，只留在這個分頁、這支手機的瀏覽紀錄，和你傳出去的連結裡。
      </p>
    </section>
  );
}

function Fact({ name, ok, children }: { name: string; ok: boolean; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-soft-sm sm:p-5">
      <dt className="flex items-center justify-between gap-3 text-lg font-bold">
        {name}
        <span className={`rounded-full px-3 py-0.5 text-sm ${ok ? "bg-[#DDEBDD] text-[#1F5237]" : "bg-[#F0EBE0] text-[#5B5346]"}`}>{ok ? "可以" : "不行"}</span>
      </dt>
      <dd className="mt-1 text-pretty">{children}</dd>
    </div>
  );
}

function Sources() {
  return (
    <section className="pb-14 pt-8 sm:pb-20">
      <details className="group rounded-2xl bg-white p-4 shadow-soft-sm sm:p-5">
        <summary className="flex min-h-9 cursor-pointer list-none items-center text-base font-bold marker:hidden">
          <span className="mr-2 inline-block text-link transition-transform group-open:rotate-90" aria-hidden="true">
            ›
          </span>
          外文句子的出處
        </summary>
        <p className="mt-2 text-base leading-relaxed text-text">
          每一句都用至少兩個公開資料核對過意思和用的場合，2026 年 12 月查的。有些句子是把幾個出處的說法接在一起，原文都列在這裡。
        </p>
        {LANGS.map((l) => (
          <div key={l.id} className="mt-5">
            <h3 className="text-base font-bold">{l.name}</h3>
            <ul className="mt-1.5 space-y-3 text-[0.9375rem] leading-relaxed">
              {SCENES.map((s) => (
                <li key={s.id}>
                  <span lang={l.id} className="font-bold">
                    {plain(TRAVEL[l.id][s.id].marked).replace("\n", " ")}
                  </span>
                  <span className="text-muted">（{s.zh.replace(/。$/, "")}）</span>
                  {TRAVEL[l.id][s.id].sources.map((x) => (
                    <span key={x.url} className="block break-words">
                      <a href={x.url} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-2">
                        {x.name}
                      </a>
                      <span className="text-text">：{x.quote}</span>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </details>
    </section>
  );
}
