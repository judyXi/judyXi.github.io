// 讀照片、存成品、存完自己打開檢查。全部在這台裝置的瀏覽器裡做，沒有任何一行會連網。
import { findLeftovers, stripJpeg } from "./jpeg";
import { drawScene, fitPhoto, outSize, probePoints, type Scene } from "./scene";

export type Photo = {
  /** 原尺寸（太大時縮到手機撐得住的大小） */
  full: HTMLCanvasElement;
  /** 預覽用的小圖，手指畫的時候才跟得上 */
  small: HTMLCanvasElement;
  w: number;
  h: number;
  /** 存出來會比原照片小 */
  shrunk: boolean;
};

export class PhotoError extends Error {}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new PhotoError("記憶體不夠，先關掉幾個分頁再試一次。");
  return [c, ctx];
}

/** 立刻還給系統，不等瀏覽器自己回收。手機的畫布記憶體很有限 */
export function freeCanvas(c: HTMLCanvasElement) {
  c.width = 0;
  c.height = 0;
}

export function freePhoto(p: Photo | null) {
  if (!p) return;
  freeCanvas(p.full);
  freeCanvas(p.small);
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  return img;
}

/** 有些手機記憶體不夠時不會報錯，只會畫出一片空白，所以要看一眼右下角有沒有真的畫上去 */
function isPainted(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  return ctx.getImageData(w - 1, h - 1, 1, 1).data[3] === 255;
}

export async function toPhoto(img: HTMLImageElement): Promise<Photo> {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (!nw || !nh) throw new PhotoError("這張圖讀不到大小，換一張試試。");
  for (const shrink of [1, 0.7, 0.5]) {
    const { w, h, scale } = fitPhoto(nw, nh, shrink);
    try {
      const [full, ctx] = makeCanvas(w, h);
      ctx.fillStyle = "#fff"; // 透明的地方補白
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);
      if (!isPainted(ctx, w, h)) {
        freeCanvas(full);
        continue;
      }
      const k = Math.min(1, 1600 / Math.max(w, h));
      const [small, sctx] = makeCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
      sctx.imageSmoothingQuality = "high";
      sctx.drawImage(full, 0, 0, small.width, small.height);
      return { full, small, w, h, shrunk: scale < 1 };
    } catch (e) {
      if (shrink === 0.5) throw e;
    }
  }
  throw new PhotoError("這張照片太大，這台裝置放不下。先截圖再選，會小很多。");
}

export async function openPhoto(file: File): Promise<Photo> {
  if (!file.size) throw new PhotoError("這個檔案是空的，換一張試試。");
  const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (file.type && !file.type.startsWith("image/")) {
    throw new PhotoError(
      file.type === "application/pdf" ? "這裡只收照片，不收 PDF。把那一頁截圖，再選截圖就可以。" : "這個不是照片，換一張試試。",
    );
  }
  const url = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await loadImage(url);
    } catch {
      throw new PhotoError(
        heic
          ? "這是 iPhone 的 HEIC 格式，這個瀏覽器打不開。把照片截圖，再選截圖就可以。"
          : "這張打不開，檔案可能壞了，或是格式比較少見。把它截圖，再選截圖試試。",
      );
    }
    return await toPhoto(img);
  } finally {
    // 原檔讀完就放掉，後面用的都是重新畫過的像素
    URL.revokeObjectURL(url);
  }
}

/** 內建的假證件（SVG 文字）也走同一條路 */
export async function openSvg(svg: string): Promise<Photo> {
  return toPhoto(await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`));
}

// ─── 存檔 ─────────────────────────────────────────────
export type Result = { file: File; url: string; w: number; h: number; covered: boolean };

export class CheckError extends Error {}

function toJpeg(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((ok, no) => {
    c.toBlob((b) => (b ? ok(b) : no(new PhotoError("圖存不出來，記憶體可能不夠。關掉幾個分頁再試一次。"))), "image/jpeg", 0.92);
  });
}

const CELL = 8; // 每個抽查點看 8×8 個像素
const COLS = 64;

/** 把存好的檔案重新打開，看黑框底下是不是真的全黑 */
function checkCovered(img: HTMLImageElement, scene: Scene): boolean {
  const pts = probePoints(scene, CELL / 2 + 1);
  if (!pts.length) return true;
  const rows = Math.ceil(pts.length / COLS);
  const c = document.createElement("canvas");
  c.width = COLS * CELL;
  c.height = rows * CELL;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.imageSmoothingEnabled = false;
  pts.forEach(([x, y], i) => {
    ctx.drawImage(img, Math.round(x) - CELL / 2, Math.round(y) - CELL / 2, CELL, CELL, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL);
  });
  let ok = true;
  for (let i = 0; i < pts.length && ok; i++) {
    const d = ctx.getImageData((i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL).data;
    // JPEG 壓縮會有一點點誤差，不會到 40
    for (let p = 0; p < d.length; p += 4) if (d[p] > 40 || d[p + 1] > 40 || d[p + 2] > 40 || d[p + 3] !== 255) ok = false;
  }
  freeCanvas(c);
  return ok;
}

/** 整張縮小後跟畫面上的比一比。有些瀏覽器的隱私設定會偷偷把存出來的圖換成雜訊 */
function checkSame(img: HTMLImageElement, small: ImageData): boolean {
  const { width: w, height: h } = small;
  const [c, ctx] = makeCanvas(w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  const a = ctx.getImageData(0, 0, w, h).data;
  freeCanvas(c);
  const b = small.data;
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return diff / (w * h * 3) < 6;
}

function shrinkTo(source: CanvasImageSource, w: number, h: number): ImageData {
  const k = 240 / Math.max(w, h);
  const [c, ctx] = makeCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  freeCanvas(c);
  return d;
}

export async function bake(photo: Photo, scene: Scene, name: string): Promise<Result> {
  const { w, h } = outSize(scene.w, scene.h, scene.turn);
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  drawScene(ctx, photo.full, scene);
  let bytes: Uint8Array<ArrayBuffer>;
  let seen: ImageData;
  try {
    seen = shrinkTo(canvas, w, h);
    bytes = stripJpeg(new Uint8Array(await (await toJpeg(canvas)).arrayBuffer()));
  } finally {
    freeCanvas(canvas);
  }
  const file = new File([bytes], name, { type: "image/jpeg" });
  const url = URL.createObjectURL(file);
  try {
    if (findLeftovers(bytes).length) throw new CheckError("leftovers");
    const img = await loadImage(url);
    if (img.naturalWidth !== w || img.naturalHeight !== h || !checkSame(img, seen) || !checkCovered(img, scene)) throw new CheckError("pixels");
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return { file, url, w, h, covered: scene.marks.length > 0 };
}
