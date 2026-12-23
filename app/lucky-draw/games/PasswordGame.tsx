"use client";

import { useRef, useState } from "react";
import { Delete } from "lucide-react";
import Confetti from "../Confetti";
import { Fit } from "../Fit";
import { sound } from "../sound";
import { Award, change, useGameKeys, type GameProps } from "./Games";
import { TOPS, call, newPassword } from "./rules";

export default function PasswordGame({ data }: GameProps) {
  const g = data.password;
  const [top, setTop] = useState<number>(g?.top ?? 100);
  const [turns, setTurns] = useState(g?.turns ?? true);
  const [typed, setTyped] = useState("");
  const [say, setSay] = useState("");
  const [shake, setShake] = useState(0);
  const at = useRef(0);

  function start() {
    // 剛踩到密碼還在歡呼，連點不要直接開下一局
    if (g?.done && Date.now() - at.current < 1200) return;
    sound.start();
    sound.press();
    setTyped("");
    setSay("");
    change((x) => ({ ...x, password: newPassword(top, turns) }));
  }
  function submit() {
    if (!g || g.done || !typed) return;
    const n = Number(typed);
    const { game, result } = call(g, n);
    setTyped("");
    if (result === "out") {
      setSay(`${n} 不在範圍裡，喊 ${g.low} 到 ${g.high}`);
      setShake((s) => s + 1);
      sound.bad();
      return;
    }
    at.current = Date.now();
    change((x) => ({ ...x, password: game }));
    if (result === "hit") {
      setSay("");
      sound.boom();
    } else {
      setSay(`${n} 太${result === "high" ? "大" : "小"}了`);
      sound.hit();
    }
  }
  const digit = (d: string) => {
    sound.start();
    setTyped((t) => (t + d).replace(/^0+/, "").slice(0, 4));
  };
  useGameKeys((e) => {
    if (/^[0-9]$/.test(e.key) && g && !g.done) digit(e.key);
    else if (e.key === "Backspace" && g) setTyped((t) => t.slice(0, -1));
    else if (e.code === "Space" || e.key === "Enter" || e.key === "PageDown") {
      if (!g || g.done) start();
      else submit();
    } else return false;
  });

  if (!g) {
    return (
      <div className="ld-intro">
        <h1>終極密碼</h1>
        <p>輪流喊一個數字，範圍會越縮越小，喊中密碼的就是他。</p>
        <p className="ld-soft">喊中的人拿小禮物，還是幫全桌倒茶？開始前先講好。</p>
        <h2>數字從 1 到多少</h2>
        <div className="ld-seg">
          {TOPS.map((n) => (
            <button key={n} type="button" aria-pressed={top === n} onClick={() => setTop(n)}>
              <b>{n}</b>
            </button>
          ))}
        </div>
        <h2>怎麼輪</h2>
        <div className="ld-seg">
          <button type="button" aria-pressed={turns} onClick={() => setTurns(true)}>
            <b>一桌一桌輪</b>
          </button>
          <button type="button" aria-pressed={!turns} onClick={() => setTurns(false)}>
            <b>自己輪</b>
          </button>
        </div>
        <button type="button" className="ld-go" onClick={start}>
          開始
        </button>
      </div>
    );
  }
  const n = data.tables.length;
  const who = g.turns ? data.tables[(g.calls.length - (g.done ? 1 : 0)) % n].name : "";
  const pct = (x: number) => `${(x / g.top) * 100}%`;
  return (
    <div className="ld-pw" data-done={g.done ? "" : undefined}>
      <div className="ld-pw-main">
        <p className="ld-pw-turn">{g.done ? (who ? `${who}喊中了！` : "喊中了！") : who ? `輪到${who}` : "換下一位喊"}</p>
        <div className="ld-pw-range" key={shake} data-shake={shake ? "" : undefined}>
          <Fit text={g.done ? `就是 ${g.secret}` : g.low === g.high ? `只剩 ${g.low}` : `${g.low} ～ ${g.high}`} className="ld-fill" />
        </div>
        <div className="ld-track" aria-hidden="true">
          <i style={{ left: pct(g.low - 1), right: `calc(100% - ${pct(g.high)})` }} />
        </div>
        <p className="ld-pw-say" role="status">
          {g.done ? `一共喊了 ${g.calls.length} 次` : say || (g.calls.length ? "還沒有人喊中" : "畫面上的數字都可以喊")}
        </p>
        {g.done && <Award key={g.secret + "-" + g.calls.length} data={data} points={1} text="要記分的話，給哪一桌 1 分？" />}
      </div>
      {g.done ? (
        <div className="ld-pw-end">
          <button type="button" className="ld-go" onClick={start}>
            再來一局
          </button>
          <button type="button" className="ld-plain" onClick={() => change((x) => ({ ...x, password: null }))}>
            換範圍
          </button>
        </div>
      ) : (
        <div className="ld-pad">
          <output aria-live="polite" aria-label="要喊的數字">
            {typed || "？"}
          </output>
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button key={d} type="button" onClick={() => digit(d)}>
              {d}
            </button>
          ))}
          <button type="button" onClick={() => setTyped((t) => t.slice(0, -1))} aria-label="刪一個數字">
            <Delete aria-hidden="true" />
          </button>
          <button type="button" onClick={() => digit("0")}>
            0
          </button>
          <button type="button" className="ld-ok" onClick={submit} disabled={!typed}>
            喊
          </button>
        </div>
      )}
      {g.done && <Confetti big />}
    </div>
  );
}
