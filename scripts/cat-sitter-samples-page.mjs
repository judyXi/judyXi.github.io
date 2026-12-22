// 給 scripts/cat-sitter-images.mjs 在瀏覽器裡跑的，不會出現在網站上。
// 開頭的 /app/ 是做圖時臨時開的小網站，不是專案裡的路徑
import { coatArt } from "/app/art";
import { drawA4, drawBrag, drawPhone, signFontReady, C, SIGN_FONT } from "/app/draw";
import { EXAMPLE } from "/app/example";
import { bragOf, cardOf } from "/app/sheet";

const send = async (name, cv) => {
  const b = await new Promise((r) => cv.toBlob(r, "image/png"));
  await fetch(`/${name}`, { method: "POST", body: b });
};
const load = async (src) => {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
};

/** 分享縮圖：左邊行李箱裡的貓和標題，右邊是個性警告和交接單 */
async function share(phone, brag) {
  const cv = document.createElement("canvas");
  cv.width = 1200;
  cv.height = 630;
  const c = cv.getContext("2d");
  c.imageSmoothingQuality = "high";
  c.fillStyle = "#FDE3C8";
  c.fillRect(0, 0, 1200, 630);
  const card = (img, x, y, w, tilt) => {
    const h = (img.height / img.width) * w;
    c.save();
    c.translate(x + w / 2, y);
    c.rotate(tilt);
    c.fillStyle = "rgba(59,34,25,.16)";
    c.fillRect(-w / 2 + 10, 12, w, h);
    c.drawImage(img, -w / 2, 0, w, h);
    c.restore();
  };
  card(phone, 846, 44, 300, 0.05);
  card(brag, 610, 96, 372, -0.045);
  const cat = await load("/images/cat-sitter/suitcase.webp");
  const cw = 446;
  c.drawImage(cat, 70, 630 - (cat.height / cat.width) * cw - 2, cw, (cat.height / cat.width) * cw);
  c.fillStyle = C.ink;
  c.font = `800 88px ${SIGN_FONT}`;
  c.fillText("貓保母交接單", 40, 120);
  return cv;
}

(async () => {
  try {
    if (!(await signFontReady())) throw new Error("標題字型沒載到，先跑一次 font");
    const cat = EXAMPLE.cats[0];
    const card = cardOf(EXAMPLE, cat.id);
    const art = { ...(await coatArt(cat.coat)), drawn: false }; // 範例裡就把插圖當成牠的照片
    if (art.w < 100) throw new Error("插圖沒載到");
    const phone = drawPhone(card, art);
    const brag = drawBrag(bragOf(cat), art);
    await send("phone", phone);
    await send("brag", brag);
    await send("a4", drawA4(card, art, 1).canvas);
    await send("share", await share(phone, brag));
    await fetch("/done", { method: "POST", body: "ok" });
  } catch (e) {
    await fetch("/done", { method: "POST", body: `畫不出來：${e.stack}` });
  }
})();
