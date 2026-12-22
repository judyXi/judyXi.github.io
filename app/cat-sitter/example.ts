// 首頁範例和分享縮圖用的假資料。電話、醫院都是編的，沒有任何真的個資。
import { HOUSE_CATS } from "./cats";
import { newCat, newHome, type Meal, type Sheet, type Warn } from "./sheet";
import { WARN_KINDS, type WarnKind } from "./warns";

const meal = (time: string, food: string, amount: string): Meal => ({ id: time, time, food, amount });
const warn = (kind: WarnKind): Warn => ({ id: kind, kind, text: WARN_KINDS[kind].text, tip: WARN_KINDS[kind].tip });

export const EXAMPLE: Sheet = {
  cats: [
    {
      ...newCat(), id: "example-1", name: "蠻尼", coat: HOUSE_CATS.蠻尼,
      look: "白色長毛，頭頂灰灰的，坐著像一團棉花糖。",
      meals: [meal("07:30", "主食罐", "半罐，加兩匙溫水"), meal("19:30", "主食罐", "半罐"), meal("22:00", "乾糧", "平平一匙")],
      warns: [warn("food"), warn("door")],
      hide: "主臥床底下最裡面。聽到吹風機就會進去。",
      care: "陽台紗窗別開，牠會自己推。藍色碗是牠的，不要跟小加換。",
    },
    { ...newCat(), id: "example-2", name: "小加", coat: HOUSE_CATS.小加, meals: [meal("08:00", "乾糧", "一匙")] },
  ],
  home: {
    ...newHome(), from: "2027-02-04", to: "2027-02-08",
    water: "客廳、廚房各一碗，每天倒掉換新的。",
    litter: "每天鏟一次，鏟子掛在砂盆旁邊。",
    stuff: "罐頭在廚房左邊櫃子，外出籠在鞋櫃上面。",
    me: { name: "蠻尼家", phone: "0900-000-000" },
    backup: { name: "樓下鄰居", phone: "0900-000-001" },
    vet: { name: "巷口那家", phone: "02-0000-0000" },
    call: "一整天沒看到牠，或是門開著、牠不見了。",
  },
};
