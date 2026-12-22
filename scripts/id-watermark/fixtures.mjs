// 測試用的假證件照片，全部當場畫出來，沒有用到任何真的證件。
// 裡面故意塞了假的拍攝資訊、定位、縮圖和其他附加資料，用來檢查成品有沒有清乾淨。
import sharp from "sharp";

/** 這些字只會出現在原檔的附加資料裡；成品裡找得到任何一個就是漏了 */
export const SECRETS = ["TESTCAM-9000", "FAKE-LENS-MARK", "2021:02:03 04:05:06", "SECRET-XMP-NOTE", "SECRET-COMMENT", "SECRET-IPTC", "SECRET-TAIL"];

const ascii = (s) => Buffer.from(`${s}\0`, "latin1");
const be16 = (...n) => Buffer.concat(n.map((v) => { const b = Buffer.alloc(2); b.writeUInt16BE(v); return b; }));
const be32 = (...n) => Buffer.concat(n.map((v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b; }));

/** 手工組一段 EXIF：相機、時間、方向、GPS、縮圖都有 */
function exif({ orientation, thumb }) {
  const chunks = [];
  let heap = 0;
  // 先算好每個目錄的位置，再把放不進 4 個位元組的資料接在後面
  const ifd = (entries, start, next = 0) => {
    const body = [be16(entries.length)];
    let extra = start + 2 + entries.length * 12 + 4;
    const tail = [];
    for (const [tag, type, count, data] of entries) {
      body.push(be16(tag, type), be32(count));
      if (data.length <= 4) body.push(Buffer.concat([data, Buffer.alloc(4 - data.length)]));
      else {
        body.push(be32(extra));
        const padded = data.length % 2 ? Buffer.concat([data, Buffer.alloc(1)]) : data;
        tail.push(padded);
        extra += padded.length;
      }
    }
    heap = extra;
    return Buffer.concat([...body, be32(next), ...tail]);
  };
  const str = (tag, s) => [tag, 2, s.length + 1, ascii(s)];
  const rat = (tag, ...v) => [tag, 5, v.length / 2, be32(...v)];
  const main = (exifAt, gpsAt) => [
    str(0x010f, "TESTCAM"), str(0x0110, "TESTCAM-9000"), [0x0112, 3, 1, be16(orientation)], str(0x0132, "2021:02:03 04:05:06"),
    [0x8769, 4, 1, be32(exifAt)], [0x8825, 4, 1, be32(gpsAt)],
  ];
  ifd(main(0, 0), 8);
  const exifAt = heap;
  const sub = ifd([str(0x9003, "2021:02:03 04:05:06"), str(0xa434, "FAKE-LENS-MARK")], exifAt);
  const gpsAt = heap;
  const gps = ifd([str(0x0001, "N"), rat(0x0002, 12, 1, 34, 1, 56, 1), str(0x0003, "E"), rat(0x0004, 98, 1, 76, 1, 54, 1)], gpsAt);
  const thumbIfdAt = heap;
  const thumbAt = thumbIfdAt + 2 + 3 * 12 + 4;
  const one = ifd([[0x0103, 3, 1, be16(6)], [0x0201, 4, 1, be32(thumbAt)], [0x0202, 4, 1, be32(thumb.length)]], thumbIfdAt);
  chunks.push(Buffer.from("MM\0*", "latin1"), be32(8), ifd(main(exifAt, gpsAt), 8, thumbIfdAt), sub, gps, one, thumb);
  return Buffer.concat([Buffer.from("Exif\0\0", "latin1"), ...chunks]);
}

/** 定位座標在檔案裡的樣子（二進位） */
export const GPS_BYTES = [be32(12, 1, 34, 1, 56, 1), be32(98, 1, 76, 1, 54, 1)];

const segment = (marker, data) => Buffer.concat([Buffer.from([0xff, marker]), be16(data.length + 2), data]);

/** 正著看的假證件：每一格機密欄位都填滿洋紅色，成品裡只要剩下一點洋紅就看得出來 */
export const CARD = {
  w: 3024,
  h: 4032,
  // 正著看時的欄位位置（像素）
  fields: {
    number: { x: 1180, y: 1500, w: 1240, h: 130 },
    address: { x: 1180, y: 1760, w: 1500, h: 260 },
    edge: { x: 2824, y: 3700, w: 200, h: 332 }, // 貼著右下角，檢查圖的邊緣
  },
};

function cardSvg({ w, h, fields }) {
  const secret = Object.values(fields).map((f) => `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" fill="#FF00FF"/>`).join("");
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<rect width="${w}" height="${h}" fill="#9A8F80"/><rect x="200" y="1000" width="2624" height="1700" rx="70" fill="#F3F7EE"/>
<rect x="200" y="1000" width="2624" height="260" fill="#3F7F9F"/><rect x="330" y="1400" width="640" height="800" fill="#C9D6E2"/>
<path d="M430 1900l90-330 130 120 130-120 90 330z" fill="#5A4636"/>
<path d="M200 2500h2624M200 2580h2624" stroke="#B9D2B0" stroke-width="14"/>
<path d="M60 60h400v70h-330v330h-70z" fill="#1144DD"/>${secret}</svg>`);
}

/** orientation 6：檔案是橫的，看的時候要順時針轉 90 度（手機直拿拍照最常見的樣子） */
export async function makeFakeId({ card = CARD, orientation = 6, dirty = true, quality = 92 } = {}) {
  let img = sharp(cardSvg(card));
  if (orientation === 6) img = sharp(await img.png().toBuffer()).rotate(270);
  if (orientation === 3) img = sharp(await img.png().toBuffer()).rotate(180);
  const jpg = await img.jpeg({ quality, chromaSubsampling: "4:4:4" }).toBuffer();
  if (!dirty) return jpg;
  // 縮圖用明顯不同的綠色，好分辨是不是夾帶進成品
  const thumb = await sharp({ create: { width: 160, height: 120, channels: 3, background: "#00FF00" } }).jpeg().toBuffer();
  return Buffer.concat([
    jpg.subarray(0, 2),
    segment(0xe1, exif({ orientation, thumb })),
    segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"><note>SECRET-XMP-NOTE</note></x:xmpmeta>', "latin1")),
    segment(0xed, Buffer.from("Photoshop 3.0\0SECRET-IPTC", "latin1")),
    segment(0xfe, Buffer.from("SECRET-COMMENT", "latin1")),
    jpg.subarray(2),
    Buffer.from("SECRET-TAIL"), // 有些手機會在圖片後面再接一段影片或原圖
    thumb,
  ]);
}

/** 另一張尺寸、欄位都不同的假證件，換圖後再驗一次用 */
export const CARD_B = {
  w: 2000,
  h: 1500,
  fields: { number: { x: 900, y: 610, w: 700, h: 90 }, address: { x: 900, y: 900, w: 900, h: 160 } },
};
