"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause } from "lucide-react";
import { AGONG_SRC, AMA, ARM_SRC, EYES, amaSrc, catSrc, dishSrc, type AmaLook, type CatLook } from "./art";
import { GRACE_MS, LIVES, ROUND_MS, SLOTS, agongLine, isOver, isPosing, isReaching, type Game, type Input } from "./game";
import { DISHES } from "./lines";
import type { PauseReason } from "./OfferingCat";
import { Say } from "./Say";
import { useArrived } from "./screen";
import { SoundButton } from "./sound/SoundButton";
import type { GameSound } from "./sound/game-sound";

type Props = {
  game: Game;
  liveRef: React.RefObject<Game | null>;
  inputRef: React.RefObject<Input>;
  /** 每一格畫面叫一次，直接搬動手和供品，不經過 React */
  paintRef: React.RefObject<(g: Game) => void>;
  paused: PauseReason | null;
  coach: boolean;
  sound: GameSound;
  onPause: (why: PauseReason) => void;
  onResume: () => void;
  onQuit: () => void;
};

/** 每個階段阿嬤是什麼表情。念的時候嘴巴會動 */
function amaLook(g: Game): AmaLook {
  switch (g.phase) {
    case "pray": return "pray";
    case "hint": return "hint";
    case "ring": return "look";
    case "phone": return "phone";
    case "caught":
    case "out": return "shout";
    case "end": return g.since > 900 ? "joy" : "pray";
    default: return "look";
  }
}

export default function Play({ game, liveRef, inputRef, paintRef, paused, coach, sound, onPause, onResume, onQuit }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const arm = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const ember = useRef<HTMLElement>(null);
  const eyes = useRef<HTMLDivElement>(null);
  const box = useRef({ w: 1, h: 1, table: 1, home: 1, eye: 1 });
  const [aim, setAim] = useState<number | null>(null);
  /** 用鍵盤玩的人要看得到現在選哪一盤；用手指的不用 */
  const [keys, setKeys] = useState(false);
  const [faceHere, lookArt] = useArrived();
  const [pops, setPops] = useState<{ id: number; text: string; big: boolean }[]>([]);
  const popId = useRef(0);
  const goOn = useRef<HTMLButtonElement>(null);
  /** 暫停跳出來時手指還按著，放開會剛好按到底下的按鈕。要在這個畫面上重新按才算；鍵盤按的 detail 是 0 */
  const fresh = useRef(false);
  const really = (e: React.MouseEvent, act: () => void) => {
    if (fresh.current || e.detail === 0) act();
  };

  const place = useCallback((g: Game) => {
    const { w, table, home, eye } = box.current;
    const x = g.paw.x * w;
    const y = home + (table - home) * g.paw.y;
    // 手從貓的肩膀後面伸出來：往左拿就從左肩，往右拿就從右肩
    const x0 = (0.5 + Math.max(-0.12, Math.min(0.12, (g.paw.x - 0.5) * 0.9))) * w;
    if (arm.current) {
      const dx = x - x0;
      const dy = y - home;
      const len = Math.hypot(dx, dy);
      arm.current.style.height = `${len.toFixed(1)}px`;
      arm.current.style.transform = `translate(${x0.toFixed(1)}px, ${(home - len).toFixed(1)}px) translateX(-50%) rotate(${Math.atan2(dx, -dy).toFixed(4)}rad)`;
      arm.current.style.opacity = len < 8 ? "0" : "1";
    }
    if (plate.current) plate.current.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    // 阿嬤的黑眼珠盯著那隻手
    if (eyes.current) {
      const [ex, ey] = [x - w / 2, y - eye];
      const far = Math.max(1, Math.hypot(ex, ey));
      eyes.current.style.setProperty("--ex", (ex / far).toFixed(3));
      eyes.current.style.setProperty("--ey", (ey / far).toFixed(3));
    }
    if (ember.current) ember.current.style.transform = `scaleX(${Math.max(0, 1 - g.t / ROUND_MS).toFixed(4)})`;
  }, []);

  // 量舞台：桌面在哪裡、手從哪裡伸出來
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const t = el.querySelector<HTMLElement>(".oc-table")!.getBoundingClientRect();
      const c = el.querySelector<HTMLElement>(".oc-cat")!.getBoundingClientRect();
      const a = el.querySelector<HTMLElement>(".oc-ama")!.getBoundingClientRect();
      box.current = { w: r.width, h: r.height, table: t.top - r.top + r.height * 0.012, home: c.top - r.top + c.height * 0.5, eye: a.top - r.top + a.height * EYES.y };
      if (liveRef.current) place(liveRef.current);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [liveRef, place]);

  useEffect(() => {
    paintRef.current = (g) => {
      place(g);
      if (g.cues.includes("eat") || g.cues.includes("eat-big")) {
        const big = g.cues.includes("eat-big");
        const got = g.bites - lastBites.current;
        popId.current += 1;
        const id = popId.current;
        setPops((p) => [...p.slice(-2), { id, text: `吃到 ${got} 口`, big }]);
        window.setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 900);
      }
      lastBites.current = g.bites;
    };
    if (liveRef.current) place(liveRef.current);
    return () => {
      paintRef.current = () => {};
    };
  }, [liveRef, paintRef, place]);
  const lastBites = useRef(game.bites);

  /** 手指在哪一盤上面。那一盤空了就挑旁邊最近的 */
  const slotAt = useCallback(
    (clientX: number) => {
      const el = stage.current;
      const g = liveRef.current;
      if (!el || !g) return null;
      const r = el.getBoundingClientRect();
      const x = (clientX - r.left) / r.width;
      let best: number | null = null;
      SLOTS.forEach((s, i) => {
        if (g.slots[i] && (best === null || Math.abs(s - x) < Math.abs(SLOTS[best] - x))) best = i;
      });
      return best;
    },
    [liveRef],
  );

  // 手指：按住就伸，放開就停
  const fingers = useRef(new Set<number>());
  const press = useCallback(
    (e: React.PointerEvent) => {
      if (paused || (e.target as HTMLElement).closest("button, a")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      fingers.current.add(e.pointerId);
      const slot = slotAt(e.clientX);
      inputRef.current = { hold: true, slot };
      setAim(slot);
      setKeys(false);
      sound.play("press");
    },
    [inputRef, paused, slotAt, sound],
  );
  const drag = useCallback(
    (e: React.PointerEvent) => {
      if (!fingers.current.has(e.pointerId) || !inputRef.current.hold || liveRef.current?.carry) return;
      const slot = slotAt(e.clientX);
      if (slot !== inputRef.current.slot) {
        inputRef.current = { hold: true, slot };
        setAim(slot);
      }
    },
    [inputRef, liveRef, slotAt],
  );
  useEffect(() => {
    const up = (e: PointerEvent) => {
      fingers.current.delete(e.pointerId);
      if (!fingers.current.size) inputRef.current = { ...inputRef.current, hold: false };
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [inputRef]);
  useEffect(() => {
    if (paused) {
      fingers.current.clear();
      fresh.current = false;
      goOn.current?.focus({ preventScroll: true });
    }
  }, [paused]);

  // 鍵盤：左右選盤子，按住空白鍵伸手
  const at = useRef(1);
  useEffect(() => {
    if (paused) {
      const back = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !e.repeat) onResume();
      };
      window.addEventListener("keydown", back);
      return () => window.removeEventListener("keydown", back);
    }
    const GO = [" ", "Enter", "ArrowUp"];
    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onPause("manual");
      if ((e.target as HTMLElement).closest?.("button, a")) {
        if (e.key === " " || e.key === "Enter") return;
      }
      const g = liveRef.current;
      if (!g) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const d = e.key === "ArrowLeft" ? 3 : 1;
        for (let i = 0; i < 4; i++) {
          at.current = (at.current + d) % 4;
          if (g.slots[at.current]) break;
        }
        inputRef.current = { ...inputRef.current, slot: at.current };
        setAim(at.current);
        setKeys(true);
      } else if (GO.includes(e.key)) {
        e.preventDefault();
        if (e.repeat) return;
        if (!g.slots[at.current]) at.current = Math.max(0, g.slots.findIndex(Boolean));
        inputRef.current = { hold: true, slot: at.current };
        setAim(at.current);
        setKeys(true);
        sound.play("press");
      }
    };
    const up = (e: KeyboardEvent) => {
      if (GO.includes(e.key)) inputRef.current = { ...inputRef.current, hold: false };
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [inputRef, liveRef, onPause, onResume, paused, sound]);

  const face = amaLook(game);
  /** 睜眼那一刻起，手停在半空中就是招財貓 */
  const lucky = game.phase === "look" && isPosing(game);
  const ducking = game.phase === "caught" || game.phase === "out";
  const cat: CatLook = lucky ? "still" : game.phase === "end" ? "polite" : "sneak";
  const secs = Math.max(0, Math.ceil((ROUND_MS - game.t) / 1000));
  // 手沒伸出去就不用喊放開
  const alarm = game.phase === "hint" || (game.phase === "look" && game.since < GRACE_MS);
  const tip = !coach || ducking ? null : alarm ? (isReaching(game) ? "放開！" : null) : game.lucky === 1 && lucky ? "你現在是招財貓，不要動" : !game.eaten.length && !game.carry && game.phase === "pray" ? "按住一盤，手就伸過去" : game.carry && !game.eaten.length && game.phase === "pray" ? "繼續按住，就會拿回來" : null;

  return (
    <div className="oc-play" onPointerDown={press} onPointerMove={drag} onContextMenu={(e) => e.preventDefault()} data-phase={game.phase} data-keys={keys || undefined}>
      <div className="oc-stage" ref={stage} inert={!!paused}>
        <div className="oc-door" aria-hidden="true"><i>大家平安</i><i>貓也平安</i></div>
        {game.agong > 0 && (
          <div className="oc-agong">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={AGONG_SRC} alt="阿公從旁邊探頭" />
          </div>
        )}
        {game.agong > 0 && tip !== "放開！" && <p className="oc-agong-say"><Say text={agongLine(game)} /></p>}
        <div className="oc-ama" data-face={face}>
          {AMA.map((k) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={k} src={amaSrc(k)} alt="" data-on={k === face || undefined} data-k={k} draggable={false} {...(k === "look" ? lookArt : null)} />
          ))}
          <div className="oc-eyes" ref={eyes} data-on={(face === "look" && faceHere) || undefined}>
            {EYES.x.map((x) => <i key={x} style={{ left: `${x * 100}%`, top: `${EYES.y * 100}%` }} />)}
          </div>
        </div>
        <div className="oc-table" />
        <Burner left={1 - Math.floor((game.t / ROUND_MS) * 12) / 12} />
        <div className="oc-dishes">
          {SLOTS.map((x, i) => {
            const d = game.slots[i];
            return (
              <div key={i} className="oc-slot" style={{ left: `${x * 100}%` }} data-aim={aim === i || undefined}>
                <i />
                {d && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={d} src={dishSrc(d)} alt={DISHES[d].name} style={{ width: `calc(${DISHES[d].size} * var(--u))` }} draggable={false} />
                )}
              </div>
            );
          })}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="oc-arm" ref={arm} data-charm={game.charm || undefined}><img src={ARM_SRC} alt="" draggable={false} /></div>
        <div className="oc-plate" ref={plate}>
          {game.carry && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={dishSrc(game.carry.dish)} alt="" style={{ width: `calc(${DISHES[game.carry.dish].size} * var(--u))` }} draggable={false} />
          )}
        </div>
        <div className="oc-cat" data-lucky={lucky || undefined} data-duck={ducking || undefined} data-eat={pops.length > 0 || undefined}>
          {(["sneak", "still", "polite"] as const).map((k) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={k} src={catSrc(k)} alt="" data-on={k === cat || undefined} data-k={k} draggable={false} />
          ))}
        </div>
        {lucky && <div className="oc-shine" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div>}
        {pops.map((p) => <b key={p.id} className="oc-pop" data-big={p.big || undefined}>{p.text}</b>)}
        {game.phase === "end" && <Blocks />}
        {tip && <p className="oc-tip" key={tip} data-now={tip === "放開！" ? (game.paw.x < 0.5 ? "right" : "left") : undefined}>{tip}</p>}
        <p className="oc-say" data-kind={game.phase} key={game.line}><Say text={game.line} /></p>
      </div>

      <div className="oc-hud" inert={!!paused}>
        <p className="oc-bites">吃<b>{game.bites}</b>口</p>
        <div className="oc-time">
          <div className="oc-incense" role="img" aria-label={`香還剩 ${secs} 秒`}><i ref={ember} /></div>
          <p aria-label={`被抓 ${game.caught} 次，三次就要去陽台`}>
            {Array.from({ length: LIVES }, (_, i) => (
              <svg key={i} viewBox="0 0 24 22" data-gone={i < game.caught || undefined} aria-hidden="true">
                <path d="M12 9.5c3.6 0 7 3.3 7 6.8 0 2.3-1.700 3.700-3.900 3.700-1.300 0-2-.6-3.100-.6s-1.800.6-3.100.6C6.700 20 5 18.600 5 16.300c0-3.500 3.400-6.800 7-6.800z" />
                <circle cx="4" cy="10" r="2.500" /><circle cx="8.700" cy="4.800" r="2.700" /><circle cx="15.300" cy="4.800" r="2.700" /><circle cx="20" cy="10" r="2.500" />
              </svg>
            ))}
            {game.charm && !isOver(game) && <em><span>下一盤 </span>×2</em>}
          </p>
        </div>
        <SoundButton sound={sound} className="oc-round" />
        <button type="button" className="oc-round" onClick={() => onPause("manual")} aria-label="暫停"><Pause size={20} aria-hidden="true" /></button>
      </div>

      {paused && (
        <div className="oc-paused" onPointerDown={() => (fresh.current = true)} role="dialog" aria-modal="true" aria-labelledby="oc-paused-title">
          <div>
            <h2 id="oc-paused-title">{paused === "away" ? "貓先趴下來等你" : "先不要動"}</h2>
            <p>香還剩 {secs} 秒，已經吃了 {game.bites} 口。</p>
            <button type="button" ref={goOn} className="oc-btn oc-btn-gold" onClick={(e) => really(e, onResume)}>繼續伸手</button>
            <button type="button" className="oc-text" onClick={(e) => really(e, onQuit)}>不偷了</button>
          </div>
        </div>
      )}
      <p className="oc-sr" aria-live="polite">{game.phase === "look" && game.judged ? game.line : ""}</p>
    </div>
  );
}

/** 香爐：三炷香越燒越短 */
function Burner({ left }: { left: number }) {
  const top = 44 - 40 * left;
  return (
    <svg className="oc-burner" viewBox="0 0 80 96" aria-hidden="true">
      {[28, 40, 52].map((x) => (
        <g key={x}>
          <path d={`M${40 + (x - 40) * 0.7} 60L${x} ${top}`} stroke="#8A4B2A" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx={x} cy={top} r="2.6" fill="#FF7A3C" />
        </g>
      ))}
      <path d="M14 56h52l-5 26c-1 6-6 9-12 9H31c-6 0-11-3-12-9z" fill="#C98A2B" />
      <path d="M14 56h52l-1.500 8h-49z" fill="#A86C1C" />
      <rect x="9" y="50" width="62" height="9" rx="4.500" fill="#E3AC47" />
      <path d="M24 88l-4 8h9zM56 88l4 8h-9z" fill="#A86C1C" />
      <circle cx="40" cy="75" r="6" fill="#E3AC47" />
    </svg>
  );
}

/** 聖筊：一平一凸 */
function Blocks() {
  const moon = "M3 33C3-2 77-2 77 33c-9-6-22-9-37-9S12 27 3 33z";
  return (
    <div className="oc-blocks" aria-label="聖筊" role="img">
      <svg viewBox="0 0 80 40"><path d={moon} transform="translate(0 4)" fill="#7A1710" /><path d={moon} fill="#D8402F" /><path d="M17 17c12-9 34-9 46 0" stroke="#F58A76" strokeWidth="3.5" strokeLinecap="round" fill="none" /></svg>
      <svg viewBox="0 0 80 40"><path d={moon} transform="translate(0 4)" fill="#7A1710" /><path d={moon} fill="#F0B58D" /><path d="M15 21c14-7 36-7 50 0M24 14c10-4 22-4 32 0" stroke="#CF8258" strokeWidth="2" strokeLinecap="round" fill="none" /></svg>
    </div>
  );
}
