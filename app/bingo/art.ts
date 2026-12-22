// 章、連線、煙火的形狀和每一套的顏色。網頁（SVG）和存出來的圖（canvas）畫的是同一份。
import type { DeckId } from "./decks";

/** 都畫在 100×100 的框裡。line 是筆畫粗細，沒寫就是塗滿 */
export type Shape = { d: string; line?: number; alpha?: number };

export type Theme = {
  /** 夜空 */
  sky: string;
  /** 夜空裡比較深的那一層：遠方的房子 */
  city: string;
  /** 印在日曆紙上的顏色 */
  ink: string;
  /** 章的顏色 */
  stamp: string;
  /** 蓋了章的格子，底色 */
  tint: string;
  /** 日曆最上面那條紙板 */
  strip: string;
  /** 煙火 */
  sparks: string[];
};

export const PAPER = "#FFF9EC";
export const TEXT = "#241A16";
/** 還沒蓋的格子，字淡一點，蓋了的才跳得出來 */
export const FAINT = "#6F645C";
/** 連線的螢光筆 */
export const LINE = "#FFD23F";

export const THEMES: Record<DeckId, Theme> = {
  work: { sky: "#25345F", city: "#1B2749", ink: "#25345F", stamp: "#DB3A2B", tint: "#FCDFD3", strip: "#C8362A", sparks: ["#FFC36B", "#FF8D7A", "#8FD6C2", "#FFF1CF"] },
  cat: { sky: "#7A3F2A", city: "#5C2D1D", ink: "#6B3A26", stamp: "#E2683A", tint: "#FFE2C9", strip: "#2F6B52", sparks: ["#FFC36B", "#FFB2A1", "#B9E0B0", "#FFF1CF"] },
  taiwan: { sky: "#17594A", city: "#0F4237", ink: "#B8301F", stamp: "#2F66C4", tint: "#DFEAFB", strip: "#B8301F", sparks: ["#FFC36B", "#FF9D8A", "#A9E3D2", "#FFF1CF"] },
  mine: { sky: "#6A3560", city: "#4E2447", ink: "#5B2D53", stamp: "#1F8A64", tint: "#D8F0E0", strip: "#D9822B", sparks: ["#FFC36B", "#FFA6B8", "#B5E3C6", "#FFF1CF"] },
};

const n = (v: number) => Math.round(v * 100) / 100;
/** 可以轉角度的橢圓 */
function oval(x: number, y: number, rx: number, ry: number, turn = 0): string {
  const a = (turn * Math.PI) / 180;
  const [dx, dy] = [rx * Math.cos(a), rx * Math.sin(a)];
  return `M${n(x - dx)} ${n(y - dy)}A${rx} ${ry} ${turn} 1 1 ${n(x + dx)} ${n(y + dy)}A${rx} ${ry} ${turn} 1 1 ${n(x - dx)} ${n(y - dy)}Z`;
}
function star(points: number, outer: number, inner: number): string {
  const p = Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (i * Math.PI) / points - Math.PI / 2;
    return `${n(50 + r * Math.cos(a))} ${n(52 + r * Math.sin(a))}`;
  });
  return `M${p.join("L")}Z`;
}

/** 上班：辦公室的日期章。養貓：貓掌。台灣日常：紅藍筆畫的圈。自己寫：老師的星星章 */
export const STAMPS: Record<DeckId, Shape[]> = {
  work: [
    { d: oval(50, 50, 46, 46), line: 7 },
    { d: oval(50, 50, 37.5, 37.5), line: 2 },
  ],
  cat: [
    { d: "M50 45C67 45 83 63 83 76C83 90 67 90 50 84C33 90 17 90 17 76C17 63 33 45 50 45Z", alpha: 0.62 },
    { d: oval(16, 42, 10, 14.5, -24), alpha: 0.62 },
    { d: oval(37, 21, 11, 16, -8), alpha: 0.62 },
    { d: oval(63, 21, 11, 16, 8), alpha: 0.62 },
    { d: oval(84, 42, 10, 14.5, 24), alpha: 0.62 },
  ],
  taiwan: [
    { d: "M66 9C36 1 5 19 5 51C5 82 35 97 62 93C89 89 98 64 94 43C89 20 63 5 31 13", line: 6 },
    { d: "M24 22C9 36 9 66 26 80C47 97 81 88 88 62", line: 3, alpha: 0.7 },
  ],
  mine: [
    { d: star(5, 46, 25), line: 5 },
    { d: star(5, 34, 18), alpha: 0.42 },
  ],
};

/** 一朵煙火：長短交錯的線，尾巴有一點 */
export function burst(rays = 12): { lines: string; dots: string } {
  let lines = "";
  let dots = "";
  for (let i = 0; i < rays; i++) {
    const a = (i * 2 * Math.PI) / rays + 0.2;
    const [from, to] = i % 2 ? [20, 34] : [14, 42];
    lines += `M${n(50 + from * Math.cos(a))} ${n(50 + from * Math.sin(a))}L${n(50 + to * Math.cos(a))} ${n(50 + to * Math.sin(a))}`;
    if (i % 2 === 0) dots += oval(n(50 + 48 * Math.cos(a)), n(50 + 48 * Math.sin(a)), 2, 2);
  }
  return { lines, dots };
}

/** 遠方的房子，寬 1080、底在 0。只有大色塊，中間那棟高高的 */
export const CITY =
  "M0 0V-120H70V-176H150V-96H196V-210H282V-140H330V-88H392V-236H410V-264H466V-236H484V-120H540V-300H556V-352H572V-404H580V-470H588V-404H596V-352H612V-300H628V-150H690V-196H770V-110H826V-228H900V-160H948V-100H1010V-190H1080V0Z";

/** 每一格的章都歪得不太一樣。固定的，重新整理也不會變 */
export function tilt(cell: number): { turn: number; dx: number; dy: number } {
  const r = (k: number) => (((cell * 73 + k * 151 + 37) * 9301 + 49297) % 233280) / 233280 - 0.5;
  return { turn: Math.round(r(1) * 34), dx: r(2) * 0.06, dy: r(3) * 0.06 };
}
