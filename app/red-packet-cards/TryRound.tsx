"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RotateCcw } from "lucide-react";
import CARDS from "./cards.json";
import { calm } from "./device";
import Download from "./Download";
import { IMG } from "./info";
import Phrases from "./Phrases";
import { AGAIN, LESS, MORE, PEOPLE, REAL_MOM, SAME, TAKE, TONES, TRANSLATE, TRANSLATED, type Tone } from "./lines";
import { DECK, POT, YOU, YOUNGEST, act, draw, ending, leftOf, newRound, share, shuffled, type CardId, type Move, type Round } from "./round";
import { SOUNDS } from "./sound";
import { SoundButton, useGameSound } from "./sound/SoundButton";

type Say = { seat: number; text: string; tone?: Tone };
type Game = {
  round: Round;
  /** 錢正在飛，飛完就換成這個 */
  after: Round | null;
  moves: Move[];
  says: Say[];
  /** 剛剛發生什麼事 */
  note: string;
  tones: Tone[];
};

const FLY_MS = 700;
const never = () => () => {};
/** 桌上的位置，百分比 */
const SPOT = { seats: [[50, 84], [14, 49], [50, 17], [86, 49]], pot: [39, 50] };
const spot = (x: number | "pot") => (x === "pot" ? SPOT.pot : SPOT.seats[x]);
const name = (seat: number) => PEOPLE[seat].name;
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const cardOf = (id: CardId) => CARDS.cards.find((c) => c.id === id)!;
const hostOf = (id: CardId) => CARDS.hosts[cardOf(id).cat as keyof typeof CARDS.hosts];

const Coins = ({ n }: { n: number }) => (
  <span className="rpc-coins" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>
);

/** 牌面就是印出來的那張。底下墊著文字，圖還沒到也能玩 */
export function CardFace({ id }: { id: CardId }) {
  const c = cardOf(id), h = hostOf(id);
  return (
    <div className="rpc-card">
      <p className="rpc-card-top">{h.name}・{h.gate}</p>
      <h3>{c.title}</h3>
      <p>{c.text}</p>
      {"note" in c && c.note ? <p className="rpc-card-note">{c.note}</p> : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- 靜態匯出沒有圖片最佳化，尺寸也已經備好 */}
      <img src={`${IMG}/cut-${id}.webp`} alt="" width={560} height={823} draggable={false} />
    </div>
  );
}

/** 交換完，誰變多、誰變少、誰講話 */
function afterSwap(before: number[], now: number[], seats: number[]): Say[] {
  const diff = seats.map((s) => ({ s, d: now[s] - before[s] }));
  const up = diff.reduce((a, b) => (b.d > a.d ? b : a)), down = diff.reduce((a, b) => (b.d < a.d ? b : a));
  if (!up.d) return [{ seat: seats[0], text: SAME[seats[0]] }];
  return [{ seat: up.s, text: MORE[up.s] }, { seat: down.s, text: LESS[down.s] }];
}

export default function TryRound() {
  const [g, setG] = useState<Game | null>(null);
  const sound = useGameSound(SOUNDS);
  // 網路慢的時候，畫面會比程式早到。還按不動就先說準備中
  const ready = useSyncExternalStore(never, () => true, () => false);
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLParagraphElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // 下一顆按鈕會出現在同一個位置。剛換畫面的一小段時間不收，連點兩下才不會跳過整張牌（鍵盤按的 detail 是 0，不用擋）
  const quiet = useRef(0);
  const tooSoon = (e: React.MouseEvent) => e.detail > 0 && e.timeStamp < quiet.current;
  const settle = () => { quiet.current = performance.now() + 400; };

  // 錢飛到了，才輪下一位
  useEffect(() => {
    if (!g?.after) return;
    const t = setTimeout(() => {
      quiet.current = performance.now() + 400;
      setG((p) => (p?.after ? { ...p, round: p.after, after: null, moves: [] } : p));
    }, calm() ? 0 : FLY_MS);
    return () => clearTimeout(t);
  }, [g]);

  const r = g?.round;
  const step = r ? `${r.stage}${r.card ?? ""}${r.who}${r.deck.length}` : "";
  const flying = !!g?.after;
  // 按鈕換掉之後，鍵盤的位置跟著到新的提示，不會掉回頁首
  useEffect(() => {
    if (step && document.activeElement === document.body) (head.current ?? panel.current)?.focus({ preventScroll: true });
  }, [step, flying]);
  useEffect(() => {
    if (r?.stage === "end") sound.end("end");
  }, [r?.stage, sound]);

  function start(e: React.MouseEvent) {
    if (tooSoon(e)) return;
    settle();
    sound.start();
    for (const id of DECK) new window.Image().src = `${IMG}/cut-${id}.webp`;
    setG({ round: newRound(shuffled()), after: null, moves: [], says: [], note: "每人先拿 1 份，中間還有 8 份。", tones: [] });
    const at = box.current?.getBoundingClientRect();
    if (at && (at.top < 64 || at.bottom > window.innerHeight)) box.current?.scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" });
  }

  function drawCard(e: React.MouseEvent) {
    if (!g || g.after || g.round.stage !== "draw" || tooSoon(e)) return;
    settle();
    sound.press();
    setG({ ...g, round: draw(g.round), says: [], note: "", tones: [] });
  }

  function play(e: React.MouseEvent, { partner, skip = false, says, note }: { partner?: number; skip?: boolean; says?: Say[]; note?: string } = {}) {
    if (!g || g.after || g.round.stage !== "act" || !g.round.card || tooSoon(e)) return;
    const { who, card, piles } = g.round;
    const { round, moves } = act(g.round, { partner, skip });
    const me = name(who);
    let said = says ?? [], did = note ?? "";
    if (!note) {
      if (card === "yuzu1" && !moves.length) {
        said = [{ seat: who, text: AGAIN[who] }];
      } else if (card === "nian1") {
        said = afterSwap(piles, round.piles, [who, leftOf(who)]);
        did = `${me}和${name(leftOf(who))}全部交換。`;
      } else if (card === "nian4") {
        said = afterSwap(piles, round.piles, [who, leftOf(who), leftOf(leftOf(who)), leftOf(leftOf(leftOf(who)))]);
        did = "全桌往左傳一輪。";
      } else {
        said = [{ seat: who, text: TAKE[who] }];
        did = `${me}拿到 ${moves[0].n} 份。`;
      }
    }
    if (moves.length) sound.play(card === "nian1" || card === "nian4" ? "special" : "good");
    else sound.press();
    setG({ round: g.round, after: round, moves, says: said, note: did, tones: [] });
  }

  function tone(e: React.MouseEvent, t: (typeof TONES)[number]) {
    if (!g || g.after || g.round.card !== "manni6" || tooSoon(e)) return;
    if (g.tones.length === TONES.length - 1 && !g.tones.includes(t.id)) settle(); // 接下來「演完了」會冒出來
    sound.press();
    const who = g.round.who;
    const text = t.id === "mom" && name(who) === "媽媽" ? REAL_MOM : t.say;
    setG({ ...g, says: [{ seat: who, text, tone: t.id }], tones: g.tones.includes(t.id) ? g.tones : [...g.tones, t.id] });
  }

  function shareRest(e: React.MouseEvent) {
    if (!g || g.after || g.round.stage !== "share" || tooSoon(e)) return;
    sound.play("good");
    const { round, moves } = share(g.round);
    setG({ ...g, after: round, moves, says: [], note: `中間的 ${g.round.pot} 份分完了。`, tones: [] });
  }

  // 錢飛出去的那一刻，原本的位置先扣掉
  const out = (from: number | "pot") => g?.moves.filter((m) => m.from === from).reduce((n, m) => n + m.n, 0) ?? 0;
  const pot = (r ? r.pot : POT) - out("pot");
  const piles = (r ? r.piles : [0, 0, 0, 0]).map((n, i) => n - out(i));
  const card = !flying && r?.stage === "act" ? r.card : null;
  const showing = r && !flying;
  const drawn = r ? DECK.length - r.deck.length : 0;

  return (
    <div ref={box} className="rpc-game" data-on={g ? "" : undefined}>
      <div className="rpc-bar">
        <span>{g ? (r?.stage === "end" ? "玩完一輪了" : `抽了 ${drawn}/${DECK.length} 張`) : "4 個人、6 張牌、12 份加碼金"}</span>
        <SoundButton sound={sound} className="rpc-sound" />
      </div>

      <div className="rpc-table">
        <div className="rpc-felt" />
        {PEOPLE.map((p, i) => (
          <div key={p.name} className="rpc-seat" data-seat={i} data-turn={(r && r.stage !== "end" && r.stage !== "share" && r.who === i) || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 小圖，尺寸已經備好 */}
            <img src={p.face} alt="" width={192} height={192} draggable={false} />
            <b>{p.name}</b>
            <span className="rpc-pile">{r ? <><Coins n={piles[i]} />{piles[i]} 份</> : "等開始"}</span>
          </div>
        ))}
        <div className="rpc-pot">
          <Coins n={pot} />
          <b>中間 {pot} 份</b>
        </div>
        <button type="button" className="rpc-deck" onClick={drawCard} disabled={!showing || r?.stage !== "draw"} aria-label={`牌堆，還有 ${r ? r.deck.length : DECK.length} 張。按一下抽牌`} data-n={r ? r.deck.length : DECK.length}>
          <span>紅包<br />抽抽牌</span>
        </button>
        {g?.moves.map((m, i) => m.n > 0 && (
          <span
            key={`${drawn}-${i}`}
            className="rpc-fly"
            aria-hidden="true"
            style={{ "--fx": `${spot(m.from)[0]}%`, "--fy": `${spot(m.from)[1]}%`, "--tx": `${spot(m.to)[0]}%`, "--ty": `${spot(m.to)[1]}%` } as React.CSSProperties}
          >
            {m.n} 份
          </span>
        ))}
        {card && <div className="rpc-open" key={card}><CardFace id={card} /></div>}
        {g?.says.map((s, i) => <p key={`${step}${s.seat}${s.text}${i}`} className="rpc-say" data-seat={s.seat} data-tone={s.tone}><span className="sr-only">{name(s.seat)}說：</span>{s.text}</p>)}
      </div>

      <div ref={panel} tabIndex={-1} className="rpc-panel">
        <p role="status" className="rpc-note">{g?.note ?? ""}</p>
        {!g && (
          <>
            <p className="rpc-ask">先玩一輪，再決定要不要印。</p>
            <button type="button" className="rpc-btn rpc-btn-red" onClick={start} disabled={!ready}>{ready ? "開始玩一輪" : "準備中…"}</button>
            <p className="rpc-hint"><Phrases>約 1 分鐘。按了才有聲音，右上角可以關。</Phrases></p>
          </>
        )}
        {showing && r.stage === "draw" && (
          <>
            <p ref={head} tabIndex={-1} className="rpc-ask">{r.again ? `${name(r.who)}再抽一張` : r.who === YOU ? "輪到你了" : `輪到${name(r.who)}，你幫忙翻`}</p>
            <button type="button" className="rpc-btn rpc-btn-red" onClick={drawCard}>{r.who === YOU ? "抽一張" : `幫${name(r.who)}抽一張`}</button>
          </>
        )}
        {showing && r.card && <Act key={step} g={g} head={head} play={play} tone={tone} />}
        {showing && r.stage === "share" && (
          <>
            <p ref={head} tabIndex={-1} className="rpc-ask">牌抽完了，中間還剩 {r.pot} 份</p>
            <button type="button" className="rpc-btn rpc-btn-red" onClick={shareRest}>從{name(YOUNGEST)}開始，一人一份</button>
          </>
        )}
        {showing && r.stage === "end" && (
          <>
            <p ref={head} tabIndex={-1} className="rpc-ask">{ending(r.piles, PEOPLE.map((p) => p.name)).map((t) => <span key={t}>{t}</span>)}</p>
            <p className="rpc-hint"><Phrases>{`${r.piles.map((n, i) => `${name(i)} ${n}`).join("、")}，加起來剛好 ${POT} 份。`}</Phrases></p>
            <Download brief />
            <button type="button" className="rpc-btn rpc-btn-line" onClick={start}><RotateCcw size={18} aria-hidden="true" />再玩一輪</button>
          </>
        )}
      </div>
    </div>
  );
}

type Play = (e: React.MouseEvent, o?: { partner?: number; skip?: boolean; says?: Say[]; note?: string }) => void;
/** 牌翻開之後，照牌上寫的做 */
function Act({ g, head, play, tone }: { g: Game; head: React.RefObject<HTMLParagraphElement | null>; play: Play; tone: (e: React.MouseEvent, t: (typeof TONES)[number]) => void }) {
  const { who, card, piles, deck } = g.round;
  const me = name(who), left = leftOf(who);
  const go = (label: string) => <button type="button" className="rpc-btn rpc-btn-red" onClick={(e) => play(e)}>{label}</button>;
  const skip = <button type="button" className="rpc-skip" onClick={(e) => play(e, { skip: true, says: [{ seat: who, text: "新年快樂。" }], note: `${me}說了新年快樂，拿 1 份。` })}>不想演，說「新年快樂」</button>;
  const ask = (text: string) => <p ref={head} tabIndex={-1} className="rpc-ask">{text}</p>;

  if (card === "jia2") return <>{ask(`${me}抽到「拿 2 份」`)}{go("從中間拿 2 份")}</>;
  if (card === "nian1") return <>{ask(`${me}有 ${piles[who]} 份，${name(left)}有 ${piles[left]} 份`)}{go("全部交換")}</>;
  if (card === "nian4") return <>{ask("每個人都推給左邊的人")}{go("一、二、三，推！")}</>;
  if (card === "yuzu1") return deck.length ? <>{ask(`${me}可以再抽一張`)}{go("好，再抽")}</> : <>{ask("這是最後一張，沒牌可抽了")}{go("改從中間拿 1 份")}</>;
  if (card === "manni2" && who === YOU) {
    return (
      <>
        {ask("喵喵，喵喵喵。你要跟誰拜年？")}
        <div className="rpc-picks">
          {[1, 2, 3].map((p) => (
            <button key={p} type="button" className="rpc-btn rpc-btn-line" onClick={(e) => play(e, { partner: p, says: [{ seat: YOU, text: "喵喵，\n喵喵喵。" }, { seat: p, text: pick(TRANSLATED[p]) }], note: `你和${name(p)}各拿 1 份。` })}>{name(p)}</button>
          ))}
        </div>
        {skip}
      </>
    );
  }
  if (card === "manni2") {
    return (
      <>
        {ask(`${me}對你喵喵喵，你來翻譯`)}
        <div className="rpc-picks" data-long="">
          {TRANSLATE[who].map((t) => (
            <button key={t.say} type="button" className="rpc-btn rpc-btn-line" onClick={(e) => play(e, { partner: YOU, says: [{ seat: YOU, text: t.say }, { seat: who, text: t.back }], note: `${me}和你各拿 1 份。` })}>{t.say.replace("\n", "")}</button>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      {ask(who === YOU ? "三種口氣都按按看" : `三種口氣都按按看，${me}來演`)}
      <div className="rpc-picks">
        {TONES.map((t) => <button key={t.id} type="button" className="rpc-btn rpc-btn-line" aria-pressed={g.tones.includes(t.id)} onClick={(e) => tone(e, t)}>{t.label}</button>)}
      </div>
      {g.tones.length === TONES.length ? go("演完了，拿 1 份") : skip}
    </>
  );
}
