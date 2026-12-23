// 結果卡：在玩家的瀏覽器裡用 canvas 畫成 1080×1440 的 PNG。
// 圖全部在自己手機上做，不上傳，斷網也畫得出來。
import { USES, art, load, type ArtName } from "./art";
import { GAME_TITLE, GAME_URL, tierOf, type Shared } from "./game";
import type { LevelId } from "./levels";
import { LINES } from "./lines";
import { CREAM, FONT, FONT_NAME, INK, bubble, pic, say, wide, type Pen } from "./pen";
import { posed } from "./pose";
import { paint } from "./scenes";

export const CARD_W = 1080;
export const CARD_H = 1440;
const SUN = "#FFC93C";
const RED = "#D8402B";
/** 中間那一格畫面 */
const PANEL = { x: 40, y: 452, w: 1000, h: 886, r: 52 } as const;

/** 每一關放大幾倍、哪個高度放正中間。上面有標題、下面有一句話，重點要落在中間 */
const VIEW: Record<LevelId, readonly [k: number, y: number]> = {
  straw: [1.72, 262], truck: [1.86, 206], hong: [1.58, 208], rain: [1.34, 254], dont: [1.95, 176], lift: [1.8, 230], cup: [1.4, 214], moz: [1.9, 206],
  nail: [1.7, 238], herb: [1.62, 262], tile: [1.66, 236], bill: [1.62, 210], noodle: [1.4, 204], typhoon: [1.42, 252], drip: [1.5, 262], find: [1.5, 232],
};

/** 圖最多等這麼久，等不到就先把字畫出來 */
const ART_MS = 12_000;

/** 字型最多等 3 秒，等不到就先用手機內建的字 */
export async function fontReady(text: string): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const probe = `40px "${FONT_NAME}"`;
  const got = document.fonts.load(probe, text).then((f) => f.length > 0 && document.fonts.check(probe, text), () => false);
  return Promise.race([got, new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
}

function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** 排版量測，給測試檢查有沒有超出去 */
export type CardReport = { right: number; foe: number; why: number; stamp: number; font: boolean; art: number };

export async function drawCard(s: Shared): Promise<{ canvas: HTMLCanvasElement; report: CardReport }> {
  const f = s.fails[s.fails.length - 1];
  const { foe, why } = LINES[f.id];
  const tier = tierOf(s.n);
  const site = GAME_URL.replace("https://", "");
  const lead = "我在台灣撐了";
  const beat = `最後敗給${foe}`;
  const quote = why[f.why];
  const names: ArtName[] = [...USES[f.id], s.n >= 9 ? "cat-yay" : "cat-flat"];
  const [font, ...got] = await Promise.all([fontReady(lead + beat + quote + tier.name + GAME_TITLE + site + "0123456789關"), ...names.map((n) => Promise.race([load(n), new Promise<null>((r) => setTimeout(() => r(null), ART_MS))]))]);

  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no canvas");
  const page: Pen = { c, v: { x0: 0, y0: 0, x1: CARD_W, y1: CARD_H }, art, clock: 0.6 };
  c.fillStyle = SUN;
  c.fillRect(0, 0, CARD_W, CARD_H);
  // 從中間往外衝的線
  c.save();
  c.translate(360, 300);
  c.fillStyle = "#FFD35F";
  for (let i = 0; i < 18; i++) {
    c.rotate((Math.PI * 2) / 18);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(1500, -120);
    c.lineTo(1500, 120);
    c.fill();
  }
  c.restore();

  // 上面：撐過幾關
  say(page, lead, 60, 88, 54, INK, { align: "left" });
  const digits = String(s.n);
  const size = digits.length > 2 ? 230 : 290;
  say(page, digits, 48, 272, size, RED, { align: "left", edge: CREAM, ew: 34, bold: size * 0.05 });
  const after = 48 + wide(page, digits, size) + 30;
  say(page, "關", after, 324, 110, INK, { align: "left" });
  const right = after + wide(page, "關", 110);

  // 中間：敗在哪裡，就停在那一格
  c.save();
  rounded(c, PANEL.x, PANEL.y, PANEL.w, PANEL.h, PANEL.r);
  c.clip();
  const [k, mid] = VIEW[f.id];
  const [ox, oy] = [PANEL.x + PANEL.w / 2 - 180 * k, PANEL.y + PANEL.h / 2 - 4 - mid * k];
  c.translate(ox, oy);
  c.scale(k, k);
  const v = { x0: (PANEL.x - ox) / k, y0: (PANEL.y - oy) / k, x1: (PANEL.x + PANEL.w - ox) / k, y1: (PANEL.y + PANEL.h - oy) / k };
  paint({ c, v, art, clock: 0.62 }, f.id, posed(f.id, f.why));
  c.restore();
  rounded(c, PANEL.x, PANEL.y, PANEL.w, PANEL.h, PANEL.r);
  c.strokeStyle = INK;
  c.lineWidth = 12;
  c.stroke();

  // 貓站在框上
  if (s.n >= 9) pic(page, "cat-yay", 888, PANEL.y + 13, 212, { ay: 1 });
  else if (art("cat-flat")) pic(page, "cat-flat", 830, PANEL.y + 18, 380, { ay: 1 });
  // 斷網沒抓到，先用開頭就有的那張，卡片上不能沒有貓
  else pic(page, "cat-oops", 888, PANEL.y + 13, 212, { ay: 1 });
  // 稱號蓋章
  let stamp = 88;
  while (wide(page, tier.name, stamp) > 380) stamp -= 2;
  const sw = wide(page, tier.name, stamp) + 64;
  c.save();
  c.translate(s.n >= 9 ? Math.min(CARD_W - 50 - sw / 2, Math.max(right - 60 + sw / 2, 640)) : CARD_W - 60 - sw / 2, s.n >= 9 ? 92 : 112);
  c.rotate(-0.06);
  rounded(c, -sw / 2, -66, sw, 132, 26);
  c.fillStyle = INK;
  c.fill();
  say(page, tier.name, 0, 4, stamp, SUN);
  c.restore();

  // 敗給誰
  let foeSize = 78;
  while (wide(page, beat, foeSize) > 860) foeSize -= 2;
  const fw = wide(page, beat, foeSize) + 90;
  c.save();
  c.translate(CARD_W / 2, PANEL.y + 70);
  c.rotate(-0.018);
  rounded(c, -fw / 2, -66, fw, 132, 40);
  c.fillStyle = CREAM;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 10;
  c.stroke();
  say(page, beat, 0, 4, foeSize, RED);
  c.restore();
  let whySize = 52;
  while (wide(page, quote, whySize) > 830) whySize -= 2;
  bubble(page, quote, CARD_W / 2, PANEL.y + PANEL.h - 74, whySize);

  // 最下面：遊戲名稱和網址
  say(page, GAME_TITLE, 60, 1392, 48, INK, { align: "left" });
  say(page, site, CARD_W - 60, 1394, 40, INK, { align: "right", bold: 0.6 });
  c.font = `40px ${FONT}`;
  return { canvas, report: { right, foe: foeSize, why: whySize, stamp, font, art: got.filter(Boolean).length } };
}

export function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no blob"))), "image/png"));
}
