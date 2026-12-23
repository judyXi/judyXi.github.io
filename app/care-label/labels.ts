// 洗標翻譯的圖案和解釋。每一枚都照官方原文列，改規定時先改這裡，再跑 node --test scripts/care-label/unit.test.mjs
// official 是原文照抄；text 是白話。白話不能比原文寬鬆。

export const TOOL_TITLE = "洗標翻譯";
export const TOOL_URL = "https://judyxi.github.io/care-label";
/** 最後一次打開官方原文核對的日子 */
export const CHECKED = "2026-12-23";

export type SystemId = "tw" | "jp" | "jpold";
export type SlotId = "wash" | "bleach" | "dry" | "iron" | "pro" | "wring" | "line";
export type GroupId = "wash" | "bleach" | "tumble" | "line" | "iron" | "dryclean" | "wetclean" | "wring";

/** 一枚圖案怎麼畫。外框、數字、線、點、叉都分開記，測試才比得出差在哪 */
export type Art = {
  base: "tub" | "triangle" | "tumble" | "square" | "iron" | "circle" | "washer" | "oldtub" | "flask" | "oldiron" | "oldcircle" | "twist" | "shirt";
  /** 盆裡的數字，或圓圈、舊標裡的字 */
  mark?: string;
  hand?: true;
  /** 圖案底下的橫線 */
  bars?: 1 | 2;
  dots?: 1 | 2 | 3;
  /** 方框裡的線：v 直、h 橫 */
  lines?: "v" | "vv" | "h" | "hh";
  shade?: true;
  /** 三角形裡的斜線 */
  slashes?: true;
  noSteam?: true;
  x?: true;
};

export type Wash =
  | { how: "machine"; max: number; cycle: 0 | 1 | 2 }
  | { how: "hand"; max: number }
  | { how: "no" };

export type Tone = "ok" | "limit" | "no";

export type Option = {
  id: string;
  art: Art;
  /** 圖案下面的小字，最多兩行 */
  cap: [string, string?];
  /** 翻成白話的一句 */
  text: string;
  /** 結論裡的短句 */
  brief: string;
  tone: Tone;
  official: string;
  /** 同一枚在舊版原文裡寫得不一樣，或需要多說一句 */
  aside?: string;
  wash?: Wash;
  /** 洗完能不能脫水：no 不要脫水、short 短短脫一下 */
  spin?: "no" | "short";
};

export type Group = {
  id: GroupId;
  /** 整張翻譯那一欄的名字 */
  name: string;
  /** 格子上面的提示，只有同一種外框裡有兩類時才需要 */
  title?: string;
  sections: { title?: string; heads?: string[]; options: Option[] }[];
  absent: string;
};

export type Slot = { id: SlotId; name: string; shape: string; art: Art; tip: string; groups: Group[] };

export type SourceId = "tw" | "twrule" | "twtextile" | "jp24" | "jp24news" | "jp16" | "jp16meti" | "jpold" | "ginetex" | "copyright" | "trademark";

export const SOURCES: Record<SourceId, { who: string; name: string; when: string; url: string }> = {
  tw: { who: "經濟部標準檢驗局", name: "服飾標示基準洗燙處理方法之洗標圖案", when: "檔案 2022/11/22 版", url: "https://www.bsmi.gov.tw/wSite/public/Attachment/f11111024276204.pdf" },
  twrule: { who: "經濟部標準檢驗局", name: "服飾標示基準", when: "2023/5/18 生效", url: "https://www.bsmi.gov.tw/wSite/public/Attachment/f1673570713339.pdf" },
  twtextile: { who: "經濟部標準檢驗局", name: "織品標示基準洗燙處理方法之洗標圖案", when: "檔案 2022/10/25 版", url: "https://keelung.bsmi.gov.tw/wSite/public/Attachment/f1682469937451.pdf" },
  jp24: { who: "日本消費者廳", name: "洗濯表示（令和 6 年 8 月 20 日以降）", when: "2024/8/20 起", url: "https://www.caa.go.jp/policies/policy/representation/household_goods/guide/wash_02.html" },
  jp24news: { who: "日本消費者廳", name: "繊維製品品質表示規程の改正について", when: "2024/8/20 公告", url: "https://www.caa.go.jp/policies/policy/representation/household_goods/information/operation/assets/representation_cms219_240820_01.pdf" },
  jp16: { who: "日本消費者廳", name: "洗濯表示（平成 28 年 12 月 1 日～令和 6 年 8 月 19 日）", when: "2016/12/1 到 2024/8/19", url: "https://www.caa.go.jp/policies/policy/representation/household_goods/guide/wash_01.html" },
  jp16meti: { who: "日本經濟產業省", name: "衣類の新しい「取扱い表示」で上手な洗濯！", when: "2016 年小冊子", url: "https://www.meti.go.jp/policy/economy/hyojun-kijun/keihatsu/pamphlet/pdf/sentakupanf.pdf" },
  jpold: { who: "日本消費者廳", name: "洗濯表示（平成 28 年 11 月 30 日まで）", when: "2016/11/30 以前", url: "https://www.caa.go.jp/policies/policy/representation/household_goods/guide/wash.html" },
  ginetex: { who: "GINETEX", name: "Care labelling", when: "商標說明", url: "https://www.ginetex.net/GB/labelling/labelling.asp" },
  copyright: { who: "全國法規資料庫", name: "著作權法第 9 條", when: "", url: "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=J0070017&flno=9" },
  trademark: { who: "全國法規資料庫", name: "商標法第 5 條、第 36 條", when: "", url: "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=J0070001&flno=36" },
};

const CYCLE = ["一般洗", "溫和洗", "最輕柔"] as const;
const PROGRAM = ["選一般洗程", "選溫和的洗程（柔洗、弱洗）", "選最輕柔的洗程"] as const;
const CN = { 30: "三十", 40: "四十", 50: "五十", 60: "六十", 70: "七十", 95: "九十五" } as const;
type Deg = keyof typeof CN;

function machine(max: Deg, cycle: 0 | 1 | 2, official: string): Option {
  return {
    id: `m${max}${cycle ? `-${cycle}` : ""}`,
    art: { base: "tub", mark: String(max), ...(cycle ? { bars: cycle } : {}) },
    cap: [`${max} 度`, CYCLE[cycle]],
    text: `可以丟洗衣機。水溫最高 ${max} 度，${PROGRAM[cycle]}。`,
    brief: "",
    tone: "ok",
    official,
    wash: { how: "machine", max, cycle },
  };
}
const twMachine = (max: Deg, cycle: 0 | 1 | 2) => machine(max, cycle, `最高水洗溫度攝氏${CN[max]}度，${["標準", "溫和", "極輕柔"][cycle]}洗程序。`);
const jpMachine = (max: Deg, cycle: 0 | 1 | 2) => machine(max, cycle, `液温は、${max}℃を限度とし、洗濯機で${["通常の", "弱い", "非常に弱い"][cycle]}洗濯処理ができる。`);

function hand(max: 30 | 40, bar: boolean, official: string): Option {
  return {
    id: bar ? "hand-1" : "hand",
    art: { base: "tub", hand: true, ...(bar ? { bars: 1 as const } : {}) },
    cap: [bar ? "手，一條線" : "手，沒有線", `${max} 度手洗`],
    text: `不要丟洗衣機，用手洗。水溫最高 ${max} 度。`,
    brief: "",
    tone: "limit",
    official,
    wash: { how: "hand", max },
  };
}
const noWash = (official: string): Option => ({
  id: "nowash",
  art: { base: "tub", x: true },
  cap: ["打叉", "不能水洗"],
  text: "不能水洗，洗衣機和手洗都不行。",
  brief: "",
  tone: "no",
  official,
  wash: { how: "no" },
});

type Words = { text: string; official: string; aside?: string };
const HEADS = ["底下沒有線", "底下一條線", "底下兩條線"];

/** 台灣和日本新標長得一樣的圖案，解釋各自照各自的原文 */
function modernSlots(w: {
  wash: Group["sections"];
  washAbsent: string;
  absent: { bleach: string; tumble: string; line: string; iron: string; pro: string };
  bleach: Record<"any" | "oxy" | "x", Words>;
  tumble: Record<"2" | "1" | "x", Words>;
  line: Record<"v" | "vv" | "h" | "hh" | "sv" | "svv" | "sh" | "shh", Words>;
  iron: Record<"3" | "2" | "1" | "x", Words> & { dry?: Words };
  dry: Record<"P" | "P1" | "F" | "F1" | "x", Words>;
  wet: Record<"W" | "W1" | "W2" | "x", Words>;
}): Slot[] {
  const line = (id: keyof typeof w.line, cap: [string, string?], brief: string): Option => {
    const shade = id.startsWith("s");
    const lines = (shade ? id.slice(1) : id) as NonNullable<Art["lines"]>;
    return { id: `l-${id}`, art: { base: "square", lines, ...(shade ? { shade } : {}) }, cap, brief, tone: "ok", ...(lines.length === 2 ? { spin: "no" as const } : {}), ...w.line[id] };
  };
  return [
    {
      id: "wash", name: "水洗", shape: "水盆", art: { base: "tub" },
      tip: "先對數字，再看盆底下有幾條線。",
      groups: [{ id: "wash", name: "水洗", sections: w.wash, absent: w.washAbsent }],
    },
    {
      id: "bleach", name: "漂白", shape: "三角形", art: { base: "triangle" },
      tip: "看三角形裡面有沒有斜線。",
      groups: [{
        id: "bleach", name: "漂白", absent: w.absent.bleach,
        sections: [{ options: [
          { id: "b-any", art: { base: "triangle" }, cap: ["空的", "可以漂白"], brief: "可以漂白", tone: "ok", ...w.bleach.any },
          { id: "b-oxy", art: { base: "triangle", slashes: true }, cap: ["兩條斜線", "限含氧漂白"], brief: "只能用含氧漂白", tone: "limit", ...w.bleach.oxy },
          { id: "b-x", art: { base: "triangle", x: true }, cap: ["打叉", "不能漂白"], brief: "不能漂白", tone: "no", ...w.bleach.x },
        ] }],
      }],
    },
    {
      id: "dry", name: "烘、晾", shape: "方形", art: { base: "square" },
      tip: "有圓是烘衣機，有線是晾法。",
      groups: [
        {
          id: "tumble", name: "烘衣機", title: "方框裡有圓：烘衣機", absent: w.absent.tumble,
          sections: [{ options: [
            { id: "t-1", art: { base: "tumble", dots: 1 }, cap: ["一個點", "低溫烘"], brief: "可以低溫烘", tone: "limit", ...w.tumble[1] },
            { id: "t-2", art: { base: "tumble", dots: 2 }, cap: ["兩個點", "一般烘"], brief: "可以烘", tone: "ok", ...w.tumble[2] },
            { id: "t-x", art: { base: "tumble", x: true }, cap: ["打叉", "不能烘"], brief: "不能烘", tone: "no", ...w.tumble.x },
          ] }],
        },
        {
          id: "line", name: "晾乾", title: "方框裡有線：怎麼晾", absent: w.absent.line,
          sections: [{ options: [
            line("v", ["直線", "掛著晾"], "掛著晾"),
            line("vv", ["兩條直線", "掛著滴乾"], "掛著滴乾"),
            line("sv", ["斜＋直", "陰涼處掛"], "陰涼處掛著晾"),
            line("svv", ["斜＋兩直", "陰涼掛著滴"], "陰涼處掛著滴乾"),
            line("h", ["橫線", "平放晾"], "平放晾乾"),
            line("hh", ["兩條橫線", "平放滴乾"], "平放滴乾"),
            line("sh", ["斜＋橫", "陰涼平放"], "陰涼處平放晾乾"),
            line("shh", ["斜＋兩橫", "陰涼平放滴"], "陰涼處平放滴乾"),
          ] }],
        },
      ],
    },
    {
      id: "iron", name: "熨燙", shape: "熨斗", art: { base: "iron" },
      tip: "數熨斗裡有幾個點。",
      groups: [{
        id: "iron", name: "熨燙", absent: w.absent.iron,
        sections: [{ options: [
          { id: "i-1", art: { base: "iron", dots: 1 }, cap: ["一個點", "低溫"], brief: "低溫熨、別用蒸氣", tone: "limit", ...w.iron[1] },
          { id: "i-2", art: { base: "iron", dots: 2 }, cap: ["兩個點", "中溫"], brief: "中溫熨", tone: "ok", ...w.iron[2] },
          { id: "i-3", art: { base: "iron", dots: 3 }, cap: ["三個點", "高溫"], brief: "可以高溫熨", tone: "ok", ...w.iron[3] },
          ...(w.iron.dry ? [{ id: "i-1-dry", art: { base: "iron", dots: 1, noSteam: true }, cap: ["蒸氣打叉", "低溫無蒸氣"], brief: "低溫熨、別用蒸氣", tone: "limit", ...w.iron.dry } satisfies Option] : []),
          { id: "i-x", art: { base: "iron", x: true }, cap: ["打叉", "不能熨"], brief: "不能熨", tone: "no", ...w.iron.x },
        ] }],
      }],
    },
    {
      id: "pro", name: "送洗", shape: "圓形", art: { base: "circle" },
      tip: "給洗衣店看的，跟機洗無關。",
      groups: [
        {
          id: "dryclean", name: "乾洗", title: "裡面是 P、F，或整個打叉：乾洗", absent: w.absent.pro,
          sections: [{ options: [
            { id: "d-P", art: { base: "circle", mark: "P" }, cap: ["P", "可乾洗"], brief: "可以乾洗", tone: "ok", ...w.dry.P },
            { id: "d-P1", art: { base: "circle", mark: "P", bars: 1 }, cap: ["P 一條線", "溫和乾洗"], brief: "可以溫和乾洗", tone: "limit", ...w.dry.P1 },
            { id: "d-x", art: { base: "circle", x: true }, cap: ["打叉", "不能乾洗"], brief: "不能乾洗", tone: "no", ...w.dry.x },
            { id: "d-F", art: { base: "circle", mark: "F" }, cap: ["F", "可乾洗"], brief: "可以乾洗（F 類溶劑）", tone: "limit", ...w.dry.F },
            { id: "d-F1", art: { base: "circle", mark: "F", bars: 1 }, cap: ["F 一條線", "溫和乾洗"], brief: "可以溫和乾洗（F 類溶劑）", tone: "limit", ...w.dry.F1 },
          ] }],
        },
        {
          id: "wetclean", name: "專業濕洗", title: "裡面是 W：專業濕洗", absent: w.absent.pro,
          sections: [{ options: [
            { id: "w-W", art: { base: "circle", mark: "W" }, cap: ["W", "可濕洗"], brief: "洗衣店可以濕洗", tone: "ok", ...w.wet.W },
            { id: "w-W1", art: { base: "circle", mark: "W", bars: 1 }, cap: ["W 一條線", "溫和濕洗"], brief: "洗衣店可以溫和濕洗", tone: "limit", ...w.wet.W1 },
            { id: "w-W2", art: { base: "circle", mark: "W", bars: 2 }, cap: ["W 兩條線", "極輕柔"], brief: "洗衣店可以極輕柔濕洗", tone: "limit", ...w.wet.W2 },
            { id: "w-x", art: { base: "circle", mark: "W", x: true }, cap: ["W 打叉", "不能濕洗"], brief: "不能專業濕洗", tone: "no", ...w.wet.x },
          ] }],
        },
      ],
    },
  ];
}

const DRIP_TW = "台灣原文只寫「滴乾」。同一枚圖案，日本原文寫明是不脫水直接晾。";
const TW_NEED = "標籤上沒有這一枚。台灣規定五種都要標，這張可能不完整，先別猜。";
const TW_EITHER = "標籤上沒有這一枚。台灣規定烘乾和晾乾可以只標一種，沒標就是沒說。";

const TW: Slot[] = modernSlots({
  wash: [
    { heads: HEADS, options: [twMachine(30, 0), twMachine(30, 1), twMachine(30, 2), twMachine(40, 0), twMachine(40, 1), twMachine(40, 2)] },
    { title: "裡面是手，或打叉", options: [{ ...hand(40, false, "以手洗滌，水溫最高不應超過攝氏四十度。"), aside: "底下多一條線的，是日本 2024/8/20 起的圖案，最高 30 度，請改選日本新標。" }, noWash("不可水洗。")] },
    { title: "50 度以上", options: [twMachine(50, 0), twMachine(50, 1), twMachine(60, 0), twMachine(60, 1), twMachine(70, 0), twMachine(95, 0)] },
  ],
  washAbsent: TW_NEED,
  absent: { bleach: TW_NEED, tumble: TW_EITHER, line: TW_EITHER, iron: TW_NEED, pro: "標籤上沒有這一枚，沒說可不可以。送洗時把洗標給店家看。" },
  bleach: {
    any: { text: "可以漂白，哪一種漂白劑都行。", official: "可使用任何漂白劑。" },
    oxy: { text: "只能用含氧、不含氯的漂白劑。一般的含氯漂白水不行。", official: "只可使用含氧/無氯漂白劑。" },
    x: { text: "不能漂白。", official: "不可漂白。" },
  },
  tumble: {
    2: { text: "可以烘，用一般溫度，排風最高 80 度。", official: "可翻滾烘乾，使用一般溫度，最高排風溫度攝氏八十度。" },
    1: { text: "可以烘，要用低溫，排風最高 60 度。", official: "可翻滾烘乾，使用較低溫度，最高排風溫度攝氏六十度。" },
    x: { text: "不能用烘衣機。", official: "不可翻滾烘乾。" },
  },
  line: {
    v: { text: "掛起來晾乾。", official: "懸掛晾乾。" },
    vv: { text: "不要脫水，濕濕的掛著滴乾。", official: "懸掛滴乾。", aside: DRIP_TW },
    h: { text: "攤平晾乾，不要掛。", official: "平攤晾乾。" },
    hh: { text: "不要脫水，濕濕的攤平滴乾。", official: "平攤滴乾。", aside: DRIP_TW },
    sv: { text: "在陰涼處掛起來晾乾，不要曬太陽。", official: "在陰涼處懸掛晾乾。" },
    svv: { text: "不要脫水，在陰涼處掛著滴乾。", official: "在陰涼處懸掛滴乾。", aside: DRIP_TW },
    sh: { text: "在陰涼處攤平晾乾，不要曬太陽。", official: "在陰涼處平攤晾乾。" },
    shh: { text: "不要脫水，在陰涼處攤平滴乾。", official: "在陰涼處平攤滴乾。", aside: DRIP_TW },
  },
  iron: {
    3: { text: "可以熨，底板最高 200 度（高溫）。", official: "熨斗底板最高溫度攝氏二百度之熨燙及壓燙。" },
    2: { text: "可以熨，底板最高 150 度（中溫）。", official: "熨斗底板最高溫度攝氏一百五十度之熨燙及壓燙。" },
    1: { text: "可以熨，底板最高 110 度（低溫），不要用蒸氣。", official: "熨斗底板最高溫度攝氏一百一十度之熨燙及壓燙，且不應使用蒸氣。(蒸氣燙可能導致不可回復的損傷)。" },
    x: { text: "不能熨，也不能壓燙。", official: "不可熨燙及壓燙。" },
  },
  dry: {
    P: { text: "可以送乾洗，一般程序。店家看 P 選溶劑。", official: "用四氯乙烯及所有編列於(F)字樣所使用溶劑的專業乾洗，並採標準乾洗程序。" },
    P1: { text: "可以送乾洗，請店家用溫和程序。", official: "用四氯乙烯及所有編列於(F)字樣所使用溶劑的專業乾洗，並採溫和乾洗程序。" },
    F: { text: "可以送乾洗，但溶劑只能用 F 這類（碳氫）。把洗標給店家看。", official: "用碳氫化物(蒸餾溫度在攝氏一百五十度至二百一十度之間，閃點在攝氏三十八度至七十度之間)乾洗溶劑的專業乾洗，並採標準乾洗程序。" },
    F1: { text: "可以送乾洗，溶劑只能用 F 這類（碳氫），還要用溫和程序。", official: "用碳氫化物(蒸餾溫度在攝氏一百五十度至二百一十度之間，閃點在攝氏三十八度至七十度之間)乾洗溶劑的專業乾洗，並採溫和乾洗程序。" },
    x: { text: "不能乾洗。", official: "不可以專業乾洗。" },
  },
  wet: {
    W: { text: "洗衣店可以做專業濕洗，一般程序。這不是在家水洗。", official: "專業濕洗，並採標準濕洗程序。" },
    W1: { text: "洗衣店可以做專業濕洗，要用溫和程序。這不是在家水洗。", official: "專業濕洗，並採溫和濕洗程序。" },
    W2: { text: "洗衣店可以做專業濕洗，要用極輕柔程序。這不是在家水洗。", official: "專業濕洗，並採極輕柔濕洗程序。" },
    x: { text: "洗衣店也不能做專業濕洗。", official: "不可以專業濕洗。" },
  },
});

const JP_ABSENT = "標籤上沒有這一枚。日本規定沒印的那種等於沒禁止，但也可能是磨掉了，沒把握就先別做。";
const NEW24 = "2024/8/20 新規定標的";

const JP: Slot[] = modernSlots({
  wash: [
    { heads: HEADS, options: [jpMachine(30, 0), jpMachine(30, 1), jpMachine(30, 2), jpMachine(40, 0), jpMachine(40, 1), jpMachine(40, 2)] },
    {
      title: "裡面是手，或打叉",
      options: [
        { ...hand(40, false, "液温は、40℃を限度とし、手洗いによる洗濯処理ができる。"), aside: "日本官方 2016 年那頁有一張表寫 30 度，另一張表和其他官方文件都寫 40 度，這裡照 40 度。想保險就用 30 度以下。" },
        hand(30, true, "液温は、30℃を限度とし、手洗いによる洗濯処理ができる。"),
        noWash("洗濯処理はできない。"),
      ],
    },
    { title: "50 度以上", options: [jpMachine(50, 0), jpMachine(50, 1), jpMachine(60, 0), jpMachine(60, 1), jpMachine(70, 0), jpMachine(95, 0)] },
  ],
  washAbsent: JP_ABSENT,
  absent: { bleach: JP_ABSENT, tumble: JP_ABSENT, line: JP_ABSENT, iron: JP_ABSENT, pro: JP_ABSENT },
  bleach: {
    any: { text: "可以漂白，含氯、含氧的都行。", official: "塩素系及び酸素系漂白剤による漂白処理ができる。" },
    oxy: { text: "只能用含氧的漂白劑。一般的含氯漂白水不行。", official: "酸素系漂白剤による漂白処理ができるが、塩素系漂白剤による漂白処理はできない。" },
    x: { text: "不能漂白。", official: "漂白処理はできない。" },
  },
  tumble: {
    2: { text: "可以烘，用一般溫度，排風最高 80 度。", official: "洗濯処理後のタンブル乾燥処理ができる。高温乾燥：排気温度の上限は最高80℃" },
    1: { text: "可以烘，要用低溫，排風最高 60 度。", official: "洗濯処理後のタンブル乾燥処理ができる。低温乾燥：排気温度の上限は最高60℃" },
    x: { text: "不能用烘衣機。", official: "洗濯処理後のタンブル乾燥処理はできない。" },
  },
  line: {
    v: { text: "脫水後掛起來晾乾。", official: "つり干し乾燥がよい" },
    vv: { text: "不要脫水，濕濕的掛著滴乾。", official: "ぬれつり干し乾燥がよい（縦の二本線は、脱水を行わないぬれつり干し乾燥を表す）" },
    h: { text: "脫水後攤平晾乾，不要掛。", official: "平干し乾燥がよい" },
    hh: { text: "不要脫水，濕濕的攤平滴乾。", official: "ぬれ平干し乾燥がよい（横の二本線は、脱水を行わないぬれ平干し乾燥を表す）" },
    sv: { text: "脫水後在陰涼處掛著晾乾，不要曬太陽。", official: "日陰でのつり干し乾燥がよい" },
    svv: { text: "不要脫水，在陰涼處掛著滴乾。", official: "日陰でのぬれつり干し乾燥がよい" },
    sh: { text: "脫水後在陰涼處攤平晾乾，不要曬太陽。", official: "日陰での平干し乾燥がよい" },
    shh: { text: "不要脫水，在陰涼處攤平滴乾。", official: "日陰でのぬれ平干し乾燥がよい" },
  },
  iron: {
    3: { text: "可以熨，底板最高 200 度（高溫）。", official: "底面温度 200℃を限度としてアイロン仕上げ処理ができる。", aside: `照 ${NEW24}，可以到 210 度。圖案一樣分不出來，先照低的。` },
    2: { text: "可以熨，底板最高 150 度（中溫）。", official: "底面温度 150℃を限度としてアイロン仕上げ処理ができる。", aside: `照 ${NEW24}，可以到 160 度。圖案一樣分不出來，先照低的。` },
    1: { text: "可以熨，底板最高 110 度（低溫），不要用蒸氣。", official: "底面温度110℃を限度としてスチームなしでアイロン仕上げ処理ができる。", aside: `照 ${NEW24}，可以到 120 度，也沒禁止蒸氣。圖案一樣分不出來，先照嚴的。` },
    dry: { text: "可以熨，底板最高 120 度（低溫），不要用蒸氣。", official: "底面温度120℃を限度としてスチームなしでアイロン仕上げ処理ができる。スチームアイロンは不可逆的な損傷を引き起こす可能性がある。" },
    x: { text: "不能熨。", official: "アイロン仕上げ処理はできない。" },
  },
  dry: {
    P: { text: "可以送乾洗，一般程序。店家看 P 選溶劑。", official: "パークロロエチレン及び記号Fの欄に規定の溶剤でのドライクリーニング処理ができる。通常の処理" },
    P1: { text: "可以送乾洗，請店家用溫和程序。", official: "パークロロエチレン及び記号Fの欄に規定の溶剤でのドライクリーニング処理ができる。弱い処理" },
    F: { text: "可以送乾洗，但溶劑只能用 F 這類（石油系）。把洗標給店家看。", official: "石油系溶剤（蒸留温度150℃～210℃、引火点38℃～）でのドライクリーニング処理ができる。通常の処理" },
    F1: { text: "可以送乾洗，溶劑只能用 F 這類（石油系），還要用溫和程序。", official: "石油系溶剤（蒸留温度150℃～210℃、引火点38℃～）でのドライクリーニング処理ができる。弱い処理" },
    x: { text: "不能乾洗。", official: "ドライクリーニング処理ができない。" },
  },
  wet: {
    W: { text: "洗衣店可以做專業濕洗，一般程序。這不是在家水洗。", official: "ウエットクリーニング処理ができる。通常の処理" },
    W1: { text: "洗衣店可以做專業濕洗，要用溫和程序。這不是在家水洗。", official: "ウエットクリーニング処理ができる。弱い処理" },
    W2: { text: "洗衣店可以做專業濕洗，要用極輕柔程序。這不是在家水洗。", official: "ウエットクリーニング処理ができる。非常に弱い処理" },
    x: { text: "洗衣店也不能做專業濕洗。", official: "ウエットクリーニング処理はできない。" },
  },
});

const OLD_MAY_SKIP = "標籤上沒有這一枚。舊標有時會省略，看不出來可不可以。";

const oldMachine = (id: string, max: Deg, weak: boolean, official: string): Option => ({
  id: `o${id}`,
  art: { base: "washer", mark: weak ? `弱${max}` : String(max) },
  cap: [weak ? `弱 ${max}` : `${max} 度`, weak ? "弱水流" : "一般洗"],
  text: weak ? `可以丟洗衣機，選弱水流。水溫最高 ${max} 度。輕輕手洗也可以。` : `可以丟洗衣機。水溫最高 ${max} 度，選一般洗程。`,
  brief: "",
  tone: "ok",
  official,
  wash: { how: "machine", max, cycle: weak ? 1 : 0 },
});

const JPOLD: Slot[] = [
  {
    id: "wash", name: "水洗", shape: "洗衣機、水盆", art: { base: "washer" },
    tip: "像洗衣機的是機洗，像水盆的是手洗。數字下面寫「中性」就用中性洗劑。",
    groups: [{
      id: "wash", name: "水洗", absent: "標籤上沒有這一枚。日本舊標不能省略水洗，可能是磨掉了，先別猜。",
      sections: [
        { options: [
          oldMachine("105", 30, true, "液温は、30℃を限度とし、洗濯機の弱水流又は弱い手洗い（振り洗い、押し洗い及びつかみ洗いがある）がよい。"),
          oldMachine("104", 40, true, "液温は、40℃を限度とし、洗濯機の弱水流又は弱い手洗い（振り洗い、押し洗い及びつかみ洗い）がよい。"),
          oldMachine("103", 40, false, "液温は、40℃を限度とし、洗濯機による洗濯が出来る。"),
          { id: "o106", art: { base: "oldtub", mark: "30", hand: true }, cap: ["手洗イ 30", "只能手洗"], text: "不要丟洗衣機，輕輕手洗。水溫最高 30 度。", brief: "", tone: "limit", official: "液温は、30℃を限度とし、弱い手洗い（振り洗い、押し洗い及びつかみ洗いがある）がよい。（洗濯機は使用できない。）", wash: { how: "hand", max: 30 } },
          { id: "o107", art: { base: "oldtub", x: true }, cap: ["打叉", "不能水洗"], text: "不能水洗，洗衣機和手洗都不行。", brief: "", tone: "no", official: "水洗いはできない。", wash: { how: "no" } },
          oldMachine("102", 60, false, "液温は、60℃を限度とし、洗濯機による洗濯が出来る。"),
          oldMachine("101", 95, false, "液温は、95℃を限度とし、洗濯が出来る。"),
        ] },
      ],
    }],
  },
  {
    id: "bleach", name: "漂白", shape: "燒瓶", art: { base: "flask" },
    tip: "舊標只管含氯漂白，裡面寫「エンソサラシ」。",
    groups: [{
      id: "bleach", name: "漂白", absent: OLD_MAY_SKIP,
      sections: [{ options: [
        { id: "o201", art: { base: "flask", mark: "エンソ" }, cap: ["沒打叉", "含氯可以"], text: "可以用含氯漂白劑。", brief: "可以用含氯漂白", tone: "ok", official: "塩素系漂白剤による漂白ができる。" },
        { id: "o202", art: { base: "flask", mark: "エンソ", x: true }, cap: ["打叉", "含氯不行"], text: "不能用含氯漂白劑。含氧的行不行，舊標沒有寫。", brief: "不能用含氯漂白", tone: "no", official: "塩素系漂白剤による漂白はできない。" },
      ] }],
    }],
  },
  {
    id: "iron", name: "熨燙", shape: "熨斗", art: { base: "oldiron" },
    tip: "看熨斗裡的字。底下有波浪線，就要墊一塊布再熨。",
    groups: [{
      id: "iron", name: "熨燙", absent: OLD_MAY_SKIP,
      sections: [{ options: [
        { id: "o303", art: { base: "oldiron", mark: "低" }, cap: ["低", "低溫"], text: "可以熨，低溫，最高 120 度。", brief: "低溫熨", tone: "limit", official: "アイロンは120℃を限度とし、低い温度（80～120℃まで）で掛けるのがよい。" },
        { id: "o302", art: { base: "oldiron", mark: "中" }, cap: ["中", "中溫"], text: "可以熨，中溫，最高 160 度。", brief: "中溫熨", tone: "ok", official: "アイロンは160℃を限度とし、中程度の温度（140～160℃まで）で掛けるのがよい。" },
        { id: "o301", art: { base: "oldiron", mark: "高" }, cap: ["高", "高溫"], text: "可以熨，高溫，最高 210 度。", brief: "可以高溫熨", tone: "ok", official: "アイロンは210℃を限度とし、高い温度（180～210℃まで）で掛けるのがよい。" },
        { id: "o304", art: { base: "oldiron", x: true }, cap: ["打叉", "不能熨"], text: "不能熨。", brief: "不能熨", tone: "no", official: "アイロン掛けはできない。" },
      ] }],
    }],
  },
  {
    id: "pro", name: "送洗", shape: "圓形", art: { base: "oldcircle" },
    tip: "給洗衣店看的，跟機洗無關。",
    groups: [{
      id: "dryclean", name: "乾洗", absent: OLD_MAY_SKIP,
      sections: [{ options: [
        { id: "o401", art: { base: "oldcircle", mark: "ドライ" }, cap: ["ドライ", "可乾洗"], text: "可以送乾洗。", brief: "可以乾洗", tone: "ok", official: "ドライクリーニングができる。溶剤は、パークロロエチレン又は石油系のものを使用する。" },
        { id: "o402", art: { base: "oldcircle", mark: "ドライセキユ系" }, cap: ["セキユ系", "限石油系"], text: "可以送乾洗，但溶劑只能用石油系。把洗標給店家看。", brief: "可以乾洗（石油系）", tone: "limit", official: "ドライクリーニングができる。溶剤は、石油系のものを使用する。" },
        { id: "o403", art: { base: "oldcircle", mark: "ドライ", x: true }, cap: ["打叉", "不能乾洗"], text: "不能乾洗。", brief: "不能乾洗", tone: "no", official: "ドライクリーニングはできない。" },
      ] }],
    }],
  },
  {
    id: "wring", name: "擰乾", shape: "像糖果", art: { base: "twist" },
    tip: "像一條擰起來的毛巾。",
    groups: [{
      id: "wring", name: "擰乾、脫水", absent: OLD_MAY_SKIP,
      sections: [{ options: [
        { id: "o501", art: { base: "twist", mark: "ヨワク" }, cap: ["ヨワク", "輕輕擰"], text: "用手就輕輕擰；用洗衣機脫水，時間要短。", brief: "輕輕擰、脫水要短", tone: "limit", official: "手絞りの場合は弱く、遠心脱水の場合は、短時間で絞るのがよい。", spin: "short" },
        { id: "o502", art: { base: "twist", x: true }, cap: ["打叉", "不能擰"], text: "不能擰，也不要脫水。", brief: "不能擰、不要脫水", tone: "no", official: "絞ってはいけない。", spin: "no" },
      ] }],
    }],
  },
  {
    id: "line", name: "晾乾", shape: "上衣", art: { base: "shirt" },
    tip: "看衣服裡有沒有「平」字，右下角有沒有斜線。",
    groups: [{
      id: "line", name: "晾乾", absent: OLD_MAY_SKIP,
      sections: [{ options: [
        { id: "o601", art: { base: "shirt" }, cap: ["空的", "掛著晾"], text: "掛起來晾乾。", brief: "掛著晾", tone: "ok", official: "つり干しがよい。" },
        { id: "o602", art: { base: "shirt", shade: true }, cap: ["有斜線", "陰涼處掛"], text: "在陰涼處掛起來晾乾。", brief: "陰涼處掛著晾", tone: "ok", official: "日陰のつり干しがよい。" },
        { id: "o603", art: { base: "shirt", mark: "平" }, cap: ["平", "平放晾"], text: "攤平晾乾，不要掛。", brief: "平放晾乾", tone: "ok", official: "平干しがよい。" },
        { id: "o604", art: { base: "shirt", mark: "平", shade: true }, cap: ["平＋斜線", "陰涼處平放"], text: "在陰涼處攤平晾乾。", brief: "陰涼處平放晾乾", tone: "ok", official: "日陰の平干しがよい。" },
      ] }],
    }],
  },
];

export type System = { id: SystemId; name: string; years: string; help: string; source: SourceId; slots: Slot[]; never?: string };

export const SYSTEMS: System[] = [
  { id: "tw", name: "台灣", years: "現行", source: "tw", slots: TW, help: "圖案像下面這樣，就先選台灣。" },
  { id: "jp", name: "日本新標", years: "2016/12 起", source: "jp24", slots: JP, help: "圖案跟台灣幾乎一樣，差在手洗、熨斗的溫度。" },
  { id: "jpold", name: "日本舊標", years: "2016/11 以前", source: "jpold", slots: JPOLD, help: "圖案像洗衣機、上衣，裡面有日文字。", never: "舊標沒有烘衣機的圖案，能不能烘看不出來。" },
];

/** 日本新標裡，原文引自 2016 年版的那幾枚（2024 年版放寬過，圖案分不出來） */
export const FROM_JP16 = new Set(["i-3", "i-2", "i-1", "d-P", "d-P1", "d-F", "d-F1"]);

export const systemOf = (id: SystemId) => SYSTEMS.find((s) => s.id === id)!;
export const groupsOf = (id: SystemId) => systemOf(id).slots.flatMap((s) => s.groups);
export const optionsOf = (g: Group) => g.sections.flatMap((s) => s.options);
export const sourceOf = (system: SystemId, optionId: string): SourceId => (system === "jp" && FROM_JP16.has(optionId) ? "jp16" : systemOf(system).source);
