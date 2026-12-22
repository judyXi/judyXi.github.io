// 接案服務頁（/services）的文字與開關。要改文案、要不要公開價格，都改這個檔；排版在 app/services/page.tsx。
// 聯絡信箱沿用 lib/site.ts 的 SITE.email，不在這裡重寫。

export const SERVICES_SETTINGS = {
  // ★ 要不要公開價格
  //   false：只寫「依範圍報價」和費用怎麼估（2026-12-22 三個價格都還是內部估價，先關著）
  //   true ：每個套餐多一行下面 price 寫的參考價
  showPrices: false,
  // ★ A 套餐的 Apps Script 用 Google 測試帳號實際跑過 3 筆之後，改成 true
  //   頁面上「Google 帳號實機驗收：合作時做」會換成「已在 Google 帳號實際跑過」
  formKitVerifiedOnGoogle: false,
};

export type Tone = "ok" | "sim" | "todo";

export interface ServiceDemo {
  label: string;
  href: string;
  note: string;
}

export interface ServicePackage {
  id: "A" | "B" | "C";
  name: string;
  pain: string; // 「你比較像哪一種」的那句話
  short: string; // 一句話：幫你省下哪一步
  fit: string[]; // 適合誰
  get: string[]; // 你會拿到
  costFactors: string[]; // 費用怎麼估
  price: string; // showPrices 為 true 才顯示
  accept: string; // 怎麼算完成
  extra?: string; // 補充說明
  demos: ServiceDemo[];
  status: { label: string; tone: Tone }[];
  image: { src: string; alt: string };
}

export const PACKAGES: ServicePackage[] = [
  {
    id: "A",
    name: "表單與試算表自動化",
    pain: "訂單、預約都靠手抄，常常漏回、算錯數量",
    short:
      "客人填 Google 表單，試算表自動記好、算好、分好類；確認信和店家通知自己寄出，每週自動整理報表。你只要專心做東西、回真正需要你回的訊息。",
    fit: [
      "團購、接單製作：甜點、手作、餐盒",
      "預約制的店：美甲、美髮、課程、工作室",
      "每週都要算「要做多少、誰還沒付錢」的人",
    ],
    get: [
      "建在你自己 Google 帳號的表單和試算表，資料歸你",
      "自動判斷：金額、分類、限量或時段名額、公休日、付款狀態、要注意的備註",
      "自動寄：給客人的確認信、給你的通知、前一天提醒（預約）、每週報表或備貨表",
      "一頁白話使用說明，加上「出錯時怎麼辦」",
      "店名、品項、時段、信件文字都集中在一個設定檔，之後要改看得懂",
    ],
    costFactors: [
      "要接幾張表單、要幾種規則（限量、名額、公休日……）",
      "要寄哪些信，要不要報表或前一天提醒",
      "現在手上的舊資料，要不要先整理進試算表",
    ],
    price: "參考起價 NT$4,500，依範圍報價",
    accept: "用 3 筆測試資料走完整個流程，每一步都出現該有的結果才算完成。含 2 次修改。",
    demos: [
      { label: "試試團購接單", href: "/demos/form-kit/index.html?s=groupbuy", note: "午後小烤箱：截單、限量、取貨點、對帳" },
      { label: "試試美甲預約", href: "/demos/form-kit/index.html?s=booking", note: "初晴美甲：時段名額、公休日、提醒信" },
    ],
    status: [
      { label: "判斷規則有自動測試", tone: "ok" },
      { label: "表單、信件畫面是模擬", tone: "sim" },
      { label: "Google 帳號實機驗收：合作時做", tone: "todo" },
    ],
    image: { src: "/images/services/demo-a.webp", alt: "表單自動化示範畫面：左邊是訂購表單，右邊是自動填好分類、金額和處理狀態的試算表" },
  },
  {
    id: "B",
    name: "小店一頁式網站",
    pain: "客人一直問：幾點開？在哪裡？怎麼訂？",
    short:
      "一個手機上好看、好按的介紹頁：招牌商品或服務、營業時間、地址交通、常見問題都在一頁，客人看完就能打電話、加 LINE 或預約。",
    fit: [
      "還沒有網站，只靠 FB、IG 或 Google 地圖的店",
      "想要一個網址，可以貼在 IG 簡介、名片、Google 商家",
      "菜單、服務、價格、營業時間常常被問的店",
    ],
    get: [
      "一頁式網站：招牌、介紹、營業資訊、交通、常見問題、聯絡與預約",
      "手機底部快捷鍵（電話、LINE、預約），營業中或幾點開門自動顯示",
      "搜尋和分享的基本設定：頁面標題、描述、分享縮圖、店家資訊",
      "放在免費的靜態網站空間，不用租主機；想用自己的網域，可以協助設定",
      "原始檔，加上「怎麼改文字、換照片」的說明",
    ],
    costFactors: [
      "文字和照片是你準備好，還是要我幫忙整理",
      "要不要接預約或訂購表單（可以和 A 一起做）",
      "要不要設定你自己的網域",
    ],
    price: "參考價 NT$8,000",
    accept: "手機和電腦各照清單逐項檢查一次（清單附在報價單），表單測試能收到。含 2 次修改。",
    extra: "照片、字型、文案要用你有權使用的，或可商用的免費素材，報價單會寫清楚。",
    demos: [{ label: "看示範店", href: "/demos/shop-site/index.html", note: "巷口木桌：虛構的巷弄早午餐店" }],
    status: [
      { label: "完整示範店（虛構）", tone: "sim" },
      { label: "手機版逐段檢查過", tone: "ok" },
      { label: "上線與網域：合作時做", tone: "todo" },
    ],
    image: { src: "/images/services/demo-b.webp", alt: "一頁式網站示範：虛構早午餐店的手機版首頁，有營業中標示和線上訂位按鈕" },
  },
  {
    id: "C",
    name: "AI 工作流與筆記整理",
    pain: "資料散在 LINE、筆記、相簿，每週整理都要翻半天",
    short:
      "把散亂的訊息、紙條、收據整理成固定的資料夾規則和流程卡，讓 AI 照同一套步驟分類、抽重點；對外回覆和會花錢的事，一定停下來給你確認。",
    fit: [
      "一個人或小團隊，事情多又雜：老師、工作室、接案者",
      "已經在用 Notion、Obsidian 或手機備忘錄，但越用越亂",
      "想讓 AI 幫忙，又怕它亂回客人、亂花錢",
    ],
    get: [
      "資料夾與命名規則，舊資料照規則整理一輪",
      "3 張最常用的流程卡，例如每週整理、客人紀錄、內容發布",
      "「對外要人確認、查不到不填、推測要標示」寫進每一張流程卡",
      "一份操作文件，加上一支 10 分鐘內的螢幕錄影教學",
    ],
    costFactors: ["要整理幾個資料夾、多少舊資料", "要做幾張流程卡", "你用哪一套筆記軟體和 AI 工具"],
    price: "試營運價 NT$4,000",
    accept: "你照文件自己跑完一次流程，不用問人就能完成；資料夾規則看得懂。",
    demos: [{ label: "跟著走一遍", href: "/demos/ai-workflow/index.html", note: "一人陶藝教室：一週的雜事變成流程" }],
    status: [
      { label: "AI 的結果是預先寫好的範例", tone: "sim" },
      { label: "流程卡可以直接下載來用", tone: "ok" },
      { label: "用你的資料跑：合作時做", tone: "todo" },
    ],
    image: { src: "/images/services/demo-c.webp", alt: "AI 工作流示範：要人確認的 6 件事，包含回覆草稿、看不清楚的收據金額和推測的日期" },
  },
];

export const PROCESS = [
  { title: "傳訊息說說現況", body: "店名或行業、現在怎麼做、最想省掉哪一步。不用附客人的個資，描述流程就好。" },
  { title: "收到範圍和報價", body: "我回一份報價單：做什麼、交什麼、改幾次、怎麼驗收。沒寫在上面的就是範圍外，要加再另外報。" },
  { title: "付訂金後開工", body: "以文字溝通為主，不用約時間開會。需要你的帳號時，只開必要的權限，不要給密碼或驗證碼。" },
  { title: "用測試資料驗收", body: "先用假資料走完整流程，你確認每一步都對了，才正式啟用。" },
  { title: "交件", body: "說明文件和原始檔都交給你，東西建在你自己的帳號裡。" },
];

export const FAQ = [
  {
    q: "要另外付主機費或月費嗎？",
    a: "不用另外租主機。A 用你自己的 Google 帳號（免費帳號每天可寄的信有上限，一般小店夠用）；B 放在免費的靜態網站空間，想用自己的網域才要另外買；C 用你現在的筆記軟體。",
  },
  { q: "資料放在誰那裡？", a: "都在你自己的帳號裡。我只需要做事必要的權限，不需要你的密碼或驗證碼。" },
  { q: "一定要開會嗎？", a: "不用。我習慣用文字訊息或 email 溝通，動工前會先把範圍、價格和修改次數寫清楚。" },
  {
    q: "你是用 AI 做的嗎？",
    a: "是。我用 AI 工具加快製作，交件前自己逐項測過。你的資料不會拿去當公開案例，除非你同意。",
  },
  {
    q: "做完以後我自己改得動嗎？",
    a: "A 的店名、品項、時段、信件文字都集中在一個設定檔，有中文說明；B 附「怎麼改文字、換照片」的說明；C 的流程卡就是一般文字檔。",
  },
  {
    q: "示範裡哪些是真的？",
    a: "示範的店家和資料都是虛構的。每個示範上都有標示：綠色是實際跑過、有測試的部分；藍色是畫面模擬，不會真的寄信或存資料；黃色是合作時才會在你的帳號裡做的部分。",
  },
];

export const TONE_LABEL: Record<Tone, string> = { ok: "已驗證", sim: "模擬", todo: "合作時做" };
