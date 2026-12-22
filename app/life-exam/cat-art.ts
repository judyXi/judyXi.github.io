// 監考貓的三種表情，還有換圖片的地方。
export type Mood = "calm" | "pleased" | "stunned";

/**
 * 換貓：三張圖放進 public/images/life-exam/，把下面的 null 換成
 *   { calm: "/images/life-exam/cat-calm.webp", pleased: "…", stunned: "…", w: 960, h: 728, edge: 660 }
 * w、h 是圖的大小（三張要一樣大，透明底）。edge 是紙的上緣壓在圖上第幾個像素，那條線以下只畫腳掌。
 * 換完跑 node scripts/life-exam-images.mjs，分享縮圖也會用新的貓。null 就用程式畫的那隻。
 */
export type CatArt = Record<Mood, string> & { w: number; h: number; edge: number };
export const CAT_ART: CatArt | null = {
  calm: "/images/life-exam/cat-calm.webp",
  pleased: "/images/life-exam/cat-pleased.webp",
  stunned: "/images/life-exam/cat-stunned.webp",
  w: 786,
  h: 731,
  edge: 529,
};
