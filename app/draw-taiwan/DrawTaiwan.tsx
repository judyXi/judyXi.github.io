"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AllToolsLink from "@/components/AllToolsLink";
import { DOODLE, FIRST, LATER, catSrc, load } from "./art";
import { fontReady } from "./card";
import { FOUND_KM, GAME_TITLE, ISLANDS, SHAPE_IDS, decode, encode, judge, nextIsland, type Drawing, type ShapeId } from "./game";
import { CAT } from "./lines";
import Play from "./Play";
import { Say } from "./Say";
import { Guest, ResultView } from "./Result";
import { SoundButton } from "./sound/SoundButton";
import { createGameSound } from "./sound/game-sound";
import { SOUNDS } from "./sound/draw-taiwan";

/** 剛畫完的那張。去 LINE 傳給朋友再回來，還在 */
const LAST_KEY = "draw-taiwan:last:v1";
/** 最高分、畫過的形狀、找到的離島 */
const RECORD_KEY = "draw-taiwan:record:v1";

type Record_ = { best: number; plays: number; shapes: ShapeId[]; found: number[]; asked: number | null };
type Last = { drawing: Drawing; before: number };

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
const between = (v: unknown, max: number) => (typeof v === "number" && v >= 0 && v <= max ? v : 0);
function readRecord(): Record_ {
  const d = (read("localStorage", RECORD_KEY) ?? {}) as Partial<Record_>;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return {
    best: between(d.best, 100),
    plays: Math.floor(between(d.plays, 1e6)),
    shapes: SHAPE_IDS.filter((id) => list(d.shapes).includes(id)),
    found: ISLANDS.map((_, i) => i).filter((i) => list(d.found).includes(i)),
    asked: typeof d.asked === "number" && d.asked in ISLANDS ? d.asked : null,
  };
}

export default function DrawTaiwan() {
  const [sound] = useState(() => createGameSound(SOUNDS));
  /** 正在玩的時候，這一局要問哪個島 */
  const [island, setIsland] = useState<number | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [guest, setGuest] = useState<Drawing | null>(null);
  /** 朋友的網址少了幾個字，或被改過 */
  const [torn, setTorn] = useState(false);
  const [record, setRecord] = useState<Record_>({ best: 0, plays: 0, shapes: [], found: [], asked: null });
  const latest = useRef(record);
  /** 程式到了，按鈕才按得動 */
  const [ready, setReady] = useState(false);

  useEffect(() => {
    latest.current = readRecord();
    setRecord(latest.current);
    const sent = new URLSearchParams(window.location.search).get("r");
    const shared = decode(sent);
    if (shared) setGuest(shared);
    else if (sent) setTorn(true);
    else {
      const d = read("sessionStorage", LAST_KEY) as { r?: unknown; b?: unknown } | null;
      const back = typeof d?.r === "string" ? decode(d.r) : null;
      if (back) setLast({ drawing: back, before: between(d!.b, 100) });
    }
    let on = true;
    void Promise.resolve().then(() => on && setReady(true));
    void Promise.all(FIRST.map((s) => load(s))).then(() => {
      if (!on) return;
      LATER.forEach((s) => void load(s, true));
      // 遊戲和卡片的字在第二個字型檔，趁還沒開始先拿，按下去之後斷網也有
      void fontReady(Object.values(CAT).join(""));
      sound.warm();
    });
    return () => {
      on = false;
      sound.destroy();
    };
  }, [sound]);

  const start = useCallback(() => {
    sound.start();
    sound.press();
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    write("sessionStorage", LAST_KEY, null);
    const rec = latest.current;
    setIsland((now) => now ?? nextIsland(rec.found, rec.asked, Math.random()));
    setGuest(null);
    setTorn(false);
    setLast(null);
  }, [sound]);

  const done = useCallback((drawing: Drawing) => {
    const old = latest.current;
    const r = judge(drawing);
    const rec: Record_ = {
      best: Math.max(old.best, r.score),
      plays: old.plays + 1,
      shapes: SHAPE_IDS.filter((s) => s === r.shape || old.shapes.includes(s)),
      found: ISLANDS.map((_, i) => i).filter((i) => old.found.includes(i) || (r.guess?.island === i && r.guess.km <= FOUND_KM)),
      asked: r.guess?.island ?? old.asked,
    };
    latest.current = rec;
    setRecord(rec);
    write("localStorage", RECORD_KEY, rec);
    write("sessionStorage", LAST_KEY, { r: encode(drawing), b: old.best });
    setLast({ drawing, before: old.best });
    setIsland(null);
  }, []);

  const quit = useCallback(() => {
    sound.stop();
    setIsland(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [sound]);

  if (island !== null) {
    return (
      <div className="dt">
        <Play island={island} sound={sound} onDone={done} onQuit={quit} />
      </div>
    );
  }
  return (
    <div className="dt">
      {last ? (
        <ResultView drawing={last.drawing} before={last.before} plays={record.plays} shapes={record.shapes} found={record.found} sound={sound} onRestart={start} />
      ) : guest ? (
        <Guest drawing={guest} sound={sound} onStart={start} />
      ) : (
        <section className="dt-intro">
          <div className="dt-intro-top">
            <div className="dt-row">
              <AllToolsLink className="dt-back" />
              <SoundButton sound={sound} className="dt-round" />
            </div>
            <h1>{GAME_TITLE}</h1>
            <p><Say text="看過幾千次了，你畫得出來嗎？" /></p>
          </div>
          <div className="dt-poster" aria-hidden="true">
            {/* 貓、鉛筆和島放在同一個框裡一起放大縮小，筆尖才會一直停在海岸線上 */}
            <div className="dt-poster-in">
              <svg viewBox="0 0 390 330">
                <path className="dt-poster-shoal" d={DOODLE} />
                <path className="dt-poster-land" d={DOODLE} />
              </svg>
              <p className="dt-poster-say">我覺得滿像的。</p>
              {/* 慢網路先讓程式過，按鈕早一點按得動；貓晚一點到沒關係 */}
              {/* eslint-disable-next-line @next/next/no-img-element -- 去背插畫，尺寸由版面決定 */}
              <img src={catSrc("draw")} alt="" width={629} height={760} fetchPriority="low" />
            </div>
          </div>
          <div className="dt-intro-panel">
            {torn && (
              <p className="dt-intro-torn" role="status">
                <Say text="朋友的圖沒有傳完整。請他再傳一次，或者你先畫。" />
              </p>
            )}
            <button type="button" className="dt-btn dt-btn-gold" onClick={start} disabled={!ready}>
              {ready ? "開始畫" : "貓在削鉛筆…"}
            </button>
            <p>
              <span>一筆畫完，放手就算分。</span>
              <span>沒畫好的縣市，會掉到海裡。</span>
            </p>
            {record.best > 0 && <p className="dt-intro-best">你最高 {record.best.toFixed(1)} 分</p>}
            <noscript>
              <p>這個遊戲要打開 JavaScript 才能玩。</p>
            </noscript>
          </div>
        </section>
      )}
    </div>
  );
}
