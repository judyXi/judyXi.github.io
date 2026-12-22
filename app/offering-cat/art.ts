// 這一頁用到的圖。都是同一套色塊插畫，放在 public/images/offering-cat/。
import { DISH_IDS, type DishId } from "./lines";

const DIR = "/images/offering-cat/";
export const AMA = ["pray", "talk", "hint", "look", "shout", "phone", "joy"] as const;
export type AmaLook = (typeof AMA)[number];
export const CAT = ["sneak", "still", "lucky", "full", "sulk", "polite"] as const;
export type CatLook = (typeof CAT)[number];

export const amaSrc = (k: AmaLook) => `${DIR}ama-${k}.webp`;
export const catSrc = (k: CatLook) => `${DIR}cat-${k}.webp`;
export const dishSrc = (d: DishId) => `${DIR}dish-${d}.webp`;
export const ARM_SRC = `${DIR}arm.webp`;
export const AGONG_SRC = `${DIR}agong.webp`;

/** 睜眼那張圖沒有畫黑眼珠，位置在這裡（佔圖寬、圖高的比例），畫面上自己放，才能盯著那隻手看 */
export const EYES = { x: [0.4283, 0.5666], y: 0.2907 } as const;

/** 開始前就要到齊的：少了這些，第一次睜眼會閃一下空白 */
export const FIRST = [amaSrc("pray"), amaSrc("talk"), amaSrc("hint"), amaSrc("look"), catSrc("sneak"), catSrc("still"), catSrc("lucky"), ARM_SRC, dishSrc("chicken"), dishSrc("fish"), dishSrc("orange")];
export const LATER = [
  ...AMA.map(amaSrc), ...CAT.map(catSrc), AGONG_SRC, ...DISH_IDS.map(dishSrc),
].filter((s) => !FIRST.includes(s));

const cache = new Map<string, Promise<HTMLImageElement | null>>();
/** 抓一張圖，抓不到就回 null，下次再試 */
export function load(src: string): Promise<HTMLImageElement | null> {
  let p = cache.get(src);
  if (!p) {
    p = (async () => {
      const img = new Image();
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
