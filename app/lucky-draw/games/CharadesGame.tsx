"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Fit } from "../Fit";
import { sound } from "../sound";
import { DECKS } from "./bank";
import { Award, change, useGameKeys, type GameProps } from "./Games";
import { SECONDS, answer, endRound, startRound } from "./rules";

/** ready 是 3、2、1；run 計時中；hold 暫停（重新整理、切走再回來都停在這裡） */
type Mode = "ready" | "run" | "hold";

export default function CharadesGame({ data }: GameProps) {
  const c = data.charades;
  const r = c.round;
  const [mode, setMode] = useState<Mode>("hold");
  const [three, setThree] = useState(3);
  const [left, setLeft] = useState(r?.left ?? 0);
  const [flash, setFlash] = useState<{ n: number; ok: boolean } | null>(null);
  const end = useRef(0);
  const now = useRef(r?.left ?? 0);
  const lastTap = useRef(0);

  const save = useCallback(() => {
    const ms = now.current;
    change((g) => (g.charades.round && !g.charades.round.over ? { ...g, charades: { ...g.charades, round: { ...g.charades.round, left: ms } } } : g));
  }, []);

  // 倒數三秒，讓猜的人轉過去
  useEffect(() => {
    if (mode !== "ready") return;
    const t = window.setTimeout(() => {
      if (three > 1) {
        setThree(three - 1);
        sound.hit();
      } else {
        end.current = Date.now() + now.current;
        sound.press();
        setMode("run");
      }
    }, 900);
    return () => clearTimeout(t);
  }, [mode, three]);

  useEffect(() => {
    if (mode !== "run") return;
    let second = Math.ceil(now.current / 1000);
    const t = window.setInterval(() => {
      const ms = Math.max(0, end.current - Date.now());
      now.current = ms;
      setLeft(ms);
      sound.timeLeft(ms);
      const s = Math.ceil(ms / 1000);
      if (s !== second) {
        second = s;
        if (ms > 0) save();
      }
      if (ms <= 0) {
        setMode("hold");
        change((g) => ({ ...g, charades: endRound(g.charades) }));
        sound.over();
      }
    }, 100);
    // 手機鎖屏、切去別的畫面，時間不要偷偷跑掉
    const away = () => {
      if (document.visibilityState === "hidden") setMode("hold");
    };
    document.addEventListener("visibilitychange", away);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", away);
      save();
    };
  }, [mode, save]);

  function start() {
    sound.start();
    sound.hit();
    const g = change((x) => ({ ...x, charades: startRound(x.charades) }));
    now.current = g.charades.round!.left;
    setLeft(now.current);
    setFlash(null);
    setThree(3);
    setMode("ready");
  }
  function resume() {
    sound.start();
    setThree(3);
    setMode("ready");
  }
  function mark(ok: boolean) {
    const t = Date.now();
    // 手抖連點兩下，不要一次吃掉兩張
    if (mode !== "run" || t - lastTap.current < 350) return;
    lastTap.current = t;
    if (ok) sound.good();
    else sound.press();
    setFlash({ n: t, ok });
    change((g) => ({ ...g, charades: answer(g.charades, ok, now.current) }));
  }
  useGameKeys((e) => {
    const yes = e.code === "Space" || e.key === "Enter" || e.key === "PageDown" || e.key === "ArrowRight";
    const no = e.key === "ArrowLeft" || e.key === "ArrowDown" || e.code === "KeyS" || e.key === "PageUp";
    if (!r || r.over) {
      if (!yes || e.key === "ArrowRight") return false;
      start();
    } else if (mode === "hold") {
      if (!yes) return false;
      resume();
    } else if (yes) mark(true);
    else if (no) mark(false);
    else if (e.code === "KeyP") setMode("hold");
    else return false;
  });

  if (!r) {
    return (
      <div className="ld-intro">
        <h1>比手畫腳</h1>
        <p>一個人背對螢幕猜，同桌的坐著比給他看，不能出聲。</p>
        <p className="ld-soft">只有手機的話，一個人把手機舉到猜的人背後，大家看著比。</p>
        <h2>一回合幾秒</h2>
        <div className="ld-seg">
          {SECONDS.map((s) => (
            <button key={s} type="button" aria-pressed={c.seconds === s} onClick={() => change((g) => ({ ...g, charades: { ...g.charades, seconds: s } }))}>
              <b>{s} 秒</b>
            </button>
          ))}
        </div>
        <h2>出哪些題目</h2>
        <div className="ld-seg ld-wrap">
          {DECKS.map((d) => {
            const on = c.decks.includes(d.id);
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={on}
                // 至少留一類
                disabled={on && c.decks.length === 1}
                onClick={() => change((g) => ({ ...g, charades: { ...g.charades, decks: on ? g.charades.decks.filter((x) => x !== d.id) : [...g.charades.decks, d.id] } }))}
              >
                <b>{d.name}</b>
              </button>
            );
          })}
        </div>
        <button type="button" className="ld-go" onClick={start}>
          開始
        </button>
      </div>
    );
  }
  if (r.over) {
    return (
      <div className="ld-intro ld-cz-end">
        <h1>猜對 {r.right.length} 個</h1>
        {r.right.length > 0 ? <p>{r.right.join("、")}</p> : <p>這組默契還在培養中。</p>}
        {[...r.skipped, r.word].length > 0 && <p className="ld-soft">沒猜到：{[...r.skipped, r.word].join("、")}</p>}
        <Award key={r.right.join() + r.word} data={data} points={r.right.length} text={`這 ${r.right.length} 分記給哪一桌？`} />
        <button type="button" className="ld-go" onClick={start}>
          換下一組
        </button>
        <button type="button" className="ld-plain" onClick={() => change((g) => ({ ...g, charades: { ...g.charades, round: null } }))}>
          改秒數和題目
        </button>
      </div>
    );
  }
  const sec = Math.ceil(left / 1000);
  return (
    <div className="ld-cz" data-hot={mode === "run" && sec <= 10 ? "" : undefined}>
      <div className="ld-cz-top">
        <p>
          猜對 <b>{r.right.length}</b>
        </p>
        <p className="ld-cz-time" role="timer">
          {sec}
        </p>
        <button type="button" onClick={() => (mode === "hold" ? resume() : setMode("hold"))}>
          {mode === "hold" ? <Play size={20} aria-hidden="true" /> : <Pause size={20} aria-hidden="true" />}
          {mode === "hold" ? "繼續" : "暫停"}
        </button>
      </div>
      <div className="ld-track" aria-hidden="true">
        <i style={{ left: 0, right: `${100 - (left / (c.seconds * 1000)) * 100}%` }} />
      </div>
      <div className="ld-cz-word" key={flash?.n ?? 0} data-ok={flash ? String(flash.ok) : undefined}>
        {mode === "ready" ? <Fit text={String(three)} className="ld-fill" /> : mode === "hold" ? <Fit text="暫停中" className="ld-fill" /> : <Fit text={r.word} lines={[...r.word].length > 3 ? 2 : 1} className="ld-fill" />}
      </div>
      {mode === "hold" ? (
        <button type="button" className="ld-go" onClick={resume}>
          繼續，還有 {sec} 秒
        </button>
      ) : (
        <div className="ld-cz-btns">
          <button type="button" onClick={() => mark(false)} disabled={mode !== "run"}>
            跳過
          </button>
          <button type="button" className="ld-go" onClick={() => mark(true)} disabled={mode !== "run"}>
            猜對了
          </button>
        </div>
      )}
    </div>
  );
}
