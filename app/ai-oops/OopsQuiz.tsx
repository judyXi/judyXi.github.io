"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Copy, Download, RotateCcw, Send } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { TEMPLATE_LINK } from "../ai-brief/template-link";
import HandoverView, { Phrases, Tick } from "./Handover";
import { MascotHead } from "./Mascot";
import { ALL_OPTIONS, QUESTIONS, QUIZ_TITLE, QUIZ_URL, cardId, cardText, judge, type Option } from "./quiz";

type View = "ask" | "hand" | "result";

const TOTAL = QUESTIONS.length;
// 玩到一半離開、或從派工單按上一頁回來，結果還在；關掉分頁就清掉
const STORAGE_KEY = "ai-oops:v1";
const NAV_HEIGHT = 64;
const FILE_NAME = "我的AI員工翻車報告.png";

const btnDark =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#1B1B19] px-6 py-3 text-base font-bold text-white transition-colors hover:bg-[#9E4F39]";
const btnLight =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-[#1B1B19] bg-white px-5 py-2.5 text-base font-bold text-[#1B1B19] transition-colors hover:bg-[#A8E27A]";

function readSaved(): { picks: Option[]; view: View } | null {
  try {
    const d = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null");
    if (!Array.isArray(d?.picks)) return null;
    const picks = (d.picks as unknown[]).map((id, i) => QUESTIONS[i]?.options.find((o) => o.id === id));
    if (picks.length === 0 || picks.length > TOTAL || picks.some((p) => !p)) return null;
    const done = d.view === "result" && picks.length === TOTAL;
    return { picks: picks as Option[], view: done ? "result" : "hand" };
  } catch {
    return null;
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 有些 App 內建瀏覽器不給用，改走舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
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

export default function OopsQuiz() {
  const [picks, setPicks] = useState<Option[]>([]);
  const [view, setView] = useState<View>("ask");
  const [loaded, setLoaded] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const focusAt = useRef<HTMLElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    const saved = readSaved();
    /* eslint-disable react-hooks/set-state-in-effect -- 瀏覽器儲存只能在載入後讀 */
    if (saved) {
      setPicks(saved.picks);
      setView(saved.view);
    }
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (picks.length) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ picks: picks.map((p) => p.id), view }));
      else window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // 無痕模式等情況存不了，不影響玩
    }
  }, [picks, view, loaded]);

  // 換畫面後，把焦點和捲動位置帶到新的內容
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    focusAt.current?.focus({ preventScroll: true });
    const box = panel.current?.getBoundingClientRect();
    if (!box) return;
    if (view === "ask" && picks.length === 0) {
      window.scrollTo(0, 0);
    } else if (view === "hand") {
      // 小螢幕放不下時往下捲，讓「交代下一件」露出來，但你說的那句不能被選單蓋住
      const over = box.bottom + 10 - window.innerHeight;
      const room = (focusAt.current?.getBoundingClientRect().top ?? 0) - NAV_HEIGHT - 8;
      if (over > 0) window.scrollBy(0, Math.min(over, room));
    } else if (view === "result" || box.top < NAV_HEIGHT || box.bottom > window.innerHeight) {
      panel.current?.scrollIntoView({ block: "start" });
    }
  }, [picks, view]);

  // 最後一題的後果還在演的時候，先把結果卡抓下來
  const finished = picks.length === TOTAL;
  useEffect(() => {
    if (finished) new window.Image().src = cardSrc(picks);
  }, [finished, picks]);

  function choose(o: Option) {
    moved.current = true;
    setPicks([...picks, o]);
    setView("hand");
  }

  function next() {
    moved.current = true;
    setView(finished ? "result" : "ask");
  }

  function restart() {
    moved.current = true;
    setPicks([]);
    setView("ask");
  }

  if (view === "result") {
    return (
      <div ref={panel} className="scroll-mt-16">
        <ResultView picks={picks} onRestart={restart} headingRef={focusAt} />
      </div>
    );
  }

  const step = view === "ask" ? picks.length : picks.length - 1;
  const q = QUESTIONS[step];
  const picked = view === "hand" ? picks[step] : null;

  return (
    <section className="bg-[linear-gradient(165deg,#FF8F6B_0%,#FFB061_52%,#FFD35C_100%)] px-4 pb-10 pt-4 text-[#1B1B19] sm:pb-16 sm:pt-10">
      <div className="mx-auto max-w-[35rem]">
        <AllToolsLink className="-mt-2 py-1 sm:mb-3 sm:mt-0" />
        <h1 className="text-[1.5rem] font-bold leading-snug sm:text-center sm:text-[2.25rem]">{QUIZ_TITLE}</h1>
        <p className="mb-3.5 mt-0.5 text-[0.9375rem] leading-relaxed sm:mb-6 sm:mt-2 sm:text-center sm:text-lg">
          交代 5 件辦公室小事，看它交回什麼。約 1 分鐘。
        </p>

        <div
          ref={panel}
          className="scroll-mt-[4.5rem] rounded-[1.75rem] border-[3px] border-[#1B1B19] bg-[#FFFEF9] p-4 sm:p-7"
        >
          <div className="mb-2 flex items-center gap-3">
            <MascotHead mood={picked ? "proud" : "smile"} className="h-11 w-9 shrink-0" />
            <div
              className="flex flex-1 gap-1.5"
              role="progressbar"
              aria-label="進度"
              aria-valuemin={1}
              aria-valuemax={TOTAL}
              aria-valuenow={step + 1}
              aria-valuetext={`第 ${step + 1} 件，共 ${TOTAL} 件`}
            >
              {QUESTIONS.map((x, i) => (
                <span key={x.id} className={`h-2 flex-1 rounded-full ${i <= step ? "bg-[#1B1B19]" : "bg-[#DDD8CC]"}`} />
              ))}
            </div>
            <span className="text-[0.9375rem] font-bold tabular-nums" aria-hidden="true">
              {step + 1}/{TOTAL}
            </span>
          </div>

          <h2
            ref={picked ? undefined : (focusAt as React.RefObject<HTMLHeadingElement>)}
            tabIndex={-1}
            className="text-[1.125rem] font-bold leading-snug outline-none sm:text-[1.5rem]"
          >
            <Phrases text={q.scene} />
          </h2>

          {picked ? (
            <div
              key={picked.id}
              ref={focusAt as React.RefObject<HTMLDivElement>}
              tabIndex={-1}
              className="oo-play mt-2.5 outline-none"
            >
              <p className="flex justify-end">
                <span className="rounded-[1.1rem_1.1rem_.25rem_1.1rem] border-2 border-[#1B1B19] bg-[#A8E27A] px-4 py-1.5 text-[1.0625rem] font-bold leading-normal">
                  <span className="sr-only">你說：</span>
                  <Phrases text={picked.say} />
                </span>
              </p>
              <p className="relative mt-2.5 flex items-center gap-3">
                <span className="oo-typing" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="oo-step oo-step-1 rounded-[1.1rem_1.1rem_1.1rem_.25rem] border-2 border-[#1B1B19] bg-white px-4 py-1.5 text-[1.0625rem] font-bold leading-normal">
                  <span className="sr-only">AI 說：</span>
                  <Phrases text={picked.reply} /> <Tick />
                </span>
                <span className="oo-step oo-step-2 ml-auto shrink-0 text-[0.9375rem] font-bold text-[#5F6660]">打開一看</span>
              </p>
              <div className="oo-step oo-step-2 mt-2.5 text-[1rem]">
                <HandoverView data={picked.handover} />
              </div>
              <p className="oo-step oo-step-3 mt-3 text-center text-[1.125rem] font-bold leading-snug sm:text-[1.375rem]">
                <Phrases text={picked.punch} />
              </p>
              <p className="oo-step oo-step-3 mt-3 text-center">
                <button type="button" onClick={next} className={`${btnDark} w-full sm:w-auto sm:px-10`}>
                  {finished ? "看我是哪一型主管" : "交代下一件"}
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
              </p>
            </div>
          ) : (
            <div role="group" aria-labelledby="oops-ask">
              <p id="oops-ask" className="mb-2 mt-1 text-[0.9375rem] text-[#5F6660]">
                你會怎麼跟 AI 說？
              </p>
              <div className="grid gap-2.5 sm:gap-3">
                {q.options.map((o) => (
                  <button key={o.id} type="button" onClick={() => choose(o)} className="oo-say">
                    <Phrases text={o.say} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <p className="mt-4 text-center text-sm leading-relaxed">
          <Phrases text="情節改編自真的發生過的 AI 翻車，人物和公司都是虛構的。" />
        </p>
      </div>
    </section>
  );
}

function cardSrc(picks: Option[]) {
  return `/images/ai-oops/${cardId(judge(picks))}.png`;
}

function ResultView({
  picks,
  onRestart,
  headingRef,
}: {
  picks: Option[];
  onRestart: () => void;
  headingRef: React.RefObject<HTMLElement | null>;
}) {
  const outcome = useMemo(() => judge(picks), [picks]);
  const { result, line, count, also } = outcome;
  const src = cardSrc(picks);
  const file = useRef<File | null>(null);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);

  // iPhone 的分享選單要在按下去的當下就有檔案，所以先準備好
  useEffect(() => {
    let live = true;
    fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        if (live) file.current = new File([b], FILE_NAME, { type: "image/png" });
      })
      .catch(() => {
        // 拿不到就用一般下載和長按存圖
      });
    return () => {
      live = false;
    };
  }, [src]);

  function canShareFile() {
    return !!file.current && !!navigator.canShare?.({ files: [file.current] });
  }

  // 電腦和 Android 直接下載；iPhone 下載會跑進「檔案」App，改開分享選單，選「儲存影像」才會進相簿
  async function save(e: React.MouseEvent) {
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!ios || !canShareFile()) return;
    e.preventDefault();
    try {
      await navigator.share({ files: [file.current!] });
    } catch {
      // 使用者關掉選單，不用處理
    }
  }

  async function send() {
    const text = `我是「${result.name}」型主管。${QUIZ_TITLE} ${QUIZ_URL}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(canShareFile() ? { files: [file.current!], text } : { text });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    setNote((await copyText(text)) ? "測驗網址複製好了，貼給同事就行。" : `複製不了，請手動複製：${QUIZ_URL}`);
  }

  async function copyLine() {
    setCopied(await copyText(line));
  }

  return (
    <section className="px-4 pb-14 pt-5 text-[#1B1B19] sm:px-8 sm:pt-10 lg:pb-20">
      <div className="mx-auto max-w-[35rem] lg:max-w-5xl">
        <AllToolsLink className="-mt-2 mb-2 py-1 text-link sm:mt-0 sm:mb-4" />
      </div>
      <div className="mx-auto grid max-w-[35rem] gap-8 lg:max-w-5xl lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-14">
        <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <h1
            ref={headingRef as React.RefObject<HTMLHeadingElement>}
            tabIndex={-1}
            className="sr-only"
          >
            你是「{result.name}」型主管
          </h1>
          <Image
            src={src}
            alt={cardText(outcome)}
            width={1080}
            height={1440}
            priority
            className="h-auto w-full rounded-2xl shadow-soft-lg"
          />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <a href={src} download={FILE_NAME} onClick={save} className={btnDark}>
              <Download size={18} aria-hidden="true" />
              存圖片
            </a>
            <button type="button" onClick={send} className={btnLight}>
              <Send size={17} aria-hidden="true" />
              傳給同事
            </button>
          </div>
          <p className="mt-2.5 text-center text-[0.9375rem] leading-relaxed text-muted" aria-live="polite">
            {note || "手機也可以長按圖片儲存。存好記得打開看一眼。"}
          </p>
        </div>

        <div className="min-w-0">
          <p className="mb-3 hidden text-[2rem] font-bold leading-snug lg:block" aria-hidden="true">
            你是「{result.name}」型主管
          </p>
          <p className="text-[1.125rem] font-bold leading-relaxed">
            {result.id === "all" ? "5 件事，四種少說的話都遇到了。" : `5 件事裡，有 ${count} 件少了同一種話。`}
          </p>
          <p className="mt-1.5 text-[1.0625rem] leading-[1.85] text-pretty">{result.why}</p>

          <div className="mt-5 rounded-2xl bg-[#2D3A31] p-5 text-white">
            <p className="text-[0.9375rem] font-bold text-[#FFD35C]">下次交代時，多貼這一句</p>
            <p className="mt-1 text-[1.25rem] font-bold leading-normal">
              <Phrases text={line} />
            </p>
            <button
              type="button"
              onClick={copyLine}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/50 px-5 py-2 text-base font-medium text-white transition-colors hover:bg-white hover:text-[#1B1B19]"
            >
              {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
              <span aria-live="polite">{copied ? "複製好了" : "複製這句"}</span>
            </button>
          </div>
          {also && (
            <p className="mt-3 text-base leading-relaxed text-pretty text-text">
              另外有 {count} 件是「{also.name}」型，那種就補這句：{also.line}
            </p>
          )}

          <div className="mt-8 rounded-2xl border-2 border-[#1B1B19] bg-white p-5">
            <h2 className="text-[1.1875rem] font-bold leading-snug">下一件事，直接用派工單交代</h2>
            <p className="mt-1.5 text-base leading-[1.8] text-pretty">{result.brief}</p>
            <Link href="/ai-brief" className={`${btnDark} mt-4 w-full sm:w-auto`}>
              免費填一張派工單
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4 rounded-2xl border border-[#8C9A84]/40 bg-[#FFFEF9] p-5">
            <h2 className="text-[1.0625rem] font-bold leading-snug">題目背後，是 10 次真的翻車</h2>
            <p className="mt-1.5 text-base leading-[1.8] text-pretty">
              都收在《AI 員工交辦範本》裡：每次發生什麼、為什麼、怎麼預防，再附一句能直接貼給 AI 的規則。
            </p>
            <a
              href={TEMPLATE_LINK.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 items-center gap-2 text-base font-bold text-link underline underline-offset-4"
            >
              到 Portaly 看範本
              <ArrowRight size={16} aria-hidden="true" />
              <span className="sr-only">（開新分頁）</span>
            </a>
            <p className="text-[0.9375rem] text-muted">
              {TEMPLATE_LINK.price}・{TEMPLATE_LINK.format}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" onClick={onRestart} className={btnLight}>
              <RotateCcw size={17} aria-hidden="true" />
              換個說法再玩一次
            </button>
            <span className="text-[0.9375rem] text-muted">還有 {ALL_OPTIONS.length - TOTAL} 種翻法沒看到</span>
          </div>
        </div>
      </div>
    </section>
  );
}
