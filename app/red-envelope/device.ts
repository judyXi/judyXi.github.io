// 手機和瀏覽器的差別都放這裡。
const ua = () => navigator.userAgent;
export const isIos = () => /iP(hone|ad|od)/.test(ua()) || (/Mac/.test(ua()) && navigator.maxTouchPoints > 1);
/** LINE、Threads、IG、FB 裡面打開的網頁。這些常常不能下載 */
export const isInApp = () => /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|Barcelona|Threads|; wv\)/.test(ua());
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export type SaveHow = "shared" | "cancelled" | "downloaded" | "hold";
/** 存圖。iPhone 直接下載會跑進「檔案」，走分享選單的「儲存影像」才進得了相簿 */
export async function saveImage(blob: Blob, name: string): Promise<SaveHow> {
  if (isIos() || isInApp()) {
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return "shared";
      } catch (e) {
        if ((e as Error).name === "AbortError") return "cancelled";
      }
    }
    return "hold";
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
}
