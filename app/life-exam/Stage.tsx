"use client";

// 考場的氣氛：牆上的鐘、舉起來的章、一路往上跳的遊戲罰款、聲音開關。
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { money } from "./exam";
import { calm } from "./fx";
import { sound, useMuted } from "./sound";

/** 只有氣氛，不倒數、不影響分數。等章的時候會停住 */
export function Clock({ held }: { held: boolean }) {
  return (
    <svg className={`lx-clock ${held ? "lx-clock-held" : ""}`} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45" fill="#fbf9f0" stroke="#22352b" strokeWidth="8" />
      <path d="M50 14V21M50 79V86M14 50H21M79 50H86" stroke="#22352b" strokeWidth="5" strokeLinecap="round" />
      <path d="M50 50L36 33M50 50L67 30" stroke="#22352b" strokeWidth="7" strokeLinecap="round" />
      <path className="lx-hand" d="M50 60V18" stroke="#c8322b" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="50" r="5" fill="#c8322b" />
    </svg>
  );
}

/** 木頭印章：先懸在半空，再砸下來，最後抬走。連對三題以上連蓋三下 */
export function Stamper({ down, thrice }: { down: boolean; thrice: boolean }) {
  return (
    <div className={`lx-stamper ${down ? "lx-stamper-up" : ""} ${down && thrice ? "lx-thrice" : ""}`} aria-hidden="true">
      <i />
      <svg viewBox="0 0 170 112">
        <path d="M85 4C102 4 111 15 108 29C105 41 97 45 97 57V68H73V57C73 45 65 41 62 29C59 15 68 4 85 4Z" fill="#c98f58" />
        <path d="M73 15C69 21 70 29 74 35" fill="none" stroke="#e7bd8c" strokeWidth="6" strokeLinecap="round" />
        <path d="M12 66H158Q166 66 166 73V98H4V73Q4 66 12 66Z" fill="#8a5733" />
        <path d="M4 86H166V98H4Z" fill="#70442a" />
        <path d="M8 98H162V108H8Z" fill="#c8322b" />
      </svg>
    </div>
  );
}

/** 遊戲罰款。變多時一路往上跳，到了才停。jump 是剛蓋完章；重新整理接回來的直接顯示，不再跳一次 */
export function Meter({ sum, jump, box }: { sum: number; jump: boolean; box: RefObject<HTMLParagraphElement | null> }) {
  const num = useRef<HTMLElement>(null);
  const shown = useRef(sum);
  useLayoutEffect(() => {
    const el = num.current;
    const from = shown.current;
    const write = (n: number) => {
      shown.current = n;
      if (el?.firstChild) el.firstChild.nodeValue = money(n);
    };
    if (!jump || sum <= from || calm()) return write(sum);
    write(from);
    const gap = sum - from;
    const ms = gap >= 30000 ? 1800 : gap >= 5000 ? 1250 : gap >= 1000 ? 850 : 550;
    // 先讓「砰」過去，錢再開始跳
    const start = performance.now() + 260;
    let beat = 0;
    let raf = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      if (t > 0) box.current?.classList.add("lx-meter-hot");
      write(t === 1 ? sum : from + Math.round((gap * (1 - (1 - t) ** 2.2)) / 100) * 100);
      if (t === 1) {
        box.current?.classList.remove("lx-meter-hot");
        sound.cue("money-end");
        return;
      }
      if (t > 0 && now - beat > 85) {
        beat = now;
        sound.cue("money");
      }
      raf = requestAnimationFrame(step);
    });
    const hot = box.current;
    return () => {
      cancelAnimationFrame(raf);
      hot?.classList.remove("lx-meter-hot");
      write(sum);
    };
  }, [sum, jump, box]);
  return (
    <p className={`lx-meter ${sum ? "lx-meter-on" : ""}`} ref={box}>
      <span className="lx-sr">遊戲罰款 {money(sum)} 元</span>
      <span aria-hidden="true">
        遊戲罰款 <b ref={num}>{money(sum)}</b> 元
      </span>
    </p>
  );
}

export function SoundButton() {
  const off = useMuted();
  return (
    <button type="button" className="lx-sound" aria-pressed={!off} aria-label="聲音" title={off ? "聲音關著" : "聲音開著"} onClick={sound.toggle}>
      {off ? <VolumeX size={22} aria-hidden="true" /> : <Volume2 size={22} aria-hidden="true" />}
    </button>
  );
}
