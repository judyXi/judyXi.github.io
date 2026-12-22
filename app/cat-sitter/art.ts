// 畫圖要用的貓：有照片用照片，沒有就用插圖。讀過的留著，換一張就換一個網址，不會拿到別隻的。
import { COATS, COAT_IDS, type CoatId } from "./cats";
import type { Art } from "./draw";
import { openImage } from "./photo";

const drawn = new Map<CoatId, Promise<Art>>();
const shot = new Map<string, Promise<Art>>();

/** 插圖載不到時（斷網又還沒讀過）用一塊素色，交接內容照樣印得出來 */
function plain(): Art {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 8;
  const c = cv.getContext("2d");
  if (c) {
    c.fillStyle = "#F9CFA9";
    c.fillRect(0, 0, 8, 8);
  }
  return { img: cv, w: 8, h: 8, drawn: true };
}

export function coatArt(id: CoatId): Promise<Art> {
  let p = drawn.get(id);
  if (!p) {
    p = openImage(COATS[id].src).then(({ img, w, h }) => ({ img, w, h, drawn: true }));
    drawn.set(id, p);
    p.catch(() => drawn.delete(id)); // 下次連上網再讀一次
  }
  return p.catch(plain);
}

export function photoArt(url: string): Promise<Art> {
  let p = shot.get(url);
  if (!p) {
    p = openImage(url).then(({ img, w, h }) => ({ img, w, h, drawn: false }));
    shot.set(url, p);
    p.catch(() => shot.delete(url));
  }
  return p;
}
export const dropArt = (url: string) => void shot.delete(url);

/** 先把四張插圖讀起來，等一下斷網也畫得出來 */
export const warmUp = () => Promise.all(COAT_IDS.map(coatArt));
