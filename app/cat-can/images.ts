// 貓的圖只抓一次，遊戲畫面和結果圖共用。抓好之後斷網也還在。
const kept = new Map<string, Promise<HTMLImageElement | null>>();

export function loadCat(src: string): Promise<HTMLImageElement | null> {
  let p = kept.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement | null>((done) => {
      const i = new Image();
      i.onload = () => done(i);
      i.onerror = () => {
        kept.delete(src); // 這次沒抓到，下次還能再試
        done(null);
      };
      i.src = src;
    });
    kept.set(src, p);
  }
  return p;
}
