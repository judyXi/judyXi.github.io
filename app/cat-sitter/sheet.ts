// 貓保母交接單的內容與規則。這個檔案不碰畫面、不連網，測試在 scripts/cat-sitter.test.mjs。
import { COAT_IDS, type CoatId } from "./cats";
import { WARN_IDS, type WarnKind } from "./warns";

export const TITLE = "貓保母交接單";
export const PAGE_URL = "https://judyxi.github.io/cat-sitter";
export const STORAGE_KEY = "cat-sitter:v1";

export type Meal = { id: string; time: string; food: string; amount: string };
export type Warn = { id: string; kind: WarnKind; text: string; tip: string };
/** 照片裁切：中心點用 0–1 表示，zoom 1 是剛好塞滿方框 */
export type Crop = { x: number; y: number; zoom: number };
export type Contact = { name: string; phone: string };
export type Cat = {
  /** 每隻貓自己的編號。名字可以一樣，編號不會，照片和成品都認這個 */
  id: string;
  name: string;
  photoId: string | null;
  crop: Crop;
  /** 沒放照片時用哪一張插圖 */
  coat: CoatId;
  look: string;
  meals: Meal[];
  warns: Warn[];
  hide: string;
  care: string;
};
/** 全家共用，只填一次，每隻貓的單子上都會有 */
export type Home = {
  from: string;
  to: string;
  water: string;
  litter: string;
  stuff: string;
  me: Contact;
  backup: Contact;
  vet: Contact;
  call: string;
};
export type Sheet = { cats: Cat[]; home: Home };

/** 每格最多幾個字。上限是照 A4 一頁印得下、手機圖看得清楚定的 */
export const MAX = {
  name: 16, look: 60, food: 40, amount: 30, warn: 36, tip: 36, hide: 100, care: 200,
  water: 100, litter: 100, stuff: 150, call: 100, contact: 20, phone: 30,
} as const;
export const MAX_CATS = 10;
export const MAX_MEALS = 6;
export const MAX_WARNS = 3;
/** 印在 A4 上打勾的格子，最多排這麼多天 */
export const MAX_DAYS = 14;

export function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

export const newMeal = (from?: Meal): Meal => ({ id: newId(), time: "", food: from?.food ?? "", amount: from?.amount ?? "" });
export const FULL_CROP: Crop = { x: 0.5, y: 0.5, zoom: 1 };

export function newCat(others: readonly Cat[] = []): Cat {
  const used = new Set(others.map((c) => c.coat));
  return {
    id: newId(), name: "", photoId: null, crop: FULL_CROP,
    coat: COAT_IDS.find((c) => !used.has(c)) ?? COAT_IDS[others.length % COAT_IDS.length],
    look: "", meals: [newMeal()], warns: [], hide: "", care: "",
  };
}

const noContact = (): Contact => ({ name: "", phone: "" });
export const newHome = (): Home => ({ from: "", to: "", water: "", litter: "", stuff: "", me: noContact(), backup: noContact(), vet: noContact(), call: "" });
export const newSheet = (): Sheet => ({ cats: [newCat()], home: newHome() });

// ─── 讀回上次存的 ───────────────────────────────────────
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** 存的東西壞掉、缺欄位、版本不同，都要讀得出一份能用的，不能整頁打不開 */
export function parseSheet(text: string | null): Sheet | null {
  if (!text) return null;
  let raw: Raw;
  try {
    raw = obj(JSON.parse(text));
  } catch {
    return null;
  }
  if (!Array.isArray(raw.cats) || raw.cats.length === 0) return null;
  const seen = new Set<string>();
  const id = (v: unknown) => {
    const s = typeof v === "string" && v && !seen.has(v) ? v : newId();
    seen.add(s);
    return s;
  };
  const cats = raw.cats.slice(0, MAX_CATS).map((v, i): Cat => {
    const c = obj(v);
    const crop = obj(c.crop);
    const meals = (Array.isArray(c.meals) ? c.meals : []).slice(0, MAX_MEALS).map((m): Meal => {
      const r = obj(m);
      const time = str(r.time, 5);
      return { id: id(r.id), time: TIME.test(time) ? time : "", food: str(r.food, MAX.food), amount: str(r.amount, MAX.amount) };
    });
    const warns = (Array.isArray(c.warns) ? c.warns : []).slice(0, MAX_WARNS).map((w): Warn => {
      const r = obj(w);
      const kind = r.kind as WarnKind;
      return { id: id(r.id), kind: WARN_IDS.includes(kind) ? kind : "own", text: str(r.text, MAX.warn), tip: str(r.tip, MAX.tip) };
    });
    return {
      id: id(c.id),
      name: str(c.name, MAX.name),
      photoId: typeof c.photoId === "string" && c.photoId ? c.photoId : null,
      crop: { x: num(crop.x, 0, 1, 0.5), y: num(crop.y, 0, 1, 0.5), zoom: num(crop.zoom, 1, 4, 1) },
      coat: COAT_IDS.includes(c.coat as CoatId) ? (c.coat as CoatId) : COAT_IDS[i % COAT_IDS.length],
      look: str(c.look, MAX.look),
      meals: meals.length ? meals : [newMeal()],
      warns,
      hide: str(c.hide, MAX.hide),
      care: str(c.care, MAX.care),
    };
  });
  const h = obj(raw.home);
  const contact = (v: unknown): Contact => ({ name: str(obj(v).name, MAX.contact), phone: str(obj(v).phone, MAX.phone) });
  const day = (v: unknown) => (typeof v === "string" && DAY.test(v) ? v : "");
  return {
    cats,
    home: {
      from: day(h.from), to: day(h.to),
      water: str(h.water, MAX.water), litter: str(h.litter, MAX.litter), stuff: str(h.stuff, MAX.stuff),
      me: contact(h.me), backup: contact(h.backup), vet: contact(h.vet), call: str(h.call, MAX.call),
    },
  };
}

// ─── 整理成要印的字 ─────────────────────────────────────
/** 照飼主打的字印，只收掉看不見的東西：頭尾空白、看不到的控制字元、連續好幾行空行 */
export function tidy(text: string): string {
  // 字數上限偶爾會把一個表情符號切成一半，剩下的半個印不出來，拿掉
  return Array.from(text)
    .filter((c) => c.length > 1 || c < "\ud800" || c > "\udfff")
    .join("")
    // 從 Word 之類的地方貼上，換行可能是這幾種看不見的字。直接拿掉的話，「1」換行「2 天一次」會黏成「12 天一次」
    .replace(/\r\n?|[\u000b\u000c\u0085\u2028\u2029]/g, "\n")
    .replace(/[\t\u00a0]/g, " ")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[ \u3000]+$/gm, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}
/** 只有一行的格子，貼上時夾帶的換行當成空格 */
export const oneLine = (text: string) => tidy(text).replace(/\s*\n\s*/g, " ");

export const catName = (c: Pick<Cat, "name">) => oneLine(c.name);

/** 「早上 7:30」。長輩看得懂，也不用想 19:30 是幾點 */
export function sayTime(time: string): { part: string; clock: string } | null {
  if (!TIME.test(time)) return null;
  const [h, m] = time.split(":").map(Number);
  const part = h < 5 ? "半夜" : h < 11 ? "早上" : h < 13 ? "中午" : h < 18 ? "下午" : "晚上";
  return { part, clock: `${h > 12 ? h - 12 : h === 0 ? 12 : h}:${String(m).padStart(2, "0")}` };
}

/** 空的餐不印；照時間排，沒寫時間的放最後，同時間照填的順序 */
export function mealsOf(c: Pick<Cat, "meals">): Meal[] {
  return c.meals
    .map((m) => ({ ...m, food: oneLine(m.food), amount: oneLine(m.amount) }))
    .filter((m) => m.time || m.food || m.amount)
    .map((m, i) => ({ m, i, at: m.time || "99" }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.i - b.i))
    .map((x) => x.m);
}

export function warnsOf(c: Pick<Cat, "warns">): Warn[] {
  return c.warns.map((w) => ({ ...w, text: oneLine(w.text), tip: oneLine(w.tip) })).filter((w) => w.text || w.tip);
}

const WEEK = "日一二三四五六";
/** 用月日直接算，不經過時區，免得差一天 */
function dayOf(s: string): Date | null {
  if (!DAY.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t : null;
}
const sayDay = (t: Date) => `${t.getUTCMonth() + 1}/${t.getUTCDate()}（${WEEK[t.getUTCDay()]}）`;

export function sayDates(h: Pick<Home, "from" | "to">): string {
  const [a, b] = [dayOf(h.from), dayOf(h.to)];
  if (a && b) return a.getTime() === b.getTime() ? sayDay(a) : `${sayDay(a)}到 ${sayDay(b)}`;
  if (a) return `${sayDay(a)}開始`;
  if (b) return `到 ${sayDay(b)}`;
  return "";
}
export const datesWrong = (h: Pick<Home, "from" | "to">) => {
  const [a, b] = [dayOf(h.from), dayOf(h.to)];
  return !!a && !!b && a > b;
};

/** 一共幾天。沒寫齊、寫反就是 0 */
export function daysOf(h: Pick<Home, "from" | "to">): number {
  const [a, b] = [dayOf(h.from), dayOf(h.to)];
  return a && b ? Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000) + 1) : 0;
}

/** 打勾表的日期。沒寫、寫反、太長，就給空格子自己填 */
export function tickDays(h: Pick<Home, "from" | "to">): string[] {
  const a = dayOf(h.from);
  const n = daysOf(h);
  if (!a || n < 1 || n > MAX_DAYS) return Array.from({ length: 7 }, () => "");
  return Array.from({ length: n }, (_, i) => {
    const t = new Date(a.getTime() + i * 86400000);
    return `${t.getUTCMonth() + 1}/${t.getUTCDate()}`;
  });
}

/** 一樣名字的貓：這是第幾隻、總共幾隻。沒有同名就回 null */
export function twin(cats: readonly Cat[], id: string): { no: number; of: number } | null {
  const me = cats.find((c) => c.id === id);
  const name = me && catName(me);
  if (!name) return null;
  const same = cats.filter((c) => catName(c) === name);
  return same.length > 1 ? { no: same.findIndex((c) => c.id === id) + 1, of: same.length } : null;
}

export type Person = { role: string; name: string; phone: string };
export const sayWho = (p: Person) => (p.name ? `${p.role}：${p.name}` : p.role);
export function peopleOf(h: Home): Person[] {
  const rows: [string, Contact][] = [["飼主", h.me], ["飼主沒接就找", h.backup], ["動物醫院", h.vet]];
  return rows.map(([role, c]) => ({ role, name: oneLine(c.name), phone: oneLine(c.phone) })).filter((p) => p.name || p.phone);
}

/** 單張交接單會印的全部內容。畫圖只吃這個，跟畫面上正在改的東西分開 */
export type CardData = {
  id: string;
  name: string;
  photoId: string | null;
  crop: Crop;
  coat: CoatId;
  look: string;
  twin: { no: number; of: number } | null;
  no: number;
  of: number;
  dates: string;
  days: string[];
  meals: Meal[];
  warns: Warn[];
  hide: string;
  care: string;
  water: string;
  litter: string;
  stuff: string;
  people: Person[];
  call: string;
};
export function cardOf(sheet: Sheet, id: string): CardData | null {
  const i = sheet.cats.findIndex((c) => c.id === id);
  if (i < 0) return null;
  const c = sheet.cats[i];
  const h = sheet.home;
  return {
    id: c.id, name: catName(c), photoId: c.photoId, crop: c.crop, coat: c.coat, look: tidy(c.look),
    twin: twin(sheet.cats, id), no: i + 1, of: sheet.cats.length,
    dates: datesWrong(h) ? "" : sayDates(h), days: tickDays(h),
    meals: mealsOf(c), warns: warnsOf(c), hide: tidy(c.hide), care: tidy(c.care),
    water: tidy(h.water), litter: tidy(h.litter), stuff: tidy(h.stuff), people: peopleOf(h), call: tidy(h.call),
  };
}

/** 曬個性用的圖只拿得到這幾樣。電話、交接內容從這裡就斷開，畫圖的程式碰不到 */
export type BragData = { id: string; name: string; photoId: string | null; crop: Crop; coat: CoatId; warns: Warn[] };
export function bragOf(c: Cat): BragData {
  return { id: c.id, name: catName(c), photoId: c.photoId, crop: c.crop, coat: c.coat, warns: warnsOf(c) };
}

// ─── 不該寫上去的東西 ───────────────────────────────────
/** 全形、圈圈數字、表情符號數字（0️⃣）都換成一般的字，才比得出來 */
const plain = (s: string) => s.normalize("NFKC").replace(/[\ufe0e\ufe0f\u20e3\u200b-\u200d\u2060]/g, "");
const digits = (s: string) => plain(s).replace(/\D/g, "");
const HAN: Record<string, string> = Object.fromEntries(["零〇○", "一壹", "二貳", "三", "四肆", "五伍", "六", "七柒", "八捌", "九玖"].flatMap((g, n) => [...g].map((c) => [c, String(n)])));
/** 國字寫的號碼換成數字：「零九一二」→「0912」 */
const spoken = (t: string) => t.replace(/[零〇○一壹二貳三四肆五伍六七柒八捌九玖]/g, (c) => HAN[c]);

/** 2027/2/4、2027年2月4日這種是日期，不是電話 */
const DATE = /(^|\D)(?:19|20)\d\d\s*[-/.年]\s*\d{1,2}\s*[-/.月]\s*\d{1,2}\s*日?(?!\d)/g;
/** 100000 這種是在數數，不是號碼 */
const ROUND = /^[1-9]\d?0{4,}$/;

/** 看起來像電話、信箱、LINE ID。全形數字、國字、中間插符號、只寫後六碼也抓 */
export function hasContact(text: string, home?: Home): boolean {
  const t = plain(text).replace(DATE, "$1 ");
  const runs = (s: string, min: number) => [...s.matchAll(/\d(?:[\s\-–—.()_·・,、/|*~]*\d)*/g)].map((m) => m[0]).filter((r) => digits(r).length >= min && !ROUND.test(r));
  if (runs(t, 7).length || runs(spoken(t), 8).length) return true;
  if ((t.match(/\d{6,}/g) ?? []).some((r) => !ROUND.test(r))) return true;
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t)) return true;
  if (/line\s*(?:id)?\s*[:是]\s*@?[a-z0-9._-]{3,}/i.test(t)) return true;
  if (/(?:^|[^a-z])(?:line|賴)\s*(?:id)?[\s:是]*@?[a-z0-9][a-z0-9._-]{3,}/i.test(t)) return true;
  if (!home) return false;
  // 填在聯絡欄的東西（例如 LINE ID），整串或一段出現在個性警告裡
  return [home.me, home.backup, home.vet].some(({ phone }) => {
    const p = plain(oneLine(phone)).toLowerCase();
    if (p.length < 4) return false;
    const d = digits(p);
    if (t.toLowerCase().includes(p) || (d.length >= 6 && digits(t).includes(d))) return true;
    return [...runs(t, 5), ...runs(spoken(t), 6)].some((r) => d.includes(digits(r)));
  });
}

const N = "[0-9零〇一二三四五六七八九十百]+";
/** 看起來像住址：路名接著號碼、幾號幾樓、幾巷幾弄、幾棟幾樓 */
const ADDRESS = new RegExp([
  `(?:路|街|大道)\\s*(?:${N}\\s*段\\s*)?(?:${N}\\s*巷\\s*)?(?:${N}\\s*弄\\s*)?${N}\\s*(?:之\\s*${N}\\s*)?號`,
  `(?:路|街|大道)\\s*(?:${N}\\s*段\\s*)?${N}\\s*巷`,
  `${N}\\s*巷\\s*(?:${N}\\s*弄\\s*)?${N}\\s*號`,
  `${N}\\s*號\\s*(?:之\\s*${N}\\s*)?${N}\\s*(?:樓|f(?![a-z]))`,
  `[a-z0-9一二三四五六七八九十]\\s*棟\\s*${N}\\s*(?:樓|f(?![a-z]))`,
].join("|"), "i");
export const hasAddress = (text: string) => ADDRESS.test(plain(text));

const DOOR = /大門|樓下門|樓下的門|社區門|鐵門|鐵捲門|電鈴|門鈴|對講機|感應|按鍵|開門|四位數|六位數|就開了/;
/** 後面接這些字的是數量，不是號碼 */
const UNIT = "(?!\\d|-\\d|\\s*(?:年|次|元|塊|克|公|g|ml|毫|cc|步|隻|根|種|天|秒|分|小時|個|度|%))";
const CODE = new RegExp(`(?:^|[^\\d-])\\d{4,8}${UNIT}`, "i");
const SPOT = "(?:地墊|踏墊|腳墊|信箱|花盆|盆栽|電表|水表|瓦斯|消防|滅火器|門口|門外|門框|鞋櫃|管理室|警衛|石頭|樓梯)";
const KEY = new RegExp(`鑰匙?[^，。！？\\n]{0,6}(?:放|藏|壓|掛|塞|留|在)[^，。！？\\n]{0,10}${SPOT}|${SPOT}[^，。！？\\n]{0,5}(?:有|放|藏)[^，。！？\\n]{0,4}鑰`);

/** 看起來寫了怎麼開門：密碼加數字、大門要按幾號、1234#、鑰匙藏在哪 */
export function hasLockCode(text: string): boolean {
  const t = plain(text);
  if (/密碼|門鎖|電子鎖|密碼鎖|門禁|保險箱|保全|解鎖|開鎖|(?:^|[^a-z])pin(?:[^a-z]|$)/i.test(t) && /\d(?:[\s\-.*#]*\d){2,}/.test(spoken(t))) return true;
  // 1234# 是門口按的，6789#123 是分機
  return (DOOR.test(t) && CODE.test(t.replace(DATE, "$1 "))) || /(?:^|[^\d#])\d{3,8}\s*(?:#(?!\s*\d)|井)/.test(t) || KEY.test(t);
}

export type Spot = { cat: string | null; field: string; label: string };
/** 整份單子裡，哪幾格看起來有門鎖密碼 */
export function lockCodeSpots(s: Sheet): Spot[] {
  const out: Spot[] = [];
  const see = (cat: string | null, field: string, label: string, ...texts: string[]) => {
    if (texts.some(hasLockCode)) out.push({ cat, field, label });
  };
  const h = s.home;
  see(null, "water", "水", h.water);
  see(null, "litter", "貓砂", h.litter);
  see(null, "stuff", "東西放哪", h.stuff);
  see(null, "call", "什麼事要馬上打", h.call);
  see(null, "me", "聯絡方式", ...[h.me, h.backup, h.vet].flatMap((c) => [c.name, c.phone]));
  for (const c of s.cats) {
    see(c.id, "name", "名字", c.name);
    see(c.id, "look", "怎麼認", c.look);
    see(c.id, "meals", "吃飯", ...c.meals.flatMap((m) => [m.food, m.amount]));
    see(c.id, "warns", "個性警告", ...c.warns.flatMap((w) => [w.text, w.tip]));
    see(c.id, "hide", "躲哪裡", c.hide);
    see(c.id, "care", "注意事項", c.care);
  }
  return out;
}

export type Leak = "contact" | "address" | "lock";
/** 曬個性之前要先拿掉的：名字或警告裡夾了聯絡方式、住址、怎麼開門 */
export function bragLeak(c: Cat, home: Home): Leak | null {
  const texts = [c.name, ...c.warns.flatMap((w) => [w.text, w.tip])];
  // 接起來再看一次：號碼、住址拆成兩條寫，圖上還是湊得回來
  const all = [...texts, texts.join(" ")];
  if (all.some((t) => hasContact(t, home))) return "contact";
  if (all.some(hasAddress)) return "address";
  return texts.some(hasLockCode) ? "lock" : null;
}
/** 要改的是名字還是警告，按「去改」才不會帶錯地方 */
export const leakInName = (c: Cat, home: Home) => hasContact(c.name, home) || hasAddress(c.name) || hasLockCode(c.name);

export type Todo = Spot & { must: boolean };
/** 今天，用這台裝置的日期 */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 還空著的、要再看一眼的。只提醒，不擋 */
export function todosOf(s: Sheet, now = today()): Todo[] {
  const out: Todo[] = [];
  /** 寫滿的格子，最後一句很可能沒寫完就停了。交代到一半比沒交代還危險 */
  const full = (cat: string | null, field: string, who: string, what: string, max: number, ...texts: string[]) => {
    if (texts.some((t) => t.length >= max)) out.push({ cat, field, label: `${who}「${what}」寫滿了，看最後一句有沒有斷掉`, must: true });
  };
  s.cats.forEach((c, i) => {
    const who = catName(c) || (s.cats.length > 1 ? `第 ${i + 1} 隻` : "這隻貓");
    const t = twin(s.cats, c.id);
    const say = t ? `${who}（第 ${t.no} 隻）` : who;
    const meals = mealsOf(c);
    if (!catName(c)) out.push({ cat: c.id, field: "name", label: `${say}還沒寫名字`, must: true });
    if (!meals.length) out.push({ cat: c.id, field: "meals", label: `${say}還沒寫吃什麼`, must: true });
    for (const [k, what] of [["time", "幾點"], ["food", "吃什麼"], ["amount", "份量"]] as const) {
      const n = meals.filter((m) => !m[k]).length;
      if (n) out.push({ cat: c.id, field: "meals", label: `${say}有${n > 1 ? ` ${n} ` : "一"}餐沒寫${what}`, must: true });
    }
    full(c.id, "care", `${say}的`, "這隻要注意的事", MAX.care, c.care);
    full(c.id, "meals", `${say}的`, "吃什麼", MAX.food, ...c.meals.map((m) => m.food));
    full(c.id, "meals", `${say}的`, "多少", MAX.amount, ...c.meals.map((m) => m.amount));
    full(c.id, "hide", `${say}的`, "平常躲在哪裡", MAX.hide, c.hide);
    full(c.id, "look", `${say}的`, "怎麼認出牠", MAX.look, c.look);
    if (!c.photoId) out.push({ cat: c.id, field: "photo", label: `${say}還沒放照片`, must: false });
    if (!warnsOf(c).length) out.push({ cat: c.id, field: "warns", label: `${say}的個性警告還空著`, must: false });
  });
  if (!oneLine(s.home.me.phone)) out.push({ cat: null, field: "me", label: "還沒寫怎麼聯絡你", must: true });
  if (datesWrong(s.home)) out.push({ cat: null, field: "from", label: "回家日期比出門早，先不印日期", must: true });
  else if ((s.home.to || s.home.from) && (s.home.to || s.home.from) < now) out.push({ cat: null, field: "from", label: "日期已經過了，是上次的嗎？", must: true });
  const h = s.home;
  for (const [k, what] of [["water", "水碗"], ["litter", "貓砂"], ["stuff", "東西放哪"], ["call", "什麼事要馬上打給你"]] as const) full(null, k, "", what, MAX[k], h[k]);
  return out;
}

/** 這隻貓什麼都沒寫，也沒放照片。只打了空白也算沒寫 */
const catEmpty = (c: Cat) => !c.photoId && !catName(c) && ![c.look, c.hide, c.care].some((t) => oneLine(t)) && !warnsOf(c).length && !mealsOf(c).length;

export type Empty = { title: string; body: string; button: string; /** 先填這隻 */ cat: string; /** 沒有一隻有寫 */ all: boolean; /** 連共用的也沒寫 */ nothing: boolean };

/** 成品頁：有貓整張空白，就不能說「好了」，要說哪一張還空著、先填哪裡。都有寫就回 null */
export function emptyOf(s: Sheet): Empty | null {
  const no = s.cats.flatMap((c, i) => (catEmpty(c) ? [i + 1] : []));
  if (!no.length) return null;
  const n = s.cats.length;
  const all = no.length === n;
  const nothing = all && JSON.stringify(s.home) === JSON.stringify(newHome());
  const cat = s.cats[no[0] - 1].id;
  if (!all) {
    return { title: `第 ${no.join("、")} 隻還是空的`, body: "先寫名字，再寫幾點餵、餵多少。不小心多加的，回去刪掉就好。", button: `去寫第 ${no[0]} 隻的名字`, cat, all, nothing };
  }
  const title = n > 1 ? `這 ${n} 隻都還是空的` : nothing ? "這張還是空的" : "貓的資料還是空的";
  return { title, body: "先寫貓的名字，再寫幾點餵、餵多少。", button: "去寫名字", cat, all, nothing };
}

/** 除了預設值以外都沒動過 */
export function isBlank(s: Sheet): boolean {
  const c = s.cats[0];
  return s.cats.length === 1 && !c.photoId && !c.name && !c.look && !c.hide && !c.care && !c.warns.length && !mealsOf(c).length
    && JSON.stringify(s.home) === JSON.stringify(newHome());
}

// ─── 檔名 ─────────────────────────────────────────────
/** 檔名只放貓的名字。超過一隻就在前面加順序，名字一樣、存兩張也不會互相蓋掉 */
export function fileName(c: Pick<CardData, "name" | "no" | "of">, what: string, ext: string): string {
  const safe = Array.from(c.name.replace(/[\\/:*?"<>|.\u0000-\u001f]/g, "")).slice(0, 12).join("").trim();
  return `${c.of > 1 ? `${c.no}-` : ""}${safe || "我家貓"}-${what}.${ext}`;
}
