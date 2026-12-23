// 重做「三秒台灣」的分享縮圖：node scripts/three-seconds-share.mjs
import "./mini-game/ts.mjs";
import { inline, poster } from "./mini-game/poster.mjs";
const { GAME_TITLE } = await import("../app/three-seconds/game.ts");
const { LINES } = await import("../app/three-seconds/lines.ts");

/** 字的外框用陰影疊，跟遊戲裡同一種 */
const edge = (color, r) => Array.from({ length: 24 }, (_, i) => `${(Math.cos((i / 24) * 6.2832) * r).toFixed(1)}px ${(Math.sin((i / 24) * 6.2832) * r).toFixed(1)}px 0 ${color}`).join(",");
await poster("three-seconds", `
  body{background:#FFC93C;color:#2B2320}
  body::before{content:"";position:absolute;left:830px;top:330px;width:2400px;height:2400px;margin:-1200px 0 0 -1200px;background:repeating-conic-gradient(#FFD35F 0 10deg,transparent 10deg 20deg)}
  body>*{position:absolute}
  h1{left:52px;top:44px;font-weight:400;font-size:158px;line-height:1.12;color:#D8402B;-webkit-text-stroke:5.5px #D8402B;text-shadow:${edge("#FFF6E3", 13)};white-space:nowrap}
  p{white-space:nowrap}
  .sub{left:60px;top:246px;font-size:54px;-webkit-text-stroke:1.6px #2B2320}
  .btn{left:58px;bottom:58px;padding:18px 48px 22px;border-radius:28px;background:#D8402B;color:#fff;font-size:52px;-webkit-text-stroke:1.5px #fff}
  .cat{right:12px;bottom:-20px;height:604px;transform:rotate(3deg)}
  .cmd{font-size:62px;color:#FFF6E3;-webkit-text-stroke:2.2px #FFF6E3;text-shadow:${edge("#2B2320", 6)}}
`, `
  <img class="cat" src="${inline("images/three-seconds/cat-hero.webp")}">
  <h1>${GAME_TITLE}</h1><p class="sub">每件事只給你三秒</p>
  <p class="cmd" style="left:64px;top:352px;transform:rotate(-4deg)">${LINES.straw.cmd}</p>
  <p class="cmd" style="left:338px;top:372px;transform:rotate(3deg)">${LINES.dont.cmd}</p>
  <p class="btn">你能撐幾關？</p>
`);
