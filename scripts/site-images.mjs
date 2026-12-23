// build 之前自動跑：把文章用的大圖另外做一份輕的，原圖不動、原本的圖片網址照樣打得開。
//   public/images/_light/名稱.webp       文章裡看的（最寬 1400）
//   public/images/_light/名稱-640.webp   列表小圖、手機看的
//   public/images/_light/名稱-share.jpg  貼到 LINE、Threads 的預覽圖（1200×630）
//   public/images/_light/cards/          工具小卡的圖，照 lib/tools.ts 的 image 做，加新工具不用另外弄
// 做出來的檔案不進 git。這一步就算失敗也不擋上線，網頁會改用原圖。
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FROM = path.join(ROOT, "public", "images");
const TO = path.join(FROM, "_light");
const LIST = path.join(TO, "list.json");
const CARDS = path.join(TO, "cards");
// 372 是手機小卡（7.75rem）在三倍螢幕上的寬度，一比一最清楚；另外兩個給電腦。要跟 lib/tools.ts 的 cardImage 一樣
const CARD_WIDTHS = [372, 640, 1000];
// 改了下面的尺寸或畫質，這個數字加 1，舊的就會重做
const VERSION = 1;

/** 文章裡用到的站內圖片，和每篇的第一張圖 */
function usedImages() {
  const dir = path.join(ROOT, "content", "blog");
  const all = new Set(), covers = new Set();
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    const names = [...text.matchAll(/!?\[\[([^\]|]+\.(?:png|jpe?g|webp))(?:\|[^\]]+)?\]\]|!\[[^\]]*\]\(\/images\/([^)\s/#]+\.(?:png|jpe?g|webp))[^)]*\)/gi)]
      .map((m) => m[1] ? m[1].replace(/\s+/g, "-").toLowerCase() : m[2]);
    names.forEach((n) => all.add(n));
    if (names[0]) covers.add(names[0]);
  }
  return { all: [...all], covers };
}

/**
 * 工具小卡的圖，每張做三種寬度，瀏覽器自己挑（檔名規則在 lib/tools.ts 的 cardImage）。
 * 網頁直接照檔名找，所以每張都一定要有：哪張做不出來就先放原圖，再大也比破圖好。
 */
async function toolCards() {
  const LIST = path.join(CARDS, "list.json");
  fs.mkdirSync(CARDS, { recursive: true });
  let sharp, old = {};
  try { sharp = (await import("sharp")).default; } catch {}
  try { old = JSON.parse(fs.readFileSync(LIST, "utf8")); } catch {}
  const used = [...fs.readFileSync(path.join(ROOT, "lib", "tools.ts"), "utf8").matchAll(/\bsrc:\s*"\/images\/([^"]+)"/g)].map((m) => m[1]);
  const list = {};
  let made = 0;

  await Promise.all([...new Set(used)].map(async (name) => {
    const src = path.join(FROM, name);
    const to = (w) => path.join(CARDS, `${name.replace(/\.[^.]+$/, "").replaceAll("/", "-")}-${w}.webp`);
    if (!fs.existsSync(src)) return console.warn(`[圖片] 工具清單寫的圖不見了：${name}`);
    const bytes = fs.readFileSync(src);
    const hash = crypto.createHash("sha1").update(`${VERSION}${CARD_WIDTHS}`).update(bytes).digest("hex").slice(0, 12);
    if (old[name] === hash && CARD_WIDTHS.every((w) => fs.existsSync(to(w)))) { list[name] = hash; return; }
    try {
      for (const w of CARD_WIDTHS) fs.writeFileSync(to(w), await sharp(bytes).resize({ width: w }).webp({ quality: 82, smartSubsample: true, effort: 6 }).toBuffer());
      list[name] = hash;
      made++;
    } catch (e) {
      console.warn(`[圖片] ${name} 沒做成小圖，先放原圖：`, e.message);
      for (const w of CARD_WIDTHS) fs.writeFileSync(to(w), bytes);
    }
  }));

  fs.writeFileSync(LIST, JSON.stringify(list));
  console.log(`[圖片] ${used.length} 個工具有小卡圖，這次新做 ${made} 個`);
}

async function main() {
  const { default: sharp } = await import("sharp");
  fs.mkdirSync(TO, { recursive: true });
  let old = {};
  try { old = JSON.parse(fs.readFileSync(LIST, "utf8")); } catch {}
  const { all, covers } = usedImages();
  const list = {};
  let made = 0;

  await Promise.all(all.map(async (name) => {
    const src = path.join(FROM, name);
    if (!fs.existsSync(src)) return;
    const bytes = fs.readFileSync(src);
    const cover = covers.has(name);
    const hash = crypto.createHash("sha1").update(`${VERSION}${cover}`).update(bytes).digest("hex").slice(0, 12);
    const base = name.replace(/\.[^.]+$/, "");
    const files = [`${base}.webp`, `${base}-640.webp`, ...(cover ? [`${base}-share.jpg`] : [])];
    if (old[name]?.hash === hash && files.every((f) => fs.existsSync(path.join(TO, f)))) { list[name] = old[name]; return; }

    const { width, height } = await sharp(bytes).metadata();
    const w = Math.min(width, 1400);
    const full = await sharp(bytes).resize({ width: w }).webp({ quality: 80 }).toBuffer();
    // 原圖已經比較小，就直接抄一份，不要越做越大
    fs.writeFileSync(path.join(TO, files[0]), full.length < bytes.length || !name.endsWith(".webp") ? full : bytes);
    fs.writeFileSync(path.join(TO, files[1]), await sharp(bytes).resize({ width: Math.min(width, 640) }).webp({ quality: 76 }).toBuffer());
    if (cover) {
      // 夠寬的圖直接裁；比較方的圖整張放中間，兩邊用同一張圖的模糊版補滿，才不會切到人
      const back = sharp(bytes).resize(1200, 630, { fit: "cover" });
      const img = width / height >= 1.7 ? back : back.blur(28).modulate({ brightness: 0.95 })
        .composite([{ input: await sharp(bytes).resize({ height: 630 }).png().toBuffer() }]);
      fs.writeFileSync(path.join(TO, files[2]), await img.flatten({ background: "#F9F8F4" }).jpeg({ quality: 84 }).toBuffer());
    }
    list[name] = { hash, width: w, height: Math.round((height * w) / width), small: Math.min(width, 640), share: cover };
    made++;
  }));

  fs.writeFileSync(LIST, JSON.stringify(list));
  console.log(`[圖片] ${Object.keys(list).length} 張有輕量版，這次新做 ${made} 張`);
}

await toolCards();
main().catch((e) => console.warn("[圖片] 沒做成輕量版，網頁會用原圖：", e.message));
