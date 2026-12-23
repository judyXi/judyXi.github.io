// 辦桌的轉桌，從正上方看下去。全部是平塗色塊，不描邊。
// 每道菜都以 (0,0) 為中心、半徑 100 畫，y 往下是轉桌的正中央（雞頭就朝那邊）。

const C = { cream: "#FFF6E3", sand: "#FFE6BC", ink: "#3A1712", red: "#D7263D", deep: "#A3142B", gold: "#FFC23C", orange: "#F47B3B", green: "#2F7D4F", leaf: "#6DB65B", brown: "#7A3B22", pink: "#F7A6A0" };
const spin = (n: number, f: (a: number, i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => f((360 / n) * i, i));

const Plate = ({ rim = C.cream, well = C.sand }) => (
  <>
    <circle r="100" fill={rim} />
    <circle r="79" fill={well} />
  </>
);

/** 白斬雞。以前雞頭對到誰，誰就要走人 */
const Chicken = () => (
  <g>
    <Plate well="#CFE3C0" />
    {spin(6, (a) => (
      <path key={a} d="M0-84c10-10 24-6 26 4-8 10-20 10-26 6z" fill={C.leaf} transform={`rotate(${a + 20})`} />
    ))}
    {[-1, 1].map((s) => (
      <g key={s} transform={`translate(${s * 25} -14)`}>
        {[-2, -1, 0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${s * Math.abs(i) * -2} ${i * 17}) rotate(${s * i * 7})`}>
            <rect x="-27" y="-10" width="54" height="19" rx="9" fill="#F2B04A" />
            <rect x="-22" y="-4" width="44" height="12" rx="6" fill="#FFF4DF" />
          </g>
        ))}
      </g>
    ))}
    <path d="M-13 34C-14 52-17 60-17 70a17 17 0 0 0 34 0c0-10-3-18-4-36z" fill="#F2B04A" />
    <path d="M-7 82h14L0 99z" fill={C.orange} />
    <path d="M-5 46c-5 4-5 9 0 11-5 4-4 9 1 10-3 5 0 9 4 9s7-4 4-9c5-1 6-6 1-10 5-2 5-7 0-11-3-3-7-3-10 0z" fill={C.red} />
    <circle cx="-11" cy="71" r="3" fill={C.ink} />
    <circle cx="11" cy="71" r="3" fill={C.ink} />
  </g>
);

const Fish = () => (
  <g transform="rotate(-14)">
    <ellipse rx="116" ry="78" fill={C.cream} />
    <ellipse rx="98" ry="61" fill="#F3D9A4" />
    <path d="M58 0 96-30c4 12 4 48 0 60z" fill="#D9573F" />
    <path d="M-84 2C-62-40 18-46 70 0 18 46-62 42-84 2z" fill="#EE7A58" />
    <path d="M-84 2C-50 36 24 38 70 0 24 50-60 46-84 2z" fill="#FBC3A0" />
    <path d="M-46-27c10 16 10 40 0 55" fill="none" stroke="#C94A35" strokeWidth="5" strokeLinecap="round" />
    <circle cx="-62" cy="-5" r="6" fill={C.cream} />
    <circle cx="-62" cy="-5" r="3" fill={C.ink} />
    {[-22, 2, 26].map((x) => (
      <path key={x} d={`M${x}-24l12 26`} stroke={C.cream} strokeWidth="6" strokeLinecap="round" />
    ))}
    <g fill="none" strokeWidth="5" strokeLinecap="round">
      <path d="M-26 8c16-10 30 6 48-6M-14-14c14 8 22-4 38 4M-6 18c14-8 26 2 40-6" stroke={C.leaf} />
      <path d="M-18 0c12 6 20-6 34 2" stroke={C.red} />
    </g>
  </g>
);

const Shrimp = () => (
  <g>
    <Plate rim="#DDEBE3" well="#F6FAF2" />
    {spin(8, (a) => (
      <g key={a} transform={`rotate(${a}) translate(0 -58)`}>
        <path d="M-19 9C-22-12 4-22 19-5" fill="none" stroke="#F2684A" strokeWidth="17" strokeLinecap="round" />
        <path d="M-13-6l9 6M0-14l4 11M12-13l-2 11" stroke="#FFC9AE" strokeWidth="4" strokeLinecap="round" />
        <path d="M-20 12l-9 12h17z" fill="#D94A33" />
      </g>
    ))}
    <circle r="27" fill={C.green} />
    <circle r="20" fill="#B9D86B" />
  </g>
);

/** 佛跳牆 */
const Pot = () => (
  <g>
    <rect x="-116" y="-20" width="232" height="40" rx="20" fill="#5A2817" />
    <circle r="100" fill={C.brown} />
    <circle r="84" fill="#5A2817" />
    <circle r="77" fill="#E39A3B" />
    {([[-34, -34], [36, 30], [-6, 48]] as const).map(([x, y]) => (
      <g key={x} transform={`translate(${x} ${y})`}>
        <circle r="20" fill="#6B3420" />
        <path d="M-10-6 10 6M6-11-6 11" stroke="#F0CF9A" strokeWidth="5" strokeLinecap="round" />
      </g>
    ))}
    {([[16, -46], [-50, 14], [52, -14]] as const).map(([x, y]) => (
      <ellipse key={x} cx={x} cy={y} rx="14" ry="17" fill={C.cream} transform={`rotate(${x} ${x} ${y})`} />
    ))}
    <rect x="-14" y="-16" width="30" height="26" rx="6" fill="#CBB4DE" transform="rotate(14)" />
    <rect x="20" y="0" width="22" height="20" rx="5" fill="#E2D3EC" transform="rotate(-10 30 10)" />
    <path d="M-28 34c12-12 26-8 30 2-12 10-24 8-30-2z" fill={C.leaf} />
  </g>
);

const Bun = () => (
  <g>
    <path d="M-38 5h76c1 24-20 32-38 32S-39 29-38 5z" fill="#FFFDF7" />
    <path d="M-40-3c6-8 14-2 20-7s13 4 20-1 14 6 21 0 14 0 19 7l-4 13h-72z" fill={C.leaf} />
    <rect x="-36" y="-1" width="72" height="13" rx="6.5" fill="#8C3E22" />
    <rect x="-30" y="3" width="60" height="5" rx="2.5" fill="#F0B79A" />
    <path d="M-38-5h76c0-26-20-35-38-35s-38 9-38 35z" fill="#FFFDF7" />
    <path d="M-24-22c6-7 14-10 22-10" stroke="#F1E2C6" strokeWidth="5" strokeLinecap="round" fill="none" />
  </g>
);
/** 刈包：尾牙一定要吃 */
const GuaBao = () => (
  <g>
    <Plate rim={C.pink} well="#F9CFC3" />
    <g transform="translate(-34 -26) rotate(-16) scale(.92)">
      <Bun />
    </g>
    <g transform="translate(37 -20) rotate(18) scale(.92)">
      <Bun />
    </g>
    <g transform="translate(0 40)">
      <Bun />
    </g>
  </g>
);

const Greens = () => (
  <g>
    <Plate well="#EAF2D4" />
    {spin(9, (a, i) => (
      <g key={a} transform={`rotate(${a + (i % 2) * 6}) scale(${i % 2 ? 1 : 0.9})`}>
        <path d="M0 6C-26-14-22-62 0-76 22-62 26-14 0 6z" fill={i % 2 ? C.green : C.leaf} />
        <path d="M0 0v-54" stroke="#D5EBB4" strokeWidth="5" strokeLinecap="round" />
      </g>
    ))}
    {spin(5, (a) => (
      <rect key={a} x="-6" y="-34" width="12" height="9" rx="4" fill={C.cream} transform={`rotate(${a + 18})`} />
    ))}
    {spin(3, (a) => (
      <circle key={a} cy="-20" r="6" fill={C.red} transform={`rotate(${a + 70})`} />
    ))}
  </g>
);

const Fruit = () => (
  <g>
    <Plate rim="#FFD98A" well={C.cream} />
    {spin(5, (a) => (
      <g key={a} transform={`rotate(${a})`}>
        <path d="M0-20-27-68a72 72 0 0 1 54 0z" fill="#F0474F" />
        <path d="M-27-68a72 72 0 0 1 54 0l-5 9a62 62 0 0 0-44 0z" fill={C.green} />
        <path d="M-7-52v5M7-52v5M0-42v5" stroke={C.ink} strokeWidth="4" strokeLinecap="round" />
        <circle cy="-52" r="12" fill={C.gold} transform="rotate(36)" />
      </g>
    ))}
    <circle r="24" fill={C.orange} />
    <circle r="19" fill="#FFB765" />
    {spin(3, (a) => (
      <path key={a} d="M0-17v34" stroke={C.orange} strokeWidth="3" transform={`rotate(${a / 2})`} />
    ))}
  </g>
);

const Tangyuan = () => (
  <g>
    <Plate rim="#4F86A6" well="#FBE8C8" />
    {[[0, 0], ...Array.from({ length: 7 }, (_, i) => [Math.cos((i / 7) * 6.283) * 47, Math.sin((i / 7) * 6.283) * 47])].map(([x, y], i) => (
      <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
        <circle r="20" fill={i % 2 ? "#F28C95" : "#FFFFFF"} />
        <path d="M-10-7c3-4 6-6 10-6" stroke={i % 2 ? "#FBC4C8" : "#EFE3CF"} strokeWidth="4" strokeLinecap="round" fill="none" />
      </g>
    ))}
  </g>
);

const DISHES = [Chicken, Greens, Fish, GuaBao, Pot, Fruit, Shrimp, Tangyuan];

/** 轉盤和八道菜。整張一起轉 */
export function Turntable({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-500 -500 1000 1000" className={className} aria-hidden="true" focusable="false">
      <circle r="418" fill="#E89A1C" />
      <circle r="406" fill={C.gold} />
      <circle r="236" fill="#F5AE2B" />
      {spin(8, (a, i) => {
        const Dish = DISHES[i];
        return (
          <g key={a} transform={`rotate(${a}) translate(0 -322) scale(.78)`}>
            <Dish />
          </g>
        );
      })}
    </svg>
  );
}

/** 碗、筷子、一杯柳橙汁。放在桌角 */
export function PlaceSetting({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true" focusable="false">
      <circle cx="92" cy="104" r="62" fill={C.orange} />
      <circle cx="92" cy="104" r="47" fill="#C9502A" />
      <circle cx="92" cy="104" r="40" fill="#FFFDF7" />
      <path d="M150 34 176 168M166 30l24 136" stroke={C.gold} strokeWidth="7" strokeLinecap="round" />
      <circle cx="36" cy="36" r="29" fill="#FFFDF7" />
      <circle cx="36" cy="36" r="22" fill="#FFB02E" />
      <circle cx="29" cy="29" r="6" fill="#FFD98A" />
    </svg>
  );
}

/** 趴在盤子邊的布偶貓：平常在睡，鼓聲一響就醒。兩張圖位置一樣，切換不會跳 */
export function Cat({ className = "" }: { className?: string }) {
  return (
    <span className={`ld-cat ${className}`} aria-hidden="true">
      {["asleep", "awake"].map((s) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={s} src={`/images/lucky-draw/cat-${s}.webp`} alt="" width={786} height={731} draggable={false} data-cat={s} />
      ))}
    </span>
  );
}
