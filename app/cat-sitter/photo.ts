// 讀照片：縮小、重新畫過一次，拍攝地點和時間就不會跟著圖出去。全部在這台裝置做。
export class PhotoError extends Error {}

/** 夠 A4 用，又不會塞爆手機 */
const LONG = 1600;

function decode(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  return img.decode().then(() => img);
}

export async function readPhoto(file: File): Promise<Blob> {
  if (!file.size) throw new PhotoError("這個檔案是空的，換一張試試。");
  if (file.type && !file.type.startsWith("image/")) throw new PhotoError("這個不是照片，換一張試試。");
  const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  const url = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await decode(url);
    } catch {
      throw new PhotoError(heic ? "這個瀏覽器打不開 iPhone 的 HEIC 照片。把照片截圖，再選截圖就可以。" : "這張打不開。把照片截圖，再選截圖試試。");
    }
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) throw new PhotoError("這張讀不到大小，換一張試試。");
    const k = Math.min(1, LONG / Math.max(w, h));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(w * k));
    cv.height = Math.max(1, Math.round(h * k));
    const c = cv.getContext("2d");
    if (!c) throw new PhotoError("記憶體不夠，先關掉幾個分頁再試一次。");
    c.fillStyle = "#fff"; // 去背圖透明的地方補白
    c.fillRect(0, 0, cv.width, cv.height);
    c.imageSmoothingQuality = "high";
    c.drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/jpeg", 0.9));
    cv.width = cv.height = 0;
    if (!blob) throw new PhotoError("照片存不進來，先關掉幾個分頁再試一次。");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type Loaded = { img: HTMLImageElement; w: number; h: number; url: string };
export async function openImage(url: string): Promise<Loaded> {
  const img = await decode(url);
  return { img, w: img.naturalWidth, h: img.naturalHeight, url };
}
