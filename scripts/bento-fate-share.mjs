// 重做「便當命盤」的分享縮圖：node scripts/bento-fate-share.mjs
import "./mini-game/ts.mjs";
import { inline, poster } from "./mini-game/poster.mjs";
const { GAME_TITLE } = await import("../app/bento-fate/fate.ts");

/** 字的外框用陰影疊，跟遊戲裡同一種 */
const edge = (color, r) => Array.from({ length: 24 }, (_, i) => `${(Math.cos((i / 24) * 6.2832) * r).toFixed(1)}px ${(Math.sin((i / 24) * 6.2832) * r).toFixed(1)}px 0 ${color}`).join(",");
const img = (name, style) => `<img src="${inline(`images/bento-fate/${name}.webp`)}" style="${style}">`;
await poster("bento-fate", `
  body{background-color:#BFE3D3;background-image:linear-gradient(#AAD5C2 4px,transparent 4px),linear-gradient(90deg,#AAD5C2 4px,transparent 4px);background-size:75px 75px;color:#33251D}
  body::after{content:"";position:absolute;left:0;right:0;bottom:0;height:92px;background:#C9D3D6;border-top:8px solid #E9EFF1}
  body>*{position:absolute}
  h1{left:46px;top:36px;font-weight:400;font-size:166px;line-height:1.12;color:#CF3A27;-webkit-text-stroke:6px #CF3A27;text-shadow:${edge("#FFF7E6", 14)};white-space:nowrap}
  p{white-space:nowrap}
  .sub{left:58px;top:246px;font-size:50px;-webkit-text-stroke:1.4px #33251D}
  .ask{left:56px;top:338px;padding:14px 44px 20px;border-radius:60px;background:#fff;font-size:64px;-webkit-text-stroke:1.8px #33251D}
  .ask::after{content:"";position:absolute;right:-44px;top:34px;border:20px solid transparent;border-left:50px solid #fff;border-right:0}
`, `
  ${img("boss-hero", "right:26px;bottom:-128px;height:680px")}
  <h1>${GAME_TITLE}</h1><p class="sub">夾幾樣菜，阿姨看一眼就知道</p>
  <p class="ask">你是什麼坐命？</p>
  ${img("drum", "z-index:2;left:30px;bottom:34px;width:216px")}
  ${img("mapo", "z-index:2;left:232px;bottom:28px;width:204px")}
  ${img("egg", "z-index:2;left:430px;bottom:30px;width:180px")}
  ${img("cabbage", "z-index:2;left:590px;bottom:26px;width:204px")}
`);
