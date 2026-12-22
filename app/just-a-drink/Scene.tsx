// 櫃檯那一格：結帳機、店員、你，還有後面越排越長的隊伍。
import { memo } from "react";
import { BAG_CAT, Bottle, C, CatGuest, Clerk, GUESTS, Goods, Machine, QUEUE_CAT, Shopper, catPic, type MachineMood, type Mood } from "./Art";
import type { DrinkId, Heat, HitKind, ItemId } from "./game";

export type SceneProps = {
  machine: MachineMood;
  clerk?: Mood;
  whisper?: boolean;
  me?: Mood;
  /** 貓跑去睡在鍵盤上的時候，包包裡沒有貓 */
  cat?: boolean;
  drink: DrinkId;
  drinkHere?: boolean;
  hot?: boolean;
  /** 櫃檯上的加購，用逗號隔開。用字串才不會每次都當成新的而重畫 */
  goods?: string;
  queue: number;
  melt: 0 | 1 | 2 | 3;
  sighs: number;
  heat: Heat;
  /** 機器往前靠了幾步，0 到 3 */
  push?: number;
  /** 後面快忍不住了 */
  edge?: boolean;
  /** 剛剛那一下。編號變了，動作才會再演一次 */
  hit?: HitKind;
  hitId?: number;
};

/** 嘆氣一關比一關大聲 */
const SIGHS: Record<Heat, string[]> = {
  0: ["呼…", "唉"],
  1: ["唉…", "唉唷"],
  2: ["唉——", "唉，還沒好？"],
  3: ["唉————！", "唉！快點啦！", "唉唷喂呀！"],
};

/** 牆變熱多少。機器每靠近一步，再熱一點 */
export const warmOf = (heat: Heat, push: number) => [0, 0.08, 0.18, 0.3][heat] + (heat === 1 ? push * 0.03 : 0);

/** 店裡的牆、冰箱和架子 */
export function Backdrop({ dim = false }: { dim?: boolean }) {
  const row = (x: number, y: number, colors: string[], w = 17, h = 34) =>
    colors.map((c, i) => <rect key={i} x={x + i * (w + 5)} y={y - h + (i % 3) * 4} width={w} height={h - (i % 3) * 4} rx="4" fill={c} />);
  return (
    <g>
      <rect width="640" height="340" fill={C.wall} />
      {/* 架子 */}
      <g opacity=".9">
        <rect x="196" y="122" width="196" height="8" rx="4" fill={C.wood} />
        <rect x="196" y="186" width="196" height="8" rx="4" fill={C.wood} />
        {row(206, 122, [C.coralSoft, C.shelf, C.mustard, C.coralSoft, C.greenLight, C.shelf, C.sky, C.mustard])}
        {row(206, 186, [C.sky, C.greenLight, C.shelf, C.pink, C.mustard, C.shelf, C.coralSoft, C.greenLight])}
      </g>
      {/* 冰箱 */}
      <rect x="414" y="62" width="214" height="220" rx="12" fill={C.greenLight} />
      <rect x="424" y="72" width="94" height="210" rx="6" fill="#E6F4EF" />
      <rect x="524" y="72" width="94" height="210" rx="6" fill="#E6F4EF" />
      {[114, 166, 218].map((y) => (
        <g key={y}>
          {row(431, y, [C.coralSoft, C.mustard, C.sky, C.greenLight], 15, 32)}
          {row(531, y, [C.greenLight, C.pink, C.shelf, C.mustard], 15, 32)}
          <path d={`M424 ${y}h94v5h-94zM524 ${y}h94v5h-94z`} fill={C.greenLight} />
        </g>
      ))}
      {dim && <rect width="640" height="340" fill={C.greenDark} opacity=".28" />}
    </g>
  );
}

/** 後面的隊伍。照遠近疊，不照排隊先後疊 */
export function Queue({ count, melt, sighing, heat = 0, relieved = false }: { count: number; melt: 0 | 1 | 2 | 3; sighing?: number; heat?: Heat; relieved?: boolean }) {
  const mood = (i: number): Mood => {
    if (i === sighing) return "sigh";
    if (relieved) return i % 2 ? "smile" : "wait";
    if (i === count - 1) return "wait";
    return (heat === 3 && i % 3 !== 1) || (heat === 2 && i % 2 === 1) ? "mad" : "bored";
  };
  return GUESTS.slice(0, count)
    .map((g, i) => ({ ...g, i }))
    .sort((a, b) => a.row - b.row || b.i - a.i)
    .map(({ who: Who, x, y, s, i }) => (
      <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
        <g className="jd-join">
          <g className="jd-guest">
            <g className={`jd-fidget jd-fidget-${i % 3}`}>
              <Who mood={mood(i)} melt={melt} />
            </g>
          </g>
        </g>
      </g>
    ));
}

const YOU = { x: 130, y: 238, s: 1.56 };
const inLine = (i: number) => ({ x: 352 + i * 94, y: 240, s: i % 2 ? 1.36 : 1.24 });
const placed = ({ x, y, width, height }: typeof QUEUE_CAT, at: typeof YOU) => ({ x: at.x + x * at.s, y: at.y + y * at.s, w: width * at.s, h: height * at.s });

/** 收據圖最下面那一排的貓。圖片另外畫，位置跟下面的 Lineup 對好 */
export const lineupCats = (count: number) => [
  { src: BAG_CAT.href, ...placed(BAG_CAT, YOU) },
  ...GUESTS.slice(0, count).flatMap(({ who }, i) => (who === CatGuest ? [{ src: catPic("queue"), ...placed(QUEUE_CAT, inLine(i)) }] : [])),
];

/** 收據圖最下面那一排：你拿著飲料先走，後面的人還在排。貓不在裡面。viewBox 0 0 1080 240 */
export function Lineup({ count, melt, drink, hot = false }: { count: number; melt: 0 | 1 | 2 | 3; drink: DrinkId; hot?: boolean }) {
  return (
    <>
      {GUESTS.slice(0, count).map(({ who: Who }, i) => {
        const { x, y, s } = inLine(i);
        return Who === CatGuest ? null : (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
            <Who mood={i % 3 === 1 ? "sigh" : "bored"} melt={melt} />
          </g>
        );
      }).reverse()}
      <g transform={`translate(${YOU.x} ${YOU.y}) scale(${YOU.s})`}>
        <Shopper mood="closed" cat={false} />
      </g>
      <g transform="translate(52 240) scale(1.240)">
        <Bottle id={drink} hot={hot} />
      </g>
    </>
  );
}

const SPOTS = [314, 230, 352, 194, 392, 430];

function Scene({
  machine, clerk = "bored", whisper, me = "flat", cat = true, drink, drinkHere = true, hot, goods = "", queue, melt, sighs, heat, push = 0, edge = false, hit, hitId = 0,
}: SceneProps) {
  const who = sighs && machine !== "off" ? (sighs * 3) % queue : -1;
  const at = who >= 0 ? GUESTS[who] : null;
  const off = machine === "off";
  const words = SIGHS[heat][sighs % SIGHS[heat].length];
  const half = Math.max(34, words.length * 10 + 13);
  const loud = 1 + heat * 0.13;
  return (
    <svg
      viewBox="0 0 640 300"
      preserveAspectRatio="xMidYMax slice"
      className="jd-scene"
      role="img"
      aria-label={`結帳櫃檯。後面排了 ${queue} 位。`}
    >
      <Backdrop dim={off} />
      <rect width="640" height="300" fill={C.coral} className="jd-warm" style={{ opacity: warmOf(heat, push) }} />
      <g className={`${sighs && !off ? `jd-heave-${sighs % 2 ? "a" : "b"}` : ""} ${heat === 3 || edge ? "is-restless" : ""}`}>
        <Queue count={queue} melt={melt} sighing={who} heat={heat} relieved={off} />
      </g>
      <g transform="translate(218 282) scale(1.020)">
        {/* 機器一直靠過來，店員只好往旁邊讓 */}
        <g className="jd-near" style={{ transform: `translateX(${push * 5}px)` }}>
          <Clerk mood={clerk} whisper={whisper} />
        </g>
      </g>
      <g transform="translate(334 284) scale(1.120)">
        <Shopper mood={me} cat={cat} />
      </g>
      <g transform="translate(22 134)">
        <g className="jd-near" style={{ transform: `translateX(${push * 6}px) rotate(${push * 2.5}deg) scale(${1 + push * 0.05})` }}>
          <g key={hitId} className={hit === "no" || hit === "nice" || hit === "tug" ? "jd-knock" : hit === "lured" ? "jd-dance" : ""}>
            <g className={hit === "tug" ? "jd-rattle" : ""}>
              <Machine mood={machine} ouch={hit === "no" || hit === "nice" || hit === "tug"} />
            </g>
          </g>
        </g>
      </g>
      <rect y="280" width="640" height="16" fill={C.wood} />
      <path d="M0 295H640V300H0Z" fill={C.woodDark} />
      {drinkHere && (
        <g transform="translate(272 292) scale(.86)">
          {/* 動畫的 transform 會蓋掉寫在標籤上的位置，所以分兩層 */}
          <g className="jd-pop">
            <Bottle id={drink} hot={hot} />
          </g>
        </g>
      )}
      {(goods ? (goods.split(",") as ItemId[]) : []).map((id, i) => (
        <g key={id} transform={`translate(${SPOTS[i]} 292) scale(.8)`}>
          <g className="jd-pop">
            <Goods id={id} drink={drink} />
          </g>
        </g>
      ))}
      {at && (
        <g key={sighs} transform={`translate(${Math.min(at.x, 634 - half * loud)} ${Math.max(at.y - 112 * at.s, 50 * loud + 38)}) scale(${loud})`} aria-hidden="true">
          <g className="jd-sigh">
            <path d={`M${-half} -36a14 14 0 0 1 14-14H${half - 14}a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14H6l-7 10-5-10H${14 - half}a14 14 0 0 1-14-14z`} fill={C.cream} />
            <text x="0" y="-24" textAnchor="middle" fontSize="20" fontWeight="700" fill={C.ink}>
              {words}
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}

export default memo(Scene);
