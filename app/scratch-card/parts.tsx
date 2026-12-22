"use client";

import { useEffect, useRef, useState } from "react";
import { FAKE, type Said } from "./copy";
import { money, signed, type Sum } from "./ledger";
import type { Ticket } from "./tickets";

export const IMG = "/images/scratch-card";
export const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 數字往上往下跳過去，最後一定停在正確的數字 */
export function useRolling(value: number, ms = 380) {
  const [shown, setShown] = useState(value);
  const now = useRef(value);
  useEffect(() => {
    const from = now.current;
    if (from === value) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = calm() ? 1 : Math.min(1, Math.max(0, (t - t0) / ms));
      now.current = k === 1 ? value : Math.round((from + (value - from) * (1 - (1 - k) ** 3)) / 100) * 100;
      setShown(now.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

export function Tally({ sum }: { sum: Pick<Sum, "spent" | "back" | "net" | "count"> }) {
  const spent = useRolling(sum.spent);
  const back = useRolling(sum.back);
  const net = useRolling(sum.net);
  return (
    <dl className={`sc-tally${Math.max(sum.back, sum.spent) >= 1_000_000 ? " is-long" : ""}`} data-testid="tally">
      <div>
        <dt>模擬花了</dt>
        <dd>{money(spent)}</dd>
      </div>
      <div>
        <dt>拿回</dt>
        <dd>{money(back)}</dd>
      </div>
      <div className={sum.net < 0 ? "is-down" : sum.net > 0 ? "is-up" : ""}>
        <dt>輸贏</dt>
        <dd>{signed(net)}</dd>
      </div>
    </dl>
  );
}

export const MOODS = ["normal", "happy", "doubt", "relief", "worry"] as const;
export type Mood = (typeof MOODS)[number];
export function Cat({ mood, className = "" }: { mood: Mood; className?: string }) {
  return (
    <span className={`sc-cat ${className}`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- 五張表情疊著換，用一般圖片就好 */}
      <img src={`${IMG}/peek-${mood}.webp`} alt="" width={480} height={432} draggable={false} />
    </span>
  );
}

/** 貓爪：整本連刮的時候掃過去 */
export function Paw() {
  return (
    <svg className="sc-paw" viewBox="0 0 90 220" aria-hidden="true">
      <path d="M22 0h46l5 150c10 8 13 20 11 32-3 20-20 34-39 34S9 202 6 182c-2-12 1-24 11-32z" fill="#FFF6E6" />
      <path d="M62 0h6l5 150c10 8 13 20 11 32-3 18-17 31-34 34 14-9 22-26 20-44z" fill="#EBDCC3" />
      <path d="M31 190v15M45 193v16M59 190v15" stroke="#5B3A2B" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

/** 一張票。children 是蓋在結果上面的銀漆 */
export function TicketFace({
  ticket, foot, said, open, children, className = "",
}: {
  ticket: Ticket;
  foot: string;
  said?: Said;
  open?: boolean;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`sc-ticket is-${ticket.id} ${className}`}>
      <div className="sc-ticket-top">
        <span className="sc-ticket-name">{ticket.name}</span>
        <span className="sc-ticket-price">{money(ticket.price)}</span>
      </div>
      <div className="sc-panel">
        {said && (
          <div className="sc-said" aria-hidden={!open}>
            <p className={`sc-big${said.big.length > 9 ? " is-long" : ""}`}>{said.big}</p>
            <p className="sc-line">{said.line}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- 小插圖，輸出的是純靜態檔 */}
            <img src={`${IMG}/${said.art}.webp`} alt="" draggable={false} />
          </div>
        )}
        {children}
      </div>
      <p className="sc-ticket-foot">
        <b>{FAKE}</b>
        <span>{foot}</span>
      </p>
    </div>
  );
}
