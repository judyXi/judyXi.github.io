"use client";

import { useEffect, useRef, useState } from "react";
import { money, signed, type Row } from "./ledger";
import { Cat, Paw, Tally, calm } from "./parts";
import { sound } from "./sound";
import { kindOf, ticketOf, type Kind } from "./tickets";

export const KIND_NAME: Record<Kind, string> = { blank: "沒中", less: "中了還是虧", even: "打平", more: "有賺" };
const KINDS: Kind[] = ["blank", "less", "even", "more"];
const short = (n: number) => (n === 0 ? "·" : n >= 10_000 ? `${n / 10_000}萬` : n % 1000 === 0 ? `${n / 1000}千` : String(n));

/** 整本連刮。帳早就記好了，這裡只是把它演出來，隨時跳過或收手都不影響數字 */
export default function BookRun({
  rows, from, before, onDone, done,
}: {
  /** 這一本的每一張 */
  rows: Row[];
  /** 從第幾張開始演。前面的是自己手刮的 */
  from: number;
  /** 這一本之前的花費和拿回，上面的總帳要接著算 */
  before: { spent: number; back: number; count: number };
  onDone: () => void;
  done: boolean;
}) {
  const [shown, setShown] = useState(from);
  const [picked, setPicked] = useState<number | null>(null);
  const finish = useRef(onDone);
  useEffect(() => {
    finish.current = onDone;
  });
  const total = rows.length;
  const upto = done ? total : shown;

  useEffect(() => {
    if (done) return;
    if (calm()) {
      finish.current();
      return;
    }
    const n = total - from;
    const ms = Math.min(4600, 1500 + n * 95);
    const t0 = performance.now();
    let raf = 0;
    let last = from;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      // 前幾張慢慢來，中間越刮越快，最後兩張又慢下來
      const eased = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const at = from + Math.min(n, Math.floor(eased * n + 0.35));
      if (at !== last) {
        last = at;
        sound.swipe(n > 40 ? 0.55 : 0.8);
        setShown(at);
      }
      if (k < 1) raf = requestAnimationFrame(step);
      else finish.current();
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [done, from, total]);

  const seen = rows.slice(0, upto);
  const cur = seen[seen.length - 1];
  const { price, id } = rows[0];
  const ticket = ticketOf(id);
  const spent = before.spent + (done ? total : Math.min(total, upto)) * price;
  const back = before.back + seen.reduce((s, r) => s + r.prize, 0);
  const count = (k: Kind) => seen.filter((r) => kindOf(price, r.prize) === k).length;
  const info = picked !== null && picked < upto ? rows[picked] : null;
  const bookBack = seen.reduce((s, r) => s + r.prize, 0);

  return (
    <>
      <Tally sum={{ spent, back, net: back - spent, count: before.count + upto }} />
      <div className={`sc-run is-${id}${done ? " is-done" : ""}`}>
        {done ? (
          <div className="sc-run-sum">
            <p className="sc-run-head">
              整本 {total} 張，{bookBack < total * price ? "輸" : bookBack > total * price ? "賺" : "打平"}
              {bookBack !== total * price && <b> {money(bookBack - total * price)}</b>}
            </p>
            <p>
              花 {money(total * price)}，拿回 {money(bookBack)}
            </p>
            <p>
              {count("more") > 0 ? `有賺的 ${count("more")} 張，沒賺的 ${total - count("more")} 張。` : "沒有一張是賺的。"}
            </p>
          </div>
        ) : (
          <div className="sc-run-now" aria-hidden="true">
            <Cat mood="normal" className="is-small" />
            <div className="sc-run-ticket">
              <span className="sc-run-name">{ticket.name}</span>
              <span className="sc-run-prize">{cur ? (cur.prize ? `中 ${money(cur.prize)}` : "沒中") : ""}</span>
              <i key={upto} className="sc-claw" />
            </div>
            <Paw />
          </div>
        )}
        <ol className={`sc-tiles is-${total > 60 ? "many" : "few"}`} aria-label={`這一本 ${total} 張的結果`}>
          {rows.map((r, i) => {
            const on = i < upto;
            const kind = kindOf(price, r.prize);
            return (
              <li key={r.no}>
                <button
                  type="button"
                  className={on ? `is-${kind}` : "is-shut"}
                  disabled={!done}
                  aria-pressed={picked === i}
                  aria-label={on ? `第 ${r.no} 張，${r.prize ? `中 ${money(r.prize)}` : "沒中"}` : `第 ${r.no} 張，還沒刮`}
                  onClick={() => setPicked(i)}
                >
                  {on ? short(r.prize) : ""}
                </button>
              </li>
            );
          })}
        </ol>
        <ul className="sc-kinds">
          {KINDS.filter((k) => done ? count(k) > 0 : true).map((k) => (
            <li key={k}>
              <i className={`is-${k}`} aria-hidden="true" />
              {KIND_NAME[k]} <b>{count(k)}</b>
            </li>
          ))}
        </ul>
        {done && (
          <p className="sc-picked" aria-live="polite">
            {info ? `第 ${info.no} 張：${info.prize ? `中 ${money(info.prize)}` : "沒中"}，這張 ${signed(info.net)}` : "點一格，看那張中多少。"}
          </p>
        )}
      </div>
    </>
  );
}
