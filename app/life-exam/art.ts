// 監考貓、紅筆記號和印章的磨損。頁面用 SVG，成績單用 canvas，兩邊畫同一組線條。
import type { Mood } from "./cat-art";

export type Shape = { d: string; fill?: string; line?: string; w?: number };

export const INK = { navy: "#27375E", red: "#C8322B", green: "#2F7A4D", blue: "#2C5FA8", pencil: "#4A4A4F", paper: "#FBF9F0", desk: "#3F6F55", grid: "#5A8A6E" };

const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
/** 左右對稱：畫布寬 240，把 x 翻過去 */
const flip = (d: string) => d.replace(/([MLCQ])([^MLCQZ]*)/g, (_, c, n) => c + n.trim().split(/[\s,]+/).map((v: string, i: number) => (i % 2 ? v : 240 - Number(v))).join(" "));
const both = (d: string, rest: Omit<Shape, "d">): Shape[] => [{ d, ...rest }, { d: flip(d), ...rest }];

const DARK = "#4B352C";
const MASK = "#8B6654";
const CREAM = "#FBF1DF";
/** edge：從上往下數，紙的上緣壓在哪裡 */
export const CAT_BOX = { w: 240, h: 182, edge: 165 };

/** 戴眼鏡的布偶貓，趴在考卷上緣。腳掌另外畫，才能壓在紙上面 */
export function catShapes(mood: Mood): Shape[] {
  const eyes: Shape[] =
    mood === "pleased"
      ? both("M76 92C80 80 96 80 100 92", { line: DARK, w: 5.5 })
      : [88, 152].flatMap((x) => [
          { d: dot(x, 88, 13), fill: "#fff" },
          { d: dot(x, mood === "stunned" ? 88 : 91, mood === "stunned" ? 8 : 10), fill: "#5B9CC4" },
          { d: dot(x, mood === "stunned" ? 88 : 92, mood === "stunned" ? 3.5 : 6), fill: "#1F2A33" },
          { d: dot(x + 4, 85, 2.6), fill: "#fff" },
        ]);
  const mouth: Shape[] =
    mood === "stunned"
      ? [{ d: dot(120, 130, 6), fill: DARK }]
      : mood === "calm"
        ? [{ d: "M120 119V124M120 124C116 131 108 131 105 126M120 124C124 131 132 131 135 126", line: DARK, w: 3.5 }]
        : [{ d: "M106 122C110 142 130 142 134 122Z", fill: DARK }, { d: "M113 134C117 129 123 129 127 134C124 138 116 138 113 134Z", fill: "#E58F8A" }];
  return [
    ...both("M58 74L54 18Q56 8 66 14L110 44Z", { fill: DARK }),
    ...both("M68 54L66 28L90 45Z", { fill: "#C99A7C" }),
    { d: "M120 32C172 32 198 66 198 104C198 144 164 162 120 162C76 162 42 144 42 104C42 66 68 32 120 32Z", fill: CREAM },
    ...both("M116 33C112 62 104 92 84 116C64 126 44 118 42 104C42 66 68 34 116 33Z", { fill: MASK }),
    { d: "M120 104C140 104 150 116 150 128C150 142 136 149 120 149C104 149 90 142 90 128C90 116 100 104 120 104Z", fill: "#FFFCF4" },
    { d: "M112 109H128Q126 119 120 119Q114 119 112 109Z", fill: "#E58F8A" },
    ...mouth,
    ...eyes,
    { d: `${dot(88, 88, 23)}${dot(152, 88, 23)}M111 85Q120 79 129 85`, line: "#22352B", w: 5 },
    ...both("M66 82L46 74", { line: "#22352B", w: 5 }),
    ...(mood === "stunned" ? [{ d: "M204 58C212 70 212 80 204 80C196 80 196 70 204 58Z", fill: "#8CC3E0" }] : []),
  ];
}
export const pawShapes: Shape[] = both("M36 172C34 152 40 144 54 144C68 144 74 152 72 172C68 180 40 180 36 172Z", { fill: CREAM, line: "#D9C7AC", w: 2 }).concat(
  both("M48 164L48 174M60 164L60 174", { line: "#C9B496", w: 2.5 }),
);

/** 家長簽名欄的貓掌印，畫布 100×100 */
export const pawPrint: Shape[] = [
  { d: "M50 48C66 48 78 64 78 76C78 88 66 90 50 86C34 90 22 88 22 76C22 64 34 48 50 48Z" },
  { d: `${dot(20, 46, 10)}${dot(39, 28, 11)}${dot(61, 28, 11)}${dot(80, 46, 10)}` },
].map((s) => ({ ...s, fill: INK.red }));

/** 紅筆，畫布 100×100 */
export const tick: Shape = { d: "M12 54C22 62 30 72 37 86C48 56 66 30 92 12", line: INK.red, w: 9 };
export const cross: Shape = { d: "M18 16C40 40 62 62 86 86M84 14C62 38 40 62 14 88", line: INK.red, w: 9 };

/** 印章沒蓋勻的小白點。同一個 seed 每次都一樣 */
export function specks(w: number, h: number, n: number, seed = 7): string {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () => {
    const r = 0.3 + rnd() ** 4 * 1.7;
    return dot(+(r + rnd() * (w - 2 * r)).toFixed(1), +(r + rnd() * (h - 2 * r)).toFixed(1), +r.toFixed(1));
  }).join("");
}
export const stampMask = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 90' preserveAspectRatio='none'><path fill-rule='evenodd' d='M0 0H160V90H0Z${specks(160, 90, 70)}'/></svg>`,
)}")`;
