// 四隻貓叫什麼、長什麼樣子，只寫在這一個檔案。
// 要換花色，把下面 CATS 裡的 coat 對調就好，遊戲、結果圖、說明文字會一起換。

export type Coat = "tabby" | "cream" | "fluffy" | "ginger";
/** watch 盯著罐頭、happy 滿意、smug 拿比較多、glare 瞪、protest 抗議、flip 推碗 */
export type Mood = "watch" | "happy" | "smug" | "glare" | "protest" | "flip";
export type CatId = "xiaojia" | "nian" | "yuzu" | "manny";

export const CATS: Record<CatId, { name: string; coat: Coat }> = {
  xiaojia: { name: "小加", coat: "tabby" },
  nian: { name: "阿黏", coat: "cream" },
  yuzu: { name: "柚子", coat: "ginger" },
  manny: { name: "蠻尼", coat: "fluffy" },
};

/** 座位由左到右，整局不換位子 */
export const SEATS: readonly CatId[] = ["xiaojia", "nian", "yuzu", "manny"];
export const MOODS: readonly Mood[] = ["watch", "happy", "smug", "glare", "protest", "flip"];

/** 給看不到圖的人 */
export const COAT_NAME: Record<Coat, string> = { tabby: "棕色虎斑貓", cream: "米白灰臉的貓", fluffy: "白灰長毛貓", ginger: "橘白貓" };
export const MOOD_NAME: Record<Mood, string> = { watch: "盯著罐頭", happy: "滿意地瞇眼", smug: "得意", glare: "瞪著你", protest: "大聲抗議", flip: "把碗推下桌" };

export const catImage = (id: CatId, mood: Mood) => `/images/cat-can/cats/${CATS[id].coat}-${mood}.webp`;
