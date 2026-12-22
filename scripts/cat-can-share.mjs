// 分享縮圖 public/images/cat-can/share.png（1200×630）。由 cat-can-assets.mjs share 呼叫。
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./cat-can-ts.mjs";
import { launch, until } from "./cat-can-browser.mjs";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "images", "cat-can", "share.png");
const BASE = process.env.PREVIEW ?? "http://127.0.0.1:4363";

export async function share() {
  const { SEATS, catImage } = await import("../app/cat-can/cats.ts");
  const { GAME_TITLE, toGrams } = await import("../app/cat-can/game.ts");
  const { getShape, plateMeat } = await import("../app/cat-can/shapes.ts");
  const { areaOf, cut, labelSpot, pathOf } = await import("../app/cat-can/slice.ts");
  const { pieces } = cut([plateMeat(getShape("loaf"), -4, false)], [272, 0], [268, 400], 1);
  const grams = toGrams(pieces.map(areaOf));
  const meat = pieces.map((p, i) => {
    const [x, y] = labelSpot(p);
    return `<g transform="translate(${p.at[0] * 2} ${p.at[1] * 2})"><path d="${pathOf(p)}" fill="#86402E" transform="translate(0 9)"/><path d="${pathOf(p)}" fill="#B9674C"/><text x="${x}" y="${y + 12}" text-anchor="middle" font-size="54" fill="#FFF6E0" stroke="#2B1B14" stroke-width="8" paint-order="stroke" stroke-linejoin="round">${grams[i]}g</text></g>`;
  }).join("");
  const moods = ["smug", "glare", "flip", "protest"];
  const cats = SEATS.map((c, i) => `<img src="${catImage(c, moods[i])}" style="position:absolute;left:${28 + i * 288}px;top:${i === 2 ? 134 : 142}px;width:290px;height:290px">`).join("");
  const bowl = (x, y, r = 0) => `<svg viewBox="0 0 120 74" style="position:absolute;left:${x}px;top:${y}px;width:170px;transform:rotate(${r}deg)"><ellipse cx="60" cy="24" rx="56" ry="15" fill="#F9F3E4"/><ellipse cx="60" cy="25" rx="48" ry="11" fill="#D9CDB4"/><path d="M4 24C5 52 22 71 60 71S115 52 116 24C112 36 90 40 60 40S8 36 4 24Z" fill="#3C7FA6"/></svg>`;
  const html = `<div id="share" style="position:fixed;inset:0;z-index:9999;background:#2F6B52;overflow:hidden;font-family:'Huninn Cat';line-height:1.1">
    <div style="position:absolute;left:56px;top:34px;font-size:100px;color:#FFF6E0">${GAME_TITLE}</div>
    <div style="position:absolute;left:696px;top:80px;font-size:46px;color:#FFD25E">少吃的那隻會記仇</div>
    ${cats}
    <div style="position:absolute;left:0;top:420px;width:1200px;height:220px;background:#F6CF94;border-top:12px solid #DDA45F"></div>
    ${bowl(88, 388)}${bowl(376, 388)}${bowl(560, 372, -24)}${bowl(952, 388)}
    <svg viewBox="0 0 400 400" style="position:absolute;left:356px;top:436px;width:488px;overflow:visible"><ellipse cx="200" cy="209" rx="196" ry="191" fill="#C98F4C" opacity=".55"/><circle cx="200" cy="200" r="194" fill="#FFFDF6" stroke="#D8E5DE" stroke-width="7"/><g transform="translate(50 -62) scale(.75)">${meat}</g></svg></div>`;
  const b = await launch();
  try {
    const p = await b.page({ width: 1200, height: 630, touch: false, dpr: 1 });
    await p.go(`${BASE}/cat-can`);
    await p.eval(`document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(html)})`);
    await p.eval(`document.fonts.load('40px "Huninn Cat"', ${JSON.stringify(GAME_TITLE)}).then(() => 1)`);
    await until(() => p.eval(`[...document.querySelectorAll("#share img")].every((i) => i.complete && i.naturalWidth)`), "貓的圖");
    await p.shot(OUT);
  } finally {
    await b.close();
  }
  console.log("分享縮圖：1200×630");
}
