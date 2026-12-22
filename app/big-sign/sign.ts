// 大字牌的資料：樣式、文字整理、網址編碼。純函式，不碰畫面，scripts/big-sign.test.mjs 會直接讀。

export const SIGN_TITLE = "手機變大字牌";
export const SIGN_PATH = "/big-sign";
export const SIGN_URL = `https://judyxi.github.io${SIGN_PATH}`;

export type StyleId = "y" | "w" | "k" | "r" | "b" | "p";
export type SignStyle = { id: StyleId; name: string; bg: string; fg: string };

/** 每一組的對比都超過 5:1，隔遠一點也分得出來 */
export const STYLES: SignStyle[] = [
  { id: "y", name: "黃底黑字", bg: "#FFD53D", fg: "#1B1B19" },
  { id: "w", name: "白底黑字", bg: "#FFFFFF", fg: "#1B1B19" },
  { id: "k", name: "黑底黃字", bg: "#141413", fg: "#FFE14D" },
  { id: "r", name: "紅底白字", bg: "#C4281C", fg: "#FFFFFF" },
  { id: "b", name: "藍底白字", bg: "#1D4FC4", fg: "#FFFFFF" },
  { id: "p", name: "粉底深紅字", bg: "#FFC7D3", fg: "#5E0F2C" },
];
export const styleOf = (id: string): SignStyle => STYLES.find((s) => s.id === id) ?? STYLES[0];

export type Sign = {
  text: string;
  /** 牌子下面那一行小字，給舉牌的人自己看，或補充說明 */
  note: string;
  style: StyleId;
};

/** 一張牌最多收這麼多字。再多就不是牌子了，會跟使用者說 */
export const MAX_CHARS = 800;
/** 連結最長到這裡。再長，有些聊天 App 會切斷 */
export const MAX_URL = 1000;

/** 小字最多這麼多字 */
export const MAX_NOTE = 200;
/** 不管算幾個字，原始長度最多到這裡。疊了幾萬個聲調符號的字也只算一個字，要另外擋 */
const MAX_RAW = 20_000;

// 會把後面的字倒過來排的隱形符號（可以把 exe.jpg 假裝成 gpj.exe）。阿拉伯文本來的方向不靠這些
const TURNERS = "\\u202A-\\u202E\\u2066-\\u2069";
const TURN = new RegExp(`[${TURNERS}]`, "g");

/** 換行統一、拿掉看不見的控制字元和頭尾空白、一個字最多疊 6 個符號；其他一個字都不動 */
export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n?|\u2028|\u2029/g, "\n")
    .replace(/\t/g, " ")
    .replace(TURN, "")
    .replace(/(\p{Mn}{6})\p{Mn}+/gu, "$1")
     
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F\uFEFF]/g, "")
    .replace(/[ \u3000]+$/gm, "")
    .replace(/^\n+|\n+$/g, "");
}

/** 只有空白或看不見的字，等於沒寫。有些「隱形字」是 LINE 上拿來傳空白訊息用的 */
export const isBlank = (text: string): boolean => !/[^\s\u2800\p{Default_Ignorable_Code_Point}]/u.test(cleanText(text));

/** 字數照人的算法：一個表情符號算一個字，換行不算 */
export function countChars(text: string): number {
  const t = text.replace(/\n/g, "");
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return [...new Intl.Segmenter("zh-TW", { granularity: "grapheme" }).segment(t)].length;
  }
  return Array.from(t).length;
}

/** 超過 max 個字就留前面的，回傳有沒有砍到。表情符號不會切成一半 */
export function limitText(text: string, max: number): [string, boolean] {
  const raw = text.length > MAX_RAW ? text.slice(0, MAX_RAW).replace(/[\uD800-\uDBFF]$/, "") : text;
  if (raw.length <= max || countChars(raw) <= max) return [raw, raw !== text];
  const parts = typeof Intl !== "undefined" && "Segmenter" in Intl ? Array.from(new Intl.Segmenter("zh-TW", { granularity: "grapheme" }).segment(raw), (s) => s.segment) : Array.from(raw);
  return [parts.slice(0, max).join(""), true];
}

/** 真正要放上牌子的字。小字只有隱形字就當作沒寫 */
export const tidy = (sign: Sign): Sign => ({ ...sign, text: cleanText(sign.text), note: isBlank(sign.note) ? "" : cleanText(sign.note) });

// ── 網址 ───────────────────────────────────────────────
// #1 + 樣式一個字母 + 文字（base64url）+ 三個檢查碼。
// 放在 # 後面，瀏覽器不會把這段送給網站；不用 %E9… 是因為聊天 App 常把 % 和 & 改壞，而且會長兩倍多。
// 結尾一定是英數字，貼到聊天室不會被漏掉最後一個字；有檢查碼，被切斷的連結看得出來。

const NOTE_MARK = "\u001F";
const LINK = /^#?1([a-z])([A-Za-z0-9_-]*)/;
/** 自己做的牌最長也不會超過這裡，再長就是亂塞的，不必花時間排 */
const MAX_CODE = 90_000;

function checkOf(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return (h % 46656).toString(36).padStart(3, "0");
}

export function encodeSign(sign: Sign): string {
  const { text, note } = tidy(sign);
  const bytes = new TextEncoder().encode(sign.style + text + (note ? NOTE_MARK + note : ""));
  let bin = "";
  for (const b of bytes.subarray(1)) bin += String.fromCharCode(b);
  const body = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `#1${sign.style}${body}${checkOf(bytes)}`;
}

export type Decoded = { state: "none" } | { state: "broken" } | { state: "ok"; sign: Sign };

export function decodeSign(hash: string): Decoded {
  const m = LINK.exec(hash);
  // 開頭是 #1 才當成牌子；#travel 這種頁內連結不管。只剩「#1」是被切到只剩開頭
  if (!m) return { state: /^#1(?![A-Za-z0-9])/.test(hash) ? "broken" : "none" };
  if (m[2].length > MAX_CODE) return { state: "broken" };
  try {
    const body = m[2].slice(0, -3).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length + 1);
    bytes[0] = m[1].charCodeAt(0);
    for (let i = 0; i < bin.length; i++) bytes[i + 1] = bin.charCodeAt(i);
    if (checkOf(bytes) !== m[2].slice(-3)) return { state: "broken" };
    const [text, note = ""] = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(1)).split(NOTE_MARK);
    if (isBlank(text)) return { state: "broken" };
    return { state: "ok", sign: tidy({ text, note, style: styleOf(m[1]).id }) };
  } catch {
    return { state: "broken" };
  }
}

export const linkFor = (sign: Sign, base = SIGN_URL): string => base + encodeSign(sign);

/** 連結放不下時，大約要再刪掉幾個字；放得下就是 0 */
export function overBy(sign: Sign, base = SIGN_URL): number {
  const over = linkFor(sign, base).length - MAX_URL;
  if (over <= 0) return 0;
  const text = cleanText(sign.text) + cleanText(sign.note);
  const perChar = (new TextEncoder().encode(text).length * 4) / 3 / Math.max(1, countChars(text));
  return Math.max(1, Math.ceil(over / perChar));
}

/** 牌子上看起來像個資的東西。只是提醒，不會擋 */
export function spotPrivate(text: string): string[] {
  const t = text.normalize("NFKC");
  const found: string[] = [];
  const digits = (t.match(/\d[\d\s().-]{6,}\d/g) ?? []).map((d) => d.replace(/\D/g, "").length);
  if (/(?:^|[^A-Za-z0-9])[A-Z][12]\d{8}(?!\d)/i.test(t)) found.push("身分證字號");
  else if (digits.some((n) => n >= 8)) found.push("電話或一長串號碼");
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t)) found.push("Email");
  if (/[路街巷弄道段][^\n]{0,10}?\d+\s*(之\s*\d+)?\s*號(?!出口|月台|線|車|門|櫃)/.test(t)) found.push("地址");
  return found;
}

/**
 * React 還沒載完前，先把牌子顯示出來的小程式，直接寫進 HTML（網路慢時差好幾秒）。
 * 解碼規則跟 decodeSign 一樣，測試會拿兩邊的結果比。大小先抓大概，React 接手後再算準。
 */
export const BOOT_SCRIPT = `(function(){try{
var m=/^#1([a-z])([A-Za-z0-9_-]*)/.exec(location.hash),el=document.getElementById("bs-boot");if(!m||!el||m[2].length>${MAX_CODE})return;
var s=atob(m[2].slice(0,-3).replace(/-/g,"+").replace(/_/g,"/")),all=m[1]+s,h=2166136261,i;
for(i=0;i<all.length;i++)h=Math.imul(h^all.charCodeAt(i),16777619)>>>0;
if(("00"+(h%46656).toString(36)).slice(-3)!==m[2].slice(-3))return;
var p=decodeURIComponent(escape(s)).replace(/[${TURNERS}]/g,"").split("\\u001f"),c=${JSON.stringify(Object.fromEntries(STYLES.map((s) => [s.id, [s.bg, s.fg]])))}[m[1]]||["${STYLES[0].bg}","${STYLES[0].fg}"];
if(!p[0].trim())return;
var w=innerWidth*.92,H=innerHeight*(p[1]?.72:.86),L=p[0].split("\\n"),z=Math.min(w,H),n,k,j,u;
for(;z>14;z*=.94){n=0;for(k=0;k<L.length;k++){u=0;for(j=0;j<L[k].length;j++)u+=L[k].charCodeAt(j)>11903?1:.62;n+=Math.max(1,Math.ceil(u/Math.floor(w/z||1)))}if(n*z*1.25<H)break}
el.children[0].textContent=p[0];el.children[1].textContent=p[1]||"";
el.style.background=c[0];el.style.color=c[1];el.children[0].style.fontSize=z+"px";el.className="bs-boot on";
u=el.children[0].offsetHeight+el.children[1].offsetHeight;if(u>innerHeight*.94)el.children[0].style.fontSize=z*innerHeight*.94/u+"px";
}catch(e){}})()`;
