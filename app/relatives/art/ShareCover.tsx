// 分享縮圖 1200×630。只給 scripts/relatives-assets.mjs 做圖用，網站頁面不會載入。
import { ENDING_COLORS } from "./Endings";
import { Arm, GirlBody, GirlHair, GirlHead, INK, Relative, type Look } from "./People";
import { Fish } from "./Things";
import type { WhoId } from "../questions";

const { wall, ground } = ENDING_COLORS.dodge;

const Seat = ({ who, look, x, y, s }: { who: WhoId; look: Look; x: number; y: number; s: number }) => (
  <g transform={`translate(${x - 100 * s} ${y - 100 * s}) scale(${s})`}>
    <Relative who={who} look={look} />
  </g>
);

function Say({ x, y, w, tail, children }: { x: number; y: number; w: number; tail: number; children: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height="70" rx="30" fill="#fff" />
      <path d={`M${tail} ${y + 62}h34l-14 34z`} fill="#fff" />
      <text x={x + w / 2} y={y + 49} textAnchor="middle" fontSize="38" fill={INK} stroke={INK} strokeWidth="1">
        {children}
      </text>
    </g>
  );
}

/** cat 是貓那張圖的內容（data URL），做圖的時候讀不到網站上的路徑 */
export function ShareCover({ cat }: { cat: string }) {
  return (
    <svg viewBox="0 0 1200 630" width="1200" height="630" fontFamily="'Huninn Relatives', 'Huninn Bank'" style={{ display: "block" }}>
      <rect width="1200" height="630" fill={wall} />
      <g strokeLinejoin="round" fill={INK} stroke={INK}>
        <text x="50" y="142" fontSize="112" strokeWidth="6">過年親戚連環問</text>
        <text x="54" y="208" fontSize="46" strokeWidth="1.5">除夕圍爐，撐過 90 秒。</text>
      </g>
      <Say x={846} y={44} w={310} tail={1040}>怎麼還不買房？</Say>
      <Say x={44} y={246} w={330} tail={120}>年終領幾個月啊？</Say>
      <Say x={810} y={156} w={270} tail={860}>有對象了沒？</Say>
      <Seat who="aunt" look="ask" x={140} y={456} s={1.3} />
      <Seat who="kid" look="happy" x={322} y={446} s={1.25} />
      <Seat who="jiu" look="ask" x={880} y={410} s={1.3} />
      <Seat who="uncle" look="ask" x={1070} y={400} s={1.35} />
      <g transform="translate(600 330) scale(1.4)">
        <GirlHair />
        <GirlBody h={260} />
        <GirlHead look="calm" />
      </g>
      <ellipse cx="600" cy="760" rx="960" ry="204" fill={ground} />
      <g transform="translate(600 330) scale(1.4)">
        <Arm d="M-58 94C-94 112-112 122-118 140" hand={[-120, 150]} />
        <Arm d="M58 94C94 112 112 122 118 140" hand={[120, 150]} />
      </g>
      <g transform="translate(600 556) scale(2.6)">
        <Fish />
      </g>
      {/* 貓往魚走過去。圖面向右邊，翻過來才是往左 */}
      <image href={cat} width="230" height="171" transform="translate(1128 452) scale(-1 1)" />
    </svg>
  );
}
