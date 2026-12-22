// 舉牌的兩位：戴眼鏡的女生和布偶貓，從牌子後面探頭。頁面和分享縮圖共用。女生是 SVG，貓是插圖。
// 分前後兩層：頭在牌子後面，手和貓掌在牌子前面。兩層的 viewBox 一樣，疊在一起剛好對齊，牌子上緣在 y=100。

const HAIR = "#7B4730";
const HAIR_DARK = "#5E3120";
const SKIN = "#F9CDA9";
const SKIN_DARK = "#EDA97E";

// 布偶貓插圖（786×731，紙邊在 y=529）。醒著是張眼的，牌子空白時閉眼。
export type CatArt = { awake: string; sleep: string };
const CAT_ART: CatArt = { awake: "/images/big-sign/cat-awake.webp", sleep: "/images/big-sign/cat-sleep.webp" };
const CAT_SCALE = 0.18;
const CAT_BOX = { x: 196, y: 100 - 529 * CAT_SCALE, width: 786 * CAT_SCALE, height: 731 * CAT_SCALE };
const INK = "#17130F";

export function HoldersBack({ awake, className, art }: { awake: boolean; className?: string; art?: CatArt }) {
  return (
    <svg viewBox="0 0 360 124" className={className} aria-hidden="true">
      {/* 女生 */}
      <path d="M46 124c-6-44 4-86 34-104 18-11 44-12 62 0 30 19 40 62 33 104z" fill={HAIR} />
      <path d="M52 124c-3-22-1-44 7-62l10 62zM168 124c4-22 2-44-6-62l-9 62z" fill={HAIR_DARK} />
      <path d="M70 76c0-28 18-46 41-46s42 18 42 46-16 48-42 48-41-20-41-48z" fill={SKIN} />
      <path d="M66 82c-3-34 16-58 45-58s49 24 46 58c-5-19-18-33-35-42-7 15-29 31-56 42z" fill={HAIR} />
      <path d="M122 40c-5 11-17 22-33 31" fill="none" stroke={HAIR_DARK} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M68 38c-13-3-19-12-18-24 12 1 20 9 18 24zM70 38c-1-12 6-20 19-21 1 12-7 21-19 21z" fill="#4F9E5B" />
      <path d="M69 47c-1-5-1-9 0-13" fill="none" stroke="#3B7F48" strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="86" cy="101" rx="9" ry="6" fill={SKIN_DARK} opacity=".55" />
      <ellipse cx="139" cy="101" rx="9" ry="6" fill={SKIN_DARK} opacity=".55" />
      <path d="M84 63q8-5 16-2M124 61q8-3 16 2" fill="none" stroke={HAIR_DARK} strokeWidth="3" strokeLinecap="round" />
      <g className="bs-eyes">
        <circle cx="93" cy="83" r="4.6" fill={INK} />
        <circle cx="131" cy="83" r="4.6" fill={INK} />
        <circle cx="94.6" cy="81.2" r="1.5" fill="#fff" />
        <circle cx="132.6" cy="81.2" r="1.5" fill="#fff" />
      </g>
      <g fill="none" stroke={INK} strokeWidth="3">
        <circle cx="93" cy="83" r="14.5" />
        <circle cx="131" cy="83" r="14.5" />
        <path d="M107.500 81q4.500-4 9 0M78.500 81l-9-3M145.500 81l9-3" strokeLinecap="round" />
      </g>

      {/* 貓：插圖裡紙邊以上的部分，胸口以下藏在牌子後面 */}
      <defs>
        <clipPath id={`bs-cat-top-${awake ? "a" : "s"}`}>
          <rect x="0" y="0" width="360" height="100" />
        </clipPath>
      </defs>
      <image href={art?.[awake ? "awake" : "sleep"] ?? CAT_ART[awake ? "awake" : "sleep"]} {...CAT_BOX} clipPath={`url(#bs-cat-top-${awake ? "a" : "s"})`} preserveAspectRatio="none" />
    </svg>
  );
}

function Fingers({ x }: { x: number }) {
  return (
    <g>
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={x + i * 8.4} y={90 + (i === 0 || i === 3 ? 2 : 0)} width="8.6" height={i === 3 ? 17 : 21} rx="4.3" fill={SKIN} stroke={SKIN_DARK} strokeWidth="1.1" />
      ))}
    </g>
  );
}

export function HoldersFront({ className, art }: { className?: string; art?: CatArt }) {
  // 兩隻前腳搭在牌子上，只露出插圖裡的兩塊腳掌
  const x0 = CAT_BOX.x;
  const s = CAT_SCALE;
  return (
    <svg viewBox="0 0 360 124" className={className} style={{ overflow: "visible" }} aria-hidden="true">
      <Fingers x={22} />
      <Fingers x={158} />
      <defs>
        <clipPath id="bs-cat-paws">
          <rect x={x0} y="100" width={215 * s} height="40" />
          <rect x={x0 + 570 * s} y="100" width={216 * s} height="40" />
        </clipPath>
      </defs>
      <image href={art?.awake ?? CAT_ART.awake} {...CAT_BOX} clipPath="url(#bs-cat-paws)" preserveAspectRatio="none" />
    </svg>
  );
}
