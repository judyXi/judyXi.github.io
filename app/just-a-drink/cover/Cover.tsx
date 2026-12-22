// 分享縮圖（1200×630）。只給 scripts/just-a-drink-cover.mjs 做圖用，網站頁面不會載入這個檔案。
import { Bottle, C, Clerk, Machine, Shopper } from "../Art";
import { GAME_TITLE } from "../game";
import { Queue } from "../Scene";

export function Cover() {
  return (
    <div className="cover">
      <h1>{GAME_TITLE}</h1>
      <p className="sub">會員、集點、加購、App，全部擋掉才能結帳</p>
      <svg viewBox="0 0 640 336" width="1200" height="630">
        <g transform="translate(0 36)">
          <Queue count={8} melt={1} sighing={2} />
          <g transform="translate(218 282) scale(1.020)">
            <Clerk />
          </g>
          <g transform="translate(334 284) scale(1.120)">
            <Shopper mood="bored" />
          </g>
          <g transform="translate(22 134)">
            <Machine mood="sell" />
          </g>
          <rect y="280" width="640" height="20" fill={C.wood} />
          <path d="M0 295H640V300H0Z" fill={C.woodDark} />
          <g transform="translate(272 292) scale(.86)">
            <Bottle id="tea" />
          </g>
        </g>
      </svg>
      <p className="ask">有會員嗎？</p>
      <p className="no">不用謝謝</p>
    </div>
  );
}
