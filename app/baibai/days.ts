// 過年拜拜小抄的內容：日期、時段、供品、份數、出處。
// 國曆和農曆的對照一律照官方曆表寫死，不用瀏覽器內建的農曆換算（實測會把 2027 年初一算成 2/7）。
// 改日期或份數後要跑：node --test scripts/baibai/unit.test.mjs

export const TOOL_TITLE = "過年拜拜小抄";
export const TOOL_URL = "https://judyxi.github.io/baibai";
export const YEAR = 2027;
export const CHECKED_ON = "2026-12-23";

// ── 出處 ──────────────────────────────────────────────

export type Source = { name: string; by: string; url: string };

/** 日期的出處，只放官方曆表 */
export const DATE_SOURCES = {
  hko1: { name: "2027 年 1 月月曆", by: "香港天文台", url: "https://www.hko.gov.hk/en/gts/astron2027/files/2027cal01.pdf" },
  hko2: { name: "2027 年 2 月月曆", by: "香港天文台", url: "https://www.hko.gov.hk/en/gts/astron2027/files/2027cal02.pdf" },
  cwa: { name: "中華民國 116 年日曆資料表", by: "中央氣象署", url: "https://www.cwa.gov.tw/Data/astronomy/2027cal.pdf" },
  dgpa: { name: "116 年政府行政機關辦公日曆表", by: "行政院人事行政總處", url: "https://www.dgpa.gov.tw/information?uid=30&pid=12982" },
} satisfies Record<string, Source>;

/** 時段、擺法、份數的出處。前半是官方和文獻館，後半是媒體整理 */
export const SOURCES = {
  thSend: { name: "送神日與接神日", by: "國史館臺灣文獻館", url: "https://www.th.gov.tw/Epaper_Content/237/8630/" },
  thKitchen: { name: "送神", by: "臺灣民俗文物辭典", url: "https://dict.th.gov.tw/detailPage.aspx?ID=2457" },
  thYear: { name: "辭年", by: "臺灣民俗文物辭典", url: "https://dict.th.gov.tw/detailPage.aspx?ID=2459" },
  thRice: { name: "飯春花", by: "臺灣民俗文物辭典", url: "https://dict.th.gov.tw/detailPage.aspx?ID=1453" },
  thGround: { name: "拜地基主祭品", by: "臺灣民俗文物辭典", url: "https://dict.th.gov.tw/detailPage.aspx?ID=1444" },
  thHome: { name: "家宅祭祖祭品", by: "臺灣民俗文物辭典", url: "https://dict.th.gov.tw/detailPage.aspx?ID=1449" },
  thOpen: { name: "開市（迎財神）", by: "臺灣民俗文物辭典", url: "https://dict.th.gov.tw/detailPage.aspx?ID=2399" },
  thSky: { name: "天公生", by: "臺灣民俗文物辭典", url: "https://dict.th.gov.tw/detailPage.aspx?ID=2403" },
  moiGods: { name: "接神、送神與天神下降日", by: "內政部全國宗教資訊網", url: "https://religion.moi.gov.tw/Knowledge/Content?ci=2&cid=15" },
  moiMeat: { name: "牲醴（牲禮）", by: "內政部全國宗教資訊網", url: "https://religion.moi.gov.tw/Knowledge/Content?ci=2&cid=355" },
  moiBowl: { name: "菜碗", by: "內政部全國宗教資訊網", url: "https://religion.moi.gov.tw/Knowledge/Content?ci=2&cid=356" },
  ey: { name: "傳統節慶", by: "行政院國情簡介", url: "https://www.ey.gov.tw/state/181E881F469CCF98/f03f96de-350e-47ec-acf6-5cff9bc7cd65" },
  eduSend: { name: "送神", by: "教育部臺灣台語常用詞辭典", url: "https://sutian.moe.edu.tw/zh-hant/su/6740/" },
  eduSky: { name: "天公生", by: "教育百科", url: "https://pedia.cloud.edu.tw/Entry/Detail?title=%E5%A4%A9%E5%85%AC%E7%94%9F" },
  daan: { name: "民俗活動：節俗", by: "臺中市大安區公所", url: "https://www.daan.taichung.gov.tw/983279/983281/983285/983295/1320329" },
  lym: { name: "臺灣與越南的春節差異", by: "蘭陽博物館", url: "https://www.lym.gov.tw/ch/collection/epaper/epaper-detail/ecd0fc8b-1ca2-11ea-a67a-2760f1289ae7/" },
  kmdn: { name: "過年談年俗", by: "金門日報", url: "https://www.kmdn.gov.tw/1117/1271/1274/46883" },
  tvSend: { name: "送神日怎麼拜", by: "TVBS 新聞網", url: "https://news.tvbs.com.tw/life/3121901" },
  tvAll: { name: "過年拜拜懶人包", by: "TVBS 新聞網", url: "https://news.tvbs.com.tw/life/3129401" },
  tvEve: { name: "除夕拜拜流程", by: "TVBS 新聞網", url: "https://news.tvbs.com.tw/life/2386341" },
  tvGround: { name: "拜地基主懶人包", by: "TVBS 新聞網", url: "https://news.tvbs.com.tw/life/2391891" },
  tvFour: { name: "初四接神怎麼拜", by: "TVBS 新聞網", url: "https://news.tvbs.com.tw/life/2388206" },
  tvSky: { name: "初九拜天公", by: "TVBS 新聞網", url: "https://news.tvbs.com.tw/life/2391273" },
  taste: { name: "除夕拜祖先", by: "食尚玩家", url: "https://supertaste.tvbs.com.tw/hot/347556" },
  bw: { name: "地基主怎麼拜", by: "良醫健康網", url: "https://health.businessweekly.com.tw/article/ARTL003014550" },
  udnAll: { name: "除夕到元宵怎麼拜", by: "聯合新聞網", url: "https://udn.com/news/story/123907/9291810" },
  udnSky: { name: "初九拜天公", by: "聯合新聞網", url: "https://udn.com/news/story/7268/9341405" },
  b104: { name: "除夕拜拜全攻略", by: "104 職場力", url: "https://blog.104.com.tw/new-years-eve-worship/" },
  uptogo: { name: "三牲五牲怎麼擺", by: "UpToGo", url: "https://uptogo.com.tw/?p=326749" },
  storm: { name: "送神清囤怎麼拜", by: "風傳媒", url: "https://www.storm.mg/article/5309061" },
  stormFour: { name: "接神要準備什麼", by: "風傳媒", url: "https://www.storm.mg/lifestyle/4973002" },
  nownews: { name: "除夕拜拜時間、供品", by: "NOWnews", url: "https://www.nownews.com/news/6787005" },
  nowFive: { name: "初五開工迎財神", by: "NOWnews", url: "https://www.nownews.com/news/6362410" },
  nowClear: { name: "初五收供品、迎財神", by: "NOWnews", url: "https://www.nownews.com/news/6641212" },
  newslens: { name: "除夕到初五怎麼拜", by: "關鍵評論網", url: "https://www.thenewslens.com/article/248338" },
  edh: { name: "開工開市怎麼拜", by: "早安健康", url: "https://www.edh.tw/lohas/article/21343" },
} satisfies Record<string, Source>;

/** 用火和燒金紙的出處：法條、消防局、環保局 */
export const FIRE_SOURCES = {
  law32: { name: "空氣污染防制法第 32 條", by: "全國法規資料庫", url: "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=O0020001&flno=32" },
  law67: { name: "空氣污染防制法第 67 條", by: "全國法規資料庫", url: "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=O0020001&flno=67" },
  wanli: { name: "神龕火災的成因和預防（PDF）", by: "新北市萬里區公所", url: "https://www.wanli.ntpc.gov.tw/userfiles/3250700/files/wanli1050624016.pdf" },
  nfaCandle: { name: "內政部春節防火提醒", by: "Newtalk", url: "https://newtalk.tw/news/view/2019-02-04/202065" },
  nfaStove: { name: "消防署春節用火用電提醒", by: "TVBS 新聞網", url: "https://news.tvbs.com.tw/life/3129130" },
  changhua: { name: "彰化縣消防局燒金紙提醒", by: "自由時報", url: "https://news.ltn.com.tw/news/life/breakingnews/4771720" },
  hakkanews: { name: "燒紙錢安全 5 點", by: "客新聞", url: "https://hakkanews.tw/2025/09/04/226504/" },
  ptsStairs: { name: "公寓樓梯間燒金紙，環保局怎麼說", by: "公視新聞網", url: "https://news.pts.org.tw/article/769329" },
  ptsLess: { name: "環境部推紙錢集中燒", by: "公視新聞網", url: "https://news.pts.org.tw/article/821914" },
  ctee: { name: "春節紙錢集中燒", by: "工商時報", url: "https://www.ctee.com.tw/news/20250127700344-431401" },
} satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
export type AnySourceId = SourceId | keyof typeof FIRE_SOURCES | keyof typeof DATE_SOURCES;
export const ALL_SOURCES: Record<AnySourceId, Source> = { ...SOURCES, ...FIRE_SOURCES, ...DATE_SOURCES };

// ── 型別 ──────────────────────────────────────────────

/** most＝多數說法；split＝查到的說法兜不攏；start＝東西有出處，份數查不到固定說法 */
export type Basis = "most" | "split" | "start";

export const BASIS_LABEL: Record<Basis, string> = {
  most: "多數說法",
  split: "沒有共識",
  start: "份數沒有固定說法",
};

/** 時段、地點用的標示，講的不是份數 */
export const FACT_LABEL: Record<Basis, string> = { most: "多數說法", split: "沒有共識", start: "查不到固定說法" };

/** 一句「也有人這樣」，後面掛出處 */
export type Alt = { text: string; src: SourceId[] };

export type Fact = { text: string; basis: Basis; src: SourceId[]; alts?: Alt[] };

export type Item = {
  id: string;
  name: string;
  /** 桌面圖上的短名字，沒寫就用 name */
  short?: string;
  qty: number;
  unit: string;
  art: string;
  /** 桌面第幾排，1 最靠近神明，數字越大越靠近你 */
  row: number;
  /** 一對的東西，左右各擺一個 */
  pair?: boolean;
  /** 清單上看得到的一句提醒 */
  tip?: string;
  /** 家裡有的，不用買 */
  keep?: boolean;
  /** 從前面哪一桌留下來的，寫成「桌/品項」。那桌真的有擺，才不用買；沒擺就照樣要買 */
  from?: string[][];
  /** 只端一份過來，那桌擺再多，這裡的份數也不跟著變 */
  part?: boolean;
  /** 不用買的時候，改寫這一句 */
  keepTip?: string;
  basis: Basis;
  src: SourceId[];
  alts?: Alt[];
};

export type Table = {
  id: string;
  /** 拜誰 */
  who: string;
  /** 這桌的標題，沒寫就是「拜」加上 who */
  title?: string;
  /** 分頁上的小字 */
  hint?: string;
  /** 只有一部分人家這天拜，預設不算進當天的桌數 */
  optional?: boolean;
  /** 初五收桌：不是準備供品，是把供品收下來 */
  clear?: boolean;
  /** 桌子長相：紅桌巾、矮木桌、綠桌巾 */
  look: "red" | "wood" | "green";
  /** 桌子另一頭是誰 */
  far: string;
  when: Fact;
  where: Fact;
  /** 這桌要特別知道的一句，和它的出處 */
  lead?: string;
  leadSrc?: AnySourceId[];
  items: Item[];
};

export type DayId = "send" | "eve" | "first" | "fourth" | "fifth" | "sky";

export type Day = {
  id: DayId;
  name: string;
  /** YYYY-MM-DD，照官方曆表寫死 */
  date: string;
  lunar: string;
  /** 桌數下面那一句 */
  note: string;
  noteSrc?: SourceId[];
  tables: Table[];
};

// ── 共用的幾樣 ────────────────────────────────────────

const meat = (over: Partial<Item> = {}): Item => ({
  id: "meat", name: "三牲（雞、豬肉、魚）", short: "三牲", qty: 1, unit: "副", art: "meat3", row: 3, tip: "全雞、全魚、一塊三層肉", basis: "most", src: ["moiMeat"], ...over,
});
const tea = (over: Partial<Item> = {}): Item => ({
  id: "tea", name: "茶或酒", qty: 3, unit: "杯", art: "cup", row: 2, basis: "most", src: [], ...over,
});
const fruit = (over: Partial<Item> = {}): Item => ({
  id: "fruit", name: "水果", qty: 3, unit: "種", art: "fruit", row: 4, basis: "split", src: [], ...over,
});
const flower = (over: Partial<Item> = {}): Item => ({
  id: "flower", name: "鮮花", qty: 1, unit: "對", art: "flower", row: 1, pair: true, basis: "most", src: [], ...over,
});
const candle = (over: Partial<Item> = {}): Item => ({
  id: "candle", name: "蠟燭", qty: 1, unit: "對", art: "candle", row: 1, pair: true, basis: "most", src: [], ...over,
});
const nian = (over: Partial<Item> = {}): Item => ({
  id: "nian", name: "年糕", qty: 1, unit: "個", art: "nian", row: 4, basis: "start", src: [], ...over,
});
const fa = (over: Partial<Item> = {}): Item => ({
  id: "fa", name: "發糕", qty: 1, unit: "個", art: "fa", row: 4, basis: "start", src: [], ...over,
});
const spring = (over: Partial<Item> = {}): Item => ({
  id: "spring", name: "春飯", qty: 1, unit: "碗", art: "spring", row: 1, tip: "白飯一碗，插上紙春花", basis: "most", src: ["thRice", "thYear", "kmdn"],
  alts: [{ text: "一邊擺 2 碗。", src: ["kmdn"] }], ...over,
});
const orange = (over: Partial<Item> = {}): Item => ({
  id: "orange", name: "柑橘塔", qty: 1, unit: "對", art: "orange", row: 1, pair: true, tip: "橘子疊成兩小堆，左右各一", basis: "most", src: ["thYear", "kmdn"],
  alts: [{ text: "只疊一堆。", src: ["kmdn"] }], ...over,
});

/** 除夕擺的，初一接著用 */
const left = (from: string): Partial<Item> => ({ from: [[from]], keepTip: "除夕的留著" });

/** 神明和祖先兩桌，除夕到初一擺著的 */
const both = (id: string): string[][] => [[`eve-god/${id}`, `first-god/${id}`], [`eve-elder/${id}`, `first-elder/${id}`]];

const skyLead = "哪天拜天公，各地不同：有的除夕，有的初一，有的等初九。先問家裡往年是哪天。";
const skyLeadSrc: AnySourceId[] = ["ey", "tvAll", "kmdn"];

const skyWhere: Fact = {
  text: "門口、陽台這種看得到天的地方，朝外拜",
  basis: "most",
  src: ["tvSky", "udnSky", "ey"],
  alts: [{ text: "家裡大廳有天公爐，就擺在爐子下面。", src: ["udnSky"] }],
};

// ── 六個日子 ──────────────────────────────────────────

export const DAYS: Day[] = [
  {
    id: "send",
    name: "送神",
    date: "2027-01-31",
    lunar: "十二月廿四",
    note: "送灶神和家裡的神明回天上，甜的多準備一點。",
    noteSrc: ["moiGods"],
    tables: [
      {
        id: "send-god",
        who: "灶神和家裡神明",
        look: "red",
        far: "神明",
        when: {
          text: "越早越好，1/31（日）中午前拜完",
          basis: "most",
          src: ["thSend", "daan", "moiGods", "storm"],
          alts: [
            { text: "1/30（六）晚上 11 點過後先拜，拜完再睡。", src: ["thKitchen", "tvAll"] },
            { text: "前一天 1/30（廿三）就送。", src: ["eduSend"] },
          ],
        },
        where: {
          text: "家裡的神明桌",
          basis: "most",
          src: ["thKitchen", "tvSend"],
          alts: [
            { text: "廚房有供灶神，就擺在灶神前面。", src: ["thKitchen"] },
            { text: "家裡沒有神明桌，在廚房擺張小桌子。", src: ["tvSend"] },
          ],
        },
        items: [
          flower({ src: ["tvSend", "storm"] }),
          candle({ src: ["thKitchen", "storm"] }),
          tea({ src: ["tvSend", "storm", "thKitchen"] }),
          { id: "tangyuan", name: "甜湯圓", qty: 3, unit: "碗", art: "tangyuan", row: 2, basis: "most", src: ["moiGods", "thKitchen", "storm"] },
          meat({ src: ["thKitchen", "tvAll", "moiMeat"], alts: [{ text: "不備三牲，只擺甜的和水果。", src: ["tvSend"] }] }),
          { id: "candy", name: "糖果、麥芽糖", short: "糖果", qty: 1, unit: "盤", art: "candy", row: 4, basis: "start", src: ["thKitchen", "tvSend"] },
          nian({ src: ["thKitchen", "tvSend"] }),
          fa({ src: ["moiGods", "tvSend"], basis: "split", alts: [{ text: "準備 6 個。", src: ["storm"] }] }),
          fruit({ qty: 5, src: ["tvSend", "thKitchen"], alts: [{ text: "3 種就好。", src: ["storm"] }] }),
        ],
      },
    ],
  },
  {
    id: "eve",
    name: "除夕",
    date: "2027-02-05",
    lunar: "十二月廿九",
    note: "這年十二月只有 29 天，廿九就是除夕。神明先拜；地基主和祖先誰先，沒有共識。",
    noteSrc: ["udnAll", "tvEve", "ey"],
    tables: [
      {
        id: "eve-god",
        who: "神明",
        look: "red",
        far: "神明",
        when: {
          text: "上午，中午前拜完",
          basis: "most",
          src: ["b104", "udnAll", "ey"],
          alts: [
            { text: "跟祖先一起，傍晚前拜完。", src: ["thYear"] },
            { text: "除夕只拜祖先，神明初一才拜。", src: ["taste"] },
          ],
        },
        where: { text: "家裡的神明桌", basis: "most", src: ["b104", "thYear"] },
        items: [
          orange(),
          tea({ src: ["b104", "tvSend", "tvFour"] }),
          spring(),
          meat({ src: ["b104", "udnAll", "moiMeat"] }),
          fa({ row: 1, src: ["thRice", "ey"], basis: "most", alts: [{ text: "一邊擺 2 個。", src: ["kmdn"] }] }),
          nian({ src: ["ey", "b104"] }),
          fruit({ src: ["b104", "udnAll"], alts: [{ text: "5 種。大多抓單數。", src: ["tvEve"] }] }),
        ],
      },
      {
        id: "eve-ground",
        who: "地基主",
        look: "wood",
        far: "屋內",
        when: {
          text: "中午過後，下午 5 點前",
          basis: "most",
          src: ["bw", "tvEve", "tvAll", "udnAll"],
          alts: [
            { text: "除夕中午就拜。", src: ["kmdn"] },
            { text: "提早幾天先拜。", src: ["thGround"] },
          ],
        },
        where: {
          text: "廚房或後門，擺矮桌，人面向屋內",
          basis: "most",
          src: ["udnAll", "tvGround", "thGround"],
          alts: [
            { text: "站在大門口，一樣面向屋內。", src: ["thGround", "tvAll"] },
            { text: "在廚房裡朝外拜。", src: ["tvAll"] },
          ],
        },
        items: [
          {
            id: "rice", name: "白飯", qty: 2, unit: "碗", art: "rice", row: 1, basis: "most", src: ["bw", "tvGround"],
            alts: [{ text: "只備 1 份。文獻館寫：拜一位備一份，拜公婆兩位備兩份。", src: ["thGround", "taste"] }],
          },
          { id: "chop", name: "筷子", qty: 2, unit: "雙", art: "chop", row: 1, tip: "家裡的，平放在碗旁邊", keep: true, basis: "most", src: ["bw", "tvGround"], alts: [{ text: "只備 1 雙，跟著飯的份數走。", src: ["thGround"] }] },
          tea({ src: ["bw", "tvAll", "udnAll"], alts: [{ text: "2 杯，配兩碗飯。", src: ["tvGround"] }] }),
          { id: "leg", name: "雞腿", qty: 1, unit: "隻", art: "leg", row: 2, tip: "整隻，不用切", basis: "most", src: ["bw", "tvGround"], alts: [{ text: "直接買一個雞腿便當。", src: ["tvGround", "b104"] }] },
          {
            id: "dish", name: "家常菜", qty: 3, unit: "樣", art: "dish", row: 3, basis: "split", src: ["bw"],
            alts: [
              { text: "4 到 6 碗。", src: ["moiBowl"] },
              { text: "六菜一湯。", src: ["thGround"] },
            ],
          },
          { id: "soup", name: "湯", qty: 1, unit: "碗", art: "soup", row: 3, basis: "most", src: ["bw", "thGround"] },
          { id: "nian", name: "年糕或蘿蔔糕", short: "年糕", qty: 1, unit: "個", art: "nian", row: 4, tip: "只有文獻館的辭典寫到，不放也可以", basis: "start", src: ["thGround"] },
          fruit({ src: ["bw", "tvGround"], alts: [{ text: "5 種。大多抓單數。", src: ["bw"] }] }),
        ],
      },
      {
        id: "eve-elder",
        who: "祖先",
        look: "green",
        far: "祖先",
        when: {
          text: "下午，5 點前，拜完再吃年夜飯",
          basis: "most",
          src: ["tvEve", "udnAll", "tvAll"],
          alts: [
            { text: "早上 9 點就開始，拜完一起吃午餐。", src: ["taste"] },
            { text: "團圓飯改中午吃，就提早到中午前。", src: ["tvEve"] },
          ],
        },
        where: { text: "祖先牌位前面的供桌", basis: "most", src: ["thHome", "b104"] },
        items: [
          orange(),
          {
            id: "set", name: "碗、筷子、酒杯", short: "碗筷酒杯", qty: 7, unit: "副", art: "set", row: 2, tip: "家裡的就可以", keep: true, basis: "split", src: ["thHome"],
            alts: [
              { text: "5 副。", src: ["taste"] },
              { text: "6 或 12 副。", src: ["nownews"] },
              { text: "10 副。", src: ["thHome"] },
            ],
          },
          { id: "rice", name: "白飯", qty: 1, unit: "鍋", art: "pot", row: 3, tip: "盛進前面那排碗裡", basis: "start", src: ["taste", "nownews", "moiBowl"] },
          meat({ from: [["eve-god/meat"]], part: true, keepTip: "神明那桌拜完，煮熟切好端過來", src: ["thHome", "moiMeat"] }),
          { id: "soup", name: "湯", qty: 1, unit: "鍋", art: "soup", row: 3, tip: "只有一份資料寫到，不放也可以", basis: "start", src: ["taste"] },
          {
            id: "dish", name: "家常菜", qty: 6, unit: "碗", art: "dish", row: 4, tip: "年夜飯的菜先端來拜也可以", basis: "split", src: ["tvAll", "tvEve"],
            alts: [{ text: "湊到 10 或 12 道。", src: ["moiBowl"] }],
          },
          spring(),
          fa({ row: 1, src: ["thRice", "tvEve"], basis: "most", alts: [{ text: "一邊擺 2 個。", src: ["kmdn"] }] }),
          nian({ row: 5, src: ["thHome", "tvEve"] }),
          fruit({ row: 5, src: ["tvAll", "udnAll"], alts: [{ text: "5 種。大多抓單數。", src: ["tvEve"] }, { text: "不放鳳梨、龍眼、香蕉。", src: ["tvEve"] }] }),
        ],
      },
      {
        id: "eve-sky",
        who: "天公",
        hint: "有些人家",
        optional: true,
        look: "red",
        far: "天公",
        lead: skyLead,
        leadSrc: skyLeadSrc,
        when: {
          text: "2/4（四）晚上 11 點起，2/5（五）中午前",
          basis: "most",
          src: ["tvEve", "udnAll"],
          alts: [
            { text: "客家人家除夕凌晨在門外拜。", src: ["ey"] },
            { text: "除夕不拜，等初九再拜。", src: ["kmdn"] },
          ],
        },
        where: skyWhere,
        items: [
          flower({ src: ["b104", "tvEve"] }),
          candle({ src: ["b104", "newslens"] }),
          tea({ id: "tea", name: "清茶", src: ["b104", "tvEve"] }),
          { id: "noodle", name: "麵線", qty: 3, unit: "束", art: "noodle", row: 3, tip: "用紅紙圈起來", basis: "start", src: ["b104", "thSky"] },
          { id: "veg", name: "齋菜", qty: 6, unit: "碗", art: "veg", row: 3, tip: "全素，香菇、木耳、金針這類", basis: "most", src: ["b104", "tvEve"], alts: [{ text: "12 碗。", src: ["b104"] }] },
          fruit({ qty: 5, basis: "most", src: ["b104", "tvEve"] }),
          nian({ src: ["b104", "newslens"] }),
        ],
      },
    ],
  },
  {
    id: "first",
    name: "初一",
    date: "2027-02-06",
    lunar: "正月初一",
    note: "早上先拜神明，再拜祖先。除夕擺的年糕、春飯、發糕、柑橘塔留著，不用重買。",
    noteSrc: ["ey", "thYear", "daan"],
    tables: [
      {
        id: "first-god",
        who: "神明",
        look: "red",
        far: "神明",
        when: { text: "早上，先拜神明", basis: "most", src: ["ey", "lym"] },
        where: { text: "家裡的神明桌", basis: "most", src: ["ey", "lym"] },
        items: [
          orange(left("eve-god/orange")),
          tea({ name: "茶", src: ["thRice", "tvAll"], alts: [{ text: "泡甜的，像紅棗茶。", src: ["thRice"] }] }),
          spring(left("eve-god/spring")),
          { id: "candy", name: "糖果、花生糖", short: "糖果", qty: 1, unit: "盤", art: "candy", row: 3, basis: "start", src: ["thRice", "kmdn", "newslens"] },
          fruit({ row: 3, src: ["udnAll", "newslens"], alts: [{ text: "5 種。", src: ["tvAll"] }] }),
          nian({ ...left("eve-god/nian"), row: 3, src: ["thRice", "kmdn"] }),
          fa({ ...left("eve-god/fa"), row: 1, src: ["thRice", "kmdn"], basis: "most" }),
        ],
      },
      {
        id: "first-elder",
        who: "祖先",
        look: "green",
        far: "祖先",
        when: {
          text: "早上，神明拜完接著拜",
          basis: "most",
          src: ["ey", "lym"],
          alts: [{ text: "中午或下午再拜。", src: ["tvAll"] }],
        },
        where: { text: "祖先牌位前面的供桌", basis: "most", src: ["lym", "ey"] },
        items: [
          orange(left("eve-elder/orange")),
          tea({ src: ["tvAll", "thRice"] }),
          spring({ ...left("eve-elder/spring"), src: ["thRice", "thYear", "ey"] }),
          { id: "dish", name: "年菜", qty: 6, unit: "碗", art: "dish", row: 3, basis: "start", src: ["tvAll", "lym"], alts: [{ text: "再加一副三牲。", src: ["tvAll"] }] },
          fruit({ qty: 5, src: ["tvAll"], alts: [{ text: "3 種。", src: ["udnAll"] }] }),
          nian({ ...left("eve-elder/nian"), src: ["tvAll", "kmdn"] }),
          fa({ ...left("eve-elder/fa"), row: 1, src: ["tvAll", "thRice"], basis: "most" }),
        ],
      },
      {
        id: "first-sky",
        who: "天公",
        hint: "有些人家",
        optional: true,
        look: "red",
        far: "天公",
        lead: skyLead,
        leadSrc: skyLeadSrc,
        when: {
          text: "2/5（五）晚上 11 點到 2/6（六）凌晨 1 點",
          basis: "most",
          src: ["tvAll", "kmdn"],
          alts: [{ text: "初一上午 11 點到下午 1 點拜。", src: ["tvSky", "newslens"] }],
        },
        where: skyWhere,
        items: [
          flower({ src: ["tvAll", "newslens"] }),
          tea({ name: "清茶", src: ["tvAll", "newslens"] }),
          { id: "veg", name: "齋菜", qty: 6, unit: "碗", art: "veg", row: 3, tip: "全素，香菇、木耳、金針這類", basis: "most", src: ["tvAll", "moiBowl"], alts: [{ text: "12 碗。", src: ["moiBowl"] }] },
          fruit({ qty: 5, basis: "most", src: ["tvAll", "moiBowl"] }),
          nian({ src: ["tvAll", "newslens"] }),
          fa({ tip: "只有一份資料寫到，不放也可以", src: ["tvAll"] }),
        ],
      },
    ],
  },
  {
    id: "fourth",
    name: "初四接神",
    date: "2027-02-09",
    lunar: "正月初四",
    note: "送神要早，接神不用趕。除夕擺的春飯、發糕、柑橘塔再放一天，初五才收。",
    noteSrc: ["thSend", "thYear"],
    tables: [
      {
        id: "fourth-god",
        who: "接神明回家",
        title: "接神明回家",
        look: "red",
        far: "神明",
        when: {
          text: "下午到傍晚，中午過後都可以",
          basis: "most",
          src: ["ey", "moiGods", "tvAll", "udnAll"],
          alts: [{ text: "等天黑以後再接。", src: ["kmdn", "tvFour"] }],
        },
        where: {
          text: "家裡的神明桌",
          basis: "most",
          src: ["udnAll", "tvAll"],
          alts: [{ text: "廚房有供灶神，就擺在灶神前面。", src: ["tvFour", "udnAll"] }],
        },
        items: [
          flower({ src: ["tvFour", "udnAll", "stormFour"] }),
          tea({ src: ["tvFour", "thSend", "stormFour"] }),
          { id: "tangyuan", name: "甜湯圓", qty: 3, unit: "碗", art: "tangyuan", row: 2, tip: "只有一份資料寫到，不放也可以", basis: "start", src: ["tvFour"] },
          meat({ src: ["thSend", "tvFour", "moiMeat"], alts: [{ text: "不備三牲，甜食、花、水果就好。", src: ["tvAll", "udnAll"] }] }),
          { id: "bowl", name: "菜碗", qty: 3, unit: "碗", art: "dish", row: 3, basis: "start", src: ["thSend", "tvFour"] },
          { id: "candy", name: "糖果、花生糖", short: "糖果", qty: 1, unit: "盤", art: "candy", row: 4, basis: "start", src: ["thSend", "tvFour"] },
          nian({ src: ["tvFour", "stormFour", "moiGods"] }),
          fruit({ qty: 4, basis: "most", src: ["thSend", "tvFour"] }),
        ],
      },
    ],
  },
  {
    id: "fifth",
    name: "初五",
    date: "2027-02-10",
    lunar: "正月初五",
    note: "今天是收桌，前幾天擺的收下來就好。",
    noteSrc: ["thYear", "daan"],
    tables: [
      {
        id: "fifth-clear",
        who: "收供品",
        title: "把供品收下來",
        clear: true,
        look: "red",
        far: "神明和祖先",
        when: {
          text: "初五這天收，幾點都可以",
          basis: "start",
          src: ["thYear", "daan"],
        },
        where: { text: "神明桌和祖先那桌，除夕擺上去的", basis: "most", src: ["thYear", "daan"] },
        // 收幾個，照除夕和初一真的擺了幾個算
        items: [
          { id: "orange", name: "柑橘塔", qty: 2, unit: "對", art: "orange", row: 1, pair: true, from: both("orange"), basis: "most", src: ["thYear"] },
          { id: "spring", name: "春飯", qty: 2, unit: "碗", art: "spring", row: 2, from: both("spring"), basis: "most", src: ["thYear", "daan", "nowClear"] },
          { id: "fa", name: "發糕", qty: 2, unit: "個", art: "fa", row: 2, from: both("fa"), basis: "most", src: ["thYear"] },
          { id: "nian", name: "年糕", qty: 2, unit: "個", art: "nian", row: 3, from: both("nian"), basis: "start", src: ["daan", "nowClear"] },
          { id: "candy", name: "糖果", qty: 1, unit: "盤", art: "candy", row: 3, from: [["first-god/candy"]], basis: "start", src: ["daan", "nowClear"] },
        ],
      },
      {
        id: "fifth-wealth",
        who: "財神",
        hint: "開店開工",
        optional: true,
        look: "red",
        far: "門外",
        lead: "公家機關 2/10 還在放假，2/11（四）上班。你們公司哪天開工，照公司的。",
        leadSrc: ["dgpa"],
        when: {
          text: "上午，中午前",
          basis: "most",
          src: ["udnAll", "tvAll"],
          alts: [{ text: "開工日自己選，初五到正月二十都有人選。", src: ["thOpen"] }],
        },
        where: { text: "公司或店門口，朝外拜", basis: "most", src: ["tvAll", "udnAll"], alts: [{ text: "去財神廟拜。", src: ["tvAll", "udnAll"] }] },
        items: [
          tea({ name: "酒或甜茶", src: ["tvAll", "edh", "nowFive"] }),
          meat({ src: ["thOpen", "tvAll", "moiMeat"] }),
          { id: "candy", name: "甜點", qty: 1, unit: "盤", art: "candy", row: 4, basis: "start", src: ["tvAll", "udnAll"] },
          fa({ src: ["tvAll", "edh", "nowFive"] }),
          fruit({ qty: 5, basis: "most", src: ["tvAll", "edh", "nowFive"] }),
        ],
      },
    ],
  },
  {
    id: "sky",
    name: "天公生",
    date: "2027-02-14",
    lunar: "正月初九",
    note: "前一晚就能開始。照傳統分兩桌，只擺一桌全素的人家也很多。",
    noteSrc: ["thSky", "tvSky", "udnSky"],
    tables: [
      {
        id: "sky-top",
        who: "頂桌・天公",
        title: "頂桌，拜天公",
        hint: "全素",
        look: "red",
        far: "天公",
        lead: "這桌全素。想簡單拜，清茶、水果、鮮花、麵線就可以。",
        leadSrc: ["tvSky"],
        when: {
          text: "2/13（六）晚上 11 點起，2/14（日）早上 7 點前",
          basis: "most",
          src: ["thSky", "udnSky", "tvSky"],
          alts: [
            { text: "半夜 12 點到凌晨 4 點拜。", src: ["eduSky"] },
            { text: "半夜起不來就白天拜，或在元宵 2/20（六）前補拜。", src: ["tvSky"] },
          ],
        },
        where: skyWhere,
        items: [
          { id: "cane", name: "帶葉甘蔗", short: "甘蔗", qty: 1, unit: "對", art: "cane", row: 1, pair: true, tip: "綁在桌子兩邊", basis: "most", src: ["thSky", "tvSky", "udnSky"], alts: [{ text: "一桌簡單拜的，不放甘蔗。", src: ["tvSky"] }] },
          tea({ name: "清茶", row: 1, src: ["daan", "eduSky", "tvSky"] }),
          { id: "noodle", name: "麵線", qty: 3, unit: "束", art: "noodle", row: 2, tip: "用紅紙圈起來", basis: "most", src: ["thSky", "moiBowl", "daan"] },
          { id: "veg", name: "齋菜", qty: 6, unit: "碗", art: "veg", row: 3, tip: "全素，香菇、木耳、金針這類", basis: "most", src: ["thSky", "moiBowl", "daan"], alts: [{ text: "12 碗，講究的到 24 碗。", src: ["moiBowl", "tvSky"] }] },
          fruit({ qty: 5, row: 4, basis: "most", src: ["thSky", "moiBowl", "daan"] }),
          { id: "ginger", name: "薑和鹽", qty: 1, unit: "份", art: "ginger", row: 4, basis: "start", src: ["thSky", "moiBowl"] },
          { id: "turtle", name: "紅龜粿、紅圓", short: "紅龜粿", qty: 1, unit: "盤", art: "turtle", row: 4, basis: "start", src: ["thSky", "moiBowl"] },
          flower({ row: 5, src: ["tvSky", "udnAll"] }),
          candle({ row: 5, src: ["tvSky", "daan"] }),
        ],
      },
      {
        id: "sky-low",
        who: "下桌",
        title: "下桌，拜天公身邊的神明",
        hint: "可以有葷",
        look: "wood",
        far: "頂桌",
        lead: "擺在頂桌前面，給天公身邊的神明。只擺一桌全素的話，這桌可以不要。",
        leadSrc: ["thSky", "udnSky", "tvSky"],
        when: { text: "跟頂桌一起拜", basis: "most", src: ["thSky", "eduSky"] },
        where: { text: "頂桌前面，再擺一張", basis: "most", src: ["thSky", "moiBowl"] },
        items: [
          {
            id: "meat5", name: "五牲（豬、雞、鴨、魚、蝦）", short: "五牲", qty: 1, unit: "副", art: "meat5", row: 2, basis: "most", src: ["thSky", "eduSky", "moiMeat"],
            alts: [
              { text: "三牲就好。", src: ["tvSky", "moiBowl"] },
              { text: "用豆類做的素五牲。", src: ["moiMeat"] },
              { text: "雞用閹過的公雞，不用母雞。", src: ["daan", "udnSky"] },
            ],
          },
          tea({ row: 1, basis: "start", src: ["tvSky", "daan"] }),
          { id: "turtle", name: "紅龜粿", qty: 1, unit: "盤", art: "turtle", row: 3, basis: "start", src: ["eduSky", "daan"] },
          { id: "candy", name: "米棗、花生仁", short: "甜點", qty: 1, unit: "盤", art: "candy", row: 3, basis: "start", src: ["thSky", "udnSky"] },
        ],
      },
    ],
  },
];

// ── 整份共通的說明 ────────────────────────────────────

export const GENERAL: Fact[] = [
  {
    text: "三牲：你面對神明，豬肉在中間，雞在左邊，魚在右邊。魚頭朝哪邊，各地不同。",
    basis: "most",
    src: ["moiMeat", "tvEve"],
  },
  {
    text: "五牲：豬在中間，雞和鴨在兩邊，魚和蝦放後面，靠你這邊。",
    basis: "most",
    src: ["moiMeat", "uptogo"],
  },
  {
    text: "生熟：拜神明的牲禮多半不切，也不煮到全熟；拜祖先的煮熟、切塊。拜完要吃，記得煮熟。",
    basis: "most",
    src: ["moiMeat", "uptogo"],
  },
  {
    text: "水果：文獻館的辭典寫，芭樂、番茄、釋迦多半不拿來拜。",
    basis: "most",
    src: ["thHome"],
  },
];

/** 桌邊那一句。每一桌都看得到，印出來也有 */
export const FIRE_SHORT = {
  text: "香和蠟燭放穩，旁邊不要堆金紙，拜的時候有人看著。",
  src: ["wanli", "nfaCandle"] as AnySourceId[],
};

/** 頁尾那一段。只寫查得到的規定和消防單位的提醒 */
export const FIRE: { of: string; text: string; src: AnySourceId[] }[] = [
  { of: "香和蠟燭", text: "放穩，離牆壁和神像的衣服遠一點，旁邊不要堆金紙、鞭炮。怕倒，就換檢驗合格的 LED 蠟燭。", src: ["wanli", "nfaCandle"] },
  { of: "爐火", text: "煮年夜飯，離開廚房前先關火。", src: ["nfaStove", "nfaCandle"] },
  { of: "燒金紙", text: "用金爐，找空曠的地方，離瓦斯桶和容易燒起來的東西遠一點，不要讓小孩靠近。風大就不燒。旁邊先放一桶水，燒完確認都熄了再走。", src: ["changhua", "hakkanews"] },
  { of: "公寓大樓", text: "不要在樓梯間燒。可以在哪裡燒，先問管委會。", src: ["ptsStairs"] },
  { of: "會不會罰", text: "空氣污染防制法沒有直接寫不能燒金紙。但是煙灰明顯、飄散出去，環保局可以罰 1,200 元到 10 萬元。", src: ["law32", "law67", "ptsStairs"] },
  { of: "不自己燒", text: "可以把金紙送去集中燒。送去哪裡、哪天收，各縣市不同，問當地環保局或清潔隊。", src: ["ctee", "ptsLess", "changhua"] },
];

// ── 小工具 ────────────────────────────────────────────

const WEEK = "日一二三四五六";
const at = (iso: string) => new Date(`${iso}T00:00:00Z`);

export const weekday = (iso: string): string => WEEK[at(iso).getUTCDay()];
export const monthOf = (iso: string): number => Number(iso.slice(5, 7));
export const dateOf = (iso: string): number => Number(iso.slice(8, 10));
/** 2/5（五） */
export const shortDate = (iso: string): string => `${monthOf(iso)}/${dateOf(iso)}（${weekday(iso)}）`;
/** 2027/2/5（五） */
export const longDate = (iso: string): string => `${iso.slice(0, 4)}/${shortDate(iso)}`;
export const daysBetween = (from: string, to: string): number => Math.round((at(to).getTime() - at(from).getTime()) / 86_400_000);

export const DAY_IDS = DAYS.map((d) => d.id);
export const dayOf = (id: string): Day => DAYS.find((d) => d.id === id) ?? DAYS[1];
export const titleOf = (t: Table): string => t.title ?? `拜${t.who}`;
export const ALL_TABLES: Table[] = DAYS.flatMap((d) => d.tables);

/** 打開時先看哪一天：七天內有要拜的就看那天，不然先看除夕；都過了也停在除夕 */
export function firstDay(today: string): DayId {
  const next = DAYS.find((d) => d.date >= today);
  if (!next || next.id === "eve") return "eve";
  return daysBetween(today, next.date) <= 7 ? next.id : "eve";
}
