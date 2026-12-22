// 圍爐的場景：牆、五位親戚、圓桌和菜。開頭畫面和遊戲中共用。
import { memo } from "react";
import { Relative, Rider, type Look } from "./art/People";
import { CAT_SIZE, catSrc } from "./art/cats";
import { Chicken, Fish, Greens, HotPot, Oranges, RedEnvelope, SpringPaper, Steam } from "./art/Things";
import type { Mood, WhoId } from "./questions";

/** 發問的人是這個表情時，旁邊的人什麼反應 */
const CROWD: Record<Mood, [Look, Look]> = {
  sweat: ["smug", "happy"],
  stun: ["happy", "wait"],
  smug: ["wait", "puzzled"],
  happy: ["idle", "happy"],
  busy: ["wait", "idle"],
  puzzled: ["idle", "wait"],
};

const stroke = { fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const Wall = memo(function Wall() {
  return (
    <div className="rl-wall" aria-hidden="true">
      <svg className="rl-window" viewBox="0 0 150 130">
        <rect width="150" height="130" rx="8" fill="#FFF8E8" />
        <rect x="9" y="9" width="132" height="112" rx="3" fill="#25375F" />
        <g {...stroke} strokeWidth="4">
          <path d="M46 46v-20M46 46v20M46 46h-20M46 46h20M46 46l-14-14M46 46l14-14M46 46l-14 14M46 46l14 14" stroke="#F58A6B" />
          <path d="M106 74v-15M106 74v15M106 74h-15M106 74h15M106 74l-10-10M106 74l10-10M106 74l-10 10M106 74l10 10" stroke="#8FD0EA" />
        </g>
        <circle cx="112" cy="30" r="2.500" fill="#FBE7A8" />
        <circle cx="70" cy="88" r="2.500" fill="#FBE7A8" />
        <circle cx="26" cy="96" r="2" fill="#FBE7A8" />
        <path d="M75 9v112M9 65h132" stroke="#FFF8E8" strokeWidth="6" />
      </svg>
      <svg className="rl-spring" viewBox="-56 -56 112 112">
        <SpringPaper />
      </svg>
      <svg className="rl-clockface" viewBox="-40 -40 80 80">
        <circle r="38" fill="#E9A33A" />
        <circle r="30" fill="#FFF8E8" />
        {/* 晚上八點，跟題目裡說的時間一樣 */}
        <path d="M0 0v-20M0 0l-11.300 6.500" {...stroke} stroke="#2A1A14" strokeWidth="5" />
      </svg>
    </div>
  );
});

/** course：0 剛開動、1 上魚了、2 水果 */
const Dishes = memo(function Dishes({ course }: { course: 0 | 1 | 2 }) {
  return (
    <svg className="rl-dishes" viewBox="0 0 400 96" aria-hidden="true">
      <g transform="translate(62 62) scale(.72)">{course === 2 ? <Greens /> : <Chicken />}</g>
      <g transform="translate(200 50) scale(.82)">
        {course === 0 && <HotPot />}
        {course === 1 && <g transform="translate(0 -4) scale(1.12)"><Fish /></g>}
        {course === 2 && <Oranges />}
      </g>
      <g transform="translate(338 62) scale(.72)">{course === 0 ? <Greens /> : course === 1 ? <HotPot /> : <Chicken />}</g>
      {course === 0 && <g transform="translate(200 46) scale(.6)"><Steam /></g>}
    </svg>
  );
});

/** 紅包雨。每一包的位置和快慢都固定，不用亂數 */
const Shower = memo(function Shower({ many }: { many: boolean }) {
  return (
    <div className="rl-shower" aria-hidden="true">
      {(many ? [6, 17, 28, 39, 50, 61, 72, 83, 94] : [22, 41, 60, 79]).map((x, i) => (
        <svg key={x} viewBox="-26 -36 52 72" style={{ left: `${x}%`, "--late": `${((i * 5) % 9) * 0.07}s`, "--spin": `${i % 2 ? 200 : -160}deg` } as React.CSSProperties}>
          <RedEnvelope />
        </svg>
      ))}
    </div>
  );
});

type Props = {
  cast: readonly WhoId[];
  /** 正在講話的人 */
  asker?: WhoId;
  look?: Look;
  mood?: Mood;
  course?: 0 | 1 | 2;
  /** 趴在桌邊，還是走過桌子 */
  cat?: "peek" | "walk";
  /** 連問的時候每個位子各自的表情；有給就不看 look 和 mood */
  faces?: readonly Look[];
  /** 全桌一起講話 */
  all?: boolean;
  /** 紅包雨：1 一陣、2 很多 */
  shower?: 0 | 1 | 2;
  /** 擠進來的外送員現在什麼表情；gone＝被擋回去，正要離開 */
  rider?: Look;
  gone?: boolean;
  children?: React.ReactNode;
};

export const Stage = memo(function Stage({ cast, asker, look = "ask", mood, course = 0, cat, faces, all = false, shower = 0, rider, gone = false, children }: Props) {
  return (
    <div className="rl-stage">
      <div className="rl-scene">
        <Wall />
        <div className="rl-seats" aria-hidden="true" data-visit={(rider && !gone) || undefined}>
          {cast.map((who, i) => {
            const on = all || who === asker;
            const face = faces?.[i];
            const other: Look = mood ? CROWD[mood][i % 2] : asker ? "idle" : i % 2 ? "happy" : "idle";
            return (
              <div key={who} className={`rl-seat rl-seat-${i}`} data-on={on || undefined} data-all={all || undefined} data-look={face ?? (on ? look : undefined)} data-who={who}>
                <svg viewBox="6 0 188 250">
                  <Relative who={who} look={face ?? (on ? look : other)} />
                </svg>
              </div>
            );
          })}
          {rider && (
            <div className="rl-seat rl-rider" data-on data-gone={gone || undefined}>
              <svg viewBox="6 0 188 250">
                <Rider look={rider} />
              </svg>
            </div>
          )}
        </div>
        <div className="rl-table" aria-hidden="true" />
        <Dishes course={course} />
        {cat && (
          // 開頭趴在桌邊，放出來就從左邊走上桌
          // eslint-disable-next-line @next/next/no-img-element
          <img className="rl-catwalk" src={catSrc(cat)} width={CAT_SIZE[cat][0]} height={CAT_SIZE[cat][1]} data-pose={cat} alt="" />
        )}
        {shower > 0 && <Shower many={shower > 1} />}
        {children}
      </div>
    </div>
  );
});
