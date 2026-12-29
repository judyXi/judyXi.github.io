// 免費工具清單。加一個新工具：在 TOOLS 最上面加一筆，圖用 1200×630（小卡用的小圖，build 時會自動做）。
// /tools 總頁、首頁、文章最後推薦的工具、每個工具頁最下面的「再逛逛」、選單亮燈都讀這一份，不用另外改。
// 只放已經上線的工具。順序就是新到舊。

export type Tool = {
  /** 網址，例如 /ai-brief */
  href: string;
  name: string;
  /** 小字分類，也決定放「好玩」還是「實用」：寫「小測驗」「小遊戲」就是好玩，其他都是實用 */
  tag: string;
  /** 總頁：一句話講能幫什麼 */
  help: string;
  /** 首頁小卡的介紹 */
  intro: string;
  /** 總頁：有多少東西要做 */
  size: string;
  time: string;
  cta: string;
  image: { src: string; alt: string };
  /** 上線日期，例如 "2026-12-23"。有寫的話，兩週內會掛「新」（可以不寫） */
  added?: string;
  /** 跟哪些文章標籤有關，那些文章讀完會推薦這個工具（可以不寫） */
  topics?: string[];
};

export const TOOLS_PATH = "/tools";

/** 小卡用的小圖，scripts/site-images.mjs 在 build 前做好。分享預覽還是用原本的大圖 */
export function cardImage(src: string): { src: string; srcSet: string } {
  const file = (w: number) => `/images/_light/cards/${src.replace("/images/", "").replace(/\.[^.]+$/, "").replaceAll("/", "-")}-${w}.webp`;
  return { src: file(640), srcSet: [372, 640, 1000].map((w) => `${file(w)} ${w}w`).join(", ") };
}

export const TOOLS: Tool[] = [
  // 跨年賓果有時效，過完年前都放第一個
  {
    added: "2026-12-23",
    href: "/bingo",
    name: "你的 2026 中了幾格？",
    tag: "小遊戲",
    help: "中了就蓋章，蓋完看你的年度回顧。",
    intro: "上班、養貓、台灣日常，中了就蓋章。蓋完存成限動，問朋友中幾格。",
    size: "25 格",
    time: "約 1 分鐘",
    cta: "開始蓋章",
    image: { src: "/images/bingo/share.png", alt: "一張蓋了章、連成線的 2026 日曆賓果，布偶貓舉著肉球準備再蓋一格" },
  },
  // 春節車票 1/4、1/5 開賣，有時效，先放實用類第一個
  {
    added: "2026-12-23",
    href: "/long-weekend",
    name: "2027 請幾天，躺幾天？",
    tag: "免費工具",
    help: "填能請幾天假，看哪幾天請最划算。",
    intro: "填能請幾天假，看 2027 哪幾天請、能連休多久。高鐵、台鐵車票哪天開賣也一起查。",
    size: "填一格",
    time: "約 30 秒",
    cta: "排我的假",
    image: { src: "/images/long-weekend/share.png", alt: "一隻布偶貓躺在 16 格日曆上，寫著請 5 天、躺 16 天" },
  },
  // 過年著色本也是年節的東西，過年前排前面
  {
    added: "2026-12-29",
    href: "/coloring",
    name: "台灣著色本",
    tag: "免費工具",
    help: "過年本 12 頁整本免費，印出來就能塗。",
    intro: "過年本 12 頁整本免費下載，A4 黑白印出來就能塗。日常本可以先印 1 頁試試。",
    size: "12 頁整本免費",
    time: "A4 黑白就能印",
    cta: "免費下載",
    image: { src: "/images/coloring/share.png", alt: "台灣過年著色本和台灣日常著色本的封面" },
  },
  {
    added: "2026-12-27",
    href: "/banknote",
    name: "破損鈔票計算機",
    tag: "免費工具",
    help: "把缺的地方塗掉，就知道還能換多少。",
    intro: "缺角或撕破，塗掉缺的地方，就知道換全額、換一半，還是不能換。去哪裡換也寫好了。",
    size: "塗一塗",
    time: "約 30 秒",
    cta: "算我的鈔票",
    image: { src: "/images/banknote/share.png", alt: "布偶貓皺著眉頭，看著一張缺了一大角的一千元。剩 60%，可以換 500 元" },
  },
  {
    added: "2026-12-23",
    href: "/three-seconds",
    name: "三秒台灣",
    tag: "小遊戲",
    help: "戳珍奶、追垃圾車、不回老闆訊息，你能撐幾關？",
    intro: "台灣人每天在做的事，每件只給你三秒，而且越來越快。",
    size: "16 件小事",
    time: "約 1 分鐘",
    cta: "開始",
    image: { src: "/images/three-seconds/share.png", alt: "穿著藍白拖的布偶貓，一手珍奶、一手垃圾，正在趕路" },
  },
  {
    added: "2026-12-23",
    href: "/bento-fate",
    name: "便當命盤",
    tag: "小遊戲",
    help: "夾幾樣菜，阿姨看一眼，就知道你是什麼命。",
    intro: "去自助餐夾個便當，看你是滷蛋坐命，還是三色豆坐命。",
    size: "27 種命",
    time: "約 1 分鐘",
    cta: "拿便當盒",
    image: { src: "/images/bento-fate/share.png", alt: "戴廚師帽的布偶貓端著便當，旁邊寫著：你是什麼坐命？" },
  },
  {
    added: "2026-12-23",
    href: "/offering-cat",
    name: "神明還沒吃完",
    tag: "小遊戲",
    help: "阿嬤在拜拜，你是那隻想偷吃雞的貓。",
    intro: "按住伸手，放開裝成招財貓。阿嬤睜眼時，手千萬不要動。",
    size: "11 種結局",
    time: "約 1 分鐘",
    cta: "伸手",
    image: { src: "/images/offering-cat/share.png", alt: "阿嬤睜大眼睛，看著一隻手上拿著魚的招財貓" },
  },
  {
    added: "2026-12-23",
    href: "/draw-taiwan",
    name: "憑記憶畫台灣",
    tag: "小遊戲",
    help: "看過幾千次了，你畫得出來嗎？",
    intro: "一筆畫完，放手就算分。沒畫好的縣市，會掉到海裡。",
    size: "15 種畫法、7 個離島",
    time: "約 30 秒",
    cta: "開始畫",
    image: { src: "/images/draw-taiwan/share.png", alt: "拿著鉛筆的布偶貓，旁邊是牠畫的、不太像的台灣" },
  },
  {
    added: "2026-12-23",
    href: "/lucky-draw",
    name: "尾牙轉桌抽獎",
    tag: "免費工具",
    help: "貼上名單和獎項，接上投影就能抽。",
    intro: "貼上名單就能抽，重新整理也不會不見。空檔還有四個坐著玩的小遊戲。",
    size: "抽獎＋4 個遊戲",
    time: "約 1 分鐘準備好",
    cta: "開始抽獎",
    image: { src: "/images/lucky-draw/share.png", alt: "擺滿菜的大圓桌，白盤子上翻開了兩張名字牌，最後一張還蓋著，布偶貓趴在盤子邊看" },
  },
  {
    added: "2026-12-23",
    href: "/red-packet-cards",
    name: "紅包抽抽牌",
    tag: "小遊戲",
    help: "印一張 A4，剪開就能玩。",
    intro: "四隻貓當關主，抽牌拿錢、整疊交換、用貓語拜年。該給的紅包照給，玩的人不用出錢。",
    size: "印一張 A4",
    time: "約 5 分鐘",
    cta: "免費下載",
    image: { src: "/images/red-packet-cards/share.png", alt: "紅包抽抽牌：四隻貓圍著桌子拿紅包，旁邊是兩張印好的牌" },
  },
  {
    added: "2026-12-23",
    href: "/red-envelope",
    name: "紅包要換幾張新鈔？",
    tag: "免費工具",
    help: "點要給誰、包多少，就知道各換幾張。",
    intro: "過年要包幾包、千元五百百元各換幾張，一包一包幫你拆好。給櫃台看的小抄沒有名字。",
    size: "點幾下",
    time: "約 1 分鐘",
    cta: "算要換幾張",
    image: { src: "/images/red-envelope/share.png", alt: "紅包要換幾張新鈔？布偶貓趴在換鈔櫃台上，旁邊寫兩包各 600 元要換 2 張五百和 2 張百元" },
  },
  {
    added: "2026-12-23",
    href: "/relatives",
    name: "過年親戚連環問",
    tag: "小遊戲",
    help: "親戚一直問，看你怎麼撐過 90 秒。",
    intro: "年終、對象、買房輪流問，三句裡選一句回他。玩完有一張能存的圍爐戰報。",
    size: "57 題隨機出",
    time: "一局 90 秒",
    cta: "坐下吃飯",
    image: { src: "/images/relatives/share.png", alt: "圍爐桌上，親戚同時問年終、對象和買房，被問的人端出一條魚" },
  },
  {
    added: "2026-12-23",
    href: "/baibai",
    name: "過年拜拜小抄",
    tag: "免費工具",
    help: "點哪一天，就知道幾點拜、擺什麼。",
    intro: "送神到天公生，點一天就知道幾點拜、桌上擺什麼、各幾份。買到一樣勾一樣，還能印。",
    size: "6 個日子",
    time: "約 1 分鐘",
    cta: "看哪天要拜",
    image: { src: "/images/baibai/share.png", alt: "過年拜拜小抄：除夕 2/5 要準備 3 桌，桌上擺好供品，布偶貓趴在日曆上看" },
  },
  {
    added: "2026-12-23",
    href: "/care-label",
    name: "洗標翻譯",
    tag: "免費工具",
    help: "對著衣服點圖案，就知道能不能丟洗衣機。",
    intro: "點跟衣服上一樣的圖案，先說能不能機洗，再看水溫、洗程、烘乾和熨燙。台灣、日本新舊洗標都對過官方原文。",
    size: "點一到五枚",
    time: "約 30 秒",
    cta: "翻我的洗標",
    image: { src: "/images/care-label/share.png", alt: "布偶貓睡在洗衣機上，衣服洗標畫著水盆 30 和一條線，旁邊寫著可以丟洗衣機" },
  },
  {
    added: "2026-12-23",
    href: "/cat-sitter",
    name: "貓保母交接單",
    tag: "免費工具",
    help: "出門前填一次，每隻貓一張圖，保母照著餵。",
    intro: "哪一隻、幾點餵、躲在哪、出事找誰，填一次就好。每隻貓一張圖，傳 LINE 或印 A4 都行，個性警告還能單獨拿去曬。",
    size: "每隻貓一張",
    time: "一隻約 5 分鐘",
    cta: "幫我家貓填一張",
    image: { src: "/images/cat-sitter/share.png", alt: "一隻白灰長毛貓坐在打開的行李箱裡不肯走，旁邊是牠的交接單和個性警告：聽到開罐聲，會裝成還沒吃過" },
  },
  {
    added: "2026-12-23",
    href: "/just-a-drink",
    name: "我只是想買個東西",
    tag: "小遊戲",
    help: "擋掉會員、集點、加購，看你多久才付得到錢。",
    intro: "拿一瓶飲料去結帳，一路說不用謝謝。最後拿到一張能存的收據。",
    size: "8 關",
    time: "約 1 分半",
    cta: "去結帳",
    image: { src: "/images/just-a-drink/share.png", alt: "拿著一瓶飲料站在結帳機前面，機器問有會員嗎，後面排了一整排人" },
  },
  {
    added: "2026-12-23",
    href: "/scratch-card",
    name: "過年刮刮樂戒賭模擬器",
    tag: "小遊戲",
    help: "刮一張或刮一整本，看自己會輸多少。",
    intro: "手指一刮，銀漆就掉。最後收到一張帳單，算給你看這筆錢夠加幾次雞腿。全部是模擬，不能兌獎。",
    size: "5 種面額",
    time: "約 2 分鐘",
    cta: "刮刮看",
    image: { src: "/images/scratch-card/share.png", alt: "布偶貓趴在一張模擬刮刮樂上，票價 $2,000，刮開中 $1,000。旁邊寫著 $2,000 的刮一整本，平均輸 $9,501" },
  },
  {
    added: "2026-12-23",
    href: "/cat-can",
    name: "四隻貓分罐頭",
    tag: "小遊戲",
    help: "劃一刀分罐頭，少吃的那隻會記仇。",
    intro: "手指劃一刀，把罐頭分給四隻貓。切歪了，結果圖會寫清楚是誰受委屈。",
    size: "切到時間到",
    time: "1 分鐘",
    cta: "開罐",
    image: { src: "/images/cat-can/share.png", alt: "四隻貓盯著一盤切歪的罐頭肉，少吃的那隻正在瞪你" },
  },
  {
    added: "2026-12-23",
    href: "/life-exam",
    name: "台灣生活罰單考卷",
    tag: "小測驗",
    help: "5 題生活兩難，猜猜罰單開給誰。",
    intro: "寫一題蓋一個章，寫完有一張能丟進群組的成績單。",
    size: "5 題",
    time: "約 1 分鐘",
    cta: "開始作答",
    image: { src: "/images/life-exam/share.png", alt: "一張考卷寫著：在捷運車廂喝一小口白開水，也會被罰？旁邊有隻戴眼鏡的貓在監考" },
  },
  {
    added: "2026-12-23",
    href: "/big-sign",
    name: "手機變大字牌",
    tag: "免費工具",
    help: "打幾個字，整支手機就是一塊牌子。",
    intro: "接機、請司機看地址、不方便開口時，舉起來就好。日韓英旅行句也有。",
    size: "打幾個字",
    time: "約 10 秒",
    cta: "做一張牌",
    image: { src: "/images/big-sign/share.png", alt: "戴眼鏡的女生和布偶貓一起舉著黃色大牌子，上面寫著「手機變大字牌」" },
  },
  {
    added: "2026-12-23",
    href: "/power-bank",
    name: "行動電源能不能上飛機？",
    tag: "免費工具",
    help: "照外殼填一兩格，就知道能不能帶。",
    intro: "照外殼填一兩格，就知道可以帶、要先問，還是不能帶。元旦前後的規定都附官方原文。",
    size: "填一兩格",
    time: "約 30 秒",
    cta: "查我的行動電源",
    image: { src: "/images/power-bank/share.png", alt: "行動電源背面印著 20000mAh 3.7V 和輸出 5V，要看的是 3.7V 那一組" },
  },
  {
    added: "2026-12-23",
    topics: ["資安與隱私"],
    href: "/id-watermark",
    name: "證件影本用途浮水印",
    tag: "免費工具",
    help: "交證件影本前，先印上給誰、做什麼用。",
    intro: "填三格就鋪滿用途，不用給的欄位用手指塗黑。照片不會上傳，免登入。",
    size: "填三格",
    time: "約 1 分鐘",
    cta: "印上用途",
    image: { src: "/images/id-watermark/share.png", alt: "一張假的示範證件，斜斜鋪滿「僅供 王房東 租屋簽約使用」，證號和住址被貓掌用麥克筆塗黑" },
  },
  {
    added: "2026-12-23",
    href: "/meter-split",
    name: "共用電表分電費",
    tag: "免費工具",
    help: "填帳單和各房讀數，算好直接貼進 LINE。",
    intro: "公電、換表、沒抄到、住一半搬走都能算。貼進 LINE，連誰多付 1 元都說得清楚。",
    size: "帳單加讀數",
    time: "約 2 分鐘",
    cta: "來分電費",
    image: { src: "/images/meter-split/share.png", alt: "晚上的房子剖面，一個人皺眉看電費單、貓坐在走廊燈下、室友吹著冷氣" },
  },
  {
    added: "2026-12-22",
    topics: ["AI", "職涯"],
    href: "/ai-oops",
    name: "你的 AI 員工有多容易翻車？",
    tag: "小測驗",
    help: "交代 5 件小事，看自己常漏講哪一句。",
    intro: "交代 5 件辦公室小事，看它交回什麼。玩完有一張能存的翻車報告。",
    size: "5 題",
    time: "約 1 分鐘",
    cta: "玩一輪",
    image: { src: "/images/ai-oops/share.png", alt: "AI 說「已發布」，打開粉專，只看見一行檔案路徑" },
  },
  {
    added: "2026-12-22",
    topics: ["AI", "多AI協作", "工作流", "一人公司", "Grok Bot", "claude", "AIAgent"],
    href: "/ai-brief",
    name: "AI 派工單產生器",
    tag: "免費工具",
    help: "把一句話變成 AI 看得懂的交辦單。",
    intro: "填五格，把一句話變成 AI 看得懂的交辦單，免登入。",
    size: "填五格",
    time: "約 2 分鐘",
    cta: "免費使用",
    image: {
      src: "/images/tools/ai-brief.png",
      alt: "「幫我整理一下筆記」這句話，變成一張有目標、脈絡、驗收標準、紅線、回報格式的交辦單",
    },
  },
];

const FUN_TAGS = ["小測驗", "小遊戲"];
export const isFun = (t: Tool) => FUN_TAGS.includes(t.tag);

/** 工具總頁的分區。工具還少的時候不分，免得一區只有一張 */
export function toolGroups(tools: Tool[] = TOOLS): { id: string; title: string; note: string; tools: Tool[] }[] {
  const groups = [
    { id: "fun", title: "好玩", note: "玩一下，結果可以傳給朋友。", tools: tools.filter(isFun) },
    { id: "useful", title: "實用", note: "卡住的時候，打開就能用。", tools: tools.filter((t) => !isFun(t)) },
  ].filter((g) => g.tools.length);
  return tools.length < 5 || groups.length < 2 ? [{ id: "all", title: "", note: "", tools }] : groups;
}

/** 上線兩週內算新的。網站每次上線會重算 */
export const isNew = (t: Tool, now = Date.now()) => !!t.added && now - Date.parse(`${t.added}T00:00:00+08:00`) < 14 * 864e5;

/** 在某個工具頁，推薦另外幾個：同一類排在它後面的，最後留一個給另一類。繞著清單轉，每個工具都有人帶到 */
export function moreTools(href: string, count = 3, tools: Tool[] = TOOLS): Tool[] {
  const here = tools.find((t) => t.href === href);
  if (!here) return tools.slice(0, count);
  const turn = (list: Tool[], from: number) => [...list.slice(from), ...list.slice(0, from)];
  const kind = tools.filter((t) => isFun(t) === isFun(here));
  const at = kind.indexOf(here);
  const same = turn(kind, at).slice(1);
  const rest = tools.filter((t) => isFun(t) !== isFun(here));
  const other = rest.length ? turn(rest, at % rest.length) : [];
  const head = same.slice(0, other.length ? count - 1 : count);
  return [...head, ...other.slice(0, count - head.length)];
}

/** 文章最後推薦的工具：標籤對得上的優先；都對不上就給最新的好玩的，看累了休息一下 */
export function toolForPost(tags: string[], tools: Tool[] = TOOLS): { tool: Tool; matched: boolean } | null {
  const has = new Set(tags.map((t) => t.toLowerCase()));
  const hits = (t: Tool) => (t.topics ?? []).filter((x) => has.has(x.toLowerCase())).length;
  const best = [...tools].sort((a, b) => hits(b) - hits(a))[0];
  if (best && hits(best)) return { tool: best, matched: true };
  const fun = tools.find(isFun) ?? tools[0];
  return fun ? { tool: fun, matched: false } : null;
}

/** 目前在哪一個工具裡 */
export const toolAt = (pathname: string) => TOOLS.find((t) => under(pathname, t.href));

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** 選單的某一項要不要亮。在任何一個工具裡，「免費工具」都亮著 */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return under(pathname, href) || (href === TOOLS_PATH && TOOLS.some((t) => under(pathname, t.href)));
}
