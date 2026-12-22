// 重做「神明還沒吃完」的分享縮圖：node scripts/offering-cat-share.mjs
import "./mini-game/ts.mjs";
import { inline, poster } from "./mini-game/poster.mjs";
const { EYES } = await import("../app/offering-cat/art.ts");
const { GAME_TITLE } = await import("../app/offering-cat/game.ts");
const { CARRY } = await import("../app/offering-cat/lines.ts");
const img = (n) => inline(`images/offering-cat/${n}.webp`);
const [a, b] = CARRY.fish[0].split("，");

await poster("offering-cat", `
  body{background:#5FB3A3;color:#2A1A14}
  .door{position:absolute;top:40px;width:330px;height:440px;border-radius:16px;background:#4FA292}
  h1{position:absolute;left:44px;bottom:8px;font-weight:400;font-size:106px;line-height:108px;color:#FFF6DF;-webkit-text-stroke:4.5px #FFF6DF;letter-spacing:3px}
  .say{position:absolute;left:40px;top:30px;padding:16px 40px 20px;border-radius:44px;background:#fff;font-size:57px;line-height:1.3;-webkit-text-stroke:1.6px #2A1A14;white-space:nowrap}
  .say:after{content:"";position:absolute;left:448px;top:calc(100% - 4px);border:22px solid transparent;border-top:34px solid #fff;border-bottom:0}
  .ama{position:absolute;left:328px;top:160px;width:342px;height:330px}
  .ama img{width:100%;height:100%}
  .ama i{position:absolute;width:10.5px;height:10.5px;margin:-2px 0 0 -1px;border-radius:50%;background:#2A1A14}
  .table{position:absolute;left:0;right:0;top:480px;bottom:0;background:#C5342A}
  .table:before{content:"";position:absolute;inset:0 0 auto;height:15px;background:#F6C663}
  .table:after{content:"";position:absolute;left:0;right:0;top:15px;height:22px;background:radial-gradient(circle at 50% 0,#EDB04A 0 21px,transparent 22px) 50% 0/46px 22px repeat-x}
  .d{position:absolute;bottom:138px}
  .cat{position:absolute;right:20px;bottom:-30px;width:385px;height:490px}
  .fish{position:absolute;right:288px;top:196px;width:216px}
`, `
  <div class="door" style="left:300px;top:150px;height:330px;width:396px"></div><div class="door" style="left:712px;top:150px;height:330px;width:396px"></div>
  <div class="ama"><img src="${img("ama-look")}">${EYES.x.map((x) => `<i style="left:${x * 100}%;top:${EYES.y * 100}%"></i>`).join("")}</div>
  <div class="table"></div>
  <img class="d" style="left:36px;width:232px" src="${img("dish-chicken")}"><img class="d" style="left:252px;width:150px" src="${img("dish-orange")}">
  <img class="fish" src="${img("dish-fish")}"><img class="cat" src="${img("cat-lucky")}">
  <h1>${GAME_TITLE}</h1><p class="say">${a}，${b}</p>
`);
