"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Copy, Download, Minus, Plus, RotateCcw, Send, X } from "lucide-react";
import CrowdChart from "./CrowdChart";
import { KIND_NAME } from "./BookRun";
import { CARD, drawCard, seedOf } from "./card";
import { FAKE, PAGE_URL, othersParts, shareText, stampOf, verdict } from "./copy";
import { crowdOf } from "./crowd";
import { LEG, byTicket, legsFor, money, rowsOf, signed, sumUp, type Game } from "./ledger";
import { IMG, calm } from "./parts";
import { MAX_LEGS, pileOf } from "./pile";
import { sound } from "./sound";
import { ticketOf, type Kind } from "./tickets";

const KINDS: Kind[] = ["blank", "less", "even", "more"];
const FILE_NAME = "過年刮刮樂模擬帳單.png";
/** App 內建的瀏覽器按下載常常沒反應，只能長按或截圖 */
const inApp = () => / Line\/|FBAN|FBAV|Instagram|Barcelona|Threads/i.test(navigator.userAgent);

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

/** 雞腿一支一支掉下來，疊成一堆 */
function LegPile({ count, seed, play }: { count: number; seed: number; play: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const first = useRef(play);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0, live = true;
    const im = new Image();
    const run = () => {
      const w = el.clientWidth, h = el.clientHeight;
      const c = el.getContext("2d");
      if (!live || !c || !w) return;
      const k = Math.min(2, window.devicePixelRatio || 1);
      el.width = w * k;
      el.height = h * k;
      c.setTransform(k, 0, 0, k, 0, 0);
      const size = Math.min(58, w / 6);
      const legs = pileOf(count, w, h, size, seed);
      const tall = (size * im.height) / im.width;
      const each = Math.min(75, 1700 / Math.max(1, legs.length)), fall = 420;
      const t0 = performance.now() + 350;
      const still = !first.current || calm();
      let landed = 0;
      const step = (t: number) => {
        c.clearRect(0, 0, w, h);
        let down = 0;
        legs.forEach((p, i) => {
          const u = still ? 1 : Math.min(1, Math.max(0, (t - t0 - i * each) / fall));
          if (u <= 0) return;
          if (u >= 1) down++;
          c.save();
          c.translate(p.x, -size + (p.y + size) * u * u);
          c.rotate(p.turn + (1 - u) * 2.4);
          c.drawImage(im, -size / 2, -tall / 2, size, tall);
          c.restore();
        });
        if (!still && down > landed) sound.cue("leg");
        landed = down;
        if (down < legs.length) raf = requestAnimationFrame(step);
        else first.current = false;
      };
      raf = requestAnimationFrame(step);
    };
    im.onload = run;
    im.src = `${IMG}/leg.webp`;
    let width = 0;
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (width && width !== el.clientWidth && im.complete) {
        first.current = false;
        cancelAnimationFrame(raf);
        run();
      }
      width = el.clientWidth;
    });
    watch?.observe(el);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      watch?.disconnect();
    };
  }, [count, seed]);
  return <canvas ref={ref} className="sc-pile" aria-hidden="true" />;
}

export default function Bill({
  game, leg, onLeg, onBack, onAgain, fresh, headingRef,
}: {
  game: Game;
  leg: number;
  onLeg: (n: number) => void;
  onBack: () => void;
  onAgain: () => void;
  /** 剛按收手進來的，演一次出單；重新整理回來就直接看結果 */
  fresh: boolean;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const sum = useMemo(() => sumUp(game), [game]);
  const rows = useMemo(() => rowsOf(game.slips), [game]);
  const seed = useMemo(() => seedOf(game), [game]);
  const legs = legsFor(sum.net, leg);
  const said = verdict(sum.net, legs);
  const paper = useRef<HTMLDivElement>(null);
  const crowd = useMemo(() => crowdOf(byTicket(game)), [game]);
  const [drawn, setDrawn] = useState<{ of: string; url: string; file: File } | "fail" | null>(null);
  // 改了雞腿價錢，舊的圖就不算數，等新的畫好
  const want = `${seed}:${leg}`;
  const card = drawn && drawn !== "fail" && drawn.of === want ? drawn : null;
  const [stuck, setStuck] = useState(false);
  const [peek, setPeek] = useState(false);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState<boolean | null>(null);
  const [play] = useState(fresh);
  const saveButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!play || calm()) return;
    const a = setTimeout(() => sound.cue("stamp"), 2650);
    return () => clearTimeout(a);
  }, [play]);

  // 分享圖先畫好。iPhone 的分享選單要在按下去的當下就有檔案
  useEffect(() => {
    let live = true, url = "";
    const wait = setTimeout(async () => {
      try {
        const text = getComputedStyle(document.body).fontFamily;
        const display = paper.current ? getComputedStyle(paper.current).getPropertyValue("--sc-display-stack") || text : text;
        const el = await drawCard(game, leg, crowd.lose, { display, text });
        const b = await new Promise<Blob | null>((ok) => el.toBlob(ok, "image/png"));
        if (!live) return;
        if (!b) throw new Error("no image");
        url = URL.createObjectURL(b);
        setDrawn({ of: `${seed}:${leg}`, url, file: new File([b], FILE_NAME, { type: "image/png" }) });
      } catch {
        if (live) setDrawn("fail");
      }
    }, 400);
    return () => {
      live = false;
      clearTimeout(wait);
      if (url) URL.revokeObjectURL(url);
    };
  }, [game, leg, seed, crowd]);

  useEffect(() => {
    if (!peek) return;
    const back = saveButton.current;
    closeButton.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPeek(false);
      if (e.key !== "Tab") return;
      // 焦點留在這個視窗裡，不要跑到後面看不見的地方
      const all = [...(closeButton.current?.parentElement?.querySelectorAll<HTMLElement>("a, button") ?? [])];
      const to = all[(all.indexOf(document.activeElement as HTMLElement) + (e.shiftKey ? all.length - 1 : 1)) % all.length];
      e.preventDefault();
      to?.focus();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      back?.focus();
    };
  }, [peek]);

  const canFile = () => !!card && !!navigator.canShare?.({ files: [card.file] });
  const text = shareText(game, leg, crowd.lose);

  async function send() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(canFile() ? { files: [card!.file], text: `${text} ${PAGE_URL}` } : { text: `${text} ${PAGE_URL}` });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    setNote((await copyText(`${text} ${PAGE_URL}`)) ? "文字和網址複製好了，貼給朋友就行。" : `這裡不能自動複製，網址是 ${PAGE_URL}`);
  }

  async function copyRows() {
    const head = "序號\t票面\t第幾本\t第幾張\t花\t拿回\t這張輸贏\t累計輸贏";
    const body = rows.map((r, i) => [i + 1, ticketOf(r.id).name, r.book, r.no, r.price, r.prize, r.net, r.total].join("\t"));
    setCopied(await copyText([`${FAKE}`, head, ...body].join("\n")));
  }

  return (
    <div className={`sc-bill${play ? " is-play" : ""}`}>
      <p className="sc-bill-nav">
        <button type="button" onClick={onBack} className="sc-link">
          <ArrowLeft size={16} aria-hidden="true" />
          按錯了，回去看票
        </button>
      </p>
      <div className="sc-slot" aria-hidden="true" />
      <div ref={paper} className="sc-paper" data-testid="bill">
        <div className="sc-paper-in">
          <p className="sc-fake">{FAKE}</p>
          <h1 ref={headingRef} tabIndex={-1}>
            {said.head}
          </h1>
          <ul className="sc-lines">
            {byTicket(game).map((l) => (
              <li key={l.id}>
                <span>
                  「{ticketOf(l.id).name}」{money(ticketOf(l.id).price)} × {l.count} 張
                </span>
                <span>{money(l.spent)}</span>
              </li>
            ))}
          </ul>
          <dl className="sc-sum">
            <div>
              <dt>模擬花費</dt>
              <dd data-testid="spent">{money(sum.spent)}</dd>
            </div>
            <div>
              <dt>拿回</dt>
              <dd data-testid="back">{money(sum.back)}</dd>
            </div>
            <div className={`is-net${sum.net < 0 ? " is-down" : ""}${Math.abs(sum.net) >= 1_000_000 ? " is-long" : ""}`}>
              <dt>輸贏</dt>
              <dd data-testid="net">{signed(sum.net)}</dd>
            </div>
          </dl>
          {sum.net > 0 && (
            <p className="sc-others">
              {othersParts(crowd.lose).map((t) => (
                <span key={t}>{t}</span>
              ))}
            </p>
          )}
          <p className="sc-mix">
            {KINDS.filter((k) => sum[k] > 0).map((k, i, all) => (
              <span key={k}>
                {KIND_NAME[k]} {sum[k]} 張{i < all.length - 1 && "、"}
              </span>
            ))}
          </p>
          <div className="sc-legs">
            <p className="sc-legs-big">{said.legs}</p>
            {sum.net !== 0 && (
              <p className="sc-leg-price">
                <button type="button" onClick={() => onLeg(leg - LEG.step)} disabled={leg <= LEG.min} aria-label="雞腿便宜 5 元">
                  <Minus size={18} aria-hidden="true" />
                </button>
                <span aria-live="polite">一支用 {money(leg)} 算</span>
                <button type="button" onClick={() => onLeg(leg + LEG.step)} disabled={leg >= LEG.max} aria-label="雞腿貴 5 元">
                  <Plus size={18} aria-hidden="true" />
                </button>
              </p>
            )}
            <div className="sc-scene">
              <LegPile count={sum.net === 0 ? 0 : legs} seed={seed} play={play} />
              {/* eslint-disable-next-line @next/next/no-img-element -- 疊在畫布上的插圖 */}
              <img src={`${IMG}/cat-leg.webp`} alt="布偶貓抱著一支大雞腿，閉著眼睛很滿足" width={426} height={560} />
              {legs > MAX_LEGS && <span className="sc-too-many">畫不下了</span>}
              <p className="sc-stamp">
                {stampOf(sum.net)[0]}
                <br />
                {stampOf(sum.net)[1]}
              </p>
            </div>
            <p className="sc-tail">{said.tail}</p>
          </div>
        </div>
      </div>

      <div className="sc-acts is-bill">
        <button ref={saveButton} type="button" className="sc-btn is-main" onClick={() => (setStuck(false), setPeek(true))}>
          <Download size={19} aria-hidden="true" />
          存帳單圖
        </button>
        <button type="button" className="sc-btn" onClick={send}>
          <Send size={18} aria-hidden="true" />
          傳給朋友
        </button>
      </div>
      <p className="sc-note" aria-live="polite">
        {note}
      </p>
      <p className="sc-again">
        <button type="button" onClick={onAgain} className="sc-link">
          <RotateCcw size={16} aria-hidden="true" />
          清掉，從頭再來
        </button>
      </p>

      <CrowdChart game={game} crowd={crowd} />

      <details className="sc-card sc-rows">
        <summary>逐張紀錄，{rows.length} 張</summary>
        <p>每一張花多少、拿回多少都在這裡，可以自己加一次。</p>
        <p>
          <button type="button" className="sc-link is-dark" onClick={copyRows}>
            <Copy size={16} aria-hidden="true" />
            <span aria-live="polite">{copied ? "複製好了，可以貼進試算表" : copied === null ? "複製整張表" : "這裡不能複製，下面的表可以截圖"}</span>
          </button>
        </p>
        <div className="sc-scroll" tabIndex={0} role="region" aria-label="逐張紀錄">
          <table>
            <thead>
              <tr>
                <th scope="col">哪一張</th>
                <th scope="col">花</th>
                <th scope="col">拿回</th>
                <th scope="col">累計輸贏</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <th scope="row">
                    {i + 1}. {ticketOf(r.id).name}
                    <small>
                      第 {r.book} 本第 {r.no} 張
                    </small>
                  </th>
                  <td>{r.price.toLocaleString("en-US")}</td>
                  <td>{r.prize.toLocaleString("en-US")}</td>
                  <td>{signed(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {peek && (
        <div className="sc-peek" role="dialog" aria-modal="true" aria-label="帳單圖">
          <div className="sc-peek-in">
            {card ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element -- 現場畫好的圖 */}
                <img src={card.url} width={CARD.w} height={CARD.h} alt={`模擬帳單：${text}`} />
                <p role="status">{stuck ? "這個 App 裡面不能下載。長按圖片，或直接截圖。" : "長按圖片就能存，存不了就截圖。電腦按下載。"}</p>
              </>
            ) : (
              <p role="status">{drawn === "fail" ? "這支手機畫不出圖。關掉之後，直接截帳單也可以。" : "正在畫圖，等一下就好。"}</p>
            )}
            <div className="sc-acts">
              {card && (
                <a
                  className="sc-btn is-main"
                  href={card.url}
                  download={FILE_NAME}
                  onClick={(e) => {
                    if (!inApp()) return;
                    e.preventDefault();
                    setStuck(true);
                  }}
                >
                  <Download size={19} aria-hidden="true" />
                  下載
                </a>
              )}
              <button ref={closeButton} type="button" className="sc-btn" onClick={() => setPeek(false)}>
                <X size={19} aria-hidden="true" />
                關掉
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
