"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AllToolsLink from "@/components/AllToolsLink";
import { FIRST, artSrc, hasArt, load, loadRest } from "./art";
import { GAME_TITLE, MAX_N, decodeShare, encodeShare, newRun, resultOf, type Run, type Shared } from "./game";
import { LEVEL_IDS, type LevelId } from "./levels";
import Play from "./Play";
import { Guest, ResultView } from "./Result";
import { Say } from "./Say";
import { textScale } from "./screen";
import { SoundButton } from "./sound/SoundButton";
import { createGameSound } from "./sound/game-sound";
import { SOUNDS } from "./sound/three-seconds";

/** 剛玩完的結果。去 LINE 傳給朋友再回來，結果還在 */
const LAST_KEY = "three-seconds:last:v1";
/** 最高紀錄、過了哪幾關 */
const RECORD_KEY = "three-seconds:record:v1";
/** 圖沒到齊最多等這麼久 */
const ART_MS = 12_000;

type Record_ = { best: number; plays: number; passed: LevelId[] };
type Last = { shared: Shared; before: number; rival: number | null };

function read(store: "localStorage" | "sessionStorage", key: string): unknown {
  try {
    return JSON.parse(window[store].getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(store: "localStorage" | "sessionStorage", key: string, value: unknown) {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, JSON.stringify(value));
  } catch {
    // 無痕模式存不了，不影響玩
  }
}
const whole = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : 0);
function readRecord(): Record_ {
  const d = (read("localStorage", RECORD_KEY) ?? {}) as Partial<Record_>;
  const list: unknown[] = Array.isArray(d.passed) ? d.passed : [];
  return { best: whole(d.best, MAX_N), plays: whole(d.plays, 1e6), passed: LEVEL_IDS.filter((id) => list.includes(id)) };
}

export default function ThreeSeconds() {
  const [sound] = useState(() => createGameSound(SOUNDS));
  const [run, setRun] = useState<Run | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [guest, setGuest] = useState<Shared | null>(null);
  /** 網址有帶成績，可是讀不出來 */
  const [torn, setTorn] = useState(false);
  const [record, setRecord] = useState<Record_>({ best: 0, plays: 0, passed: [] });
  const latest = useRef(record);
  /** 程式和圖都到了，按鈕才按得動 */
  const [ready, setReady] = useState(false);
  const [k, setK] = useState(1);
  const runs = useRef(0);
  const playing = useRef(false);

  useEffect(() => {
    const measure = () => setK(textScale());
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("pageshow", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("pageshow", measure);
    };
  }, []);

  useEffect(() => {
    latest.current = readRecord();
    setRecord(latest.current);
    const code = new URLSearchParams(window.location.search).get("r");
    const shared = decodeShare(code);
    if (shared) setGuest(shared);
    else if (code) setTorn(true);
    else {
      const d = read("sessionStorage", LAST_KEY) as { r?: unknown; b?: unknown; f?: unknown } | null;
      const back = typeof d?.r === "string" ? decodeShare(d.r) : null;
      if (back) setLast({ shared: back, before: whole(d!.b, MAX_N), rival: typeof d!.f === "number" ? whole(d!.f, MAX_N) : null });
    }
    let on = true;
    const go = () => on && setReady(true);
    const cap = setTimeout(go, ART_MS);
    void Promise.all(FIRST.map(load)).then(() => {
      go();
      if (!on) return;
      void loadRest();
      sound.warm();
    });
    return () => {
      on = false;
      clearTimeout(cap);
      sound.destroy();
    };
  }, [sound]);

  const begin = useCallback(
    (rival: number | null) => {
      if (playing.current) return;
      playing.current = true;
      sound.start();
      sound.press();
      if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
      // 剛剛沒抓到的圖再試一次
      void loadRest();
      runs.current += 1;
      // 玩過兩局就認得了，不用再從最好懂的開始
      const g = newRun(runs.current, Math.floor(Math.random() * 2 ** 31), rival, hasArt, latest.current.plays < 2);
      window.dispatchEvent(new CustomEvent("three-seconds:run", { detail: g }));
      setGuest(null);
      setTorn(false);
      // 上一張結果先留著，不小心按到再撐一次，按「不玩了」還回得去；玩完這局才換掉
      setRun(g);
    },
    [sound],
  );

  const done = useCallback((g: Run) => {
    playing.current = false;
    const old = latest.current;
    const shared = resultOf(g);
    const rec: Record_ = { best: Math.max(old.best, shared.n), plays: old.plays + 1, passed: LEVEL_IDS.filter((id) => old.passed.includes(id) || g.passed.includes(id)) };
    latest.current = rec;
    setRecord(rec);
    write("localStorage", RECORD_KEY, rec);
    write("sessionStorage", LAST_KEY, { r: encodeShare(shared), b: old.best, f: g.rival });
    setLast({ shared, before: old.best, rival: g.rival });
    setRun(null);
  }, []);

  const quit = useCallback(() => {
    playing.current = false;
    sound.stop();
    setRun(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [sound]);

  const scale = { "--k": (1 / k).toFixed(3) } as React.CSSProperties;
  if (run) {
    return (
      <div className="ts" style={scale}>
        <Play key={run.run} run={run} sound={sound} onDone={done} onQuit={quit} />
      </div>
    );
  }
  return (
    <div className="ts" style={scale}>
      {last ? (
        <ResultView shared={last.shared} before={last.before} rival={last.rival} passed={record.passed} sound={sound} onRestart={() => begin(last.rival)} />
      ) : guest ? (
        <Guest shared={guest} ready={ready} sound={sound} onStart={() => begin(guest.n)} />
      ) : (
        <section className="ts-intro" data-torn={torn || undefined}>
          <div className="ts-intro-top">
            <div className="ts-row">
              <AllToolsLink className="ts-back" />
              <SoundButton sound={sound} className="ts-round" />
            </div>
            <h1>{GAME_TITLE}</h1>
            <p><Say text="台灣人每天在做的事，每件只給你三秒。" /></p>
          </div>
          <div className="ts-poster" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- 去背插畫，尺寸由版面決定 */}
            <img src={artSrc("cat-hero")} alt="" width={752} height={820} />
          </div>
          <div className="ts-intro-panel">
            {torn && (
              <p className="ts-torn" role="status">
                <Say text="朋友的成績沒有傳完整。請他再傳一次，或者你先撐。" />
              </p>
            )}
            <button type="button" className="ts-btn ts-btn-red" onClick={() => begin(null)} disabled={!ready}>
              {ready ? "開始" : "貓在穿拖鞋…"}
            </button>
            <p>
              <span>看到指令就動手，越後面越快。</span>
              <span>三隻拖鞋掉光就結束。</span>
            </p>
            {record.best > 0 && <p className="ts-intro-best">你最多撐過 {record.best} 關</p>}
            <noscript>
              <p>這個遊戲要打開 JavaScript 才能玩。</p>
            </noscript>
          </div>
        </section>
      )}
    </div>
  );
}
