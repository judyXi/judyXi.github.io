// 線上試玩裡，家人和貓說的話。座位：0 你、1 阿公、2 媽媽、3 小妹。
// \n 是講話框裡換行的地方：小手機一行只放得下六個字左右，不指定的話會斷在詞中間。
import { IMG } from "./info";

export const PEOPLE = [
  { name: "你", face: `${IMG}/ragdoll-head.webp` },
  { name: "阿公", face: `${IMG}/fam-grandpa.webp` },
  { name: "媽媽", face: `${IMG}/fam-mom.webp` },
  { name: "小妹", face: `${IMG}/fam-sis.webp` },
];

/** 從中間拿到錢 */
export const TAKE = ["多謝款待。", "呵呵，\n晚點買樂透。", "這個我先\n幫大家保管。", "這次我自己\n保管！"];
/** 交換之後變多 */
export const MORE = ["我什麼\n都沒做喔。", "坐著就有，\n好牌。", "嗯，很懂事。", "再換一次！"];
/** 交換之後變少 */
export const LESS = ["沒關係，\n笑一下就好。", "這牌\n洗過沒有？", "我養你們\n這麼大。", "不算！\n剛剛是練習！"];
/** 換完一樣多 */
export const SAME = ["換了個心情。", "換心酸的。", "動作有做滿。", "白忙一場！"];
export const AGAIN = ["再來！", "手氣正熱。", "一次抽兩張，\n划算。", "我還要抽！"];

/** 別人對你喵，你來翻譯；選完他會回你一句（say 也是按鈕上的字，按鈕會把換行拿掉） */
export const TRANSLATE: Record<number, { say: string; back: string }[]> = {
  1: [
    { say: "遙控器\n今天歸你。", back: "翻太快了，\n重來。" },
    { say: "罐頭要開\n好一點的。", back: "對，我就是\n這個意思。" },
    { say: "紅包有\n偷偷多包。", back: "噓，\n這句不要翻。" },
  ],
  2: [
    { say: "碗放著，\n我來洗。", back: "那隻貓\n講錯了。" },
    { say: "鍋裡還有，\n再吃一碗。", back: "聽到沒有？" },
    { say: "房間\n不用收了。", back: "這句不用翻。" },
  ],
  3: [
    { say: "壓歲錢\n都給我保管。", back: "貓真的\n這樣說！" },
    { say: "我明天\n會早睡。", back: "我才沒有\n喵這句！" },
    { say: "你是全家\n最好看的。", back: "……\n一句十塊。" },
  ],
};
/** 你對別人喵，他翻譯 */
export const TRANSLATED: Record<number, string[]> = {
  1: ["牠說我最帥。\n這句很準。", "牠說茶涼了，\n再泡一壺。"],
  2: ["牠說牠要\n幫忙洗碗。", "牠說吃飽了。\n不可能。"],
  3: ["牠說你的糖\n要分我一半。", "牠說\n再玩一次！"],
};

export type Tone = "sleepy" | "host" | "mom";
export const TONES: { id: Tone; label: string; say: string }[] = [
  { id: "sleepy", label: "剛睡醒", say: "恭…喜…發…… Zzz" },
  { id: "host", label: "主持尾牙", say: "恭！喜！發！財！\n來賓請掌聲！" },
  { id: "mom", label: "媽媽叫你第三次", say: "恭、喜、發、財。\n不要讓我講第四次。" },
];
/** 媽媽自己抽到的時候 */
export const REAL_MOM = "恭喜發財。\n這個我不用演。";
