// 結果卡：在玩家的瀏覽器裡用 canvas 畫成 1080×1440 的 PNG。
// 圖全部在自己手機上做，不上傳，斷網也畫得出來。
import { ENDING_COLORS } from "./art/Endings";
import { ENDINGS, GAME_TITLE, GAME_URL, statsLine, tell, type Shared } from "./game";
import { PEOPLE } from "./questions";

export const CARD_W = 1080;
export const CARD_H = 1440;
/** 頁面和卡片共用的字型，@font-face 在 font.css */
export const FONT = '"Huninn Relatives", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';

const INK = "#2A1A14";
const PAPER = "#FFF8E8";
const SAY = "#A9DE84";
const NO_START = "，。、！？；：」』）】…～%％";
const NO_END = "「『（【";

/** 切成不能再拆的小段：標點黏著前一個字，開引號黏著後一個字，英文數字整串 */
export function chunks(text: string): string[] {
  const parts = text.match(/[A-Za-z0-9.,:/_-]+|\s+|[\s\S]/gu) ?? [];
  const out: string[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last !== undefined && (NO_START.includes(p) || NO_END.includes(last[last.length - 1]))) out[out.length - 1] += p;
    else out.push(p);
  }
  return out;
}

/** 換行。兩行時優先斷在標點後面，而且兩行差不多長 */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  if (measure(text) <= width) return [text];
  const parts = chunks(text);
  let best: string[] | null = null;
  let low = Infinity;
  for (let i = 1; i < parts.length; i++) {
    const a = parts.slice(0, i).join("").trimEnd();
    const b = parts.slice(i).join("").trimStart();
    const [wa, wb] = [measure(a), measure(b)];
    if (wa > width || wb > width) continue;
    const end = a[a.length - 1];
    const score = Math.abs(wa - wb) - ("。？！」".includes(end) ? width * 0.6 : "，：、".includes(end) ? width * 0.35 : 0);
    if (score < low) [best, low] = [[a, b], score];
  }
  if (best) return best;
  const lines: string[] = [];
  let line = "";
  for (const p of parts) {
    if (line && measure(line + p) > width) {
      lines.push(line.trimEnd());
      line = p.trimStart();
    } else line += p;
  }
  if (line) lines.push(line);
  return lines;
}

async function loadSvg(markup: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await img.decode();
  return img;
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  const [a, b, d, e] = Array.isArray(r) ? r : [r, r, r, r];
  c.beginPath();
  c.moveTo(x + a, y);
  c.arcTo(x + w, y, x + w, y + h, b);
  c.arcTo(x + w, y + h, x, y + h, d);
  c.arcTo(x, y + h, x, y, e);
  c.arcTo(x, y, x + w, y, a);
  c.closePath();
}

/** 字型最多等 3 秒，等不到就先用手機內建的字 */
export async function fontReady(text: string): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const load = document.fonts.load(`40px "Huninn Relatives"`, text).then((f) => f.length > 0 && document.fonts.check(`40px "Huninn Relatives"`, text), () => false);
  return Promise.race([load, new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
}

export type CardArt = { scene: string; face: string };
/** 排版量測，給測試檢查有沒有超出去 */
export type CardReport = { titleSize: number; textScale: number; bottom: number; limit: number; font: boolean; smallest: number };

export async function drawCard(s: Shared, art: CardArt): Promise<{ canvas: HTMLCanvasElement; report: CardReport }> {
  const { title, how } = ENDINGS[s.ending];
  const told = tell(s);
  const colors = ENDING_COLORS[s.ending];
  const stats = statsLine(s);
  const asker = `${PEOPLE[told.who].name}問`;
  const site = GAME_URL.replace("https://", "");
  const [font, scene, face] = await Promise.all([
    fontReady(title + how + told.ask + told.say + told.after + stats + asker + GAME_TITLE + site + "除夕圍爐戰報"),
    loadSvg(art.scene),
    loadSvg(art.face),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no canvas");
  c.textBaseline = "alphabetic";
  c.lineJoin = "round";
  let smallest = Infinity;
  const setFont = (px: number) => {
    c.font = `${px}px ${FONT}`;
  };
  // 粉圓體只有一種粗細，標題用同色描邊加粗
  const text = (t: string, x: number, y: number, fill: string, bold = 0) => {
    smallest = Math.min(smallest, parseFloat(c.font));
    c.fillStyle = fill;
    c.fillText(t, x, y);
    if (bold) {
      c.strokeStyle = fill;
      c.lineWidth = bold;
      c.strokeText(t, x, y);
    }
  };

  // 牆、場景、桌面
  c.fillStyle = colors.wall;
  c.fillRect(0, 0, CARD_W, CARD_H);
  const sceneY = 258;
  c.fillStyle = colors.ground;
  c.fillRect(0, sceneY + 652, CARD_W, CARD_H);
  c.drawImage(scene, 0, sceneY, 1080, 660);

  // 最上面一排。卡片在手機上大約縮成三分之一，最小的字也要有 36，不放大才看得清楚
  setFont(37);
  const kind = "除夕圍爐戰報";
  const kw = c.measureText(kind).width;
  c.fillStyle = colors.ink;
  roundRect(c, 52, 44, kw + 52, 56, 28);
  c.fill();
  text(kind, 78, 84, colors.wall, 1);
  c.textAlign = "right";
  text(stats, CARD_W - 54, 84, colors.ink, 1);
  c.textAlign = "left";

  // 稱號
  let titleSize = 150;
  setFont(titleSize);
  titleSize = Math.min(titleSize, Math.floor((titleSize * 960) / c.measureText(title).width));
  setFont(titleSize);
  text(title, 54, 112 + titleSize * 0.86, colors.ink, titleSize * 0.032);
  setFont(42);
  text(how, 58, 112 + titleSize * 0.86 + 64, colors.ink, 1.2);

  // 一問一答：放在桌上的一張紙
  const [px, py, pw] = [40, 908, 1000];
  const limit = 1346;
  const pad = 32;
  let k = 1.06;
  let plan = layout(k);
  while (plan.h > limit - py && k > 0.6) plan = layout((k -= 0.02));
  function layout(scale: number) {
    const ask = 41 * scale;
    const say = 41 * scale;
    const after = 46 * scale;
    const m = (size: number) => (t: string) => {
      setFont(size);
      return c!.measureText(t).width;
    };
    const askLines = wrap(told.ask, pw - pad * 2 - 128 - 56, m(ask));
    const sayLines = wrap(told.say, pw - pad * 2 - 200, m(say));
    const afterLines = wrap(told.after, pw - pad * 2 - 8, m(after));
    const askH = askLines.length * ask * 1.32 + 26;
    const sayH = sayLines.length * say * 1.32 + 26;
    const afterH = afterLines.length * after * 1.36;
    const nameH = 40 * scale;
    return { ask, say, after, askLines, sayLines, afterLines, askH, sayH, afterH, nameH, h: pad * 2 - 6 + nameH + askH + 16 + sayH + 18 + afterH };
  }
  const ph = limit - py;
  const spare = Math.max(0, ph - plan.h);
  c.fillStyle = "rgba(42,10,6,.22)";
  roundRect(c, px, py + 10, pw, ph, 38);
  c.fill();
  c.fillStyle = PAPER;
  roundRect(c, px, py, pw, ph, 38);
  c.fill();

  let y = py + pad - 4 + spare * 0.2;
  const left = px + pad;
  const right = px + pw - pad;
  // 發問的人
  c.save();
  c.beginPath();
  c.arc(left + 54, y + plan.nameH + 48, 56, 0, Math.PI * 2);
  c.fillStyle = "#CFE3D8";
  c.fill();
  c.clip();
  c.drawImage(face, left - 6, y + plan.nameH - 12, 120, 120);
  c.restore();
  const bx = left + 128;
  setFont(Math.max(36, 37 * Math.min(k, 1)));
  text(asker, bx + 6, y + plan.nameH * 0.7, "#6B4A3C", 0.8);
  y += plan.nameH;
  setFont(plan.ask);
  const askW = Math.max(...plan.askLines.map((l) => c.measureText(l).width)) + 56;
  c.fillStyle = "#F1E3C8";
  roundRect(c, bx, y, askW, plan.askH, [8, 30, 30, 30]);
  c.fill();
  plan.askLines.forEach((l, i) => text(l, bx + 28, y + 13 + plan.ask * (1.02 + i * 1.32), INK, 0.8));
  y += plan.askH + 16 + spare * 0.25;
  // 回答
  setFont(plan.say);
  const sayW = Math.max(...plan.sayLines.map((l) => c.measureText(l).width)) + 56;
  c.fillStyle = told.quiet ? "#E4DCCB" : SAY;
  roundRect(c, right - sayW, y, sayW, plan.sayH, [30, 30, 8, 30]);
  c.fill();
  plan.sayLines.forEach((l, i) => text(l, right - sayW + 28, y + 13 + plan.say * (1.02 + i * 1.32), INK, 0.8));
  y += plan.sayH + 18 + spare * 0.3;
  // 後來
  setFont(plan.after);
  c.textAlign = "center";
  plan.afterLines.forEach((l, i) => text(l, CARD_W / 2, y + plan.after * (1.02 + i * 1.36), INK, 1.8));
  y += plan.afterH;
  c.textAlign = "left";

  // 最下面：遊戲名稱和網址
  setFont(38);
  text(GAME_TITLE, 54, 1408, "#FFF3DE", 1.2);
  c.textAlign = "right";
  setFont(37);
  text(site, CARD_W - 54, 1408, "#FFF3DE", 0.8);
  c.textAlign = "left";

  return { canvas, report: { titleSize, textScale: k, bottom: Math.round(y), limit, font, smallest } };
}

export function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no blob"))), "image/png"));
}
