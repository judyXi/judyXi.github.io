// 畫便當盒，夾菜的畫面和結果卡用同一套，包出來是什麼樣子，卡片上就是什麼樣子。
import { art, type ArtName } from "./art";
import { BOX, CELLS, RECTS, spot, type Cell, type Item } from "./box";
import type { RiceId } from "./dishes";
import { PALACES } from "./lines";

/** 頁面和卡片共用的字型，@font-face 在 font.css */
export const FONT_NAME = "Huninn Bento";
export const FONT = `"${FONT_NAME}", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
export const INK = "#33251D";
export const CREAM = "#FFF7E6";
export const RED = "#CF3A27";

type C = CanvasRenderingContext2D;
/** 固定的假亂數：同一個號碼永遠一樣 */
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
/** 圓角方塊。舊手機沒有 roundRect，自己畫 */
export function box(c: C, x: number, y: number, w: number, h: number, fill: string, r = 0) {
  if (w <= 0 || h <= 0) return;
  const q = Math.min(r, w / 2, h / 2);
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x + q, y);
  c.arcTo(x + w, y, x + w, y + h, q);
  c.arcTo(x + w, y + h, x, y + h, q);
  c.arcTo(x, y + h, x, y, q);
  c.arcTo(x, y, x + w, y, q);
  c.closePath();
  c.fill();
}
type Pose = { r?: number; sx?: number; sy?: number; ax?: number; ay?: number };
/** 貼一張圖。(x, y) 對到圖上 ax、ay 那一點，寬 w */
export function pic(c: C, name: ArtName, x: number, y: number, w: number, { r = 0, sx = 1, sy = 1, ax = 0.5, ay = 0.5 }: Pose = {}) {
  const im = art(name);
  if (!im) return;
  const h = (w * im.naturalHeight) / im.naturalWidth;
  c.save();
  c.translate(x, y);
  if (r) c.rotate(r);
  if (sx !== 1 || sy !== 1) c.scale(sx, sy);
  c.drawImage(im, -w * ax, -h * ay, w, h);
  c.restore();
}
type Letter = { align?: CanvasTextAlign; edge?: string; ew?: number; bold?: number };
/** 粉圓體只有一種粗細，大字用同色描邊加粗；edge 是外面那圈 */
export function say(c: C, text: string, x: number, y: number, size: number, fill: string, o: Letter = {}) {
  c.font = `${size}px ${FONT}`;
  c.textAlign = o.align ?? "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  if (o.edge) {
    c.strokeStyle = o.edge;
    c.lineWidth = o.ew ?? size * 0.24;
    c.strokeText(text, x, y);
  }
  c.fillStyle = fill;
  c.fillText(text, x, y);
  c.strokeStyle = fill;
  c.lineWidth = o.bold ?? size * 0.035;
  c.strokeText(text, x, y);
}
export function wide(c: C, text: string, size: number) {
  c.font = `${size}px ${FONT}`;
  return c.measureText(text).width;
}

// ── 飯 ───────────────────────────────────────────────
const RICE_SCALE = 3;
const RICE_LOOK: Record<RiceId, { bed: string; grain: string[] }> = {
  white: { bed: "#EFE7D6", grain: ["#FFFFFF", "#FFFDF6", "#F8F1E3"] },
  purple: { bed: "#6A4763", grain: ["#8C6284", "#7B5273", "#B795AE", "#EFE3EA"] },
  sweet: { bed: "#EFE7D6", grain: ["#FFFFFF", "#FFFDF6", "#F8F1E3"] },
};
const beds = new Map<RiceId, HTMLCanvasElement>();
/** 一粒一粒的飯，畫一次就留著用 */
function bedOf(rice: RiceId): HTMLCanvasElement {
  const old = beds.get(rice);
  if (old) return old;
  const { w, h } = RECTS.ming;
  const cv = document.createElement("canvas");
  cv.width = w * RICE_SCALE;
  cv.height = h * RICE_SCALE;
  const c = cv.getContext("2d");
  if (c) {
    c.scale(RICE_SCALE, RICE_SCALE);
    const { bed, grain } = RICE_LOOK[rice];
    box(c, 0, 0, w, h, bed, 15);
    c.save();
    c.clip();
    const cols = 34;
    for (let i = 0; i < cols * 13; i++) {
      c.save();
      c.translate(((i % cols) + 0.5 + (hash(i) - 0.5) * 1.1) * (w / cols), (Math.floor(i / cols) + 0.5 + (hash(i + 900) - 0.5) * 1.1) * (h / 13));
      c.rotate(hash(i + 300) * Math.PI);
      box(c, -5.2, -2.3, 10.4, 4.6, grain[Math.floor(hash(i + 600) * grain.length)], 2.3);
      c.restore();
    }
    if (rice === "sweet") {
      for (let i = 0; i < 15; i++) {
        c.save();
        c.translate(16 + ((i * 0.618) % 1) * (w - 32), 14 + hash(i + 40) * (h - 28));
        c.rotate(hash(i + 70) * 1.4);
        const s = 13 + hash(i + 20) * 6;
        box(c, -s / 2, -s / 2 + 1.6, s, s, "#D9822B", 4);
        box(c, -s / 2, -s / 2, s, s - 1.4, "#F6A63C", 4);
        c.restore();
      }
    }
    c.restore();
  }
  beds.set(rice, cv);
  return cv;
}

// ── 便當盒 ────────────────────────────────────────────
type Look = {
  /** 每一樣菜放下去多久了（毫秒），剛放的會壓一下 */
  age?: (i: number) => number;
  hot?: Cell | null;
  /** 結果卡要寫宮名，夾菜的畫面用網頁的字 */
  names?: boolean;
};
const LAND_MS = 260;
/** 座標是便當盒自己的 360×240，外面要先移好、放大好 */
export function paintBox(c: C, rice: RiceId, items: readonly Item[], { age, hot = null, names = false }: Look = {}) {
  box(c, 0, 5, BOX.w, BOX.h, "#A8733C", 28);
  box(c, 0, 0, BOX.w, BOX.h, "#DDAA6B", 28);
  box(c, 4.5, 4.5, BOX.w - 9, BOX.h - 9, "#EBC48D", 24);
  for (const cell of CELLS) {
    const r = RECTS[cell];
    box(c, r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3, hot === cell ? "#CF3A27" : "#C08C50", 16.5);
    if (cell === "ming") c.drawImage(bedOf(rice), r.x, r.y, r.w, r.h);
    else box(c, r.x, r.y + 2, r.w, r.h - 2, "#FFF3DA", 15);
  }
  const order = items.map((item, i) => ({ item, i }));
  // 滷汁墊在菜下面，才像淋上去以後再擺
  for (const { item, i } of [...order.filter((o) => o.item.k === "sauce"), ...order.filter((o) => o.item.k !== "sauce")]) {
    const { x, y, w } = spot(item);
    const k = Math.min(1, (age?.(i) ?? LAND_MS) / LAND_MS);
    const squash = Math.sin(k * Math.PI) * 0.16 * (1 - k * 0.4);
    const seed = i * 7 + item.x + item.y;
    const flip = item.k !== "sauce" && hash(seed) > 0.5 ? -1 : 1;
    c.save();
    if (item.k === "sauce") {
      const r = RECTS[item.cell];
      c.beginPath();
      c.rect(r.x, r.y, r.w, r.h);
      c.clip();
      c.globalAlpha = 0.86;
    }
    pic(c, item.k, x, y + squash * w * 0.2, w * (item.k === "sauce" ? 0.5 + 0.5 * k : 1), { r: (hash(seed + 5) - 0.5) * 0.44, sx: flip * (1 + squash), sy: 1 - squash });
    c.restore();
  }
  if (!names) return;
  for (const cell of CELLS) {
    const r = RECTS[cell];
    const text = PALACES[cell].name;
    const w = wide(c, text, 13) + 13;
    const x = cell === "ming" ? r.x + 7 : r.x + (r.w - w) / 2;
    box(c, x, r.y + r.h - 24, w, 20, INK, 10);
    say(c, text, x + w / 2, r.y + r.h - 13.6, 13, CREAM);
  }
}
