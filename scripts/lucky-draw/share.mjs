// 做分享縮圖 public/images/lucky-draw/share.png（1200×630）。先 npm run build，再跑 node scripts/lucky-draw/share.mjs
// 直接用頁面上同一套圓桌、字型和貓。重點都放在正中間，LINE 裁成方形也看得到。
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import "./load-ts.mjs";
import { launch, sleep, until } from "./browser.mjs";
import { serve } from "./serve.mjs";

const { Cat, PlaceSetting, Turntable } = await import("../../app/lucky-draw/Art.tsx");
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../public/images/lucky-draw/share.png");
const html = renderToStaticMarkup(
  h("div", { id: "share" },
    h(PlaceSetting, { className: "s1" }), h(PlaceSetting, { className: "s2" }), h(PlaceSetting, { className: "s3" }), h(PlaceSetting, { className: "s4" }),
    h("div", { className: "turn" }, h(Turntable)),
    h("p", { className: "plate" }, h("b", null, "陳"), h("b", null, "怡"), h("b", { className: "back" }, "？"), h(Cat)),
    h("h1", null, "尾牙轉桌抽獎"),
  ),
);
const css = `
#share{position:fixed;inset:0;z-index:99;overflow:hidden;background:#D7263D;font-family:var(--font-body);color:#3A1712}
#share .turn{position:absolute;left:600px;top:318px;width:1210px;height:1210px;margin:-605px 0 0 -605px;transform:rotate(22deg)}
#share .turn svg{width:100%;height:100%}
#share .plate{position:absolute;left:600px;top:330px;translate:-50% -50%;display:flex;gap:14px;padding:24px 62px;border-radius:150px;background:#FFF6E3;font-size:196px;font-weight:700;line-height:1.14;box-shadow:0 0 0 14px #fff,0 0 0 20px #D7263D,0 0 0 32px #fff,0 26px 0 32px rgba(90,12,20,.35)}
#share .plate b{display:block;width:1em;text-align:center}
#share .plate .back{display:grid;place-items:center;border-radius:.14em;background:#D7263D;color:#FFC23C;font-size:196px;box-shadow:inset 0 0 0 7px #D7263D,inset 0 0 0 14px #FFC23C}
#share .ld-cat{position:absolute;left:55%;bottom:calc(100% + 31px);width:206px;height:192px;aspect-ratio:auto;margin-bottom:-53px}
#share .ld-cat img{visibility:visible!important;animation:none!important}#share [data-cat=asleep]{display:none}
#share h1{position:absolute;left:600px;bottom:16px;translate:-50% 0;margin:0;padding:2px 44px 10px;border-radius:99px;background:#7C0D20;color:#FFF6E3;font-size:84px;font-weight:700;line-height:1.25;white-space:nowrap;font-family:var(--font-body)}
#share .s1,#share .s2,#share .s3,#share .s4{position:absolute;width:170px;height:170px}
#share .s1{left:-22px;top:-24px;rotate:150deg}#share .s2{right:-22px;top:-24px;rotate:230deg}#share .s3{left:-22px;bottom:-24px;rotate:50deg}#share .s4{right:-22px;bottom:-24px;rotate:-40deg}`;

const srv = await serve();
const web = await launch();
try {
  const page = await web.open({ url: `${srv.base}/lucky-draw`, w: 1200, h: 630 });
  await until(() => page.ev("!!document.querySelector('.ld-hero')"), "頁面");
  await page.ev(`(()=>{const d=document.createElement('div');d.innerHTML=${JSON.stringify(`<style>${css}</style>${html}`)};document.body.appendChild(d)})()`);
  await sleep(300);
  await until(() => page.ev("document.fonts.status==='loaded'&&[...document.querySelectorAll('#share img')].every(i=>i.complete&&i.naturalWidth)"), "字型和貓");
  await sleep(300);
  const png = await page.shot();
  await sharp(png).png({ palette: true, quality: 92, effort: 10 }).toFile(out);
  const { width, height, size } = await sharp(out).metadata().then(async (m) => ({ ...m, size: (await import("node:fs")).statSync(out).size }));
  console.log(`${width}×${height}，${Math.round(size / 1024)} KB`);
} finally {
  await web.close();
  srv.stop();
}
