// 圍爐桌上的人：八位親戚和被問的人。色塊、不描邊。
// 遊戲畫面和結果卡共用，結果卡會把整張 SVG 轉成圖，所以顏色都寫在屬性上，不靠 CSS。
import type { Mood, WhoId } from "../questions";

export const INK = "#2A1A14";
const SKIN = "#F8CBA6";
const SHADE = "#EDA67F";
const BLUSH = "#F0927A";

/** idle＝在旁邊聽；ask＝正在問；wait＝盯著等答案；其他是聽完的反應 */
export type Look = Mood | "idle" | "ask" | "wait" | "sleep" | "chat" | "ko" | "joy";

const line = { fill: "none", stroke: INK, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

type FaceProps = { look: Look; brow?: string; browW?: number; lip?: string; gap?: boolean; spread?: number };

/** 五官。臉的中心在 (100, 100)，左右眼在 x = 100 ± spread */
export function Features({ look, brow = INK, browW = 5, lip = "#B4483C", gap = false, spread = 20 }: FaceProps) {
  const L = 100 - spread;
  const R = 100 + spread;
  const both = (f: (x: number, side: -1 | 1) => React.ReactNode) => (
    <>
      {f(L, -1)}
      {f(R, 1)}
    </>
  );
  const dot = (dx = 0, dy = 0, rx = 5, ry = 6.5) => both((x) => <ellipse cx={x + dx} cy={100 + dy} rx={rx} ry={ry} fill={INK} />);
  const arcUp = both((x) => <path d={`M${x - 8} 103q8-11 16 0`} {...line} strokeWidth="4.5" />);
  const arcDown = both((x) => <path d={`M${x - 8} 99q8 7 16 0`} {...line} strokeWidth="4.5" />);
  const brows = (yl: number, yr: number, tilt = 0) => (
    <>
      <path d={`M${L - 10} ${yl - tilt}q9-6 19 ${tilt * 2}`} {...line} stroke={brow} strokeWidth={browW} />
      <path d={`M${R - 9} ${yr + tilt}q10 ${-6 - tilt} 19 ${-tilt * 2}`} {...line} stroke={brow} strokeWidth={browW} />
    </>
  );
  const teeth = gap ? <path d="M88 121h9v6h-9zM102 121h10v6h-10z" fill="#fff" /> : <path d="M85 121h30v5q-15 4-30 0z" fill="#fff" />;

  switch (look) {
    case "ask":
      return (
        <g>
          {dot(0, 0, 5.5, 7.5)}
          {both((x) => <circle cx={x + 2} cy={97} r="1.8" fill="#fff" />)}
          {brows(80, 80)}
          <g className="rl-talk">
            <path d="M83 120q17-5 34 0-1 21-17 21t-17-21z" fill="#7E2A24" />
            {teeth}
            <path d="M91 135q9-7 18 0-3 6-9 6t-9-6z" fill="#EE7E74" />
          </g>
        </g>
      );
    case "wait":
      return (
        <g>
          {both((x) => <path d={`M${x - 8} 97h16a8 8 0 0 1-16 0z`} fill={INK} />)}
          {both((x) => <path d={`M${x - 9} 96h18`} {...line} strokeWidth="4" />)}
          {brows(84, 78)}
          <path d="M86 126q15 9 29-3" {...line} stroke={lip} strokeWidth="5" />
        </g>
      );
    case "smug":
      return (
        <g>
          {arcDown}
          {brows(80, 80)}
          <path d="M82 120q18 6 36-3-1 17-17 18-14 0-19-15z" fill="#7E2A24" />
          <path d="M84 121q17 5 33-3v4q-16 7-32 2z" fill="#fff" />
        </g>
      );
    case "happy":
    case "chat":
      return (
        <g>
          {arcUp}
          {brows(80, 80)}
          <path d="M82 119h36q-1 20-18 20t-18-20z" fill="#7E2A24" />
          {gap ? teeth : <path d="M83 119h34v5q-17 4-34 0z" fill="#fff" />}
          <path d="M91 134q9-6 18 0-3 5-9 5t-9-5z" fill="#EE7E74" />
        </g>
      );
    case "stun":
      return (
        <g>
          {both((x) => <circle cx={x} cy={100} r="11" fill="#fff" />)}
          {dot(0, 0, 3.4, 3.4)}
          {brows(76, 76)}
          <ellipse cx="100" cy="129" rx="6" ry="7.5" fill="#7E2A24" />
        </g>
      );
    case "sweat":
      return (
        <g>
          {both((x) => <ellipse cx={x} cy={100} rx="10" ry="8.5" fill="#fff" />)}
          {dot(5, -1, 4.2, 5)}
          {brows(83, 83, -4)}
          <path d="M83 129q6-8 11.500 0t11.500 0 11 0" {...line} stroke={lip} strokeWidth="4.5" />
          <path d="M147 58q10 14 0 20-11-6 0-20z" fill="#8FD0EA" />
        </g>
      );
    case "busy":
      return (
        <g>
          {both((x) => <path d={`M${x - 8} 101q8 6 16 0`} {...line} strokeWidth="4.5" />)}
          {brows(84, 82)}
          <ellipse cx="108" cy="128" rx="4.5" ry="5" fill="#7E2A24" />
        </g>
      );
    case "puzzled":
      return (
        <g>
          {both((x) => <ellipse cx={x} cy={100} rx="9.500" ry="9.500" fill="#fff" />)}
          {dot(-1, -5, 4, 4.4)}
          {brows(84, 76)}
          <path d="M89 131q9-6 21-3" {...line} stroke={lip} strokeWidth="5" />
        </g>
      );
    case "ko":
      // 吃鱉：眼睛轉圈、下巴掉下來、滿頭汗
      return (
        <g>
          {both((x) => <circle cx={x} cy={98} r="15" fill="#fff" />)}
          {both((x) => <path d={`M${x} 98q3-3 5 1t-5 6-10-5 6-13 14 5-6 16`} {...line} strokeWidth="3.4" />)}
          {brows(72, 72, -6)}
          <path d="M84 122q16-7 32 0 3 34-16 34t-16-34z" fill="#7E2A24" />
          <path d="M86 122q14-5 28 0v5q-14-4-28 0z" fill="#fff" />
          <path d="M91 146q9-9 18 0-3 8-9 8t-9-8z" fill="#EE7E74" />
          <path d="M150 50q11 15 0 22-12-7 0-22zM46 62q9 12 0 18-9-6 0-18zM162 86q8 11 0 16-8-5 0-16z" fill="#6FC1E4" />
        </g>
      );
    case "joy":
      // 被哄得很開心：笑到眼淚噴出來
      return (
        <g>
          {both((x) => <path d={`M${x - 10} 103q10-15 20 0`} {...line} strokeWidth="5" />)}
          {brows(75, 75)}
          <path d="M76 116h48q0 32-24 32t-24-32z" fill="#7E2A24" />
          {gap ? teeth : <path d="M77 116h46v7q-23 6-46 0z" fill="#fff" />}
          <path d="M88 139q12-9 24 0-4 8-12 8t-12-8z" fill="#EE7E74" />
          <path d="M58 104q-12 4-10 13 10 1 10-13zM142 104q12 4 10 13-10 1-10-13z" fill="#6FC1E4" />
        </g>
      );
    case "sleep":
      return (
        <g>
          {arcDown}
          {brows(86, 86)}
          <ellipse cx="102" cy="129" rx="7" ry="6" fill="#7E2A24" />
        </g>
      );
    default:
      return (
        <g>
          {dot(0, 1, 4.4, 5.4)}
          {brows(83, 83)}
          <path d="M88 125q12 8 24 0" {...line} stroke={lip} strokeWidth="4.5" />
        </g>
      );
  }
}

function Head({ wide = 47, tall = 51, ears = true, cheek = 0.55 }: { wide?: number; tall?: number; ears?: boolean; cheek?: number }) {
  return (
    <g>
      <path d="M82 134h36v36q-18 14-36 0z" fill={SHADE} />
      {ears && (
        <>
          <ellipse cx={100 - wide} cy="104" rx="9" ry="13" fill={SKIN} />
          <ellipse cx={100 + wide} cy="104" rx="9" ry="13" fill={SKIN} />
          <path d={`M${100 - wide - 3} 99q-3 6 1 11M${100 + wide + 3} 99q3 6-1 11`} {...line} stroke={SHADE} strokeWidth="3" />
        </>
      )}
      <ellipse cx="100" cy="100" rx={wide} ry={tall} fill={SKIN} />
      <circle cx="68" cy="118" r="10.500" fill={BLUSH} opacity={cheek} />
      <circle cx="132" cy="118" r="10.500" fill={BLUSH} opacity={cheek} />
      <path d="M100 104q-6 9 1 10" {...line} stroke={SHADE} strokeWidth="4" />
    </g>
  );
}

const Torso = ({ fill, dark }: { fill: string; dark: string }) => (
  <g>
    <path d="M18 340v-90c0-56 24-82 62-86h40c38 4 62 30 62 86v90z" fill={fill} />
    <path d="M44 340v-90c-2-22 0-38 6-52M156 340v-90c2-22 0-38-6-52" {...line} stroke={dark} strokeWidth="5" />
  </g>
);

const Flower = ({ x, y, s = 1, petal, heart }: { x: number; y: number; s?: number; petal: string; heart: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {[0, 72, 144, 216, 288].map((r) => (
      <ellipse key={r} cx="0" cy="-6.500" rx="5" ry="6" fill={petal} transform={`rotate(${r})`} />
    ))}
    <circle r="3.600" fill={heart} />
  </g>
);

const curls = (list: [number, number, number][], fill: string) => list.map(([x, y, r]) => <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill={fill} />);

function Aunt({ look }: { look: Look }) {
  return (
    <g>
      {curls([[100, 48, 36], [64, 60, 27], [136, 60, 27], [47, 90, 24], [153, 90, 24], [48, 122, 21], [152, 122, 21]], "#5A2A3C")}
      <Torso fill="#8A5BAF" dark="#744896" />
      <path d="M78 163l22 26 22-26-8-6H86z" fill={SHADE} />
      <Flower x={52} y={214} petal="#F2D3F0" heart="#F2B632" />
      <Flower x={148} y={210} petal="#F2D3F0" heart="#F2B632" />
      <Flower x={100} y={226} petal="#F2D3F0" heart="#F2B632" />
      <Head ears={false} />
      {curls([[70, 66, 19], [98, 57, 21], [128, 65, 19]], "#5A2A3C")}
      <path d="M58 62q8-12 20-8M92 48q10-8 20 0M124 58q10-4 16 6" {...line} stroke="#7F4458" strokeWidth="4" />
      <circle cx="52" cy="126" r="6.500" fill="#1E9E78" />
      <circle cx="148" cy="126" r="6.500" fill="#1E9E78" />
      <Features look={look} brow="#5A2A3C" lip="#C9304A" />
    </g>
  );
}

function Uncle({ look }: { look: Look }) {
  return (
    <g>
      <Torso fill="#2E6E8E" dark="#235A76" />
      <path d="M76 164l24 30 24-30 8 8-20 30h-24l-20-30z" fill="#F4EAD8" />
      <path d="M60 220h26v30q-13 8-26 0z" fill="#286280" />
      <Head tall={54} cheek={0.75} />
      <path d="M51 104c-7-18-5-34 6-46 5 8 4 22 2 34zM149 104c7-18 5-34-6-46-5 8-4 22-2 34z" fill="#8C8A90" />
      <path d="M78 60q20-9 44 0" {...line} stroke="#FBDDC2" strokeWidth="6" />
      <Features look={look} brow="#77757C" browW={7} />
      <path d="M100 114c-10-3-21 0-24 7 10 1 18-1 24-3 6 2 14 4 24 3-3-7-14-10-24-7z" fill="#8C8A90" />
    </g>
  );
}

function Shen({ look }: { look: Look }) {
  return (
    <g>
      <path d="M44 104C40 50 66 26 100 26s60 24 56 78c0 24-2 42-7 54h-98c-5-12-7-30-7-54z" fill="#2D2836" />
      <Torso fill="#DE5D88" dark="#C24872" />
      <path d="M74 164q26 26 52 0l-8-8H82z" fill={SHADE} />
      <Head ears={false} />
      <path d="M52 94C52 56 74 42 100 42s48 14 48 52c-8-15-22-24-40-27-22 0-42 9-56 27z" fill="#2D2836" />
      <path d="M66 50q12-14 34-14" {...line} stroke="#4D465A" strokeWidth="5" />
      <g fill="none" stroke="#E9B949" strokeWidth="4">
        <circle cx="80" cy="42" r="13" fill="#FFF6E0" fillOpacity=".35" />
        <circle cx="120" cy="42" r="13" fill="#FFF6E0" fillOpacity=".35" />
        <path d="M93 40q7-5 14 0" />
      </g>
      {[[74, 172], [83, 180], [94, 185], [106, 185], [117, 180], [126, 172]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="#FFF3DE" />)}
      <Features look={look} brow="#2D2836" browW={4} lip="#B92C50" />
    </g>
  );
}

function Jiu({ look }: { look: Look }) {
  return (
    <g>
      <Torso fill="#EE8A2C" dark="#D27218" />
      <path d="M78 162l22 44 22-44-8-6H86z" fill={SHADE} />
      <path d="M76 160l24 48-14 6-24-44zM124 160l-24 48 14 6 24-44z" fill="#F6A54E" />
      <Flower x={46} y={216} s={1.25} petal="#FFF0D2" heart="#D0402E" />
      <Flower x={154} y={216} s={1.25} petal="#FFF0D2" heart="#D0402E" />
      <Flower x={66} y={242} s={1.1} petal="#FFF0D2" heart="#D0402E" />
      <path d="M84 168q16 22 32 0" {...line} stroke="#F7CE46" strokeWidth="5" />
      <Head />
      <path d="M52 92C42 50 66 24 106 26c34 0 52 24 42 66-3-14-8-24-16-30-20 6-50 4-68-2-6 8-10 18-12 32z" fill="#2B2320" />
      <path d="M68 46q26-16 56-6M66 54q30-12 62-2" {...line} stroke="#54463F" strokeWidth="4" />
      <Features look={look} brow="#2B2320" browW={6} />
      <path d="M94 146h12l-6 9z" fill="#2B2320" />
    </g>
  );
}

function Ama({ look }: { look: Look }) {
  return (
    <g>
      <circle cx="100" cy="30" r="20" fill="#D9D3E0" />
      <path d="M86 26q14-10 28 0" {...line} stroke="#BDB5C8" strokeWidth="4" />
      <path d="M50 102C44 58 68 38 100 38s56 20 50 64z" fill="#D9D3E0" />
      <Torso fill="#B92F48" dark="#982238" />
      <path d="M72 164q28 20 56 0l-6 22q-22 12-44 0z" fill="#F4E4CA" />
      <path d="M100 186v154" {...line} stroke="#982238" strokeWidth="5" />
      <Flower x={56} y={204} s={1.35} petal="#FFD9DF" heart="#F2B632" />
      <Flower x={144} y={204} s={1.35} petal="#FFD9DF" heart="#F2B632" />
      <Flower x={76} y={234} s={1.1} petal="#8FC79A" heart="#FFF3DE" />
      <Flower x={126} y={236} s={1.1} petal="#8FC79A" heart="#FFF3DE" />
      <Head tall={49} cheek={0.7} />
      <path d="M52 92c4-30 24-44 48-44s44 14 48 44c-12-16-28-24-48-24s-36 8-48 24z" fill="#D9D3E0" />
      <path d="M72 62q12-10 28-10" {...line} stroke="#F1EDF5" strokeWidth="4" />
      <Features look={look} brow="#B9B1C4" browW={4} />
      <path d="M66 128q2 7 7 10M134 128q-2 7-7 10" {...line} stroke={SHADE} strokeWidth="3" />
      <g fill="none" stroke="#C48A2A" strokeWidth="3">
        <circle cx="80" cy="101" r="15" />
        <circle cx="120" cy="101" r="15" />
        <path d="M95 99q5-4 10 0M65 99l-13-3M135 99l13-3" />
      </g>
    </g>
  );
}

function Cousin({ look }: { look: Look }) {
  return (
    <g>
      <Torso fill="#2C2D35" dark="#454752" />
      <path d="M76 150h48v26q-24 14-48 0z" fill="#383A44" />
      <path d="M78 160q22 10 44 0" {...line} stroke="#2C2D35" strokeWidth="3" />
      <Head wide={45} />
      <path d="M53 98C46 66 52 50 60 44l4-18 14 10 10-20 14 14 16-14 4 20 18-6-2 18c12 8 14 26 9 50-3-16-8-26-16-32-22 6-44 4-62 0-8 8-14 18-16 32z" fill="#23283A" />
      <path d="M72 46l8-10M96 42l8-14M120 46l6-10" {...line} stroke="#454C66" strokeWidth="4" />
      <Features look={look} brow="#23283A" browW={6} />
      <g fill="#fff">
        <circle cx="53" cy="106" r="5" />
        <path d="M50 106h6v14a3 3 0 0 1-6 0z" />
        <circle cx="147" cy="106" r="5" />
        <path d="M144 106h6v14a3 3 0 0 1-6 0z" />
      </g>
    </g>
  );
}

function Kid({ look }: { look: Look }) {
  return (
    <g transform="translate(18 62) scale(.82)">
      <Torso fill="#F4B62C" dark="#D99A12" />
      <path d="M62 168q38 32 76 0l-6-14H68z" fill="#E3A41C" />
      <path d="M86 184v24M114 184v24" {...line} stroke="#FFF3DE" strokeWidth="5" />
      <Head wide={51} tall={49} cheek={0.8} />
      <path d="M45 96C40 50 66 28 100 28s60 22 55 68c-4-8-8-12-12-14q-43-8-86 0c-4 2-8 6-12 14z" fill="#3E2A22" />
      <path d="M66 48q14-12 32-12" {...line} stroke="#644538" strokeWidth="5" />
      <Features look={look} brow="#3E2A22" browW={4} gap spread={21} />
    </g>
  );
}

function Wang({ look }: { look: Look }) {
  return (
    <g>
      {curls([[60, 74, 24], [140, 74, 24], [52, 100, 19], [148, 100, 19], [100, 44, 34], [72, 52, 24], [128, 52, 24]], "#94502F")}
      <Torso fill="#6CB3D3" dark="#4F98BA" />
      <path d="M78 163l22 24 22-24-8-6H86z" fill={SHADE} />
      <path d="M34 180l130 82 16-14L48 170z" fill="#7A4A2E" />
      <Head ears={false} />
      {curls([[60, 84, 13], [140, 84, 13]], "#94502F")}
      <Features look={look} brow="#94502F" lip="#C9304A" />
      <path d="M30 74c18-28 122-28 140 0-14 16-126 16-140 0z" fill="#1F9A72" />
      <path d="M30 74c14 16 126 16 140 0-10 22-130 22-140 0z" fill="#177A5A" />
      <path d="M56 62q42-14 88 0" {...line} stroke="#5CC39F" strokeWidth="5" />
    </g>
  );
}

/** 走錯門的外送員：安全帽、防風外套，手上一杯珍奶。不用任何一家外送的顏色 */
export function Rider({ look }: { look: Look }) {
  return (
    <g>
      <Torso fill="#3E8E93" dark="#2D7075" />
      <path d="M31 214q69 22 138 0v18q-69 22-138 0z" fill="#F7EFD2" />
      <path d="M100 172v168" {...line} stroke="#2D7075" strokeWidth="5" />
      <path d="M72 158l28 20 28-20 6 16-34 24-34-24z" fill="#2D7075" />
      <Head ears={false} />
      <path d="M40 100C34 46 62 20 100 20s66 26 60 80c-4-8-10-14-16-18q-44-18-88 0c-6 4-12 10-16 18z" fill="#FFF8E8" />
      <path d="M90 21q10-2 20 0v54q-10-1-20 0z" fill="#E2683C" />
      <path d="M46 74q54-34 108 0l-3 13q-51-27-102 0z" fill="#9CCFDD" />
      <path d="M58 68q18-10 34-11" {...line} stroke="#E3F4F8" strokeWidth="4" />
      <path d="M54 112q4 34 34 42M146 112q-4 34-34 42" {...line} stroke="#6B5A48" strokeWidth="4" />
      <Features look={look} brow="#3A2A22" browW={6} />
      <g transform="translate(158 206) rotate(8)">
        <path d="M2-52l8-26" {...line} stroke="#E2683C" strokeWidth="7" />
        <path d="M-22-44h44l-6 62h-32z" fill="#E8C39A" />
        <path d="M-24-52h48v10h-48z" fill="#FFF8E8" />
        {[[-9, 8], [2, 10], [10, 5], [-3, -1], [7, -5]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="4.500" fill="#3A2320" />)}
        <circle cx="-15" cy="-10" r="12" fill={SKIN} />
      </g>
    </g>
  );
}

const CAST: Record<WhoId, (p: { look: Look }) => React.ReactNode> = {
  aunt: Aunt, uncle: Uncle, shen: Shen, jiu: Jiu, ama: Ama, cousin: Cousin, kid: Kid, wang: Wang,
};

/** 200×250 的半身像，直接放進別的 SVG */
export function Relative({ who, look = "idle" }: { who: WhoId; look?: Look }) {
  const Who = CAST[who];
  return <Who look={look} />;
}

// ── 被問的人：長髮、圓眼鏡、綠毛衣 ───────────────────
const HAIR = "#6B4130";
const HAIR_DARK = "#54301F";
const KNIT = "#4F8159";
const KNIT_DARK = "#3C6847";

export type GirlLook = "calm" | "smile" | "open" | "side" | "chew" | "grin" | "tired";

/** 頭。中心在 (0, 0)，臉半徑約 47 */
export function GirlHead({ look = "calm" }: { look?: GirlLook }) {
  const eye = (x: number) => {
    if (look === "calm" || look === "chew") return <path d={`M${x - 8} -1q8 7 16 0`} {...line} strokeWidth="4.200" />;
    if (look === "grin") return <path d={`M${x - 8} 3q8-10 16 0`} {...line} strokeWidth="4.200" />;
    if (look === "tired") return <path d={`M${x - 7} 0h14`} {...line} strokeWidth="4.200" />;
    const dx = look === "side" ? 5 : 0;
    return <ellipse cx={x + dx} cy="1" rx="4.600" ry="5.800" fill={INK} />;
  };
  return (
    <g>
      <ellipse cx="0" cy="2" rx="45" ry="48" fill={SKIN} />
      <circle cx="-30" cy="21" r="10" fill={BLUSH} opacity=".6" />
      <circle cx="30" cy="21" r="10" fill={BLUSH} opacity=".6" />
      {eye(-18)}
      {eye(18)}
      <path d="M-28-20q9-6 18-1M10-21q9-5 18 1" {...line} stroke={HAIR_DARK} strokeWidth="4.500" />
      <path d="M1 8q-5 8 1 9" {...line} stroke={SHADE} strokeWidth="3.500" />
      {look === "open" ? (
        <path d="M-9 25q10-4 20 0-1 12-10 12t-10-12z" fill="#7E2A24" />
      ) : look === "grin" ? (
        <path d="M-13 24h26q-1 14-13 14t-13-14z" fill="#7E2A24" />
      ) : look === "chew" ? (
        <>
          <ellipse cx="-31" cy="24" rx="15" ry="13" fill={SKIN} />
          <ellipse cx="31" cy="24" rx="15" ry="13" fill={SKIN} />
          <circle cx="-32" cy="24" r="9" fill={BLUSH} opacity=".6" />
          <circle cx="32" cy="24" r="9" fill={BLUSH} opacity=".6" />
          <path d="M-5 29q5-4 10 0" {...line} stroke="#B4483C" strokeWidth="4" />
        </>
      ) : look === "tired" ? (
        <path d="M-9 30h18" {...line} stroke="#B4483C" strokeWidth="4" />
      ) : (
        <path d="M-10 27q10 9 20 0" {...line} stroke="#B4483C" strokeWidth="4" />
      )}
      <g fill="none" stroke={INK} strokeWidth="3.600">
        <circle cx="-18" cy="1" r="15.500" />
        <circle cx="18" cy="1" r="15.500" />
        <path d="M-3-1q3-3 6 0M-33-3l-11-4M33-3l11-4" />
      </g>
      <path d="M12-54C-34-58-56-28-50 14c2-20 14-34 32-42C-4-34 6-42 12-54z" fill={HAIR} />
      <path d="M8-54C44-56 58-24 50 14c-4-20-12-32-24-42C18-34 12-42 8-54z" fill={HAIR} />
      <path d="M-40-14q8-18 28-26" {...line} stroke={HAIR_DARK} strokeWidth="3" />
      <g transform="translate(-41 -20)">
        <path d="M0 14C-4 6-6 0-4-6" {...line} stroke="#2F6B40" strokeWidth="3" />
        <path d="M-4-4c-16 0-20-12-18-22 12 0 20 8 18 22z" fill="#5BA265" />
        <path d="M-4-2C-4-16 6-22 16-20c0 12-8 20-20 18z" fill="#478C54" />
      </g>
    </g>
  );
}

/** 頭髮後面那一大片，畫在身體後面 */
export const GirlHair = () => (
  <g>
    <path d="M0-56C-42-56-60-24-58 20c1 38-16 60-28 88-8 22 8 40 30 34 20-6 92-6 112 0 22 6 38-12 30-34C74 80 57 58 58 20 60-24 42-56 0-56z" fill={HAIR} />
    <path d="M-58 36c-2 30-17 48-28 72-8 22 8 40 30 34 10-3 22-4 34-5C-46 108-54 72-58 36z" fill={HAIR_DARK} />
  </g>
);

/** 上半身，肩膀在 y = 60～ */
export const GirlBody = ({ h = 190 }: { h?: number }) => (
  <g>
    <path d="M-15 38h30v28q-15 10-30 0z" fill={SHADE} />
    <path d={`M-80 ${h}V160c0-52 14-84 56-92h48c42 8 56 40 56 92v${h - 160}z`} fill={KNIT} />
    <path d="M-26 56q26 13 52 0l4 22q-30 16-60 0z" fill={KNIT} />
    <path d="M-16 64l-2 16M-6 67l-1 17M6 67l1 17M16 64l2 16" {...line} stroke={KNIT_DARK} strokeWidth="3" />
    <path d={`M-50 ${h}V160q-1-20 4-34M50 ${h}V160q1-20-4-34`} {...line} stroke={KNIT_DARK} strokeWidth="4" />
  </g>
);

/** 手臂：從肩膀到手的一段粗線，加上手掌。under＝筷子之類要壓在手掌下面的東西 */
export function Arm({ d, hand, under }: { d: string; hand: [number, number]; under?: React.ReactNode }) {
  return (
    <g>
      <path d={d} {...line} stroke={KNIT_DARK} strokeWidth="35" />
      <path d={d} {...line} stroke={KNIT} strokeWidth="31" />
      {under}
      <circle cx={hand[0]} cy={hand[1]} r="15" fill={SKIN} />
    </g>
  );
}
