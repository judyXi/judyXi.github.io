// 判斷邏輯。容量一律用整數（微瓦時）算，不會因為四捨五入讓超標的過關。
// 綠燈的條件很窄：外殼印著 Wh、沒超過 100、外殼完好、數量夠、目的地和航空公司都直接讀到官方原文。
import { AIRLINES, CHECKED, DESTS, MAX_PER_PERSON, SOURCES, TOOL_URL, type Airline, type SourceId } from "./rules";

export type Shell = "good" | "worn" | "bad";
export type When = "before" | "after" | "both";

export type Answers = {
  mode: "wh" | "mah";
  wh: string;
  mah: string;
  volt: string;
  /** 外殼上只找得到 5V、9V 這種輸出電壓 */
  noVolt: boolean;
  shell: Shell | null;
  dest: string | null;
  /** 航空公司代號；"other" 是不在清單上或還沒訂 */
  airline: string | null;
  when: When | null;
  ccc: "yes" | "no" | null;
  inland: "yes" | "no" | null;
  people: number;
  units: number;
};

export const EMPTY: Answers = {
  mode: "wh", wh: "", mah: "", volt: "", noVolt: false, shell: null, dest: null, airline: null,
  when: null, ccc: null, inland: null, people: 1, units: 1,
};

// ── 讀數字 ────────────────────────────────────────────

export type Field =
  | { state: "empty" }
  /** note：看得懂，但很容易抄錯，請他再看一眼 */
  | { state: "ok"; milli: number; note?: string }
  | { state: "bad"; msg: string; fix?: { label: string; patch: Partial<Answers> } };

const UNITS: Record<"wh" | "mah" | "volt", RegExp> = {
  wh: /(?:wh|瓦時|瓦特小時|瓦小時)$/i,
  mah: /(?:mah|毫安時|毫安培小時|毫安)$/i,
  volt: /(?:v|伏特|伏)$/i,
};

/** "20,000" → 20000；"3,7"、"1.2.3"、文字、表情符號 → null。回傳乘以 1000 的整數 */
function toMilli(s: string): number | null {
  const plain = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replaceAll(",", "") : s;
  const m = /^(\d{1,7})(?:\.(\d{0,3})0*)?$/.exec(plain);
  return m ? Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0")) : null;
}

const clean = (raw: string) => raw.normalize("NFKC").replace(/[\s\u200b-\u200d\ufe0f]/g, "");

// 充電頭和行動電源常見的瓦數。W 印得又大又清楚，最容易被當成 Wh 抄進來
const WATTS = [18, 20, 22.5, 25, 27, 30, 33, 35, 40, 45, 50, 55, 60, 65, 66, 67, 68, 80, 87, 90, 100, 120, 130, 140].map((w) => w * 1000);

export function readWh(raw: string): Field {
  const s = clean(raw);
  if (!s) return { state: "empty" };
  // 整行抄下來的（20000mAh 3.7V 74Wh），把 Wh 前面的數字挑出來
  const all = [...s.matchAll(/(\d[\d,]*(?:\.\d+)?)(?:wh|瓦時|瓦特小時|瓦小時)/gi)];
  if (all.length === 1 && all[0][0].length < s.length && toMilli(all[0][1]) !== null) {
    return { state: "bad", msg: "只要 Wh 前面的數字。", fix: { label: `改成 ${all[0][1]}`, patch: { wh: all[0][1] } } };
  }
  if (UNITS.mah.test(s)) {
    const n = s.replace(UNITS.mah, "");
    const msg = "這是 mAh，要再配電壓才算得出 Wh。";
    return toMilli(n) === null ? { state: "bad", msg } : { state: "bad", msg, fix: { label: "改用 mAh 查", patch: { mode: "mah", mah: n, wh: "" } } };
  }
  if (/^[\d.,]+(?:w|瓦)$/i.test(s)) return { state: "bad", msg: "W 是充電速度，不是容量。要找的是 Wh，後面多一個 h；找不到就改選「只有 mAh」。" };
  const milli = toMilli(s.replace(UNITS.wh, ""));
  if (milli === null) return { state: "bad", msg: "這格只要數字，例如 74 或 99.9。" };
  if (milli >= 1000_000 && !UNITS.wh.test(s)) {
    const n = String(milli / 1000);
    return { state: "bad", msg: `${n} 比較像 mAh，不是 Wh。`, fix: { label: `改成 ${n} mAh`, patch: { mode: "mah", mah: n, wh: "" } } };
  }
  if (milli <= 5000) return { state: "bad", msg: "太小了。要填 Wh 前面的數字；3.7、5 後面接的是 V。" };
  if (WATTS.includes(milli) && !UNITS.wh.test(s)) return { state: "ok", milli, note: `再看一眼：是 ${milli / 1000} Wh，不是 ${milli / 1000} W 吧？只寫 W 的是充電速度。` };
  return { state: "ok", milli };
}

export function readMah(raw: string): Field {
  const s = clean(raw);
  if (!s) return { state: "empty" };
  const ah = /^([\d.]+)ah$/i.exec(s);
  const milli = ah ? toMilli(ah[1]) : toMilli(s.replace(UNITS.mah, ""));
  if (milli === null) return { state: "bad", msg: "這格只要數字，例如 20000。" };
  const mah = ah ? milli : milli / 1000;
  if (!Number.isInteger(mah)) return { state: "bad", msg: "mAh 是整數，沒有小數點。再看一次外殼。" };
  if (mah < 1000) {
    const fix = mah > 0 && mah <= 300 ? { label: `外殼寫 ${mah} Ah，換成 ${mah * 1000}`, patch: { mah: String(mah * 1000) } } : undefined;
    return { state: "bad", msg: "太小了，mAh 通常是四到五位數。單位會不會是 Ah？", fix };
  }
  if (mah > 300_000) return { state: "bad", msg: "太大了，看看是不是多打了 0。" };
  return { state: "ok", milli: mah * 1000 };
}

const USB = [5000, 9000, 12000, 15000, 20000, 28000];
// 電池組湊得出這些數字，但外殼上更常是輸出值。分不出來就不算
const MAYBE_OUT = [16000, 18000, 19000, 36000];
// 單顆電芯的標稱電壓；串聯的行動電源會是它們的倍數（例如 7.4、14.8）
const CELL = [3200, 3600, 3630, 3650, 3700, 3750, 3800, 3820, 3850, 3870, 3890];

export function readVolt(raw: string): Field {
  const s = clean(raw);
  if (!s) return { state: "empty" };
  if (/^\d,\d+v?$/i.test(s)) return { state: "bad", msg: "小數點打成逗號了，例如 3.7。" };
  const milli = toMilli(s.replace(UNITS.volt, ""));
  if (milli === null) return { state: "bad", msg: "這格只要數字，例如 3.7。" };
  if (USB.includes(milli) || (milli > 4500 && milli < 6000)) {
    return { state: "bad", msg: `${milli / 1000} V 是輸出給手機的電壓，不能拿來算。找跟電池容量印在一起、多半 3 點多的那個。` };
  }
  if (MAYBE_OUT.includes(milli)) {
    return { state: "bad", msg: `${milli / 1000} V 很可能是輸出的電壓。要填跟電池容量印在一起的那個；分不出來就勾「找不到」。` };
  }
  if (milli >= 4200 && milli <= 4500) return { state: "bad", msg: `${milli / 1000} V 是充飽時的電壓。要找標稱的，多半是 3.6 到 3.9。` };
  if (milli >= 3000 && milli < 3200) return { state: "bad", msg: "小數點後面也要抄，例如 3.7。" };
  if (milli >= 3200 && milli <= 4100) return { state: "ok", milli };
  for (let n = 2; n <= 10; n++) if (CELL.some((c) => Math.abs(c * n - milli) <= 10)) return { state: "ok", milli };
  return { state: "bad", msg: "這不像電池的電壓。一般是 3.6、3.7、3.85 V，再看一次外殼。" };
}

// ── 容量 ──────────────────────────────────────────────

const LIMIT = 100_000_000;
const MAX = 160_000_000;

/** 微瓦時：mAh × mV 剛好是整數，沒有小數誤差 */
export function capacity(a: Answers): number | null {
  if (a.mode === "wh") {
    const w = readWh(a.wh);
    return w.state === "ok" ? w.milli * 1000 : null;
  }
  const c = readMah(a.mah);
  const v = readVolt(a.volt);
  return !a.noVolt && c.state === "ok" && v.state === "ok" ? (c.milli / 1000) * v.milli : null;
}

/** 顯示用。平常留一位小數；四捨五入會碰到或跨過 100、160 時，把真正的數字整個寫出來 */
export function formatWh(u: number): string {
  const exact = (n: number) => (n / 1e6).toFixed(6).replace(/\.?0+$/, "");
  const r = Math.round(u / 1e5) * 1e5;
  const hides = [LIMIT, MAX].some((l) => r <= l !== u <= l || (r === l && u !== l));
  return exact(hides ? u : r);
}

/** 外殼上還缺哪一格。「只有 mAh」要填兩格，填好一格時講明缺的是另一格；at 是那一格排第幾個 */
export function numberGap(a: Answers): { name: string; more: string; at: number } {
  if (a.mode === "wh") return { name: "外殼上的數字", more: "", at: 0 };
  const mah = readMah(a.mah).state === "ok";
  const volt = a.noVolt || readVolt(a.volt).state === "ok";
  if (mah && !volt) return { name: "外殼上的電壓", more: "（多半是 3.6 到 3.9 V 那個）", at: 1 };
  if (volt && !mah) return { name: "外殼上的容量", more: "（mAh 前面的數字）", at: 0 };
  return { name: "外殼上的容量和電壓", more: "", at: 0 };
}

// ── 結論 ──────────────────────────────────────────────

export type Level = "wait" | "can" | "ask" | "no";
export type Reason = { tone: "ok" | "warn" | "stop"; text: string; src: SourceId[] };
export type Step = "number" | "shell" | "dest" | "airline" | "when" | "ccc" | "inland";
export type Result = {
  level: Level;
  title: string;
  lead: string;
  reasons: Reason[];
  missing: Step[];
  /** 貼給航空公司客服的話，只有「先問」才有 */
  question?: string;
  /** 元旦起 IATA 禁止、這家卻還沒公告：在問到之前先當作不能帶 */
  hold?: boolean;
};

const TITLE: Record<Level, string> = { wait: "還差一點", can: "可以帶", ask: "先問航空公司", no: "不能帶" };

const airlineOf = (id: string | null): Airline | undefined => AIRLINES.find((x) => x.id === id);

/** 官網擋掉自動讀取，沒直接讀到原文的來源 */
export const unread = (id: SourceId): boolean => "via" in SOURCES[id];

/** 元旦前後答案不一樣的時候，才需要問哪天飛。現在就不收超過 100 Wh 的那幾家，哪天飛都一樣 */
export function needsWhen(a: Answers): boolean {
  const u = capacity(a);
  if (u === null || u <= LIMIT || u > MAX || !a.airline) return false;
  const air = airlineOf(a.airline);
  return !air || air.now !== "no" || air.later !== "no";
}

export function check(a: Answers): Result {
  const u = capacity(a);
  const wh = u === null ? "" : formatWh(u);
  const dest = DESTS.find((d) => d.id === a.dest);
  const air = airlineOf(a.airline);
  const mahOk = readMah(a.mah).state === "ok";
  const noVolt = a.mode === "mah" && a.noVolt && mahOk;

  const stop: Reason[] = [];
  const warn: Reason[] = [];
  const ok: Reason[] = [];
  const missing: Step[] = [];
  const newYear = a.when === "after" || a.when === "both";
  let hold = false;

  // 外殼狀況
  if (a.shell === "bad") {
    stop.push({ tone: "stop", text: "鼓起、破損、漏液、被召回過的，都不要帶去機場。", src: ["kia", "itRecall"] });
  } else if (a.shell === "worn") {
    stop.push({ tone: "stop", text: "看不清楚或沒印，就沒辦法證明容量。高雄機場公告寫明：標示模糊的不要帶。", src: ["kia"] });
    if (["br", "b7", "it", "cx"].includes(a.airline ?? "")) {
      stop.push({ tone: "stop", text: air!.noWh!.text.split("。")[0] + "。", src: [air!.noWh!.src] });
    }
  }

  // 容量
  if (u !== null && u > MAX) {
    stop.push({ tone: "stop", text: `${wh} Wh，超過 160 Wh。隨身和託運都不行，跟哪天飛、搭哪家沒關係。`, src: ["caaWh"] });
  } else if (u !== null && u > LIMIT) {
    const mid = `${wh} Wh，超過 100 Wh`;
    const who = air?.name ?? "航空公司";
    const own: SourceId[] = air ? [air.src] : [];
    if (air?.now === "no" && air.later === "no") {
      stop.push({ tone: "stop", text: `${mid}。${who}寫明：行動電源上限是 100 Wh。`, src: own });
    } else if (air?.later === "no" && newYear) {
      stop.push({
        tone: "stop",
        text: a.when === "both"
          ? `${mid}。${who}今年（到 12/31）還收 160 Wh 以內，但 2027/1/1 起只收 100 Wh 以內，回程就帶不回來。`
          : `${mid}。${who} 2027/1/1 起只收 100 Wh 以內。`,
        src: [...own, "iata"],
      });
    } else if (newYear) {
      hold = true;
      warn.push({
        tone: "warn",
        text: `${mid}。2027/1/1 起，IATA 新版規則禁止帶，也不能再向航空公司申請。${a.when === "both" ? "去程就算拿到同意，回程也可能帶不回來。" : ""}除非${who}回覆可以，不然別帶。`,
        src: ["iata"],
      });
      if (air) warn.push({ tone: "warn", text: air.later === "unclear" ? `${who}官網沒有把 100 到 160 Wh 的行動電源寫清楚。` : `${who}官網到查證日還寫 100 到 160 Wh 可以申請，沒寫元旦後怎麼辦。`, src: own });
    } else {
      warn.push({ tone: "warn", text: `${mid}。100 到 160 Wh 要航空公司同意才能帶。`, src: ["caaWh"] });
      if (air?.later === "no") warn.push({ tone: "warn", text: `${who}公告：2027/1/1 起只收 100 Wh 以內，照日本時間算。台灣 12/31 晚上 11 點後登機，日本已經是元旦。`, src: own });
      else {
        if (air?.now === "unclear") warn.push({ tone: "warn", text: `${who}官網沒有把 100 到 160 Wh 的行動電源寫清楚。`, src: own });
        warn.push({ tone: "warn", text: "沒拿到同意就別帶。改到明年飛的話要重查：2027/1/1 起，IATA 新版規則禁止超過 100 Wh。", src: [...own, "iata"] });
      }
    }
  } else if (u !== null) {
    ok.push({ tone: "ok", text: `${wh} Wh，沒超過 100 Wh。元旦前後都一樣。`, src: ["caaWh", "iata"] });
  }

  // 標示
  if (a.mode === "mah" && (u !== null || noVolt)) {
    if (air?.noWh?.rule === "refuse") {
      stop.push({ tone: "stop", text: `外殼沒印 Wh。${air.noWh.text}`, src: [air.noWh.src] });
    } else if (noVolt && air?.noWh?.rule === "confirm") {
      stop.push({ tone: "stop", text: `沒有電池電壓，算不出 Wh。${air.noWh.text}`, src: [air.noWh.src] });
    } else if (noVolt && a.dest === "cn") {
      stop.push({ tone: "stop", text: "大陸現行規定：沒標 Wh、也沒辦法用外殼上的數字算出來的，嚴禁攜帶。", src: ["caac2014"] });
    } else if (noVolt) {
      warn.push({ tone: "warn", text: "只有輸出電壓，算不出容量，不能用猜的。找包裝盒、說明書或原廠網頁上的 Wh，再拿去問。", src: [] });
      if (air?.noWh) warn.push({ tone: "warn", text: air.noWh.text, src: [air.noWh.src] });
    } else if (u! <= MAX) {
      warn.push({
        tone: "warn",
        text: "外殼沒印 Wh。用 mAh 算得出來，可是現場認不認，要先問航空公司。",
        src: ["kia"],
      });
      if (air?.noWh) warn.push({ tone: "warn", text: air.noWh.text, src: [air.noWh.src] });
      if (a.dest === "cn") warn.push({ tone: "warn", text: "大陸現行規定可以用電壓和容量算；徵求意見中的草案改成沒標 Wh 就禁帶，生效日還沒公布。", src: ["caac2014", "caacDraft"] });
    }
  } else if (a.mode === "wh" && u !== null && a.shell === "good") {
    ok.push({ tone: "ok", text: "外殼印著 Wh，字清楚、沒外傷。", src: ["kia"] });
  }

  // 數量
  const max = a.people * MAX_PER_PERSON;
  const over = a.units - max;
  if (over > 0) {
    stop.push({ tone: "stop", text: `${a.people} 個人最多帶 ${max} 個，${a.people > 1 ? "你們" : "你"}有 ${a.units} 個，要留 ${over} 個在家。`, src: ["caa"] });
  } else if (a.units > 1) {
    ok.push({
      tone: "ok",
      text: a.people > 1 ? `${a.people} 個人帶 ${a.units} 個可以，分開放，每人身上最多 2 個。` : "一個人帶 2 個，剛好到上限。",
      src: ["caa"],
    });
  }

  // 目的地
  if (a.dest === "other") {
    warn.push({ tone: "warn", text: "這個國家的官方規定我沒有查到，回程能不能帶，請直接問航空公司。", src: [] });
  } else if (dest) {
    ok.push({ tone: "ok", text: dest.rule, src: dest.src });
    if (dest.src.some(unread)) {
      warn.push({ tone: "warn", text: `${dest.name}民航局的網站擋掉自動讀取，這條我沒直接讀到官方原文。出發前再問一次航空公司。`, src: dest.src.filter(unread) });
    }
  }
  if (a.dest === "cn") {
    if (a.ccc === "no" && a.inland === "yes") {
      stop.push({ tone: "stop", text: "搭大陸境內航班，沒有 3C 標誌、或標誌不清楚的，2025/6/28 起就不能帶。", src: ["caac2025"] });
    } else if (a.ccc === "no" && a.inland === "no") {
      // 草案的施行日寫「2026 年 x 月 x 日」，年底前飛的也可能碰上，不能因為現行沒要求就放行
      warn.push({
        tone: "warn",
        text: "現行規定只有大陸境內航班要 3C。但草案要擴大到從大陸起飛的國際線，施行日寫「2026 年 x 月 x 日」，隨時可能公布。回程帶不帶得回來，出發前先問。",
        src: ["caac2025", "caacDraft"],
      });
    } else if (a.ccc === "yes") {
      ok.push({ tone: "ok", text: "3C 標誌清楚。大陸買的，明年可能還要符合新國標，日期還沒公布，飛之前再查一次。", src: ["caac2025", "caacDraft"] });
    }
  }

  // 航空公司
  if (a.airline === "other") {
    warn.push({ tone: "warn", text: "你搭的這家不在我查過的清單裡。航空公司可以訂得比國家更嚴，先問再打包。", src: [] });
  } else if (air?.exact100 && u === LIMIT) {
    warn.push({ tone: "warn", text: air.exact100.text, src: [air.exact100.src] });
  } else if (air && u !== null && u <= LIMIT) {
    ok.push({ tone: "ok", text: `${air.name}：100 Wh 以內可以帶，每人最多 2 個。`, src: [air.src] });
  }
  if (air && unread(air.src)) {
    warn.push({ tone: "warn", text: `${air.name}的官網擋掉自動讀取，這家我沒直接讀到官方原文。出發前再問一次。`, src: [air.src] });
  }

  // 還缺什麼
  if (u === null && !noVolt) missing.push("number");
  if (!a.shell) missing.push("shell");
  if (!a.dest) missing.push("dest");
  if (a.dest === "cn" && !a.ccc) missing.push("ccc");
  if (a.dest === "cn" && a.ccc === "no" && !a.inland) missing.push("inland");
  if (!a.airline) missing.push("airline");
  if (needsWhen(a) && !a.when) missing.push("when");

  const done = (level: Level, lead: string, reasons: Reason[], title = TITLE[level]): Result => ({ level, title, lead, reasons, missing });

  if (stop.length) {
    const onlyCount = over > 0 && stop.length === 1;
    return done("no", stop[0].text, [...stop, ...warn], onlyCount ? "不能全帶" : undefined);
  }
  if (missing.length) {
    const lead = u === null ? "" : u <= LIMIT ? `${wh} Wh，容量過關。` : `${wh} Wh，超過 100 了，要看航空公司。`;
    return done("wait", lead, [...warn, ...ok]);
  }
  if (warn.length) return { ...done("ask", warn[0].text, [...warn, ...ok], hold ? "先當作不能帶" : undefined), question: question(a, wh, hold), hold };
  return done("can", `${wh} Wh，外殼標示清楚。放隨身行李，別託運。`, ok);
}

function place(a: Answers): string {
  if (a.dest === "tw") return "台灣國內線";
  const d = DESTS.find((x) => x.id === a.dest);
  return d ? `從台灣飛${d.name}` : "從台灣出國";
}

function question(a: Answers, wh: string, hold: boolean): string {
  const label =
    a.mode === "wh" ? `外殼印的是 ${wh} Wh`
    : a.noVolt ? `外殼印 ${clean(a.mah).replace(UNITS.mah, "")} mAh，沒印 Wh，也找不到電池電壓`
    : `外殼印 ${clean(a.mah).replace(UNITS.mah, "")} mAh、${clean(a.volt).replace(UNITS.volt, "")} V，換算是 ${wh} Wh，但沒有直接印 Wh`;
  // 沒有 3C 是要問的重點，漏掉的話客服只看 Wh 就會回「可以」
  const ccc = a.dest === "cn" && a.ccc === "no" ? "，沒有清楚的 3C 標誌" : "";
  const count = a.units > 1 ? `，總共 ${a.units} 個，${a.people} 個人帶` : "";
  return `您好，我要搭貴公司班機${place(a)}，登機日是＿月＿日。我的行動電源${label}${ccc}${count}。${hold ? "貴公司 2027/1/1 起還收超過 100 Wh 的行動電源嗎？" : ""}請問去程和回程都可以放隨身行李帶上飛機嗎？需要先申請的話，要怎麼辦理？謝謝。`;
}

/** 傳給旅伴的文字 */
export function shareText(a: Answers, r: Result): string {
  const u = capacity(a);
  const name = u === null ? "這顆行動電源" : `${formatWh(u)} Wh 的行動電源`;
  const air = airlineOf(a.airline)?.name;
  const d = DESTS.find((x) => x.id === a.dest)?.name;
  const trip = [d, air].filter(Boolean).join("・");
  const tail = r.level === "no" || r.hold ? r.lead : "放隨身行李、不能託運，機上不能充電，每人最多 2 個。";
  return `${name}${trip ? `（${trip}）` : ""}：${r.title}。${tail}（規定查到 ${CHECKED.replaceAll("-", "/")}）\n${TOOL_URL}`;
}
