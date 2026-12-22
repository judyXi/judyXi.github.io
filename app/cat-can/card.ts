// 結果圖：在玩家的瀏覽器裡用 canvas 畫成 1080×1440 的 PNG，不上傳。
import { MEAT, TALLY_STROKES } from "./art";
import { CATS, SEATS, catImage, type CatId, type Mood } from "./cats";
import { GAME_TITLE, GAME_URL, endingOf, fairness, plateName, plateOf, reasonOf, tallyOf, type Game, type Story } from "./game";
import { loadCat } from "./images";
import { areaOf, labelSpot, type Piece } from "./slice";

export const CARD_W = 1080;
export const CARD_H = 1440;
export const FONT = '"Huninn Cat", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const INK = "#2B1B14";
const CREAM = "#FFF6E0";
const WALL = "#2F6B52";
const TABLE = "#F6CF94";
const RED = "#C93A25";
const TABLE_Y = 800;
const NO_START = "，。、！？；：」』）…";

/** 換行：優先斷在標點後面，標點不放在行首 */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let rest = text;
  while (rest) {
    if (measure(rest) <= width) return [...lines, rest];
    const units = rest.match(/[A-Za-z0-9./]+|\s+|[\s\S]/gu) ?? [];
    let n = 0;
    let s = "";
    while (n < units.length && measure(s + units[n]) <= width) s += units[n++];
    // 標點不能被擠到下一行開頭，就把前一個字也帶下去
    while (n > 1 && NO_START.includes(units[n])) n--;
    let at = n;
    for (let i = n; i > n * 0.45; i--) {
      if ("，。！？、".includes(units[i - 1])) {
        at = i;
        break;
      }
    }
    lines.push(units.slice(0, Math.max(1, at)).join("").trimEnd());
    rest = units.slice(Math.max(1, at)).join("").trimStart();
  }
  return lines;
}

/** 字型最多等 3 秒，等不到就先用手機內建的字 */
async function fontReady(text: string): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const load = document.fonts.load('40px "Huninn Cat"', text).then((f) => f.length > 0, () => false);
  return Promise.race([load, new Promise<boolean>((r) => setTimeout(() => r(false), 3000))]);
}

/** 標籤要放哪裡：原本的位置有空就放，沒空就繞著找最近的空位，不出盤子 */
export function freeSpot(home: { x: number; y: number }, taken: readonly { x: number; y: number }[]): { x: number; y: number } {
  const free = (q: { x: number; y: number }) => taken.every((t) => Math.abs(t.x - q.x) > 66 || Math.abs(t.y - q.y) > 66);
  if (free(home)) return home;
  for (let r = 12; r < 260; r += 8) {
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12 - Math.PI / 2;
      const q = { x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r };
      if (Math.hypot(q.x - 200, q.y - 200) < 172 && free(q)) return q;
    }
  }
  return home;
}

/** 圖上實際寫了什麼、畫了哪幾張貓，給測試核對 */
export type CardReport = { ending: string; title: string; cats: { cat: CatId; mood: Mood }[]; reason: string; plate: string; labels: string[]; tally: Record<string, number>; losses: Record<string, number>; score: number; plates: number; font: boolean; missing: number; overflow: string[] };

export async function drawCard(g: Game, story: Story | null): Promise<{ canvas: HTMLCanvasElement; report: CardReport }> {
  const ending = endingOf(g.log);
  const tally = tallyOf(g.log);
  const victims = story?.victims ?? [];
  const cast: { cat: CatId; mood: Mood }[] = !story ? SEATS.map((cat) => ({ cat, mood: "watch" })) : victims.length ? victims.map((v) => ({ cat: v.cat, mood: v.mood })) : SEATS.map((cat) => ({ cat, mood: story.plate.shares.some((s) => s.cat === cat) ? "happy" : "watch" }));
  const heads = tally.map((t) => ({ cat: t.cat, mood: (t.grudges ? "glare" : g.log.length ? "happy" : "watch") as Mood }));
  const reason = story ? reasonOf(story) : "貓沒有生氣，貓只是在想要不要換一個人。";
  const place = story ? plateName(story.plate) : "這盤罐頭還是一整塊";
  const score = fairness(g.log);
  const foot = g.log.length ? `一分鐘端出 ${g.log.length} 盤，公平度 ${score}` : "一分鐘端出 0 盤";
  const [font, ...pics] = await Promise.all([fontReady(ending.title + ending.line + reason + place + foot), ...[...cast, ...heads].map((c) => loadCat(catImage(c.cat, c.mood)))]);

  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("沒有 canvas");
  const overflow: string[] = [];
  const type = (size: number, bold = false) => (c.font = `${bold ? "bold " : ""}${size}px ${FONT}`);
  const width = (s: string) => c.measureText(s).width;
  const put = (s: string, x: number, y: number, max: number) => {
    if (width(s) > max + 1) overflow.push(s);
    c.fillText(s, x, y);
  };
  const box = (x: number, y: number, w: number, h: number, r: number) => {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  };

  c.fillStyle = WALL;
  c.fillRect(0, 0, CARD_W, CARD_H);
  c.textBaseline = "alphabetic";

  // 標題
  c.fillStyle = "#FFD25E";
  type(38);
  put(GAME_TITLE, 60, 92, 500);
  c.fillStyle = CREAM;
  let size = 124;
  for (type(size); width(ending.title) > 960 && size > 60; type((size -= 4)));
  put(ending.title, 58, 226, 964);
  type(40);
  wrap(ending.line, 960, width).slice(0, 2).forEach((l, i) => put(l, 60, 300 + i * 56, 962));

  // 桌子
  c.fillStyle = TABLE;
  c.fillRect(0, TABLE_Y, CARD_W, CARD_H - TABLE_Y);

  // 貓。畫在桌子後面，桌緣再蓋上去
  const many = cast.length;
  const each = victims.length === 1 ? 470 : many === 4 ? 330 : many === 2 ? 340 : 270;
  const span = many === 4 ? 1010 : 600;
  const step = many === 1 ? 0 : (span - each) / (many - 1);
  const left = many === 4 ? 35 : many === 1 ? 70 : 20;
  cast.forEach((_, i) => {
    const img = pics[i];
    if (img) c.drawImage(img, left + i * step, TABLE_Y - each, each, each);
  });
  c.fillStyle = "#DDA45F";
  c.fillRect(0, TABLE_Y, CARD_W, 16);

  // 泡泡：少了多少
  const tx = 640;
  if (victims.length) {
    const text = `少 ${victims[0].short} 公克！`;
    c.fillStyle = CREAM;
    box(tx - 22, 420, 418, 132, 40);
    c.fill();
    c.beginPath();
    c.moveTo(tx - 16, 470);
    c.lineTo(tx - 74, 520);
    c.lineTo(tx - 4, 516);
    c.fill();
    c.fillStyle = RED;
    type(66);
    put(text, tx + 187 - width(text) / 2, 510, 400);
    c.fillStyle = CREAM;
    type(38);
    wrap(reason, 400, width).slice(0, 4).forEach((l, i) => put(l, tx - 6, 622 + i * 54, 404));
  }
  if (!victims.length) {
    c.fillStyle = "#FFD25E";
    type(38);
    wrap(reason, 960, width).slice(0, 1).forEach((l) => put(l, 60, 424, 962));
  }
  // 名牌
  cast.forEach(({ cat }, i) => {
    const x = left + i * step + each / 2;
    type(36);
    const w = width(CATS[cat].name) + 52;
    c.fillStyle = INK;
    box(x - w / 2, TABLE_Y - 24, w, 58, 29);
    c.fill();
    c.fillStyle = CREAM;
    put(CATS[cat].name, x - w / 2 + 26, TABLE_Y + 18, 200);
  });

  // 盤子和那一刀
  const [px, py, k] = [52, 852, 1.06];
  c.save();
  c.translate(px, py);
  c.scale(k, k);
  c.fillStyle = "rgba(160,104,44,.35)";
  c.beginPath();
  c.ellipse(200, 210, 196, 191, 0, 0, 7);
  c.fill();
  c.fillStyle = "#FFFDF6";
  c.beginPath();
  c.arc(200, 200, 194, 0, 7);
  c.fill();
  c.strokeStyle = "#D8E5DE";
  c.lineWidth = 7;
  c.stroke();
  const labels: string[] = [];
  const portions = story
    ? story.plate.shares.map((s) => ({ parts: s.parts, name: CATS[s.cat].name, grams: s.grams, sad: victims.some((v) => v.cat === s.cat) }))
    : [{ parts: g.pieces.length ? g.pieces : [plateOf(g.seed, 0).meat as Piece], name: "", grams: 0, sad: false }];
  const trace = (p: { outer: readonly (readonly [number, number])[]; holes: readonly (readonly (readonly [number, number])[])[] }) => {
    c.beginPath();
    for (const r of [p.outer, ...p.holes]) {
      r.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      c.closePath();
    }
  };
  for (const { parts, sad } of portions) {
    for (const p of parts) {
      c.save();
      c.translate(p.at[0], p.at[1] + 9);
      trace(p);
      c.fillStyle = MEAT.side;
      c.fill("evenodd");
      c.translate(0, -9);
      trace(p);
      c.fillStyle = sad ? "#D9553C" : MEAT.top;
      c.fill("evenodd");
      c.restore();
    }
  }
  c.textAlign = "center";
  const placed: { x: number; y: number }[] = [];
  // 大塊的先標；小塊的標籤會撞在一起，就往外挪，拉一條線指回去
  for (const { parts, name, grams } of [...portions].sort((a, b) => b.grams - a.grams)) {
    if (!name) continue;
    const p = parts.reduce((a, b) => (areaOf(b) > areaOf(a) ? b : a));
    const spot = labelSpot(p);
    const home = { x: spot[0] + p.at[0], y: spot[1] + p.at[1] };
    const at = freeSpot(home, placed);
    placed.push(at);
    if (Math.hypot(at.x - home.x, at.y - home.y) > 24) {
      c.lineWidth = 4;
      c.strokeStyle = INK;
      c.beginPath();
      c.moveTo(home.x, home.y);
      c.lineTo(at.x, at.y);
      c.stroke();
    }
    const s = 29;
    c.lineJoin = "round";
    c.lineWidth = 8;
    c.strokeStyle = INK;
    c.fillStyle = CREAM;
    type(s);
    for (const [t, dy] of [[name, -3], [`${grams}g`, s]] as const) {
      c.strokeText(t, at.x, at.y + dy);
      c.fillText(t, at.x, at.y + dy);
    }
    labels.push(`${name}${grams}`);
  }
  c.restore();
  c.fillStyle = INK;
  type(30);
  c.textAlign = "center";
  put(place, px + 200 * k, 1322, 480);
  c.textAlign = "left";

  // 記仇簿
  const lx = 550;
  type(46);
  put("記仇簿", lx, 904, 300);
  const top = 938;
  const losses: Record<string, number> = {};
  tally.forEach((t, i) => {
    const y = top + i * 98;
    const img = pics[cast.length + i];
    if (img) c.drawImage(img, lx - 10, y - 18, 100, 100);
    c.fillStyle = INK;
    type(38);
    put(CATS[t.cat].name, lx + 98, y + 50, 130);
    if (!t.grudges) {
      type(30);
      c.fillStyle = "#6B4526";
      put(t.meals ? "沒意見" : "還沒吃到", lx + 204, y + 48, 260);
    } else {
      c.strokeStyle = RED;
      c.lineWidth = 4.6;
      c.lineCap = "round";
      // 記得越多筆，正字排得越緊，右邊才寫得下總共少多少
      const groups = Math.min(5, Math.ceil(t.grudges / 5));
      const pitch = [54, 54, 54, 44, 35, 28][groups];
      const size = Math.min(1.36, pitch / 30);
      for (let m = 0; m < groups; m++) {
        c.save();
        c.translate(lx + 204 + m * pitch, y + 12 + (1.36 - size) * 12);
        c.scale(size, size);
        TALLY_STROKES.slice(0, Math.min(5, t.grudges - m * 5)).forEach((d) => c.stroke(new Path2D(d)));
        c.restore();
      }
      const lost = `共少 ${t.short}g`;
      type(28);
      c.fillStyle = "#6B4526";
      const from = CARD_W - 44 - width(lost);
      if (lx + 204 + (groups - 1) * pitch + 24 * size > from) overflow.push(`${CATS[t.cat].name}${lost}`);
      put(lost, from, y + 48, 200);
      losses[CATS[t.cat].name] = t.short;
    }
  });

  // 最下面
  c.fillStyle = INK;
  c.fillRect(0, CARD_H - 92, CARD_W, 92);
  c.fillStyle = CREAM;
  type(34);
  put(foot, 48, CARD_H - 34, 560);
  c.fillStyle = "#FFD25E";
  type(30);
  const url = GAME_URL.replace("https://", "");
  put(url, CARD_W - 48 - width(url), CARD_H - 35, 460);

  const report: CardReport = {
    ending: ending.id, title: ending.title, cats: cast, reason, plate: place, labels, tally: Object.fromEntries(tally.map((t) => [CATS[t.cat].name, t.grudges])), losses,
    score, plates: g.log.length, font, missing: pics.filter((p) => !p).length, overflow,
  };
  return { canvas, report };
}

export const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("轉不成圖"))), "image/png"));
