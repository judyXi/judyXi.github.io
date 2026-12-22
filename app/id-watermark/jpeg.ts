// 只看 JPEG 檔案結構，不看畫面內容。存檔前把用不到的附加資料拿掉，再檢查一次。
// 瀏覽器重新存出來的圖本來就不會帶原照片的拍攝資訊；這裡是第二道，確保檔案裡只有畫面。

export type Segment = { marker: number; start: number; end: number };

const isSof = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;

/** 走過整個檔案，列出每一段。tail 是圖片結束之後還剩下的位元組數 */
export function readJpeg(b: Uint8Array): { segments: Segment[]; tail: number; width: number; height: number } {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error("不是 JPEG");
  const segments: Segment[] = [];
  let width = 0;
  let height = 0;
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) throw new Error(`第 ${i} 個位元組不是段落開頭`);
    while (b[i + 1] === 0xff) i++;
    const marker = b[i + 1];
    if (marker === 0xd9) {
      segments.push({ marker, start: i, end: i + 2 });
      return { segments, tail: b.length - (i + 2), width, height };
    }
    const size = (b[i + 2] << 8) | b[i + 3];
    if (!(size >= 2)) throw new Error("段落長度不對");
    let end = i + 2 + size;
    if (isSof(marker)) {
      height = (b[i + 5] << 8) | b[i + 6];
      width = (b[i + 7] << 8) | b[i + 8];
    }
    if (marker === 0xda) {
      // 影像資料一直到下一個真正的段落標記；FF00 是跳脫、FFD0–D7 是重新同步
      while (end < b.length && !(b[end] === 0xff && b[end + 1] !== 0 && b[end + 1] !== 0xff && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++;
    }
    segments.push({ marker, start: i, end });
    i = end;
  }
  throw new Error("圖片沒有結尾");
}

/** 附加資料：APP0–15 和註解。APP14 是顏色格式，拿掉有些圖會變色，所以留著 */
const isExtra = (m: number) => ((m >= 0xe0 && m <= 0xef && m !== 0xee) || m === 0xfe);

// 最小的 JFIF 開頭，沒有縮圖
const JFIF = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];

export function stripJpeg(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const { segments } = readJpeg(b);
  const keep = segments.filter((s) => !isExtra(s.marker));
  const out = new Uint8Array(2 + JFIF.length + keep.reduce((n, s) => n + s.end - s.start, 0));
  out.set([0xff, 0xd8]);
  out.set(JFIF, 2);
  let at = 2 + JFIF.length;
  for (const s of keep) {
    out.set(b.subarray(s.start, s.end), at);
    at += s.end - s.start;
  }
  return out;
}

/** 檔案裡除了畫面還有沒有別的東西；沒有就回傳空陣列 */
export function findLeftovers(b: Uint8Array): string[] {
  const { segments, tail } = readJpeg(b);
  const bad = segments
    .filter((s, i) => isExtra(s.marker) && !(i === 0 && s.marker === 0xe0 && s.end - s.start === JFIF.length))
    .map((s) => `附加資料 ${s.marker.toString(16).toUpperCase()}`);
  if (segments.filter((s) => isSof(s.marker)).length !== 1) bad.push("不只一張圖");
  if (tail) bad.push(`結尾多了 ${tail} 個位元組`);
  return bad;
}
