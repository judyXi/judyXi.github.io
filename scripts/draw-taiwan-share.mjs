// 重做「憑記憶畫台灣」的分享縮圖：node scripts/draw-taiwan-share.mjs
import "./mini-game/ts.mjs";
import { inline, poster } from "./mini-game/poster.mjs";
const { GAME_TITLE } = await import("../app/draw-taiwan/game.ts");
const { DOODLE } = await import("../app/draw-taiwan/art.ts");

await poster("draw-taiwan", `
  body{background:#3E9DB3;color:#20343A}
  .wave{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:#58B0C3;stroke-width:7;stroke-linecap:round}
  h1{position:absolute;left:52px;top:48px;font-weight:400;font-size:112px;line-height:1.12;color:#FFF6E3;-webkit-text-stroke:4.5px #FFF6E3;letter-spacing:2px;white-space:pre}
  p.sub{position:absolute;left:58px;top:322px;font-size:46px;line-height:1.4;color:#FFF6E3;-webkit-text-stroke:1.2px #FFF6E3}
  .btn{position:absolute;left:56px;bottom:56px;padding:16px 44px 20px;border-radius:26px;background:#FFD45E;font-size:48px;-webkit-text-stroke:1.4px #20343A}
  .isle{position:absolute;left:560px;top:14px;width:700px;height:592px}
  .cat{position:absolute;left:536px;bottom:-14px;height:452px}
  .say{position:absolute;left:560px;top:52px;padding:14px 34px 18px;border-radius:36px;background:#fff;font-size:42px;-webkit-text-stroke:1.1px #20343A;white-space:nowrap}
  .say:after{content:"";position:absolute;left:92px;top:calc(100% - 4px);border:16px solid transparent;border-top:26px solid #fff;border-bottom:0}
`, `
  <svg class="wave" viewBox="0 0 1200 630"><path d="M40 470q20-16 40 0t40 0M420 250q20-16 40 0t40 0M330 560q20-16 40 0t40 0M1090 90q20-16 40 0t40 0M1080 520q20-16 40 0t40 0"/></svg>
  <svg class="isle" viewBox="0 0 390 330"><path d="${DOODLE}" fill="none" stroke="#6CC0CE" stroke-width="34" stroke-linejoin="round"/><path d="${DOODLE}" fill="#F4D48A" stroke="#FFF6E3" stroke-width="7" stroke-linejoin="round"/></svg>
  <img class="cat" src="${inline("images/draw-taiwan/cat-draw.webp")}">
  <h1>${GAME_TITLE.replace("憶", "憶\n")}</h1><p class="sub">看過幾千次了，<br>你畫得出來嗎？</p><p class="btn">一筆畫完</p><p class="say">我覺得滿像的。</p>
`);
