// 這一頁用到的圖。都是同一套色塊插畫，放在 public/images/bento-fate/。
import { DISH_IDS, POSTER, RICE_IDS, type DishId } from "./dishes";

const DIR = "/images/bento-fate/";
export const MOODS = ["idle", "ok", "side", "shock", "write"] as const;
export type Mood = (typeof MOODS)[number];
export const QUEUE = ["wait-orange", "wait-grey", "wait-calico", "wait-black"] as const;
export const ART = [
  ...DISH_IDS, "tongs", "ladle", "sauce", "boss-hero", "boss-look", "boss-idle", "boss-ok", "boss-side", "boss-shock", "boss-write", ...QUEUE, ...RICE_IDS,
] as const;
export type ArtName = (typeof ART)[number];
export const artSrc = (n: ArtName) => `${DIR}${n}.webp`;

/** 按「開始」以前一定要到的，不管今天賣哪八樣 */
export const NEED: readonly ArtName[] = ["tongs", "boss-idle"];
/** 網頁一打開就先抓：開頭那張、阿姨和夾子。賣哪八樣要等程式抽，抽到了馬上抓 */
export const FIRST: readonly ArtName[] = ["boss-hero", ...POSTER, ...NEED];
/** 夾到一半就會用到的 */
const SOON: readonly ArtName[] = ["ladle", "sauce", "boss-ok", "boss-look", "boss-side", ...QUEUE, "boss-shock", "boss-write"];

const here = new Map<ArtName, HTMLImageElement>();
const coming = new Map<ArtName, Promise<HTMLImageElement | null>>();
/** 抓一張圖，抓不到就回 null，下次再試 */
export function load(n: ArtName): Promise<HTMLImageElement | null> {
  let p = coming.get(n);
  if (!p) {
    p = (async () => {
      const im = new Image();
      im.src = artSrc(n);
      try {
        await im.decode();
        here.set(n, im);
        return im;
      } catch {
        coming.delete(n);
        return null;
      }
    })();
    coming.set(n, p);
  }
  return p;
}
/** 已經到了的圖。還沒到就先不畫 */
export const art = (n: ArtName) => here.get(n) ?? null;
export const hasDish = (d: DishId) => here.has(d);
/** 剩下的一次抓四張，先抓馬上會用到的。全部一起抓的話，慢的網路會每一張都很晚才到 */
export async function loadRest(next: readonly DishId[] = []) {
  const list = [...new Set<ArtName>([...SOON, ...next, ...ART])];
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let n = list.shift(); n; n = list.shift()) await load(n);
  }));
}
