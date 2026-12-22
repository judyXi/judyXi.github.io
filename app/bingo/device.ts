// 手機和瀏覽器的差別都放這裡。
const ua = () => navigator.userAgent;
export const isIos = () => /iP(hone|ad|od)/.test(ua()) || (/Mac/.test(ua()) && navigator.maxTouchPoints > 1);
export const isLine = () => /\bLine\//.test(ua());
/** LINE、Threads、IG、FB 裡面打開的網頁。這些常常不能下載 */
export const isInApp = () => /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|Barcelona|Threads|; wv\)/.test(ua());
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Android 的 App 內建瀏覽器會照系統字級，把每個字都硬放大，格子裡的字會被切掉。
 * 量一個 100px 的字實際多寬，就知道放大了幾倍
 */
export function textZoom(): number {
  const el = document.createElement("span");
  el.className = "bn-probe";
  el.style.cssText = "position:absolute;visibility:hidden;display:block;height:1px;width:1em;font-size:100px";
  document.body.appendChild(el);
  const z = el.getBoundingClientRect().width / 100;
  el.remove();
  return z > 0.3 && z < 5 ? z : 1;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 有些 App 內建瀏覽器不給用，改走舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:-9999px;font-size:16px";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}
