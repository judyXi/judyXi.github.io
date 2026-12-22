// 把收據畫成一張可以存的圖。只在瀏覽器裡跑，圖不會傳到任何地方。
import { C } from "./Art";
import { GAME_TITLE, GAME_URL, SHOP_BRANCH, SHOP_NAME, type Receipt, type Row } from "./game";

const W = 1080;
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const PAPER = { x: 100, w: 880, pad: 54 };
const ROW = 60;
const COMMENT = 54;
const LINEUP = 230;
const FOOT = 96;

type Ctx = CanvasRenderingContext2D;
type TextStyle = { size: number; weight?: 500 | 700; color?: string; align?: CanvasTextAlign };

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** 寫一行字，太寬就縮小到放得下。回傳實際寬度 */
function write(ctx: Ctx, text: string, x: number, y: number, max: number, { size, weight = 700, color = C.ink, align = "left" }: TextStyle): number {
  let px = size;
  for (;;) {
    ctx.font = `${weight} ${px}px ${FONT}`;
    if (px <= 20 || ctx.measureText(text).width <= max) break;
    px -= 1;
  }
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}

function dashes(ctx: Ctx, y: number) {
  ctx.strokeStyle = "#C9BFA8";
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(PAPER.x + PAPER.pad, y);
  ctx.lineTo(PAPER.x + PAPER.w - PAPER.pad, y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function picture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("插畫載不進來"));
    img.src = src;
  });
}

export type Cat = { src: string; x: number; y: number; w: number; h: number };
/** 貓最多等 2.5 秒。等不到就不畫，收據還是要給 */
const catOf = (c: Cat) =>
  Promise.race([picture(c.src), new Promise<null>((r) => setTimeout(() => r(null), 2500))]).then((img) => (img ? { ...c, img } : null), () => null);

const allText = (r: Receipt) =>
  [...r.headline, ...[...r.goods, ...r.trip, ...r.extras].flatMap((x) => [x.label, x.value, x.note ?? ""]), r.title, r.comment,
    SHOP_NAME, SHOP_BRANCH, GAME_TITLE, "合計本來只要元順便得到本次評語本店不存在，收據不能報帳。0123456789"].join("");

/** 字型最多等 2.5 秒，等不到就用手機內建的字 */
async function fonts(text: string) {
  const load = Promise.all([500, 700].map((w) => document.fonts.load(`${w} 40px "Noto Sans TC"`, text)));
  await Promise.race([load.catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
}

export async function drawReceipt(r: Receipt, lineup: string, cats: Cat[]): Promise<Blob> {
  const [people, pets] = await Promise.all([
    picture(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(lineup)}`), Promise.all(cats.map(catOf)), fonts(allText(r)),
  ]);

  // 一句一行，字才不會縮得太小
  const comment = r.comment.match(/[^。]+。?/g) ?? [];
  const screenH = 338;
  const slotY = 66 + screenH + 26;
  const paperTop = slotY + 14;
  const paperH =
    150 + r.goods.length * ROW + 78 + (r.planned ? 48 : 0) + 38 + r.trip.length * ROW + (r.extras.length ? 38 + 44 + r.extras.length * ROW : 0) + 38 + 226 + (comment.length - 1) * COMMENT + 30;
  const lineupTop = paperTop + paperH + 16;
  const H = lineupTop + LINEUP + FOOT;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("這個瀏覽器不能畫圖");

  ctx.fillStyle = C.wall;
  ctx.fillRect(0, 0, W, H);

  // 結帳機，螢幕上寫著這一趟的結果
  box(ctx, 28, 28, 1024, slotY + 26, 56, C.coral);
  ctx.save();
  ctx.beginPath();
  ctx.rect(970, 0, 110, H);
  ctx.clip();
  box(ctx, 28, 28, 1024, slotY + 26, 56, C.coralDark);
  ctx.restore();
  box(ctx, 66, 66, 948, screenH, 40, C.screen);
  write(ctx, r.headline[0], 540, 144, 860, { size: 52, color: C.cream, align: "center" });
  write(ctx, r.headline[1], 540, 252, 880, { size: 96, color: C.mustard, align: "center" });
  write(ctx, r.headline[2], 540, 364, 880, { size: 92, color: C.mint, align: "center" });
  box(ctx, 72, slotY, 936, 28, 14, C.screen);

  // 紙
  const { x: px, w: pw, pad } = PAPER;
  const L = px + pad;
  const R = px + pw - pad;
  ctx.beginPath();
  ctx.moveTo(px, paperTop);
  ctx.lineTo(px + pw, paperTop);
  ctx.lineTo(px + pw, paperTop + paperH - 22);
  const teeth = 26;
  for (let i = 1; i <= teeth; i++) ctx.lineTo(px + pw - (pw / teeth) * i, paperTop + paperH - (i % 2 ? 0 : 22));
  ctx.closePath();
  ctx.fillStyle = "#FFFDF7";
  ctx.fill();
  const shade = ctx.createLinearGradient(0, paperTop, 0, paperTop + 26);
  shade.addColorStop(0, "rgba(31,51,41,.28)");
  shade.addColorStop(1, "rgba(31,51,41,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(px, paperTop, pw, 26);

  let y = paperTop;
  const row = ({ label, value, note }: Row) => {
    y += ROW;
    const v = write(ctx, value, R, y, 420, { size: 44, align: "right" });
    const l = write(ctx, label, L, y, 420, { size: 44 });
    if (note) write(ctx, note, L + l + 18, y, R - L - l - v - 44, { size: 33, weight: 500, color: "#5B675F" });
  };
  const rule = () => {
    y += 34;
    dashes(ctx, y);
    y += 4;
  };

  write(ctx, SHOP_NAME, 540, y + 80, pw - 100, { size: 56, align: "center" });
  write(ctx, SHOP_BRANCH, 540, y + 124, pw - 100, { size: 33, weight: 500, color: "#5B675F", align: "center" });
  y += 148;
  dashes(ctx, y);
  y += 2;
  r.goods.forEach(row);
  y += 78;
  write(ctx, "合計", L, y, 300, { size: 50 });
  write(ctx, `${r.total} 元`, R, y, 400, { size: 64, align: "right" });
  if (r.planned) {
    y += 48;
    write(ctx, "本來只要", L, y, 300, { size: 36, weight: 500, color: "#5B675F" });
    write(ctx, `${r.planned} 元`, R, y, 400, { size: 36, weight: 500, color: "#5B675F", align: "right" });
  }
  rule();
  r.trip.forEach(row);
  if (r.extras.length) {
    rule();
    y += 44;
    write(ctx, "順便得到", L, y, 400, { size: 33, weight: 500, color: "#5B675F" });
    r.extras.forEach(row);
  }
  rule();
  write(ctx, r.title, 540, y + 84, pw - 90, { size: 72, color: "#B4431F", align: "center" });
  comment.forEach((line, i) => write(ctx, line, 540, y + 142 + i * COMMENT, pw - 90, { size: 38, align: "center" }));
  y += (comment.length - 1) * COMMENT;
  write(ctx, "本店不存在，收據不能報帳。", 540, y + 198, pw - 90, { size: 32, weight: 500, color: "#5B675F", align: "center" });

  // 後面的人
  ctx.drawImage(people, 0, lineupTop, W, 240);
  for (const c of pets) if (c) ctx.drawImage(c.img, c.x, lineupTop + c.y, c.w, c.h);
  ctx.fillStyle = C.wood;
  ctx.fillRect(0, lineupTop + LINEUP - 6, W, 18);
  ctx.fillStyle = C.green;
  ctx.fillRect(0, lineupTop + LINEUP + 12, W, FOOT);
  write(ctx, GAME_TITLE, 44, H - 30, 480, { size: 42, color: C.cream });
  write(ctx, GAME_URL.replace("https://", ""), W - 44, H - 30, 540, { size: 34, color: C.cream, align: "right" });

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("存不成圖"))), "image/png"));
}
