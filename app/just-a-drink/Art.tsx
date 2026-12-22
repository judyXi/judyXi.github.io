// 店裡的人、機器和東西。全部是色塊 SVG，只用寫在標籤上的顏色，
// 這樣收據圖和分享縮圖才能拿同一份去畫。

export const C = {
  wall: "#D3E6D6", wallDark: "#BDD7C3", shelf: "#F6E8CD", wood: "#EBC58E", woodDark: "#D7A868",
  green: "#2C6249", greenDark: "#214B38", greenSoft: "#4E8562", greenLight: "#8CBF93",
  coral: "#EC7352", coralDark: "#CC5637", coralSoft: "#F6A78E", mustard: "#F3BA4D", mustardDark: "#D99A2B",
  cream: "#FFF8EA", ink: "#1F2B25", screen: "#1F3329", mint: "#BDF2CC",
  brown: "#6E4330", brownDark: "#4A2A1D", skin: "#F8CBA6", skinDark: "#EDB08A", blush: "#F39C7D",
  sky: "#8FBFD6", navy: "#34506B", plum: "#8C5A7C", pink: "#F0A6AE", gray: "#8D968F", white: "#FFFFFF",
} as const;

const line = { fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

// ── 臉 ───────────────────────────────────────────────

export type Mood = "wait" | "bored" | "sigh" | "smile" | "flat" | "shock" | "closed" | "mad";

/** 臉的中心在 (0,0)，寬約 40 */
function Face({ mood, brow = C.brownDark, blush = true }: { mood: Mood; brow?: string; blush?: boolean }) {
  const eye = (x: number) => {
    if (mood === "sigh" || mood === "closed") return <path key={x} d={`M${x - 5} 0q5 5 10 0`} {...line} stroke={C.ink} strokeWidth="2.6" />;
    if (mood === "bored")
      return (
        <g key={x}>
          <circle cx={x} cy="1.5" r="3.4" fill={C.ink} />
          <rect x={x - 6} y="-5" width="12" height="5.4" fill={C.skin} />
          <path d={`M${x - 5.5} .4h11`} {...line} stroke={C.ink} strokeWidth="2.4" />
        </g>
      );
    if (mood === "shock")
      return (
        <g key={x}>
          <circle cx={x} cy="0" r="6" fill={C.white} />
          <circle cx={x} cy="0" r="2.6" fill={C.ink} />
        </g>
      );
    return <circle key={x} cx={x} cy="0" r="3.2" fill={C.ink} />;
  };
  const browY = mood === "shock" ? -14 : mood === "sigh" ? -8 : -10;
  const tilt = mood === "sigh" ? 3 : mood === "mad" ? -4 : mood === "bored" ? -1 : 0;
  return (
    <g>
      <path d={`M-17 ${browY + tilt}L-7 ${browY - tilt}M17 ${browY + tilt}L7 ${browY - tilt}`} {...line} stroke={brow} strokeWidth="2.8" />
      {[-12, 12].map(eye)}
      {blush && (
        <>
          <ellipse cx="-18" cy="9" rx="5" ry="3.4" fill={C.blush} opacity=".7" />
          <ellipse cx="18" cy="9" rx="5" ry="3.4" fill={C.blush} opacity=".7" />
        </>
      )}
      <path d="M-2 5q2 3.4 4 0" {...line} stroke={C.skinDark} strokeWidth="2.4" />
      {mood === "sigh" || mood === "shock" ? (
        <ellipse cx="0" cy="16" rx={mood === "shock" ? 5 : 3.6} ry={mood === "shock" ? 6 : 4} fill="#8A3B2E" />
      ) : mood === "smile" || mood === "closed" ? (
        <path d="M-7 13q7 7 14 0" {...line} stroke="#8A3B2E" strokeWidth="2.6" />
      ) : mood === "bored" || mood === "mad" ? (
        <path d="M-6 16q6-4 12 0" {...line} stroke="#8A3B2E" strokeWidth="2.6" />
      ) : (
        <path d="M-6 15h12" {...line} stroke="#8A3B2E" strokeWidth="2.6" />
      )}
    </g>
  );
}

function Bust({ top, skin = C.skin, wide = 42 }: { top: string; skin?: string; wide?: number }) {
  return (
    <>
      <path d={`M${-wide} 60V-20C${-wide} -40 -28 -48 -12 -50H12C28 -48 ${wide} -40 ${wide} -20V60Z`} fill={top} />
      <path d="M-10 -66h20v14a10 9 0 0 1-20 0z" fill={C.skinDark} />
      <circle cx="-27" cy="-84" r="6" fill={skin} />
      <circle cx="27" cy="-84" r="6" fill={skin} />
      <path d="M-27 -94C-27 -118 27 -118 27 -94V-82C27 -64 14 -55 0 -55S-27 -64 -27 -82Z" fill={skin} />
    </>
  );
}

// ── 貓 ───────────────────────────────────────────────

// 布偶貓是畫好的圖，其他都是色塊。圖放在 SVG 裡，存收據的時候讀不到，所以位置要能單獨拿出來用（Scene.tsx 的 lineupCats）
type CatPic = "bag-asleep" | "queue" | "queue-sigh" | "keypad-asleep" | "keypad-awake" | "head";
export const catPic = (name: CatPic) => `/images/just-a-drink/cat-${name}.webp`;
/** 冰箱那一頁先抓好，走到櫃檯貓才不會晚到 */
export const CAT_PICS = (["bag-asleep", "queue", "queue-sigh", "keypad-asleep", "keypad-awake", "head"] as const).map(catPic);
/** 趴在包包上：圖裡 72.4% 高的地方是牠趴的那條邊，對齊包包上緣 */
export const BAG_CAT = { href: catPic("bag-asleep"), x: 13, y: -70, width: 74, height: 68.8 };
/** 排在最後面的貓。下半身在櫃檯後面 */
export const QUEUE_CAT = { x: -45, y: -95, width: 90, height: 113 };

/** 兩張疊在一樣的位置，只換看得到哪一張，換表情的時候才不會閃 */
function CatFaces({ on, off, second, ...box }: { on: CatPic; off: CatPic; second: boolean; x: number; y: number; width: number; height: number }) {
  return (
    <>
      <image href={catPic(on)} {...box} visibility={second ? "hidden" : undefined} />
      <image href={catPic(off)} {...box} visibility={second ? undefined : "hidden"} />
    </>
  );
}

// ── 要買東西的人 ─────────────────────────────────────

/** 戴眼鏡、綠毛衣、包包裡有一隻布偶貓。原點在櫃檯邊緣的正中間 */
export function Shopper({ mood = "flat", cat = true }: { mood?: Mood; cat?: boolean }) {
  return (
    <g>
      <path d="M0 -128C-38 -128 -47 -98 -47 -72C-47 -44 -64 -26 -60 0C-58 24 -30 30 0 30S58 24 60 0C64 -26 47 -44 47 -72C47 -98 38 -128 0 -128Z" fill={C.brown} />
      <path d="M-47 -66C-47 -40 -62 -22 -58 4C-50 -6 -40 -20 -36 -40ZM47 -66C47 -40 62 -22 58 4C50 -6 40 -20 36 -40Z" fill={C.brownDark} opacity=".55" />
      <Bust top={C.greenSoft} wide={46} />
      <path d="M-46 60V-20C-46 -30 -43 -36 -38 -41C-36 -10 -34 20 -36 60ZM46 60V-20C46 -30 43 -36 38 -41C36 -10 34 20 36 60Z" fill={C.green} opacity=".45" />
      <rect x="-19" y="-62" width="38" height="17" rx="8" fill={C.green} />
      <path d="M-11 -58v9M-4 -58v10M4 -58v10M11 -58v9" {...line} stroke={C.greenSoft} strokeWidth="2.400" />
      <path d="M0 -121C-24 -123 -35 -104 -31 -76C-27 -92 -14 -102 4 -108C18 -102 27 -92 31 -76C35 -104 24 -123 0 -121Z" fill={C.brown} />
      <g transform="translate(0 -83)">
        <Face mood={mood} />
        <g {...line} stroke={C.ink} strokeWidth="2.800">
          <circle cx="-12" cy="0" r="10.500" />
          <circle cx="12" cy="0" r="10.500" />
          <path d="M-1.500 -1.500q1.500 -1.500 3 0M-22.500 -2L-29 -4M22.500 -2L29 -4" />
        </g>
      </g>
      <g transform="translate(-31 -112)">
        <path d="M0 8C-4 -2 -12 -10 -20 -10C-20 -1 -11 7 0 8Z" fill={C.greenLight} />
        <path d="M0 8C-2 -3 3 -13 11 -16C14 -7 9 3 0 8Z" fill={C.greenSoft} />
      </g>
      {/* 包包 */}
      <path d="M24 -46C34 -38 36 -26 34 -10" {...line} stroke={C.mustardDark} strokeWidth="6" />
      <path d="M20 -18Q50 -25 80 -18L77 60H23Z" fill={C.mustard} />
      <path d="M20 -18Q50 -25 80 -18L79.500 -9Q50 -16 20.500 -9Z" fill={C.mustardDark} />
      {cat && <image {...BAG_CAT} />}
    </g>
  );
}

// ── 店員 ─────────────────────────────────────────────

export function Clerk({ mood = "bored", whisper = false }: { mood?: Mood; whisper?: boolean }) {
  return (
    <g>
      <Bust top={C.cream} />
      <path d="M-29 60V-34L-19 -47L-12 -26H12L19 -47L29 -34V60Z" fill={C.green} />
      <rect x="-9" y="-14" width="18" height="11" rx="2.500" fill={C.cream} />
      <path d="M-5 -8.500h10" {...line} stroke={C.gray} strokeWidth="2" />
      <path d="M-28 -90C-30 -108 -20 -116 0 -116S30 -108 28 -90C22 -98 12 -101 0 -101S-22 -98 -28 -90Z" fill={C.ink} />
      <path d="M-29 -98C-28 -124 28 -124 29 -98C14 -103 -14 -103 -29 -98Z" fill={C.green} />
      <path d="M-31 -96C-20 -106 20 -106 31 -96C22 -93 -22 -93 -31 -96Z" fill={C.greenDark} />
      <g transform="translate(0 -82)">
        <Face mood={mood} blush={false} />
        {mood !== "smile" && <path d="M-16 7q4 2.500 8 0M8 7q4 2.500 8 0" {...line} stroke={C.skinDark} strokeWidth="2" />}
      </g>
      {whisper && <path d="M20 -48C26 -60 25 -72 18 -76C12 -72 10 -62 14 -50Z" fill={C.skin} stroke={C.skinDark} strokeWidth="1.600" />}
    </g>
  );
}

// ── 後面排隊的人 ─────────────────────────────────────

function Popsicle({ melt }: { melt: 0 | 1 | 2 | 3 }) {
  return (
    <g>
      <rect x="-3.500" y="-12" width="7" height="32" rx="3.500" fill={melt > 1 ? "#B9803F" : C.wood} />
      {melt < 2 && <path d="M-11 0V-30A11 11 0 0 1 11 -30V0A4 4 0 0 1 7 4H-7A4 4 0 0 1-11 0Z" fill={C.coral} />}
      {melt < 2 && <path d="M-5 -30V-8M5 -30V-8" {...line} stroke={C.coralSoft} strokeWidth="3" />}
      {melt === 1 && <path d="M-7 2v8M0 2v13M7 2v5" {...line} stroke={C.coral} strokeWidth="4.500" />}
      {melt === 2 && <path d="M-9 2C-12 -8 -8 -13 -3 -12C0 -17 7 -14 8 -9C12 -5 9 3 5 3L3 12L0 3L-5 14Z" fill={C.coral} />}
      {melt === 3 && <path d="M-3.500 -8A3.500 3.500 0 0 1 3.500 -8V-2Q1 1 -1 -3T-3.500 -4Z" fill={C.coral} />}
      {melt >= 2 && <ellipse cx="2" cy="26" rx={melt === 3 ? 15 : 10} ry="4" fill={C.coral} />}
    </g>
  );
}

type Guest = (p: { mood: Mood; melt: 0 | 1 | 2 | 3 }) => React.ReactNode;

const Kid: Guest = ({ mood, melt }) => (
  <g>
    <Bust top={C.sky} wide={36} />
    <path d="M-36 -10H36M-36 8H36M-36 26H36" stroke={C.cream} strokeWidth="6" />
    <path d="M-28 -90C-26 -106 26 -106 28 -90L27 -84C16 -94 -16 -94 -27 -84Z" fill={C.brownDark} />
    <path d="M-29 -96C-29 -128 29 -128 29 -96Z" fill={C.mustard} />
    <path d="M-31 -94Q0 -108 42 -92Q40 -86 28 -90Q0 -98 -31 -94Z" fill={C.mustardDark} />
    <g transform="translate(0 -80)">
      <Face mood={mood} />
    </g>
    <g transform="translate(-40 -46) rotate(-6)">
      <Popsicle melt={melt} />
    </g>
    <circle cx="-38" cy="-28" r="9" fill={C.skin} />
  </g>
);

const Uncle: Guest = ({ mood }) => (
  <g>
    <Bust top={C.brown} />
    <path d="M-12 -50L0 -34L12 -50L18 -44L0 -22L-18 -44Z" fill={C.cream} />
    <path d="M-29 -96C-33 -84 -32 -78 -28 -76C-26 -84 -25 -90 -26 -98ZM29 -96C33 -84 32 -78 28 -76C26 -84 25 -90 26 -98Z" fill={C.gray} />
    <path d="M-14 -111Q0 -118 14 -111" {...line} stroke={C.gray} strokeWidth="2.600" />
    <g transform="translate(0 -83)">
      <Face mood={mood} brow={C.gray} blush={false} />
      <path d="M-9 10Q0 5 9 10Q5 13 0 11Q-5 13 -9 10Z" fill={C.gray} />
    </g>
  </g>
);

const Office: Guest = ({ mood }) => (
  <g>
    <path d="M0 -120C-34 -120 -36 -92 -36 -78V-54C-30 -48 -22 -50 -20 -56H20C22 -50 30 -48 36 -54V-78C36 -92 34 -120 0 -120Z" fill={C.ink} />
    <Bust top={C.pink} />
    <path d="M-28 -80C-30 -112 30 -112 28 -80C26 -92 20 -98 0 -98S-26 -92 -28 -80Z" fill={C.ink} />
    <g transform="translate(0 -80)">
      <Face mood={mood} />
    </g>
    <rect x="16" y="-32" width="17" height="28" rx="4" fill={C.ink} transform="rotate(12 24 -18)" />
    <circle cx="28" cy="-8" r="8" fill={C.skin} />
  </g>
);

const Student: Guest = ({ mood }) => (
  <g>
    <Bust top={C.navy} />
    <path d="M-16 -48Q0 -30 16 -48" {...line} stroke={C.sky} strokeWidth="6" />
    <path d="M-29 -84C-36 -112 -14 -124 0 -118C16 -126 36 -110 29 -84C24 -92 22 -98 16 -100C10 -92 -8 -92 -14 -100C-20 -98 -25 -92 -29 -84Z" fill={C.brownDark} />
    <g transform="translate(0 -80)">
      <Face mood={mood} />
    </g>
    <path d="M-31 -84C-34 -128 34 -128 31 -84" {...line} stroke={C.coral} strokeWidth="6" />
    <rect x="-38" y="-94" width="12" height="22" rx="6" fill={C.coralDark} />
    <rect x="26" y="-94" width="12" height="22" rx="6" fill={C.coralDark} />
  </g>
);

const Grandma: Guest = ({ mood }) => (
  <g>
    <g fill="#A98BA6">
      <circle cx="-24" cy="-100" r="13" /><circle cx="24" cy="-100" r="13" /><circle cx="-12" cy="-114" r="14" /><circle cx="12" cy="-114" r="14" />
      <circle cx="-31" cy="-84" r="10" /><circle cx="31" cy="-84" r="10" />
    </g>
    <Bust top={C.plum} />
    <g fill={C.pink}>
      <circle cx="-26" cy="-20" r="5" /><circle cx="-8" cy="-8" r="5" /><circle cx="14" cy="-22" r="5" /><circle cx="30" cy="-6" r="5" />
    </g>
    <path d="M-27 -90C-24 -108 24 -108 27 -90C14 -98 -14 -98 -27 -90Z" fill="#A98BA6" />
    <g transform="translate(0 -80)">
      <Face mood={mood} brow="#7E6480" />
    </g>
    <path d="M37 10L41 -52M43 10L52 -46" {...line} stroke={C.greenLight} strokeWidth="5" />
    <path d="M40 -46L32 -66M42 -46L46 -70M51 -42L60 -62" {...line} stroke={C.greenSoft} strokeWidth="5" />
  </g>
);

const Suit: Guest = ({ mood }) => (
  <g>
    <Bust top="#4A5550" />
    <path d="M-13 -50L0 -20L13 -50Z" fill={C.cream} />
    <path d="M-4 -46H4L6 -22L0 -14L-6 -22Z" fill={C.coral} />
    <path d="M-29 -86C-33 -116 -8 -122 10 -118C28 -116 32 -102 29 -86C26 -94 24 -98 20 -100C4 -96 -12 -98 -18 -104C-22 -98 -27 -94 -29 -86Z" fill={C.ink} />
    <g transform="translate(0 -81)">
      <Face mood={mood} blush={false} />
      <path d="M-22 -6h18v11h-18zM4 -6h18v11H4zM-4 -2h8" {...line} stroke={C.ink} strokeWidth="2.200" />
    </g>
  </g>
);

const Worker: Guest = ({ mood }) => (
  <g>
    <Bust top={C.coral} />
    <path d="M-26 -44V60H-16V-47ZM26 -44V60H16V-47Z" fill={C.mustard} />
    <path d="M-31 -94C-31 -128 31 -128 31 -94Z" fill={C.mustard} />
    <path d="M-7 -119H7V-94H-7Z" fill={C.mustardDark} />
    <rect x="-36" y="-98" width="72" height="8" rx="4" fill={C.mustardDark} />
    <g transform="translate(0 -79)">
      <Face mood={mood} />
    </g>
  </g>
);

export const CatGuest: Guest = ({ mood }) => <CatFaces on="queue" off="queue-sigh" second={mood === "sigh"} {...QUEUE_CAT} />;

/** 照排隊的先後。第一位拿冰棒，最後一位是貓 */
export const GUESTS: { who: Guest; x: number; y: number; s: number; row: number }[] = [
  { who: Kid, x: 468, y: 282, s: 0.84, row: 2 },
  { who: Uncle, x: 528, y: 272, s: 0.92, row: 2 },
  { who: Office, x: 490, y: 214, s: 0.84, row: 1 },
  { who: Student, x: 588, y: 274, s: 0.92, row: 2 },
  { who: Grandma, x: 553, y: 212, s: 0.84, row: 1 },
  { who: Suit, x: 612, y: 212, s: 0.84, row: 1 },
  { who: Worker, x: 582, y: 168, s: 0.76, row: 0 },
  { who: CatGuest, x: 606, y: 292, s: 0.8, row: 3 },
];

// ── 結帳機 ───────────────────────────────────────────

export type MachineMood = "hello" | "sell" | "sad" | "think" | "calm" | "off";

export function Machine({ mood, ouch = false }: { mood: MachineMood; ouch?: boolean }) {
  const stroke = { ...line, stroke: C.mint, strokeWidth: 6 };
  return (
    <g>
      <path d="M58 0V-14" {...line} stroke={C.coralDark} strokeWidth="6" />
      <circle cx="58" cy="-20" r="9" fill={mood === "off" ? C.gray : C.mustard} />
      <rect x="0" y="0" width="150" height="150" rx="24" fill={C.coral} />
      <path d="M126 0A24 24 0 0 1 150 24V126A24 24 0 0 1 126 150H112V0Z" fill={C.coralDark} opacity=".55" />
      <rect x="13" y="13" width="124" height="84" rx="16" fill={C.screen} />
      {mood === "hello" && (
        <>
          <path d="M34 50q10 -13 20 0M96 50q10 -13 20 0" {...stroke} />
          <path d="M58 62h34a17 17 0 0 1-34 0z" fill={C.mint} />
        </>
      )}
      {mood === "sell" && (
        <>
          <path d="M44 32l4.500 9 10 1.500-7.200 7 1.700 10-9-4.700-9 4.700 1.700-10-7.200-7 10-1.500zM106 32l4.500 9 10 1.500-7.200 7 1.700 10-9-4.700-9 4.700 1.700-10-7.200-7 10-1.500z" fill={C.mustard} />
          <path d="M55 66h40a20 18 0 0 1-40 0z" fill={C.mint} />
        </>
      )}
      {mood === "sad" && (
        <>
          <circle cx="45" cy="50" r="9" fill={C.mint} /><circle cx="105" cy="50" r="9" fill={C.mint} />
          <circle cx="48" cy="46" r="3" fill={C.screen} /><circle cx="108" cy="46" r="3" fill={C.screen} />
          <path d="M34 36L52 32M116 36L98 32" {...stroke} strokeWidth="5" />
          <path d="M62 78q13 -11 26 0" {...stroke} />
          <path d="M112 62c6 8 6 14 0 14s-6 -6 0 -14z" fill={C.sky} />
        </>
      )}
      {mood === "think" && (
        <>
          <path d="M34 48h20M96 48h20" {...stroke} />
          <path d="M60 74h30" {...stroke} />
          <path d="M24 86h102" {...line} stroke={C.mustard} strokeWidth="4" strokeDasharray="2 9" />
        </>
      )}
      {mood === "calm" && (
        <>
          <circle cx="45" cy="48" r="7" fill={C.mint} /><circle cx="105" cy="48" r="7" fill={C.mint} />
          <path d="M60 70q15 10 30 0" {...stroke} />
        </>
      )}
      {mood === "off" && <path d="M37 41l14 14M51 41l-14 14M99 41l14 14M113 41l-14 14M62 76h26" {...line} stroke="#5B7467" strokeWidth="6" />}
      {ouch && (
        <g className="jd-ouch">
          <rect x="13" y="13" width="124" height="84" rx="16" fill={C.screen} />
          <path d="M34 40l18 10-18 10M116 40L98 50l18 10M58 80q8 -10 16 0t16 0" {...stroke} />
        </g>
      )}
      <rect x="22" y="110" width="66" height="10" rx="5" fill={C.screen} />
      <circle cx="107" cy="115" r="6" fill={C.mustard} /><circle cx="125" cy="115" r="6" fill={C.cream} />
      <rect x="22" y="130" width="42" height="8" rx="4" fill={C.coralDark} />
    </g>
  );
}

// ── 商品 ─────────────────────────────────────────────

/** 原點在瓶底正中間，高約 92 */
export function Bottle({ id, hot = false }: { id: "tea" | "soy" | "lemon"; hot?: boolean }) {
  const [body, shade, label, cap] = {
    tea: ["#B9682F", "#99521F", C.cream, C.green],
    soy: ["#F7EFDC", "#E3D6B8", C.greenSoft, C.coral],
    lemon: ["#F7D667", "#E2B93C", C.cream, C.mustardDark],
  }[id];
  return (
    <g>
      <rect x="-9" y="-92" width="18" height="12" rx="3" fill={cap} />
      <path d="M-8 -82H8C8 -70 19 -68 19 -56V-6A6 6 0 0 1 13 0H-13A6 6 0 0 1-19 -6V-56C-19 -68 -8 -70 -8 -82Z" fill={body} />
      <path d="M8 -82C8 -70 19 -68 19 -56V-6A6 6 0 0 1 13 0H5C10 -20 10 -60 2 -82Z" fill={shade} />
      <rect x="-19" y="-50" width="38" height="32" fill={label} />
      {id === "tea" && <path d="M0 -44C9 -40 9 -28 0 -23C-9 -28 -9 -40 0 -44ZM0 -40V-26" fill={C.greenLight} stroke={C.green} strokeWidth="2" strokeLinecap="round" />}
      {id === "soy" && (
        <>
          <ellipse cx="-5" cy="-35" rx="6" ry="7.500" fill={C.cream} />
          <ellipse cx="6" cy="-32" rx="6" ry="7.500" fill={C.shelf} />
        </>
      )}
      {id === "lemon" && (
        <>
          <circle cx="0" cy="-34" r="11" fill={C.mustard} />
          <circle cx="0" cy="-34" r="8.500" fill="#FBE9A6" />
          <path d="M0 -42V-26M-7 -38L7 -30M-7 -30L7 -38" {...line} stroke={C.mustard} strokeWidth="2" />
        </>
      )}
      {hot && <path d="M-9 -100q-6 -7 0 -14t0 -14M9 -100q-6 -7 0 -14t0 -14" {...line} stroke={C.white} strokeWidth="5" className="jd-steam" />}
    </g>
  );
}

/** 加購的東西，原點在底部正中間，大約 56×60 */
export function Goods({ id, drink }: { id: "second" | "warranty" | "umbrella" | "souvenir" | "tissue" | "bag"; drink: "tea" | "soy" | "lemon" }) {
  switch (id) {
    case "second":
      return (
        <g transform="scale(.66)">
          <Bottle id={drink} />
        </g>
      );
    case "warranty":
      return (
        <g>
          <rect x="-25" y="-46" width="50" height="42" rx="4" fill={C.cream} />
          <rect x="-25" y="-46" width="50" height="9" rx="4" fill={C.sky} />
          <path d="M-16 -29H12M-16 -21H4" {...line} stroke={C.gray} strokeWidth="3.500" />
          <path d="M8 -12L6 2L13 -2L20 2L18 -12Z" fill={C.coralDark} />
          <circle cx="13" cy="-15" r="9" fill={C.coral} />
          <circle cx="13" cy="-15" r="4.500" fill={C.mustard} />
        </g>
      );
    case "umbrella":
      return (
        <g transform="translate(6 -8) rotate(16)">
          <path d="M0 -58V-2q0 8 8 8t8 -8" {...line} stroke={C.brownDark} strokeWidth="4.500" />
          <path d="M0 -60C9 -44 12 -28 8 -12Q0 -7 -8 -12C-12 -28 -9 -44 0 -60Z" fill={C.plum} />
          <path d="M0 -60C4 -44 5 -26 2 -9Q-4 -8 -8 -12C-12 -28 -9 -44 0 -60Z" fill="#A66F95" />
          <path d="M-10 -26Q0 -20 11 -26" {...line} stroke={C.mustard} strokeWidth="4" />
        </g>
      );
    case "souvenir":
      return (
        <g transform="translate(0 -24)">
          <circle r="24" fill={C.mustard} />
          <circle r="19" fill={C.cream} />
          <path d="M-9 -9L9 9M9 -9L-9 9" {...line} stroke={C.coral} strokeWidth="6" />
        </g>
      );
    case "tissue":
      return (
        <g>
          <path d="M-9 -26C-14 -40 -4 -50 2 -46C10 -50 14 -38 9 -26Z" fill={C.white} />
          <rect x="-25" y="-28" width="50" height="28" rx="6" fill={C.sky} />
          <ellipse cx="0" cy="-26" rx="12" ry="3.500" fill={C.navy} opacity=".5" />
        </g>
      );
    case "bag":
      return (
        <g>
          <path d="M-13 -38V-50a5 5 0 0 1 10 0V-38M3 -38V-50a5 5 0 0 1 10 0V-38" {...line} stroke={C.greenLight} strokeWidth="5" />
          <path d="M-24 -40H24L21 0H-21Z" fill={C.greenLight} />
          <path d="M-24 -40H24L23.500 -33H-23.500Z" fill={C.greenSoft} />
        </g>
      );
  }
}

// ── 關卡裡的小圖 ─────────────────────────────────────

/** 鍵盤上睡了一隻貓。viewBox 0 0 300 130 */
export function CatOnKeypad({ awake = false }: { awake?: boolean }) {
  return (
    <svg viewBox="0 0 300 130" className="jd-keypad" aria-hidden="true">
      <rect x="30" y="30" width="240" height="98" rx="16" fill={C.screen} />
      {[0, 1, 2, 3, 4, 5].map((c) =>
        [0, 1, 2].map((r) => <rect key={`${c}${r}`} x={42 + c * 37} y={40 + r * 28} width="31" height="22" rx="6" fill={C.greenLight} opacity=".55" />),
      )}
      <CatFaces on="keypad-asleep" off="keypad-awake" second={awake} x={90} y={0} width={120} height={128.3} />
      {awake ? (
        <path d="M222 24c-4 -8 -15 -4 -11 5c2 5 8 8 11 11c3 -3 9 -6 11 -11c4 -9 -7 -13 -11 -5zM252 12c-3 -6 -11 -3 -8 4c1 3 6 6 8 8c2 -2 7 -5 8 -8c3 -7 -5 -10 -8 -4z" fill={C.coral} />
      ) : (
        <path d="M214 12h12l-12 14h12M238 2h9l-9 11h9" {...line} stroke={C.greenSoft} strokeWidth="4" />
      )}
    </svg>
  );
}

/** 集點貼紙 */
export function PointSticker({ tone }: { tone: number }) {
  const bg = [C.mustard, C.coralSoft, C.sky, C.greenLight][tone % 4];
  return (
    <svg viewBox="-40 -40 80 80" aria-hidden="true">
      <circle r="39" fill={C.white} />
      <circle r="35" fill={bg} />
      <image href={catPic("head")} x="-28" y="-29" width="56" height="56" />
      <path d="M22 28A35 35 0 0 0 34 8L39 12A39 39 0 0 1 26 30Z" fill={C.white} />
    </svg>
  );
}

/** 逃跑的按鈕下面那兩條腿 */
export function Legs() {
  return (
    <svg viewBox="0 0 60 26" className="jd-legs" aria-hidden="true">
      <g className="jd-leg">
        <path d="M20 0V14" {...line} stroke={C.green} strokeWidth="8" />
        <path d="M14 24a5 5 0 0 1 5-8h4a5 5 0 0 1 5 5v3z" fill={C.coral} />
      </g>
      <g className="jd-leg jd-leg-2">
        <path d="M40 0V14" {...line} stroke={C.green} strokeWidth="8" />
        <path d="M34 24a5 5 0 0 1 5-8h4a5 5 0 0 1 5 5v3z" fill={C.coral} />
      </g>
    </svg>
  );
}

/** 插座和插頭。viewBox 0 0 240 110 */
export function Plug() {
  return (
    <svg viewBox="0 0 240 110" className="jd-plug" aria-hidden="true">
      <rect x="22" y="12" width="78" height="86" rx="14" fill={C.white} />
      <rect x="30" y="20" width="62" height="70" rx="10" fill={C.shelf} />
      <path d="M50 40v12M72 40v12" {...line} stroke={C.ink} strokeWidth="6" />
      <g className="jd-plug-head">
        <path d="M150 55C186 55 178 92 206 90C226 88 228 74 262 78S330 92 460 70" {...line} stroke={C.ink} strokeWidth="8" />
        <path d="M88 44h18v8h-18zM88 60h18v8h-18z" fill={C.gray} />
        <path d="M106 34h26q22 4 22 21t-22 21h-26z" fill={C.coral} />
        <path d="M116 34v42M126 34v42" stroke={C.coralDark} strokeWidth="4" />
      </g>
      <path d="M158 22l10 -10M170 34l14 -6M160 14l2 -10" {...line} stroke={C.mustard} strokeWidth="5" />
    </svg>
  );
}

export function Hand() {
  return (
    <svg viewBox="0 0 90 150" aria-hidden="true">
      <path d="M22 150V84Q22 70 36 70H58Q72 70 72 84V150Z" fill={C.greenSoft} />
      <path d="M20 88Q47 78 74 88V102Q47 92 20 102Z" fill={C.green} />
      <path d="M28 82C18 66 14 48 20 34C24 28 31 31 30 38L31 48C32 40 34 26 40 25C46 25 46 32 45 42C48 30 52 24 58 27C63 30 60 40 57 48C61 42 67 38 70 42C73 46 66 54 63 64C62 72 62 78 62 84Z" fill={C.skin} />
      <path d="M31 48L33 58M45 42L44 56M57 48L54 58" {...line} stroke={C.skinDark} strokeWidth="2.600" />
    </svg>
  );
}
