// 把一段 HTML 拍成 1200×630 的分享縮圖。各遊戲的 *-share.mjs 會用到。需要 Edge 或 Chrome。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { launch, sleep } from "./browser.mjs";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
/** 圖片直接包進 HTML，不用另外開伺服器 */
export const inline = (rel) => {
  const type = { ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" }[path.extname(rel)];
  return `data:${type};base64,${fs.readFileSync(path.join(ROOT, "public", rel)).toString("base64")}`;
};

export async function poster(slug, css, body) {
  const fonts = fs.readdirSync(path.join(ROOT, "public", "fonts", slug)).filter((f) => f.endsWith(".woff2"));
  const face = fonts.map((f, i) => `@font-face{font-family:"H${i}";src:url(${inline(`fonts/${slug}/${f}`)})}`).join("");
  const html = `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><style>${face}*{box-sizing:border-box;margin:0}body{position:relative;width:1200px;height:630px;overflow:hidden;font-family:${fonts.map((_, i) => `"H${i}"`).join(",")}}${css}</style>${body}</html>`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "poster-"));
  const file = path.join(tmp, "poster.html");
  fs.writeFileSync(file, html);
  const b = await launch();
  try {
    const p = await b.page({ width: 1200, height: 630, touch: false, dpr: 1 });
    await p.go(pathToFileURL(file).href);
    await p.eval("Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]).then(() => 1)");
    await sleep(200);
    const raw = path.join(tmp, "raw.png");
    await p.shot(raw);
    const out = path.join(ROOT, "public", "images", slug, "share.png");
    await sharp(raw).png({ palette: true, quality: 95, effort: 8 }).toFile(out);
    console.log(`分享縮圖：${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
  } finally {
    await b.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
