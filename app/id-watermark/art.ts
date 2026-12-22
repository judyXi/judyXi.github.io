// 自己畫的假證件：開頭的示範圖、「先拿假證件試試」的照片、分享縮圖都用這一張。
// 名字、號碼、地址全是編的，版面也刻意畫得不像任何真的證件。
import { CAT_PAW, CAT_PHOTO } from "./cat-art";

const F = `font-family="'PingFang TC','Microsoft JhengHei','Noto Sans CJK TC',system-ui,sans-serif"`;

/** 布偶貓大頭照，畫在 0,0–220,270 的框裡 */
function catPhoto(): string {
  return `<g>
<clipPath id="iw-cat"><rect width="220" height="270" rx="14"/></clipPath>
<image href="${CAT_PHOTO}" width="220" height="270" clip-path="url(#iw-cat)"/>
</g>`;
}

const wave = (y: number, color: string) =>
  `<path d="M0 ${y}${Array.from({ length: 8 }, (_, i) => `q26.75 ${i % 2 ? 26 : -26} 53.5 0t53.5 0`).join("")}" fill="none" stroke="${color}" stroke-width="3"/>`;

const row = (y: number, label: string, value: string) =>
  `<text x="318" y="${y}" font-size="25" fill="#7B6A55">${label}</text><text x="396" y="${y + 2}" font-size="35" font-weight="700" fill="#2C2A27">${value}</text>`;

/** 要遮的兩格在卡片上的位置，示範圖的黑框和測試都讀這裡 */
export const FIELDS = {
  number: { x: 388, y: 291, w: 330, h: 48 },
  address: { x: 388, y: 353, w: 416, h: 96 },
} as const;

/** 卡片本體 856×540 */
export function cardArt(): string {
  return `<g ${F}>
<clipPath id="iw-card"><rect width="856" height="540" rx="34"/></clipPath>
<g clip-path="url(#iw-card)">
<rect width="856" height="540" fill="#FFF9EC"/>
<g opacity=".55">${[150, 190, 230, 270, 310, 350, 390, 430, 470].map((y, i) => wave(y, i % 2 ? "#F6D3BF" : "#C9E3D3")).join("")}</g>
<rect width="856" height="98" fill="#2F6B4F"/>
<text x="44" y="67" font-size="46" font-weight="700" letter-spacing="8" fill="#FFF9EC">喵星居民證</text>
<rect x="640" y="27" width="172" height="46" rx="23" fill="#FFD66B"/>
<text x="726" y="59" font-size="25" font-weight="700" text-anchor="middle" fill="#3B241B">假的，示範用</text>
<g transform="translate(50 134)">${catPhoto()}</g>
${row(182, "姓名", "麻糬")}
${row(250, "生日", "2019/03/03")}
${row(326, "證號", "MEOW-0000-00")}
${row(388, "住址", "紙箱市窗台路 9 號")}
<text x="396" y="436" font-size="35" font-weight="700" fill="#2C2A27">曬得到太陽那格</text>
<text x="50" y="497" font-size="23" fill="#7B6A55">本證只能換罐頭，不能證明任何事</text>
</g></g>`;
}

/** 假證件放在桌上的「照片」，1600×1200 */
export const PHOTO = { w: 1600, h: 1200, x: 158, y: 196, k: 1.5 } as const;

export function photoSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PHOTO.w}" height="${PHOTO.h}" viewBox="0 0 ${PHOTO.w} ${PHOTO.h}">
<rect width="1600" height="1200" fill="#D8A877"/>
<path d="M0 210c300-40 620 30 1600-30M0 1010c420 40 900-40 1600 20M0 620c200-20 400 20 700 0s600-20 900 10" fill="none" stroke="#C9955F" stroke-width="10" opacity=".55"/>
<path d="M1360-40c40 90 130 130 260 120v-140z" fill="#4E8A61"/><path d="M1360-40c90 20 170 60 260 120" fill="none" stroke="#2F6B4F" stroke-width="8"/>
<g transform="translate(${PHOTO.x} ${PHOTO.y}) scale(${PHOTO.k})">
<rect x="6" y="12" width="856" height="540" rx="34" fill="#7A4E2A" opacity=".35"/>${cardArt()}</g></svg>`;
}

/** 斜斜鋪在卡片上的示範文字 */
function heroStamp(): string {
  const t = "僅供 王房東 租屋簽約使用 2026/12/23";
  const rows = [-3, -2, -1, 0, 1, 2, 3, 4];
  return `<g ${F} transform="translate(428 270) rotate(-24)" font-size="35" font-weight="700" fill="#C8201C" fill-opacity=".62" stroke="#fff" stroke-opacity=".5" stroke-width="5" paint-order="stroke">${rows
    .map((r) => [-1, 0, 1].map((c) => `<text x="${(c + (r % 2 ? 0.5 : 0)) * 700}" y="${r * 104}" text-anchor="middle">${t}</text>`).join(""))
    .join("")}</g>`;
}

/** 貓掌握著黑色麥克筆，筆尖在 0,0。手臂從右下角伸進來 */
function paw(): string {
  return `<g>
<path d="M0 0l30-46 34 22-34 46-26 6z" fill="#fff" stroke="#111" stroke-width="5" stroke-linejoin="round"/><path d="M0 0l9-14 12 8-9 13-10 3z" fill="#111"/>
<path d="M28-50l40 26L176-190l-40-26z" fill="#1B1B1B"/><path d="M52-88l40 26 14-22-40-26z" fill="#FFD66B"/>
<filter id="iw-paw-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#3B241B" flood-opacity=".38"/></filter>
<g filter="url(#iw-paw-shadow)">
<path d="M150 4L330 184" stroke="#F7EEDD" stroke-width="92" stroke-linecap="round"/>
<image href="${CAT_PAW}" width="206" height="252" transform="translate(108 -44) rotate(135) scale(.56) translate(-103 -126)"/>
</g>
</g>`;
}

const bar = (f: { x: number; y: number; w: number; h: number }) => `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="4" fill="#000"/>`;

/** 開頭的示範：證件上鋪了用途、兩格塗黑，貓掌正在塗最後一段 */
export function heroSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -10 900 580" width="100%" role="img" aria-label="示範：一張假證件上斜斜鋪滿「僅供 王房東 租屋簽約使用 2026/12/23」，證號和住址已經塗黑">
<rect x="4" y="14" width="856" height="540" rx="34" fill="#12305F" opacity=".45"/>
${cardArt()}<clipPath id="iw-hero"><rect width="856" height="540" rx="34"/></clipPath>
<g clip-path="url(#iw-hero)">${heroStamp()}${bar(FIELDS.number)}
<path d="M412 377H780M412 425H650" stroke="#000" stroke-width="48" stroke-linecap="round" fill="none"/></g>
<g transform="translate(654 428)">${paw()}</g></svg>`;
}
