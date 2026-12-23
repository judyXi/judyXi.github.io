export const TITLE = "紅包抽抽牌";
export const PAGE_PATH = "/red-packet-cards";
export const PAGE_URL = `https://judyxi.github.io${PAGE_PATH}`;
export const PDF = "/downloads/red-packet-cards-free.pdf";
export const PNG = "/downloads/red-packet-cards-free.png";
export const IMG = "/images/red-packet-cards";

/** 農曆日期寫死，不讓瀏覽器自己換算。來源：香港天文台 2027 年月曆第 2 頁，2 月 6 日標示「正月初一」，前一天 2 月 5 日是十二月廿九（這個月只有 29 天） */
export const NEW_YEAR = {
  eve: { iso: "2027-02-05", text: "2 月 5 日（五）" },
  day1: { iso: "2027-02-06", text: "2 月 6 日（六）" },
  source: "https://www.hko.gov.hk/en/gts/astron2027/files/2027cal02.pdf",
};
