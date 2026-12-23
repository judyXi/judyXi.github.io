// 給櫃台看的小抄圖：在自己的手機上用 canvas 畫，不上傳，斷網也畫得出來。
// 這裡只拿得到 Slip（張數和加總），名字和每包多少傳不進來。
import { CAT, NOTE_COLOR } from "./art";
import { NOTE_NAME, TOOL_TITLE, yuan, type Slip } from "./money";

export const SIZE = { w: 1080, h: 1350 };
export const FILE_NAME = "換鈔小抄.png";
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const INK = "#3A1512", SOFT = "#7A4A42", RED = "#A92820";

type Ctx = CanvasRenderingContext2D;

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** 寫一行字，太寬就縮小。回傳實際寬度 */
function write(c: Ctx, s: string, x: number, y: number, px: number, o: { max?: number; color?: string; align?: CanvasTextAlign; weight?: number } = {}) {
  let size = px;
  const set = () => { c.font = `${o.weight ?? 700} ${size}px ${FONT}`; };
  set();
  while (o.max && size > 20 && c.measureText(s).width > o.max) {
    size -= 2;
    set();
  }
  c.fillStyle = o.color ?? INK;
  c.textAlign = o.align ?? "left";
  c.textBaseline = "alphabetic";
  c.fillText(s, x, y);
  return c.measureText(s).width;
}

export function drawSlip(slip: Slip, cat: HTMLImageElement | null): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE.w;
  canvas.height = SIZE.h;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#F6C4B2";
  c.fillRect(0, 0, SIZE.w, SIZE.h);

  const x = 56, w = SIZE.w - x * 2, top = 236, bottom = SIZE.h - 56;
  c.fillStyle = "#E3A08C";
  box(c, x + 10, top + 14, w, bottom - top, 28);
  c.fill();
  c.fillStyle = "#FFFDF6";
  box(c, x, top, w, bottom - top, 28);
  c.fill();

  write(c, "麻煩換新鈔", x, 172, 104, { color: RED, max: 620 });
  if (cat) {
    const cw = 330, ch = (cw * CAT.h) / CAT.w;
    c.drawImage(cat, SIZE.w - x - cw - 26, top - cw * (CAT.edge / CAT.w), cw, ch);
  }

  // 中間：每種鈔票一列。只有一種時字就大一點
  const left = x + 48, right = x + w - 48, from = top + 74, to = bottom - 268;
  const row = Math.min(240, (to - from) / slip.rows.length);
  const start = from + (to - from - row * slip.rows.length) / 2;
  slip.rows.forEach((r, i) => {
    const mid = start + row * (i + 0.5);
    const color = NOTE_COLOR[r.note];
    if (i) {
      c.strokeStyle = "#E9CFC4";
      c.lineWidth = 3;
      c.setLineDash([12, 12]);
      c.beginPath();
      c.moveTo(left, mid - row / 2);
      c.lineTo(right, mid - row / 2);
      c.stroke();
      c.setLineDash([]);
    }
    c.fillStyle = color.bg;
    box(c, left, mid - 68, 272, 136, 12);
    c.fill();
    c.strokeStyle = color.edge;
    c.lineWidth = 5;
    c.stroke();
    write(c, String(r.note), left + 136, mid + 14, 84, { color: color.ink, align: "center" });
    write(c, NOTE_NAME[r.note], left + 136, mid + 54, 30, { color: color.ink, align: "center" });
    const unit = write(c, "張", right, mid + 40, 64, { align: "right" });
    write(c, yuan(r.count), right - unit - 24, mid + 48, 156, { align: "right", max: right - unit - 24 - (left + 272 + 30) });
  });

  c.strokeStyle = INK;
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(left, bottom - 226);
  c.lineTo(right, bottom - 226);
  c.stroke();
  write(c, `一共 ${yuan(slip.sheets)} 張`, left, bottom - 134, 58, { max: 380 });
  write(c, `${yuan(slip.cash)} 元`, right, bottom - 130, 84, { align: "right", color: RED, max: w - 96 - 400 });
  write(c, `${TOOL_TITLE}　judyxi.github.io/red-envelope`, SIZE.w / 2, bottom - 40, 28, { align: "center", color: SOFT, weight: 500, max: w - 96 });
  return canvas;
}

let cat: Promise<HTMLImageElement | null> | null = null;
/** 貓的圖。載不到就畫沒有貓的，小抄一定出得來 */
function loadCat() {
  cat ??= (async () => {
    const img = new Image();
    img.src = CAT.src("calm");
    const got = await Promise.race([img.decode().then(() => img, () => null), new Promise<null>((ok) => setTimeout(() => ok(null), 2500))]);
    if (!got) cat = null; // 這次沒載到，下次再試
    return got;
  })();
  return cat;
}

/** 字型沒到就用手機內建的字，最多等 2.5 秒 */
const loadFonts = (text: string) =>
  Promise.race([
    Promise.all([500, 700].map((w) => document.fonts.load(`${w} 40px "Noto Sans TC"`, text))).catch(() => null),
    new Promise((ok) => setTimeout(ok, 2500)),
  ]);

const WORDS = `麻煩換新鈔千五百元張一共0123456789,judyxi.github.io/red-envelope${TOOL_TITLE}`;
/** 有第一包金額時就先把圖和字抓好，到銀行沒網路也畫得出來 */
export function warmUp() {
  void loadCat();
  void loadFonts(WORDS);
}

export type Made = { src: string; blob: Blob };
export async function makeSlip(slip: Slip): Promise<Made> {
  const [img] = await Promise.all([loadCat(), loadFonts(WORDS)]);
  const canvas = drawSlip(slip, img);
  const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no blob"))), "image/png"));
  // 畫面上的圖用 data 網址，手機長按才存得到；下載用 blob
  const src = canvas.toDataURL("image/png");
  canvas.width = canvas.height = 0; // 舊 iPhone 的畫布記憶體很小，用完就還
  return { src, blob };
}
