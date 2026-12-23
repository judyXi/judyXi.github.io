// 手機和瀏覽器的差別都放這裡。
const ua = () => navigator.userAgent;
export const isLine = () => /\bLine\//.test(ua());
/** Threads、IG、FB 裡面打開的網頁：Android 通常開不了 PDF，iPhone 開得了但不能存、不能印 */
export const isInApp = () => !isLine() && /FBAN|FBAV|FB_IAB|Instagram|Barcelona|Threads|; wv\)/.test(ua());
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
