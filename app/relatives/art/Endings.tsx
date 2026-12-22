// 十種結局各一張場景，放在結果卡中間。1080×660，桌面從 y = 540 左右開始。
// y 在 64 以內是副標題的位置，要留空。
// 背景牆色和下面的桌面由 card.ts 塗，顏色在 ENDING_COLORS。
import type { EndingId } from "../game";
import type { WhoId } from "../questions";
import { Arm, GirlBody, GirlHair, GirlHead, INK, Relative, type GirlLook, type Look } from "./People";
import { catSrc } from "./cats";
import { Bowl, Bubble, Chicken, Cup, Fish, Greens, Hmm, HotPot, Oranges, QuestionMark, RedEnvelope } from "./Things";

/** wall＝牆；ground＝桌面和卡片下半；ink＝標題的字 */
export const ENDING_COLORS: Record<EndingId, { wall: string; ground: string; ink: string }> = {
  dodge: { wall: "#BFE0CF", ground: "#CF3B2E", ink: INK },
  flip: { wall: "#F9CC4F", ground: "#C8382C", ink: INK },
  nod: { wall: "#F9CDC4", ground: "#C23A3C", ink: INK },
  flood: { wall: "#BBDCEC", ground: "#C8502A", ink: INK },
  mix: { wall: "#F6B04C", ground: "#A93A2B", ink: INK },
  pro: { wall: "#25375F", ground: "#8F2F35", ink: "#FFF3DE" },
  cat: { wall: "#F2A48C", ground: "#B5352F", ink: INK },
  mute: { wall: "#F8DDB2", ground: "#CB3E30", ink: INK },
  dishes: { wall: "#A5D8D8", ground: "#2C6A70", ink: INK },
  silence: { wall: "#39406B", ground: "#7C2A3C", ink: "#FFF3DE" },
};

const at = (x: number, y: number, s = 1, r = 0) => `translate(${x} ${y}) scale(${s})${r ? ` rotate(${r})` : ""}`;
const stroke = { fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

/** 親戚：cx 是臉的中心 */
const Seat = ({ who, look, x, y, s = 1.35 }: { who: WhoId; look: Look; x: number; y: number; s?: number }) => (
  <g transform={`translate(${x - 100 * s} ${y - 100 * s}) scale(${s})`}>
    <Relative who={who} look={look} />
  </g>
);

const Girl = ({ x, y, s = 1.6, look, children, back }: { x: number; y: number; s?: number; look: GirlLook; children?: React.ReactNode; back?: React.ReactNode }) => (
  <g transform={at(x, y, s)}>
    <GirlHair />
    {back}
    <GirlBody h={250} />
    <GirlHead look={look} />
    {children}
  </g>
);

const Table = ({ fill, y = 540 }: { fill: string; y?: number }) => <ellipse cx="540" cy={y + 190} rx="860" ry="190" fill={fill} />;

const Ask = ({ x, y, s = 1, r = 0, fill = "#fff", mark = INK }: { x: number; y: number; s?: number; r?: number; fill?: string; mark?: string }) => (
  <g transform={at(x, y, s, r)}>
    <Bubble w={104} h={92} fill={fill} />
    <QuestionMark size={76} fill={mark} />
  </g>
);

function Dodge() {
  return (
    <>
      <Seat who="aunt" look="busy" x={125} y={310} />
      <Seat who="kid" look="puzzled" x={276} y={352} s={1.3} />
      <Seat who="uncle" look="busy" x={806} y={350} s={1.25} />
      <Seat who="shen" look="busy" x={962} y={310} />
      <Ask x={170} y={112} s={0.86} r={-14} mark="#AAB6B0" />
      <Ask x={905} y={112} s={0.86} r={14} mark="#AAB6B0" />
      <Ask x={748} y={150} s={0.62} r={-8} mark="#AAB6B0" />
      <Girl x={540} y={200} look="open" />
      <Table fill={ENDING_COLORS.dodge.ground} />
      <g transform={at(540, 200, 1.6)}>
        <Arm d="M-58 94C-94 116-108 138-112 168" hand={[-112, 180]} />
        <Arm d="M58 94C94 116 108 138 112 168" hand={[112, 180]} />
      </g>
      <g transform={at(540, 500, 2.75)}>
        <Fish />
      </g>
      <g transform={at(150, 600, 1.35)}>
        <Greens />
      </g>
      <g transform={at(935, 602, 1.35)}>
        <Bowl />
      </g>
    </>
  );
}

function Flip() {
  return (
    <>
      <Seat who="jiu" look="stun" x={760} y={330} />
      <Seat who="cousin" look="sweat" x={945} y={300} />
      <Girl x={235} y={250} look="grin" />
      <Table fill={ENDING_COLORS.flip.ground} />
      <g {...stroke} stroke="#fff" strokeWidth="13" opacity=".9">
        <path d="M432 250C480 214 520 190 566 172M440 300C490 266 540 236 590 216M462 344C500 318 540 292 580 270" />
      </g>
      <Ask x={665} y={150} s={1.5} r={14} />
      <g transform={at(235, 250, 1.6)}>
        <Arm
          d="M58 92C92 104 104 84 106 56"
          hand={[106, 44]}
          under={
            <g transform="translate(106 44) rotate(24)">
              <path d="M0 8v-30" {...stroke} stroke="#8A5A36" strokeWidth="13" />
              <circle cx="0" cy="-54" r="37" fill="#C5342B" />
              <path d="M-26-29a37 37 0 0 0 52 0z" fill="#EBC48F" />
            </g>
          }
        />
      </g>
      <g transform={at(470, 588, 1.45)}>
        <Chicken />
      </g>
      <g transform={at(880, 605, 1.35)}>
        <Oranges />
      </g>
    </>
  );
}

function Nod() {
  return (
    <>
      <Seat who="aunt" look="ask" x={130} y={350} />
      <Seat who="jiu" look="ask" x={300} y={390} s={1.2} />
      <Seat who="cousin" look="ask" x={790} y={390} s={1.2} />
      <Seat who="wang" look="ask" x={955} y={350} />
      <Ask x={110} y={134} s={1} r={-8} />
      <Ask x={975} y={134} s={1} r={8} />
      <Ask x={276} y={196} s={0.74} r={6} />
      <Ask x={812} y={196} s={0.74} r={-6} />
      <g transform={at(394, 122, 0.92)}>
        <Bubble w={150} h={96} tail={38} fill="#A9DE84" />
        <g transform="translate(-33 0)"><Hmm size={62} /></g>
        <g transform="translate(33 0)"><Hmm size={62} /></g>
      </g>
      <g transform={at(694, 126, 0.92)}>
        <Bubble w={96} h={88} tail={-24} fill="#A9DE84" />
        <Hmm size={62} />
      </g>
      <Girl x={540} y={258} look="calm" />
      <Table fill={ENDING_COLORS.nod.ground} />
      <g transform={at(540, 258, 1.6)}>
        <Arm d="M-58 96C-80 130-74 150-40 152" hand={[-26, 152]} />
        <Arm d="M58 96C80 130 74 150 40 152" hand={[26, 152]} />
        <g transform="translate(0 150)"><Cup fill="#D08A3C" /></g>
      </g>
      <g transform={at(210, 600, 1.35)}><Oranges /></g>
      <g transform={at(860, 596, 1.35)}><Fish /></g>
    </>
  );
}

function Flood() {
  const box = (x: number, y: number, w: number, fill: string) => <rect x={x} y={y} width={w} height="36" rx="8" fill={fill} />;
  return (
    <>
      <g transform="translate(85 52) scale(.86)">
        <rect x="372" y="20" width="470" height="350" rx="16" fill="#8A5A36" />
        <rect x="388" y="36" width="438" height="318" rx="8" fill="#FFFDF6" />
        {box(552, 56, 110, "#E2574A")}
        {box(424, 132, 96, "#F2B632")}
        {box(560, 132, 96, "#F2B632")}
        {box(694, 132, 96, "#F2B632")}
        <path d="M607 92v40M472 132v-20h270v20" {...stroke} stroke={INK} strokeWidth="6" />
        <path d="M424 316l58-34 50 16 66-62 58 22 60-56 70-18" {...stroke} stroke="#2E7E9E" strokeWidth="12" />
        <path d="M424 200h110M424 226h70M690 306h100M690 330h64" {...stroke} stroke="#C9C2B4" strokeWidth="10" />
      </g>
      <Seat who="uncle" look="sleep" x={530} y={430} s={1.2} />
      <Seat who="aunt" look="sleep" x={720} y={440} s={1.2} />
      <Seat who="shen" look="sleep" x={930} y={400} />
      <g {...stroke} stroke={INK} strokeWidth="11">
        <path d="M962 206h42l-42 50h42" />
        <path d="M1016 132h32l-32 38h32" strokeWidth="9" />
        <path d="M790 306h26l-26 30h26" strokeWidth="8" />
      </g>
      <Girl x={190} y={250} look="open" />
      <Table fill={ENDING_COLORS.flood.ground} />
      <g transform={at(190, 250, 1.6)}>
        <Arm
          d="M58 92C96 96 112 70 116 40"
          hand={[117, 30]}
          under={<path d="M112 46L152-50" {...stroke} stroke={INK} strokeWidth="6" />}
        />
      </g>
      <g transform={at(480, 610, 1.35)}><Greens /></g>
      <g transform={at(800, 606, 1.4)}><Bowl /></g>
    </>
  );
}

function Mix() {
  return (
    <>
      <Seat who="ama" look="happy" x={130} y={340} />
      <Seat who="uncle" look="stun" x={300} y={400} s={1.15} />
      <Seat who="shen" look="stun" x={800} y={400} s={1.15} />
      <Seat who="kid" look="happy" x={955} y={330} s={1.4} />
      <Ask x={170} y={120} s={0.95} r={-16} />
      <Ask x={945} y={120} s={0.95} r={14} />
      <Ask x={352} y={210} s={0.7} r={10} />
      <g {...stroke} stroke="#fff" strokeWidth="11" opacity=".85">
        <path d="M746 100l40-22M760 136l48-6M740 176l42 16" />
      </g>
      <Girl x={510} y={270} look="side" />
      <g transform={at(510, 270, 1.6)}>
        <Arm
          d="M58 94C100 104 108 62 100 24"
          hand={[99, 12]}
          under={<path d="M94 24L94-92M106 24L128-88" {...stroke} stroke="#7A3B22" strokeWidth="7" />}
        />
      </g>
      <Ask x={684} y={134} s={1} r={6} />
      <Table fill={ENDING_COLORS.mix.ground} />
      <g transform={at(510, 270, 1.6)}>
        <Arm d="M-58 96C-82 130-74 154-30 156" hand={[-14, 158]} />
        <g transform="translate(16 164) scale(1.15)"><Bowl /></g>
      </g>
      <g transform={at(190, 596, 1.35)}><Fish /></g>
      <g transform={at(880, 604, 1.35)}><Chicken /></g>
    </>
  );
}

function Pro() {
  return (
    <>
      {[[44, 120, 5], [570, 130, 4], [1010, 96, 5], [900, 230, 4], [40, 300, 4], [1046, 330, 4]].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="#FBE7A8" />
      ))}
      <g {...stroke} strokeWidth="9">
        <path d="M880 130v-44M880 130v44M880 130h-44M880 130h44M880 130l-31-31M880 130l31-31M880 130l-31 31M880 130l31 31" stroke="#F58A6B" />
        <path d="M990 230v-26M990 230v26M990 230h-26M990 230h26M990 230l-18-18M990 230l18-18M990 230l-18 18M990 230l18 18" stroke="#8FD0EA" strokeWidth="7" />
      </g>
      <rect x="84" y="96" width="440" height="480" rx="10" fill="#B9453A" />
      <rect x="112" y="124" width="384" height="460" fill="#FFD97A" />
      <Seat who="ama" look="happy" x={210} y={330} s={1.15} />
      <Seat who="wang" look="happy" x={400} y={310} s={1.15} />
      <Seat who="kid" look="happy" x={305} y={380} s={1.2} />
      <Table fill={ENDING_COLORS.pro.ground} y={560} />
      <Girl
        x={730}
        y={260}
        look="grin"
        back={
          <g transform="translate(-82 36)">
            {[-46, -22, 2, 26].map((r) => (
              <g key={r} transform={`rotate(${r - 20}) translate(0 -46)`}><RedEnvelope /></g>
            ))}
          </g>
        }
      />
      <g transform={at(730, 260, 1.6)}>
        <Arm d="M-58 94C-96 112-104 84-88 62" hand={[-84, 52]} />
        <Arm d="M58 94C88 118 104 134 104 152" hand={[104, 160]} />
        <g transform="translate(108 170)">
          <path d="M-20 8q18-34 38 0" {...stroke} stroke="#E8D8B8" strokeWidth="6" />
          <image href={catSrc("head")} x="-43" y="-35" width="86" height="86" />
          <path d="M-46 24h92l-8 74h-76z" fill="#F0E2C4" />
          <path d="M-46 24h92l-1.500 14h-89z" fill="#DBC8A2" />
        </g>
      </g>
    </>
  );
}

function CatEnding() {
  return (
    <>
      <Seat who="aunt" look="stun" x={120} y={320} />
      <Seat who="uncle" look="stun" x={286} y={380} s={1.2} />
      <Seat who="cousin" look="stun" x={960} y={330} />
      <Girl x={800} y={290} s={1.35} look="grin">
        <Arm d="M-54 96C-82 104-84 76-70 52" hand={[-66, 42]} />
      </Girl>
      <Table fill={ENDING_COLORS.cat.ground} y={530} />
      {/* 坐在桌上，耳朵不能碰到上面那行字，尾巴在左邊 */}
      <image href={catSrc("sit")} x="322" y="99" width="403" height="506.700" />
      <g transform={at(222, 590, 1.5)}>
        <ellipse cx="0" cy="4" rx="78" ry="18" fill="#C9D8DC" />
        <ellipse cx="0" cy="0" rx="78" ry="18" fill="#FDFBF4" />
        <path d="M-34-6h70M-16-18v24M2-18v24M20-18v24" {...stroke} stroke="#D9CDB4" strokeWidth="6" />
        <path d="M36-6l22-14v28z" fill="#D06A34" />
        <path d="M-34-22c-18 0-32 8-34 16 4 10 18 16 34 16z" fill="#E8894A" />
        <path d="M-54-10l8 8M-46-10l-8 8" {...stroke} stroke={INK} strokeWidth="3.500" />
      </g>
      <g transform={at(884, 604, 1.4) + " rotate(168)"}><Bowl rice={false} /></g>
      <g {...stroke} strokeWidth="9" stroke="#7A3B22"><path d="M770 640l110 14M742 616l84-20" /></g>
    </>
  );
}

function Mute() {
  return (
    <>
      <Seat who="aunt" look="chat" x={120} y={330} />
      <Seat who="shen" look="ask" x={290} y={370} s={1.25} />
      <Seat who="wang" look="chat" x={800} y={370} s={1.25} />
      <Seat who="uncle" look="ask" x={965} y={330} />
      <Ask x={170} y={122} />
      <Ask x={912} y={122} />
      <g transform={at(352, 160)}>
        <Bubble w={92} h={84} tail={-18} fill="#FFE38A" />
        <path d="M0-24v26" {...stroke} stroke={INK} strokeWidth="13" />
        <circle cy="22" r="7.500" fill={INK} />
      </g>
      <g transform={at(728, 160)}>
        <Bubble w={92} h={84} tail={18} fill="#FFE38A" />
        <path d="M0-24v26" {...stroke} stroke={INK} strokeWidth="13" />
        <circle cy="22" r="7.500" fill={INK} />
      </g>
      <Girl x={540} y={250} look="chew" />
      <Table fill={ENDING_COLORS.mute.ground} />
      <g transform={at(540, 250, 1.6)}>
        <Arm d="M-58 96C-86 136-70 150-34 142" hand={[-22, 138]} />
        <g transform="translate(0 124) scale(1.2)"><Bowl /></g>
        <Arm
          d="M58 96C86 128 76 118 50 96"
          hand={[44, 88]}
          under={<path d="M54 94L6 46M58 86L14 40" {...stroke} stroke="#7A3B22" strokeWidth="5" />}
        />
      </g>
      <g transform={at(230, 594, 1.4)}><Chicken /></g>
      <g transform={at(850, 594, 1.4)}><HotPot /></g>
    </>
  );
}

function Dishes() {
  const stack = (x: number, n: number, w: number) =>
    Array.from({ length: n }, (_, i) => (
      <g key={`${x}-${i}`}>
        <ellipse cx={x + (i % 3) * 4 - 4} cy={545 - i * 25} rx={w} ry="19" fill="#B8CBD0" />
        <ellipse cx={x + (i % 3) * 4 - 4} cy={538 - i * 25} rx={w} ry="19" fill="#FFFDF6" />
        <ellipse cx={x + (i % 3) * 4 - 4} cy={538 - i * 25} rx={w * 0.62} ry="10" fill="#E3ECEB" />
      </g>
    ));
  const foam: [number, number, number][] = [[430, 556, 40], [486, 540, 46], [548, 534, 50], [612, 542, 44], [664, 558, 38], [580, 560, 44], [512, 566, 40]];
  return (
    <>
      <g {...stroke} stroke="#8FC8C9" strokeWidth="5">
        <path d="M0 110h1080M0 250h1080M0 390h1080M130 0v110M390 0v110M650 0v110M910 0v110M0 110M260 110v140M520 110v140M780 110v140M1040 110v140M130 250v140M390 250v140M650 250v140M910 250v140M260 390v160M520 390v160M780 390v160M1040 390v160" />
      </g>
      <path d="M868 60h212v500H868z" fill="#8A5A36" />
      <path d="M890 82h190v478H890z" fill="#FFD97A" />
      <Seat who="aunt" look="ask" x={1010} y={250} s={1.05} />
      <Seat who="kid" look="ask" x={962} y={400} s={1.15} />
      <path d="M868 60h30v500h-30z" fill="#6E452A" />
      <Girl x={540} y={230} look="calm">
        <path d="M-42 92h84v140h-84z" fill="#FFE38A" />
        <path d="M-42 92L-22 62M42 92L22 62" {...stroke} stroke="#FFE38A" strokeWidth="9" />
        <path d="M-20 130h40v26q-20 12-40 0z" fill="#F2C94C" />
      </Girl>
      <path d="M0 560h1080v110H0z" fill={ENDING_COLORS.dishes.ground} />
      <path d="M0 548h1080v24H0z" fill="#DCE8E8" />
      <path d="M350 548h390v30q-195 26-390 0z" fill="#9FB6BA" />
      <g transform={at(540, 230, 1.6)}>
        <Arm d="M-58 96C-84 134-72 168-40 186" hand={[-36, 188]} />
        <Arm d="M58 96C84 134 72 168 40 186" hand={[36, 188]} />
        <path d="M-60 166q-4 22 18 30M60 166q4 22-18 30" {...stroke} stroke="#F2718A" strokeWidth="31" />
      </g>
      {foam.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#FFFFFF" />)}
      {foam.slice(1, 5).map(([x, y, r]) => <path key={x} d={`M${x - r * 0.5} ${y - r * 0.3}q${r * 0.3}-${r * 0.4} ${r * 0.8}-${r * 0.3}`} {...stroke} stroke="#CFE6EA" strokeWidth="6" />)}
      {stack(120, 13, 92)}
      {stack(290, 7, 78)}
      {stack(792, 5, 72)}
      <g fill="#fff" opacity=".8">
        <circle cx="400" cy="120" r="20" />
        <circle cx="356" cy="196" r="12" />
        <circle cx="704" cy="96" r="26" />
        <circle cx="760" cy="180" r="13" />
      </g>
    </>
  );
}

function Silence() {
  const dim = (who: WhoId, x: number, y: number, s: number) => (
    <g key={who}>
      <g transform={`translate(${x - 100 * s} ${y - 100 * s}) scale(${s})`}>
        <Relative who={who} look="stun" />
      </g>
    </g>
  );
  return (
    <>
      {dim("shen", 118, 330, 1.35)}
      {dim("uncle", 284, 380, 1.2)}
      {dim("jiu", 800, 380, 1.2)}
      {dim("aunt", 962, 330, 1.35)}
      <linearGradient id="rl-dusk" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#2B2F58" stopOpacity="0" />
        <stop offset=".3" stopColor="#2B2F58" stopOpacity=".62" />
      </linearGradient>
      <path d="M0 0h1080v660H0z" fill="url(#rl-dusk)" />
      {[[118, 330, 1.35], [284, 380, 1.2], [800, 380, 1.2], [962, 330, 1.35]].map(([x, y, s]) => (
        <g key={x} transform={at(x, y, s)}>
          <circle cx="-20" r="11" fill="#fff" />
          <circle cx="20" r="11" fill="#fff" />
          <circle cx="-20" r="3.600" fill={INK} />
          <circle cx="20" r="3.600" fill={INK} />
        </g>
      ))}
      <path d="M474 122h132l214 538H260z" fill="#FFE9A8" opacity=".2" />
      <path d="M540 72v18" {...stroke} stroke="#F2B632" strokeWidth="7" />
      <path d="M470 122q70-60 140 0z" fill="#F2B632" />
      <ellipse cx="540" cy="123" rx="44" ry="8" fill="#FFF6D8" />
      <Girl x={540} y={246} look="calm" />
      <Table fill={ENDING_COLORS.silence.ground} />
      <g transform={at(540, 246, 1.6)}>
        <Arm d="M-58 96C-84 134-72 156-44 158" hand={[-32, 158]} />
        <g transform="translate(-4 152) scale(1.15)"><Bowl /></g>
        <Arm
          d="M58 96C98 118 100 84 74 64"
          hand={[64, 58]}
          under={
            <g transform="translate(50 50) rotate(-62)">
              <path d="M0 0v-26" {...stroke} stroke="#FFF4E2" strokeWidth="8" />
              <path d="M-15-24c-4-28 34-28 30 0-4 14-26 14-30 0z" fill="#D98A35" />
              <circle cx="-4" cy="4" r="6" fill="#FFF4E2" />
              <circle cx="5" cy="4" r="6" fill="#FFF4E2" />
            </g>
          }
        />
      </g>
      <g fill="#FFF3DE">
        {[-34, 0, 34].map((d) => <circle key={d} cx={206 + d} cy={160} r="9" />)}
        {[-34, 0, 34].map((d) => <circle key={d} cx={880 + d} cy={160} r="9" />)}
      </g>
      <g transform={at(230, 600, 1.35)} opacity=".75"><Fish /></g>
      <g transform={at(850, 604, 1.35)} opacity=".75"><Oranges /></g>
    </>
  );
}

const SCENES: Record<EndingId, () => React.ReactNode> = {
  dodge: Dodge, flip: Flip, nod: Nod, flood: Flood, mix: Mix, pro: Pro, cat: CatEnding, mute: Mute, dishes: Dishes, silence: Silence,
};

export function EndingScene({ id }: { id: EndingId }) {
  const Scene = SCENES[id];
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 660" width="1080" height="660">
      <Scene />
    </svg>
  );
}
