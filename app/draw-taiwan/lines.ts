// 所有會出現在畫面上的句子。好笑的是畫圖的人，不是哪個地方。
import type { ShapeId } from "./game";

/** name 是稱號，one 用在「畫出＿＿」這種句子裡，line 是貓看到之後說的話 */
export const SHAPES: Record<ShapeId, { name: string; one: string; line: string }> = {
  taiwan: { name: "真的是台灣", one: "一個真的很像的台灣", line: "這張印出來，可以直接貼在教室後面。" },
  sweetpotato: { name: "番薯", one: "一顆番薯", line: "台灣本來就像番薯，這樣不算畫錯。" },
  roast: { name: "烤番薯", one: "一顆烤番薯", line: "烤到胖起來了，看起來很甜。" },
  papaya: { name: "木瓜", one: "一顆木瓜", line: "下面比較大顆，適合打牛奶。" },
  banana: { name: "香蕉", one: "一根香蕉", line: "彎得很漂亮，旗山的阿伯會喜歡。" },
  eggplant: { name: "茄子", one: "一條茄子", line: "這座島很瘦，從台中走到花蓮大概十分鐘。" },
  tempura: { name: "甜不辣", one: "一條甜不辣", line: "整座島只有一條路，保證不會迷路。" },
  cutlet: { name: "雞排", one: "一片雞排", line: "比臉還大。要切不要切？" },
  ball: { name: "貢丸", one: "一顆貢丸", line: "圓成這樣，新竹人應該願意認養。" },
  tofu: { name: "豆干", one: "一塊豆干", line: "四個角都有，很方便切。" },
  zongzi: { name: "粽子", one: "一顆粽子", line: "上面尖，下面寬。南部粽還是北部粽，先不要吵。" },
  durian: { name: "釋迦", one: "一顆釋迦", line: "海岸線每個彎都有畫，沒有的彎也畫了。" },
  yarn: { name: "毛線球", one: "一團毛線球", line: "繞來繞去的，我看了很想抓。" },
  flip: { name: "翻面的台灣", one: "一個翻面的台灣", line: "" },
  lying: { name: "躺平的台灣", one: "一個躺平的台灣", line: "台灣累了，先躺一下。" },
};
export const FLIPPED = {
  mirror: "形狀是對的，左右反了。你是從地球裡面看的嗎？",
  over: "形狀是對的，上下反了。墾丁的人要去買羽絨衣了。",
} as const;

/** 分數出來時貓說的話：[至少幾分, 句子] */
const VERDICTS: readonly (readonly [number, string])[] = [
  [92, "等一下，你是不是偷看地圖？"],
  [80, "遠遠看，真的是台灣。"],
  [65, "有像。眼睛瞇起來更像。"],
  [45, "看得出來你想畫台灣。"],
  [25, "這座島我沒去過，好玩嗎？"],
  [0, "先不要給地理老師看。"],
];
export const verdict = (score: number) => VERDICTS.find(([least]) => score >= least)![1];

/** 畫太小，每次換一句 */
export const TOO_SMALL = ["這麼小，連阿里山都放不下。", "這是龜山島吧？再畫大一點。", "整片海都可以畫，不用客氣。"];

export function wetLine(wet: readonly string[]): string {
  if (!wet.length) return "19 個縣市都在岸上，沒有人掉隊。";
  if (wet.length === 1) return `只有${wet[0]}被畫到海裡。`;
  if (wet.length <= 4) return `${wet.join("、")}被畫到海裡。`;
  if (wet.length <= 9) return `${wet.length} 個縣市被畫到海裡：${wet.slice(0, 3).join("、")}…`;
  return `${wet.length} 個縣市被畫到海裡，剩下的很擠。`;
}

/** 填出來的海有多大，換成幾個台北市 */
const TAIPEI = 272;
export function landLine(extra: number, lost: number): string {
  const n = Math.round(Math.max(extra, lost) / TAIPEI);
  if (n < 5) return "該是陸地的都是陸地，不簡單。";
  return extra >= lost ? `多填了 ${n} 個台北市那麼大的海。` : `少畫了 ${n} 個台北市那麼大的地。`;
}

/** 分數為什麼比看起來低 */
export function whyLine(tilt: number, messy: boolean): string {
  if (messy) return "線疊來疊去，分數打了折。";
  return tilt >= 5 ? `整座島歪了 ${tilt} 度，扣了一點分。` : "";
}

export function islandLine(name: string, km: number): string {
  if (km <= 10) return km ? `${name}只差 ${km} 公里，神準。` : `${name}一點就中，神準。`;
  if (km <= 30) return `${name}差 ${km} 公里，算你找到了。`;
  if (km <= 90) return `${name}差 ${km} 公里，還看得到船。`;
  return `${name}差 ${km} 公里，船開過頭了。`;
}

export const ISLAND_HOMES = ["澎湖", "金門", "馬祖"] as const;
/** 你家有沒有畫到。dry 是畫到的比例，離島的人給 null */
export function homeLine(name: string, dry: number | null): string {
  if (dry === null) return `這題只畫本島，${name}不用擔心，本來就四面都是海，過得很好。`;
  const p = Math.round(dry * 100);
  if (p >= 99) return `${name}完整上岸，一坪都沒少。`;
  if (p >= 80) return `${name}有 ${p}% 在岸上。只少一點邊，車位還在。`;
  if (p >= 50) return `${name}有 ${p}% 在岸上，海景第一排。`;
  if (p >= 15) return `${name}只剩 ${p}% 在岸上，上班可能要搭船。`;
  if (p >= 1) return `${name}只剩 ${p}% 在岸上，大概夠開一間便利商店。`;
  return `${name}整個被畫到海裡。這不是${name}的錯。`;
}

/** 畫的時候旁邊的貓說的話 */
export const CAT = {
  draw: "從哪裡開始都可以。",
  drawing: "不要放手，放手就算分。",
  slip: "手滑了，沒關係，再畫一次。",
  turned: "畫面轉了，再畫一次。",
  where: "手指放開，旗子就插下去。",
  coast: "紅線是真的台灣。",
  drop: "看看誰沒有上岸。",
  islands: "離島也到齊了。",
} as const;
