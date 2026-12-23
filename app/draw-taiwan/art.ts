// 這一頁用到的圖。都是同一套色塊插畫，放在 public/images/draw-taiwan/。
import { SHAPE_IDS, type ShapeId } from "./game";

const DIR = "/images/draw-taiwan/";
export type CatLook = "float" | "shock" | "proud" | "draw";
export const catSrc = (k: CatLook) => `${DIR}cat-${k}.webp`;
export const shapeSrc = (k: ShapeId) => `${DIR}${k}.webp`;
/** 泳圈貓三張圖都是這個大小 */
export const CAT_SIZE = { w: 563, h: 560 } as const;

export const FIRST = [catSrc("draw"), catSrc("float")];
export const LATER = [catSrc("shock"), catSrc("proud"), ...SHAPE_IDS.map(shapeSrc)];

const cache = new Map<string, Promise<HTMLImageElement | null>>();
/** 抓一張圖，抓不到就回 null，下次再試 */
export function load(src: string, later = false): Promise<HTMLImageElement | null> {
  let p = cache.get(src);
  if (!p) {
    p = (async () => {
      const img = new Image();
      // 結果頁才用到的，不要跟現在要用的搶網路
      if (later) img.fetchPriority = "low";
      img.src = src;
      try {
        await img.decode();
        return img;
      } catch {
        cache.delete(src);
        return null;
      }
    })();
    cache.set(src, p);
  }
  return p;
}

/** 開頭那座貓畫的島：有點像，又不太像。線的最後一點在筆尖上 */
export const DOODLE =
  "M176 92C196 60 236 34 276 30C312 26 334 40 330 66C326 92 306 104 304 128C302 160 312 190 296 226C284 254 268 276 262 304C258 318 248 316 244 302C238 280 214 268 200 240C184 206 180 176 170 150C164 130 164 110 176 92Z";
