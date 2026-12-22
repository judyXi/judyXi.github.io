// AI 派工單產生器：表單資料、範例、組成交辦單文字的規則。
// 這個檔案沒有畫面，只放純資料和純函式，頁面元件從這裡拿。

export type BriefForm = {
  goal: string;
  why: string;
  where: string;
  criteria: string[];
  /** 紅線預設選項：id → 有沒有勾 */
  redPresets: Record<string, boolean>;
  redCustom: string[];
  reportExtra: string;
  deadline: string;
};

/** 〔 〕框起來的字＝還沒換成自己內容的空格；留著就不能複製 */
export const BLANK_RE = /〔[^〔〕\n]*〕/g;

export const RED_PRESETS = [
  { id: "outbound", text: "對外發送、發文、寄信：先給我看草稿，我說可以才送", on: true },
  { id: "delete", text: "刪除檔案、花錢、改行事曆：先問我", on: true },
  { id: "backup", text: "改任何檔案之前先備份，並告訴我備份在哪", on: true },
  { id: "ask", text: "不確定的事：最多問我 5 題，盡量給我 A／B／C 選項，不要開放式提問", on: true },
  { id: "nofake", text: "不准編造我的親身經驗、數字或對話", on: false },
  { id: "keep", text: "原本的檔案不修改、不刪除", on: false },
] as const;

/** 紅線全部取消時，成品仍保留的最基本一條 */
export const RED_FLOOR = "對外發送、刪除檔案、花錢之前，先問我";

export const REPORT_LINES = [
  "1) 做了什麼",
  "2) 成品在哪（完整路徑或網址）",
  "3) 怎麼驗證的（逐條貼驗收標準的檢查結果）",
  "4) 卡在哪、哪裡我要特別注意",
  "5) 下一步建議",
];
export const REPORT_FOOTER = "沒有驗證過的地方請寫「未驗證」，不要寫成已完成。";

/** 空格子在成品裡改成這些話，讓 AI 先問你，而不是把提示字貼進去 */
export const FALLBACK = {
  context: "沒有額外資料。需要什麼資料，開始前先問我。",
  criteria: "我還沒寫驗收標準。開始做之前，請先列出 3 條可以逐條檢查的驗收標準給我確認，我說可以再開始。",
  goalMissing: "〔先填第 1 格：目標〕",
};

export const FOLLOW_UP =
  "回報裡還沒附證據的驗收標準，請逐條補上檢查結果：成品的檔案位置或網址，加上內容前幾句。沒驗證過的請標「未驗證」，不要寫成已完成。";

export function defaultRedPresets(): Record<string, boolean> {
  return Object.fromEntries(RED_PRESETS.map((p) => [p.id, p.on]));
}

export function emptyForm(): BriefForm {
  return {
    goal: "",
    why: "",
    where: "",
    criteria: ["", "", ""],
    redPresets: defaultRedPresets(),
    redCustom: [""],
    reportExtra: "",
    deadline: "",
  };
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const lines = (arr: string[]) => arr.map(clean).filter(Boolean);

/** 把表單組成可以直接貼給 AI 的交辦單。沒填的格子不會出現提示字。 */
export function buildBrief(f: BriefForm): string {
  const out: string[] = ["【交辦單】", ""];

  out.push("1. 目標", clean(f.goal) || FALLBACK.goalMissing, "");

  out.push("2. 脈絡");
  const why = clean(f.why);
  const where = clean(f.where);
  if (why) out.push(`為什麼要做：${why}`);
  if (where) out.push(`資料在哪裡：${where}`);
  if (!why && !where) out.push(FALLBACK.context);
  out.push("");

  out.push("3. 驗收標準");
  const criteria = lines(f.criteria);
  if (criteria.length) criteria.forEach((c) => out.push(`- ${c}`));
  else out.push(FALLBACK.criteria);
  out.push("");

  out.push("4. 紅線");
  const red = [
    ...RED_PRESETS.filter((p) => f.redPresets[p.id]).map((p) => p.text),
    ...lines(f.redCustom),
  ];
  (red.length ? red : [RED_FLOOR]).forEach((r) => out.push(`- ${r}`));
  out.push("");

  out.push("5. 回報格式", "做完請用這五點回報：", ...REPORT_LINES, REPORT_FOOTER);
  const extra = clean(f.reportExtra);
  if (extra) out.push(extra);

  const deadline = clean(f.deadline);
  if (deadline) out.push("", `期限：${deadline}`);

  return out.join("\n");
}

export function findBlanks(text: string): string[] {
  return text.match(BLANK_RE) ?? [];
}

// ── 「怎樣才算完成」小教練 ─────────────────────────────

/** 模糊說法 → 能打勾的寫法（畫面上的對照表） */
export const VAGUE_TO_CHECKABLE = [
  { vague: "幫我整理好", checkable: "輸出一個檔案，每本書一段，最多 3 句話" },
  { vague: "寫清楚一點", checkable: "第一句先講結論，每段不超過 3 句" },
  { vague: "資料要正確", checkable: "每個數字附來源網址，查不到就寫「查不到」" },
  { vague: "不要太長", checkable: "全文 300 字以內" },
  { vague: "不要亂改", checkable: "原本的檔案沒被修改，改之前先備份" },
];

/** 點一下就加進驗收標準的常用寫法；〔 〕是要換成自己內容的地方 */
export const CRITERIA_CHIPS = [
  { label: "成品放哪", text: "成品存成一個檔案，放在〔資料夾或檔名〕" },
  { label: "幾個重點", text: "列出 5 個重點，不多不少" },
  { label: "每段多長", text: "每段最多 3 句話" },
  { label: "總字數", text: "全文 300 字以內" },
  { label: "結論先講", text: "第一句先講結論" },
  { label: "附來源", text: "每個重點附來源網址" },
  { label: "查不到要說", text: "查不到的寫「查不到」，不要猜" },
  { label: "不准自己編", text: "沒有出現資料裡沒寫的內容" },
  { label: "做成表格", text: "做成表格，欄位有〔例如：名稱、價格、優點、缺點〕" },
];

const VAGUE_WORDS: { words: string[]; tip: string }[] = [
  { words: ["整理好", "弄好", "處理好", "搞定", "弄一下", "整理一下"], tip: "寫出成品長什麼樣：一個檔案、幾段、放哪裡" },
  { words: ["清楚", "清晰", "好懂", "易懂"], tip: "第一句先講結論、每段最多 3 句" },
  { words: ["完整", "詳細", "仔細"], tip: "列出 5 個重點、每個重點附來源" },
  { words: ["簡單", "簡短", "精簡", "不要太長", "短一點"], tip: "全文 300 字以內" },
  { words: ["正確", "準確", "沒錯"], tip: "每個數字附來源網址，查不到寫「查不到」" },
  { words: ["好看", "漂亮", "美觀", "有質感", "好一點", "寫得好", "專業", "吸引人"], tip: "附一個你喜歡的範例，寫「格式照範例」，或寫出標題字數、段落數" },
  { words: ["盡量", "適當", "一些", "大概", "差不多", "幾個"], tip: "寫成數字，例如「3 個」「500 字以內」" },
];

// 這些詞裡剛好含有上面的字，但本身是具體的，不提醒
const NOT_VAGUE = ["完整路徑", "完整網址", "完整檔名"];

export type VagueHit = { word: string; tip: string };

// 目標只寫了動作、沒寫成品時的提醒
const GOAL_VAGUE = ["一下", "弄好", "整理好", "處理好", "搞定", "看看"];

export function goalHint(goal: string): string | null {
  const g = goal.trim();
  if (!g || !GOAL_VAGUE.some((w) => g.includes(w))) return null;
  return "這句只說了動作，還沒說成品。補上要交出什麼，例如「整理成一頁月度摘要」「做成一張比較表」。";
}

export function findVague(line: string): VagueHit | null {
  let s = line;
  for (const ok of NOT_VAGUE) s = s.split(ok).join("");
  for (const g of VAGUE_WORDS) {
    const word = g.words.find((w) => s.includes(w));
    if (word) return { word, tip: g.tip };
  }
  return null;
}

// ── 範例（假設情境，示範寫法）──────────────────────────

export type Example = { id: string; label: string; form: BriefForm };

function preset(extraOn: string[] = []): Record<string, boolean> {
  const r = defaultRedPresets();
  for (const id of extraOn) r[id] = true;
  return r;
}

export const EXAMPLES: Example[] = [
  {
    id: "notes",
    label: "整理筆記",
    form: {
      goal: "把「讀書筆記」資料夾裡這個月新增的筆記，整理成一頁月度摘要。",
      why: "我想月底回顧這個月讀了什麼，只有我自己看。",
      where: "筆記在「讀書筆記／本月」資料夾。",
      criteria: [
        "輸出一個檔案：讀書筆記／摘要／月度摘要.md",
        "每本書一個段落，最多 3 句話",
        "每個段落最後附原筆記的連結",
        "沒有出現我筆記裡沒寫過的內容",
      ],
      redPresets: preset(["keep"]),
      redCustom: ["不要上傳或分享任何東西"],
      reportExtra: "",
      deadline: "",
    },
  },
  {
    id: "research",
    label: "查資料比較",
    form: {
      goal: "比較 3 款手機記帳 App，幫我挑出最適合我的一款。",
      why: "我想開始記帳，只用手機，每月最多願意付 NT$100。",
      where: "沒有現成資料，請查各 App 的官方網站或 App Store 頁面。",
      criteria: [
        "做成一張表，欄位有：App 名稱、每月價格、能不能匯出、優點、缺點",
        "每個價格附官方網址和查詢日期",
        "查不到的格子寫「查不到」，不要猜",
        "表格下面用 3 句話以內說推薦哪一款、為什麼",
      ],
      redPresets: preset(),
      redCustom: ["不要幫我註冊、下載或訂閱任何東西"],
      reportExtra: "",
      deadline: "",
    },
  },
  {
    id: "letter",
    label: "寫一封信",
    form: {
      goal: "寫一封給房東的訊息草稿，請他這週安排人來修漏水的浴室水龍頭。",
      why: "想客氣但講清楚，讓他知道我哪些時間在家。",
      where: "我週二、週四晚上 7 點後在家；漏水照片我會自己附。",
      criteria: [
        "200 字以內",
        "第一段就講要修什麼、希望哪天來",
        "寫出我在家的兩個時段：週二、週四晚上 7 點後",
        "沒有出現我沒說過的事（例如漏了多久、修過幾次）",
      ],
      redPresets: preset(["nofake"]),
      redCustom: [],
      reportExtra: "草稿全文直接貼在對話裡，不要只給檔案位置。",
      deadline: "",
    },
  },
];

// ── 存在瀏覽器（只存在這台裝置，不上傳）──────────────────

export const STORAGE_KEY = "ai-brief:v1";

export type Saved = { form: BriefForm; editing: boolean; edited: string };

export function parseSaved(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    const base = emptyForm();
    const f = d?.form ?? {};
    const str = (v: unknown, fb: string) => (typeof v === "string" ? v : fb);
    const arr = (v: unknown, fb: string[]) =>
      Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : fb;
    const red = { ...base.redPresets };
    if (f.redPresets && typeof f.redPresets === "object") {
      for (const p of RED_PRESETS) if (typeof f.redPresets[p.id] === "boolean") red[p.id] = f.redPresets[p.id];
    }
    return {
      form: {
        goal: str(f.goal, ""),
        why: str(f.why, ""),
        where: str(f.where, ""),
        criteria: arr(f.criteria, base.criteria),
        redPresets: red,
        redCustom: arr(f.redCustom, base.redCustom),
        reportExtra: str(f.reportExtra, ""),
        deadline: str(f.deadline, ""),
      },
      editing: d?.editing === true,
      edited: str(d?.edited, ""),
    };
  } catch {
    return null;
  }
}

export function isBlank(f: BriefForm): boolean {
  return JSON.stringify(f) === JSON.stringify(emptyForm());
}
