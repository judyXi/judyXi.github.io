// 中央銀行的春節新鈔兌換公告，和過年是哪一天。
// 公告出來以後：把 NOTICE.out 從 null 換成公告寫的內容，CHECKED 改成查的那天，再跑 node --test scripts/red-envelope/unit.test.mjs

/** 哪一天去央行網站查的 */
export const CHECKED = "2026-12-23";

export type Announced = { title: string; url: string; published: string; days: string; places: string; limit: string };
export const NOTICE: { list: string; newest: string; out: Announced | null } = {
  /** 央行新聞稿列表，公告會出現在這裡 */
  list: "https://www.cbc.gov.tw/tw/lp-302-1.html",
  /** 查的那天，列表上最新一則的日期 */
  newest: "2026-12-23",
  out: null,
};

/** 國曆和農曆照官方曆表寫死。瀏覽器內建的農曆會把 2027 年初一算成 2/7，不能用 */
export const NEW_YEAR = {
  eve: { date: "2027-02-05", text: "2/5（五）", lunar: "十二月廿九" },
  first: { date: "2027-02-06", text: "2/6（六）", lunar: "正月初一" },
  sources: [
    { name: "中央氣象署 116 年日曆資料表", url: "https://www.cwa.gov.tw/Data/astronomy/2027cal.pdf" },
    { name: "香港天文台 2027 年 2 月月曆", url: "https://www.hko.gov.hk/en/gts/astron2027/files/2027cal02.pdf" },
  ],
};

export const slashDate = (iso: string) => `${+iso.slice(0, 4)}/${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
