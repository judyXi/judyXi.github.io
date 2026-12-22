// 桌上的供品，全部手刻成色塊插畫。碗盤從上往下看，蠟燭、花、發糕這種高的從前面看。
// 份數改了，圖上的碗和杯子也跟著變多變少。
import type { ReactNode } from "react";

const C = {
  bone: "#FFFAEE", rim: "#E3E0CF", shade: "#D9D2BE", jade: "#5E9079", jadeDark: "#3F6E59", leaf: "#4E8A52", leafDark: "#2F5F3C",
  red: "#C93A2C", redDark: "#9B2A20", pink: "#F0907F", gold: "#E9AE3D", goldDark: "#C08423", brown: "#8A4B2B", brownDark: "#5D301C",
  tan: "#D99A5B", rice: "#FFFFFF", tea: "#C4812F", orange: "#F08A2C", orangeDark: "#D26C18", yellow: "#F6CB4F", ink: "#3B2720",
};

/** 橫排 n 個一樣大的東西，超過 max 就只畫 max 個（旁邊的數字才是準的） */
function Line({ n, max, w, h = 100, draw }: { n: number; max: number; w: number; h?: number; draw: (i: number) => ReactNode }) {
  const shown = Math.min(Math.max(1, n), max);
  return (
    <svg viewBox={`0 0 ${w * shown} ${h}`} className="bb-svg" style={{ aspectRatio: `${w * shown} / ${h}` }} focusable="false">
      {Array.from({ length: shown }, (_, i) => (
        <g key={i} transform={`translate(${w * i} 0)`}>{draw(i)}</g>
      ))}
    </svg>
  );
}
const One = ({ w = 100, h = 100, children }: { w?: number; h?: number; children: ReactNode }) => (
  <svg viewBox={`0 0 ${w} ${h}`} className="bb-svg" style={{ aspectRatio: `${w} / ${h}` }} focusable="false">{children}</svg>
);

const Plate = ({ cx = 50, cy = 50, rx = 45, ry = 45 }: { cx?: number; cy?: number; rx?: number; ry?: number }) => (
  <>
    <ellipse cx={cx} cy={cy + 3} rx={rx} ry={ry} fill="#000" opacity=".16" />
    <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={C.bone} stroke={C.shade} strokeWidth="1.5" />
    <ellipse cx={cx} cy={cy} rx={rx - 7} ry={ry - 7} fill="none" stroke={C.jade} strokeWidth="2.5" />
  </>
);
const Bowl = ({ fill, children, r = 40 }: { fill: string; children?: ReactNode; r?: number }) => (
  <>
    <circle cx="50" cy="53" r={r} fill="#000" opacity=".16" />
    <circle cx="50" cy="50" r={r} fill={C.jade} />
    <circle cx="50" cy="50" r={r - 4} fill={C.bone} />
    <circle cx="50" cy="50" r={r - 8} fill={fill} />
    {children}
  </>
);

const Rice = () => (
  <Bowl fill={C.rice}>
    <circle cx="50" cy="50" r="32" fill="#F4F0E4" />
    <circle cx="48" cy="47" r="25" fill="#fff" />
    <path d="M36 43l6-3M50 35l7 1M60 46l5 4M42 57l6 2M55 60l6-3M34 52l3 5M49 47l5 2" stroke="#CFC7B2" strokeWidth="2.6" strokeLinecap="round" />
  </Bowl>
);

const Cup = () => (
  <>
    <circle cx="20" cy="26" r="16" fill="#000" opacity=".16" />
    <circle cx="20" cy="24" r="16" fill={C.bone} stroke={C.shade} strokeWidth="1" />
    <circle cx="20" cy="24" r="11.5" fill={C.tea} />
    <path d="M13 21a8 8 0 0 1 6-5" stroke="#F2CE93" strokeWidth="2.6" fill="none" strokeLinecap="round" />
  </>
);

const Sticks = () => (
  <g>
    <rect x="6" y="15" width="78" height="5.4" rx="2.7" fill="#F3D3A0" />
    <rect x="6" y="25" width="78" height="5.4" rx="2.7" fill="#E8BE82" />
    <rect x="60" y="15" width="24" height="5.4" rx="2.7" fill={C.red} />
    <rect x="60" y="25" width="24" height="5.4" rx="2.7" fill={C.red} />
    <rect x="22" y="10" width="9" height="25" rx="4" fill={C.bone} stroke={C.shade} strokeWidth="1" />
  </g>
);

const SetUnit = () => (
  <g>
    <circle cx="22" cy="15" r="8.5" fill={C.bone} stroke={C.shade} strokeWidth="1" />
    <circle cx="22" cy="15" r="5.6" fill={C.tea} />
    <circle cx="18" cy="51" r="17" fill="#000" opacity=".16" />
    <circle cx="18" cy="49" r="17" fill={C.jade} />
    <circle cx="18" cy="49" r="14.6" fill={C.bone} />
    <circle cx="18" cy="49" r="10.5" fill={C.rim} />
    <rect x="37.5" y="26" width="2.6" height="46" rx="1.3" fill="#F3D3A0" />
    <rect x="41.5" y="26" width="2.6" height="46" rx="1.3" fill="#E8BE82" />
  </g>
);

const Leg = () => (
  <>
    <Plate ry={38} />
    <path d="M71 33c-9-9-27-8-37 3-9 10-7 24 3 28 9 4 16-1 23-6 6-4 11-4 15-8 4-5 2-11-4-17z" fill="#C97A33" />
    <path d="M66 35c-9-6-22-4-29 5-4 5-5 11-3 15 3-11 14-20 32-20z" fill="#E7A35A" />
    <path d="M71 33l10-9c1-5 8-5 8 0 5 0 5 7 0 8l-10 9z" fill={C.bone} stroke={C.shade} strokeWidth="1" />
    <path d="M28 66c5 5 12 7 18 6M60 68c5 0 10-2 14-5" stroke={C.leaf} strokeWidth="5" strokeLinecap="round" fill="none" />
  </>
);

const DISHES: [string, ReactNode][] = [
  ["#CFE0A6", <path key="a" d="M30 56c8-16 14-20 22-24M36 64c10-10 18-14 30-18M46 70c8-6 14-8 22-9M34 44c6-4 10-8 14-12" stroke={C.leaf} strokeWidth="7" strokeLinecap="round" fill="none" />],
  ["#F3D9A7", <g key="b"><path d="M28 50c0-13 12-20 24-19 12 0 21 8 20 20-1 13-14 20-25 18-10-1-19-8-19-19z" fill={C.yellow} /><path d="M38 44l5 3M52 40l6 3M46 56l6-2M60 54l5 3" stroke={C.leafDark} strokeWidth="4" strokeLinecap="round" /></g>],
  ["#B66A3A", <g key="c"><rect x="32" y="33" width="17" height="15" rx="3" fill="#F1D3A2" /><rect x="51" y="37" width="17" height="15" rx="3" fill="#E9C189" /><rect x="35" y="52" width="17" height="14" rx="3" fill="#E9C189" /><path d="M55 58l9 5M44 40l6-3" stroke={C.leaf} strokeWidth="4" strokeLinecap="round" /></g>],
  ["#F4C6A0", <g key="d"><path d="M34 40a9 9 0 1 1 9 13M54 36a9 9 0 1 1 4 16M42 62a9 9 0 1 1 15 3" stroke="#E8623E" strokeWidth="7.5" strokeLinecap="round" fill="none" /></g>],
  ["#DDEAC9", <g key="e"><circle cx="40" cy="42" r="9" fill={C.orange} /><circle cx="58" cy="40" r="9" fill="#F4EBD0" /><circle cx="48" cy="58" r="9" fill={C.orange} /><circle cx="64" cy="57" r="8" fill={C.leaf} /><circle cx="34" cy="57" r="7" fill={C.leaf} /></g>],
  ["#A8552C", <g key="f"><ellipse cx="42" cy="43" rx="11" ry="9" fill="#F6E2B8" /><circle cx="42" cy="43" r="5" fill={C.orange} /><ellipse cx="60" cy="56" rx="11" ry="9" fill="#F6E2B8" /><circle cx="60" cy="56" r="5" fill={C.orange} /></g>],
];
const VEG: [string, ReactNode][] = [
  ["#E8D9BC", <g key="a"><circle cx="40" cy="42" r="12" fill={C.brown} /><circle cx="60" cy="46" r="11" fill={C.brownDark} /><circle cx="47" cy="61" r="11" fill={C.brown} /><path d="M35 42h10M40 37v10M42 61h10M47 56v10" stroke="#E9CFA6" strokeWidth="2.6" strokeLinecap="round" /></g>],
  ["#E3DEC9", <path key="b" d="M30 50c4-14 14-18 20-12 7-7 18 0 18 10 0 11-9 9-12 16-6 4-12-2-14-3-8 2-14-3-12-11z" fill="#4B3D3A" />],
  ["#EFE5C4", <path key="c" d="M30 40c12 6 24 4 38 2M30 50c14 6 26 2 40 2M34 60c12 4 22 2 32 0M40 33c8 3 14 3 22 2" stroke={C.gold} strokeWidth="6" strokeLinecap="round" fill="none" />],
  ["#E7DFC3", <g key="d"><path d="M31 42h18v10H31zM52 38h17v10H52zM42 56h20v11H42z" fill="#D9B267" /><path d="M31 42h18v3H31zM52 38h17v3H52zM42 56h20v3H42z" fill="#EFD59B" /></g>],
  ["#DCE5D3", <path key="e" d="M33 40c10-6 14 6 6 9M52 36c12-4 14 8 4 10M42 56c11-5 15 7 5 10M62 54c8-3 10 6 3 8" stroke="#355B46" strokeWidth="7" strokeLinecap="round" fill="none" />],
  ["#EADBC0", <g key="f">{[[36, 40], [48, 36], [60, 41], [40, 53], [53, 51], [65, 54], [46, 65], [58, 65]].map(([x, y]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx="6" ry="4.6" fill="#D08B5B" transform={`rotate(${x * 7} ${x} ${y})`} />)}</g>],
];

const Soup = () => (
  <One>
    <Bowl fill="#EBCB8A">
      <circle cx="40" cy="44" r="9" fill="#FFF7E4" /><circle cx="59" cy="42" r="8" fill="#FFF7E4" /><circle cx="51" cy="60" r="10" fill="#FFF7E4" />
      <path d="M37 60l5-3M63 55l4 3M49 48l3-4" stroke={C.leaf} strokeWidth="4" strokeLinecap="round" />
    </Bowl>
  </One>
);
const Pot = () => (
  <One>
    <rect x="1" y="42" width="98" height="16" rx="8" fill="#7C8A86" />
    <circle cx="50" cy="53" r="41" fill="#000" opacity=".16" />
    <circle cx="50" cy="50" r="41" fill="#A9B5B0" />
    <circle cx="50" cy="50" r="35" fill="#6F7D79" />
    <circle cx="50" cy="50" r="32" fill="#F4F0E4" /><circle cx="47" cy="47" r="24" fill="#fff" />
    <path d="M36 42l6-3M44 58l6 2M33 52l4 4" stroke="#CFC7B2" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M54 54l25-25c4-4 10 2 6 6L60 60c-2 6-11 7-13 5s1-10 7-11z" fill={C.tan} />
  </One>
);

const Tangyuan = () => (
  <Bowl fill="#F1DDB4">
    {[[40, 40, C.pink], [57, 38, "#fff"], [34, 55, "#fff"], [50, 54, C.pink], [66, 54, "#fff"], [46, 68, "#fff"], [60, 67, C.pink]].map(([x, y, f]) => (
      <g key={`${x}${y}`}><circle cx={x} cy={y} r="8.5" fill={f as string} /><circle cx={Number(x) - 2.5} cy={Number(y) - 3} r="2.2" fill="#fff" opacity=".8" /></g>
    ))}
  </Bowl>
);

const Apple = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}><path d="M0-12c8-6 18 0 16 11C14 12 6 16 0 13-6 16-14 12-16-1-18-12-8-18 0-12z" fill={C.red} /><path d="M0-12c0-5 2-8 5-10" stroke={C.brownDark} strokeWidth="3" strokeLinecap="round" fill="none" /><path d="M-10-4c0-4 2-6 5-7" stroke="#F4A196" strokeWidth="3" strokeLinecap="round" fill="none" /></g>
);
const Orange = ({ x, y, r = 14 }: { x: number; y: number; r?: number }) => (
  <g transform={`translate(${x} ${y})`}><circle r={r} fill={C.orange} /><path d={`M${-r * 0.6}-3a${r * 0.7} ${r * 0.7} 0 0 1 ${r * 0.5}-${r * 0.55}`} stroke="#FFC98A" strokeWidth="3" strokeLinecap="round" fill="none" /><path d={`M0-${r - 3}c3-6 8-6 11-5-2 5-6 7-11 5z`} fill={C.leaf} /></g>
);
const FRUITS: ReactNode[] = [
  <Apple key="apple" x={34} y={62} />,
  <Orange key="orange" x={64} y={63} />,
  <path key="banana" d="M20 40c2 20 18 32 40 28l2-6C46 62 34 54 28 38l-3-5-5 1z" fill={C.yellow} stroke={C.goldDark} strokeWidth="1.5" transform="translate(-6 6)" />,
  <g key="pine"><path d="M50 26c-4-10-12-12-16-10 5 1 7 5 9 9-5-3-9-2-11 0 6 0 10 3 13 6h12c3-3 7-6 13-6-2-2-6-3-11 0 2-4 4-8 9-9-4-2-14 0-18 10z" fill={C.leafDark} /><ellipse cx="51" cy="46" rx="15" ry="18" fill={C.gold} /><path d="M40 37l22 18M37 47l16 14M50 29l14 12M62 37L40 55M65 47L49 61M52 29L38 41" stroke={C.goldDark} strokeWidth="2.2" /></g>,
  <path key="pear" d="M80 40c5 0 6 6 7 11 3 5 5 8 4 14-2 9-19 10-22 1-1-6 1-10 4-14 1-6 2-12 7-12z" fill="#B9C95A" stroke="#8FA23C" strokeWidth="1.5" />,
];
const Fruit = ({ n }: { n: number }) => {
  const k = Math.min(5, Math.max(1, n));
  // 後面的先畫，前面的蓋上來
  const order = [3, 4, 2, 0, 1].filter((i) => i < k);
  return (
    <One>
      <ellipse cx="50" cy="83" rx="46" ry="12" fill="#000" opacity=".16" />
      <path d="M36 84h28l5 11H31z" fill={C.jadeDark} />
      {order.map((i) => FRUITS[i])}
      <path d="M4 72h92c-3 12-20 17-46 17S7 84 4 72z" fill={C.bone} stroke={C.shade} strokeWidth="1.5" />
      <path d="M10 77h80" stroke={C.jade} strokeWidth="3" strokeLinecap="round" />
    </One>
  );
};

const Hen = ({ duck = false }: { duck?: boolean }) => {
  const [a, b] = duck ? ["#A4602F", "#C98348"] : ["#E3A74E", "#F2C77D"];
  return (
    <g>
      <path d="M14 58c0-20 14-30 30-30s28 12 28 28-12 26-30 26S14 74 14 58z" fill={a} />
      <path d="M22 54c1-13 11-20 22-20 8 0 15 4 18 9-14-3-29 0-40 11z" fill={b} />
      <path d={duck ? "M48 32c-2-14-1-22 6-26 8-4 15 2 13 10l-4 6-3 16z" : "M46 32c0-10 1-18 7-22 7-4 14 1 13 9l-4 5-2 14z"} fill={a} />
      <path d={duck ? "M64 9l17 2c2 3-1 6-5 6l-13-1z" : "M64 15l10 3-10 4z"} fill={duck ? C.orange : C.gold} />
      {!duck && <path d="M50 11c0-6 4-7 5-3 2-5 6-4 6 0 3-2 6 1 4 5-5-3-10-4-15-2z" fill={C.red} />}
      <circle cx="58" cy="14.5" r="1.9" fill={C.ink} />
      <path d="M36 80v8h-8M52 80v8h-8" stroke={C.goldDark} strokeWidth="4" strokeLinecap="round" fill="none" />
    </g>
  );
};
const Pork = () => (
  <g>
    <path d="M6 30h60c5 0 8 3 8 8v34H14c-5 0-8-3-8-8z" fill="#F6CDB5" />
    <path d="M6 30h60c5 0 8 3 8 8H14c-5 0-8-3-8-8z" fill="#B5562F" />
    <path d="M7 47h67M7 63h67" stroke="#D9705A" strokeWidth="8" />
    <path d="M7 55h67" stroke="#FBE7D8" strokeWidth="4" />
  </g>
);
/** 魚頭朝上（朝神明） */
const Fish = () => (
  <g>
    <path d="M30 6c14 12 18 30 12 48-2 7-5 12-7 17l12 16c-8-1-13-2-17-5-4 3-9 4-17 5l12-16c-2-5-5-10-7-17C12 36 16 18 30 6z" fill="#7E9BA6" />
    <path d="M30 14c5 6 8 14 8 22 0 12-4 22-8 32-4-10-8-20-8-32 0-8 3-16 8-22z" fill="#C7D7DB" />
    <path d="M19 27c7 4 15 4 22 0" stroke="#5C7681" strokeWidth="3" fill="none" /><circle cx="24" cy="19" r="2.4" fill={C.ink} /><circle cx="36" cy="19" r="2.4" fill={C.ink} />
    <path d="M24 40l6 3 6-3M24 50l6 3 6-3M26 60l4 2 4-2" stroke="#5C7681" strokeWidth="2.4" fill="none" strokeLinecap="round" />
  </g>
);
const Shrimp = () => (
  <g fill="none" strokeLinecap="round"><path d="M10 34C10 14 34 8 44 20c6 8 2 18-6 18" stroke="#EB6A45" strokeWidth="12" /><path d="M15 21l7 6M26 14l3 8M38 16l-3 8" stroke="#F7B39A" strokeWidth="3" /><path d="M10 38l-6 8M12 40l0 9" stroke="#EB6A45" strokeWidth="4" /></g>
);
const Tray = ({ w, h = 100 }: { w: number; h?: number }) => (
  <>
    <rect x="4" y="11" width={w - 8} height={h - 16} rx="20" fill="#000" opacity=".16" />
    <rect x="4" y="7" width={w - 8} height={h - 16} rx="20" fill={C.bone} stroke={C.shade} strokeWidth="1.5" />
    <rect x="11" y="14" width={w - 22} height={h - 30} rx="14" fill="none" stroke={C.jade} strokeWidth="3" />
  </>
);
const Meat3 = () => (
  <One w={240}>
    <Tray w={240} />
    <g transform="translate(16 2) scale(.94)"><Hen /></g>
    <g transform="translate(84 -2) scale(.94)"><Pork /></g>
    <g transform="translate(168 4) scale(.94)"><Fish /></g>
  </One>
);
/** 豬在中間，雞鴨在兩旁，魚蝦在後面一排（靠你這邊） */
const Meat5 = () => (
  <One w={250} h={140}>
    <Tray w={250} h={140} />
    <g transform="translate(14 2) scale(.86)"><Hen /></g>
    <g transform="translate(88 -4) scale(.98)"><Pork /></g>
    <g transform="translate(168 2) scale(.86)"><Hen duck /></g>
    <g transform="translate(120 74) rotate(90 0 0) scale(.62)"><Fish /></g>
    <g transform="translate(140 78) scale(.86)"><Shrimp /></g>
  </One>
);

const Nian = () => (
  <One>
    <path d="M50 4l12 9 15-2 5 14 14 6-3 15 7 13-11 11-1 15-15 3-9 12-14-6-14 6-9-12-15-3-1-15L0 59l7-13-3-15 14-6 5-14 15 2z" fill={C.gold} />
    <circle cx="50" cy="53" r="35" fill={C.brownDark} /><circle cx="50" cy="49" r="35" fill="#B96F35" /><circle cx="50" cy="48" r="29" fill="#D08D4C" />
    <path d="M28 41c4-9 12-14 20-14" stroke="#EDBB7E" strokeWidth="5" strokeLinecap="round" fill="none" />
    <rect x="39" y="38" width="22" height="22" rx="2" fill={C.redDark} transform="rotate(45 50 49)" /><circle cx="50" cy="49" r="5" fill={C.gold} />
  </One>
);
const Fa = () => (
  <One>
    <ellipse cx="50" cy="90" rx="36" ry="7" fill="#000" opacity=".16" />
    <path d="M20 50h60l-9 38c-1 3-3 4-6 4H35c-3 0-5-1-6-4z" fill={C.bone} stroke={C.shade} strokeWidth="1.5" />
    <path d="M32 54l5 34M44 54l2 35M56 54l-2 35M68 54l-5 34" stroke={C.shade} strokeWidth="2.6" />
    <path d="M14 52c-4-12 6-20 14-19-2-12 12-20 21-13 8-9 24-3 22 10 11-2 19 10 14 22-10 6-60 6-71 0z" fill="#EF8F7B" />
    <path d="M50 20c-3 9-3 18 0 30M50 34c-8-1-14 2-20 8M50 34c8-2 15 0 21 7" stroke="#FCE5D6" strokeWidth="6" strokeLinecap="round" fill="none" />
  </One>
);
const Candy = () => (
  <One>
    <path d="M32 5h36l27 27v36L68 95H32L5 68V32z" fill={C.redDark} /><path d="M35 12h30l23 23v30L65 88H35L12 65V35z" fill="#E2614C" />
    <path d="M50 12v76M12 50h76" stroke={C.redDark} strokeWidth="4" />
    <g><circle cx="31" cy="30" r="7" fill={C.gold} /><circle cx="41" cy="39" r="6" fill="#F9E2A8" /><circle cx="26" cy="41" r="5.5" fill="#F9E2A8" /></g>
    <g fill="#F8D3C4"><rect x="58" y="24" width="18" height="8" rx="3" /><rect x="60" y="36" width="19" height="8" rx="3" /></g>
    <g fill="#F2E7D0"><ellipse cx="29" cy="62" rx="8" ry="5.5" /><ellipse cx="39" cy="72" rx="8" ry="5.5" /><ellipse cx="40" cy="58" rx="6" ry="4.5" /></g>
    <g><circle cx="62" cy="62" r="6.5" fill={C.leaf} /><circle cx="74" cy="60" r="6" fill={C.yellow} /><circle cx="65" cy="75" r="6.5" fill={C.yellow} /></g>
    <circle cx="50" cy="50" r="10" fill={C.gold} />
  </One>
);
const Flower = () => (
  <One>
    <path d="M50 62C44 44 34 36 26 30M50 62c0-18 0-28 0-36M50 62c5-16 14-24 24-30M50 60c-10-4-20-4-28-2M50 60c10-5 18-5 28-3" stroke={C.leaf} strokeWidth="4" fill="none" strokeLinecap="round" />
    <path d="M30 46c-8-1-14 2-18 8 8 2 14 0 18-8zM70 45c8-2 15 1 19 7-8 3-15 1-19-7z" fill={C.leafDark} />
    {[[26, 27, C.yellow, C.goldDark], [50, 19, "#F2A2A0", C.red], [74, 28, C.yellow, C.goldDark], [38, 40, "#F7D9D4", C.red], [63, 42, "#F2A2A0", C.red]].map(([x, y, a, b]) => (
      <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>{[0, 60, 120].map((r) => <ellipse key={r} rx="13" ry="5.6" fill={a as string} transform={`rotate(${r})`} />)}<circle r="4.6" fill={b as string} /></g>
    ))}
    <ellipse cx="50" cy="94" rx="20" ry="4" fill="#000" opacity=".16" />
    <path d="M37 60h26c-1 8 4 13 4 21 0 9-7 14-17 14s-17-5-17-14c0-8 5-13 4-21z" fill={C.jade} /><path d="M37 60h26l-1 6H38z" fill={C.jadeDark} /><path d="M35 78h30" stroke="#BCD5C4" strokeWidth="3.5" />
  </One>
);
const Candle = () => (
  <One w={60}>
    <path d="M30 3c9 10 10 15 7 20-3 5-11 5-14 0-3-5-2-10 7-20z" fill={C.gold} /><path d="M30 12c4 5 5 8 3 11-1 2-5 2-6 0-2-3-1-6 3-11z" fill="#FFF1C4" />
    <rect x="19" y="27" width="22" height="50" rx="4" fill={C.red} stroke="#F6C9B8" strokeWidth="1.5" /><path d="M24 32v38" stroke="#EE8D7B" strokeWidth="4" strokeLinecap="round" />
    <path d="M8 76h44l-6 9H14z" fill={C.gold} /><path d="M20 85h20l5 11H15z" fill={C.goldDark} />
  </One>
);
const Spring = () => (
  <One>
    <path d="M50 47V22" stroke={C.leaf} strokeWidth="3.5" />
    {[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="50" cy="8" rx="7.5" ry="10" fill="#F7B3A4" transform={`rotate(${r} 50 19)`} />)}<circle cx="50" cy="19" r="6" fill={C.gold} />
    <ellipse cx="50" cy="92" rx="26" ry="5" fill="#000" opacity=".16" />
    <path d="M18 60c0-14 15-22 32-22s32 8 32 22z" fill="#fff" stroke={C.shade} strokeWidth="1.5" /><path d="M34 50l5-2M48 45l6 1M62 52l5 2M42 55l5 1" stroke="#CFC7B2" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M12 58h76c0 20-14 32-38 32S12 78 12 58z" fill={C.jade} /><path d="M18 66c10 4 54 4 64 0" stroke="#D7E6DA" strokeWidth="4" fill="none" /><path d="M36 88h28l3 7H33z" fill={C.jadeDark} />
  </One>
);
const OrangeTower = () => (
  <One>
    <ellipse cx="50" cy="91" rx="40" ry="6" fill="#000" opacity=".16" />
    <Orange x={50} y={22} r={14} /><Orange x={35} y={46} r={15} /><Orange x={65} y={46} r={15} /><Orange x={22} y={71} r={15} /><Orange x={50} y={71} r={15} /><Orange x={78} y={71} r={15} />
    <path d="M6 82h88c-3 8-20 12-44 12S9 90 6 82z" fill={C.bone} stroke={C.shade} strokeWidth="1.5" />
  </One>
);
const Noodle = () => (
  <g>
    <rect x="9" y="14" width="42" height="74" rx="9" fill="#000" opacity=".16" />
    <rect x="9" y="10" width="42" height="74" rx="9" fill="#FFF3D2" stroke={C.shade} strokeWidth="1.5" />
    <path d="M17 14v66M24 12v70M31 12v70M38 12v70M45 14v66" stroke="#E2C788" strokeWidth="2.4" />
    <rect x="6" y="36" width="48" height="22" rx="3" fill={C.red} /><path d="M30 40l7 7-7 7-7-7z" fill={C.gold} />
  </g>
);
const Ginger = () => (
  <One>
    <Plate ry={36} />
    <path d="M18 56c-2-8 5-13 11-10 0-8 10-11 14-4 5-6 15-2 13 6 6 1 7 10 0 12-7 3-13 0-18 2-8 3-18 2-20-6z" fill="#DDB06C" /><path d="M30 47c1 4 1 7-1 11M44 43c1 5 1 9-1 14" stroke="#B5823F" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <circle cx="72" cy="52" r="15" fill={C.jade} /><circle cx="72" cy="52" r="11.5" fill="#fff" /><path d="M67 50h.1M73 47h.1M76 54h.1M70 56h.1" stroke="#B9B7AD" strokeWidth="3" strokeLinecap="round" />
  </One>
);
const Turtle = () => (
  <One>
    <path d="M4 50C16 22 84 22 96 50 84 80 16 80 4 50z" fill={C.leaf} /><path d="M8 50h84" stroke={C.leafDark} strokeWidth="2.5" />
    {[[30, 52], [70, 52], [50, 46]].map(([x, y]) => (
      <g key={x} transform={`translate(${x} ${y})`}><ellipse cy="3" rx="19" ry="15" fill={C.redDark} /><ellipse rx="19" ry="15" fill={C.red} /><path d="M-9-7H9L14 0 9 7H-9l-5-7zM-9-7L0 0-9 7M9-7L0 0 9 7" stroke="#F3A08F" strokeWidth="2" fill="none" strokeLinejoin="round" /></g>
    ))}
  </One>
);
const Cane = () => (
  <One w={60}>
    <path d="M30 30C20 20 10 16 3 18c8 3 15 9 22 16zM30 28C28 14 32 6 40 2c-1 9-3 18-6 27zM31 30c6-9 15-13 25-11-8 2-15 7-21 15z" fill={C.leaf} />
    <rect x="22" y="28" width="16" height="70" rx="4" fill="#6B3F58" /><path d="M22 44h16M22 60h16M22 76h16" stroke="#E6CDA9" strokeWidth="3.5" /><path d="M27 31v64" stroke="#9A6A86" strokeWidth="3" />
    <rect x="19" y="50" width="22" height="6" rx="3" fill={C.red} />
  </One>
);
const Mine = () => (
  <One>
    <Plate ry={34} cy={62} />
    <path d="M18 62c0-22 14-36 32-36s32 14 32 36z" fill={C.jadeDark} /><path d="M27 56c2-12 9-20 18-22" stroke="#9CC2AE" strokeWidth="5" strokeLinecap="round" fill="none" />
    <circle cx="50" cy="22" r="6" fill={C.gold} /><rect x="14" y="60" width="72" height="7" rx="3.5" fill={C.jade} />
  </One>
);

/** 桌面圖上的大小：w 是一個單位的寬，h 是高，max 是最多畫幾個 */
const BOX: Record<string, { w: number; h: number; max: number }> = {
  rice: { w: 60, h: 60, max: 4 }, cup: { w: 30, h: 35, max: 6 }, chop: { w: 63, h: 30, max: 3 }, set: { w: 40, h: 63, max: 10 }, leg: { w: 74, h: 74, max: 3 },
  dish: { w: 50, h: 54, max: 6 }, veg: { w: 50, h: 54, max: 6 }, tangyuan: { w: 53, h: 58, max: 4 }, noodle: { w: 38, h: 64, max: 5 },
  meat3: { w: 197, h: 82, max: 1 }, meat5: { w: 236, h: 132, max: 1 }, candle: { w: 38, h: 63, max: 1 }, cane: { w: 45, h: 75, max: 1 },
  orange: { w: 62, h: 62, max: 1 }, fruit: { w: 70, h: 70, max: 1 },
};
export function boxOf(kind: string, n: number): { w: number; h: number } {
  const b = BOX[kind] ?? { w: 60, h: 60, max: 1 };
  return { w: b.w * Math.min(Math.max(1, n), b.max), h: b.h };
}

export function Burner() {
  return (
    <svg viewBox="0 0 80 64" className="bb-burner" focusable="false">
      <path d="M33 28V4M40 28V0M47 28V4" stroke={C.brown} strokeWidth="2.6" strokeLinecap="round" /><path d="M33 5V3M40 1.5V0M47 5V3" stroke={C.orange} strokeWidth="4" strokeLinecap="round" />
      <path d="M6 28h68v6c-3 1-4 3-5 6-2 11-13 16-29 16S13 51 11 40c-1-3-2-5-5-6z" fill={C.goldDark} /><path d="M6 28h68v6H6z" fill={C.gold} /><path d="M24 55l-4 9h9l3-7zM56 55l4 9h-9l-3-7z" fill={C.goldDark} />
      <circle cx="40" cy="43" r="6" fill={C.gold} />
    </svg>
  );
}

/** 一樣供品的圖。成對的（花、蠟燭、甘蔗、柑橘塔）這裡只畫一邊，左右由桌面擺 */
export function Art({ kind, n }: { kind: string; n: number }) {
  switch (kind) {
    case "rice": return <Line n={n} max={4} w={100} draw={() => <Rice />} />;
    case "cup": return <Line n={n} max={6} w={40} h={46} draw={() => <Cup />} />;
    case "chop": return <Line n={n} max={3} w={92} h={44} draw={() => <Sticks />} />;
    case "set": return <Line n={n} max={10} w={48} h={76} draw={() => <SetUnit />} />;
    case "leg": return <Line n={n} max={3} w={100} draw={() => <Leg />} />;
    case "dish": return <Line n={n} max={6} w={92} draw={(i) => <g transform="translate(-4 0)"><Bowl fill={DISHES[i % 6][0]}>{DISHES[i % 6][1]}</Bowl></g>} />;
    case "veg": return <Line n={n} max={6} w={92} draw={(i) => <g transform="translate(-4 0)"><Bowl fill={VEG[i % 6][0]}>{VEG[i % 6][1]}</Bowl></g>} />;
    case "tangyuan": return <Line n={n} max={4} w={92} draw={() => <g transform="translate(-4 0)"><Tangyuan /></g>} />;
    case "noodle": return <Line n={n} max={5} w={60} draw={() => <Noodle />} />;
    case "soup": return <Soup />;
    case "pot": return <Pot />;
    case "fruit": return <Fruit n={n} />;
    case "meat3": return <Meat3 />;
    case "meat5": return <Meat5 />;
    case "nian": return <Nian />;
    case "fa": return <Fa />;
    case "candy": return <Candy />;
    case "flower": return <Flower />;
    case "candle": return <Candle />;
    case "spring": return <Spring />;
    case "orange": return <OrangeTower />;
    case "ginger": return <Ginger />;
    case "turtle": return <Turtle />;
    case "cane": return <Cane />;
    default: return <Mine />;
  }
}
