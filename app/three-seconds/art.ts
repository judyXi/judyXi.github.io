// 這一頁用到的圖。都是同一套色塊插畫，放在 public/images/three-seconds/。
import type { LevelId } from "./levels";

const DIR = "/images/three-seconds/";
/** 大致照關卡順序排 */
export const ART = [
  "arm", "peek", "boba", "truck", "bag", "aunt", "hand-hong", "tank", "floral", "boxers", "uniform", "towel", "boss", "mug", "cushion",
  "mosquito", "nail-calm", "nail-sleep", "nail-side", "nail-angry", "paw", "clipper", "soup", "herb", "slipper", "hand-aunt", "fish",
  "kettle", "ac", "cat-sit", "cat-wet", "scooter-a", "scooter-b", "scooter-c", "helmet", "plant",
  "cat-idle", "cat-yay", "cat-oops", "cat-flat", "cat-hero",
] as const;
export type ArtName = (typeof ART)[number];
export const artSrc = (n: ArtName) => `${DIR}${n}.webp`;

/** 每一關會畫到的圖。圖還沒到齊的關，先不抽到它 */
export const USES: Record<LevelId, readonly ArtName[]> = {
  straw: ["boba", "arm"], lift: ["boss", "arm"], rain: ["tank", "floral", "boxers", "uniform", "towel", "cat-idle", "cat-yay", "cat-wet"],
  moz: ["mosquito", "paw"], herb: ["soup", "herb", "arm", "cat-oops"],
  dont: ["boss", "arm"], tile: ["slipper"], noodle: ["kettle"], typhoon: ["cat-idle", "cat-yay", "cat-oops"], cup: ["peek", "mug", "cushion", "arm"],
  truck: ["truck", "bag", "arm", "scooter-b", "scooter-c"], bill: ["soup", "fish", "hand-aunt", "arm"], drip: ["ac", "cat-sit", "cat-wet", "cat-yay"],
  hong: ["aunt", "hand-hong", "arm"], nail: ["nail-calm", "nail-sleep", "nail-side", "nail-angry", "paw", "clipper"],
  find: ["peek", "helmet", "plant", "boba", "scooter-a", "scooter-b", "scooter-c"],
};
/** 按「開始」以前一定要到的：關和關中間的畫面，加上第一關。這幾張也夠玩踩地磚和等颱風假 */
export const FIRST: readonly ArtName[] = [...new Set<ArtName>(["slipper", "cat-idle", "cat-yay", "cat-oops", ...USES.straw])];

const here = new Map<ArtName, HTMLImageElement>();
const coming = new Map<ArtName, Promise<HTMLImageElement | null>>();
/** 抓一張圖，抓不到就回 null，下次再試 */
export function load(n: ArtName): Promise<HTMLImageElement | null> {
  let p = coming.get(n);
  if (!p) {
    p = (async () => {
      const img = new Image();
      img.src = artSrc(n);
      try {
        await img.decode();
        here.set(n, img);
        return img;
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
export const hasArt = (id: LevelId) => USES[id].every((n) => here.has(n));
/** 剩下的圖照 USES 的順序抓，一次四張。全部一起抓的話，慢的網路會每一張都很晚才到 */
export async function loadRest() {
  const list = [...new Set<ArtName>([...Object.values(USES).flat(), ...ART])];
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let n = list.shift(); n; n = list.shift()) await load(n);
  }));
}
