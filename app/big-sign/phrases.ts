// 現成的牌和旅行雙語句。句子裡的「|」是可以換行的地方，不會出現在牌子上。
// 外文每一句至少要有兩個不同網站的出處：先在 sources 放網址和原文，再加句子。只找得到一個就不要放。
// 查證日期 2026-12-23，每個網址當天都實際打開核對過原文。
import type { StyleId } from "./sign";

export type Ready = {
  id: string;
  /** 可換行處用 | 隔開 */
  marked: string;
  style: StyleId;
  /** 什麼時候用 */
  use: string;
  /** 後面要自己補字（例如地址），點了會先回到輸入框 */
  fill?: string;
};

export const READY: Ready[] = [
  { id: "back", marked: "馬上|回來", style: "y", use: "攤位、櫃台暫時沒人" },
  { id: "welcome", marked: "歡迎|回家！", style: "r", use: "接機、接車" },
  { id: "here", marked: "我在|這裡", style: "b", use: "人多的地方找人" },
  { id: "taxi", marked: "請載|我到|這裡：", style: "w", use: "給司機看地址", fill: "地址貼在下一行" },
  { id: "photo", marked: "可以|幫我|拍張|照嗎？", style: "p", use: "請路人幫忙" },
  { id: "deaf", marked: "我聽|不見，|請打字|給我", style: "w", use: "聽不到對方說話" },
  { id: "voice", marked: "我今天|沒聲音，|打字|給你看", style: "k", use: "喉嚨啞了、不方便開口" },
  { id: "meeting", marked: "會議中，|請勿|打擾", style: "r", use: "放在桌上或門口" },
];

export type Source = { name: string; url: string; quote: string };

const SRC = {
  mieEn: "https://www.city.kumano.lg.jp/assets/images/content/content_20230320_142221.pdf",
  mieZh: "https://www.city.kumano.lg.jp/assets/images/content/content_20230320_142249.pdf",
  mieKo: "https://www.city.kumano.lg.jp/assets/images/content/content_20230320_142340.pdf",
  hioki: "http://www.city.hioki.kagoshima.jp/documents/8995/04_sightseeing_e_c.pdf",
  hokkaido: "https://www.visit-hokkaido.jp/lsc/upfile/document/0000/0017/17_5_file.pdf",
  kankocho: "https://www.mlit.go.jp/kankocho/content/810002414.pdf",
  katsushika: "https://www.city.katsushika.lg.jp/_res/projects/default_project/_page_/001/002/251/herupusi-ruichirann.pdf",
  fukuchiyama: "https://www.city.fukuchiyama.lg.jp/uploaded/attachment/23080.pdf",
  langJa: "https://50languages.com/ct/learn/phrasebook-lessons/199/ja",
  langKo: "https://50languages.com/ct/learn/phrasebook-lessons/199/ko",
  gogo: "https://gogonihon.com/en/blog/take-a-taxi-in-japan/",
  jpod: "https://www.japanesepod101.com/blog/2020/07/17/directions-in-japanese/",
  alc: "https://ej.alc.co.jp/tag/fun-fun-nihongo/20260425-asking-directions-japanese",
  coto: "https://cotoacademy.com/emergency-situations-japanese/",
  pro360: "https://www.pro360.com.tw/guide/japan_medical",
  tsl: "https://thesmartlocal.kr/korean-phrases-transport/",
  ninetyWay: "https://www.90daykorean.com/how-to-give-directions-in-korea/",
  ninety: "https://www.90daykorean.com/juseyo-grammar/",
  ling: "https://ling-app.com/blog/korean-travel-phrases/",
  teuida: "https://www.teuida.net/en/blog/spring-break-in-korea-basic-guide-for-directions-in-korea",
  koreaGuide: "https://hyeonsumag.blogspot.com/2026/01/how-to-ask-for-directions-in-korean.html",
  inmy: "https://inmykorea.com/basic-korean-phrases-travel-korea/",
  preply: "https://preply.com/en/blog/directions-in-korean",
  kclass: "https://www.koreanclass101.com/blog/2019/11/21/korean-travel-phrases/",
  kclassHelp: "https://www.koreanclass101.com/lesson/survival-phrases-47-medical-assistance",
  luggage: "https://5hr1rnp.tistory.com/entry/LearnKorean-Storing-Luggage-Before-Check-in-at-a-Hotel-in-Korea",
  rocket: "https://www.rocketlanguages.com/korean/lessons/health-in-korean",
  voa: "https://www.voakorea.com/a/7380369.html",
  washington: "https://doh.wa.gov/sites/default/files/legacy/Documents/Pubs/821-005_DeafHardHearing_Ko.pdf",
  lingoneo: "https://www.lingoneo.org/learn-english/page/learn-essential-phrases/daily-life/taking-a-taxi/page-1763",
  lingoda: "https://www.lingoda.com/blog/en/giving-directions/",
  ec101: "https://www.englishclass101.com/lesson/absolute-beginner-american-english-for-every-day-26-20-travel-phrases-you-should-know",
  ef: "https://www.ef.com/wwen/blog/language/essential-english-phrases-travel/",
  liveEnglish: "https://live-english.net/learning/vocabulary/words-phrases-travel-english/",
  blair: "https://www.blairenglish.com/exercises/social/exercises/arriving_checking_in_hotel_phrases/arriving_checking_in_hotel_phrases.html",
  nad: "https://www.nad.org/wp-content/uploads/2020/03/Deaf-Hard-of-Hearing-Medical-Placard-2.pdf",
  ideas: "https://www.ideas.org.au/uploads/resources/1819/accessible-travel-phrasebook-1.pdf",
  talkdrill: "https://www.talkdrill.com/blog/vocabulary/travel/essential-english-travel-vocabulary-words-phrases/",
};

export type LangId = "ja" | "ko" | "en";
export const LANGS: { id: LangId; name: string }[] = [
  { id: "ja", name: "日文" },
  { id: "ko", name: "韓文" },
  { id: "en", name: "英文" },
];

/** 旅行句子的中文意思，三種語言共用同一組 */
export const SCENES = [
  { id: "taxi", zh: "請載我到這個地址。", fill: "地址貼在下一行，用當地文字最好" },
  { id: "way", zh: "請告訴我怎麼去這裡。", fill: "地名或地址貼在下一行" },
  { id: "map", zh: "請在地圖上指給我看。" },
  { id: "toilet", zh: "洗手間在哪裡？" },
  { id: "photo", zh: "可以幫我拍照嗎？" },
  { id: "bags", zh: "可以寄放行李嗎？" },
  { id: "deaf", zh: "我聽不見，請寫字給我看。" },
  { id: "ambulance", zh: "請幫我叫救護車。" },
] as const satisfies readonly { id: string; zh: string; fill?: string }[];
export type SceneId = (typeof SCENES)[number]["id"];

export type Phrase = { marked: string; /** 語氣、場合要注意的事 */ tip: string; sources: Source[] };

export const TRAVEL: Record<LangId, Record<SceneId, Phrase>> = {
  ja: {
    taxi: {
      marked: "この|住所まで|お願い|します。",
      tip: "搭計程車的固定說法，把地址一起給司機看。",
      sources: [
        { name: "50languages 中日對照第 38 課", url: SRC.langJa, quote: "Drive me to this address.＝この 住所まで お願い します。" },
        { name: "Go! Go! Nihon 搭計程車說明", url: SRC.gogo, quote: "この住所までお願いします。＝Take me to this address, please." },
      ],
    },
    way: {
      marked: "ここへの|行き方を|教えて|ください。",
      tip: "問路用，對站員或路人都有禮貌。",
      sources: [
        { name: "三重縣觀光指差會話（繁中）", url: SRC.mieZh, quote: "○○への行き方を教えて下さい＝請告訴我怎樣去○○。" },
        { name: "JapanesePod101 問路日語", url: SRC.jpod, quote: "空港までの行き方を教えてくれませんか。" },
      ],
    },
    map: {
      marked: "地図で|教えて|ください。",
      tip: "旁邊要有地圖，紙本或另一支手機都行。",
      sources: [
        { name: "三重縣觀光指差會話（繁中）", url: SRC.mieZh, quote: "地図で教えてください＝請在地圖上指出來" },
        { name: "ALC《ENGLISH JOURNAL》問路日語", url: SRC.alc, quote: "この地図で教えてもらえますか？＝Could you show me on this map?" },
      ],
    },
    toilet: {
      marked: "トイレは|どこ|ですか？",
      tip: "店裡、車站都能用。",
      sources: [
        { name: "鹿兒島縣日置市觀光指差會話", url: SRC.hioki, quote: "「トイレはどこですか？」" },
        { name: "JapanesePod101 問路日語", url: SRC.jpod, quote: "すみません、トイレはどこですか。＝Excuse me, where is the toilet?" },
      ],
    },
    photo: {
      marked: "写真を|撮って|もらえ|ますか？",
      tip: "這句是請別人幫你拍，不是問能不能拍對方。",
      sources: [
        { name: "日本觀光廳 接待旅客研修教材", url: SRC.kankocho, quote: "お祈りしている間の写真を撮ってもらえますか？" },
        { name: "鹿兒島縣日置市觀光指差會話", url: SRC.hioki, quote: "「写真を撮ってください。」" },
      ],
    },
    bags: {
      marked: "荷物を|預かって|もらえ|ますか？",
      tip: "飯店、觀光案內所用。",
      sources: [
        { name: "三重縣觀光指差會話（繁中）", url: SRC.mieZh, quote: "ここで荷物を預かってもらえますか？＝這裡可以寄存行李嗎？" },
        { name: "北海道觀光振興機構 指差會話", url: SRC.hokkaido, quote: "荷物を預かってもらえますか？" },
      ],
    },
    deaf: {
      marked: "耳が|聞こえ|ません。\n筆談で|お願い|します。",
      tip: "「筆談」就是寫字溝通，日本的窗口很熟這個詞。",
      sources: [
        { name: "京都府福知山市 溝通支援卡", url: SRC.fukuchiyama, quote: "私は耳が聞こえません 筆談してください" },
        { name: "東京都葛飾區「耳マーク」說明", url: SRC.katsushika, quote: "耳がきこえません／手話・筆談でお願いします" },
      ],
    },
    ambulance: {
      marked: "救急車を|呼んで|ください。",
      tip: "給旁邊的人看，請對方撥 119。",
      sources: [
        { name: "Coto 日語學校 緊急用語", url: SRC.coto, quote: "救急車を呼んでください (Kyukyusha o Yonde Kudasai): Please Call the Ambulance" },
        { name: "PRO360 赴日就醫日文整理", url: SRC.pro360, quote: "請幫忙叫救護車：救急車を呼んでください" },
      ],
    },
  },
  ko: {
    taxi: {
      marked: "이 주소로 |가 주세요.",
      tip: "搭計程車說「가 주세요」，把地址一起給司機看。",
      sources: [
        { name: "50languages 中韓對照第 38 課", url: SRC.langKo, quote: "Drive me to this address.＝이 주소로 데려다 주세요." },
        { name: "90 Day Korean 搭車指路", url: SRC.ninetyWay, quote: "홍대입구역으로 가 주세요.＝Take me to Hongik University Station, please." },
        { name: "TheSmartLocal Korea 交通韓語", url: SRC.tsl, quote: "여기로 가 주세요＝Please take me here." },
      ],
    },
    way: {
      marked: "여기에 |가는 방법을 |알려 주세요.",
      tip: "問路用，語氣有禮貌。",
      sources: [
        { name: "三重縣觀光指差會話（韓文）", url: SRC.mieKo, quote: "○○への行き方を教えて下さい＝○○에 가는 방법을 알려주세요." },
        { name: "Ling 旅行韓語", url: SRC.ling, quote: "Could you please tell me how to get to [destination]?＝[목적지]에 가는 방법을 알려주시겠습니까?" },
      ],
    },
    map: {
      marked: "지도에서 |보여 주세요.",
      tip: "旁邊要有地圖，紙本或另一支手機都行。",
      sources: [
        { name: "TEUIDA 韓國問路教學", url: SRC.teuida, quote: "Please show me on the map＝지도에서 보여 주세요." },
        { name: "KoreaTravelGuide 韓語問路", url: SRC.koreaGuide, quote: "지도에서 보여주세요." },
      ],
    },
    toilet: {
      marked: "화장실이 |어디예요?",
      tip: "店裡、車站都能用。",
      sources: [
        { name: "In My Korea 旅行韓語", url: SRC.inmy, quote: "Where is the toilet?＝화장실이 어디예요?" },
        { name: "Preply 韓語問路", url: SRC.preply, quote: "화장실이 어디예요?＝Where is the bathroom?" },
      ],
    },
    photo: {
      marked: "사진 좀 |찍어 |주시겠어요?",
      tip: "對陌生人也禮貌的說法，請別人幫你拍。",
      sources: [
        { name: "90 Day Korean 請求句型", url: SRC.ninety, quote: "사진 좀 찍어 주시겠어요?＝Could you please take a picture for me?" },
        { name: "KoreanClass101 旅行韓語", url: SRC.kclass, quote: "사진 찍어주시겠어요?" },
      ],
    },
    bags: {
      marked: "짐을 맡길 수 |있어요?",
      tip: "飯店、觀光案內所用。",
      sources: [
        { name: "北海道觀光振興機構 韓語指差會話", url: SRC.hokkaido, quote: "荷物を預かってもらえますか？＝짐을 맡길 수 있어요?" },
        { name: "韓國部落格 飯店寄放行李教學", url: SRC.luggage, quote: "짐을 맡길 수 있을까요?＝Can I leave my luggage here?" },
      ],
    },
    deaf: {
      marked: "귀가 |안 들립니다.\n종이에 |써 주세요.",
      tip: "前句說明自己聽不見，後句請對方寫在紙上。",
      sources: [
        { name: "Rocket Languages 健康韓語", url: SRC.rocket, quote: "전 귀가 안들립니다.＝I am deaf." },
        { name: "美國之音韓語台 每日英語", url: SRC.voa, quote: "귀가 잘 안 들립니다.＝I’m hard of hearing." },
        { name: "北海道觀光振興機構 韓語指差會話", url: SRC.hokkaido, quote: "紙に書いてください＝종이에 써 주십시오." },
        { name: "美國華盛頓州衛生部 聽障防災須知（韓文）", url: SRC.washington, quote: "안내 사항이 있을 경우 종이에 써주거나 수화로 알려 주십시오." },
      ],
    },
    ambulance: {
      marked: "구급차를 |불러 주세요.",
      tip: "給旁邊的人看，請對方撥 119。",
      sources: [
        { name: "In My Korea 旅行韓語", url: SRC.inmy, quote: "Please call an ambulance.＝구급차를 불러 주세요" },
        { name: "KoreanClass101 就醫韓語", url: SRC.kclassHelp, quote: "Please call for an ambulance - 구급차를 불러 주세요" },
      ],
    },
  },
  en: {
    taxi: {
      marked: "Please take me |to this address.",
      tip: "搭計程車用，把地址一起給司機看。",
      sources: [
        { name: "Go! Go! Nihon 搭計程車說明", url: SRC.gogo, quote: "Take me to this address, please." },
        { name: "Lingoneo 計程車英文", url: SRC.lingoneo, quote: "Can you take me to this address?" },
      ],
    },
    way: {
      marked: "Could you tell me |how to get |to this place?",
      tip: "問路用，對站員或路人都有禮貌。",
      sources: [
        { name: "Lingoda 語言學校 問路英文", url: SRC.lingoda, quote: "Could you tell me how to get to the station?" },
        { name: "Ling 旅行用語", url: SRC.ling, quote: "Could you please tell me how to get to [destination]?" },
      ],
    },
    map: {
      marked: "Please show me |on this map.",
      tip: "旁邊要有地圖，紙本或另一支手機都行。",
      sources: [
        { name: "三重縣觀光指差會話（英文）", url: SRC.mieEn, quote: "地図で教えてください＝Show me on this map." },
        { name: "ALC《ENGLISH JOURNAL》問路用語", url: SRC.alc, quote: "Could you show me on this map?" },
      ],
    },
    toilet: {
      marked: "Where is |the restroom?",
      tip: "美國說 restroom；在英國換成 toilet 比較常聽到。",
      sources: [
        { name: "EF 旅行英文 40 句", url: SRC.ef, quote: "Where is the bathroom [UK] / restroom [US]?" },
        { name: "EnglishClass101 旅行英文第 19 句", url: SRC.ec101, quote: "we use bathroom or restroom to talk about toilet facilities" },
      ],
    },
    photo: {
      marked: "Could you take |a picture of me, |please?",
      tip: "請別人幫你拍。兩個人以上把 me 改成 us。",
      sources: [
        { name: "EnglishClass101 旅行英文第 13 句", url: SRC.ec101, quote: "Could you take a picture of me, please?" },
        { name: "Live English 旅行英文", url: SRC.liveEnglish, quote: "Could you take a picture of us, please?" },
      ],
    },
    bags: {
      marked: "Can I leave |my luggage here?",
      tip: "飯店、遊客中心用。",
      sources: [
        { name: "三重縣觀光指差會話（英文）", url: SRC.mieEn, quote: "ここで荷物を預かってもらえますか？＝Can I leave my luggage here?" },
        { name: "Blair English 飯店英文", url: SRC.blair, quote: "Could I leave my bags here ?" },
      ],
    },
    deaf: {
      marked: "I’m deaf.\nPlease write |it down.",
      tip: "前句說明自己聽不見，後句請對方寫下來。",
      sources: [
        { name: "美國全國聽障協會 NAD 溝通卡", url: SRC.nad, quote: "I AM DEAF/HARD OF HEARING … PLEASE WRITE DOWN WHAT YOU ARE TELLING ME." },
        { name: "澳洲 IDEAS 無障礙旅行會話", url: SRC.ideas, quote: "Can you please write it down?" },
      ],
    },
    ambulance: {
      marked: "Please call |an ambulance.",
      tip: "給旁邊的人看。各國的急救電話不同，讓當地人撥最快。",
      sources: [
        { name: "TalkDrill 旅行英文 緊急用語", url: SRC.talkdrill, quote: "Please call an ambulance" },
        { name: "In My Korea 旅行用語", url: SRC.inmy, quote: "Please call an ambulance." },
      ],
    },
  },
};

export const plain = (marked: string): string => marked.replaceAll("|", "");

/** 整句 → 可以換行的分段。收到連結的那一邊也用同一份，排出來才會一樣 */
export const HINTS: Map<string, string[]> = new Map(
  [...READY.map((r) => r.marked), ...LANGS.flatMap((l) => SCENES.map((s) => TRAVEL[l.id][s.id].marked))].flatMap((m) => m.split("\n")).map((m) => {
    // 英文、韓文的空格寫在「|」前面，兩段排成同一行時才有空格
    return [plain(m), m.split("|")];
  }),
);
