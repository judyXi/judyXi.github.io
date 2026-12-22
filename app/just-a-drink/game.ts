// 「我只是想買個東西」：關卡順序、計次、價錢、收據內容。
// 這個檔案沒有畫面，只放純資料和純函式。收據上的每一個數字都從這裡算出來。
//
// 計次規則：玩家按到寫著「不用謝謝」的按鈕才算一次，同一題只記一次。
// 檢查：node --test scripts/just-a-drink.test.mjs

export const GAME_TITLE = "我只是想買個東西";
export const GAME_PATH = "/just-a-drink";
export const GAME_URL = `https://judyxi.github.io${GAME_PATH}`;
export const SHOP_NAME = "不存在商店";
export const SHOP_BRANCH = "隨口問問門市";

export type DrinkId = "tea" | "soy" | "lemon";
export const DRINKS: { id: DrinkId; name: string; price: number }[] = [
  { id: "tea", name: "冰麥茶", price: 25 },
  { id: "soy", name: "冰豆漿", price: 20 },
  { id: "lemon", name: "冰檸檬水", price: 35 },
];
export const drinkOf = (id: DrinkId) => DRINKS.find((d) => d.id === id)!;

/** 要錢的東西 */
export type ItemId = "second" | "warranty" | "umbrella" | "souvenir" | "tissue" | "bag";
/** 不用錢，但也不是來買這個的 */
export type PerkId = "member" | "card" | "app" | "straw" | "heat" | "taxid";
/** 每一題「不用謝謝」的代號。一題一個，所以不會重複算 */
export type NoId =
  | "member" | "points" | "second" | "warranty" | "umbrella" | "souvenir" | "almost"
  | "app" | "app-sure" | "bag" | "straw" | "heat" | "taxid" | "drink" | "last";

export function itemInfo(id: ItemId, drink: DrinkId): { name: string; price: number; note: string } {
  switch (id) {
    case "second": return { name: `第二瓶${drinkOf(drink).name}`, price: Math.round(drinkOf(drink).price / 2), note: "明天才能來領" };
    case "warranty": return { name: "飲料保固一年", price: 30, note: "喝完就沒得保" };
    case "umbrella": return { name: "雨傘", price: 99, note: "今天沒下雨" };
    case "souvenir": return { name: "「我沒加購」貼紙", price: 5, note: "這張是加購的" };
    case "tissue": return { name: "面紙", price: 10, note: "去逛一圈拿的" };
    case "bag": return { name: "袋子", price: 2, note: "拿來裝這張收據" };
  }
}

export type Step =
  | "shop" | "member" | "phone" | "proof" | "points" | "addon" | "almost" | "app" | "quick" | "last" | "pay" | "done";

export type State = {
  step: Step;
  /** 同一關裡走到第幾句 */
  n: number;
  drink: DrinkId;
  no: NoId[];
  items: ItemId[];
  perks: PerkId[];
  /** 相信了幾個優惠 */
  believed: number;
  /** 撕掉的是哪幾張貼紙 */
  peeled: number[];
  sighs: number;
  ms: number;
  /** 這一題讓後面的人等了多久。滿了就嘆一次氣，換下一題歸零 */
  wait: number;
};

export const START: State = {
  step: "shop", n: 0, drink: "tea", no: [], items: [], perks: [], believed: 0, peeled: [], sighs: 0, ms: 0, wait: 0,
};

export type Action =
  | { type: "grab"; drink: DrinkId }
  /** at 是按下去當時的畫面。畫面已經換了，這一下就不算 */
  | { type: "pick"; at: string; choice: string; value?: number }
  | { type: "tick"; ms: number }
  | { type: "load"; state: State }
  | { type: "reset" };

export const screenOf = (s: Pick<State, "step" | "n">) => `${s.step}:${s.n}`;

export const STICKERS = 3;
export const DODGES = 3;
/** 逛一圈回來之後 */
export const WANDERED = 9;
export const APP_OPEN = 5;
export const PUT_BACK = 5;
/** 插頭要拉幾下才拔得掉 */
export const TUGS = 3;

export const ADDONS: ItemId[] = ["second", "warranty", "umbrella"];
/** 加購那一關，現在推到面前的是哪幾樣 */
export function offered(s: Pick<State, "no">): ItemId[] {
  const left = ADDONS.filter((i) => !s.no.includes(i as NoId));
  if (left.length) return left;
  return s.no.includes("souvenir") ? [] : ["souvenir"];
}

export const QUICK: { id: "bag" | "straw" | "heat" | "taxid" | "drink"; ask: string; aside?: string }[] = [
  { id: "bag", ask: "要袋子嗎？", aside: "一個 2 元" },
  { id: "straw", ask: "要吸管嗎？" },
  // 越問越快，字也越來越少
  { id: "heat", ask: "加熱嗎？" },
  { id: "taxid", ask: "統編？" },
  { id: "drink", ask: "飲料要嗎？" },
];

const ARRIVE_EVERY = 11;
export const QUEUE_MAX = 8;

/** 一局的起伏：0 輕鬆、1 開始推銷、2 纏人、3 最緊 */
export type Heat = 0 | 1 | 2 | 3;
type Beat = { heat: Heat; /** 後面的人這一題忍得了多久 */ patience: number; /** 到這一關，後面至少排了幾位 */ queue: number };
const BEATS: Record<Step, Beat> = {
  shop: { heat: 0, patience: Infinity, queue: 1 },
  member: { heat: 0, patience: 8000, queue: 1 },
  phone: { heat: 0, patience: 7000, queue: 2 },
  proof: { heat: 0, patience: 10000, queue: 2 },
  points: { heat: 1, patience: 7500, queue: 3 },
  addon: { heat: 1, patience: 7500, queue: 4 },
  almost: { heat: 2, patience: 6500, queue: 5 },
  app: { heat: 2, patience: 5500, queue: 6 },
  quick: { heat: 3, patience: 3500, queue: 7 },
  last: { heat: 3, patience: 4500, queue: 7 },
  // 機器關掉了，大家都鬆一口氣，沒有人嘆氣
  pay: { heat: 0, patience: Infinity, queue: 7 },
  done: { heat: 0, patience: Infinity, queue: 7 },
};
export const heatOf = (s: Pick<State, "step">): Heat => BEATS[s.step].heat;
export const patienceOf = (s: Pick<State, "step">) => BEATS[s.step].patience;
/** 機器往前靠了幾步。加購每退一樣就再靠過來一點，之後賴著不走；0 是在原位 */
export const pushOf = (s: Pick<State, "step" | "n">): number => (s.step === "addon" ? s.n : s.step === "almost" || s.step === "app" ? ADDONS.length : 0);
/** 耐心還剩多少，1 是滿的 */
export const calmOf = (s: Pick<State, "step" | "wait">) => 1 - Math.min(1, s.wait / patienceOf(s));

/** 現在是哪一題。撕貼紙、追按鈕、一樣一樣退加購、拔插頭都還在同一題，耐心不會補回來 */
export function askOf(s: Pick<State, "step" | "n">): string {
  if (s.step === "points") return "points";
  if (s.step === "addon" && s.n < ADDONS.length) return "addon";
  if (s.step === "almost" && s.n < WANDERED) return "almost";
  if (s.step === "last" && s.n > 0) return "last:plug";
  return screenOf(s);
}

const add = <T,>(list: T[], x: T) => (list.includes(x) ? list : [...list, x]);
const go = (s: State, step: Step, n = 0): State => ({ ...s, step, n });
const no = (s: State, id: NoId): State => ({ ...s, no: add(s.no, id) });
const perk = (s: State, id: PerkId): State => ({ ...s, perks: add(s.perks, id) });
/** 沒擋下來的那一刻，後面一定有人嘆氣 */
const sigh = (s: State): State => ({ ...s, sighs: s.sighs + 1 });

function pick(s: State, choice: string, value = 0): State {
  switch (screenOf(s)) {
    case "member:0":
      if (choice === "yes") return sigh(go(s, "phone"));
      if (choice === "none") return go(s, "member", 1);
      return s;
    case "member:1":
      if (choice === "yes") return sigh(go(s, "phone"));
      if (choice === "no") return go(no(s, "member"), "proof");
      return s;
    case "phone:0":
      if (choice === "cat") return go(perk(s, "member"), "phone", 1);
      if (choice === "no") return go(no(s, "member"), "proof");
      return s;
    case "phone:1":
      return choice === "ok" ? go(s, "proof") : s;
    case "proof:0": {
      if (choice !== "done") return s;
      const next = go({ ...s, believed: value }, "points");
      return value ? sigh(next) : next;
    }
    case "app:0":
      if (choice === "yes") return sigh(go(perk(s, "app"), "app", APP_OPEN));
      if (choice === "no") return go(no(s, "app"), "app", 1);
      return s;
    case "app:1":
      if (choice === "yes") return sigh(go(perk(s, "app"), "app", APP_OPEN));
      if (choice === "no") return go(no(s, "app-sure"), "app", 2);
      return s;
    case "app:2":
      // 「確定」是確定取消「不下載」，所以會下載；「取消」才是維持不下載
      if (choice === "sure") return sigh(go(perk(s, "app"), "app", APP_OPEN));
      if (choice === "cancel") return go(s, "quick");
      return s;
    case `app:${APP_OPEN}`:
      return choice === "ok" ? go(s, "quick") : s;
    case `quick:${PUT_BACK}`:
      return choice === "ok" ? go(s, "last") : s;
    case "last:0":
      if (choice === "yes") return go(s, "last", 1);
      if (choice === "no") return go(no(s, "last"), "last", 1);
      return s;
    case "pay:0":
      return choice === "pay" ? go(s, "done") : s;
  }

  if (s.step === "last" && s.n > 0) {
    if (choice !== "unplug") return s;
    return s.n < TUGS ? { ...s, n: s.n + 1 } : go(s, "pay");
  }

  if (s.step === "points") {
    if (choice === "yes") return sigh(go(perk(s, "card"), "addon"));
    if (choice === "peel" && value >= 0 && value < STICKERS && !s.peeled.includes(value)) {
      return { ...s, peeled: [...s.peeled, value], n: s.n + 1 };
    }
    if (choice === "no" && s.n >= STICKERS) return go(no(s, "points"), "addon");
    return s;
  }

  if (s.step === "addon") {
    const now = offered(s);
    if (choice === "yes") return sigh(go({ ...s, items: [...s.items, ...now] }, "almost"));
    if (!now.includes(choice as ItemId)) return s;
    const next = no(s, choice as NoId);
    return offered(next).length ? { ...next, n: s.n + 1 } : go(next, "almost");
  }

  if (s.step === "almost") {
    if (choice === "yes" && s.n < WANDERED) return sigh(go({ ...s, items: add(s.items, "tissue") }, "almost", WANDERED));
    if (choice === "dodge" && s.n < DODGES) return { ...s, n: s.n + 1 };
    if (choice === "no" && s.n >= DODGES) return go(no(s, "almost"), "app");
    return s;
  }

  if (s.step === "quick" && s.n < QUICK.length) {
    const { id } = QUICK[s.n];
    if (choice !== "yes" && choice !== "no") return s;
    if (id === "drink") return choice === "yes" ? go(s, "last") : sigh(go(no(s, "drink"), "quick", PUT_BACK));
    const next = { ...s, n: s.n + 1 };
    if (choice === "no") return no(next, id);
    return id === "bag" ? { ...next, items: add(next.items, "bag") } : perk(next, id);
  }

  return s;
}

export const isPlaying = (s: Pick<State, "step">) => s.step !== "shop" && s.step !== "done";

export function reduce(s: State, a: Action): State {
  switch (a.type) {
    case "grab":
      return s.step === "shop" ? { ...START, step: "member", drink: a.drink } : s;
    case "pick": {
      if (a.at !== screenOf(s)) return s;
      const next = pick(s, a.choice, a.value);
      return askOf(next) === askOf(s) ? next : { ...next, wait: 0 };
    }
    case "tick": {
      if (!isPlaying(s) || !(a.ms > 0)) return s;
      const wait = s.wait + a.ms;
      const limit = patienceOf(s);
      const out = limit === Infinity ? 0 : Math.floor(wait / limit);
      return { ...s, ms: s.ms + a.ms, sighs: s.sighs + out, wait: out ? wait - out * limit : wait };
    }
    case "load":
      return a.state;
    case "reset":
      return START;
  }
}

// ── 從時間和狀態算出來的東西 ─────────────────────────

export const secondsOf = (s: Pick<State, "ms">) => Math.floor(s.ms / 1000);

/** 後面排了幾位。每 11 秒多一位；手腳快的人，每過幾關也會多一位。排到第 8 位就滿到門口 */
export const queueOf = (s: Pick<State, "ms" | "step">) => Math.min(QUEUE_MAX, Math.max(BEATS[s.step].queue, 1 + Math.floor(secondsOf(s) / ARRIVE_EVERY)));

/** 排第一位的小朋友手上那支冰棒：0 完整、1 開始滴、2 剩一半、3 只剩棍子 */
export function popsicleOf(s: Pick<State, "ms">): 0 | 1 | 2 | 3 {
  const t = secondsOf(s);
  return t < 20 ? 0 : t < 45 ? 1 : t < 80 ? 2 : 3;
}
export const POPSICLE = ["還沒融", "開始滴了", "剩一半", "只剩棍子"] as const;

export function clock(sec: number): string {
  const two = (x: number) => String(x).padStart(2, "0");
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(sec % 60)}` : `${m}:${two(sec % 60)}`;
}

export function duration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const rest = sec % 60;
  return [h && `${h} 小時`, m && `${m} 分`, (rest || !(h || m)) && `${rest} 秒`].filter(Boolean).join(" ");
}

export const comma = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** 集點：100 元 1 點，集滿 3,000 點換環保袋 */
export const POINTS_GOAL = 3000;
export const pointsOf = (drink: DrinkId) => drinkOf(drink).price / 100;
/** 買完這瓶，還要再買幾瓶才集得滿（用整數算，免得小數誤差） */
export const bottlesLeft = (drink: DrinkId) => Math.ceil((POINTS_GOAL * 100) / drinkOf(drink).price) - 1;

/** 一天買一瓶，大約幾年集得滿 */
export const yearsToGoal = (drink: DrinkId) => Math.round(bottlesLeft(drink) / 365);

export const subtotal = (s: Pick<State, "drink" | "items">) =>
  drinkOf(s.drink).price + s.items.reduce((sum, i) => sum + itemInfo(i, s.drink).price, 0);

export const DISCOUNT_AT = 999;
export const DISCOUNT = 5;

/** 機器自己報的進度。它從 90% 開始報 */
export const PROGRESS: Partial<Record<Step, string>> = {
  member: "90", phone: "90", proof: "95", points: "97", addon: "98", almost: "99", app: "99.5", quick: "99.9", last: "99.99", pay: "100",
};

// ── 收據 ─────────────────────────────────────────────

export type Row = { label: string; value: string; note?: string };
export type Receipt = {
  headline: [string, string, string];
  goods: Row[];
  total: string;
  /** 有多買東西時才有 */
  planned?: string;
  trip: Row[];
  extras: Row[];
  title: string;
  comment: string;
  share: string;
};

const PERK_TAKEN: PerkId[] = ["member", "card", "app", "straw"];

export function verdict(s: State): { title: string; comment: string } {
  const took = s.items.length + s.perks.filter((p) => PERK_TAKEN.includes(p)).length;
  if (s.items.length >= 4) {
    return { title: "本店年度貴賓", comment: `進來買 1 瓶飲料，出去的時候手上有 ${s.items.length + 1} 樣。` };
  }
  if (s.no.includes("drink")) {
    return { title: "連飲料都說不用的人", comment: "「不用謝謝」說得太順，差點空手走出去。" };
  }
  if (s.perks.includes("member") && s.perks.includes("card") && s.perks.includes("app")) {
    return { title: "通知關不完的人", comment: "飲料喝完了，通知才正要開始。" };
  }
  if (took === 0) {
    const t = secondsOf(s);
    if (t < 60) return { title: "不用謝謝十段", comment: "它還沒問完，你已經說完了。" };
    if (t <= 180) return { title: "真的只買飲料的人", comment: "只帶走一瓶飲料，沒辦卡沒買保固。店員會記住你。" };
    return { title: "很有禮貌的人", comment: "每一題都聽完，才說不用謝謝。" };
  }
  return { title: "有點心軟的人", comment: `說了 ${s.no.length} 次不用謝謝，還是多帶了 ${took} 樣回家。` };
}

export function receiptOf(s: State): Receipt {
  const drink = drinkOf(s.drink);
  const sec = secondsOf(s);
  const total = subtotal(s);
  const count = s.no.length;
  const has = (p: PerkId) => s.perks.includes(p);

  const goods: Row[] = [
    { label: drink.name, value: String(drink.price), note: has("heat") ? "已加熱，所以不冰了" : "本來只要買這個" },
    ...s.items.map((i) => {
      const it = itemInfo(i, s.drink);
      return { label: it.name, value: String(it.price), note: it.note };
    }),
  ];

  const trip: Row[] = [
    { label: "結帳花了", value: duration(sec) },
    { label: "不用謝謝", value: `${count} 次`, ...(count > 1 ? { note: `平均 ${duration(Math.max(1, Math.round(sec / count)))}說一次` } : count ? { note: "就說了這一次" } : {}) },
    { label: "後面排了", value: `${queueOf(s)} 位`, ...(queueOf(s) === QUEUE_MAX ? { note: "最後一位是貓" } : {}) },
    { label: "後面嘆氣", value: `${s.sighs} 次`, ...(s.sighs ? {} : { note: "他們很感謝你" }) },
    { label: "後面的冰棒", value: POPSICLE[popsicleOf(s)] },
  ];

  const extras: Row[] = [];
  if (s.no.includes("drink")) extras.push({ label: "飲料", value: "被退 1 次", note: "你自己退的，又拿回來" });
  if (has("member")) extras.push({ label: "紙箱會員", value: "1 張", note: "登記的號碼是貓" });
  if (has("card")) extras.push({ label: "集點卡", value: `${pointsOf(s.drink)} 點`, note: `再買 ${comma(bottlesLeft(s.drink))} 瓶換環保袋` });
  if (has("app")) extras.push({ label: "App", value: "1 個", note: "打開寫著「請洽櫃檯」" });
  if (s.believed) extras.push({ label: "相信的優惠", value: `${s.believed} 個`, note: "省到 0 元" });
  if (has("straw")) extras.push({ label: "吸管", value: "1 支" });
  if (has("taxid")) extras.push({ label: "統編", value: "00000000" });

  const { title, comment } = verdict(s);
  const headline: Receipt["headline"] = [`買一瓶 ${drink.price} 元的${drink.name}`, `花了 ${duration(sec)}`, `說了 ${count} 次不用謝謝`];
  return {
    headline,
    goods,
    total: String(total),
    ...(total > drink.price ? { planned: String(drink.price) } : {}),
    trip,
    extras,
    title,
    comment,
    share: `${headline.join("，")}。\n${GAME_TITLE} ${GAME_URL}`,
  };
}

/** 這一趟沒走到的岔路，給想再玩一次的人看。最多講三件 */
export function missedOf(s: State): string[] {
  const has = (p: PerkId) => s.perks.includes(p);
  return [
    !has("member") && "鍵盤上那隻貓，還沒摸。",
    s.sighs > 0 && "動作夠快的話，後面不會有人嘆氣。",
    !has("app") && "那個 App 打開會看到什麼，還不知道。",
    !s.no.includes("drink") && "店員有一題，答錯比答對好笑。",
    !has("heat") && "冰的飲料也可以加熱。",
    s.items.length < 4 && "全部都說好，收據會長很多。",
    !has("card") && "集點卡要幾年才集得滿，它會跟你說。",
  ].filter((x): x is string => !!x).slice(0, 3);
}

// ── 存檔 ─────────────────────────────────────────────

const LAST_N: Record<Step, number[]> = {
  shop: [0], member: [0, 1], phone: [0, 1], proof: [0], points: [0, 1, 2, 3], addon: [0, 1, 2, 3],
  almost: [0, 1, 2, 3, WANDERED], app: [0, 1, 2, APP_OPEN], quick: [0, 1, 2, 3, 4, PUT_BACK], last: [0, 1, 2, 3], pay: [0], done: [0],
};
const NO_IDS: NoId[] = [
  "member", "points", "second", "warranty", "umbrella", "souvenir", "almost", "app", "app-sure", "bag", "straw", "heat", "taxid", "drink", "last",
];
const ITEM_IDS: ItemId[] = ["second", "warranty", "umbrella", "souvenir", "tissue", "bag"];
const PERK_IDS: PerkId[] = ["member", "card", "app", "straw", "heat", "taxid"];

/** 讀回上次玩到一半的進度。有任何一格不對就當作沒有，從頭開始 */
export function parseSaved(raw: string | null): State | null {
  let d: Partial<State> | null;
  try {
    d = JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
  if (!d || typeof d !== "object") return null;
  const setOf = <T,>(x: unknown, all: readonly T[]): x is T[] =>
    Array.isArray(x) && new Set(x).size === x.length && x.every((v) => all.includes(v));
  const whole = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0;
  if (
    typeof d.step !== "string" || !Object.keys(LAST_N).includes(d.step) || !LAST_N[d.step].includes(d.n as number) ||
    !DRINKS.some((x) => x.id === d.drink) ||
    !setOf(d.no, NO_IDS) || !setOf(d.items, ITEM_IDS) || !setOf(d.perks, PERK_IDS) ||
    !setOf(d.peeled, [0, 1, 2]) || !whole(d.believed) || d.believed > OFFERS_COUNT || !whole(d.sighs) ||
    typeof d.ms !== "number" || !Number.isFinite(d.ms) || d.ms < 0
  ) {
    return null;
  }
  if (d.step === "points" && d.peeled.length !== d.n) return null;
  const refused = [...ADDONS, "souvenir"].filter((i) => (d.no as string[]).includes(i)).length;
  if (d.step === "addon" && (d.n !== refused || !offered(d as State).length)) return null;
  const { step, n, drink, no: nos, items, perks, believed, peeled, sighs, ms } = d as State;
  // 耐心只是這一題的進度，讀不到就當作剛開始問
  const wait = typeof d.wait === "number" && d.wait >= 0 && d.wait < patienceOf(d as State) ? d.wait : 0;
  return { step, n, drink, no: nos, items, perks, believed, peeled, sighs, ms, wait };
}

// ── 真人測驗的優惠海報 ───────────────────────────────

export function offersFor(drink: DrinkId): { big: string; small: string }[] {
  const p = drinkOf(drink).price;
  return [
    { big: "滿 888", small: "折 1 元" },
    { big: "第 2 件", small: "99 折" },
    { big: `原價 ${p}`, small: `特價 ${p}` },
    { big: "只有今天", small: "每天都是今天" },
    { big: "買 10 瓶", small: "送 1 個袋子" },
    { big: "集 1 萬點", small: "送 1 點" },
  ];
}
export const OFFERS_COUNT = 6;

// ── 手感 ─────────────────────────────────────────────
// 只看「按之前」和「按之後」，算出要演什麼。沒有畫面，也不出聲

export type HitKind =
  | "grab" // 拿了飲料，開始
  | "no" // 按了「不用謝謝」，擋掉了
  | "nice" // 沒有「不用謝謝」可以按，但也沒上當
  | "lured" // 被拐到了
  | "oops" // 把自己的飲料也擋掉了
  | "next" // 只是往下走
  | "pet" // 摸貓
  | "peel" // 撕一張貼紙
  | "dodge" // 按鈕跑掉
  | "tug" // 拉一下插頭
  | "off" // 拔掉了
  | "paid"; // 結完帳

export type Hit = {
  id: number;
  kind: HitKind;
  /** 連續說了幾次「不用謝謝」。被拐到就歸零，所以不會比計分列上的次數多 */
  streak: number;
  /** 跳出來的字 */
  text: string;
  /** 小動作的字從手指那裡飄：左右是百分比，上下是像素，都從櫃檯那一格的左上角算 */
  spot?: [number, number];
};
export type Show = { s: State; hit: Hit | null; streak: number };
export type ShowAction = Action & { spot?: [number, number] };

export const OPENING: Show = { s: START, hit: null, streak: 0 };

const blocked = (streak: number) => (streak < 2 ? "擋掉！" : streak === 2 ? "再擋！" : `${streak} 連擋！`);

/** 被拐到的時候，手上多了什麼 */
function gained(a: State, b: State): string {
  const cost = subtotal(b) - subtotal(a);
  if (cost) return `＋${cost} 元`;
  const perk = b.perks.find((p) => !a.perks.includes(p));
  if (perk === "card") return "＋1 張卡";
  if (perk === "app") return "＋1 個 App";
  if (perk === "straw") return "＋吸管";
  if (perk === "heat") return "＋加熱";
  if (perk === "taxid") return "＋統編";
  if (b.believed > a.believed) return `信了 ${b.believed} 個`;
  return "上鉤了";
}

function judge(a: State, b: State, choice: string): { kind: HitKind; text: string } {
  if (b.step === "done") return { kind: "paid", text: "" };
  if (choice === "unplug") return b.step === "pay" ? { kind: "off", text: "啵！" } : { kind: "tug", text: a.n === 1 ? "嘿！" : "咻！" };
  if (choice === "peel") return { kind: "peel", text: "唰！" };
  if (choice === "dodge") return { kind: "dodge", text: "溜～" };
  if (choice === "cat") return { kind: "pet", text: "呼嚕～" };
  if (b.no.length > a.no.length) {
    if (b.no.includes("drink") && !a.no.includes("drink")) return { kind: "oops", text: "啊。" };
    return { kind: "no", text: a.step === "almost" && a.n !== WANDERED ? "抓到！" : "" };
  }
  if ((a.step === "proof" && !b.believed) || choice === "cancel") return { kind: "nice", text: "識破！" };
  if (screenOf(a) === "quick:4" && choice === "yes") return { kind: "nice", text: "這個要！" };
  if (choice === "none" || choice === "ok" || a.step === "last") return { kind: "next", text: "" };
  return { kind: "lured", text: gained(a, b) };
}

export function play(v: Show, a: ShowAction): Show {
  const s = reduce(v.s, a);
  if (s === v.s) return v;
  const id = (v.hit?.id ?? 0) + 1;
  if (a.type === "grab") return { s, streak: 0, hit: { id, kind: "grab", streak: 0, text: "" } };
  if (a.type !== "pick") return a.type === "tick" ? { ...v, s } : { ...OPENING, s };
  const { kind, text } = judge(v.s, s, a.choice);
  const streak = kind === "no" ? v.streak + 1 : kind === "lured" || kind === "oops" ? 0 : v.streak;
  return { s, streak, hit: { id, kind, streak, text: text || (kind === "no" ? blocked(streak) : ""), spot: a.spot } };
}
