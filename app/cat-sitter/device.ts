// 這台裝置、這個瀏覽器做得到什麼。
export type Env = {
  /** 在哪個 App 裡面打開的 */
  app: "line" | "other" | null;
  ios: boolean;
  touch: boolean;
  /** 能把圖檔交給系統的分享選單 */
  share: boolean;
};

export function readEnv(): Env {
  const ua = navigator.userAgent;
  const ios = /iP(hone|ad|od)/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
  const app = /\bLine\//.test(ua) ? "line" : /FBAN|FBAV|FB_IAB|Instagram|Barcelona|Threads|; wv\)/.test(ua) ? "other" : null;
  let share = false;
  try {
    share = !!navigator.canShare?.({ files: [new File([new Uint8Array(8)], "a.png", { type: "image/png" })] });
  } catch {
    share = false;
  }
  return { app, ios, touch: matchMedia("(pointer: coarse)").matches, share };
}

export type SaveEnd = "started" | "shared" | "closed" | "failed";

/** 開分享選單。連點第二下時選單還開著，瀏覽器會報錯，這種不算失敗 */
let sharing = false;
export async function shareFiles(files: File[]): Promise<SaveEnd> {
  if (sharing) return "closed";
  sharing = true;
  try {
    // 只交圖檔，不附文字和網址，免得把單子裡的字一起帶出去
    if (!navigator.canShare?.({ files })) return "failed";
    await navigator.share({ files });
    return "shared";
  } catch (e) {
    return (e as Error).name === "AbortError" ? "closed" : "failed";
  } finally {
    sharing = false;
  }
}

export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 有些瀏覽器要一下子才開始讀，太早收回會存到空的
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
