"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Check, ExternalLink, ImagePlus, RotateCw, WifiOff } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import type { Board, Tool } from "./board";
import PhotoBoard from "./PhotoBoard";
import { CoverPanel, DoneView, TextPanel } from "./Panels";
import { photoSvg } from "./art";
import { CheckError, PhotoError, bake, freePhoto, openPhoto, openSvg, type Photo, type Result } from "./photo";
import { DEFAULT_LOOK, findMissing, formatDate, todayIso, type Look, type Mark, type Missing, type Scene, type Turn, type Words } from "./scene";

type Step = "start" | "text" | "cover" | "done";
const STEPS: Step[] = ["start", "text", "cover", "done"];
const NAMES = { text: "寫用途", cover: "遮欄位", done: "存下來" } as const;
const SAMPLE_WORDS = { to: "王房東", purpose: "租屋簽約" };
const EMPTY: Words = { to: "", purpose: "", date: "" };

const stepOf = (hash: string): Step => STEPS.find((s) => s !== "start" && hash === `#${s}`) ?? "start";
const urlOf = (s: Step) => `${window.location.pathname}${window.location.search}${s === "start" ? "" : `#${s}`}`;
/** 等畫面先換好再做重的事。有的瀏覽器偶爾不送「畫面更新」的通知，等不到就直接往下做，不能卡在「打開中」 */
const nextFrame = () =>
  new Promise<void>((r) => {
    const late = setTimeout(r, 200);
    requestAnimationFrame(() => setTimeout(() => (clearTimeout(late), r()), 0));
  });

/** 改網址只是方便按上一頁。按得太快時有的瀏覽器會拒絕，拒絕了也要能繼續做 */
function writeUrl(how: "pushState" | "replaceState", s: Step): boolean {
  try {
    window.history[how](null, "", urlOf(s));
    return true;
  } catch {
    return false;
  }
}

/** 從別頁點進來是 navigate；重新整理、按上一頁回來才需要說明照片為什麼不見 */
const cameBack = () => {
  const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === "reload" || nav?.type === "back_forward";
};

type Env = { app: "line" | "other" | null; ios: boolean; share: boolean };

function readEnv(): Env {
  const ua = navigator.userAgent;
  const ios = /iP(hone|ad|od)/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
  let share = false;
  try {
    share = !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], "a.jpg", { type: "image/jpeg" })] });
  } catch {
    share = false;
  }
  return { ios, share, app: /\bLine\//.test(ua) ? "line" : /FBAN|FBAV|Instagram|Barcelona|; wv\)/.test(ua) ? "other" : null };
}

function onNetwork(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export default function StampTool({ hero }: { hero: React.ReactNode }) {
  const [step, setStep] = useState<Step>("start");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [sample, setSample] = useState(false);
  const [turn, setTurn] = useState<Turn>(0);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [past, setPast] = useState<Mark[][]>([]);
  const [words, setWords] = useState<Words>(EMPTY);
  const [look, setLook] = useState<Look>(DEFAULT_LOOK);
  const [tool, setTool] = useState<Tool>("brush");
  const [brush, setBrush] = useState(26);
  const [selected, setSelected] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState<"open" | "bake" | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<Missing | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [saved, setSaved] = useState(false);
  const [env, setEnv] = useState<Env | null>(null);
  const online = useSyncExternalStore(onNetwork, () => navigator.onLine, () => true);

  const board = useRef<Board | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const aim = useRef<Step | null>(null); // 正在請瀏覽器退回哪一步
  const late = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const then = useRef<Step | null>(null); // 退完之後接著要去的步驟
  const syncRef = useRef(() => {});
  const at = useRef<Step>("start"); // 現在在哪一步。開照片要等，等完再看 step 可能是舊的
  // 每次有新動作就加一；比較舊的工作做完了也不採用。開照片和存檔分開記，改字不能害新照片被丟掉
  const opening = useRef(0);
  const baking = useRef(0);
  const lastMerge = useRef(0);
  const kept = useRef<{ photo: Photo | null; result: Result | null }>({ photo: null, result: null });
  const filled = useRef<("to" | "purpose")[]>([]); // 玩假證件時自動填、使用者還沒改過的格子

  useEffect(() => {
    kept.current = { photo, result };
  });

  // 換照片或離開後，把舊照片從記憶體清掉
  useEffect(() => () => freePhoto(photo), [photo]);

  // ─── 上一頁、下一頁 ────────────────────────────────
  function show(to: Step) {
    // 正在存的不要了；正在打開的照片照樣打開，不能因為換步驟就偷偷留著舊的
    baking.current++;
    setBusy((b) => (b === "bake" ? null : b));
    setError("");
    if (at.current !== to) moved.current = true;
    at.current = to;
    setStep(to);
  }

  useEffect(() => {
    function sync() {
      clearTimeout(late.current);
      let want = aim.current ?? stepOf(window.location.hash);
      aim.current = null;
      if (want !== "start" && !kept.current.photo) want = "start";
      if (want === "done" && !kept.current.result) want = "cover";
      if (want !== stepOf(window.location.hash)) writeUrl("replaceState", want);
      show(want);
      const next = then.current;
      then.current = null;
      if (next) go(next);
    }
    // 手機瀏覽器會把離開的頁面整個留著，按上一頁就連照片一起回來。說好離開就不見，所以這裡清掉
    function restored(e: PageTransitionEvent) {
      if (!e.persisted || !kept.current.photo) return;
      forget();
      writeUrl("replaceState", "start");
      show("start");
      setError("剛才離開過這頁，照片沒有留著。要請你再選一次。");
    }
    syncRef.current = sync;
    window.addEventListener("popstate", sync);
    window.addEventListener("pageshow", restored);
    // 瀏覽器的資訊只能在載入後讀
    setEnv(readEnv());
    if (stepOf(window.location.hash) !== "start") {
      writeUrl("replaceState", "start");
      if (cameBack()) setError("重新整理過，剛才的照片沒有留著。要請你再選一次。");
    }
    const jobs = [opening, baking];
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("pageshow", restored);
      clearTimeout(late.current);
      for (const job of jobs) job.current++;
      if (kept.current.result) URL.revokeObjectURL(kept.current.result.url);
    };
    // 只在進出這頁時做一次；裡面用到的都是 ref 和 setState
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function go(to: Step) {
    const from = STEPS.indexOf(at.current);
    const next = STEPS.indexOf(to);
    if (next === from) return;
    if (aim.current) {
      // 還在退：連點不要退兩次，會退出這一頁；要往前的等退完再走
      if (next > from) then.current = to;
      return;
    }
    // 網址和步驟對得上，才請瀏覽器退；對不上（之前改網址被拒絕過）就直接換
    const matched = stepOf(window.location.hash) === at.current;
    if (next < from) {
      if (matched) {
        aim.current = to;
        window.history.go(next - from);
        // Firefox 有時會把「退後」整個丟掉，也不通知。等不到就自己收尾，不然會卡住
        late.current = setTimeout(() => syncRef.current(), 1000);
      } else writeUrl("replaceState", to);
      show(to);
      return;
    }
    for (let i = from + 1; i <= next; i++) if (!writeUrl("pushState", STEPS[i])) break;
    show(to);
  }

  // 換步驟後，把畫面和焦點帶到新的內容。要趕在畫面出現的同時做完，不然會搶走使用者剛點進去的輸入框
  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (step === "start") window.scrollTo({ top: 0, behavior: "instant" });
    else top.current?.scrollIntoView({ block: "start", behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  // ─── 成品有沒有過期 ─────────────────────────────────
  function stale() {
    baking.current++;
    setSaved(false);
    setError("");
    if (result) URL.revokeObjectURL(result.url);
    setResult(null);
  }

  function commit(next: Mark[], id: number | null, merge = false) {
    const now = performance.now();
    const same = merge && now - lastMerge.current < 1000;
    lastMerge.current = merge ? now : 0;
    stale();
    if (!same) setPast((p) => [...p, marks].slice(-200));
    setMarks(next);
    setSelected(id);
  }

  function undo() {
    if (!past.length) return;
    stale();
    lastMerge.current = 0;
    setMarks(past[past.length - 1]);
    setPast(past.slice(0, -1));
    setSelected(null);
  }

  function editWords(patch: Partial<Words>) {
    stale();
    filled.current = filled.current.filter((k) => !(k in patch));
    setMissing(null);
    setWords((w) => ({ ...w, ...patch }));
  }

  // ─── 開照片 ─────────────────────────────────────────
  async function open(load: () => Promise<Photo>, isSample: boolean) {
    const id = ++opening.current;
    setBusy("open");
    setError("");
    await nextFrame();
    try {
      const next = await load();
      if (id !== opening.current) return freePhoto(next);
      stale();
      setPhoto(next);
      setTurn(0);
      setMarks([]);
      setPast([]);
      setSelected(null);
      setMissing(null);
      setTool("brush");
      setSample(isSample);
      const auto = filled.current;
      filled.current = isSample && !words.to && !words.purpose ? ["to", "purpose"] : isSample ? auto : [];
      setWords((w) => {
        const date = w.date || todayIso();
        if (isSample) return w.to || w.purpose ? { ...w, date } : { ...SAMPLE_WORDS, date };
        // 剛才玩假證件時自動填的字，沒改過的那格不能跟著跑到真的證件上
        const blank = Object.fromEntries(auto.map((k) => [k, ""]));
        return { ...w, ...blank, date };
      });
      kept.current = { photo: next, result: null };
      // 從假證件換成真的，要從「寫用途」重看一次；再做一張（例如反面）就直接去遮
      if (at.current === "start" || (sample && !isSample)) go("text");
      else if (at.current === "done") go("cover");
    } catch (e) {
      if (id === opening.current) setError(e instanceof PhotoError ? e.message : "這張照片打不開。把它截圖，再選截圖試試。");
    } finally {
      setBusy((b) => (b === "open" ? null : b));
    }
  }

  function pick(files: FileList | null | undefined) {
    const file = files?.[0];
    if (picker.current) picker.current.value = ""; // 同一張再選一次也要有反應
    if (file) void open(() => openPhoto(file), false);
  }

  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });

  useEffect(() => {
    // 網路慢時，程式還沒到就先選好照片的人
    if (picker.current?.files?.length) pickRef.current(picker.current.files);
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault(); // 不攔的話，瀏覽器會離開這頁去開那張圖
      pickRef.current(e.dataTransfer.files);
    };
    const paste = (e: ClipboardEvent) => {
      if (e.clipboardData?.files.length) {
        e.preventDefault();
        pickRef.current(e.clipboardData.files);
      }
    };
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, []);

  // 做到一半關掉或重新整理，先問一聲（照片不會留著）
  const dirty = !!photo && !sample && !saved && (marks.length > 0 || !!words.to || !!words.purpose);
  const dirtyRef = useRef(false);
  const leaving = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => {
      if (!leaving.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);

  // 這頁有請瀏覽器擋住對外連線（見 page.tsx），站內換頁時那個限制會跟著走，害別頁的圖片出不來。
  // 所以離開這頁一律整頁重新載入，照片也會一起從記憶體清掉。斷網時載不到新的一頁，就照平常的方式換頁。
  useEffect(() => {
    const here = window.location.pathname;
    const guarded = () => navigator.onLine && !!document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    const leave = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.button || a.target === "_blank" || a.hasAttribute("download") || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (a.origin !== window.location.origin || a.pathname === here) return;
      const stay = dirtyRef.current && !window.confirm("離開的話，照片和塗好的黑框會不見。要離開嗎？");
      if (!stay && !guarded()) return;
      e.preventDefault();
      e.stopPropagation();
      if (stay) return;
      leaving.current = true;
      window.location.assign(a.href);
    };
    document.addEventListener("click", leave, true);
    return () => {
      document.removeEventListener("click", leave, true);
      if (window.location.pathname !== here && guarded()) window.location.reload();
    };
  }, []);

  // ─── 存檔 ───────────────────────────────────────────
  function checkWords(): boolean {
    const m = findMissing(words);
    setMissing(m);
    if (!m) return true;
    if (step !== "text") {
      go("text");
      return false;
    }
    document.getElementById(`iw-${m.field}`)?.focus();
    return false;
  }

  async function finish() {
    if (busy || !photo || !checkWords()) return;
    if (result) return go("done");
    const id = ++baking.current;
    setSelected(null);
    setError("");
    setBusy("bake");
    await nextFrame();
    if (id !== baking.current) return;
    try {
      const scene: Scene = { w: photo.w, h: photo.h, turn, marks, words, look };
      const next = await bake(photo, scene, `證件影本-${formatDate(words.date).replaceAll("/", "")}.jpg`);
      if (id !== baking.current) return URL.revokeObjectURL(next.url);
      setResult(next);
      kept.current = { photo, result: next };
      go("done");
    } catch (e) {
      if (id !== baking.current) return;
      setError(
        e instanceof CheckError
          ? "存好後我打開檢查，發現圖跟畫面上不一樣，所以先不給你。常見原因是瀏覽器的防追蹤設定。換一個瀏覽器再做一次。"
          : e instanceof PhotoError
            ? e.message
            : "圖存不出來。關掉幾個分頁再試一次。",
      );
    } finally {
      setBusy((b) => (b === "bake" ? null : b));
    }
  }

  /** 照片、字、黑框、成品全部丟掉 */
  function forget() {
    opening.current++; // 還在打開的照片也不要了
    baking.current++;
    if (kept.current.result) URL.revokeObjectURL(kept.current.result.url);
    kept.current = { photo: null, result: null };
    filled.current = [];
    then.current = null;
    setBusy(null);
    setSaved(false);
    setResult(null);
    setPhoto(null);
    setMarks([]);
    setPast([]);
    setSelected(null);
    setMissing(null);
    setWords(EMPTY);
    setLook(DEFAULT_LOOK);
    setSample(false);
  }

  function clearAll() {
    forget();
    go("start");
  }

  const ready = env !== null;
  const editing = photo && (step === "text" || step === "cover");
  const scene: Scene | null = photo && { w: photo.w, h: photo.h, turn, marks, words, look };
  const status = (
    <span className="inline-flex items-center gap-1.5" role="status">
      {!online ? <WifiOff size={16} aria-hidden="true" /> : ready ? <Check size={16} aria-hidden="true" /> : null}
      {!ready ? "載入中…" : online ? (step === "start" ? "載好了，現在關掉網路也能用。" : "載好了，斷網也能用") : step === "start" ? "現在沒有網路，照樣做得完。先別重新整理。" : "沒有網路，照樣做得完"}
    </span>
  );

  return (
    <section className="iw bg-[#2A5CA8] px-4 pb-8 pt-3 text-white sm:px-8 sm:pb-12 sm:pt-8">
      <input
        ref={picker}
        id="iw-file"
        type="file"
        accept="image/*"
        className="iw-file sr-only"
        aria-label="選證件照片"
        disabled={busy !== null}
        onChange={(e) => pick(e.target.files)}
      />

      {step === "start" && (
        <div className="iw-start mx-auto grid max-w-[34rem] lg:max-w-[68rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:items-center lg:gap-x-14">
          <div className="lg:order-1">
            <AllToolsLink className="-mt-1 py-1 sm:mb-3" />
            <h1 ref={heading} tabIndex={-1} className="text-[1.625rem] font-bold leading-snug outline-none sm:text-[2.5rem] lg:text-[3rem]">
              <span className="iw-nowrap">證件影本，</span>
              <span className="iw-nowrap">寫上用途再給</span>
            </h1>
            <p className="mt-0.5 text-base leading-[1.6] sm:mt-3 sm:text-xl">
              填三格就鋪滿用途，手指一劃就塗黑。
              <br />
              照片不會上傳，全程留在你的裝置上。
            </p>
          </div>
          <div className="mt-2 sm:mt-5 lg:order-2 lg:row-span-2 lg:mt-0">{hero}</div>
          <div className="mt-2 lg:order-3 lg:mt-8 lg:self-start">
            {error && <Alert text={error} className="mb-3" />}
            {env?.app && <InAppNote app={env.app} />}
            <div className="grid gap-2.5 sm:flex sm:flex-wrap">
              <label htmlFor="iw-file" className="iw-btn iw-yellow">
                <ImagePlus size={20} aria-hidden="true" />
                {busy === "open" ? "照片打開中…" : photo && !sample ? "換一張照片" : "選證件照片"}
              </label>
              {photo ? (
                <button type="button" className="iw-btn iw-ghost" onClick={() => go("text")}>
                  繼續弄剛才那張
                </button>
              ) : (
                <button type="button" className="iw-btn iw-ghost" disabled={!ready || busy !== null} onClick={() => open(() => openSvg(photoSvg()), true)}>
                  先拿假證件試試
                </button>
              )}
            </div>
            <p className="mt-2.5 text-[0.9375rem] leading-relaxed">
              {status}
            </p>
          </div>
        </div>
      )}

      {step !== "start" && (
        <div ref={top} className="iw-wrap scroll-mt-[4.5rem]">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <AllToolsLink className="-mt-1 py-1" />
            <span className="text-sm">{status}</span>
          </div>
          <Stepper step={step} hasResult={!!result} busy={busy !== null} onGo={(s) => (s === "done" ? finish() : s === "text" || checkWords() ? go(s) : undefined)} />
        </div>
      )}

      {editing && scene && (
        <div className="iw-wrap" inert={busy !== null}>
          <div className="iw-work mt-2">
            <div className="iw-stage">
              <PhotoBoard
                photo={photo}
                scene={scene}
                active={step === "cover"}
                tool={tool}
                brush={brush}
                selected={selected}
                boardRef={board}
                events={{ commit, select: setSelected, zoomed: setZoom }}
                onDelete={() => commit(marks.filter((m) => m.kind !== "box" || m.id !== selected), null)}
                onUndo={undo}
              />
              <div className="mt-1.5 flex flex-wrap justify-between gap-2">
                <button
                  type="button"
                  className="iw-tool hover:bg-white/15"
                  onClick={() => {
                    stale();
                    setTurn((t) => ((t + 1) % 4) as Turn);
                  }}
                >
                  <RotateCw size={18} aria-hidden="true" />
                  轉一下
                </button>
                <label htmlFor="iw-file" className="iw-tool hover:bg-white/15">
                  <ImagePlus size={18} aria-hidden="true" />
                  換照片
                </label>
              </div>
            </div>
            <div className="iw-panel rounded-2xl bg-white text-[#1B1B19]">
              {error && <Alert text={error} className="mb-3" />}
              {step === "text" ? (
                <TextPanel
                  words={words}
                  look={look}
                  missing={missing}
                  sample={sample}
                  shrunk={photo.shrunk ? `${photo.w}×${photo.h}` : ""}
                  headingRef={heading}
                  onWords={editWords}
                  onLook={(patch) => {
                    stale();
                    setLook((l) => ({ ...l, ...patch }));
                  }}
                  onNext={() => checkWords() && go("cover")}
                />
              ) : (
                <CoverPanel
                  tool={tool}
                  brush={brush}
                  zoom={zoom}
                  selected={selected !== null}
                  count={marks.length}
                  canUndo={past.length > 0}
                  baking={busy === "bake"}
                  headingRef={heading}
                  onTool={(t) => {
                    setTool(t);
                    setSelected(null);
                  }}
                  onBrush={setBrush}
                  onZoom={(f) => board.current?.zoom(f)}
                  onAddBox={() => {
                    setTool("box");
                    board.current?.addBox();
                  }}
                  onDelete={() => commit(marks.filter((m) => m.kind !== "box" || m.id !== selected), null)}
                  onUndo={undo}
                  onClear={() => commit([], null)}
                  onNext={finish}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {step === "done" && result && (
        <DoneView
          result={result}
          words={words}
          sample={sample}
          env={env!}
          error={error}
          opening={busy === "open"}
          headingRef={heading}
          onSaved={() => setSaved(true)}
          onBack={() => go("cover")}
          onClear={clearAll}
        />
      )}
    </section>
  );
}

function Alert({ text, className = "" }: { text: string; className?: string }) {
  return (
    <p role="alert" className={`rounded-xl bg-[#FFF0D6] px-4 py-2.5 text-base font-bold leading-relaxed text-[#6B2A12] ${className}`}>
      {text}
    </p>
  );
}

function InAppNote({ app }: { app: "line" | "other" }) {
  const box = "mb-2.5 rounded-xl bg-[#17407F] px-3.5 py-2 text-[0.9375rem] leading-normal";
  if (app === "line") {
    return (
      <p className={box}>
        在 LINE 裡面打開，有時存不了圖。{" "}
        <a href="?openExternalBrowser=1" className="inline-flex items-center gap-1 py-1 font-bold text-[#FFD66B] underline underline-offset-4">
          先換到瀏覽器再選照片
          <ExternalLink size={15} aria-hidden="true" />
        </a>
      </p>
    );
  }
  return <p className={box}>在 App 裡面打開，有時存不了圖。先按畫面角落的「⋯」，選用瀏覽器打開，再選照片。</p>;
}

function Stepper({ step, hasResult, busy, onGo }: { step: Step; hasResult: boolean; busy: boolean; onGo: (s: Step) => void }) {
  const now = STEPS.indexOf(step);
  return (
    <nav aria-label="步驟" className="iw-steps mt-1 flex items-center gap-1">
      <button type="button" className="iw-tool -ml-2 !px-2 hover:bg-white/15" aria-label="回上一步" disabled={busy} onClick={() => onGo(STEPS[now - 1])}>
        <ArrowLeft size={20} aria-hidden="true" />
      </button>
      <ol className="grid flex-1 grid-cols-3 gap-1.5">
        {(["text", "cover", "done"] as const).map((s, i) => {
          const here = s === step;
          const passed = STEPS.indexOf(s) < now || (s === "done" && hasResult);
          return (
            <li key={s}>
              <button
                type="button"
                disabled={busy}
                aria-current={here ? "step" : undefined}
                onClick={() => !here && onGo(s)}
                className={`flex min-h-11 w-full items-center justify-center gap-1 rounded-full px-1 text-[0.9375rem] font-bold leading-tight ${
                  here ? "bg-[#FFD66B] text-[#1B1B19]" : passed ? "bg-[#17407F]" : "bg-white/10"
                }`}
              >
                <span aria-hidden="true" className="iw-num">{i + 1}</span>
                {NAMES[s]}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
