// 行動電源搭機規定。改規定只改這一份：數字、文字、連結、查證日都在這裡。
// 每一條都對得回官方原文；via: "index" 代表官網擋掉自動讀取，沒直接讀到原文，內容只對照過搜尋引擎收錄的文字。
// 只要用到這種來源，check.ts 就不會給綠燈，會請使用者再問航空公司。

export const TOOL_TITLE = "行動電源能不能上飛機？";
export const TOOL_URL = "https://judyxi.github.io/power-bank";
export const CHECKED = "2026-12-23";
export const NEW_YEAR = "2027-01-01";
/** 過了這天，頁面會提醒規定可能又改了 */
export const STALE_AFTER = "2027-03-31";
export const MAX_PER_PERSON = 2;

export type Source = { name: string; url: string; via?: "index" };

export const SOURCES = {
  caa: { name: "台灣民航局 2026/4/2 新聞稿", url: "https://www.caa.gov.tw/NewsPublish-Content.aspx?a=381&nid=2547&lang=1" },
  caaWh: { name: "台灣民航局：鋰電池容量說明", url: "https://www.caa.gov.tw/NewsPublish-Content.aspx?lang=1&nid=2176&a=381" },
  kia: {
    name: "高雄機場公告",
    url: "https://kol.kia.gov.tw/zh_tw/news/-%E9%87%8D%E8%A6%81%E5%85%AC%E5%91%8A-2026%E5%B9%B44%E6%9C%888%E6%97%A5%E8%B5%B7-%E6%97%85%E5%AE%A2%E6%90%AD%E6%A9%9F%E9%99%90%E5%B8%B6-2-%E5%80%8B%E8%A1%8C%E5%8B%95%E9%9B%BB%E6%BA%90%E4%B8%A6%E5%9A%B4%E7%A6%81%E6%A9%9F%E4%B8%8A%E4%BD%BF%E7%94%A8-22212285",
  },
  icao: { name: "國際民航組織 ICAO 2026/3/27", url: "https://www.icao.int/news/new-power-bank-restrictions-will-safeguard-international-aviation" },
  iata: {
    name: "IATA 2027 年版危險物品規則重點",
    url: "https://www.iata.org/contentassets/852fbcbda9c540b893adee66e9ad81ad/dgr-68-en-significant-changes.pdf",
  },
  mlit: { name: "日本國土交通省", url: "https://www.mlit.go.jp/koku/koku_fr2_000007.html" },
  mlitPoster: { name: "日本國土交通省海報", url: "https://www.mlit.go.jp/common/001469460.pdf" },
  molit: { name: "韓國國土交通部 2026/4/8", url: "https://www.korea.kr/news/policyNewsView.do?newsId=148962298" },
  caac2014: { name: "中國民航局 2014 年公告（政府網站轉載）", url: "https://www.yncj.gov.cn/cjxzfxxgk/flfg5641/20161101/260091.html" },
  caac2025: { name: "中國民航局 2025/6 緊急通知（政府網站轉載）", url: "https://www.beijing.gov.cn/ywdt/zybwdt/202506/t20250627_4128340.html" },
  caacDraft: { name: "中國民航局徵求意見稿 2026/12/11", url: "https://www.caac.gov.cn/hdjl/yjzj/art/2026/art_04d42ebbfd6f4764bc4488deee9f4921.html" },
  hkcad: { name: "香港民航處 2026/3/28", url: "https://www.info.gov.hk/gia/general/202603/28/P2026032800791p.htm" },
  hkTips: { name: "香港民航處行李須知", url: "https://www.cad.gov.hk/chinese/pdf/Packing%20Tips%20for%20Air%20Passenger.pdf" },
  aacm: { name: "澳門民航局 2026/3/29", url: "https://www.gov.mo/en/news/395929/" },
  caas: { name: "新加坡樟宜機場／民航局問答", url: "https://www.changiairport.com/en/fly/security-and-baggage-restrictions.html" },
  caat: { name: "泰國民航局", url: "https://www.caat.or.th/en/aviation/dangerous-goods/dangerous-items-list-for-passengers-on-aircraft/", via: "index" },
  caav: { name: "越南民航局 2026/6/24", url: "https://caa.gov.vn/hoat-dong-nganh/tu-ngay-01-7-2026-sac-du-phong-phai-duoc-van-chuyen-trong-hanh-ly-xach-tay-20260624135011119.htm" },
  caam: { name: "馬來西亞民航局 SD 01/2026", url: "https://www.caam.gov.my/wp-content/uploads/2026/04/SD-01_2026-Safety-Measures-for-The-Carriage-of-Lithium-Ion-Battery-Power-Bank-for-Passenger-and-Crew.pdf" },
  caap: { name: "菲律賓民航局 2026/4/28 公告", url: "https://www.caap.gov.ph/wp-content/uploads/2026/04/MC025-2026_Implementation-of-Limitations-and-Safety-Measures-for-Lithium-Battery-Powerbanks-and-Portable-Electronic-Devices-PEDs.pdf" },
  faa: { name: "美國聯邦航空總署 FAA", url: "https://www.faa.gov/hazmat/packsafe/lithium-batteries" },
  ci: { name: "華航官網", url: "https://www.china-airlines.com/tw/zh/prepare-for-the-fly/information/baggage/dangerous-goods?tab=LithiumBatteries" },
  br: { name: "長榮官網", url: "https://www.evaair.com/zh-tw/fly-prepare/baggage/additional-baggage-information/restrictions/" },
  jx: { name: "星宇官網", url: "https://www.starlux-airlines.com/zh-TW/check-in-fly/baggage-information/general/restrictions-and-prohibited-items/lithium-batteries" },
  it: { name: "台灣虎航官網", url: "https://www.tigerairtw.com/zh-TW/welcome-on-board/baggage" },
  itRecall: { name: "台灣虎航：召回產品禁運公告", url: "https://www.tigerairtw.com/zh-TW/news/lithium-batteries" },
  ae: { name: "華信官網", url: "https://www.mandarin-airlines.com/content/%E6%A9%9F%E5%A0%B4%E6%9C%8D%E5%8B%99-2016100012-30" },
  b7: { name: "立榮官網", url: "https://www.uniair.com.tw/rwd/CMS/service/luggage_information" },
  jl: { name: "日航公告 2026/12/9", url: "https://www.jal.co.jp/jp/ja/info/2026/other/260330/" },
  jlFaq: { name: "日航問答", url: "https://faq-jp.jal.co.jp/ja/s/article/jdsp000000R0000000026312dom" },
  // 12/16 那篇公告只說「會變」，100 Wh 這個數字寫在行李頁
  nh: { name: "全日空官網（行李頁）", url: "https://www.ana.co.jp/ja/jp/guide/boarding-procedures/baggage/international/" },
  nhWh: { name: "全日空：鋰電池怎麼算", url: "https://www.ana.co.jp/ja/jp/guide/boarding-procedures/baggage/international/caution-restriction03/" },
  mm: { name: "樂桃公告", url: "https://www.flypeach.com/news/20261208" },
  gk: { name: "捷星日本公告", url: "https://www.jetstar.com/jp/ja/travel-alerts" },
  ke: { name: "大韓航空公告", url: "https://www.koreanair.com/contents/footer/customer-support/notice/2026/260410-powerbanks-guide" },
  oz: { name: "韓亞航空公告", url: "https://flyasiana.com/C/TH/EN/customer/notice/detail?id=CM202604100002528761", via: "index" },
  "7c": { name: "濟州航空公告", url: "https://www.jejuair.net/ko/customerServiceCenter/noticeDetail.do?billboardNo=0000000704", via: "index" },
  lj: { name: "真航空官網", url: "https://www.jinair.com/ready/battery?snsLang=ko_KR&ctrCd=KOR", via: "index" },
  tw: { name: "泰瑞航空（原德威）官網", url: "https://m.twayair.com/app/serviceInfo/contents/150" },
  cx: { name: "國泰官網", url: "https://www.cathaypacific.com/cx/en_HK/baggage/controlled-and-banned-items/lithium-batteries.html" },
  cxLimit: { name: "國泰行動電源公告", url: "https://www.cathaypacific.com/cx/en_US/latest-news/security-and-operational-changes/restrictions-on-the-carriage-of-lithium-battery-power-banks.html" },
  uo: { name: "香港快運官網", url: "https://www.hkexpress.com/zh-hk/plan-your-trip/baggage/baggage-and-prohibited-items" },
  sq: { name: "新航公告", url: "https://www.singaporeair.com/en_UK/br/corporate/newsroom/newsalert-listing/advisory-on-the-carriage-of-power-banks-on-board-sia-flights-/" },
  tr: { name: "酷航公告", url: "https://www.flyscoot.com/en/announcements/advisory-on-power-bank-usage-onboard" },
  tg: { name: "泰航官網", url: "https://www.thaiairways.com/en-th/content/baggage/dangerous-goods/" },
  fd: { name: "泰國亞航危險品說明 2026/3/31", url: "https://www.airasia.com/aa/pdf/baggage/fd-dangerous-goods.pdf" },
  ak: { name: "AirAsia 客服中心", url: "https://support.airasia.com/s/article/What-items-are-prohibited-en?language=en_GB" },
  mh: { name: "馬來西亞航空官網", url: "https://www.malaysiaairlines.com/my/en/travel-info/baggage/additional-restrictions.html" },
  vn: { name: "越南航空官網", url: "https://www.vietnamairlines.com/vn/vi/travel-information/baggage/restricted-baggage/portable-electronic-devices" },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;

/** 100–160 Wh 的行動電源，這家怎麼寫：no 不收、apply 要先申請、unclear 官網沒寫清楚 */
export type Over100 = "no" | "apply" | "unclear";

export type Airline = {
  id: string;
  name: string;
  src: SourceId;
  /** 登機日在 2026/12/31 以前 */
  now: Over100;
  /** 登機日在 2027/1/1 以後。官網還沒公告改變的，照查證日的寫法；IATA 新版規則已經禁止，check.ts 會請使用者先當作不能帶 */
  later: Over100;
  /** 外殼沒印 Wh 時，官網怎麼寫。refuse 沒標就拒收；confirm 確認不了就拒收，但可以自己算 */
  noWh?: { rule: "refuse" | "confirm" | "spec"; text: string; src: SourceId };
  /** 原文寫「低於 100」而不是「100 以內」的，剛好 100 不能直接放行 */
  exact100?: { text: string; src: SourceId };
};

const CALC = "官網寫：沒印 Wh 就用容量 × 電壓算。";

export const AIRLINES: Airline[] = [
  { id: "ci", name: "華航", src: "ci", now: "no", later: "no" },
  {
    id: "br", name: "長榮", src: "br", now: "apply", later: "apply",
    noWh: { rule: "spec", src: "br", text: "長榮寫明：沒有明確標示規格或數值，一律禁止攜帶。同一頁也教用 mAh × 電壓換算，但只印這兩個算不算標示清楚，要請他們回答。" },
  },
  { id: "jx", name: "星宇", src: "jx", now: "no", later: "no" },
  {
    id: "it", name: "台灣虎航", src: "it", now: "no", later: "no",
    noWh: { rule: "spec", src: "it", text: "台灣虎航寫明：沒有明確標示規格或數值，禁止攜帶。同一頁也教用 mAh × 電壓換算，但只印這兩個算不算標示清楚，要請他們回答。" },
  },
  { id: "ae", name: "華信", src: "ae", now: "no", later: "no" },
  {
    id: "b7", name: "立榮", src: "b7", now: "apply", later: "apply",
    noWh: { rule: "spec", src: "b7", text: "立榮寫明：沒有明確標示規格或數值的，禁止攜帶。只印 mAh 和電壓算不算，要請他們回答。" },
  },
  {
    id: "jl", name: "日航", src: "jl", now: "apply", later: "no",
    noWh: { rule: "confirm", src: "jlFaq", text: `日航${CALC}確認不了 Wh 的，不能載。` },
  },
  { id: "nh", name: "全日空", src: "nh", now: "apply", later: "no", noWh: { rule: "spec", src: "nhWh", text: `全日空${CALC}` } },
  { id: "mm", name: "樂桃", src: "mm", now: "apply", later: "no" },
  { id: "gk", name: "捷星日本", src: "gk", now: "apply", later: "no" },
  { id: "ke", name: "大韓航空", src: "ke", now: "apply", later: "apply" },
  {
    id: "oz", name: "韓亞航空", src: "oz", now: "apply", later: "apply",
    noWh: { rule: "spec", src: "oz", text: "韓亞寫明：容量沒標、或確認不了，可能拒絕載運。" },
  },
  { id: "7c", name: "濟州航空", src: "7c", now: "apply", later: "apply" },
  { id: "lj", name: "真航空", src: "lj", now: "apply", later: "apply" },
  { id: "tw", name: "泰瑞航空（原德威）", src: "tw", now: "apply", later: "apply" },
  {
    id: "cx", name: "國泰", src: "cxLimit", now: "unclear", later: "unclear",
    exact100: { src: "cx", text: "國泰英文版寫的是「要低於 100 Wh」，剛好 100 的先問。" },
    noWh: { rule: "refuse", src: "cx", text: "國泰寫明：沒標 Wh、或標得不清楚的電池，會拒收。" },
  },
  { id: "uo", name: "香港快運", src: "uo", now: "no", later: "no" },
  { id: "sq", name: "新航", src: "sq", now: "apply", later: "apply" },
  { id: "tr", name: "酷航", src: "tr", now: "apply", later: "apply" },
  {
    id: "tg", name: "泰航", src: "tg", now: "no", later: "no",
    noWh: { rule: "confirm", src: "tg", text: "泰航寫明：容量不明的電池禁止攜帶。" },
  },
  { id: "fd", name: "泰國亞航", src: "fd", now: "no", later: "no" },
  { id: "ak", name: "亞洲航空", src: "ak", now: "no", later: "no" },
  { id: "mh", name: "馬來西亞航空", src: "mh", now: "apply", later: "apply" },
  { id: "vn", name: "越南航空", src: "vn", now: "apply", later: "apply" },
];

export type Dest = {
  id: string;
  name: string;
  /** 結果裡的一句話：這個地方現行怎麼規定 */
  rule: string;
  src: SourceId[];
  /** 規定總表用 */
  since: string;
  over100: string;
  /** 常飛這裡、而且查得到官方規定的航空公司，排在前面 */
  airlines: string[];
};

const TW = ["ci", "br", "jx", "it"];

export const DESTS: Dest[] = [
  {
    id: "jp", name: "日本", src: ["mlitPoster", "mlit"], since: "2026/4/24",
    rule: "日本：每人最多 2 個，不能託運，機上不能充電，也不要拿來充手機。",
    over100: "160 Wh 以內。國交省註明：2027/1/1 起，有些航空公司只收 100 Wh 以內",
    airlines: [...TW, "jl", "nh", "mm", "gk", "tr", "cx"],
  },
  {
    id: "kr", name: "韓國", src: ["molit"], since: "2026/4/20",
    rule: "韓國：每人最多 2 個，機上不能充電，也不能拿來充手機。",
    over100: "160 Wh 以內；超過 100 Wh，韓國各家航空公司都寫要先申請",
    airlines: [...TW, "ke", "oz", "7c", "lj", "tw"],
  },
  {
    id: "cn", name: "中國大陸", src: ["caac2014", "caac2025"], since: "2014/8、2025/6/28",
    rule: "大陸現行：只能隨身帶，機上不能用。搭境內航班另外要有清楚的 3C 標誌。",
    over100: "100 到 160 Wh 要航空公司同意；沒標 Wh 又算不出來的，嚴禁攜帶",
    airlines: ["ci", "br", "jx", "ae", "b7"],
  },
  {
    id: "hk", name: "香港", src: ["hkcad", "hkTips"], since: "2026/3/28",
    rule: "香港：從香港起飛，每人最多 2 個，機上不能幫行動電源充電。",
    over100: "100 到 160 Wh 要航空公司同意",
    airlines: ["ci", "br", "cx", "uo"],
  },
  {
    id: "mo", name: "澳門", src: ["aacm"], since: "2026/3/29",
    rule: "澳門：從澳門起飛，每人最多 2 個，機上不能幫行動電源充電。",
    over100: "公告沒有寫容量上限，問航空公司",
    airlines: ["br", "jx", "it"],
  },
  {
    id: "sg", name: "新加坡", src: ["caas"], since: "2026/4/15",
    rule: "新加坡：從樟宜起飛，每人最多 2 個，機上不能幫行動電源充電。",
    over100: "100 到 160 Wh 要航空公司同意",
    airlines: ["ci", "br", "jx", "sq", "tr"],
  },
  {
    id: "th", name: "泰國", src: ["caat"], since: "沒讀到原文，日期不確定",
    rule: "泰國：每人最多 2 個，機上不能幫行動電源充電。",
    over100: "100 到 160 Wh 要航空公司同意",
    airlines: ["ci", "br", "jx", "it", "tg", "fd"],
  },
  {
    id: "vn", name: "越南", src: ["caav"], since: "2026/7/1",
    rule: "越南：每人最多 2 個，要從包包拿出來放在看得到的地方，機上不能充也不能用。",
    over100: "100 到 160 Wh 要航空公司同意",
    airlines: ["ci", "br", "jx", "it", "vn"],
  },
  {
    id: "my", name: "馬來西亞", src: ["caam"], since: "2026/4/30",
    rule: "馬來西亞：每人最多 2 個，機上不能充電，也不能拿來充手機。",
    over100: "公告沒有另外寫；航空公司可以更嚴",
    airlines: ["ci", "br", "jx", "mh", "ak"],
  },
  {
    id: "ph", name: "菲律賓", src: ["caap"], since: "2026/4/28 公告",
    rule: "菲律賓：每人最多 2 個，機上不能幫行動電源充電。",
    over100: "100 到 160 Wh 要航空公司同意",
    airlines: ["ci", "br", "jx", "it"],
  },
  {
    id: "us", name: "美國", src: ["faa"], since: "2026/8/11 更新",
    rule: "美國：只能隨身帶，登機口臨時要託運行李時，行動電源要先拿出來。",
    over100: "100 到 160 Wh 要航空公司同意，最多 2 個",
    airlines: ["ci", "br", "jx"],
  },
  {
    id: "tw", name: "台灣國內線", src: ["caa"], since: "2026/4/8",
    rule: "台灣：每人最多 2 個，不能託運，機上不能用也不能充。",
    over100: "100 到 160 Wh 要航空公司同意",
    airlines: ["b7", "ae"],
  },
];

/** 元旦前後、和還沒生效的，分開列 */
export const TIMELINE: { when: string; state: "已經在用" | "元旦生效" | "還只是草案"; title: string; body: string; src: SourceId[] }[] = [
  {
    when: "2026/4/8 起", state: "已經在用", title: "台灣：每人最多 2 個",
    body: "不能託運，飛機上不能用、也不能充。容量沿用原本的界線：100 Wh 以內可以，100 到 160 Wh 要航空公司同意，超過 160 Wh 不行。",
    src: ["caa", "caaWh", "icao"],
  },
  {
    when: "2027/1/1 登機起", state: "元旦生效", title: "IATA 新版規則：超過 100 Wh 禁止",
    body: "「航空公司同意就能帶 100 到 160 Wh」這條路取消了。日航、全日空、樂桃、捷星日本已經公告照做（日本時間 1/1 登機起）。IATA 是航空公司的組織，各家要不要照做、哪天開始，看各家公告；台灣民航局到查證日沒有另外公告。",
    src: ["iata", "jl", "nh", "mm", "gk"],
  },
  {
    when: "日期還空著", state: "還只是草案", title: "中國大陸：沒標 Wh 禁帶、3C 查更嚴",
    body: "12/11 公布的是徵求意見稿，收意見到 12/24。草案要把 3C 擴大到從大陸起飛的國際線，施行日寫「2026 年 x 月 x 日」，隨時可能公布。大陸買的還要符合新國標，日期寫「2027 年 x 月 x 日」。",
    src: ["caacDraft"],
  },
];

export const MYTHS: { said: string; fact: string; src: SourceId[] }[] = [
  {
    said: "「元旦起，登機上限降到 100 Wh」",
    fact: "大方向是對的，但這是 IATA 的規則，不是台灣民航局的新公告。日本的航空公司元旦起照做；華航、星宇、台灣虎航、華信現在就只收 100 Wh 以內。長榮和立榮的官網還寫 100 到 160 Wh 可以申請，沒寫元旦後怎麼辦，沒問到之前先別帶。",
    src: ["iata", "jl", "ci", "jx", "it", "ae", "br", "b7"],
  },
  {
    said: "「大陸明年只能帶 2 個、100 Wh 以下、要有 CCC」",
    fact: "到 2026/12/23 還是草案，但施行日寫的是「2026 年 x 月 x 日」，可能很快就公布。草案裡 100 到 160 Wh 仍可向航空公司申請；CCC 那條寫的是在大陸買的行動電源。",
    src: ["caacDraft"],
  },
  {
    said: "「20000 mAh × 5 V ＝ 100 Wh」",
    fact: "5 V 是輸出給手機的電壓。要乘電池自己的電壓，外殼若印 3.7 V，就是 74 Wh。",
    src: ["mlitPoster", "caac2014"],
  },
];
