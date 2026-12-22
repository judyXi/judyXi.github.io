"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Download, FileText, Printer, Send } from "lucide-react";
import { coatArt, photoArt } from "./art";
import { download, shareFiles, type Env } from "./device";
import { drawA4, drawBrag, drawPhone, freeCanvas, signFontReady, toBlob } from "./draw";
import { Tabs } from "./Fill";
import { makePdf, type Page } from "./pdf";
import {
  MAX_DAYS, bragLeak, bragOf, cardOf, catName, daysOf, emptyOf, fileName, leakInName, lockCodeSpots, todosOf, warnsOf,
  type BragData, type CardData, type Leak, type Sheet, type Spot,
} from "./sheet";

export type Kind = "phone" | "a4" | "brag";
const KINDS: [Kind, string][] = [["phone", "手機圖"], ["a4", "A4 列印"], ["brag", "曬個性"]];

type Made = { file: File; url: string; w: number; h: number; small: boolean };
type Job = { key: string; make: () => Promise<Made> };

const LEAKS: Record<Leak, string> = {
  contact: "名字或個性警告裡有電話、信箱這類東西，先拿掉再曬。",
  address: "名字或個性警告裡好像有住址，先拿掉再曬。",
  lock: "名字或個性警告裡好像寫了怎麼開你家的門，先拿掉再曬。",
};

/** 兩次重畫之間讓畫面先更新，手機才不會整個卡住 */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

async function artFor(d: CardData | BragData, urls: Record<string, string>) {
  if (!d.photoId) return coatArt(d.coat);
  const url = urls[d.photoId];
  // 寧可說做不出來，也不能拿插圖頂替
  if (!url) throw new Error("photo missing");
  return photoArt(url);
}

async function finish(cv: HTMLCanvasElement, name: string, type: "image/png" | "image/jpeg", small = false): Promise<Made> {
  const { width: w, height: h } = cv;
  try {
    const blob = await toBlob(cv, type, type === "image/jpeg" ? 0.92 : undefined);
    const file = new File([blob], name, { type });
    return { file, url: URL.createObjectURL(file), w, h, small };
  } finally {
    freeCanvas(cv);
  }
}

function jobFor(kind: Kind, sheet: Sheet, id: string, urls: Record<string, string>): Job | null {
  const cat = sheet.cats.find((c) => c.id === id);
  const card = cardOf(sheet, id);
  if (!cat || !card) return null;
  if (kind === "brag") {
    const d = bragOf(cat);
    return {
      key: `brag:${JSON.stringify(d)}:${card.no}/${card.of}`,
      make: async () => finish(drawBrag(d, await artFor(d, urls)), fileName(card, "個性警告", "png"), "image/png"),
    };
  }
  if (kind === "phone") {
    return { key: `phone:${JSON.stringify(card)}`, make: async () => finish(drawPhone(card, await artFor(card, urls)), fileName(card, "交接單", "png"), "image/png") };
  }
  return {
    key: `a4:${JSON.stringify(card)}`,
    make: async () => {
      const art = await artFor(card, urls);
      const name = fileName(card, "交接單A4", "jpg");
      // 300dpi 放不下就退到 200dpi，再不行 150dpi，印出來都還看得清楚
      for (const k of [2, 4 / 3, 1]) {
        try {
          const { canvas, small } = drawA4(card, art, k);
          return await finish(canvas, name, "image/jpeg", small);
        } catch (e) {
          if (k === 1) throw e;
        }
      }
      throw new Error("unreachable");
    },
  };
}

/**
 * 需要的圖一張一張畫。成品用「內容」當鑰匙，不是用名字或順序：
 * 換了照片、刪了貓、同名的貓，鑰匙都不一樣，不可能拿到別隻或舊的那張。
 */
function useMade(jobs: Job[]) {
  const store = useRef(new Map<string, Made>());
  const gone = useRef(false);
  const [, tick] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const want = jobs.map((j) => j.key).join("\n");
  const list = useRef(jobs);
  useEffect(() => { list.current = jobs; });
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true;
    (async () => {
      await signFontReady();
      for (const job of list.current) {
        if (!live) return;
        if (store.current.has(job.key)) continue;
        await breathe();
        try {
          const made = await job.make();
          // 換頁了，或前一輪已經畫好同一張，這張就不要了
          if (gone.current || store.current.has(job.key)) URL.revokeObjectURL(made.url);
          else store.current.set(job.key, made);
        } catch {
          if (live) setFailed((f) => new Set(f).add(job.key));
        }
        if (live) tick((n) => n + 1);
      }
    })();
    return () => { live = false; };
  }, [want, again]);
  useEffect(() => {
    const all = store.current;
    gone.current = false;
    return () => { gone.current = true; for (const m of all.values()) URL.revokeObjectURL(m.url); all.clear(); };
  }, []);
  return {
    get: (j: Job | null) => (j ? (store.current.get(j.key) ?? null) : null),
    failed: (j: Job | null) => !!j && failed.has(j.key),
    retry: () => { setFailed(new Set()); setAgain((n) => n + 1); },
  };
}

export type DoneProps = {
  sheet: Sheet;
  urls: Record<string, string>;
  env: Env;
  tab: string;
  kind: Kind;
  onTab: (id: string) => void;
  onKind: (k: Kind) => void;
  onBack: () => void;
  onFix: (cat: string | null, field: string) => void;
};

export default function Done({ sheet, urls, env, tab, kind, onTab, onKind, onBack, onFix }: DoneProps) {
  const cat = sheet.cats.find((c) => c.id === tab) ?? sheet.cats[0];
  const n = sheet.cats.length;
  const [okCodes, setOkCodes] = useState("");
  const [note, setNote] = useState<{ key: string; text: string } | null>(null);
  const [got, setGot] = useState<ReadonlySet<string>>(new Set());

  const todos = useMemo(() => todosOf(sheet), [sheet]);
  const empty = useMemo(() => emptyOf(sheet), [sheet]);
  const main = empty?.all ? "cs-btn-line" : "cs-btn-main"; // 還是空的時候，最顯眼的按鈕留給「去寫名字」
  const spots = useMemo(() => lockCodeSpots(sheet), [sheet]);
  const spotKey = spots.length ? JSON.stringify([sheet.home, sheet.cats.map((c) => [c.look, c.care, c.hide, c.meals, c.warns, c.name])]) : "";
  const held = spots.length > 0 && okCodes !== spotKey;

  const leak = bragLeak(cat, sheet.home);
  const noWarn = warnsOf(cat).length === 0;
  const days = daysOf(sheet.home);
  const jobs = useMemo(() => {
    if (held) return [];
    if (kind === "a4") return [cat, ...sheet.cats.filter((c) => c.id !== cat.id)].map((c) => jobFor("a4", sheet, c.id, urls)).filter((j) => j !== null);
    if (kind === "phone") {
      // 要一次傳全部，所以都先畫好，正在看的那張先畫
      return [cat, ...sheet.cats.filter((c) => c.id !== cat.id)].map((c) => jobFor("phone", sheet, c.id, urls)).filter((j) => j !== null);
    }
    if (leak || noWarn) return [];
    const j = jobFor("brag", sheet, cat.id, urls);
    return j ? [j] : [];
  }, [held, kind, cat, sheet, urls, leak, noWarn]);
  const { get, failed, retry } = useMade(jobs);
  const mine = jobs[0] ?? null;
  const made = get(mine);
  const inOrder = sheet.cats.map((c) => jobs.find((j) => j.key === jobFor(kind, sheet, c.id, urls)?.key) ?? null);
  const all = kind === "brag" || held ? [] : inOrder.map(get).filter((m) => m !== null);
  const ready = all.length === n;
  const broken = failed(mine) || (kind !== "brag" && inOrder.some((j) => failed(j)));
  const says = note && mine && note.key === mine.key + kind ? note.text : "";
  const say = (text: string) => mine && setNote({ key: mine.key + kind, text });

  const viaShare = env.share && (env.ios || env.app !== null);
  const who = catName(cat) || "這隻貓";

  // 填的東西換了瀏覽器就看不到，所以不能叫人換瀏覽器再來一次
  const NO_PDF = `這裡存不了 PDF。長按這頁的 A4 圖存起來，一樣可以拿去印。${n > 1 ? "每隻貓都要各存一張。" : ""}`;
  async function give(files: File[], keys: string[], what: "圖" | "PDF") {
    if (viaShare) {
      const end = await shareFiles(files);
      if (end === "shared") {
        setGot((g) => new Set([...g, ...keys]));
        say("好了。去看一眼，圖打得開再出門。");
      } else if (end === "failed") say(what === "圖" ? "分享選單打不開。長按這頁的那張圖存起來，或直接截圖。" : NO_PDF);
      return;
    }
    if (env.app) {
      say(what === "圖" ? "App 裡面存不了圖的話，長按這頁的那張圖，或直接截圖。" : NO_PDF);
      if (what === "圖") return;
    }
    for (const f of files) download(f, f.name);
    setGot((g) => new Set([...g, ...keys]));
    if (!env.app) say(files.length > 1 ? `開始存 ${files.length} 張。瀏覽器問能不能下載多個檔案，選允許。` : "開始存了，去下載或相簿看一眼。");
  }

  async function send(files: File[], keys: string[]) {
    const end = await shareFiles(files);
    if (end === "shared") {
      setGot((g) => new Set([...g, ...keys]));
      say("傳出去了。");
    } else if (end === "failed") say("分享選單打不開。先存下來，再到 LINE 裡傳。");
  }

  const keyOf = (id: string) => jobFor("phone", sheet, id, urls)?.key ?? "";

  async function savePdf() {
    const pages: Page[] = [];
    for (const m of all) pages.push({ jpeg: new Uint8Array(await m.file.arrayBuffer()), w: m.w, h: m.h });
    await give([new File([makePdf(pages)], "貓保母交接單.pdf", { type: "application/pdf" })], [], "PDF");
  }

  async function print() {
    const imgs = [...document.querySelectorAll<HTMLImageElement>(".cs-page img")];
    await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
    window.print();
  }

  if (held) return <Hold spots={spots} sheet={sheet} onFix={onFix} onBack={onBack} onOk={() => setOkCodes(spotKey)} />;

  const alt = kind === "brag" ? `${who}的個性警告` : `${who}的交接單`;
  return (
    <div className="cs-done">
      <div className="cs-donehead">
        <button type="button" className="cs-text" onClick={onBack}>
          <ArrowLeft size={18} aria-hidden="true" />
          回去改
        </button>
        <h1 tabIndex={-1} className="cs-h1">{empty ? empty.title : `好了，${n > 1 ? `${n} 隻貓各一張` : `${who}的單子`}`}</h1>
      </div>

      {empty && (
        <div className="cs-first">
          <p>{empty.body}</p>
          <button type="button" className="cs-btn cs-btn-main" onClick={() => onFix(empty.cat, "name")}>{empty.button}</button>
        </div>
      )}

      {todos.length > 0 && !empty?.nothing && (
        <div className="cs-todos">
          <p>還空著的、要再看一眼的，點了就能改：</p>
          <ul>
            {todos.map((t) => (
              <li key={`${t.cat}${t.field}${t.label}`}>
                <button type="button" data-must={t.must || undefined} onClick={() => onFix(t.cat, t.field)}>{t.label}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {n > 1 && <Tabs sheet={sheet} tab={cat.id} urls={urls} onTab={onTab} />}

      <div className="cs-kindrow" role="group" aria-label="要哪一種">
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={k === kind} onClick={() => onKind(k)}>{label}</button>
        ))}
      </div>

      <div className="cs-out" data-kind={kind} id="cs-panel">
        <div className="cs-acts">
          {kind === "phone" && (
            <>
              {env.share && (env.touch || env.app) && (
                <button type="button" className={`cs-btn ${main}`} disabled={!ready} onClick={() => send(all.map((m) => m.file), sheet.cats.map((c) => keyOf(c.id)))}>
                  <Send size={18} aria-hidden="true" />
                  {n > 1 ? `傳給保母（${n} 張一起）` : "傳給保母"}
                </button>
              )}
              <button type="button" className={`cs-btn ${env.share && (env.touch || env.app) ? "cs-btn-line" : main}`} disabled={!made} onClick={() => made && mine && give([made.file], [mine.key], "圖")}>
                <Download size={18} aria-hidden="true" />
                存{n > 1 ? `${who}這張` : "這張圖"}
              </button>
              {n > 1 && !viaShare && !env.app && (
                <button type="button" className="cs-btn cs-btn-line" disabled={!ready} onClick={() => give(all.map((m) => m.file), sheet.cats.map((c) => keyOf(c.id)), "圖")}>
                  <Download size={18} aria-hidden="true" />
                  {n} 張都存
                </button>
              )}
              {n > 1 && got.size > 0 && (
                <p className="cs-hint">
                  {sheet.cats.every((c) => got.has(keyOf(c.id))) ? `${n} 隻都存過了。` : `還沒存：${sheet.cats.filter((c) => !got.has(keyOf(c.id))).map((c) => catName(c) || "沒名字的那隻").join("、")}`}
                </p>
              )}
            </>
          )}
          {kind === "a4" && (
            <>
              {!env.app && (
                <button type="button" className={`cs-btn ${main}`} disabled={!ready} onClick={print}>
                  <Printer size={18} aria-hidden="true" />
                  列印{n > 1 ? ` ${n} 頁` : ""}
                </button>
              )}
              <button type="button" className={`cs-btn ${env.app ? main : "cs-btn-line"}`} disabled={!ready} onClick={savePdf}>
                <FileText size={18} aria-hidden="true" />
                存 PDF{n > 1 ? `（${n} 頁）` : ""}
              </button>
              <p className="cs-hint">一隻一頁，貼冰箱上，餵過就打勾。家裡沒有印表機，就存 PDF 去超商印。</p>
              {days > MAX_DAYS && <p className="cs-hint">這次要 {days} 天，一頁排不下，打勾的格子先留空。多印幾張，日期用筆寫。</p>}
              {made?.small && <p className="cs-alert">{who}這頁字很多，印出來會很小。刪短一點，保母比較看得下去。</p>}
            </>
          )}
          {kind === "brag" && (
            leak ? (
              <div className="cs-alert" role="alert">
                <p>{LEAKS[leak]}</p>
                <button type="button" className="cs-btn cs-btn-line" onClick={() => onFix(cat.id, leakInName(cat, sheet.home) ? "name" : "warns")}>去改</button>
              </div>
            ) : noWarn ? (
              <div className="cs-empty">
                <p>{who}還沒有個性警告。</p>
                <button type="button" className="cs-btn cs-btn-main" onClick={() => onFix(cat.id, "warns")}>去寫一條</button>
              </div>
            ) : (
              <>
                {env.share && (env.touch || env.app) && (
                  <button type="button" className="cs-btn cs-btn-main" disabled={!made} onClick={() => made && send([made.file], [])}>
                    <Send size={18} aria-hidden="true" />
                    拿去曬
                  </button>
                )}
                <button type="button" className={`cs-btn ${env.share && (env.touch || env.app) ? "cs-btn-line" : "cs-btn-main"}`} disabled={!made} onClick={() => made && give([made.file], [], "圖")}>
                  <Download size={18} aria-hidden="true" />
                  存這張圖
                </button>
                <p className="cs-hint">這張只有照片、名字和個性警告，沒有電話和交接內容。照片裡有拍到門牌、車牌或電話的話，換一張。</p>
              </>
            )
          )}
          {says && <p className="cs-say" role="status">{says}</p>}
          {broken && (
            <div className="cs-alert" role="alert">
              <p>這台裝置畫不出來，可能是記憶體不夠，或照片讀不到。關掉幾個分頁再試一次。</p>
              <button type="button" className="cs-btn cs-btn-line" onClick={retry}>再畫一次</button>
            </div>
          )}
        </div>
        {!(kind === "brag" && (leak || noWarn)) && (
          <div className="cs-frame" aria-busy={!made && !broken}>
            {made ? <Shot key={made.url} made={made} alt={alt} inApp={env.app !== null} /> : !broken && <p role="status">正在排版…</p>}
          </div>
        )}
      </div>

      <PrintPages urls={kind === "a4" && ready ? all.map((m) => m.url) : []} />
    </div>
  );
}

/** App 內建瀏覽器長按存圖時，常常不認 blob 網址，所以改成把圖直接放進網頁裡 */
function Shot({ made, alt, inApp }: { made: Made; alt: string; inApp: boolean }) {
  const [data, setData] = useState("");
  useEffect(() => {
    if (!inApp) return;
    const r = new FileReader();
    r.onload = () => setData(String(r.result));
    r.readAsDataURL(made.file);
    return () => r.abort();
  }, [made, inApp]);
  // eslint-disable-next-line @next/next/no-img-element -- 剛畫好的檔案本身，不能再經過別的處理
  return <img src={data || made.url} alt={alt} width={made.w} height={made.h} />;
}

/** 只給印表機看的頁面。直接放在 body 底下，印的時候其他東西全部藏起來 */
function PrintPages({ urls }: { urls: string[] }) {
  const [on, setOn] = useState(false);
  useLayoutEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- body 要等到在瀏覽器裡才有 */
    setOn(true);
  }, []);
  if (!on) return null;
  return createPortal(
    <div className="cs-print" aria-hidden="true">
      {urls.length ? (
        urls.map((u) => (
          <div key={u} className="cs-page">
            {/* eslint-disable-next-line @next/next/no-img-element -- 列印用的整頁圖 */}
            <img src={u} alt="" />
          </div>
        ))
      ) : (
        <p>要印交接單，先切到「A4 列印」，等圖出來再印。</p>
      )}
    </div>,
    document.body,
  );
}

/** 有一格像是寫了怎麼開門，先停下來問 */
function Hold({ spots, sheet, onFix, onBack, onOk }: { spots: Spot[]; sheet: Sheet; onFix: DoneProps["onFix"]; onBack: () => void; onOk: () => void }) {
  return (
    <div className="cs-done cs-hold">
      <h1 tabIndex={-1} className="cs-h1">等一下，這裡好像寫了怎麼開你家的門</h1>
      <p>圖傳出去就收不回來。密碼、鑰匙放哪，當面講或打電話講。</p>
      <ul>
        {spots.map((s) => {
          const c = sheet.cats.find((x) => x.id === s.cat);
          return (
            <li key={`${s.cat}${s.field}`}>
              <button type="button" className="cs-btn cs-btn-main" onClick={() => onFix(s.cat, s.field)}>
                去改{c ? `${catName(c) || "這隻貓"}的` : ""}「{s.label}」
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="cs-text" onClick={onOk}>不是，照樣做圖</button>
      <button type="button" className="cs-text" onClick={onBack}>回去看看</button>
    </div>
  );
}
