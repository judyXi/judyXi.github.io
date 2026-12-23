// 結果卡：在玩家的瀏覽器裡用 canvas 畫成 1080×1440 的 PNG。
// 圖全部在自己手機上做，不上傳，斷網也畫得出來。
import { load, type ArtName } from "./art";
import { BOX } from "./box";
import { ELEMENTS, type Element_ } from "./dishes";
import { GAME_TITLE, GAME_URL, read, type Boxed } from "./fate";
import { PALACES } from "./lines";
import { CREAM, FONT, FONT_NAME, INK, RED, box, paintBox, pic, say, wide } from "./pen";
import { phrases } from "./Say";

export const CARD_W = 1080;
export const CARD_H = 1440;
const WALL = "#BFE3D3";
const LINE = "#AAD5C2";
/** 五行的顏色，跟菜的顏色同一套 */
export const WU_COLOR: Record<Element_, string> = { 木: "#4E9A4B", 火: "#CF3A27", 土: "#E2A02B", 金: "#FFFFFF", 水: "#3A2E2A" };

/** 圖最多等這麼久，等不到就先把字畫出來 */
const ART_MS = 12_000;

/** 字型最多等 3 秒，等不到就先用手機內建的字 */
async function fontReady(text: string): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const probe = `40px "${FONT_NAME}"`;
  const got = document.fonts.load(probe, text).then((f) => f.length > 0 && document.fonts.check(probe, text), () => false);
  return Promise.race([got, new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
}
/** 照標點斷行，一行放不下才從中間斷 */
export function wrap(c: CanvasRenderingContext2D, text: string, size: number, max: number): string[] {
  const out: string[] = [];
  let now = "";
  for (const p of phrases(text)) {
    if (now && wide(c, now + p, size) > max) {
      out.push(now);
      now = "";
    }
    now += p;
  }
  if (now) out.push(now);
  return out;
}

/** 排版量測，給測試檢查有沒有超出去 */
export type CardReport = { title: number; lines: number; widest: number; right: number; font: boolean; art: number; need: number };

export async function drawCard(b: Boxed): Promise<{ canvas: HTMLCanvasElement; report: CardReport }> {
  const f = read(b);
  const site = GAME_URL.replace("https://", "");
  const quote = `「${f.say}」`;
  const names: ArtName[] = [...new Set<ArtName>([...b.items.map((i) => i.k), "boss-ok"])];
  const words = `我是${f.title}${quote}${f.line}${f.wuTitle}${ELEMENTS.join("")}${Object.values(PALACES).map((p) => p.name).join("")}${GAME_TITLE}${site}0123456789元`;
  const [font, ...got] = await Promise.all([fontReady(words), ...names.map((n) => Promise.race([load(n), new Promise<null>((r) => setTimeout(() => r(null), ART_MS))]))]);

  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no canvas");
  // 自助餐的磁磚牆
  c.fillStyle = WALL;
  c.fillRect(0, 0, CARD_W, CARD_H);
  c.fillStyle = LINE;
  for (let x = 0; x <= CARD_W; x += 90) c.fillRect(x - 2, 0, 4, 560);
  for (let y = 0; y <= 560; y += 90) c.fillRect(0, y - 2, CARD_W, 4);
  // 桌面
  c.fillStyle = "#F1E7D2";
  c.fillRect(0, 560, CARD_W, CARD_H - 560);
  c.fillStyle = "#C9D3D6";
  c.fillRect(0, 548, CARD_W, 18);

  // 標題：你是什麼坐命
  say(c, "我是", 60, 84, 60, INK, { align: "left" });
  let size = 176;
  while (wide(c, f.title, size) > 950) size -= 2;
  say(c, f.title, 56, 214, size, RED, { align: "left", edge: CREAM, ew: 30, bold: size * 0.045 });
  const right = 56 + wide(c, f.title, size);

  // 阿姨站在便當後面
  // 名字長的時候站低一點，帽子才不會被字蓋住
  pic(c, "boss-ok", 872, right > 760 ? 662 : 626, 270, { ay: 1 });
  // 口頭禪
  let qs = 58;
  while (wide(c, f.say, qs) > 560) qs -= 2;
  const qw = wide(c, f.say, qs) + 90;
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.moveTo(56 + qw - 40, 392);
  c.lineTo(56 + qw + 54, 420);
  c.lineTo(56 + qw - 40, 440);
  c.fill();
  box(c, 56, 350, qw, 116, "#FFFFFF", 58);
  say(c, f.say, 56 + qw / 2, 410, qs, INK);

  // 你包的那一盒
  const k = 960 / BOX.w;
  c.save();
  c.translate(60, 506);
  c.scale(k, k);
  paintBox(c, b.rice, b.items, { names: true });
  c.restore();

  // 命
  const lines = wrap(c, f.line, 47, 930);
  const top = 506 + BOX.h * k + 26;
  const gap = 64;
  let widest = 0;
  lines.forEach((t, i) => {
    widest = Math.max(widest, wide(c, t, 47));
    say(c, t, CARD_W / 2, top + 34 + gap * i + (lines.length < 3 ? 14 : 0), 47, INK, { bold: 1.2 });
  });

  // 五行、價錢、網址
  c.fillStyle = INK;
  c.fillRect(0, 1356, CARD_W, 84);
  let x = 60;
  ELEMENTS.forEach((e) => {
    const on = f.wu[e] > 0;
    c.globalAlpha = on ? 1 : 0.34;
    c.beginPath();
    c.arc(x + 23, 1398, 23, 0, Math.PI * 2);
    c.fillStyle = on ? (e === "水" ? "#6E5A52" : WU_COLOR[e]) : "#6E5A52";
    c.fill();
    say(c, e, x + 23, 1400, 29, on && (e === "金" || e === "土") ? INK : "#FFFFFF");
    c.globalAlpha = 1;
    x += 56;
  });
  say(c, f.wuTitle, x + 14, 1400, Math.min(38, (232 / Math.max(1, wide(c, f.wuTitle, 38))) * 38), CREAM, { align: "left" });
  say(c, site, CARD_W - 56, 1400, 34, CREAM, { align: "right", bold: 0.6 });

  // 蓋子上的價錢
  const p = `${f.price} 元`;
  const pw = wide(c, p, 52) + 56;
  c.save();
  c.translate(CARD_W - 60 - pw / 2, 506 + BOX.h * k - 8);
  c.rotate(-0.07);
  box(c, -pw / 2, -44, pw, 88, "#FFD15C", 22);
  say(c, p, 0, 3, 52, INK);
  c.restore();
  c.font = `40px ${FONT}`;
  return { canvas, report: { title: size, lines: lines.length, widest, right, font, art: got.filter(Boolean).length, need: names.length } };
}

export function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no blob"))), "image/png"));
}
