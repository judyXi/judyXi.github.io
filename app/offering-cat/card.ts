// 結果卡：在玩家的瀏覽器裡用 canvas 畫成 1080×1440 的 PNG。
// 圖全部在自己手機上做，不上傳，斷網也畫得出來。
import { EYES, amaSrc, catSrc, dishSrc, load } from "./art";
import { ENDINGS, GAME_TITLE, GAME_URL, endingOf, sceneOf, statsLine, type Shared } from "./game";

export const CARD_W = 1080;
export const CARD_H = 1440;
/** 頁面和卡片共用的字型，@font-face 在 font.css */
export const FONT_NAME = "Huninn Offering";
export const FONT = `"${FONT_NAME}", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;

const INK = "#2A1A14";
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

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** 依序找第一張拿得到的圖。斷網時表情可能還沒載到，先用開場就載好的那張，卡片上不能沒有人 */
async function firstOf(...list: string[]): Promise<HTMLImageElement | null> {
  for (const src of list) {
    const img = await Promise.race([load(src), new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
    if (img) return img;
  }
  return null;
}

/** 字型最多等 3 秒，等不到就先用手機內建的字 */
export async function fontReady(text: string): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const probe = `40px "${FONT_NAME}"`;
  const got = document.fonts.load(probe, text).then((f) => f.length > 0 && document.fonts.check(probe, text), () => false);
  return Promise.race([got, new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
}

/** 排版量測，給測試檢查有沒有超出去 */
export type CardReport = { titleSize: number; lines: number; lineSize: number; art: number; font: boolean; smallest: number };

export async function drawCard(s: Shared): Promise<{ canvas: HTMLCanvasElement; report: CardReport }> {
  const { title, how } = ENDINGS[endingOf(s)];
  const scene = sceneOf(s);
  const site = GAME_URL.replace("https://", "");
  const [font, ama, cat, dish] = await Promise.all([
    fontReady(title + how + scene.line + statsLine(s) + GAME_TITLE + site),
    firstOf(amaSrc(scene.ama), amaSrc("pray")),
    firstOf(catSrc(scene.cat), catSrc("still")),
    scene.dish ? firstOf(dishSrc(scene.dish)) : null,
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
  // 粉圓體只有一種粗細，大字用同色描邊加粗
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

  // 牆、門板、桌子
  const table = 1076;
  c.fillStyle = "#5FB3A3";
  c.fillRect(0, 0, CARD_W, CARD_H);
  c.fillStyle = "#4FA292";
  for (const x of [120, 560]) {
    roundRect(c, x, 470, 400, 700, 14);
    c.fill();
  }
  c.fillStyle = "#C5342A";
  c.fillRect(0, table, CARD_W, CARD_H - table);
  c.fillStyle = "#EDB04A";
  c.fillRect(0, table, CARD_W, 20);
  for (let x = 0; x < CARD_W; x += 72) {
    c.beginPath();
    c.arc(x + 36, table + 20, 36, 0, Math.PI);
    c.fill();
  }

  // 稱號
  let titleSize = 158;
  setFont(titleSize);
  titleSize = Math.min(titleSize, Math.floor((titleSize * 968) / c.measureText(title).width));
  setFont(titleSize);
  text(title, 54, 66 + titleSize * 0.86, "#FFF6DF", titleSize * 0.034);
  setFont(45);
  text(how, 58, 66 + titleSize * 0.86 + 74, "#FFF6DF", 1.3);

  // 阿嬤說的話
  const bubbleY = 312;
  let lineSize = 62;
  let lines: string[] = [];
  for (; lineSize > 40; lineSize -= 2) {
    setFont(lineSize);
    lines = wrap(scene.line, 868, (t) => c.measureText(t).width);
    if (lines.length <= 2) break;
  }
  const bubbleH = lines.length * lineSize * 1.34 + 52;
  const bubbleW = Math.max(...lines.map((l) => c.measureText(l).width)) + 88;
  c.fillStyle = "#FFFFFF";
  roundRect(c, 52, bubbleY, bubbleW, bubbleH, 44);
  c.fill();
  c.beginPath();
  c.moveTo(330, bubbleY + bubbleH - 4);
  c.lineTo(402, bubbleY + bubbleH - 4);
  c.lineTo(370, bubbleY + bubbleH + 36);
  c.closePath();
  c.fill();
  lines.forEach((l, i) => text(l, 96, bubbleY + 26 + lineSize * (1.02 + i * 1.34), INK, 2));

  // 阿嬤，眼睛看著那隻手
  let art = 0;
  // 話有兩行的時候，阿嬤縮一點，頭不要頂到字
  const amaH = Math.min(600, table + 8 - (bubbleY + bubbleH + 16));
  if (ama) {
    const w = (ama.naturalWidth * amaH) / ama.naturalHeight;
    const [x, y] = [370 - w / 2, table - amaH + 8];
    c.save();
    c.beginPath();
    c.rect(0, 0, CARD_W, table);
    c.clip();
    c.drawImage(ama, x, y, w, amaH);
    if (scene.ama === "look") {
      c.fillStyle = INK;
      for (const ex of EYES.x) {
        c.beginPath();
        c.arc(x + (ex + 0.016) * w, y + (EYES.y + 0.014) * amaH, w * 0.0135, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
    art += 1;
  }
  // 貓和牠手上的東西
  if (cat) {
    const h = scene.cat === "lucky" ? 590 : 540;
    const w = (cat.naturalWidth * h) / cat.naturalHeight;
    const [x, y] = [790 - w / 2, 1366 - h];
    if (dish) {
      const k = Math.min(250 / dish.naturalWidth, 230 / dish.naturalHeight);
      const [dw, dh] = [dish.naturalWidth * k, dish.naturalHeight * k];
      c.drawImage(dish, x + w * 0.1 - dw / 2, y + h * 0.262 - dh, dw, dh);
      art += 1;
    }
    c.drawImage(cat, x, y, w, h);
    art += 1;
  }

  // 三個數字放在桌布上
  const rows: [string, number, string][] = [["偷吃", s.bites, "口"], ["裝招財貓", s.lucky, "次"], ["被抓", s.caught, "次"]];
  let y = 1194;
  for (const [a, n, b] of rows) {
    setFont(44);
    text(a, 58, y, "#FFE9C2", 1.2);
    let x = 58 + c.measureText(a).width + 18;
    setFont(66);
    text(String(n), x, y + 4, "#FFFFFF", 2.6);
    x += c.measureText(String(n)).width + 14;
    setFont(44);
    text(b, x, y, "#FFE9C2", 1.2);
    y += 71;
  }

  // 最下面：遊戲名稱和網址
  c.fillStyle = "#8E1F17";
  c.fillRect(0, 1366, CARD_W, CARD_H - 1366);
  setFont(40);
  text(GAME_TITLE, 54, 1416, "#FFF3DE", 1.4);
  c.textAlign = "right";
  setFont(38);
  text(site, CARD_W - 54, 1416, "#FFF3DE", 0.8);
  c.textAlign = "left";
  return { canvas, report: { titleSize, lines: lines.length, lineSize, art, font, smallest } };
}

export function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no blob"))), "image/png"));
}
