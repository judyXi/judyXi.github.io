// 文章圖片：有輕量版就用輕量版（scripts/site-images.mjs 在 build 前做好），沒有就用原圖。
// 只在 build 時用，不會送到讀者的瀏覽器。
import fs from "fs";
import path from "path";

type Light = { width: number; height: number; small: number; share: boolean };

const LIST: Record<string, Light> = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "images", "_light", "list.json"), "utf8")); }
  catch { return {}; }
})();

const nameOf = (src: string) => src.match(/^\/images\/([^/]+)$/)?.[1] ?? "";
const light = (src: string) => LIST[nameOf(src)];
const file = (src: string, end: string) => `/images/_light/${nameOf(src).replace(/\.[^.]+$/, "")}${end}`;

/** 文章裡的圖 */
export function articleImage(src: string): { src: string; srcSet?: string; width?: number; height?: number } {
  const l = light(src);
  if (!l) return { src };
  const full = file(src, ".webp");
  return { src: full, srcSet: l.width > l.small ? `${file(src, "-640.webp")} ${l.small}w, ${full} ${l.width}w` : undefined, width: l.width, height: l.height };
}

/** 列表用的小圖 */
export const thumb = (src: string) => (light(src) ? file(src, "-640.webp") : src);

/** 貼到 LINE、Threads 的預覽圖；沒有就回空字串 */
export const shareImage = (src: string) => (light(src)?.share ? file(src, "-share.jpg") : "");
