// 四張貓插圖，和「哪隻貓用哪張圖」。要換對應，只改下面 HOUSE_CATS 的右邊，再跑一次 node scripts/cat-sitter-images.mjs。

export const COATS = {
  ragdoll: { label: "白灰長毛", src: "/images/cat-sitter/ragdoll.webp" },
  tabby: { label: "棕色虎斑", src: "/images/cat-sitter/tabby.webp" },
  orange: { label: "橘白", src: "/images/cat-sitter/orange.webp" },
  cream: { label: "奶油色", src: "/images/cat-sitter/cream.webp" },
} as const;
export type CoatId = keyof typeof COATS;
export const COAT_IDS = Object.keys(COATS) as CoatId[];

/** 暫定的對應，四隻各是什麼花色還沒確認過 */
export const HOUSE_CATS = {
  蠻尼: "ragdoll",
  小加: "tabby",
  柚子: "orange",
  阿黏: "cream",
} as const satisfies Record<string, CoatId>;
