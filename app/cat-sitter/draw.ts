// 把交接單畫成圖：手機圖、A4、曬個性三種。全部在自己的裝置上畫，斷網也畫得出來。
// 每一種都先空跑一次量高度，再真的畫，所以字再多也不會疊在一起或跑出去。
import { ICONS, LINE, type IconId } from "./icons";
import { catName, sayTime, sayWho, type BragData, type CardData, type Crop, type Meal, type Person, type Warn } from "./sheet";
import { SIGN_NAME, SIGN_TEXT } from "./sign";
import { fitText, wrap, wrapPhrase } from "./text";

// 飼主打的字一律用裝置本來就有的字型。寫成 Noto Sans TC 的話，瀏覽器會去 Google 下載字型，等於透露打了哪些字。
export const USER_FONT = '"PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", system-ui, sans-serif';
export const SIGN_FONT = `"${SIGN_NAME}", ${USER_FONT}`;

export const C = {
  paper: "#FFF7E8", ink: "#3B2219", soft: "#7A5140", soft2: "#6A3F1C", green: "#3F6E4C", leaf: "#DCE8D3", deep: "#2B5138",
  apricot: "#F9CFA9", peach: "#FDEBD8", yellow: "#F8BC3C", white: "#FFFFFF",
} as const;

export type Art = { img: CanvasImageSource; w: number; h: number; /** 沒照片，用的是插圖 */ drawn: boolean };
type Ctx = CanvasRenderingContext2D;
type Look = { px: number; color: string; sign?: boolean; weight?: number; lh?: number; align?: "center" | "right" };

export const PHONE_W = 1080;
export const A4_W = 1240;
export const A4_H = 1754;
export const BRAG_W = 1080;
export const BRAG_H = 1350;

/** 裁切框在原圖上的位置。不管怎麼拖，框都不會跑出照片外 */
export function cropBox(crop: Crop, w: number, h: number) {
  const side = Math.min(w, h) / Math.max(1, crop.zoom);
  const at = (p: number, len: number) => Math.min(len - side, Math.max(0, p * len - side / 2));
  return { sx: at(crop.x, w), sy: at(crop.y, h), side };
}

// ─── 畫筆 ─────────────────────────────────────────────
class Pen {
  constructor(readonly c: Ctx, readonly dry: boolean) {
    c.textBaseline = "alphabetic";
    c.lineJoin = "round";
    c.lineCap = "round";
  }
  font(px: number, sign = false, weight = sign ? 800 : 700) {
    this.c.font = `${weight} ${px}px ${sign ? SIGN_FONT : USER_FONT}`;
  }
  width(px: number, sign = false, weight?: number) {
    this.font(px, sign, weight);
    return (s: string) => this.c.measureText(s).width;
  }
  /** 畫一段字，回傳用掉的高度 */
  para(text: string, x: number, y: number, w: number, o: Look & { /** 短句：斷在標點後面 */ phrase?: boolean }): number {
    const m = this.width(o.px, o.sign, o.weight);
    return this.lines((o.phrase ? wrapPhrase : wrap)(text, w, m), x, y, w, o);
  }
  lines(lines: string[], x: number, y: number, w: number, o: Look): number {
    const box = o.px * (o.lh ?? 1.42);
    if (!this.dry) {
      this.font(o.px, o.sign, o.weight);
      this.c.fillStyle = o.color;
      this.c.textAlign = o.align ?? "left";
      const ax = o.align === "center" ? x + w / 2 : o.align === "right" ? x + w : x;
      lines.forEach((l, i) => this.c.fillText(l, ax, y + i * box + (box - o.px) / 2 + o.px * 0.87));
      this.c.textAlign = "left";
    }
    return lines.length * box;
  }
  box(x: number, y: number, w: number, h: number, r: number, fill?: string, line?: string, lw = 0) {
    if (this.dry) return;
    const c = this.c;
    path(c, x, y, w, h, r);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (line) {
      c.strokeStyle = line;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  icon(id: IconId, x: number, y: number, size: number, ink: string, paper: string) {
    if (this.dry) return;
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.scale(size / 100, size / 100);
    c.lineWidth = LINE;
    for (const [kind, d] of ICONS[id]) {
      const p = new Path2D(d);
      if (kind === "f") {
        c.fillStyle = ink;
        c.fill(p);
      } else {
        c.strokeStyle = kind === "s" ? ink : paper;
        c.stroke(p);
      }
    }
    c.restore();
  }
  /** 斜的警示條紋 */
  stripes(x: number, y: number, w: number, h: number, a: string, b: string, step = 44) {
    if (this.dry) return;
    const c = this.c;
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.fillStyle = a;
    c.fillRect(x, y, w, h);
    c.fillStyle = b;
    for (let i = -h; i < w + h; i += step * 2) {
      c.beginPath();
      c.moveTo(x + i, y + h);
      c.lineTo(x + i + h, y);
      c.lineTo(x + i + h + step, y);
      c.lineTo(x + i + step, y + h);
      c.fill();
    }
    c.restore();
  }
  photo(art: Art, crop: Crop, x: number, y: number, size: number, r: number, line: string, lw: number) {
    if (this.dry) return;
    const c = this.c;
    c.save();
    path(c, x, y, size, size, r);
    c.clip();
    const { sx, sy, side } = cropBox(art.drawn ? { x: 0.5, y: 0.5, zoom: 1 } : crop, art.w, art.h);
    c.imageSmoothingQuality = "high";
    c.drawImage(art.img, sx, sy, side, side, x, y, size, size);
    c.restore();
    path(c, x, y, size, size, r);
    c.strokeStyle = line;
    c.lineWidth = lw;
    c.stroke();
  }
  /** 菱形的危險標示，中間是這條警告的圖案 */
  diamond(id: IconId, cx: number, cy: number, half: number, fill: string) {
    if (this.dry) return;
    const c = this.c;
    c.save();
    c.translate(cx, cy);
    c.rotate(Math.PI / 4);
    const s = half * Math.SQRT2;
    path(c, -s / 2, -s / 2, s, s, s * 0.12);
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = C.ink;
    c.lineWidth = half * 0.12;
    c.stroke();
    c.restore();
    this.icon(id, cx - half * 0.46, cy - half * 0.46, half * 0.92, C.ink, fill);
  }
  /** 膠囊小標，回傳寬度 */
  pill(text: string, x: number, y: number, px: number, fill: string, color: string, sign = true): number {
    const w = this.width(px, sign)(text) + px * 1.3;
    this.box(x, y, w, px * 1.62, px * 0.81, fill);
    this.lines([text], x + px * 0.65, y + px * 0.1, w, { px, color, sign });
    return w;
  }
}

function path(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

const nameOf = (d: { name: string }) => catName(d) || "這隻貓";
export const twinText = (t: { no: number; of: number }) => `同名的有 ${t.of} 隻，這是第 ${t.no} 隻`;

// ─── 手機圖：寬 1080，內容多就往下長 ────────────────────────
const PAD = 56;
const IN = PHONE_W - PAD * 2;

function heading(p: Pen, icon: IconId, text: string, x: number, y: number, px: number, ink: string, paper: string): number {
  p.icon(icon, x, y + px * 0.16, px * 1.1, ink, paper);
  p.lines([text], x + px * 1.42, y, 9999, { px, color: ink, sign: true });
  return px * 1.42;
}

function warnRows(p: Pen, warns: readonly Warn[], x: number, y: number, w: number, s: number, diamond: string): number {
  const top = y;
  const half = 62 * s;
  const tx = x + half * 2 + 26 * s;
  const tw = w - half * 2 - 26 * s;
  warns.forEach((k, i) => {
    if (i) y += 30 * s;
    const draw = (oy: number) => {
      let ty = oy;
      if (k.text) ty += p.para(k.text, tx, ty, tw, { px: 46 * s, color: C.ink, lh: 1.36, phrase: true });
      if (k.tip) {
        if (k.text) ty += 8 * s;
        const gap = p.pill("破解", tx, ty + 4 * s, 29 * s, C.ink, C.yellow) + 14 * s;
        ty += p.para(k.tip, tx + gap, ty, tw - gap, { px: 39 * s, color: C.ink, weight: 500, lh: 1.4, phrase: true });
      }
      return ty - oy;
    };
    // 先量再畫，圖案比字高的時候，字要對齊圖案中間
    const h = measure(p, () => draw(y));
    const row = Math.max(h, half * 2);
    p.diamond(k.kind, x + half, y + half + Math.max(0, Math.min((row - half * 2) / 2, 14 * s)), half, diamond);
    draw(y + Math.max(0, (half * 2 - h) / 2));
    y += row;
  });
  return y - top;
}

/** 空跑一次，只拿高度 */
function measure(p: Pen, run: () => number): number {
  const was = p.dry;
  (p as { dry: boolean }).dry = true;
  const h = run();
  (p as { dry: boolean }).dry = was;
  return h;
}

function mealRow(p: Pen, m: Meal, x: number, y: number, w: number): number {
  const TW = 236;
  const tx = x + TW + 36;
  const tw = w - TW - 36 - 32;
  const t = sayTime(m.time);
  const body = (oy: number) => {
    let h = 0;
    if (m.food) h += p.para(m.food, tx, oy, tw, { px: 48, color: C.ink, lh: 1.34 });
    if (m.amount) h += p.para(m.amount, tx, oy + h, tw, { px: 44, color: C.green, lh: 1.38 });
    if (!m.food) h += p.para(m.amount ? "沒寫是什麼，先問飼主" : "還沒寫，先問飼主", tx, oy + h, tw, { px: 40, color: C.soft, weight: 500 });
    return h;
  };
  const bh = measure(p, () => body(y));
  const h = Math.max(150, bh + 44);
  p.box(x, y, w, h, 34, C.white);
  p.box(x, y, TW, h, 34, C.apricot);
  p.box(x + TW - 40, y, 40, h, 0, C.apricot);
  if (t) {
    p.lines([t.part], x, y + h / 2 - 66, TW, { px: 36, color: C.ink, sign: true, align: "center" });
    p.lines([t.clock], x, y + h / 2 - 22, TW, { px: 72, color: C.ink, sign: true, align: "center", lh: 1.2 });
  } else {
    p.lines(["還沒寫", "時間"], x, y + h / 2 - 54, TW, { px: 38, color: C.ink, sign: true, align: "center" });
  }
  body(y + (h - bh) / 2);
  return h;
}

function phoneCard(p: Pen, d: CardData, art: Art, H: number): number {
  if (!p.dry) {
    p.c.fillStyle = C.paper;
    p.c.fillRect(0, 0, PHONE_W, H);
  }
  // ── 是哪一隻
  const PH = 448;
  const rx = PAD + PH + 44;
  const rw = PHONE_W - rx - 44;
  const top = 60;
  const right = (oy: number) => {
    let y = oy;
    p.lines([`貓保母交接單`], rx, y, rw, { px: 38, color: C.yellow, sign: true });
    y += 62;
    const name = fitText(nameOf(d), rw, 132, 48, nameOf(d).length > 5 ? 2 : 1, (px) => p.width(px));
    y += p.lines(name.lines, rx, y, rw, { px: name.size, color: C.white, lh: 1.2 }) + 10;
    if (d.twin) y += p.para(twinText(d.twin), rx, y, rw, { px: 34, color: C.yellow, lh: 1.4 }) + 8;
    if (d.dates) {
      const dl = wrap(d.dates, rw - 40, p.width(36));
      const dh = dl.length * 36 * 1.4;
      p.box(rx, y + 6, Math.max(...dl.map(p.width(36))) + 40, dh + 24, 26, C.apricot);
      p.lines(dl, rx + 20, y + 18, rw - 40, { px: 36, color: C.ink, lh: 1.4 });
      y += dh + 30;
    }
    return y - oy;
  };
  const look = (oy: number) => {
    if (!d.look) return 0;
    const lab = p.width(36, true)("怎麼認") + 24;
    p.lines(["怎麼認"], PAD, oy + 4, IN, { px: 36, color: C.yellow, sign: true, lh: 1.5 });
    return p.para(d.look, PAD + lab, oy, IN - lab, { px: 42, color: C.white, lh: 1.44, phrase: true });
  };
  const rh = measure(p, () => right(top));
  const lh = measure(p, () => look(0));
  const bodyH = Math.max(PH, rh);
  const headH = top + bodyH + (lh ? 34 + lh : 0) + 48;
  if (!p.dry) {
    p.c.fillStyle = C.green;
    p.c.fillRect(0, 0, PHONE_W, headH);
  }
  p.photo(art, d.crop, PAD, top, PH, 44, C.paper, 12);
  if (art.drawn) p.pill("示意插圖", PAD + 20, top + PH - 66, 28, C.ink, C.paper);
  right(top + Math.max(0, (bodyH - rh) / 2));
  look(top + bodyH + 34);
  let y = headH + 44;

  // ── 下一餐
  y += heading(p, "clock", "幾點餵，餵多少", PAD, y, 50, C.ink, C.paper) + 22;
  if (d.meals.length) {
    d.meals.forEach((m, i) => {
      if (i) y += 16;
      y += mealRow(p, m, PAD, y, IN);
    });
  } else {
    p.box(PAD, y, IN, 124, 34, C.white);
    p.lines(["這裡還沒寫，餵之前先問飼主。"], PAD + 36, y + 32, IN, { px: 42, color: C.ink });
    y += 124;
  }
  y += 48;

  // ── 注意的事。吃藥、過敏都寫在這裡，要排在好笑的前面
  const note = (icon: IconId, title: string, text: string, fill: string, gap: number, strong = false) => {
    if (!text) return;
    const inner = (oy: number) => {
      const h = heading(p, icon, title, PAD + 36, oy, 44, C.ink, fill) + 10;
      return h + p.para(text, PAD + 36, oy + h, IN - 72, { px: 43, color: C.ink, weight: strong ? 700 : 500, lh: 1.5, phrase: true });
    };
    const h = measure(p, () => inner(y)) + 64;
    p.box(PAD, y, IN, h, 40, fill, strong ? C.ink : undefined, 6);
    inner(y + 30);
    y += h + gap;
  };
  note("care", "這隻要注意的事", d.care, C.peach, 48, true);

  // ── 個性警告
  if (d.warns.length) {
    const inner = (oy: number) => {
      let h = p.lines(["個性警告"], PAD + 36, oy, IN, { px: 64, color: C.ink, sign: true, lh: 1.3 }) + 22;
      h += warnRows(p, d.warns, PAD + 32, oy + h, IN - 68, 1, C.white);
      return h;
    };
    const h = measure(p, () => inner(y)) + 40 + 26 + 40;
    p.box(PAD, y, IN, h, 40, C.yellow);
    if (!p.dry) {
      p.c.save();
      path(p.c, PAD, y, IN, h, 40);
      p.c.clip();
      p.stripes(PAD, y, IN, 40, C.yellow, C.ink, 40);
      p.c.restore();
    }
    inner(y + 40 + 26);
    y += h + 48;
  }

  // ── 躲哪裡
  note("hide", "躲在哪裡", d.hide, C.leaf, 26);

  // ── 全家共用
  const home: [IconId, string, string][] = [["water", "水碗", d.water], ["litter", "貓砂", d.litter], ["stuff", "東西放哪", d.stuff]];
  for (const [icon, title, text] of home) {
    if (!text) continue;
    p.icon(icon, PAD + 4, y + 7, 46, C.green, C.paper);
    p.lines([title], PAD + 66, y, IN, { px: 40, color: C.green, sign: true, lh: 1.52 });
    y += p.para(text, PAD + 258, y, IN - 258, { px: 42, color: C.ink, weight: 500, lh: 1.46, phrase: true }) + 22;
  }
  y += 20;

  // ── 找誰
  const start = y;
  const foot = (oy: number) => {
    let q = oy + 44;
    q += heading(p, "phone", "出狀況找誰", PAD, q, 52, C.yellow, C.ink) + 20;
    if (!d.people.length) q += p.para("這裡還沒寫電話，先跟飼主要。", PAD, q, IN, { px: 44, color: C.white }) + 20;
    d.people.forEach((who, i) => {
      if (i) q += 14;
      const f = fitText(who.phone, IN, 62, 44, 1, (px) => p.width(px));
      const pw = who.phone ? Math.max(...f.lines.map(p.width(f.size))) : 0;
      const left = IN - pw - 30;
      if (f.lines.length === 1 && p.width(38)(sayWho(who)) <= left) {
        // 放得下就排同一行：左邊是誰，右邊電話
        p.lines([sayWho(who)], PAD, q + 14, left, { px: 38, color: C.apricot });
        p.lines(f.lines, PAD, q, IN, { px: f.size, color: C.white, align: "right", lh: 1.28 });
        q += Math.max(62, f.size) * 1.28;
        return;
      }
      q += p.para(sayWho(who), PAD, q, IN, { px: 38, color: C.apricot, lh: 1.36 });
      if (who.phone) q += p.lines(f.lines, PAD, q, IN, { px: f.size, color: C.white, lh: 1.24 });
    });
    if (d.call) {
      q += 30;
      const inner = (o: number) => {
        const h = p.lines(["這些事，馬上打"], PAD + 32, o, IN, { px: 38, color: C.yellow, sign: true });
        return h + p.para(d.call, PAD + 32, o + h, IN - 64, { px: 42, color: C.white, weight: 500, lh: 1.46 });
      };
      const h = measure(p, () => inner(q)) + 46;
      p.box(PAD, q, IN, h, 32, undefined, C.yellow, 5);
      inner(q + 22);
      q += h;
    }
    q += 36;
    p.para(d.of > 1 ? `第 ${d.no} 隻，共 ${d.of} 隻` : "只有這一隻", PAD, q, IN, { px: 30, color: C.apricot, weight: 500 });
    p.para("judyxi.github.io/cat-sitter", PAD, q, IN, { px: 30, color: C.apricot, weight: 500, align: "right" });
    return q + 42 + 40 - oy;
  };
  const fh = measure(p, () => foot(start));
  if (!p.dry) {
    p.c.fillStyle = C.ink;
    p.c.fillRect(0, start, PHONE_W, Math.max(fh, H - start));
  }
  foot(start);
  return start + fh;
}

// ─── A4：一隻一頁，字放得下多大就多大 ────────────────────────
const M = 62;
const AW = A4_W - M * 2;
/** 小於這個比例，印出來大約不到 8pt */
export const A4_SMALL = 0.66;

function a4Page(p: Pen, d: CardData, art: Art, s: number, spare: number): number {
  // 字多到要縮的時候，名字、照片、空隙先讓，內文最後才縮
  const big = Math.min(1, s / 0.9);
  const gap = 26 * Math.max(0.5, big) + spare;
  let y = 54;
  // ── 是哪一隻
  const PH = Math.round(Math.min(330, Math.max(200, 400 * s)));
  const rx = M + PH + 40;
  const rw = A4_W - M - rx;
  const right = (oy: number) => {
    let q = oy;
    p.lines(["貓保母交接單"], rx, q, rw, { px: 32, color: C.green, sign: true });
    if (d.of > 1) p.lines([`第 ${d.no} 隻，共 ${d.of} 隻`], rx, q, rw, { px: 26, color: C.soft, sign: true, align: "right", lh: 1.75 });
    q += 48;
    const name = fitText(nameOf(d), rw, 112 * Math.max(0.5, big), 44, nameOf(d).length > 8 ? 2 : 1, (px) => p.width(px));
    q += p.lines(name.lines, rx, q, rw, { px: name.size, color: C.ink, lh: 1.22 }) + 4;
    if (d.twin) q += p.para(twinText(d.twin), rx, q, rw, { px: 28, color: C.ink }) + 4;
    if (d.look) q += p.para(d.look, rx, q, rw, { px: 32 * s, color: C.ink, weight: 500, lh: 1.42, phrase: true }) + 6;
    if (d.dates) q += p.para(d.dates, rx, q, rw, { px: 32 * s, color: C.green }) + 4;
    return q - oy;
  };
  const rh = measure(p, () => right(y));
  p.photo(art, d.crop, M, y, PH, 28, C.ink, 6);
  if (art.drawn) p.pill("示意插圖", M + 14, y + PH - 48, 22, C.ink, C.white);
  right(y + Math.max(0, (PH - rh) / 2));
  y += Math.max(PH, rh) + gap;

  // ── 吃飯＋打勾
  const TW = 170;
  const n = d.days.length;
  // 字多的時候格子窄一點，讓給字，打勾還夠
  const cell = Math.min(62, Math.floor((s < 0.8 ? 476 : 588) / n));
  const gx = A4_W - M - cell * n;
  const fx = M + TW + 22;
  const fw = gx - fx - 16;
  const headH = 58;
  p.box(M, y, AW, headH, 0, C.green);
  p.lines(["幾點"], M, y + 8, TW, { px: 28, color: C.white, sign: true, align: "center", lh: 1.5 });
  p.lines(["吃什麼，餵多少"], fx, y + 8, fw, { px: 28, color: C.white, sign: true, lh: 1.5 });
  const dated = d.days.some(Boolean);
  if (dated) {
    p.lines(["餵過打勾"], gx, y + 2, cell * n, { px: Math.min(22, (cell * n) / 5), color: C.white, sign: true, align: "center", lh: 1.2 });
    d.days.forEach((day, i) => p.lines([day], gx + cell * i, y + 28, cell, { px: Math.min(20, cell * 0.36), color: C.white, align: "center", lh: 1.3 }));
  } else p.lines(["餵過打勾"], gx, y + 8, cell * n, { px: 28, color: C.white, sign: true, align: "center", lh: 1.5 });
  const tableTop = y;
  y += headH;
  const rows: (Meal | null)[] = d.meals.length ? d.meals : [null, null];
  for (const m of rows) {
    const t = m && sayTime(m.time);
    const body = (oy: number) => {
      if (!m) return 0;
      let h = 0;
      if (m.food) h += p.para(m.food, fx, oy, fw, { px: 35 * s, color: C.ink, lh: 1.3 });
      if (m.amount) h += p.para(m.amount, fx, oy + h, fw, { px: 33 * s, color: C.green, lh: 1.32 });
      if (!m.food) h += p.para(m.amount ? "沒寫是什麼，先問飼主" : "還沒寫，先問飼主", fx, oy + h, fw, { px: 30 * s, color: C.soft, weight: 500, lh: 1.32 });
      return h;
    };
    const bh = measure(p, () => body(y));
    const h = Math.max(54, 84 * s, bh + 22 * s);
    p.box(M, y, TW, h, 0, C.peach);
    if (t) {
      const k = Math.min(1.1, h / 84);
      p.lines([t.part], M, y + h / 2 - 40 * k, TW, { px: 24 * k, color: C.ink, sign: true, align: "center", lh: 1.3 });
      p.lines([t.clock], M, y + h / 2 - 12 * k, TW, { px: 44 * k, color: C.ink, sign: true, align: "center", lh: 1.15 });
    } else if (m) p.lines(["還沒寫時間"], M, y + h / 2 - 18, TW, { px: 26, color: C.ink, sign: true, align: "center" });
    body(y + (h - bh) / 2);
    if (!p.dry) {
      const c = p.c;
      c.strokeStyle = C.ink;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(M, y + h);
      c.lineTo(M + AW, y + h);
      for (let i = 0; i < n; i++) {
        c.moveTo(gx + cell * i, y);
        c.lineTo(gx + cell * i, y + h);
      }
      c.stroke();
    }
    y += h;
  }
  p.box(M, tableTop, AW, y - tableTop, 0, undefined, C.ink, 5);
  y += gap;

  // ── 中間兩欄：哪邊短就往哪邊放
  const cw = (AW - 28) / 2;
  type Block = (x: number, oy: number) => number;
  const blocks: Block[] = [];
  const text = (icon: IconId, title: string, body: string, weight = 500): void => {
    if (!body) return;
    blocks.push((x, oy) => {
      const h = heading(p, icon, title, x, oy, 32 * s, C.green, C.white) + 2;
      return h + p.para(body, x, oy + h, cw, { px: 31 * s, color: C.ink, weight, lh: 1.46, phrase: true });
    });
  };
  // 吃藥、過敏都寫在這裡，第一個放，一定在左上角
  text("care", "這隻要注意的事", d.care, 700);
  if (d.warns.length) {
    blocks.push((x, oy) => {
      const inner = (q: number) => {
        const h = p.lines(["個性警告"], x + 24, q, cw, { px: 42 * s, color: C.ink, sign: true, lh: 1.3 }) + 10 * s;
        return h + warnRows(p, d.warns, x + 22, q + h, cw - 44, 0.68 * s, C.yellow);
      };
      const h = measure(p, () => inner(oy)) + 26 + 18 + 24;
      p.box(x, oy, cw, h, 0, C.white, C.ink, 6);
      p.stripes(x + 3, oy + 3, cw - 6, 24, C.yellow, C.ink, 26);
      inner(oy + 26 + 16);
      return h;
    });
  }
  text("hide", "躲在哪裡", d.hide);
  text("water", "水碗", d.water);
  text("litter", "貓砂", d.litter);
  text("stuff", "東西放哪", d.stuff);
  const sides: number[] = share(blocks.map((b) => measure(p, () => b(M, y))), gap * 0.8, s < 1);
  const col = [y, y];
  blocks.forEach((b, k) => {
    const i = sides[k];
    if (col[i] > y) col[i] += gap * 0.8;
    col[i] += b(M + i * (cw + 28), col[i]);
  });
  y = Math.max(...col) + (blocks.length ? gap : 0);

  // ── 找誰，貼著頁尾
  const people: (Person | null)[] = d.people.length ? d.people : [null];
  const pw = (AW - 48 - (people.length - 1) * 24) / people.length;
  const foot = (oy: number) => {
    let q = oy + 66;
    const hs = people.map((who, i) => {
      const x = M + 24 + i * (pw + 24);
      if (!who) return p.para("電話：", x, q, pw, { px: 34, color: C.ink }) + 30;
      let h = p.para(sayWho(who), x, q, pw, { px: 28 * Math.min(1, s), color: C.soft, lh: 1.36 });
      if (who.phone) {
        const f = fitText(who.phone, pw, 46 * Math.max(0.75, big), 26, 1, (px) => p.width(px));
        h += p.lines(f.lines, x, q + h, pw, { px: f.size, color: C.ink, lh: 1.26 });
      }
      return h;
    });
    q += Math.max(...hs);
    if (d.call) q += 8 + p.para(`這些事，馬上打：${d.call}`, M + 24, q + 8, AW - 48, { px: 31 * s, color: C.ink, lh: 1.42 });
    return q + 16 - oy;
  };
  const fh = measure(p, () => foot(0));
  const END = A4_H - 44 - 40;
  const fy = Math.max(y, END - fh);
  p.box(M, fy, AW, fh, 0, C.white, C.ink, 6);
  p.box(M, fy, AW, 54, 0, C.ink);
  p.icon("phone", M + 22, fy + 10, 34, C.yellow, C.ink);
  p.lines(["出狀況找誰"], M + 70, fy + 5, AW, { px: 31, color: C.white, sign: true });
  foot(fy);
  p.para("內容都是飼主寫的，看不懂先問飼主。", M, fy + fh + 12, AW, { px: 22, color: C.soft, weight: 500 });
  p.para("judyxi.github.io/cat-sitter", M, fy + fh + 12, AW, { px: 22, color: C.soft, weight: 500, align: "right" });
  return y + fh;
}

/** 兩欄怎麼分。平常照順序，哪邊短放哪邊；字多時把每種分法都試過，挑最矮的。第一塊永遠在左邊 */
function share(hs: readonly number[], gap: number, tight: boolean): number[] {
  const tall = (sides: readonly number[]) => Math.max(...[0, 1].map((i) => hs.reduce((n, h, k) => (sides[k] === i ? n + (n ? gap : 0) + h : n), 0)));
  const col = [0, 0];
  let best: number[] = hs.map((h) => {
    const i = col[1] < col[0] ? 1 : 0;
    col[i] += (col[i] ? gap : 0) + h;
    return i;
  });
  if (!tight) return best;
  for (let m = 0; m < 1 << hs.length; m += 2) {
    const sides = hs.map((_, k) => (m >> k) & 1);
    if (tall(sides) < tall(best) - 1) best = sides;
  }
  return best;
}

/** 換行太多時，把每一行接起來，中間空一格。字一個都不少，只是不再一行佔一整排 */
function joined(d: CardData): CardData {
  const j = (t: string) => t.replace(/\n/g, "　");
  return { ...d, look: j(d.look), hide: j(d.hide), care: j(d.care), water: j(d.water), litter: j(d.litter), stuff: j(d.stuff), call: j(d.call) };
}

/** 找出放得進一頁的最大字級，剩下的空白平均分給各段 */
function fitA4(p: Pen, d: CardData, art: Art): { s: number; spare: number } {
  const room = A4_H - 44 - 40;
  const tall = (s: number) => measure(p, () => a4Page(p, d, art, s, 0));
  // 一格一格試在慢的手機上要好幾秒，先對半猜，再往上補幾格
  let [s, hi] = [0.2, 1.3];
  if (tall(hi) <= room) s = hi;
  while (hi - s > 0.02) {
    const mid = (s + hi) / 2;
    if (tall(mid) <= room) s = mid;
    else hi = mid;
  }
  for (let k = s + 0.05; k > s; k -= 0.01) if (k <= 1.3 && tall(k) <= room) s = k;
  const left = room - tall(s);
  return { s, spare: Math.max(0, Math.min(26, left / 6)) };
}

// ─── 曬個性：4:5，只有照片、名字、警告 ─────────────────────
function bragCard(p: Pen, d: BragData, art: Art, size: number, s: number, lift: number): number {
  const W = BRAG_W;
  const BAND = 64;
  if (!p.dry) {
    p.c.fillStyle = C.yellow;
    p.c.fillRect(0, 0, W, BRAG_H);
  }
  p.stripes(0, 0, W, BAND, C.yellow, C.ink, 56);
  p.stripes(0, BRAG_H - BAND, W, BAND, C.yellow, C.ink, 56);
  let y = BAND + 26 + lift;
  // 標題左右各一個警告牌
  const tp = 148;
  const tw = p.width(tp, true)("個性警告");
  p.lines(["個性警告"], 0, y, W, { px: tp, color: C.ink, sign: true, align: "center", lh: 1.18 });
  const side = (W - tw) / 2;
  p.icon("care", side / 2 - 50, y + 42, 100, C.ink, C.yellow);
  p.icon("care", W - side / 2 - 50, y + 42, 100, C.ink, C.yellow);
  y += tp * 1.18 + 26;
  // 照片
  const px = (W - size) / 2;
  if (!p.dry) {
    p.c.save();
    p.c.translate(W / 2, y + size / 2);
    p.c.rotate(-0.028);
    p.c.translate(-W / 2, -(y + size / 2));
  }
  p.photo(art, d.crop, px, y, size, 30, C.ink, 16);
  if (!p.dry) p.c.restore();
  // 貼在照片邊上的危險標示
  d.warns.forEach((w, i) => {
    const at = [[px - 20, y + size * 0.3], [px + size + 20, y + size * 0.56], [px - 14, y + size * 0.8]][i];
    p.diamond(w.kind, at[0], at[1], 84, C.paper);
  });
  y += size - 40;
  // 名牌
  const name = fitText(nameOf(d), W - 260, 76, 44, 1, (k) => p.width(k));
  const nw = Math.max(...name.lines.map(p.width(name.size))) + 84;
  const nh = name.lines.length * name.size * 1.2 + 24;
  p.box((W - nw) / 2, y, nw, nh, 26, C.ink);
  p.lines(name.lines, 0, y + 12, W, { px: name.size, color: C.white, align: "center", lh: 1.2 });
  y += nh + 34;
  // 警告
  d.warns.forEach((w, i) => {
    if (i) y += 26 * s;
    if (w.text) y += p.para(w.text, 76, y, W - 152, { px: 54 * s, color: C.ink, align: "center", lh: 1.3, phrase: true });
    if (w.tip) y += 6 * s + p.para(`破解：${w.tip}`, 76, y + 6 * s, W - 152, { px: 40 * s, color: C.soft2, align: "center", lh: 1.36, phrase: true });
  });
  y += 24;
  p.para("你家的呢？ judyxi.github.io/cat-sitter", 0, BRAG_H - BAND - 54, W, { px: 30, color: C.ink, align: "center" });
  return y + 54 + BAND - lift;
}

function fitBrag(p: Pen, d: BragData, art: Art) {
  for (let s = 1.12; s > 0.4; s -= 0.04) {
    for (let size = 660; size >= (s > 0.8 ? 420 : 340); size -= 20) {
      const h = measure(p, () => bragCard(p, d, art, size, s, 0));
      if (h <= BRAG_H) return { size, s, lift: (BRAG_H - h) / 2 };
    }
  }
  return { size: 340, s: 0.4, lift: 0 };
}

// ─── 對外 ─────────────────────────────────────────────
export class DrawError extends Error {}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement("canvas");
  // 寧可少半個像素：多出來的那一行會是半透明的，印出來是一條白邊
  cv.width = Math.floor(w);
  cv.height = Math.floor(h);
  const c = cv.getContext("2d");
  if (!c) throw new DrawError("no canvas");
  return [cv, c];
}
/** 手機的畫布記憶體很有限，用完立刻還 */
export function freeCanvas(cv: HTMLCanvasElement) {
  cv.width = 0;
  cv.height = 0;
}

/** 標題字型到了沒。最多等 3 秒，等不到就用裝置的字，照樣畫得出來 */
export async function signFontReady(): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const load = document.fonts.load(`800 40px "${SIGN_NAME}"`, SIGN_TEXT).then((f) => f.length > 0, () => false);
  return Promise.race([load, new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
}

export const MAX_SIDE = 16000;
export const MAX_AREA = 16_000_000;
function paint(w: number, k: number, plan: (p: Pen) => { h: number; run: (p: Pen) => void }): HTMLCanvasElement {
  const [probe, pc] = makeCanvas(8, 8);
  const { h, run } = plan(new Pen(pc, true));
  freeCanvas(probe);
  // iPhone 的畫布最多大約一千六百萬個點，太長的圖就整張縮小一點，不然會整張空白
  k = Math.min(k, MAX_SIDE / h, Math.sqrt(MAX_AREA / (w * h)));
  const [cv, c] = makeCanvas(w * k, h * k);
  c.scale(k, k);
  run(new Pen(c, false));
  // 記憶體不夠時有些手機不會報錯，只給一張空白圖
  if (c.getImageData(cv.width - 1, cv.height - 1, 1, 1).data[3] !== 255) {
    freeCanvas(cv);
    throw new DrawError("blank");
  }
  return cv;
}

export function drawPhone(d: CardData, art: Art, k = 1): HTMLCanvasElement {
  return paint(PHONE_W, k, (p) => {
    const h = Math.ceil(phoneCard(p, d, art, 0));
    return { h, run: (q) => phoneCard(q, d, art, h) };
  });
}

/** 列印用 300dpi（k=2）。放不下那麼大的畫布時，外面會降成 200dpi 再試 */
export function drawA4(d: CardData, art: Art, k = 2): { canvas: HTMLCanvasElement; small: boolean; scale: number } {
  let fit = { s: 1, spare: 0 };
  const canvas = paint(A4_W, k, (p) => {
    fit = fitA4(p, d, art);
    let use = d;
    if (fit.s < 0.8) {
      const flat = joined(d);
      const f = fitA4(p, flat, art);
      if (f.s > fit.s + 0.05) [use, fit] = [flat, f];
    }
    return {
      h: A4_H,
      run: (q) => {
        q.c.fillStyle = "#FFFFFF";
        q.c.fillRect(0, 0, A4_W, A4_H);
        a4Page(q, use, art, fit.s, fit.spare);
      },
    };
  });
  return { canvas, small: fit.s < A4_SMALL, scale: fit.s };
}

export function drawBrag(d: BragData, art: Art, k = 1): HTMLCanvasElement {
  return paint(BRAG_W, k, (p) => {
    const f = fitBrag(p, d, art);
    return { h: BRAG_H, run: (q) => bragCard(q, d, art, f.size, f.s, f.lift) };
  });
}

export function toBlob(cv: HTMLCanvasElement, type: "image/png" | "image/jpeg", quality?: number): Promise<Blob> {
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new DrawError("no blob"))), type, quality));
}
