// 這頁的圖：晚上的房子剖面、走廊燈下的貓、房間的窗戶。全部是 SVG，頁面和分享縮圖共用。

const INK = "#1D2B2F";
const HAIR = "#7A4636";
const HAIR_DARK = "#54281C";
const SKIN = "#F8C9A6";
const BLUSH = "#F2A07F";
const SWEATER = "#4E7D5B";
const SWEATER_DARK = "#38614A";
const FUR = "#FBF4E4";
const FUR_SHADE = "#EFDDBB";
const MASK = "#754838";
const EAR = "#3B221A";
const EAR_IN = "#D9A184";
const NOSE = "#EE9A8C";
const PAPER = "#FFFDF6";

const line = { fill: "none", stroke: INK, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** 坐著抬頭看燈的布偶貓，腳底在 (0,0)，高約 86 */
function SittingCat() {
  return (
    <g>
      <path d="M14-2c22 6 44 2 44-18 0-8-10-8-10 0 0 9-12 9-26 6z" fill={MASK} />
      <path d="M-24 0c-6-26 2-50 24-50s30 24 24 50z" fill={FUR} />
      <path d="M10 0c10-8 14-24 8-38 10 8 12 24 6 38z" fill={FUR_SHADE} />
      <path d="M-13 0c-1-7 11-7 11 0zM2 0c0-7 12-7 11 0z" fill={PAPER} />
      <g transform="translate(0-58)">
        <path d="M-26-8l-3-24c0-4 4-5 6-3l18 14zM26-8l3-24c0-4-4-5-6-3L5-21z" fill={EAR} />
        <path d="M-22-12l-2-15 13 10zM22-12l2-15-13 10z" fill={EAR_IN} />
        <ellipse cx="0" cy="0" rx="30" ry="24" fill={FUR} />
        <path d="M0-24c-18 0-30 10-30 24 0 3 1 6 2 8 8 1 16-1 20-6S-2-10 0-24zM0-24c18 0 30 10 30 24 0 3-1 6-2 8-8 1-16-1-20-6S2-10 0-24z" fill={MASK} />
        <g className="ms-blink">
          <ellipse cx="-13" cy="-2" rx="5" ry="6" fill="#7DB4DC" />
          <ellipse cx="13" cy="-2" rx="5" ry="6" fill="#7DB4DC" />
          <ellipse cx="-13" cy="-4" rx="2.6" ry="3.6" fill={INK} />
          <ellipse cx="13" cy="-4" rx="2.6" ry="3.6" fill={INK} />
          <circle cx="-12" cy="-5.4" r="1.1" fill="#fff" />
          <circle cx="14" cy="-5.4" r="1.1" fill="#fff" />
        </g>
        <path d="M-3.5 6c1-1.4 6-1.4 7 0 .4 1-2 3.6-3.5 3.6S-4 7-3.5 6z" fill={NOSE} />
        <path d="M0 9.6v2M0 11.6q-4 4-8 1M0 11.6q4 4 8 1" {...line} strokeWidth="1.8" />
        <path d="M-20 8l-15-2M-20 11l-14 3M20 8l15-2M20 11l14 3" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** 戴眼鏡看帳單的女生，桌面在 y=0 */
function GirlWithBill() {
  return (
    <g>
      <path d="M-50 0c-8-30-10-70 2-94 10-20 32-28 52-26 26 2 42 22 44 48 2 24 6 48 2 72z" fill={HAIR} />
      <path d="M-50 0c-8-30-9-60-2-84 2 30 10 58 20 84zM50 0c4-24 1-46-1-66-4 26-10 48-18 66z" fill={HAIR_DARK} />
      <path d="M-10-50h20v18h-20z" fill={BLUSH} />
      <path d="M-44 0c0-24 14-38 34-40q10 6 20 0c20 2 34 16 34 40z" fill={SWEATER} />
      <path d="M-12-42q12 8 24 0l2 8q-14 9-28 0z" fill={SWEATER_DARK} />
      <ellipse cx="0" cy="-72" rx="27" ry="29" fill={SKIN} />
      <path d="M-29-68c-2-26 10-38 29-38s31 12 29 38c-6-6-9-14-10-22-14 8-30 8-38 2-1 8-5 15-10 20z" fill={HAIR} />
          <ellipse cx="-17" cy="-58" rx="5.5" ry="3.5" fill={BLUSH} opacity=".75" />
      <ellipse cx="17" cy="-58" rx="5.5" ry="3.5" fill={BLUSH} opacity=".75" />
      <circle cx="-11" cy="-68" r="9.5" fill="#fff" fillOpacity=".35" stroke={INK} strokeWidth="2.2" />
      <circle cx="11" cy="-68" r="9.5" fill="#fff" fillOpacity=".35" stroke={INK} strokeWidth="2.2" />
      <path d="M-1.5-69q1.5-1.5 3 0M-20.5-70l-6-2M20.5-70l6-2" {...line} strokeWidth="2" />
      <circle cx="-9" cy="-65" r="2.3" fill={INK} />
      <circle cx="13" cy="-65" r="2.3" fill={INK} />
      <path d="M-17-82q6-4 11-1M6-84q6-2 11 2" {...line} strokeWidth="2" />
      <path d="M-4-53q4-2.5 8 0" {...line} strokeWidth="2" />
      <path d="M-27-92c-7-3-9-10-6-15 6 1 9 6 8 12M-25-92c0-7 4-12 10-12 1 6-3 11-9 13" fill="#6BA368" />
      {/* 帳單 */}
      <g transform="translate(26-14)rotate(7)">
        <path d="M-19-34h40v44l-5-4-5 4-5-4-5 4-5-4-5 4-5-4-5 4z" fill={PAPER} />
        <path d="M-12-26h18" stroke="#0F7A6C" strokeWidth="4" strokeLinecap="round" />
        <path d="M-12-17h26M-12-11h20" stroke="#B9C4BF" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M-12-2h26" stroke="#D9674A" strokeWidth="4" strokeLinecap="round" />
      </g>
      <path d="M-2-4c0-8 10-10 14-4 2 4-2 8-6 8s-8 0-8-4zM40-12c6-5 13 0 11 6-2 5-9 5-12 1z" fill={SKIN} />
      <path d="M-30 0c6-10 20-12 30-8l2 8zM52 0c4-6 2-10-4-10l-10 10z" fill={SWEATER_DARK} />
    </g>
  );
}

/** 躺在床上吹冷氣滑手機的室友 */
function SleepyRoommate() {
  return (
    <g>
      <path d="M-86 0v-46q0-6 6-6t6 6V0z" fill="#8A4A35" />
      <path d="M-76-24h150q14 0 14 14V0H-76z" fill="#F8EBD0" />
      <path d="M-72-26c0-10 8-14 20-14h16q8 0 8 9v8h-44z" fill={PAPER} />
      <circle cx="-44" cy="-42" r="14" fill={SKIN} />
      <path d="M-59-42c-2-14 8-20 18-18 8 0 13 5 13 11-8 2-14-1-17-5-2 6-7 9-14 12z" fill={INK} />
      <path d="M-46-39h4M-36-39h3" {...line} strokeWidth="2" />
      <path d="M-42-33q3 2 6 0" {...line} strokeWidth="1.8" />
      <path d="M-30-22c14-14 34-16 54-12 28 5 50 4 58 14 6 7 6 13 6 20H-30z" fill="#2F7F86" />
      <path d="M-30-22c14-14 34-16 54-12l-6 10C2-28-14-24-30-12z" fill="#5FA7A8" />
      <path d="M-14-40l12-14 9 7-12 14z" fill={INK} />
      <path d="M-22-30c0-8 8-14 16-12l3 6c-6 0-10 6-11 10z" fill={SKIN} />
    </g>
  );
}

/** 走廊牆上的電表 */
export function Meter({ x = 0, y = 0, s = 1 }: { x?: number; y?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y})scale(${s})`}>
      <rect x="-17" y="-22" width="34" height="46" rx="5" fill="#C9D3D2" />
      <circle r="13.5" cy="-4" fill={PAPER} stroke={INK} strokeWidth="2.2" />
      <rect x="-9" y="-10" width="18" height="7" rx="1.5" fill={INK} />
      <path d="M-6-6.5h2M-1-6.5h2M4-6.5h2" stroke="#fff" strokeWidth="2.4" />
      <rect x="-8" y="0" width="16" height="3" rx="1.5" fill="#C9D3D2" />
      <rect className="ms-disc" x="-8" y="0" width="4" height="3" rx="1" fill="#D9674A" />
      <path d="M-9 17h18" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}

/** 房子剖面：左邊看帳單、中間走廊燈下一隻貓、右邊吹冷氣。底邊接著下面的表單 */
export function House({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 226" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="ms-light" cx=".5" cy="0" r="1">
          <stop offset="0" stopColor="#FFE9A3" stopOpacity=".95" />
          <stop offset="1" stopColor="#FFE9A3" stopOpacity="0" />
        </radialGradient>
        <clipPath id="ms-hall"><rect x="258" y="42" width="124" height="172" /></clipPath>
      </defs>
      <g fill="#FFF1C4">
        <circle cx="232" cy="-6" r="2.4" /><circle cx="300" cy="14" r="1.8" /><circle cx="388" cy="-12" r="2.6" /><circle cx="438" cy="12" r="1.8" /><circle cx="590" cy="-16" r="2.4" /><circle cx="160" cy="10" r="1.6" />
      </g>
      {/* 屋頂：水塔、女兒牆、盆栽 */}
      <path d="M486 30V14M534 30V14" stroke="#8FA3A3" strokeWidth="5" />
      <rect x="478" y="-22" width="64" height="38" rx="9" fill="#C6D4D4" />
      <path d="M478-10h64M478 4h64" stroke="#8FA3A3" strokeWidth="3" />
      <path d="M96 30c-4-14-16-14-18-22 12-2 18 6 19 14 0-12 6-20 16-20 2 12-6 18-14 28z" fill="#5C9A6B" />
      <path d="M82 24h32l-4 12H86z" fill="#D9674A" />
      <path d="M10 30h620v12H10z" fill="#E9785A" />
      <path d="M18 42h604v184H18z" fill={INK} />
      {/* 左：看帳單 */}
      <rect x="26" y="42" width="224" height="172" fill="#FFD166" />
      <path d="M44 60h58v66H44z" fill="#1F474D" />
      <path d="M73 60v66M44 93h58" stroke={PAPER} strokeWidth="4" />
      <circle cx="88" cy="76" r="7" fill="#FFF1C4" />
      <path d="M196 128h40v5h-40z" fill="#B4662F" />
      <path d="M200 128v-24h9v24zM211 128v-28h7v28zM220 128v-20h10v20z" fill="#D9674A" />
      <path d="M211 128v-28h7v28z" fill="#0F7A6C" />
      <g transform="translate(140 184)"><GirlWithBill /></g>
      <path d="M40 184h196v9H40z" fill="#B4662F" />
      <path d="M54 193h9v21h-9zM212 193h9v21h-9z" fill="#8F4C22" />
      <path d="M60 184v-15h19v15zM79 172q8 0 8 5t-8 5" fill={PAPER} stroke="none" />
      {/* 中：走廊 */}
      <rect x="258" y="42" width="124" height="172" fill="#3B6A6C" />
      <g clipPath="url(#ms-hall)">
        <path d="M382 214v-104h-22v26h-22v26h-22v26h-22v26z" fill="#2C5357" />
        <path className="ms-glow" d="M320 74l84 150H236z" fill="url(#ms-light)" />
      </g>
      <path d="M320 42v20" stroke={INK} strokeWidth="3" />
      <path d="M309 62h22l5 10h-32z" fill="#D9674A" />
      <circle className="ms-glow" cx="320" cy="77" r="8" fill="#FFF1C4" />
      <Meter x={282} y={104} s={0.92} />
      <g transform="translate(316 214)scale(1.02)"><SittingCat /></g>
      {/* 右：吹冷氣 */}
      <rect x="390" y="42" width="224" height="172" fill="#F2A285" />
      <rect x="506" y="54" width="86" height="26" rx="6" fill={PAPER} />
      <path d="M514 72h70" stroke="#B9C4BF" strokeWidth="3" strokeLinecap="round" />
      <circle cx="582" cy="62" r="2.5" fill="#0F7A6C" />
      <g className="ms-wind" fill="none" stroke="#E8F6F4" strokeWidth="4" strokeLinecap="round">
        <path d="M522 92q-8 10 0 20t0 20" />
        <path d="M546 92q-8 10 0 20t0 20" />
        <path d="M570 92q-8 10 0 20t0 20" />
      </g>
      <path d="M414 66h48v36h-48z" fill="#D9674A" />
      <path d="M414 102l16-18 11 11 8-7 13 14z" fill="#FFD166" />
      <g transform="translate(502 214)"><SleepyRoommate /></g>
    </svg>
  );
}

/** 房間的窗戶：讀數填好就亮 */
export function RoomWindow({ lit, color, className }: { lit: boolean; color: string; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="7" fill={color} />
      <rect className="ms-pane" x="8" y="8" width="24" height="24" rx="2" fill={lit ? "#FFE08A" : "#22393F"} />
      <path d="M20 8v24M8 20h24" stroke={color} strokeWidth="3" />
    </svg>
  );
}

/** 走廊燈泡：公電 */
export function Bulb({ lit, className }: { lit: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="7" fill="#22393F" />
      <path d="M20 8c-6 0-10 4.5-10 9.5 0 4 2.4 5.8 4 8 .8 1 1 2 1 3h10c0-1 .2-2 1-3 1.6-2.2 4-4 4-8C30 12.5 26 8 20 8z" fill={lit ? "#FFD166" : "#5B7378"} />
      <path d="M16 31.5h8" stroke="#C6D4D4" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** 蹲在訊息旁邊的貓 */
export function Cat({ className }: { className?: string }) {
  return (
    <svg viewBox="-36 -96 100 98" className={className} aria-hidden="true">
      <SittingCat />
    </svg>
  );
}
