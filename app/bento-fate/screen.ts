/**
 * 手機把系統字級調大時，LINE 這類內建瀏覽器會把網頁上每個字再放大一次。
 * 量出放大幾倍，夾菜那一頁的字除回來，才不會蓋住菜或跑出畫面。其他地方的字照樣放大。
 */
export function textScale(): number {
  const el = document.createElement("div");
  el.textContent = "口";
  el.style.cssText = "position:absolute;visibility:hidden;width:9em;font-size:100px;line-height:1";
  document.body.append(el);
  const k = el.offsetHeight / 100;
  el.remove();
  return k > 1 && k < 5 ? k : 1;
}
