// 24 樣菜和它們的五行。五色配五行出自《素問·金匱真言論》：青木、赤火、黃土、白金、黑水。
// 深色的菜算黑的，歸水；三色豆一個人佔三行。

export const ELEMENTS = ["木", "火", "土", "金", "水"] as const;
export type Element_ = (typeof ELEMENTS)[number];
/** 五行對到便當裡的顏色，畫面上用來解釋「缺木」是缺什麼 */
export const COLOR_OF: Record<Element_, string> = { 木: "綠", 火: "紅", 土: "黃", 金: "白", 水: "黑" };

export const DISH_IDS = [
  "cabbage", "spinach", "beans", "trio", "cucumber",
  "tomato", "mapo", "sausage", "kungpao", "kimchi",
  "drum", "chop", "radishegg", "curry", "pumpkin",
  "sprouts", "milkfish", "bamboo", "napa",
  "egg", "kelp", "eggplant", "dougan", "century",
] as const;
export type DishId = (typeof DISH_IDS)[number];

type Dish = {
  name: string;
  /** 第一個是它坐命時算的那一行 */
  wu: readonly [Element_, ...Element_[]];
  /** 掉進便當盒的聲音 */
  feel: "soft" | "crisp" | "wet";
  /** 主菜，算錢比較貴 */
  big?: true;
  /** 同樣一夾，看起來多大 */
  size?: number;
};
export const DISHES: Record<DishId, Dish> = {
  cabbage: { name: "高麗菜", wu: ["木"], feel: "soft" },
  spinach: { name: "空心菜", wu: ["木"], feel: "soft" },
  beans: { name: "四季豆", wu: ["木"], feel: "soft" },
  trio: { name: "三色豆", wu: ["木", "火", "土"], feel: "soft", size: 0.94 },
  cucumber: { name: "小黃瓜", wu: ["木"], feel: "crisp" },
  tomato: { name: "番茄炒蛋", wu: ["火"], feel: "wet" },
  mapo: { name: "麻婆豆腐", wu: ["火"], feel: "wet", big: true },
  sausage: { name: "香腸", wu: ["火"], feel: "soft", big: true },
  kungpao: { name: "宮保雞丁", wu: ["火"], feel: "soft", big: true },
  kimchi: { name: "泡菜", wu: ["火"], feel: "wet", size: 0.94 },
  drum: { name: "雞腿", wu: ["土"], feel: "crisp", big: true, size: 1.1 },
  chop: { name: "排骨", wu: ["土"], feel: "crisp", big: true, size: 1.1 },
  radishegg: { name: "菜脯蛋", wu: ["土"], feel: "soft" },
  curry: { name: "咖哩", wu: ["土"], feel: "wet" },
  pumpkin: { name: "南瓜", wu: ["土"], feel: "soft" },
  sprouts: { name: "豆芽菜", wu: ["金"], feel: "soft" },
  milkfish: { name: "虱目魚肚", wu: ["金"], feel: "crisp", big: true, size: 1.08 },
  bamboo: { name: "筍絲", wu: ["金"], feel: "soft" },
  napa: { name: "白菜滷", wu: ["金"], feel: "wet" },
  egg: { name: "滷蛋", wu: ["水"], feel: "soft", size: 0.88 },
  kelp: { name: "海帶", wu: ["水"], feel: "wet" },
  eggplant: { name: "茄子", wu: ["水"], feel: "wet" },
  dougan: { name: "豆干", wu: ["水"], feel: "soft", size: 0.92 },
  century: { name: "皮蛋", wu: ["水"], feel: "soft", size: 0.92 },
};

/** 命宮沒放菜，就是飯自己坐命 */
export const RICE_IDS = ["white", "purple", "sweet"] as const;
export type RiceId = (typeof RICE_IDS)[number];
export const RICES: Record<RiceId, { name: string; wu: Element_ }> = {
  white: { name: "白飯", wu: "金" },
  purple: { name: "紫米飯", wu: "水" },
  sweet: { name: "地瓜飯", wu: "土" },
};

/** 大家最熟的。第一盒是隨機的，但至少賣三樣熟的，才不會一開始就認不得 */
export const KNOWN: readonly DishId[] = ["egg", "trio", "drum", "cabbage", "chop", "tomato", "sausage", "mapo"];
export const KNOWN_MIN = 3;
/** 開頭那張圖，擺在阿姨兩邊的菜 */
export const POSTER = ["drum", "tomato", "mapo", "cabbage"] as const satisfies readonly DishId[];
export const MENU_SIZE = 8;
