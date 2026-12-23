"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { dropArt, warmUp } from "./art";
import { readEnv, type Env } from "./device";
import Done, { type Kind } from "./Done";
import Fill, { HOME_TAB, LockIcon } from "./Fill";
import { readPhoto, PhotoError } from "./photo";
import {
  FULL_CROP, MAX_CATS, STORAGE_KEY, TITLE, catName, isBlank, newCat, newId, newSheet, parseSheet, twin,
  type Cat, type Home, type Sheet,
} from "./sheet";
import { getPhoto, loadText, putPhoto, saveSheet, sweepPhotos, wipeAll } from "./store";

type View = "start" | "fill" | "done";
const viewOf = (hash: string): View => (hash === "#fill" ? "fill" : hash === "#done" ? "done" : "start");
/** 網址只放「在哪一步」，填的東西一個字都不會進去 */
const urlOf = (v: View) => `${window.location.pathname}${window.location.search}${v === "start" ? "" : `#${v}`}`;

export default function CatSitter({ after }: { after: React.ReactNode }) {
  const [view, setView] = useState<View>("start");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [tab, setTab] = useState("");
  const [kind, setKind] = useState<Kind>("phone");
  const [env, setEnv] = useState<Env>({ app: null, ios: false, touch: false, share: false });
  const [saved, setSaved] = useState(true);
  const [reading, setReading] = useState<ReadonlySet<string>>(new Set());
  const [photoError, setPhotoError] = useState<{ cat: string; text: string } | null>(null);

  const now = useRef<Sheet | null>(null);
  const wrote = useRef<string | null>(null); // 這個分頁最後存進去的內容
  const held = useRef<Record<string, string>>({}); // 照片編號 → 這次打開的網址
  const turn = useRef<Record<string, number>>({}); // 每隻貓選到第幾次照片，舊的讀完也不採用
  const goingBack = useRef(0);
  const moved = useRef(false);
  const target = useRef<string | null>(null); // 換頁後要把畫面帶到哪一格
  const root = useRef<HTMLDivElement>(null);

  const keep = useCallback((id: string, blob: Blob) => {
    held.current[id] = URL.createObjectURL(blob);
    setUrls({ ...held.current });
  }, []);

  /** 把存著的照片讀回來。讀不到的，那隻貓就當作還沒放照片，不能顯示成別的 */
  const revive = useCallback(async (s: Sheet) => {
    const lost = new Set<string>();
    await Promise.all(s.cats.map(async (c) => {
      if (!c.photoId || held.current[c.photoId]) return;
      const blob = await getPhoto(c.photoId);
      if (blob) keep(c.photoId, blob);
      else lost.add(c.photoId);
    }));
    if (!lost.size) return;
    setSheet((x) => x && { ...x, cats: x.cats.map((c) => (c.photoId && lost.has(c.photoId) && !held.current[c.photoId] ? { ...c, photoId: null, crop: FULL_CROP } : c)) });
    const cat = s.cats.find((c) => c.photoId && lost.has(c.photoId));
    if (cat) setPhotoError({ cat: cat.id, text: "這張照片沒有留在瀏覽器裡，要請你再選一次。" });
  }, [keep]);

  /** 手上的東西全部放掉，回到一張空白的 */
  const forget = useCallback(() => {
    for (const k of Object.keys(turn.current)) turn.current[k]++;
    for (const [k, u] of Object.entries(held.current)) {
      URL.revokeObjectURL(u);
      dropArt(u);
      delete held.current[k];
    }
    wrote.current = null;
    const s = newSheet();
    setUrls({});
    setPhotoError(null);
    setReading(new Set());
    setSheet(s);
    setTab(s.cats[0].id);
  }, []);

  // ─── 打開、上一頁 ──────────────────────────────────
  useEffect(() => {
    const text = loadText();
    const old = parseSheet(text);
    const first = old ?? newSheet();
    wrote.current = old ? text : null;
    // 瀏覽器裡存的東西只能在載入後讀
    setSheet(first);
    setTab(first.cats[0].id);
    setEnv(readEnv());
    const want = viewOf(window.location.hash);
    // 還沒填過就直接打開成品那頁，帶他去填
    setView(want === "done" && isBlank(first) ? "fill" : want);
    void revive(first);
    void warmUp();
    void sweepPhotos(new Set(first.cats.map((c) => c.photoId ?? "")));

    const back = () => {
      goingBack.current = 0;
      const v = viewOf(window.location.hash);
      moved.current = true;
      setView(v === "done" && now.current && isBlank(now.current) ? "fill" : v);
    };
    /** 同時開兩個分頁：另一頁改了，這頁跟上，才不會等一下拿舊的蓋掉新的 */
    const follow = () => {
      if (document.visibilityState === "hidden") return;
      const t = loadText();
      if (!t || t === wrote.current) return;
      const other = parseSheet(t);
      if (!other) return;
      wrote.current = t;
      setSheet(other);
      setTab((x) => (x === HOME_TAB || other.cats.some((c) => c.id === x) ? x : other.cats[0].id));
      void revive(other);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      if (e.newValue !== null) return follow();
      // 另一頁按了「全部清掉」：這頁也要清，不然打一個字就把電話和照片又存回去
      if (now.current && !isBlank(now.current)) forget();
    };
    window.addEventListener("popstate", back);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", follow);
    const mine = held.current;
    return () => {
      window.removeEventListener("popstate", back);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", follow);
      for (const u of Object.values(mine)) URL.revokeObjectURL(u);
    };
  }, [revive, forget]);

  useEffect(() => {
    now.current = sheet;
    if (!sheet) return;
    if (isBlank(sheet) && wrote.current === null) return; // 只是打開看看，不用留東西在裝置上
    const t = saveSheet(sheet);
    if (t !== null) wrote.current = t;
    setSaved(t !== null); // 存完才知道有沒有存成功
  }, [sheet]);

  // 這個瀏覽器存不了東西時，離開就全沒了，先問一聲
  const risky = !saved && !!sheet && !isBlank(sheet);
  useEffect(() => {
    if (!risky) return;
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [risky]);

  // 列印樣式只在這頁開著時生效
  useEffect(() => {
    document.documentElement.classList.add("cs-on");
    return () => document.documentElement.classList.remove("cs-on");
  }, []);

  // 這頁請瀏覽器擋住了對外連線（見 page.tsx）。站內換頁時限制會跟著走，害別頁的圖出不來，所以離開一律整頁重新載入。
  useEffect(() => {
    const here = window.location.pathname;
    const leave = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.button || a.target === "_blank" || a.hasAttribute("download") || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (a.origin !== window.location.origin || a.pathname === here || !navigator.onLine) return;
      if (!document.querySelector('meta[http-equiv="Content-Security-Policy"]')) return;
      e.preventDefault();
      e.stopPropagation();
      window.location.assign(a.href);
    };
    document.addEventListener("click", leave, true);
    return () => document.removeEventListener("click", leave, true);
  }, []);

  function go(to: View) {
    if (to === view) return;
    if (performance.now() < goingBack.current) return; // 正在退，連點不要退兩次
    moved.current = true;
    const from = (window.history.state as { csFrom?: View } | null)?.csFrom;
    if (from === to && viewOf(window.location.hash) === view) {
      // 上一頁就是要去的地方：真的退回去，按上一頁才不會在兩頁之間繞圈
      goingBack.current = performance.now() + 800;
      setView(to);
      window.history.back();
      return;
    }
    try {
      window.history.pushState({ csFrom: view }, "", urlOf(to));
    } catch {
      // 按太快時有的瀏覽器會拒絕改網址，畫面照樣換
    }
    setView(to);
  }

  // 連點時第一下畫面就跳走了，第二下會按到剛好移過來的東西：放照片（跳出選照片）、再一餐（多一餐）。
  // 最危險的是「回去改」：第二下會按到第一隻貓，接著就改錯隻。所以畫面一跳，同一個位置緊接著的第二下不算。
  const down = useRef({ x: 0, y: 0, at: -1e6 });
  useEffect(() => {
    const see = (e: PointerEvent) => { down.current = { x: e.clientX, y: e.clientY, at: e.timeStamp }; };
    window.addEventListener("pointerdown", see, true);
    return () => window.removeEventListener("pointerdown", see, true);
  }, []);
  function skipSecondTap() {
    const { x, y, at } = down.current;
    const now = performance.now();
    if (now - at > 3000) return;
    // 手機慢的時候，畫面還沒換就急著按了第二下，也要算進來
    const until = Math.max(at + 500, now + 350);
    const far = (e: MouseEvent) => Math.abs(e.clientX - x) > 24 || Math.abs(e.clientY - y) > 24;
    const eat = (e: MouseEvent) => {
      if (!e.detail || e.timeStamp > until || far(e)) return; // detail 是 0 代表用鍵盤按的
      e.preventDefault();
      e.stopPropagation();
    };
    // 中間按過別的地方，或打過字，就不是連點了
    const elsewhere = (e: PointerEvent) => { if (far(e)) stop(); };
    const stop = () => {
      window.removeEventListener("click", eat, true);
      window.removeEventListener("pointerdown", elsewhere, true);
      window.removeEventListener("input", stop, true);
    };
    window.addEventListener("click", eat, true);
    window.addEventListener("pointerdown", elsewhere, true);
    window.addEventListener("input", stop, true);
    setTimeout(stop, 1500);
  }

  // 換頁後把畫面帶到開頭，或帶到指定的那一格
  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    skipSecondTap();
    const want = target.current;
    target.current = null;
    if (want) {
      const el = document.getElementById(want) ?? root.current?.querySelector<HTMLElement>(`[aria-labelledby="${want}"]`);
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "instant" });
        const f = el.matches("input,textarea,button") ? el : el.querySelector<HTMLElement>("input,textarea,button");
        f?.focus({ preventScroll: true });
        return;
      }
    }
    if (view === "start") window.scrollTo({ top: 0, behavior: "instant" });
    else root.current?.scrollIntoView({ block: "start", behavior: "instant" });
    root.current?.querySelector<HTMLElement>(view === "fill" ? '[role="tab"][aria-selected="true"]' : "h1")?.focus({ preventScroll: true });
  }, [view, tab]);

  // ─── 改內容 ────────────────────────────────────────
  const onCat = useCallback((id: string, change: (c: Cat) => Cat) => {
    setSheet((s) => s && { ...s, cats: s.cats.map((c) => (c.id === id ? change(c) : c)) });
  }, []);
  const onHome = useCallback((change: Partial<Home>) => setSheet((s) => s && { ...s, home: { ...s.home, ...change } }), []);

  async function onPhoto(id: string, file: File) {
    const mine = (turn.current[id] = (turn.current[id] ?? 0) + 1);
    const latest = () => turn.current[id] === mine;
    setPhotoError(null);
    setReading((r) => new Set(r).add(id));
    try {
      const blob = await readPhoto(file);
      // 讀的時候又選了別張，或這隻已經刪掉：這張不要了
      if (!latest() || !now.current?.cats.some((c) => c.id === id)) return;
      const photoId = newId();
      keep(photoId, blob);
      onCat(id, (c) => ({ ...c, photoId, crop: FULL_CROP }));
      if (!(await putPhoto(photoId, blob)) && latest()) setPhotoError({ cat: id, text: "照片可以用，但這個瀏覽器不讓網頁留著。先別重新整理，做完圖再離開。" });
    } catch (e) {
      if (latest()) setPhotoError({ cat: id, text: e instanceof PhotoError ? e.message : "這張打不開，換一張試試。" });
    } finally {
      if (latest()) setReading((r) => { const n = new Set(r); n.delete(id); return n; });
    }
  }

  const adding = useRef(-1000);
  function pickTab(t: string) {
    if (t === tab) return;
    setTab(t);
    if (view === "fill") moved.current = true;
  }
  function onAdd() {
    if (!sheet || sheet.cats.length >= MAX_CATS) return;
    if (performance.now() - adding.current < 500) return; // 連點只加一隻
    adding.current = performance.now();
    const c = newCat(sheet.cats);
    setSheet({ ...sheet, cats: [...sheet.cats, c] });
    target.current = "cs-name";
    moved.current = true;
    setTab(c.id);
  }
  function onRemove(id: string) {
    if (!sheet || sheet.cats.length < 2) return;
    const i = sheet.cats.findIndex((c) => c.id === id);
    if (i < 0) return;
    const c = sheet.cats[i];
    const t = twin(sheet.cats, id);
    const who = catName(c) ? `「${catName(c)}」${t ? `（第 ${t.no} 隻）` : ""}` : `第 ${i + 1} 隻`;
    if (!window.confirm(`要刪掉${who}這張嗎？照片和寫的東西都會不見。`)) return;
    const cats = sheet.cats.filter((x) => x.id !== id);
    turn.current[id] = (turn.current[id] ?? 0) + 1;
    if (c.photoId && held.current[c.photoId]) {
      URL.revokeObjectURL(held.current[c.photoId]);
      dropArt(held.current[c.photoId]);
      delete held.current[c.photoId];
      setUrls({ ...held.current });
    }
    setSheet({ ...sheet, cats });
    moved.current = true;
    setTab(cats[Math.min(i, cats.length - 1)].id);
    void sweepPhotos(new Set(cats.map((x) => x.photoId ?? "")));
  }
  async function onWipe() {
    if (!window.confirm("全部清掉嗎？每隻貓的單子、照片和電話，都會從這台裝置刪掉。")) return;
    forget();
    await wipeAll();
    go("start");
  }
  function onFix(cat: string | null, field: string) {
    const spot: Record<string, string> = { name: "cs-name", look: "cs-look", meals: "cs-h-meals", warns: "cs-h-warns", hide: "cs-hide", care: "cs-care", water: "cs-water", litter: "cs-litter", stuff: "cs-stuff", me: "cs-me", from: "cs-from", call: "cs-call" };
    target.current = spot[field] ?? null;
    setTab(cat ?? HOME_TAB);
    go("fill");
  }

  const begin = (e: React.MouseEvent, to: View) => {
    e.preventDefault();
    go(to);
  };

  if (view === "start" || !sheet) {
    const mine = sheet && !isBlank(sheet) ? sheet.cats.map((c) => catName(c)).filter(Boolean) : null;
    return (
      <div className="cs" id="fill" ref={root}>
        <section className="cs-hero">
          <div className="cs-herotext">
            <AllToolsLink className="cs-back" />
            <h1 className="cs-title cs-sign" tabIndex={-1}>{TITLE}</h1>
            <p className="cs-sub">
              <span>出門前填一次，每隻貓一張圖。</span><br />
              <span>哪一隻、幾點餵、出事找誰，</span><span>保母看圖就懂。</span>
            </p>
            {env.app && mine && <p className="cs-app">上次填的只留在{env.app === "line" ? " LINE " : "這個 App "}裡，換到瀏覽器就看不到。圖存不下來的話，長按那張圖。</p>}
            {env.app === "line" && !mine && (
              <p className="cs-app">
                在 LINE 裡面打開，有時存不了圖。
                <a href="?openExternalBrowser=1">先換到瀏覽器再填<ExternalLink size={15} aria-hidden="true" /></a>
              </p>
            )}
            {env.app === "other" && !mine && <p className="cs-app">在 App 裡面打開，有時存不了圖。先從右上角的選單改用瀏覽器打開，再開始填。</p>}
            <div className="cs-go">
              {/* 用連結而不是按鈕：慢網路時程式還沒到，先點了也會記在網址上，到了就直接進去 */}
              <a href="#fill" className="cs-btn cs-btn-main cs-btn-big" onClick={(e) => begin(e, "fill")}>
                {mine ? "接著改上次那份" : "幫我家貓填一張"}
                <ArrowRight size={20} aria-hidden="true" />
              </a>
              {mine && (
                <a href="#done" className="cs-btn cs-btn-line" onClick={(e) => begin(e, "done")}>直接看成品</a>
              )}
            </div>
            <p className="cs-meta">{mine?.length ? `上次填了${mine.slice(0, 4).join("、")}${mine.length > 4 ? "等" : ""}，還在這台裝置裡` : "一隻約 5 分鐘，不用登入，資料只留在這台裝置"}</p>
            <p className="cs-lock"><LockIcon />先說好：別寫門鎖密碼和地址。圖傳出去就收不回來。</p>
          </div>
          <div className="cs-heroart">
            {/* eslint-disable-next-line @next/next/no-img-element -- 靜態插圖 */}
            <img className="cs-suitcase" src="/images/cat-sitter/suitcase.webp" alt="行李箱打開著，一隻白灰長毛貓坐在衣服上，臭著臉不肯走" width={897} height={942} fetchPriority="high" />
            {/* eslint-disable-next-line @next/next/no-img-element -- 範例成品 */}
            <img className="cs-peekcard" src="/images/cat-sitter/sample-phone.webp" alt="填好的範例：蠻尼的交接單，寫著怎麼認、幾點餵、要注意的事、個性警告、躲在哪裡、出狀況找誰" width={720} height={2456} />
          </div>
        </section>
        {after}
      </div>
    );
  }

  const live = tab === HOME_TAB || sheet.cats.some((c) => c.id === tab) ? tab : sheet.cats[0].id;
  return (
    <div className="cs" id="fill" ref={root}>
      {view === "fill" ? (
        <Fill
          sheet={sheet} tab={live} urls={urls} reading={reading} photoError={photoError} saved={saved}
          onTab={pickTab} onCat={onCat} onHome={onHome} onPhoto={onPhoto} onAdd={onAdd} onRemove={onRemove} onDone={() => go("done")} onWipe={onWipe}
        />
      ) : (
        <Done
          sheet={sheet} urls={urls} env={env} tab={live} kind={kind}
          onTab={setTab} onKind={setKind} onBack={() => go("fill")} onFix={onFix}
        />
      )}
    </div>
  );
}
