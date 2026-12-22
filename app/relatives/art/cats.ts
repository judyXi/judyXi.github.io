// 布偶貓的四張圖，由 scripts/relatives-assets.mjs 的 cats 縮好放進 public/images/relatives/。
// 結果卡是把 SVG 畫進 canvas，那裡面讀不到網址上的圖，所以先抓下來變成 data URL 再塞進去。
const DIR = "/images/relatives/";

export type CatPose = "head" | "peek" | "sit" | "walk";
/** 縮好之後的寬高 */
export const CAT_SIZE: Record<CatPose, [w: number, h: number]> = { head: [192, 192], peek: [480, 446], sit: [509, 640], walk: [640, 476] };

const ready = new Map<string, string>();
const loading = new Map<string, Promise<string>>();
const pathOf = (pose: CatPose) => `${DIR}cat-${pose}.webp`;

/** 已經抓好的就直接給內容，斷網也看得到；還沒抓到先給網址 */
export const catSrc = (pose: CatPose) => ready.get(pathOf(pose)) ?? pathOf(pose);

function keep(src: string): Promise<string> {
  let p = loading.get(src);
  if (!p) {
    p = fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(src))))
      .then((b) => new Promise<string>((ok, no) => {
        const f = new FileReader();
        f.onload = () => ok(f.result as string);
        f.onerror = () => no(f.error);
        f.readAsDataURL(b);
      }))
      .then((data) => {
        ready.set(src, data);
        return data;
      });
    // 這次沒抓到，下次還能再試
    p.catch(() => loading.delete(src));
    loading.set(src, p);
  }
  return p;
}

/** 先抓好，放貓和出結果的時候才不會慢一拍 */
export function warmCats() {
  for (const pose of ["head", "walk", "sit"] as const) keep(pathOf(pose)).catch(() => {});
}

/** 把 SVG 裡的貓換成圖的內容。抓不到就少一隻貓，結果卡照樣畫得出來 */
export async function embedCats(svg: string): Promise<string> {
  const found = [...new Set([...svg.matchAll(/href="(\/images\/relatives\/[^"]+)"/g)].map((m) => m[1]))];
  for (const src of found) {
    const data = await keep(src).catch(() => null);
    if (data) svg = svg.replaceAll(`href="${src}"`, `href="${data}"`);
  }
  return svg;
}
