// 結果卡：在玩家的瀏覽器裡用 canvas 畫成 1080×1440 的 PNG。
// 圖全部在自己手機上做，不上傳，斷網也畫得出來。
import { CAT_SIZE, catSrc, load, shapeSrc } from "./art";
import { GAME_TITLE, GAME_URL, ISLANDS, judge, wetOf, type Drawing } from "./game";
import { FLIPPED, SHAPES, wetLine } from "./lines";
import { COLOR, camFor, hits, islandBox, labelBox, layLabels, nearBox, paintInset, paintLabels, paintMap, paintSea, placed, softPath, type Rect } from "./scene";
import { along, boxOf } from "./shape";

export const CARD_W = 1080;
export const CARD_H = 1440;
/** 頁面和卡片共用的字型，@font-face 在 font.css */
export const FONT_NAME = "Huninn Taiwan";
export const FONT = `"${FONT_NAME}", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;

/** 金門和馬祖的位置在標題那一帶，另外框起來放在右下角。畫得很寬擋到的話，換別的位置 */
const FAR_AWAY = [1, 2];
const INSETS: readonly (readonly Rect[])[] = [
  [{ x: 862, y: 946, w: 178, h: 102 }, { x: 862, y: 1062, w: 178, h: 102 }],
  [{ x: 40, y: 722, w: 178, h: 102 }, { x: 40, y: 836, w: 178, h: 102 }],
  // 躺著的台灣左右兩邊都會碰到，往下縮到它的下面
  [{ x: 862, y: 1040, w: 178, h: 92 }, { x: 862, y: 1144, w: 178, h: 92 }],
];
/** 像的那個東西。躺著的台灣左上角會碰到，就往下放 */
const THINGS: readonly Rect[] = [{ x: 45, y: 475, w: 210, h: 230 }, { x: 45, y: 806, w: 210, h: 230 }, { x: 40, y: 866, w: 170, h: 172 }];
/** 貓 */
const CAT: Rect = { x: 26, y: 1050, w: 300, h: (300 * CAT_SIZE.h) / CAT_SIZE.w };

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

/** 字型最多等 3 秒，等不到就先用手機內建的字 */
export async function fontReady(text: string): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const probe = `40px "${FONT_NAME}"`;
  const got = document.fonts.load(probe, text).then((f) => f.length > 0 && document.fonts.check(probe, text), () => false);
  return Promise.race([got, new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
}

/** 排版量測，給測試檢查有沒有超出去 */
export type CardReport = { titleSize: number; lines: number; wetLines: number; wetSize: number; labels: number; covered: string[]; hit: string[]; art: number; font: boolean; smallest: number; box: { x0: number; y0: number; x1: number; y1: number } };

export async function drawCard(d: Drawing): Promise<{ canvas: HTMLCanvasElement; report: CardReport }> {
  const r = judge(d);
  const { name, line } = SHAPES[r.shape];
  const quip = r.flip && r.shape === "flip" ? FLIPPED[r.flip] : line;
  const site = GAME_URL.replace("https://", "");
  const wet = wetOf(r);
  const small = "我憑記憶畫的台灣";
  const wetText = wetLine(wet);
  const [font, cat, thing] = await Promise.all([
    fontReady(small + name + quip + wetText + GAME_TITLE + site + "0123456789.分" + r.counties.map((c) => c.n).join("")),
    load(catSrc(r.score >= 65 ? "proud" : r.score >= 40 ? "float" : "shock")),
    load(shapeSrc(r.shape)),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("no canvas");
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

  paintSea(c, CARD_W, CARD_H, 0, 2.5);

  // 貓說的話先量好，地圖才知道下面要留多少
  setFont(44);
  const lines = wrap(quip, 620, (t) => c.measureText(t).width);
  const [bw, bh] = [Math.max(...lines.map((l) => c.measureText(l).width)) + 72, lines.length * 58 + 34];
  const bubble: Rect = { x: 356, y: 1338 - bh, w: bw, h: bh };

  // 地圖
  const mine = placed(d.ring, r);
  const area = { x: 170, y: 400, w: 870, h: bubble.y - 12 - 400 };
  const size = 40;
  // 太多名字會糊成一片，最多放八個，剩下的寫在下面那句
  const which = r.counties.flatMap((v, i) => (v.dry < 0.5 ? [i] : [])).sort((a, b) => r.counties[a].dry - r.counties[b].dry).slice(0, 8);
  const near = ISLANDS.map((_, i) => i).filter((i) => !FAR_AWAY.includes(i));
  const edge = along(mine, 300);
  /** 旁邊的圖放 spot、離島框放 insets，排一次看看有沒有互相擋到。right 是島最多畫到哪裡 */
  const arrange = (spot: Rect, insets: readonly Rect[], right = area.x + area.w) => {
    const cam = camFor(nearBox(mine), { ...area, w: right - area.x });
    const shore = (pad: number) => edge.flatMap((v, i): Rect[] => (i % 2 ? [] : [{ x: v * cam.k + cam.x - pad, y: edge[i + 1] * cam.k + cam.y - pad, w: pad * 2, h: pad * 2 }]));
    const reach = (r: Rect, pad = 24) => shore(pad).some((v) => hits(v, r));
    const keep: Rect[] = [spot, CAT, bubble, ...insets, ...near.map((i) => islandBox(i, cam, 8))];
    const labels = layLabels(which, cam, mine, size, { x: 30, y: 420, w: 1020, h: bubble.y - 430 }, keep);
    // 名字蓋到東西、島碰到東西，都記下來，給測試看
    const under = [...keep, ...shore(1)];
    const covered = labels.filter((l) => under.some((k) => hits(labelBox(l, size), k))).map((l) => r.counties[l.i].n);
    const hit = Object.entries({ insets, thing: [spot], cat: [CAT], bubble: [bubble] }).flatMap(([n, list]) => (list.some((v) => reach(v, n === "insets" ? 24 : 10)) ? [n] : []));
    // 旁邊的圖、離島框和貓都不能蓋住真的離島
    if (near.some((i) => [spot, CAT, bubble, ...insets].some((v) => hits(v, islandBox(i, cam))))) hit.push("islands");
    // 一樣好的時候，用排在前面的那一種
    return { spot, cam, insets, labels, covered, hit, bad: covered.length + hit.length * 3 + (insets.some((r) => hits(r, bubble) || hits(r, spot)) ? 9 : 0) };
  };
  const { spot, cam, insets, labels, covered, hit } = THINGS.flatMap((t) => [...INSETS.map((set) => arrange(t, set)), arrange(t, INSETS[0], INSETS[0][0].x - 36)]).reduce((a, b) => (b.bad < a.bad ? b : a));
  paintMap(c, { cam, mine, minePath: softPath(mine), land: 1, coast: 1, county: () => 1, island: (i) => Number(!FAR_AWAY.includes(i)) }, 2.3);
  FAR_AWAY.forEach((i, n) => paintInset(c, i, insets[n], 38, FONT));
  smallest = Math.min(smallest, 38);
  paintLabels(c, labels, size, FONT, 0, 2.2);
  if (labels.length) smallest = Math.min(smallest, size);

  // 標題
  c.textAlign = "left";
  setFont(46);
  text(small, 54, 92, COLOR.foam, 1.4);
  // 分數靠右，剩下的寬度給稱號
  c.textAlign = "right";
  setFont(58);
  text("分", CARD_W - 54, 240, COLOR.sun, 2);
  const unit = c.measureText("分").width;
  setFont(150);
  text(r.score.toFixed(1), CARD_W - 54 - unit - 14, 244, COLOR.sun, 5);
  const free = CARD_W - 54 - unit - 14 - c.measureText(r.score.toFixed(1)).width - 50 - 36;
  c.textAlign = "left";
  let titleSize = 150;
  setFont(titleSize);
  titleSize = Math.min(titleSize, Math.floor((titleSize * free) / c.measureText(name).width));
  setFont(titleSize);
  text(name, 50, 244, COLOR.foam, titleSize * 0.034);
  // 誰被畫到海裡
  let wetSize = 48;
  for (; wetSize > 40; wetSize -= 2) {
    setFont(wetSize);
    if (c.measureText(wetText).width <= 972) break;
  }
  setFont(wetSize);
  const wetLines = wrap(wetText, 972, (t) => c.measureText(t).width);
  wetLines.forEach((l, i) => text(l, 54, 336 + i * 62, COLOR.foam, 1.4));

  // 像的那個東西、貓
  let art = 0;
  if (thing) {
    const k = Math.min(spot.w / thing.naturalWidth, spot.h / thing.naturalHeight);
    const [w, h] = [thing.naturalWidth * k, thing.naturalHeight * k];
    c.drawImage(thing, spot.x + (spot.w - w) / 2, spot.y + (spot.h - h) / 2, w, h);
    art += 1;
  }
  if (cat) {
    c.drawImage(cat, CAT.x, CAT.y, CAT.w, CAT.h);
    art += 1;
  }

  // 貓說的話
  setFont(44);
  const { x: bx, y: by } = bubble;
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  // 舊手機沒有 roundRect，自己畫圓角
  c.moveTo(bx + 34, by);
  c.arcTo(bx + bw, by, bx + bw, by + bh, 34);
  c.arcTo(bx + bw, by + bh, bx, by + bh, 34);
  c.arcTo(bx, by + bh, bx, by, 34);
  c.arcTo(bx, by, bx + bw, by, 34);
  c.closePath();
  c.fill();
  // 尾巴分開填。跟圓角框放在同一條路徑，兩個重疊的地方會變成一條縫
  c.beginPath();
  c.moveTo(bx + 4, by + bh - 66);
  c.lineTo(bx - 26, by + bh - 40);
  c.lineTo(bx + 4, by + bh - 24);
  c.closePath();
  c.fill();
  lines.forEach((l, i) => text(l, bx + 36, by + 60 + i * 58, COLOR.ink, 1.3));

  // 最下面：遊戲名稱和網址
  c.fillStyle = COLOR.ink;
  c.fillRect(0, 1362, CARD_W, CARD_H - 1362);
  setFont(40);
  text(GAME_TITLE, 54, 1416, COLOR.foam, 1.4);
  c.textAlign = "right";
  setFont(38);
  text(site, CARD_W - 54, 1416, COLOR.foam, 0.8);
  c.textAlign = "left";
  const b = boxOf(mine);
  return {
    canvas,
    report: {
      titleSize, lines: lines.length, wetLines: wetLines.length, wetSize, labels: labels.length, covered, hit, art, font, smallest,
      box: { x0: b.x0 * cam.k + cam.x, y0: b.y0 * cam.k + cam.y, x1: b.x1 * cam.k + cam.x, y1: b.y1 * cam.k + cam.y },
    },
  };
}

export function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no blob"))), "image/png"));
}
