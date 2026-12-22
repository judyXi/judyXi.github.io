// 存出來的圖：在自己的手機上用 canvas 畫，不上傳，斷網也畫得出來。
// 限動 1080×1920，貼文 1080×1350。題目、章、連線、評語都放在同一塊 1330 高的範圍裡：
// 限動把這塊放在 250–1580，上面的頭像和下面的回覆框都擋不到。
import { CITY, FAINT, LINE, PAPER, STAMPS, TEXT, THEMES, burst, tilt, type Shape, type Theme } from "./art";
import { LINE_CELLS, SIDE, faceOf, has, headingOf, headline, tally, type Card, type Recap } from "./rules";
import type { DeckId } from "./decks";
import { LEADING, fitCell, letters } from "./text";

export type Format = "story" | "post";
export const SIZES: Record<Format, { w: number; h: number; top: number; label: string; ratio: string }> = {
  story: { w: 1080, h: 1920, top: 250, label: "限動", ratio: "9:16" },
  post: { w: 1080, h: 1350, top: 12, label: "貼文", ratio: "4:5" },
};
const BLOCK = 1330;
/** 螢光筆有多粗，單位是一格的寬 */
export const LINE_WIDTH = 0.2;

/** 字型的 @font-face 在 font.css，兩套都是只含這頁用字的子集；自己打的字接著用後面這幾種 */
export const SANS = '"Bingo Sans", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
export const SERIF = '"Bingo Serif", "Noto Serif TC", "PingFang TC", "Microsoft JhengHei", serif';

export type CatArt = { src: string; w: number; h: number; edge: number };
export type Pictures = { peek: HTMLImageElement | null; back: HTMLImageElement | null };
/** 貓扒在紙邊（edge 是紙邊在圖裡的高度）、貓坐著看煙火的背影 */
export const PEEK: CatArt = { src: "/images/bingo/peek.webp", w: 480, h: 390, edge: 334 };
export const BACK: CatArt = { src: "/images/bingo/back.webp", w: 420, h: 535, edge: 535 };

type Ctx = CanvasRenderingContext2D;
/** 排版量測，給測試檢查有沒有字跑出去 */
export type Report = { cells: { i: number; x: number; y: number; lines: number; px: number; widest: number; height: number; w: number; h: number }[]; bottom: number; limit: number; fonts: boolean };

function shapes(c: Ctx, list: Shape[], color: string) {
  c.fillStyle = c.strokeStyle = color;
  c.lineCap = c.lineJoin = "round";
  const base = c.globalAlpha;
  for (const s of list) {
    c.globalAlpha = base * (s.alpha ?? 1);
    const p = new Path2D(s.d);
    if (s.line) {
      c.lineWidth = s.line;
      c.stroke(p);
    } else c.fill(p);
  }
  c.globalAlpha = base;
}
function box(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function firework(c: Ctx, x: number, y: number, size: number, color: string, rays = 12) {
  const { lines, dots } = burst(rays);
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 100, size / 100);
  c.lineCap = "round";
  c.lineWidth = 3.2;
  c.strokeStyle = c.fillStyle = color;
  c.stroke(new Path2D(lines));
  c.fill(new Path2D(dots));
  c.restore();
}

/** 一段話最多排幾行，標點不放在行首，放不下就縮字 */
function paragraph(c: Ctx, text: string, width: number, rows: number, px: number, font: (px: number) => string): { lines: string[]; px: number } {
  for (let size = px; ; size -= 1) {
    c.font = font(size);
    // 能在標點後面換行、兩行又都放得下，就斷在那裡
    if (rows === 2 && c.measureText(text).width > width) {
      const cut = letters(text).flatMap((_, i, all) => ("，。？！、".includes(all[i]) && i < all.length - 1 ? [[all.slice(0, i + 1).join(""), all.slice(i + 1).join("")]] : []));
      const good = cut.filter((l) => l.every((s) => c.measureText(s).width <= width));
      if (good.length) return { lines: good.sort((a, b) => Math.abs(a[0].length - a[1].length) - Math.abs(b[0].length - b[1].length))[0], px: size };
    }
    const lines: string[] = [];
    let line = "";
    for (const g of letters(text)) {
      if (line && c.measureText(line + g).width > width && !/^[，。、！？；：」]/.test(g)) {
        lines.push(line);
        line = "";
      }
      line += g;
    }
    lines.push(line);
    if (lines.length <= rows || size <= 22) return { lines, px: size };
  }
}

/** 等字型。回傳的是自己放的那兩套有沒有載到 */
export async function fontsReady(cells: string, heads: string): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const all = Promise.all([
    document.fonts.load(`700 36px "Bingo Sans"`, cells),
    document.fonts.load(`900 60px "Bingo Serif"`, heads),
    // 自己打的字不在子集裡，拿網站本來就有的 Noto Sans TC
    document.fonts.load(`700 36px "Noto Sans TC"`, cells),
  ]).catch(() => {});
  // 網路慢就先用手機裡的字，不讓人空等
  await Promise.race([all, new Promise((ok) => setTimeout(ok, 2500))]);
  return document.fonts.check(`700 36px "Bingo Sans"`, "賓果") && document.fonts.check(`900 60px "Bingo Serif"`, "宜忌");
}

export function drawCard(deck: DeckId, card: Card, recap: Recap, format: Format, pics: Pictures, fonts = true): { canvas: HTMLCanvasElement; report: Report } {
  const { w: W, h: H, top } = SIZES[format];
  const t = THEMES[deck];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no canvas");
  c.textBaseline = "alphabetic";

  c.fillStyle = t.sky;
  c.fillRect(0, 0, W, H);
  night(c, t, format, H, pics);

  c.save();
  c.translate(0, top);
  const report = block(c, t, deck, card, recap, format, pics);
  c.restore();
  return { canvas, report: { ...report, fonts } };
}

function night(c: Ctx, t: Theme, format: Format, H: number, pics: Pictures) {
  const [a, b, d, e] = t.sparks;
  if (format === "post") {
    firework(c, 640, 56, 120, b, 10);
    return;
  }
  firework(c, 250, 128, 250, a);
  firework(c, 560, 90, 150, d, 10);
  firework(c, 470, 220, 90, b, 8);
  c.save();
  c.translate(0, H);
  c.fillStyle = t.city;
  c.fill(new Path2D(CITY));
  c.restore();
  firework(c, 160, 1700, 190, b, 10);
  firework(c, 420, 1660, 110, e, 8);
  if (pics.back) {
    const w = 236;
    c.drawImage(pics.back, 790, H - w * (BACK.h / BACK.w) - 14, w, w * (BACK.h / BACK.w));
  }
}

function block(c: Ctx, t: Theme, deck: DeckId, card: Card, recap: Recap, format: Format, pics: Pictures): Omit<Report, "fonts"> {
  const L = 28;
  const R = 1052;
  const paperTop = 120;
  const gridX = 40;
  const gridY = paperTop + 44;
  const cw = 200;
  const ch = 178;

  // 標題
  c.fillStyle = "#FFFFFF";
  c.font = `900 62px ${SERIF}`;
  c.fillText(headingOf(deck), L + 6, 62);
  c.fillStyle = t.sparks[0];
  c.font = `700 37px ${SANS}`;
  c.fillText(tally(recap.count, recap.lines.length), L + 8, 108);

  // 日曆紙：下面還壓著幾張
  c.fillStyle = "#D9CDB4";
  box(c, L + 8, paperTop + 14, R - L - 4, BLOCK - paperTop - 14, 10);
  c.fill();
  c.fillStyle = "#EFE5CF";
  box(c, L + 3, paperTop + 8, R - L, BLOCK - paperTop - 12, 10);
  c.fill();
  c.fillStyle = PAPER;
  box(c, L, paperTop, R - L, BLOCK - paperTop - 8, 10);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = t.strip;
  c.fillRect(L, paperTop, R - L, 32);
  c.restore();
  // 兩根訂書針
  c.fillStyle = "#F3E7C8";
  for (const x of [250, 560]) {
    box(c, x, paperTop + 12, 58, 8, 4);
    c.fill();
  }

  const cells = grid(c, t, deck, card, gridX, gridY, cw, ch);

  // 評語
  const y0 = gridY + ch * SIDE + 14;
  const side = (x: number, head: string, items: string[], color: string) => {
    c.textAlign = "center";
    c.fillStyle = color;
    c.font = `900 74px ${SERIF}`;
    c.fillText(head, x, y0 + 72);
    c.fillStyle = TEXT;
    for (const [i, s] of items.entries()) {
      c.font = `700 31px ${SANS}`;
      c.fillText(s, x, y0 + 122 + i * 43);
    }
  };
  side(gridX + 82, "宜", recap.yi, t.ink);
  side(gridX + 1000 - 82, "忌", recap.ji, t.stamp);
  c.strokeStyle = t.ink;
  c.globalAlpha = 0.35;
  c.lineWidth = 2;
  c.beginPath();
  for (const x of [gridX + 172, gridX + 828]) {
    c.moveTo(x, y0 + 8);
    c.lineTo(x, y0 + 176);
  }
  c.stroke();
  c.globalAlpha = 1;

  const mid = gridX + 500;
  let size = 66;
  c.font = `900 ${size}px ${SERIF}`;
  while (c.measureText(recap.title.name).width > 620) c.font = `900 ${(size -= 2)}px ${SERIF}`;
  c.fillStyle = t.ink;
  c.fillText(recap.title.name, mid, y0 + 66);
  const say = paragraph(c, headline(recap), 628, 2, 37, (px) => `700 ${px}px ${SANS}`);
  c.fillStyle = TEXT;
  c.font = `700 ${say.px}px ${SANS}`;
  const first = y0 + (say.lines.length === 1 ? 140 : 122);
  say.lines.forEach((l, i) => c.fillText(l, mid, first + i * say.px * 1.3));

  // 最下面：換你來
  c.fillStyle = t.ink;
  c.fillRect(L, y0 + 188, R - L, BLOCK - 8 - y0 - 188 - 10);
  box(c, L, y0 + 198, R - L, BLOCK - 8 - y0 - 198, 10);
  c.fill();
  c.fillStyle = "#FFFFFF";
  c.font = `700 36px ${SANS}`;
  c.fillText("換你來蓋：judyxi.github.io/bingo", 540, y0 + 188 + (BLOCK - 8 - y0 - 188) / 2 + 13);
  c.textAlign = "left";

  // 貓最後畫，手要搭在紙上面
  if (pics.peek) {
    const w = format === "story" ? 330 : 184;
    const k = w / PEEK.w;
    c.drawImage(pics.peek, R - w - 26, paperTop + 6 - PEEK.edge * k, w, PEEK.h * k);
  }
  return { cells: cells.map((k) => ({ ...k, y: k.y + SIZES[format].top })), bottom: Math.round(first + (say.lines.length - 1) * say.px * 1.3), limit: y0 + 188 };
}

function grid(c: Ctx, t: Theme, deck: DeckId, card: Card, x0: number, y0: number, cw: number, ch: number): Report["cells"] {
  const at = (i: number) => [x0 + (i % SIDE) * cw, y0 + Math.floor(i / SIDE) * ch] as const;
  const out: Report["cells"] = [];

  for (let i = 0; i < SIDE * SIDE; i++) {
    if (!has(card.marks, i)) continue;
    const [x, y] = at(i);
    c.fillStyle = t.tint;
    c.fillRect(x, y, cw, ch);
  }
  // 連線像螢光筆畫過去：在章和字的下面，題目才讀得到
  c.strokeStyle = LINE;
  c.lineCap = "round";
  c.lineWidth = LINE_WIDTH * cw;
  c.beginPath();
  for (const [a, b] of lineEnds(card.marks)) {
    c.moveTo(x0 + a[0] * cw, y0 + a[1] * ch);
    c.lineTo(x0 + b[0] * cw, y0 + b[1] * ch);
  }
  c.stroke();

  c.strokeStyle = t.ink;
  c.lineWidth = 3;
  c.beginPath();
  for (let k = 0; k <= SIDE; k++) {
    c.moveTo(x0, y0 + k * ch);
    c.lineTo(x0 + SIDE * cw, y0 + k * ch);
    c.moveTo(x0 + k * cw, y0);
    c.lineTo(x0 + k * cw, y0 + SIDE * ch);
  }
  c.stroke();

  // 章在字下面，字才讀得到
  const s = ch * 0.93;
  for (let i = 0; i < SIDE * SIDE; i++) {
    if (!has(card.marks, i)) continue;
    const [x, y] = at(i);
    const { turn, dx, dy } = tilt(i);
    c.save();
    c.translate(x + cw / 2 + dx * cw, y + ch / 2 + dy * ch);
    c.rotate((turn * Math.PI) / 180);
    c.scale(s / 100, s / 100);
    c.translate(-50, -50);
    c.globalAlpha = 0.58;
    shapes(c, STAMPS[deck], t.stamp);
    c.restore();
  }

  c.textAlign = "center";
  for (let i = 0; i < SIDE * SIDE; i++) {
    const f = faceOf(deck, card.edits, i);
    if (!f.text) continue;
    const [x, y] = at(i);
    const marked = has(card.marks, i);
    const fit = fitCell(f.text, f.own, ch / cw);
    let px = fit.size * cw;
    c.font = `700 ${px}px ${SANS}`;
    // 每支手機的字寬不太一樣，真的量過，超出去就再縮一點
    const wide = Math.max(...fit.lines.map((l) => c.measureText(l).width));
    if (wide > cw - 10) c.font = `700 ${(px *= (cw - 10) / wide)}px ${SANS}`;
    const step = px * LEADING;
    const start = y + ch / 2 - (step * fit.lines.length) / 2 + step / 2 + px * 0.36;
    c.save();
    c.beginPath();
    c.rect(x, y, cw, ch);
    c.clip();
    fit.lines.forEach((l, k) => {
      c.fillStyle = marked ? TEXT : FAINT;
      c.fillText(l, x + cw / 2, start + k * step);
    });
    c.restore();
    out.push({ i, x, y, lines: fit.lines.length, px: Math.round(px * 10) / 10, widest: Math.round(Math.max(...fit.lines.map((l) => c.measureText(l).width))), height: Math.round(step * fit.lines.length), w: cw, h: ch });
  }
  c.textAlign = "left";
  return out;
}

/** 每條線的頭尾，單位是「格」。頭尾各多出去一點，看起來才像一筆畫過去 */
export function lineEnds(marks: number): [[number, number], [number, number]][] {
  return LINE_CELLS.filter((cells) => cells.every((i) => has(marks, i))).map((cells) => {
    const p = (i: number): [number, number] => [(i % SIDE) + 0.5, Math.floor(i / SIDE) + 0.5];
    const [a, b] = [p(cells[0]), p(cells[SIDE - 1])];
    const [dx, dy] = [Math.sign(b[0] - a[0]) * 0.36, Math.sign(b[1] - a[1]) * 0.36];
    return [[a[0] - dx, a[1] - dy], [b[0] + dx, b[1] + dy]];
  });
}
