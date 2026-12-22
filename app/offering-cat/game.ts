// 「神明還沒吃完」的規則。純函式：給狀態、經過的毫秒、玩家手指在做什麼，算出下一個狀態。
// 畫面和聲音都不在這裡，所以可以不開瀏覽器就測。
import {
  AGONG, CARRY, CAUGHT, DISHES, DISH_IDS, DONE, FAKE, GONE, HINT, PAW, PHONE, PHONE_END, PLAIN, PRAY, RING, SIT, type DishId,
} from "./lines";

export const GAME_TITLE = "神明還沒吃完";
export const GAME_PATH = "/offering-cat";
export const GAME_URL = `https://judyxi.github.io${GAME_PATH}`;

/** 一炷香的時間 */
export const ROUND_MS = 60_000;
export const LIVES = 3;
/** 阿嬤睜眼後，手還沒停也不算數的時間 */
export const GRACE_MS = 220;
/** 桌上四個位子的橫向位置，0 是最左邊 */
export const SLOTS = [0.135, 0.355, 0.645, 0.865] as const;
export const HOME = { x: 0.5, y: 0 };
/** 手離開家這麼遠，阿嬤才看得出是一隻手 */
const OUT = 0.14;
const REACH = 1.12;
const PULL = 1.25;

/**
 * pray 閉眼念、hint 一隻眼睛快睜開、look 睜眼、ring 手機響、phone 轉過去講電話、
 * caught 被抓、end 擲筊、out 被趕去陽台、done 看結果
 */
export type Phase = "pray" | "hint" | "look" | "ring" | "phone" | "caught" | "end" | "out" | "done";
export type Cue = "grab" | "eat" | "eat-big" | "hint" | "look" | "lucky" | "caught" | "ring" | "serve" | "agong" | "toss" | "end" | "out";
export type LineKind = "carry" | "paw" | "gone" | "sit" | "other";
export type Quote = { kind: "carry" | "paw"; dish: DishId | null; i: number };

export type Game = {
  run: number;
  seed: number;
  /** 已經玩了幾毫秒 */
  t: number;
  phase: Phase;
  /** 這個階段過了多久、總共多久 */
  since: number;
  span: number;
  slots: (DishId | null)[];
  /** 空的位子還要多久才有人端新的來 */
  refill: number[];
  deck: DishId[];
  paw: { x: number; y: number };
  carry: { dish: DishId; slot: number } | null;
  target: number | null;
  /** 被抓之後，手要先放開才能再伸 */
  locked: boolean;
  /** 這次睜眼看過了沒，看過才會說話 */
  judged: boolean;
  /** 裝招財貓成功，下一盤算兩倍 */
  charm: boolean;
  /** 上次睜眼之後不見的那一盤 */
  missing: DishId | null;
  bites: number;
  eaten: DishId[];
  caught: number;
  lucky: number;
  touched: boolean;
  line: string;
  quotes: Quote[];
  /** 這一局已經說過的話，先不重複 */
  said: string[];
  phoneAt: number;
  agongAt: number;
  agong: number;
  /** 這一步發生的事，畫面和聲音看這個 */
  cues: Cue[];
};
export type Input = { hold: boolean; slot: number | null };
export const NO_INPUT: Input = { hold: false, slot: null };

/** 固定的亂數：同一個種子每次都一樣，測試才對得起來 */
function random(g: Game): number {
  g.seed = (g.seed + 0x6d2b79f5) | 0;
  let z = Math.imul(g.seed ^ (g.seed >>> 15), 1 | g.seed);
  z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
  return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
}
const between = (g: Game, a: number, b: number) => a + random(g) * (b - a);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function shuffle<T>(g: Game, list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random(g) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** 講到雞，桌上就要有雞；講到嘴巴旁邊，就要真的吃過 */
const fits = (g: Game, s: string) => !(s.includes("雞") && !g.slots.includes("chicken") && g.carry?.dish !== "chicken") && !(s.includes("嘴巴") && !g.eaten.length);
function pickLine(g: Game, list: readonly string[], fill = (s: string) => s): { text: string; i: number } {
  const able = list.map((_, i) => i).filter((i) => fits(g, list[i]));
  const fresh = able.filter((i) => !g.said.includes(list[i]));
  const pool = fresh.length ? fresh : able;
  const i = pool[Math.floor(random(g) * pool.length)];
  g.said = [...g.said.filter((s) => s !== list[i]), list[i]];
  return { text: fill(list[i]), i };
}

export function newGame(run: number, seed: number, said: readonly string[] = []): Game {
  const g: Game = {
    run, seed: seed | 0, t: 0, phase: "pray", since: 0, span: 0,
    slots: [], refill: [0, 0, 0, 0], deck: [], paw: { ...HOME }, carry: null, target: null, locked: false, judged: false,
    charm: false, missing: null, bites: 0, eaten: [], caught: 0, lucky: 0, touched: false, line: "", quotes: [], said: [...said],
    phoneAt: 0, agongAt: 0, agong: 0, cues: [],
  };
  // 開場一定有雞、有魚、有橘子，雞放旁邊
  const side = random(g) < 0.5 ? 0 : 3;
  const rest = shuffle(g, ["fish", "orange", random(g) < 0.5 ? "fagao" : "peach"] as DishId[]);
  g.slots = [0, 1, 2, 3].map((i) => (i === side ? "chicken" : rest.pop()!));
  g.phoneAt = between(g, 22_000, 33_000);
  g.agongAt = between(g, 38_000, 46_000);
  pray(g, 2100);
  return g;
}

/** 0 到 1，越後面越難 */
export const heat = (g: Game) => Math.min(1, g.t / ROUND_MS);
/** 給配樂用：0 平常、1 有點緊、2 很緊 */
export const tensionOf = (g: Game): 0 | 1 | 2 => (g.t > 50_000 ? 2 : g.t > 30_000 ? 1 : 0);
export const isOver = (g: Game) => g.phase === "end" || g.phase === "out" || g.phase === "done";

function enter(g: Game, phase: Phase, span: number) {
  g.phase = phase;
  g.since = 0;
  g.span = span;
}
function pray(g: Game, span?: number, line?: string) {
  const k = heat(g);
  enter(g, "pray", span ?? lerp(2500, 1250, k) * between(g, 0.55, 1.35));
  g.line = line ?? pickLine(g, PRAY).text;
}
/**
 * 瞇眼多久，跟著玩的人走。被抓過就放慢，手腳慢的長輩也玩得到最後；
 * 一次都沒被抓的，越後面越快，手快的人才會緊張。
 */
const patience = (g: Game) => (g.caught ? 1 + g.caught * 0.8 : lerp(1.25, 0.6, heat(g)));
function hint(g: Game, line?: string) {
  enter(g, "hint", lerp(560, 230, heat(g)) * patience(g) * between(g, 0.88, 1.12));
  g.line = line ?? HINT[Math.floor(random(g) * HINT.length)];
  g.cues.push("hint");
}
function look(g: Game) {
  enter(g, "look", between(g, 1350, 2050));
  g.judged = false;
  g.cues.push("look");
}

/** 睜眼看清楚了：在動就抓，沒在動就是招財貓 */
function judge(g: Game) {
  g.judged = true;
  if (isPosing(g)) {
    const dish = g.carry?.dish ?? null;
    const { text, i } = pickLine(g, dish ? CARRY[dish] : PAW);
    g.line = text;
    g.quotes = [...g.quotes, { kind: dish ? "carry" : "paw", dish, i }];
    g.lucky += 1;
    g.charm = true;
    g.cues.push("lucky");
  } else if (g.missing && g.missing !== "catfood") {
    // 貓罐頭是阿公偷放的，阿嬤不知道有這一罐
    const name = DISHES[g.missing].name;
    g.line = pickLine(g, GONE, (s) => s.replace("{一}", name).replace("{那}", name.replace(/^一/, "那"))).text;
  } else g.line = pickLine(g, SIT).text;
  g.missing = null;
}

/** 手縮回來，拿到一半的放回桌上 */
function putBack(g: Game) {
  if (g.carry) g.slots = g.slots.with(g.carry.slot, g.carry.dish);
  g.carry = null;
  g.paw = { ...HOME };
  g.target = null;
  g.locked = true;
}

function catchIt(g: Game) {
  g.caught += 1;
  g.charm = false;
  putBack(g);
  g.line = pickLine(g, CAUGHT).text;
  if (g.caught >= LIVES) {
    enter(g, "out", 1700);
    g.cues.push("caught", "out");
  } else {
    enter(g, "caught", 1250);
    g.cues.push("caught");
  }
}

/** 一直補到桌上有東西。端上來的先挑這一局還沒出現過的 */
function serve(g: Game, slot: number) {
  if (!g.deck.length) {
    const here = [...g.slots, g.carry?.dish];
    const easy = shuffle(g, DISH_IDS.filter((d) => d !== "catfood" && !here.includes(d)));
    // 還沒吃過的先上
    g.deck = [...easy.filter((d) => g.eaten.includes(d)), ...easy.filter((d) => !g.eaten.includes(d))];
  }
  g.slots = g.slots.with(slot, g.deck.pop()!);
  g.cues.push("serve");
}

function moveTo(g: Game, x: number, y: number, step: number): boolean {
  const dx = x - g.paw.x;
  const dy = y - g.paw.y;
  // 橫向的一格比直向的短，斜著伸才不會特別慢
  const far = Math.hypot(dx * 0.8, dy);
  if (far <= step) {
    g.paw = { x, y };
    return true;
  }
  g.paw = { x: g.paw.x + (dx * step) / far, y: g.paw.y + (dy * step) / far };
  return false;
}

function act(g: Game, ms: number, input: Input) {
  if (!input.hold) {
    g.locked = false;
    return;
  }
  if (g.locked) return;
  if (g.carry) {
    const d = DISHES[g.carry.dish];
    if (moveTo(g, HOME.x, HOME.y, (PULL / d.weight) * (ms / 1000))) {
      const got = d.bites * (g.charm ? 2 : 1);
      g.bites += got;
      g.eaten = [...g.eaten, g.carry.dish];
      g.missing = g.carry.dish;
      g.refill = g.refill.with(g.carry.slot, between(g, 1500, 2600));
      g.cues.push(got >= 5 ? "eat-big" : "eat");
      g.charm = false;
      g.carry = null;
      g.target = null;
      g.locked = true;
    }
    return;
  }
  if (input.slot !== null && g.slots[input.slot]) g.target = input.slot;
  if (g.target === null || !g.slots[g.target]) return;
  g.touched = true;
  if (moveTo(g, SLOTS[g.target], 1, REACH * lerp(1, 1.15, heat(g)) * (ms / 1000))) {
    const dish = g.slots[g.target]!;
    g.slots = g.slots.with(g.target, null);
    g.refill = g.refill.with(g.target, Infinity);
    g.carry = { dish, slot: g.target };
    g.cues.push("grab");
  }
}

/** 手有沒有伸出來。只差一點點的不算 */
export const isReaching = (g: Game) => Math.hypot(g.paw.x - HOME.x, g.paw.y - HOME.y) > 0.03;
/** 手離家夠遠，阿嬤一睜眼就會當成招財貓 */
export const isPosing = (g: Game) => Math.hypot(g.paw.x - HOME.x, g.paw.y - HOME.y) > OUT;

/** 這一下手有沒有真的在動 */
const moving = (g: Game, input: Input) =>
  input.hold && !g.locked && (!!g.carry || (input.slot !== null && !!g.slots[input.slot]) || (g.target !== null && !!g.slots[g.target]));

function stepOnce(g: Game, ms: number, input: Input) {
  g.since += ms;
  if (g.phase === "end" || g.phase === "out" || g.phase === "caught") {
    if (!input.hold) g.locked = false;
    if (g.phase === "end" && g.since - ms < 900 && g.since >= 900) {
      g.line = DONE;
      g.cues.push("end");
    }
    if (g.since < g.span) return;
    if (g.phase === "caught") pray(g, 1500, "剛剛講到哪裡？");
    else enter(g, "done", 0);
    return;
  }
  g.t += ms;
  if (g.phase === "look") {
    if (g.since >= GRACE_MS && moving(g, input)) return catchIt(g);
    if (g.since >= GRACE_MS && !g.judged) judge(g);
  }
  act(g, ms, input);

  g.slots.forEach((d, i) => {
    if (d || !Number.isFinite(g.refill[i])) return;
    g.refill = g.refill.with(i, g.refill[i] - ms);
    if (g.refill[i] <= 0) serve(g, i);
  });

  // 阿公探頭：桌上有空位就放一個貓罐頭
  if (g.agong > 0) g.agong = Math.max(0, g.agong - ms);
  if (g.agongAt && g.t >= g.agongAt && (g.phase === "pray" || g.phase === "phone")) {
    const free = g.slots.findIndex((d, i) => !d && Number.isFinite(g.refill[i]));
    const swap = free >= 0 ? free : g.slots.findIndex((d, i) => !!d && i !== g.target && d !== "chicken");
    if (swap >= 0) {
      g.agongAt = 0;
      g.agong = 2600;
      g.slots = g.slots.with(swap, "catfood");
      g.cues.push("agong");
    }
  }

  if (g.t >= ROUND_MS && g.phase !== "look") {
    putBack(g);
    enter(g, "end", 2900);
    g.line = "請問神明，吃飽了嗎？";
    g.cues.push("toss");
    return;
  }
  if (g.since < g.span) return;
  const k = heat(g);
  switch (g.phase) {
    case "pray":
      if (g.phoneAt && g.t >= g.phoneAt) {
        g.phoneAt = 0;
        enter(g, "ring", 900);
        g.line = RING;
        g.cues.push("ring");
      } else hint(g);
      break;
    case "hint":
      if (g.t > 6000 && random(g) < lerp(0.14, 0.32, k)) pray(g, undefined, pickLine(g, FAKE).text);
      else look(g);
      break;
    case "look":
      // 後面會多看一眼：眼睛還瞇著，不要急
      if (random(g) < lerp(0, 0.38, k)) hint(g, "…");
      else pray(g);
      break;
    case "ring":
      enter(g, "phone", between(g, 3000, 4200));
      g.line = PHONE[0];
      break;
    case "phone":
      hint(g, PHONE_END);
      break;
  }
}

export function step(old: Game, ms: number, input: Input): Game {
  if (old.phase === "done") return old.cues.length ? { ...old, cues: [] } : old;
  const g: Game = { ...old, cues: [] };
  for (let left = ms; left > 0 && g.phase !== ("done" as Phase); left -= 16) stepOnce(g, Math.min(16, left), input);
  if (g.phase === "phone") g.line = PHONE[Math.min(PHONE.length - 1, Math.floor(g.since / 1050))];
  return g;
}

export const agongLine = (g: Game) => AGONG[g.agong > 1300 ? 0 : 1];

// ── 結局 ─────────────────────────────────────────────

export type EndingId = "saint" | "sniff" | "statue" | "empty" | "feast" | "ghost" | "scold" | "shy" | "bandit" | "balcony" | "early";
export const ENDINGS: Record<EndingId, { title: string; how: string }> = {
  saint: { title: "全家最虔誠的貓", how: "一炷香的時間，動都沒動。" },
  sniff: { title: "只有聞到", how: "手有伸出去，嘴巴沒有收到。" },
  statue: { title: "招財貓本人", how: "阿嬤在問，要不要擺去店門口。" },
  empty: { title: "桌上只剩香爐", how: "阿嬤說，今年菜好像買太少。" },
  feast: { title: "今天真的過年", how: "肚子圓到跳不上沙發。" },
  ghost: { title: "沒有人發現", how: "阿嬤說這隻最乖，要大家學。" },
  scold: { title: "有吃到，有被唸", how: "很公平。" },
  shy: { title: "吃得很客氣", how: "還留很多給大家。" },
  bandit: { title: "大盜，現在在陽台", how: "證據都在肚子裡。" },
  balcony: { title: "去陽台反省", how: "隔著玻璃，還在看那隻雞。" },
  early: { title: "還沒碰到就被抓", how: "手伸得最快，也最明顯。" },
};
export const ENDING_IDS = Object.keys(ENDINGS) as EndingId[];

export type Result = { bites: number; dishes: number; lucky: number; caught: number; touched: boolean };
export const resultOf = (g: Game): Result => ({ bites: g.bites, dishes: g.eaten.length, lucky: g.lucky, caught: g.caught, touched: g.touched });
export function endingOf(r: Result): EndingId {
  if (r.caught >= LIVES) return r.dishes === 0 ? "early" : r.bites >= 24 ? "bandit" : "balcony";
  if (r.dishes === 0) return r.touched ? "sniff" : "saint";
  if (r.bites >= 74) return "empty";
  if (r.lucky >= 11 || (r.lucky >= 9 && r.bites < 50)) return "statue";
  if (r.bites >= 62) return "feast";
  if (r.caught === 0 && r.bites >= 24) return "ghost";
  return r.bites >= 24 ? "scold" : "shy";
}

// ── 分享 ─────────────────────────────────────────────

/** 結果卡和分享網址帶走的東西。朋友打開看到同一張 */
export type Shared = Result & { quote: Quote | null };
export const quoteText = (q: Quote | null) => (!q ? null : q.kind === "carry" && q.dish ? CARRY[q.dish][q.i] : PAW[q.i]) ?? null;
/** 最好笑的先上卡片：手上有東西的，東西越大越好笑 */
export function bestQuote(list: readonly Quote[]): number {
  let best = -1;
  let high = -1;
  list.forEach((q, i) => {
    const s = q.dish ? 10 + DISHES[q.dish].bites : 1;
    if (s >= high) [best, high] = [i, s];
  });
  return best;
}
/** 結果卡上演哪一幕：誰、什麼表情、手上拿什麼、阿嬤說什麼 */
export type Scene = { ama: "look" | "joy" | "shout"; cat: "lucky" | "polite" | "full" | "sulk"; dish: DishId | null; line: string };
export function sceneOf(s: Shared): Scene {
  const line = quoteText(s.quote);
  if (line) return { ama: "look", cat: "lucky", dish: s.quote!.dish, line };
  if (s.caught >= LIVES) return { ama: "shout", cat: "sulk", dish: null, line: PLAIN.out };
  // 被抓過，阿嬤就知道是貓，不能再誇牠乖
  if (s.caught) return { ama: "shout", cat: s.dishes ? "full" : "sulk", dish: null, line: PLAIN.caught };
  if (!s.dishes) return { ama: "joy", cat: "polite", dish: null, line: PLAIN.saint };
  return { ama: "joy", cat: "full", dish: null, line: s.bites >= 24 ? PLAIN.clean : PLAIN.shy };
}
export const statsLine = (r: Result) => `偷吃 ${r.bites} 口，裝招財貓 ${r.lucky} 次，被抓 ${r.caught} 次`;

const num = (s: string | undefined, max: number) => (s && /^\d{1,3}$/.test(s) && Number(s) <= max ? Number(s) : null);
export function encodeShare(s: Shared): string {
  const q = s.quote;
  return [s.bites, s.dishes, s.lucky, s.caught, s.touched ? 1 : 0, q ? (q.dish ? DISH_IDS.indexOf(q.dish) + 1 : 0) : "x", q ? q.i : 0].join("-");
}
export function decodeShare(text: string | null): Shared | null {
  const p = (text ?? "").split("-");
  if (p.length !== 7) return null;
  const [bites, dishes, lucky, caught, touched] = [num(p[0], 400), num(p[1], 80), num(p[2], 80), num(p[3], LIVES), num(p[4], 1)];
  if (bites === null || dishes === null || lucky === null || caught === null || touched === null) return null;
  // 一口都沒吃卻有盤數、吃的口數對不上盤數、手沒動過卻被抓，就是亂改的
  if (bites < dishes || bites > dishes * 16) return null;
  if (!touched && (dishes || lucky || caught)) return null;
  let quote: Quote | null = null;
  if (p[5] !== "x") {
    const d = num(p[5], DISH_IDS.length);
    const i = num(p[6], 20);
    if (d === null || i === null) return null;
    quote = { kind: d ? "carry" : "paw", dish: d ? DISH_IDS[d - 1] : null, i };
    if (!quoteText(quote)) return null;
  } else if (p[6] !== "0") return null;
  return { bites, dishes, lucky, caught, touched: touched === 1, quote };
}
