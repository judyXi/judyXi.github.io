// 把排好的假畫成一張圖，在瀏覽器裡畫，不上傳。
import { dateOf, holidayName, label, range, spanText, weekChar } from "./calendar";
import { lengthOf, type Break } from "./plan";
import { IMG } from "./parts";

const W = 1080;
const PAD = 72;
/** 自己排的可能切成很多段，畫到這裡為止 */
const MAX_ROWS = 12;
const INK = "#2B2118";
const COLOR = { leave: "#A93A18", off: "#2F6B4F", week: "#FFF6E6" };

const load = (name: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => no(new Error(name));
    img.src = `${IMG}/${name}`;
  });

export function headline(breaks: Break[]): [string, string] {
  const used = breaks.reduce((n, b) => n + b.leaves.length, 0);
  const total = breaks.reduce((n, b) => n + lengthOf(b), 0);
  return breaks.length > 1 ? [`請 ${used} 天，躺 ${breaks.length} 次`, `加起來 ${total} 天`] : [`請 ${used} 天，躺 ${total} 天`, ""];
}

/** 字太長就縮小，不讓它跑出去 */
function text(g: CanvasRenderingContext2D, font: string, s: string, x: number, y: number, size: number, max: number, weight = 700) {
  let px = size;
  do g.font = `${weight} ${px}px ${font}`;
  while (g.measureText(s).width > max && (px -= 1) > 14);
  g.fillText(s, x, y);
}

export async function drawPlan(breaks: Break[]): Promise<{ blob: Blob; high: number }> {
  const [head, body, tail] = await Promise.all(["cat-head.webp", "cat-body.webp", "cat-tail.webp"].map(load));
  const font = getComputedStyle(document.body).fontFamily;
  await document.fonts?.load(`700 60px ${font}`, "請天躺").catch(() => undefined);
  const [title, sub] = headline(breaks);
  const rows = breaks.slice(0, MAX_ROWS);
  const small = rows.length > 3;
  // 高度跟著段數走：一段是方形，段數多就變長
  const each = rows.length === 1 ? 600 : small ? 200 : 400;
  const top = sub ? 340 : 300;
  const bottom = top + each * rows.length + (breaks.length > MAX_ROWS ? 40 : 0);
  const H = bottom + 160;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (!g) throw new Error("no canvas");
  g.fillStyle = "#F6D9BE";
  g.fillRect(0, 0, W, H);
  g.textBaseline = "alphabetic";
  g.fillStyle = INK;

  text(g, font, "我的 2027 連假", PAD, 118, 38, W - PAD * 2, 500);
  text(g, font, title, PAD, 236, 104, W - PAD * 2);
  if (sub) text(g, font, sub, PAD, 300, 44, W - PAD * 2, 500);

  const full = W - PAD * 2;
  rows.forEach((b, i) => {
    const n = lengthOf(b);
    const y = top + i * each;
    const cell = Math.min(small ? 46 : 74, full / n);
    const w = cell * n;
    // 一列裡面：貓、日期格、兩行字
    const textH = small ? 58 : 110;
    const boxH = Math.min(cell * 1.35, 78);
    const catH = Math.min(w / 3.3, small ? 66 : 200);
    const catY = y + (each - textH - boxH - catH) / 2;
    const hw = (head.width / head.height) * catH;
    const tw = (tail.width / tail.height) * catH;
    g.drawImage(body, PAD + hw - 1, catY, w - hw - tw + 2, catH);
    g.drawImage(head, PAD, catY, hw, catH);
    g.drawImage(tail, PAD + w - tw, catY, tw, catH);
    const by = catY + catH;
    range(b.start, b.end).forEach((d, k) => {
      const leave = b.leaves.includes(d);
      const off = !leave && holidayName(d);
      g.fillStyle = leave ? COLOR.leave : off ? COLOR.off : COLOR.week;
      g.fillRect(PAD + k * cell + 1, by, cell - 2, boxH);
      g.fillStyle = leave || off ? "#FFFFFF" : INK;
      g.textAlign = "center";
      const mid = PAD + k * cell + cell / 2;
      if (cell >= 26) {
        g.font = `500 ${Math.min(22, cell * 0.42)}px ${font}`;
        g.fillText(leave ? "請" : weekChar(d), mid, by + boxH * 0.4);
        g.font = `700 ${Math.min(30, cell * 0.52)}px ${font}`;
        g.fillText(String(dateOf(d)), mid, by + boxH * 0.86);
      }
      g.textAlign = "left";
    });
    g.fillStyle = INK;
    const size = small ? 28 : 40;
    const line1 = `${spanText(b.start, b.end)}，連休 ${n} 天`;
    const line2 = `請 ${b.leaves.map((d) => label(d, false)).join("、")}`;
    if (small) text(g, font, `${line1}　${line2}`, PAD, by + boxH + 38, size, full, 500);
    else {
      text(g, font, line1, PAD, by + boxH + 56, size, full);
      text(g, font, line2, PAD, by + boxH + 102, 32, full, 500);
    }
  });
  g.fillStyle = INK;
  if (breaks.length > MAX_ROWS) text(g, font, `還有 ${breaks.length - MAX_ROWS} 段沒畫出來`, PAD, bottom, 28, full, 500);
  text(g, font, "放假日照人事總處公告，請假日是推算的", PAD, H - 88, 28, full, 500);
  text(g, font, "judyxi.github.io/long-weekend", PAD, H - 48, 28, full, 500);
  return new Promise((ok, no) => c.toBlob((blob) => (blob ? ok({ blob, high: H }) : no(new Error("empty"))), "image/png"));
}
