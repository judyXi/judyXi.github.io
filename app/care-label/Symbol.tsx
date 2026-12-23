// 洗標圖案。照官方對每一枚的文字說明自己重畫，沒有用官方或 GINETEX 的圖檔。
// 每一枚都由 Art 組出來：外框、數字、點、線、叉。畫布一律 100×104，底下 80 以後留給橫線。
import type { Art } from "./labels";

const line = { fill: "none", stroke: "currentColor", strokeWidth: 5.6, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const word = { fill: "currentColor", textAnchor: "middle", fontWeight: 700, fontFamily: "var(--font-body, sans-serif)" } as const;

const WAVE = "M12.4 28Q18.7 37 25 28.5T37.5 28.5T50 28.5T62.5 28.5T75 28.5T87.6 28";

function Word({ y, size, children, x = 50, wide }: { y: number; size: number; children: string; x?: number; wide?: number }) {
  return (
    <text x={x} y={y} fontSize={size} {...word} {...(wide ? { textLength: wide, lengthAdjust: "spacingAndGlyphs" as const } : {})}>
      {children}
    </text>
  );
}

/** 從上面伸進水裡的手：先描一圈邊，再填白，最後補指縫。手腕畫到畫布外，上緣才不會有邊 */
function Hand() {
  const palm = "M41.5 -14L39.5 20Q39 28 40 44L41.5 56H62L64.5 48Q65 33 62 24L59.5 -14Z";
  const thumb = "M41 25Q33.5 32 33.4 46";
  const fingers = "M43.4 46V60M49.7 46V64.5M56 46V64M61.6 46V58";
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <g fill="none" stroke="currentColor">
        <path d={palm} strokeWidth={7.4} />
        <path d={thumb} strokeWidth={13} />
        <path d={fingers} strokeWidth={11.4} />
      </g>
      <g fill="none" stroke="var(--cl-paper, #fff)">
        <path d={palm} strokeWidth={0.6} fill="var(--cl-paper, #fff)" />
        <path d={thumb} strokeWidth={6} />
        <path d={fingers} strokeWidth={4.8} />
      </g>
      <path d="M46.5 47V60M52.9 47V63M59 47V60" fill="none" stroke="currentColor" strokeWidth={2.6} />
    </g>
  );
}

const Cross = ({ d = "M12 12L88 84M88 12L12 84", width = 5.6 }: { d?: string; width?: number }) => <path d={d} {...line} strokeWidth={width} />;

function Bars({ n }: { n: 1 | 2 }) {
  return <path d={n === 1 ? "M20 89H80" : "M20 87H80M20 99H80"} {...line} strokeLinecap="butt" />;
}

const DOTS = { 1: [50], 2: [39, 61], 3: [31, 50, 69] } as const;
function Dots({ n, y, r }: { n: 1 | 2 | 3; y: number; r: number }) {
  return (
    <g fill="currentColor">
      {DOTS[n].map((x) => (
        <circle key={x} cx={n === 3 ? x : x === 50 ? 50 : x < 50 ? 40.5 : 59.5} cy={y} r={r} />
      ))}
    </g>
  );
}

const LINES = { v: "M50 27V69", vv: "M42 27V69M58 27V69", h: "M29 48H71", hh: "M29 40H71M29 56H71" } as const;

export function Glyph({ art }: { art: Art }) {
  const { base, mark, x } = art;
  switch (base) {
    case "tub":
      return (
        <>
          <path d="M8 13L19.5 76H80.5L92 13" {...line} />
          <path d={WAVE} {...line} strokeWidth={4.6} />
          {art.hand && <Hand />}
          {mark && <Word y={69} size={39}>{mark}</Word>}
          {x && <Cross d="M8 12L92 80M92 12L8 80" />}
        </>
      );
    case "triangle":
      return (
        <>
          <path d="M50 11L92 82H8Z" {...line} />
          {art.slashes && <path d="M36 80L63 34.5M59 80L76 52" {...line} strokeLinecap="butt" />}
          {x && <Cross d="M10 28L90 92M90 28L10 92" />}
        </>
      );
    case "tumble":
      return (
        <>
          <rect x="12" y="10" width="76" height="76" {...line} />
          <circle cx="50" cy="48" r="33.5" {...line} />
          {art.dots && <Dots n={art.dots} y={48} r={5.6} />}
          {x && <Cross d="M4 8L96 88M96 8L4 88" />}
        </>
      );
    case "square":
      return (
        <>
          <rect x="12" y="10" width="76" height="76" {...line} />
          {art.lines && <path d={LINES[art.lines]} {...line} strokeLinecap="butt" />}
          {art.shade && <path d="M13 41L43 11" {...line} strokeLinecap="butt" />}
        </>
      );
    case "iron": {
      const body = (
        <>
          <path d="M26 20H72L91 80H7Q12 46 36 46H79" {...line} />
          {art.dots && <Dots n={art.dots} y={64} r={5.4} />}
          {x && <Cross d="M9 14L91 88M91 14L9 88" />}
        </>
      );
      if (!art.noSteam) return body;
      return (
        <>
          <g transform="translate(17 -9) scale(.66)">{body}</g>
          <path d="M42 55L39 73M58 55L61 73M29 74Q28 100 50 100T71 74" {...line} strokeWidth={4.4} />
          <Cross d="M26 62L74 98M74 62L26 98" width={4.4} />
        </>
      );
    }
    case "circle":
      return (
        <>
          <circle cx="50" cy="45" r="35" {...line} />
          {mark && <Word y={62} size={mark === "W" ? 44 : 48}>{mark}</Word>}
          {x && <Cross d="M9 10L91 80M91 10L9 80" />}
        </>
      );
    // ── 日本舊標 ──
    case "washer": {
      const weak = mark?.startsWith("弱");
      return (
        <>
          <rect x="17" y="6" width="66" height="90" rx="3" {...line} strokeWidth={5} />
          <path d="M17 23H83" {...line} strokeWidth={5} />
          <circle cx="70" cy="14.5" r="3.6" {...line} strokeWidth={3.4} />
          {weak ? (
            <>
              <Word y={52} size={25}>弱</Word>
              <Word y={86} size={33}>{mark!.slice(1)}</Word>
            </>
          ) : (
            mark && <Word y={72} size={37}>{mark}</Word>
          )}
        </>
      );
    }
    case "oldtub":
      return (
        <>
          <path d="M8 22L24 84Q26 91 33 91H67Q74 91 76 84L92 22" {...line} strokeWidth={5} />
          <path d="M14 38Q23 47 32 39T50 39T68 39T86 38" {...line} strokeWidth={4.2} />
          {art.hand && <Word y={26} size={19} wide={58}>手洗イ</Word>}
          {mark && <Word y={76} size={32}>{mark}</Word>}
          {x && <Cross d="M10 14L90 96M90 14L10 96" width={4.6} />}
        </>
      );
    case "flask":
      return (
        <>
          <path d="M39 5V29L9 85Q6 94 15 94H85Q94 94 91 85L61 29V5" {...line} strokeWidth={5} />
          {mark && <Word y={66} size={17} wide={44}>エンソ</Word>}
          {mark && <Word y={85} size={17} wide={56}>サラシ</Word>}
          {x && <Cross d="M8 12L92 98M92 12L8 98" width={4.6} />}
        </>
      );
    case "oldiron":
      return (
        <>
          <path d="M28 14L72 27Q79 29 81 36L94 84H6Q12 47 62 45L83 44" {...line} strokeWidth={5} />
          {mark && <Word y={76} size={29}>{mark}</Word>}
          {x && <Cross d="M9 14L91 96M91 14L9 96" width={4.6} />}
        </>
      );
    case "oldcircle":
      return (
        <>
          <circle cx="50" cy="52" r="44" {...line} strokeWidth={5} />
          <path d="M6.5 52Q17 62 28 53T50 53T72 53T93.5 52" {...line} strokeWidth={4.2} />
          {mark && <Word y={41} size={20} wide={52}>ドライ</Word>}
          {mark === "ドライセキユ系" && <Word y={78} size={16} wide={60}>セキユ系</Word>}
          {x && <Cross d="M8 10L92 94M92 10L8 94" width={4.6} />}
        </>
      );
    case "twist":
      return (
        <>
          <path d="M28 40Q26 34 19 34H12Q5 34 5 41V63Q5 70 12 70H16Q22 70 25 64Z" {...line} strokeWidth={4.6} />
          <path d="M72 64Q74 70 81 70H88Q95 70 95 63V41Q95 34 88 34H84Q78 34 75 40Z" {...line} strokeWidth={4.6} />
          <ellipse cx="50" cy="52" rx="23" ry="17" transform="rotate(-10 50 52)" {...line} strokeWidth={4.6} />
          {mark && [...mark].map((c, i) => <Word key={i} x={[15.5, 50, 84.5][i]} y={58} size={17}>{c}</Word>)}
          {x && <Cross d="M14 14L86 92M86 14L14 92" width={4.6} />}
        </>
      );
    case "shirt":
      return (
        <>
          <path d="M37 13Q50 27 63 13Q77 14 83 30L97 70L82 79L73 49Q69 64 75 96H25Q31 64 27 49L18 79L3 70L17 30Q23 14 37 13Z" {...line} strokeWidth={4.8} />
          {!mark && <path d="M46 15Q44 5 50 5T54 15" {...line} strokeWidth={4} />}
          {mark && <Word y={56} size={29}>{mark}</Word>}
          {art.shade && <path d="M30 92L68 62M46 94L71 74M61 95L73 85" {...line} strokeWidth={4.2} strokeLinecap="butt" />}
        </>
      );
  }
}

/** 一枚完整的圖案。裝飾用，意思一律另外寫在文字裡 */
export function Symbol({ art, className }: { art: Art; className?: string }) {
  return (
    <svg viewBox="0 0 100 104" className={className} aria-hidden="true">
      <Glyph art={art} />
      {art.bars && <Bars n={art.bars} />}
    </svg>
  );
}
