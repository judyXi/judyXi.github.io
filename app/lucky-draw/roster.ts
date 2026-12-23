// 把主持人貼上的名單和獎項讀成資料。純函式，不碰瀏覽器。
// 檢查：node --test scripts/lucky-draw/logic.test.mjs

export const MAX_PEOPLE = 3000;
export const MAX_SEATS = 999;

/** 看不見的字拿掉、全形空白變半形、連續空白併成一個。表情符號用的連接字元要留著 */
export function tidy(s: string): string {
  return s
    .replace(/[\u200B\u200C\u2060\uFEFF\u00AD\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[\u00A0\u2000-\u200A\u3000]/g, " ")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "")
    .replace(/ {2,}/g, " ")
    .trim();
}
/** 比對是不是同一個字串：全形半形、大小寫、中文字之間的空格都不算差別 */
export function sameKey(s: string): string {
  return tidy(s).normalize("NFKC").toLowerCase().replace(/([^\x00-\x7F]) (?=[^\x00-\x7F])/g, "$1");
}

// ── 不該上投影的東西 ───────────────────────────────────
// 手機 0912-345-678、+886 912 345 678，市話 (02)2345-6789
const PHONE = /(?:\+?886[-\s]?\(?0?\)?|0)9\d{2}[-\s]?\d{3}[-\s]?\d{3}|\(?(?:\+?886[-\s]?|0)[2-8]\d?\)?[-\s]?\d{3,4}[-\s]?\d{3,4}/;
const TWID = /[A-Z][1289A-D]\d{8}/i;
const MAIL = /[^\s@,，、]+@[^\s@,，、]+\.[A-Za-z]{2,}/;
const BIRTH = /(?:19|20)?\d{2}[/.-]\d{1,2}[/.-]\d{1,2}/;
const PRIVATE_ALL = [TWID, MAIL, PHONE, BIRTH];
const PRIVATE_HEAD = /電話|手機|身分證|身份證|生日|出生|信箱|e-?mail|地址|住址|帳號|帳戶|薪/i;
const whole = (re: RegExp) => new RegExp(`^(?:${re.source})$`, re.flags);
const PRIVATE_CELL = [...PRIVATE_ALL.map(whole), /^\d{10,16}$/];
const isPrivate = (s: string) => PRIVATE_CELL.some((re) => re.test(s));

/** 名字那一格裡夾著電話、信箱、身分證字號，拆出來，不留在名字上 */
function pullPrivate(cell: string): { name: string; hidden: string } {
  for (const re of PRIVATE_ALL) {
    const m = re.exec(cell);
    if (!m) continue;
    const name = tidy(cell.replace(m[0], " ").replace(/[（(\[【]\s*[）)\]】]/g, " ")).replace(/[\s:：,，/|｜-]+$/, "");
    if (name) return { name, hidden: m[0] };
  }
  return { name: cell, hidden: "" };
}
const lastThree = (s: string) => s.replace(/@.*$/, "").replace(/[^0-9A-Za-z]/g, "").slice(-3);

// ── 名單 ───────────────────────────────────────────────
export type Entry = {
  name: string;
  /** 台上加在名字旁邊的小字，同名時一定分得出來。沒有就是空字串 */
  tag: string;
  /** 貼上的第幾列（從 1 開始） */
  line: number;
  /** 認不認得出是同一個人，用整列比。名字以外的資料只留算過的代碼，不把電話、信箱存進紀錄 */
  key: string;
  /** 可以拿來分辨同名的資料：部門、桌次，都沒有才是電話末三碼 */
  hint: string;
};
/** 把一串字變成短代碼，一樣的字一定得到一樣的代碼 */
function code(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
export type Column = { index: number; label: string; sample: string; hidden: boolean };
/** line 是貼上的第幾列，給人看；at 是讀出來的第幾筆，一列寫了好幾個人時才分得開 */
export type Group = { name: string; rows: { line: number; at: number; tag: string }[] };
export type Roster = {
  people: Entry[];
  columns: Column[];
  nameCol: number;
  /** 完全一樣的列，併成一位 */
  merged: Group[];
  /** 名字一樣、其他資料不一樣：當成不同人 */
  sameName: Group[];
  blank: number;
  header: boolean;
  /** 最上面幾列是標題，沒有算進名單 */
  headRows: number;
  numbered: boolean;
  /** 看起來不像名字的列 */
  odd: { line: number; at: number; text: string }[];
  /** 有電話、信箱這類資料，已經擋下來不上台 */
  hidden: boolean;
  tooMany: number;
};
export type RosterChoice = { nameCol?: number | null; tagCol?: number | null };

const NUMBERED = /^\s*[（(]?[0-9０-９]{1,4}\s*[)）.、．:：]\s*(?=\S)/;
/** 接龍最後面常常留一個空的「12.」 */
const EMPTY_NUMBER = /^\s*[（(]?[0-9０-９]{1,4}\s*[)）.、．:：]\s*$/;
/** 「1 王小明」：號碼後面只有空白 */
const SPACED = /^\s*([0-9０-９]{1,4})[ \u3000]+(?=\S)/;
const BULLET = /^\s*[-*•·●○◎▪◆✅☑✔]\uFE0F?\s+(?=\S)/u;
const NAME_HEAD = /^(.{0,6}(姓名|名字)|名單|員工|同仁|人員|參加者|參加人員|出席者|name|full ?name|your ?name)$/i;
/** 「您的姓名（必填）」「姓名*」也是標題 */
const isNameHead = (c: string) => NAME_HEAD.test(c.replace(/[（(【[].*$/, "").replace(/[*＊:：\s]+$/, ""));
const NOT_NAME = /名單|報名|截止|日期|時間|地點|合計|總計|總共|共計|尾牙|春酒|請填|備註|姓名|名字|https?:|^(部門|單位|職稱|桌次|電話|手機|編號)$/i;

const splitCsv = (line: string) => {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) quoted = true;
    else if (c === "," || c === "，") {
      out.push(cell);
      cell = "";
    } else cell += c;
  }
  out.push(cell);
  return out;
};

type Raw = { line: number; cells: string[] };
/** 欄位用 Tab 隔、用逗號隔，還是一般的一行一個名字；packed 是有哪一行寫了不只一個人 */
type Shape = "tab" | "comma" | "list" | "packed";
const clean = (cell: string) => tidy(cell).replace(/^"([^"]*)"$/, "$1").trim();
const half = (n: string) => Number(n.normalize("NFKC"));

function toRows(text: string): { rows: Raw[]; blank: number; numbered: boolean; shape: Shape } {
  const lines = text.replace(/\r\n?|\u2028|\u2029/g, "\n").split("\n");
  // 結尾的換行不算空行
  while (lines.length > 1 && !tidy(lines[lines.length - 1].replace(/\t/g, " "))) lines.pop();
  let full = lines.map((raw, i) => ({ raw, line: i + 1 })).filter((l) => tidy(l.raw.replace(/\t/g, " ")));
  if (!full.length) return { rows: [], blank: 0, numbered: false, shape: "list" };

  const marked = full.filter((l) => NUMBERED.test(l.raw)).length;
  const empty = full.filter((l) => EMPTY_NUMBER.test(l.raw)).length;
  const dotted = marked + empty >= 1 && marked + empty >= full.length * 0.6;
  // 有編號、後面沒寫名字的，當成空行
  if (dotted) full = full.filter((l) => !EMPTY_NUMBER.test(l.raw));
  const blank = full.length ? lines.length - full.length : 0;
  if (!full.length) return { rows: [], blank: 0, numbered: false, shape: "list" };
  // 沒有點、只隔空白的號碼，要一路照順序往上數才當編號，免得把「3 桌 王小明」的 3 吃掉
  const order = full.map((l) => SPACED.exec(l.raw)).map((m) => (m ? half(m[1]) : NaN));
  const spaced = !dotted && full.length >= 3 && order.every((n, i) => (i ? n === order[i - 1] + 1 : n >= 0));
  const numbered = (dotted && marked > 0) || spaced;
  const strip = (s: string) => (dotted ? s.replace(NUMBERED, "") : spaced ? s.replace(SPACED, "") : s).replace(BULLET, "");

  if (full.some((l) => l.raw.includes("\t"))) {
    return { rows: full.map((l) => ({ line: l.line, cells: strip(l.raw).split("\t").map(clean) })), blank, numbered, shape: "tab" };
  }
  const commas = full.map((l) => splitCsv(l.raw).length);
  const usual = commas.slice().sort((a, b) => a - b)[Math.floor(commas.length / 2)];
  // 好幾列、每列逗號數一樣多：是表格。不然逗號和頓號就是在隔人名
  if (full.length > 1 && usual > 1 && commas.filter((n) => n === usual).length >= full.length * 0.8) {
    return { rows: full.map((l) => ({ line: l.line, cells: splitCsv(strip(l.raw)).map(tidy) })), blank, numbered, shape: "comma" };
  }
  const rows = full.flatMap((l) => {
    let names = strip(l.raw).split(/[、,，;；]/).map(clean).filter(Boolean);
    // 整份只有一行，三個以上的中文名字用空白隔開
    const words = full.length === 1 && names.length === 1 ? names[0].split(" ") : [];
    if (words.length >= 3 && words.every((x) => /^[\u3400-\u9FFF]{2,4}$/.test(x))) names = words;
    return names.map((name) => ({ line: l.line, cells: [name] }));
  });
  return { rows, blank, numbered, shape: rows.length === full.length ? "list" : "packed" };
}

/** 哪一欄最像名字：重複少、長度像、不是數字 */
function guessNameCol(rows: Raw[], width: number, hidden: boolean[]): number {
  let best = 0;
  let top = -1;
  for (let c = 0; c < width; c++) {
    if (hidden[c]) continue;
    const cells = rows.map((r) => r.cells[c] ?? "").filter(Boolean);
    if (cells.length < rows.length * 0.5) continue;
    const filled = cells.length / rows.length;
    const like = cells.filter((s) => /^[\u3400-\u9FFF\uF900-\uFAFF·．・\u{20000}-\u{3FFFF}]{2,6}$/u.test(s) || /^[A-Za-z][A-Za-z .'-]{1,40}$/.test(s)).length / rows.length;
    const digits = cells.filter((s) => /\d/.test(s)).length / cells.length;
    const unique = new Set(cells.map(sameKey)).size / rows.length;
    const score = filled * 2 + like * 2 + unique * 1.5 - digits * 2 + (width - c) * 0.05;
    if (score > top) {
      top = score;
      best = c;
    }
  }
  return best;
}

export function parseRoster(text: string, choice: RosterChoice = {}): Roster {
  const { rows: all, blank, numbered, shape } = toRows(text);
  const empty: Roster = { people: [], columns: [], nameCol: 0, merged: [], sameName: [], blank, header: false, headRows: 0, numbered, odd: [], hidden: false, tooMany: 0 };
  if (!all.length) return empty;

  // 標題列通常是第一列，也常常先有一列「2026 尾牙名單」。前面那幾列要確定不是人，才一起略過
  const filled = (r: Raw) => r.cells.filter(Boolean).length;
  const at = all.slice(0, 5).findIndex((r) => r.cells.some(isNameHead));
  const header = at >= 0 && all.length > at + 1 && all.slice(0, at).every((r) => filled(r) === 1 && (NOT_NAME.test(r.cells.join("")) || (filled(all[at]) > 1 && !/^[\u3400-\u9FFF]{2,4}$/.test(r.cells.join("")))));
  const headCol = header ? all[at].cells.findIndex(isNameHead) : -1;
  const headRows = header ? at + 1 : 0;
  const labels = header ? all[at].cells : [];
  let rows = all.map((r, i) => ({ ...r, at: i })).slice(headRows);
  const tooMany = Math.max(0, rows.length - MAX_PEOPLE);
  rows = rows.slice(0, MAX_PEOPLE);

  const width = Math.max(...rows.map((r) => r.cells.length));
  const hiddenCol = Array.from({ length: width }, (_, c) => {
    const cells = rows.map((r) => r.cells[c] ?? "").filter(Boolean);
    return PRIVATE_HEAD.test(labels[c] ?? "") || (cells.length > 0 && cells.filter(isPrivate).length >= cells.length * 0.5);
  });
  const okCol = (c: number | null | undefined): c is number => typeof c === "number" && c >= 0 && c < width;
  const nameCol = okCol(choice.nameCol) && !hiddenCol[choice.nameCol] ? choice.nameCol : header ? headCol : width > 1 ? guessNameCol(rows, width, hiddenCol) : 0;
  const tagCol = okCol(choice.tagCol) && choice.tagCol !== nameCol && !hiddenCol[choice.tagCol] ? choice.tagCol : null;
  const columns = Array.from({ length: width }, (_, c) => ({
    index: c,
    label: labels[c] || `第 ${c + 1} 欄`,
    sample: rows.map((r) => r.cells[c]).find(Boolean) ?? "",
    hidden: hiddenCol[c],
  })).filter((c) => c.sample);

  // 一列一個人；整列一樣才算重複
  type Seen = Entry & { at: number; cells: string[]; secret: string; copies: { line: number; at: number }[] };
  const seen = new Map<string, Seen>();
  const nameless: Roster["odd"] = [];
  let sawHidden = hiddenCol.some(Boolean);
  for (const r of rows) {
    const { name, hidden } = pullPrivate(r.cells[nameCol] ?? "");
    if (!name) {
      nameless.push({ line: r.line, at: r.at, text: `（名字那格是空的）${r.cells.filter((_, c) => !hiddenCol[c]).filter(Boolean).join(" ")}` });
      continue;
    }
    if (hidden) sawHidden = true;
    const rest = [hidden, ...r.cells.filter((_, c) => c !== nameCol)].map(sameKey).join("\u0001").replace(/\u0001+$/, "");
    const key = rest ? `${sameKey(name)}#${code(rest)}` : sameKey(name);
    const open = r.cells.find((x, c) => c !== nameCol && !hiddenCol[c] && x && !isPrivate(x)) ?? "";
    const closed = hidden || (r.cells.find((x, c) => c !== nameCol && x) ?? "");
    const hint = open || (closed ? `末三碼 ${lastThree(closed)}` : "");
    const old = seen.get(key);
    if (old) {
      old.copies.push({ line: r.line, at: r.at });
      continue;
    }
    seen.set(key, { name, tag: "", line: r.line, at: r.at, key, hint, cells: r.cells, secret: hidden, copies: [{ line: r.line, at: r.at }] });
  }
  const list = [...seen.values()];

  // 名字一樣的，找一欄能把他們分開的資料放在名字旁邊
  const byName = new Map<string, Seen[]>();
  for (const p of list) {
    if (tagCol !== null) p.tag = p.cells[tagCol] ?? "";
    const k = sameKey(p.name);
    byName.set(k, [...(byName.get(k) ?? []), p]);
  }
  const distinct = (values: string[]) => values.every(Boolean) && new Set(values.map(sameKey)).size === values.length;
  // 只有一位那格是空的，也分得出來：空的那位用第幾列
  const nearly = (values: string[]) => values.filter(Boolean).length === values.length - 1 && new Set(values.map(sameKey)).size === values.length;
  const nth = (p: Seen) => (shape === "packed" ? `名單第 ${p.at + 1} 位` : `名單第 ${p.line} 列`);
  for (const group of byName.values()) {
    if (group.length < 2 || distinct(group.map((p) => p.tag))) continue;
    const join = (p: Seen, extra: string) => (p.tag && sameKey(p.tag) !== sameKey(extra) ? `${p.tag}・${extra}` : extra);
    const open = columns.find((c) => !c.hidden && c.index !== nameCol && distinct(group.map((p) => p.cells[c.index] ?? "")));
    if (open) {
      group.forEach((p) => (p.tag = join(p, p.cells[open.index])));
      continue;
    }
    // 只有電話這類資料分得開：台上只露末三碼
    const secret = [...columns.filter((c) => c.hidden).map((c) => (p: Seen) => p.cells[c.index] ?? ""), (p: Seen) => p.secret].find((get) => distinct(group.map((p) => lastThree(get(p)))));
    const part = secret ? undefined : columns.find((c) => !c.hidden && c.index !== nameCol && nearly(group.map((p) => p.cells[c.index] ?? "")));
    // 空著的那位如果別的欄有寫東西（主持人剛補上的），就用那個
    const extra = (p: Seen) => columns.reduce((v, c) => (c.hidden || c.index === nameCol ? v : p.cells[c.index] || v), "");
    const tags = group.map((p) => (secret ? `末三碼 ${lastThree(secret(p))}` : (part && (p.cells[part.index] || extra(p))) || nth(p)));
    const good = distinct(tags);
    group.forEach((p, i) => (p.tag = join(p, good ? tags[i] : nth(p))));
  }

  const look = (p: Seen) => ({ line: p.line, at: p.at, tag: p.tag });
  return {
    people: list.map(({ name, tag, line, key, hint }) => ({ name, tag, line, key, hint })),
    columns,
    nameCol,
    merged: list.filter((p) => p.copies.length > 1).map((p) => ({ name: p.name, rows: p.copies.map((c) => ({ ...c, tag: p.tag })) })),
    sameName: [...byName.values()].filter((g) => g.length > 1).map((g) => ({ name: g[0].name, rows: g.map(look) })),
    blank,
    header,
    headRows,
    numbered,
    odd: [...nameless, ...list.filter((p) => NOT_NAME.test(p.name) || [...p.name].length > 24).map((p) => ({ line: p.line, at: p.at, text: p.name }))],
    hidden: sawHidden,
    tooMany,
  };
}

/** 要改名單裡的某一筆時，先整理成一筆一行。本來就是一筆一行的，原本的字一個都不動 */
function toLines(text: string, addColumn: boolean): { lines: string[]; of: (at: number) => number } {
  const { rows, shape } = toRows(text);
  // 一行寫了好幾個人，或是逗號表格要多加一欄：整份改成一筆一行、用 Tab 隔開，貼上來的內容都還在
  if (shape === "packed" || (shape === "comma" && addColumn)) return { lines: rows.map((r) => r.cells.join("\t")), of: (at) => at };
  return { lines: text.replace(/\r\n?|\u2028|\u2029/g, "\n").split("\n"), of: (at) => rows[at].line - 1 };
}
/** 主持人說「是不同人」：在重複的那幾筆後面補上第幾位，之後就能各自改成部門或桌次 */
export function splitCopies(text: string, at: number[]): string {
  const { lines, of } = toLines(text, true);
  at.forEach((n, i) => (lines[of(n)] = `${lines[of(n)].replace(/\s+$/, "")}\t第 ${i + 1} 位`));
  return lines.join("\n");
}
/** 改掉某一筆的分辨文字。old 是現在台上的那個註記：是最後一欄就換掉，不是的話多加一欄，不蓋掉名字和電話 */
export function setLineTag(text: string, at: number, tag: string, old: string): string {
  const { lines, of } = toLines(text, true);
  const cells = lines[of(at)].split("\t");
  const mark = tag.replace(/[\t\n]/g, " ");
  const last = tidy(cells[cells.length - 1]);
  if (cells.length > 1 && last && (old === last || old.endsWith(`・${last}`))) cells[cells.length - 1] = mark;
  else {
    const width = Math.max(...lines.map((l) => l.split("\t").length));
    while (cells.length < width) cells.push("");
    // 最後一欄整欄空著就直接用，不然再加一欄
    if (width > 1 && !tidy(cells[width - 1])) cells[width - 1] = mark;
    else cells.push(mark);
  }
  lines[of(at)] = cells.join("\t");
  return lines.join("\n");
}
/** 拿掉某幾筆。一行寫了好幾個人的，只拿掉那幾個 */
export function dropRows(text: string, at: number[]): string {
  const { lines, of } = toLines(text, false);
  const gone = new Set(at.map(of));
  return lines.filter((_, i) => !gone.has(i)).join("\n");
}

// ── 獎項 ───────────────────────────────────────────────
/** maybe：後面寫了「2 台」這種，可能是名額、也可能是獎品內容。先算一位，請主持人確認 */
export type PrizeEntry = { name: string; seats: number; line: number; maybe?: number };

const HAN: Record<string, number> = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 「三」「十二」「二十」「一百二十」變成數字 */
function toNumber(s: string): number {
  if (/^\d+$/.test(s)) return Number(s);
  let sum = 0;
  let digit = 0;
  for (const c of s) {
    if (c === "十" || c === "百") {
      sum += (digit || 1) * (c === "十" ? 10 : 100);
      digit = 0;
    } else digit = HAN[c] ?? 0;
  }
  return sum + digit;
}
// 「×3」「x3」「*3」「3 名」「三位」「3 份」才當成名額。「2 張」「500 元」是獎品的內容，不動它
const TIMES = /(?:^|[\s\u3000-\u9FFF）)])[（(]?\s*(?:[×✕＊*]\s*|[xXｘＸ](?=\d))(\d{1,4})\s*(?:名|位|份|個|台|組|張|支|人)?\s*[）)]?$/;
const PLACES = /[（(]?\s*(?:共|取|抽)?\s*(\d{1,4}|[一二兩三四五六七八九十百]{1,5})\s*(?:名|位|份|人)\s*[）)]?$/;
/** 「禮券 x 5」「禮券 1000*5」：x 前後都空白，或前面是三位數以上的金額 */
const LOOSE_TIMES = /^(.*(?:\s[xｘ]\s|\d{3}\s*[xｘ×✕＊*])\s*)(\d{1,2})$/;
/** 名額寫在中間：「三獎 5 名 禮券 1000 元」「三獎*5 禮券」 */
const MIDDLE = /(^|[\s獎])[（(]?(?:(?:共|取|抽)?\s*(\d{1,3}|[一二兩三四五六七八九十百]{1,5})\s*[名位]|[×✕＊*xXｘＸ]\s*(\d{1,3}))[）)]?(?=[\s:：,，、])/;
const GOODS = /(?:\s[XＸ]\s+(\d{1,2})|(\d{1,3})\s*(?:台|個|組|張|支|盒|瓶|件|包|顆|隻|箱))$/;
const COUNT_CELL = /^(?:[x×*]\s*)?(\d{1,4})\s*(?:名|位|份|個|台|組|張|支|人)?$/i;
const PRIZE_HEAD = /^(獎項|獎品|獎項名稱|獎品名稱|品名|名稱|項目|prize)$/i;
const COUNT_HEAD = /數量|名額|人數|份數|count|qty/i;

const clampSeats = (n: number) => Math.min(MAX_SEATS, Math.max(1, Math.round(n) || 1));

function readSeats(s: string): { name: string; seats: number; maybe?: number } {
  for (const re of [TIMES, PLACES]) {
    const m = re.exec(s);
    // 「第三名」是名次，不是三位
    if (!m || /第\s*$/.test(s.slice(0, m.index))) continue;
    // TIMES 前面會多吃一個字（空白或中文），要還回去
    const at = re === TIMES && !/[\s（(×✕＊*xXｘＸ]/.test(m[0][0]) ? m.index + 1 : m.index;
    const name = tidy(s.slice(0, at)).replace(/[\s,，:：-]+$/, "");
    if (name) return { name, seats: clampSeats(toNumber(m[1])) };
  }
  const loose = LOOSE_TIMES.exec(s);
  if (loose) return { name: tidy(loose[1].replace(/\s*[xｘ×✕＊*]\s*$/, "")), seats: clampSeats(Number(loose[2])) };
  const mid = MIDDLE.exec(s);
  if (mid) {
    const name = tidy(`${s.slice(0, mid.index)}${mid[1]} ${s.slice(mid.index + mid[0].length).replace(/^[\s:：,，、]+/, "")}`);
    if (name) return { name, seats: clampSeats(toNumber(mid[2] ?? mid[3])) };
  }
  const g = GOODS.exec(s);
  const goods = Number(g?.[1] ?? g?.[2] ?? 1);
  return goods > 1 ? { name: s, seats: 1, maybe: goods } : { name: s, seats: 1 };
}

export function parsePrizes(text: string): PrizeEntry[] {
  const lines = text.replace(/\r\n?|\u2028|\u2029/g, "\n").split("\n").map((raw, i) => ({ raw, line: i + 1 })).filter((l) => tidy(l.raw.replace(/\t/g, " ")));
  if (!lines.length) return [];
  const numbered = lines.filter((l) => NUMBERED.test(l.raw)).length >= lines.length * 0.6;
  const rows = lines.map((l) => ({ line: l.line, cells: (numbered ? l.raw.replace(NUMBERED, "") : l.raw).replace(BULLET, "").split("\t").map(tidy) }));
  const header = rows.length > 1 && rows[0].cells.some((c) => PRIZE_HEAD.test(c));
  const countCol = header ? rows[0].cells.findIndex((c) => COUNT_HEAD.test(c)) : -1;
  return (header ? rows.slice(1) : rows).flatMap(({ line, cells }) => {
    if (cells.filter(Boolean).length > 1) {
      let at = countCol;
      if (at < 0) for (let i = cells.length - 1; i > 0 && at < 0; i--) if (COUNT_CELL.test(cells[i])) at = i;
      const m = at >= 0 ? COUNT_CELL.exec(cells[at] ?? "") : null;
      const name = tidy(cells.filter((_, i) => i !== at || !m).filter(Boolean).join(" "));
      if (m && name) return [{ name, seats: clampSeats(Number(m[1])), line }];
      return name ? [{ ...readSeats(name), line }] : [];
    }
    const one = cells.find(Boolean) ?? "";
    // 「頭獎機票,1」這種用逗號隔開數量的；「3,600 元」的逗號不能拆
    const m = /^(.*\D)[,，]\s*(\d{1,2})\s*(?:名|位|份|個)?$/.exec(one);
    if (m && tidy(m[1])) return [{ name: tidy(m[1]), seats: clampSeats(Number(m[2])), line }];
    return [{ ...readSeats(one), line }];
  });
}

/** 「頭獎 雙人機票」拆成「頭獎」和「雙人機票」，台上才好分兩行 */
export function splitPrize(name: string): { rank: string; item: string } {
  const m = /^((?:特|頭|首|貳|參|肆|伍|第?[一二三四五六七八九十]{1,3}|普|安慰|幸運|加碼|參加|驚喜|人氣|最大|總經理|董事長|老闆|執行長|主管|廠商)(?:加碼)?獎|老闆加碼|董事長加碼|總經理加碼|加碼)[\s:：・\-－—]*(.*)$/.exec(name);
  return m && m[2] ? { rank: m[1], item: m[2] } : { rank: "", item: name };
}
/** 順序倒過來：貼的是頭獎在前，但想從小獎開始抽 */
export function flipLines(text: string): string {
  return text.replace(/\r\n?/g, "\n").split("\n").filter((l) => tidy(l)).reverse().join("\n");
}
