// 四張貓插圖，和「哪隻貓用哪張圖」。要換對應，只改下面 HOUSE_CATS 的右邊，再跑一次 node scripts/cat-sitter-images.mjs。

export const COATS = {
  ragdoll: { label: "白灰長毛", look: "白色長毛，耳朵灰灰的，坐著像一團棉花糖。", src: "/images/cat-sitter/ragdoll.webp" },
  tabby: { label: "棕色虎斑", look: "棕色虎斑，額頭有幾條深色的線。", src: "/images/cat-sitter/tabby.webp" },
  orange: { label: "橘白", look: "橘白短毛，頭頂橘色，肚子白白的。", src: "/images/cat-sitter/orange.webp" },
  cream: { label: "奶油色", look: "米白短毛，耳朵灰灰的，臉圓圓的。", src: "/images/cat-sitter/cream.webp" },
} as const;
export type CoatId = keyof typeof COATS;
export const COAT_IDS = Object.keys(COATS) as CoatId[];

/** 家裡四隻各長什麼樣子 */
export const HOUSE_CATS = {
  蠻尼: "ragdoll",
  小加: "tabby",
  柚子: "cream",
  黏黏: "orange",
} as const satisfies Record<string, CoatId>;

/** 名字欄的灰字：選了哪張圖，就寫長那樣的那隻 */
export const houseName = (coat: CoatId) => Object.entries(HOUSE_CATS).find(([, c]) => c === coat)?.[0] ?? "";
