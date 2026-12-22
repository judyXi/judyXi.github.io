// 「過年親戚連環問」的規則：時間、分數、出題、結局、分享網址。
// 全部是純函式，不碰畫面、不設計時器。時間只從 tick() 進來，
// 每一局有自己的 run 編號，上一局留下來的 tick 或點擊會直接被丟掉。
import {
  CAT_LINES, PEOPLE, QUESTIONS, QUICK, WHO_IDS,
  type Answer, type Mood, type Question, type Quick, type QuickKind, type Style, type WhoId,
} from "./questions";

export const GAME_TITLE = "過年親戚連環問";
export const GAME_URL = "https://judyxi.github.io/relatives";

export const ROUND_MS = 90_000;
/** 親戚同桌幾位 */
export const SEATS = 5;
export const START = 70;
export const MAX = 100;
/** 分數剩這麼多以下，條會變紅 */
export const LOW = 30;
/** 剩這麼多以下才放貓，算「被貓救走」 */
const RESCUE = 20;
/** 題目剛換、答案剛講完的一瞬間不收點擊，免得連點誤按 */
export const GUARD_MS = 380;
/** 結束畫面停多久才換結果卡 */
export const OVER_MS = 1700;
const RESUME_MIN_MS = 3000;

// 一局的起伏：慢慢變快 → 全桌圍攻 → 一題 → 門鈴響，外送員也來問 → 一題 → 下桌前最後衝刺
/** 剩這麼多時間以後，第一個換題的空檔開始圍攻；晚到這個時候還沒開始就不來了 */
export const SIEGE_FROM_MS = 48_000;
const SIEGE_LAST_MS = 28_000;
/** 圍攻過後，剩這段時間裡的第一個換題空檔，門鈴會響。太晚就不來了，不跟最後十秒擠在一起 */
export const BELL_FROM_MS = 31_000;
export const BELL_LAST_MS = 20_000;
/** 剩這麼多時間以後不再出長題目，改成下桌前的連問 */
export const DOOR_FROM_MS = 12_000;
/** 最後幾秒：心跳、畫面縮緊 */
export const FINAL_MS = 10_000;
/** 連問開始前，讓人看清楚規則 */
const RUSH_IN_MS: Record<QuickKind, number> = { siege: 2300, bell: 2100, door: 1500 };
/** 連問完看結果的時間，那一句笑話要讀得完 */
export const RUSH_OUT_MS = { siege: 2400, bell: 2800 };
/** 圍攻每一題給的時間，越來越短，最後全桌一起問的那題多給一點 */
const SIEGE_LIMITS = [2800, 2500, 2300, 2100, 2000, 2500];
const BELL_LIMITS = [2500, 2200, 2000, 1900];
const DOOR_LIMIT = 2400;
/** 連問時剛換題的一瞬間不收，手指彈兩下才不會算成同一句講兩次 */
export const RUSH_GUARD_MS = 240;
/** 連問再怎麼失手也不會當場出局，分數最低停在這裡 */
export const RUSH_FLOOR = 8;
/** 時間到的時候兩條都還有這麼多，才算全身而退 */
const PRO = 78;
/** 每連擊這麼多下，拿到一個紅包 */
export const GIFT_EVERY = 5;

export type EndReason = "time" | "calm" | "peace";
export type Phase = "ask" | "react" | "rush-in" | "rush" | "rush-out" | "over" | "done";
/** 回答第幾句；silent＝沒來得及講；cat＝放貓 */
export type Reply = 0 | 1 | 2 | "silent" | "cat";

export type Entry = {
  q: string;
  reply: Reply;
  /** 放貓時用第幾句 */
  cat: number;
  peace: number;
  calm: number;
  /** 同一招連用三次，被大家看出來 */
  stale: boolean;
  rescue: boolean;
  /** 講完這句之後的連擊數；broke＝被這句弄斷的連擊數；gift＝這句拿到紅包 */
  chain?: number;
  broke?: number;
  gift?: boolean;
};

/** 連問。list 是短句的代號，at 是第幾句，marks 記每一句有沒有擋下來 */
export type Rush = { kind: QuickKind; list: string[]; at: number; last: number; marks: boolean[] };

export type Game = {
  run: number;
  cast: WhoId[];
  deck: string[];
  left: number;
  phase: Phase;
  /** 目前這個階段過了多久、總共多久 */
  t: number;
  limit: number;
  q: string;
  order: [number, number, number];
  queued: string | null;
  /** 桌上的和氣 */
  peace: number;
  /** 自己的理智 */
  calm: number;
  catUsed: boolean;
  log: Entry[];
  end: EndReason | null;
  /** 連擊：連續幾題沒有踩雷；best＝這局最高 */
  chain: number;
  best: number;
  /** 拿過幾個紅包 */
  gifts: number;
  rush: Rush | null;
  /** 圍攻的結果；還沒發生是 null */
  siege: { hits: number; total: number } | null;
  /** 外送員的結果；沒來是 null */
  bell: { hits: number; total: number } | null;
  /** 連問一共被問了幾句 */
  quick: number;
};

const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
export const getQuestion = (id: string): Question => BY_ID.get(id)!;
export const hasQuestion = (id: unknown): id is string => typeof id === "string" && BY_ID.has(id);
const QUICK_BY_ID = new Map(QUICK.map((q) => [q.id, q]));
/** 連問現在問到哪一句 */
export const quickOf = (r: Rush): Quick => QUICK_BY_ID.get(r.list[r.at % r.list.length])!;
export const isPick = (r: Reply): r is 0 | 1 | 2 => typeof r === "number";

const STYLE_COST: Record<Style, [peace: number, calm: number]> = {
  nod: [5, -13],
  flip: [-13, 5],
  dodge: [-8, -5],
  flood: [-9, -5],
};
const TONE_COST = { good: [10, 8], ok: [0, 0], bad: [-3, -5] } as const;
const SILENT_COST: [number, number] = [-9, -9];
const CAT_COST: [number, number] = [8, 18];
const STALE_COST = -8;
/** 踩雷另外多扣一點，才有感覺 */
const FLOP_COST = -3;
/** 連擊每多一下多補一點，最多補這麼多 */
const CHAIN_PLUS = 2;
export const GIFT = 5;
/** 連問：擋下來、同一句講兩次、沒接到。外送員那段漏掉比較痛 */
const RUSH_HIT: Record<QuickKind, number> = { siege: 1, bell: 0, door: 0 };
const RUSH_REPEAT: Record<QuickKind, number> = { siege: -6, bell: -9, door: -6 };
const RUSH_SILENT: Record<QuickKind, number> = { siege: -2, bell: -4, door: -2 };
/** 圍攻、外送員全部擋下來，和差一點全擋（圍攻漏兩句以內、外送員漏一句） */
export const PRIZE = { siege: { perfect: 8, good: 4, slack: 2 }, bell: { perfect: 5, good: 2, slack: 1 } };

const clamp = (n: number) => Math.max(0, Math.min(MAX, n));

/** 越到後面問得越快：開頭是 1，最後十秒是 floor */
const pace = (left: number, floor: number) => 1 - (1 - floor) * Math.min(1, (ROUND_MS - left) / (ROUND_MS - FINAL_MS));
/** 扣分也是越後面越痛，最後三十秒最痛。開頭 25 秒手下留情，第一次玩的人才有時間看懂 */
const sting = (left: number) => (left > 65_000 ? 0.7 : left > SIEGE_FROM_MS ? 0.95 : left > BELL_FROM_MS ? 1.6 : 2.4);
/** 圍攻之前，條剩不到這麼多就越扣越少，最少留 1：看起來很危險，但每個人都撐得到圍攻 */
const SOFT_UNDER = 50;
/** n 是加減多少，now 是這一條現在剩多少 */
function hurt(g: Game, n: number, now: number, times: number): number {
  if (n >= 0) return n;
  if (g.siege || g.left <= SIEGE_LAST_MS) return Math.round(n * times);
  return Math.max(Math.min(-1, Math.round(n * times * Math.min(1, now / SOFT_UNDER))), 1 - now) || 0;
}

/** 現在有多緊張，畫面和音樂都看這個：0 暖身、1 變快、2 圍攻後、3 圍攻中、外送員在問或最後十秒 */
export function heatOf(g: Pick<Game, "left" | "rush">): 0 | 1 | 2 | 3 {
  if ((g.rush && g.rush.kind !== "door") || g.left <= FINAL_MS) return 3;
  return g.left > 65_000 ? 0 : g.left > SIEGE_FROM_MS ? 1 : 2;
}

export function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const lengthOf = (q: Question) => q.ask.length + q.answers.reduce((n, a) => n + a.say.length, 0);

/** 讀完題目和三個回答要多久。字多就給久一點，越後面越短，但一定讀得完 */
export function askLimit(q: Question, left: number): number {
  const chars = lengthOf(q);
  return Math.round(Math.max((5200 + chars * 95) * pace(left, 0.7), 1000 + chars * 125));
}

/** 看反應的時間。只縮一點點，笑點要讀得完；不想等可以自己按下一題 */
export function reactLimit(text: string, after: string, left: number): number {
  return Math.round(Math.max((1500 + text.length * 88) * pace(left, 0.84), 800 + after.length * 135));
}

/**
 * 這一局的親戚和題目順序。沒看過的先出，都看過了就從最久以前看的開始。
 * 同一個人不會連問兩題。seen 照看過的先後排，最近的在最後面。
 */
export function deal(rand: () => number, seen: readonly string[]): { cast: WhoId[]; deck: string[] } {
  const base = QUESTIONS.filter((q) => !q.follow);
  const fresh = (q: Question) => !seen.includes(q.id);
  const freshOf = (w: WhoId) => base.filter((q) => q.who === w && fresh(q)).length;
  // 還有新題目的親戚優先上桌
  const cast = shuffle(WHO_IDS, rand)
    .map((w) => ({ w, n: Math.min(freshOf(w), 3) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, SEATS)
    .map((x) => x.w);
  const seated = shuffle(base.filter((q) => cast.includes(q.who)), rand);
  const old = seated.filter((q) => !fresh(q)).sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id));
  const pool = [...seated.filter(fresh), ...old];

  const deck: Question[] = [];
  const first = pool.find((q) => q.opener && fresh(q)) ?? pool[0];
  deck.push(first);
  pool.splice(pool.indexOf(first), 1);
  while (pool.length) {
    const last = deck[deck.length - 1].who;
    // 不能為了換人，把沒看過的題目排到看過的後面
    const freshLeft = pool.some(fresh);
    const fits = pool.flatMap((q, k) => (q.who !== last && (!freshLeft || fresh(q)) ? [k] : []));
    // 前面五題隨意出；後面大家講話變快，挑手邊比較短的
    const near = deck.length < 5 ? fits.slice(0, 1) : fits.slice(0, 4).sort((a, b) => lengthOf(pool[a]) - lengthOf(pool[b]));
    deck.push(pool.splice(near[0] ?? 0, 1)[0]);
  }
  return { cast: shuffle(cast, rand), deck: deck.map((q) => q.id) };
}

function ask(g: Game, id: string, rand: () => number): Game {
  return {
    ...g,
    phase: "ask",
    t: 0,
    limit: askLimit(getQuestion(id), g.left),
    q: id,
    order: shuffle([0, 1, 2], rand) as Game["order"],
    queued: null,
  };
}

export function newGame(run: number, seen: readonly string[], rand: () => number = Math.random): Game {
  const { cast, deck } = deal(rand, seen);
  const g: Game = {
    run, cast, deck: deck.slice(1), left: ROUND_MS, phase: "ask", t: 0, limit: 0, q: deck[0], order: [0, 1, 2],
    queued: null, peace: START, calm: START, catUsed: false, log: [], end: null,
    chain: 0, best: 0, gifts: 0, rush: null, siege: null, bell: null, quick: 0,
  };
  return ask(g, deck[0], rand);
}

/** 開始連問 */
function startRush(g: Game, kind: QuickKind, rand: () => number): Game {
  // 接得上前面題目的句子先出，前面沒問過的就不出現，不然聽不懂在講什麼
  const heard = (q: Quick) => g.log.some((e) => q.after!.includes(e.q));
  const of = (who: Quick["who"]) =>
    shuffle(QUICK.filter((q) => q.kind === kind && q.who === who && (!q.after || heard(q))), rand)
      .sort((a, b) => Number(!!b.after) - Number(!!a.after))
      .map((q) => q.id);
  let list: string[];
  if (kind === "siege") list = [...shuffle(g.cast, rand).map((who) => of(who)[0]), of(null)[0]];
  else if (kind === "bell") {
    const lines = QUICK.filter((q) => q.kind === "bell").map((q) => q.id);
    const pick = (a: number, b: number, n: number) => shuffle(lines.slice(a, b), rand).slice(0, n);
    list = [...pick(0, 2, 1), ...pick(2, -2, 2), ...pick(-2, lines.length, 1)];
  } else {
    // 下桌前每個人都有兩句，全部排開，手快的人也不會馬上看到重複的
    const both = shuffle(g.cast, rand).map(of);
    list = [...both.map((x) => x[0]), ...both.map((x) => x[1])];
  }
  // 被外送員打斷的追問，等他走了再接著問
  return { ...g, phase: "rush-in", t: 0, limit: RUSH_IN_MS[kind], queued: kind === "bell" ? g.queued : null, order: [0, 1, 2], rush: { kind, list, at: 0, last: -1, marks: [] } };
}

const rushAsk = (g: Game, r: Rush): Game => ({
  ...g, phase: "rush", t: 0, rush: r, limit: r.kind === "siege" ? SIEGE_LIMITS[r.at] : r.kind === "bell" ? BELL_LIMITS[r.at] : DOOR_LIMIT,
});

/** 連問的一句有結果了。pick 是第幾句回答，-1 是沒接到。同一句不能連講兩次 */
function rushMark(g: Game, pick: number, rand: () => number): Game {
  const r = g.rush!;
  const hit = pick >= 0 && pick !== r.last;
  const chain = hit ? g.chain + 1 : 0;
  // 下桌前那一段手快可以按很多下，不給紅包，不然最後亂點就補滿了
  const gift = hit && r.kind !== "door" && chain % GIFT_EVERY === 0;
  const change = hit ? RUSH_HIT[r.kind] + (gift ? GIFT : 0) : (pick < 0 ? RUSH_SILENT : RUSH_REPEAT)[r.kind];
  // 本來就低於下限的人，不會因為連問反而被補上去
  const move = (n: number) => (change < 0 ? Math.max(Math.min(n, RUSH_FLOOR), n + change) : clamp(n + change));
  const next: Rush = { ...r, at: r.at + 1, last: pick < 0 ? r.last : pick, marks: [...r.marks, hit].slice(-99) };
  g = {
    ...g, chain, best: Math.max(g.best, chain), gifts: g.gifts + (gift ? 1 : 0), quick: g.quick + 1, peace: move(g.peace), calm: move(g.calm), rush: next,
  };
  if (r.kind === "door") return rushAsk({ ...g, order: shuffle([0, 1, 2], rand) as Game["order"] }, next);
  if (next.at < r.list.length) return rushAsk(g, next);
  const score = { hits: next.marks.filter(Boolean).length, total: r.list.length };
  const prize = prizeOf(r.kind, score);
  return { ...g, phase: "rush-out", t: 0, limit: RUSH_OUT_MS[r.kind], [r.kind]: score, peace: clamp(g.peace + prize), calm: clamp(g.calm + prize) };
}

/** 圍攻或外送員那段的獎勵 */
export function prizeOf(kind: "siege" | "bell", { hits, total }: { hits: number; total: number }): number {
  const p = PRIZE[kind];
  return hits === total ? p.perfect : hits >= total - p.slack ? p.good : 0;
}

/** 換下一題。到了時間就圍攻或下桌前連問；被追問的優先；題目用完就重新洗牌 */
function nextQuestion(g: Game, rand: () => number): Game {
  g = { ...g, rush: null };
  if (g.left <= DOOR_FROM_MS) return startRush(g, "door", rand);
  // 追問要接著上一題才好笑，時間還夠就先問完再圍攻
  if (!g.siege && g.left > SIEGE_LAST_MS && g.left <= SIEGE_FROM_MS && !(g.queued && g.left > SIEGE_FROM_MS - 3000)) return startRush(g, "siege", rand);
  if (g.siege && !g.bell && g.left <= BELL_FROM_MS && g.left > BELL_LAST_MS) return startRush(g, "bell", rand);
  if (g.queued) return ask(g, g.queued, rand);
  if (g.deck.length) return ask({ ...g, deck: g.deck.slice(1) }, g.deck[0], rand);
  const again = shuffle(QUESTIONS.filter((q) => !q.follow && g.cast.includes(q.who) && q.id !== g.q), rand).map((q) => q.id);
  return ask({ ...g, deck: again.slice(1) }, again[0], rand);
}

const close = (g: Game, end: EndReason): Game => ({ ...g, phase: "over", t: 0, limit: OVER_MS, end });

function settle(g: Game, entry: Entry, say: string, after: string, queued: string | null): Game {
  const chain = entry.chain ?? g.chain;
  return {
    ...g,
    phase: "react",
    t: 0,
    limit: reactLimit(after + say, after, g.left),
    queued,
    peace: clamp(g.peace + entry.peace),
    calm: clamp(g.calm + entry.calm),
    log: [...g.log, entry],
    chain,
    best: Math.max(g.best, chain),
    gifts: g.gifts + (entry.gift ? 1 : 0),
  };
}

export function styleOf(e: Entry): Style | null {
  return isPick(e.reply) ? getQuestion(e.q).answers[e.reply].style : null;
}

export function costOf(a: Answer): [number, number] {
  const [p, c] = STYLE_COST[a.style];
  const [tp, tc] = TONE_COST[a.tone];
  return [p + tp, c + tc];
}

/** 時間往前走。一次最多走完一個階段，剩下的帶到下一階段 */
export function tick(g: Game, run: number, ms: number, rand: () => number = Math.random): Game {
  let rest = ms;
  while (rest > 0 && g.run === run && g.phase !== "done") {
    const playing: boolean = g.phase !== "over";
    const step = Math.min(rest, g.limit - g.t, playing ? g.left : Infinity);
    rest -= step;
    g = { ...g, t: g.t + step, left: playing ? g.left - step : g.left };
    if (g.phase === "over") {
      if (g.t >= g.limit) g = { ...g, phase: "done" };
      continue;
    }
    const dead: EndReason | null = g.calm <= 0 ? "calm" : g.peace <= 0 ? "peace" : null;
    if (g.phase === "react" && g.t >= g.limit && dead) g = close(g, dead);
    else if (g.left <= 0) g = close(g, dead ?? "time");
    else if (g.t >= g.limit) {
      if (g.phase === "ask") g = silent(g);
      else if (g.phase === "rush-in") g = rushAsk(g, g.rush!);
      else if (g.phase === "rush") g = rushMark(g, -1, rand);
      else g = nextQuestion(g, rand);
    }
  }
  return g;
}

function silent(g: Game): Game {
  const q = getQuestion(g.q);
  const times = Math.min(1, sting(g.left));
  return settle(
    g,
    { q: q.id, reply: "silent", cat: 0, peace: hurt(g, SILENT_COST[0], g.peace, times), calm: hurt(g, SILENT_COST[1], g.calm, times), stale: false, rescue: false, chain: 0, broke: g.chain },
    "", q.silent, null,
  );
}

/** 這句講得怎樣：win＝漂亮、hold＝擋下來、flop＝踩雷、silent＝沒接到、cat＝貓 */
export type Grade = "win" | "hold" | "flop" | "silent" | "cat";
export function gradeOf(e: Pick<Entry, "q" | "reply" | "stale">): Grade {
  if (!isPick(e.reply)) return e.reply;
  const { tone } = getQuestion(e.q).answers[e.reply];
  return e.stale || tone === "bad" ? "flop" : tone === "good" ? "win" : "hold";
}

/** 選一句說出口。slot 是畫面上的第幾個，不是題庫裡的第幾個 */
export function answer(g: Game, run: number, slot: number, rand: () => number = Math.random): Game {
  if (g.run !== run || (g.phase !== "ask" && g.phase !== "rush")) return g;
  if (g.t < (g.phase === "rush" ? RUSH_GUARD_MS : GUARD_MS)) return g;
  const pick = g.order[slot];
  if (pick !== 0 && pick !== 1 && pick !== 2) return g;
  if (g.phase === "rush") return rushMark(g, pick, rand);
  const a = getQuestion(g.q).answers[pick];
  const [peace, calm] = costOf(a);
  const last = g.log.slice(-2);
  const stale = last.length === 2 && last.every((e) => styleOf(e) === a.style);
  const flop = stale || a.tone === "bad";
  const times = sting(g.left);
  const chain = flop ? 0 : g.chain + 1;
  const gift = chain > 0 && chain % GIFT_EVERY === 0;
  // 連擊越長，每一句多補一點
  const plus = flop ? 0 : Math.min(Math.max(chain - 1, 0), CHAIN_PLUS) + (gift ? GIFT : 0);
  const more = flop ? FLOP_COST : 0;
  return settle(
    g,
    {
      q: g.q, reply: pick, cat: 0, peace: hurt(g, peace + more + (stale ? STALE_COST : 0), g.peace, times) + plus, calm: hurt(g, calm + more, g.calm, times) + plus, stale, rescue: false,
      chain, broke: flop ? g.chain : 0, gift,
    },
    a.say, a.after, a.next ?? null,
  );
}

/** 放貓：一局一次，直接跳過這一題 */
export function releaseCat(g: Game, run: number, rand: () => number = Math.random): Game {
  if (g.run !== run || g.phase !== "ask" || g.catUsed || g.t < GUARD_MS) return g;
  const cat = Math.floor(rand() * CAT_LINES.length);
  const rescue = Math.min(g.peace, g.calm) <= RESCUE;
  return {
    ...settle(g, { q: g.q, reply: "cat", cat, peace: CAT_COST[0], calm: CAT_COST[1], stale: false, rescue, chain: g.chain }, "", catLine(cat, getQuestion(g.q).who), null),
    catUsed: true,
  };
}

/** 看完反應，直接下一題 */
export function skip(g: Game, run: number, rand: () => number = Math.random): Game {
  if (g.run !== run || g.phase !== "react" || g.t < GUARD_MS) return g;
  if (g.calm <= 0) return close(g, "calm");
  if (g.peace <= 0) return close(g, "peace");
  return nextQuestion(g, rand);
}

/** 離開再回來：總時間和分數不動，只保證這一題至少還有三秒可以看 */
export function resume(g: Game): Game {
  // 連問的一句只有兩三秒，回來就整句重新給
  if (g.phase === "rush" || g.phase === "rush-in") return { ...g, t: 0 };
  if (g.phase !== "ask") return g;
  return { ...g, t: Math.max(0, Math.min(g.t, g.limit - RESUME_MIN_MS)) };
}

// ── 結局 ─────────────────────────────────────────────
export type EndingId = "dodge" | "flip" | "nod" | "flood" | "mix" | "pro" | "cat" | "mute" | "dishes" | "silence";

/** guest＝朋友點進來看到的版本，more 裡面有「你」的才要另外寫 */
export const ENDINGS: Record<EndingId, { title: string; how: string; more: string; guest?: string }> = {
  dodge: {
    title: "轉移話題大師",
    how: "問薪水，聊到魚。問結婚，也聊到魚。",
    more: "沒有人問到想問的事，但全桌都知道那條魚蒸了幾分鐘。",
  },
  flip: {
    title: "問題全部退回",
    how: "親戚問什麼，就原封不動還給他。",
    more: "今晚被問倒的都是發問的人。有兩位說要提早回家。",
  },
  nod: {
    title: "嗯嗯對呀十段",
    how: "回了很多句，沒有人得到答案。",
    more: "大家聊得很愉快，散場後才發現什麼都沒問到。",
  },
  flood: {
    title: "老實到沒人敢問",
    how: "一題答十句，答到親戚自己先離席。",
    more: "明年他們會先想清楚，真的想知道再開口。",
  },
  mix: {
    title: "見招拆招的人",
    how: "招數換來換去，親戚猜不到下一句。",
    more: "親戚回家路上在討論，剛剛到底是誰在問誰。",
  },
  pro: {
    title: "全身而退的人",
    how: "親戚很開心，自己沒事，還多拿紅包。",
    more: "今年過關了，明年親戚應該會先開會再問你。",
    guest: "今年過關了，明年親戚應該會先開會再問。",
  },
  cat: {
    title: "被貓救走的人",
    how: "快撐不住的時候，貓走上了餐桌。",
    more: "貓沒有回答任何問題，牠今晚拿到最多肉。",
  },
  mute: {
    title: "話都被親戚講完",
    how: "親戚自己問、自己答，聊得很開心。",
    more: "原來圍爐少一個人回答，完全不影響進行。",
  },
  dishes: {
    title: "自願去洗碗",
    how: "吃到一半起身收碗。廚房裡沒有人問問題。",
    more: "碗洗了三遍，鍋子也刷了。外面還在問。",
  },
  silence: {
    title: "整桌都安靜了",
    how: "問到最後，大家第一次聽見電視的聲音。",
    more: "二十年來最安靜的圍爐。親戚都在想自己剛剛問了什麼。",
  },
};
export const ENDING_IDS = Object.keys(ENDINGS) as EndingId[];
/** 有撐到時間到的結局 */
export const survived = (id: EndingId) => id !== "dishes" && id !== "silence";

export function endingOf(g: Pick<Game, "log" | "peace" | "calm" | "end">): EndingId {
  if (g.end === "calm") return "dishes";
  if (g.end === "peace") return "silence";
  const { log } = g;
  const count = (r: Reply) => log.filter((e) => e.reply === r).length;
  if (log.length === 0 || count("silent") * 2 > log.length) return "mute";
  if (log.some((e) => e.rescue)) return "cat";
  if (g.peace >= PRO && g.calm >= PRO) return "pro";
  const used: Record<Style, number> = { nod: 0, flip: 0, dodge: 0, flood: 0 };
  for (const e of log) {
    const s = styleOf(e);
    if (s) used[s]++;
  }
  const [top, second] = (Object.entries(used) as [Style, number][]).sort((a, b) => b[1] - a[1]);
  // 有一招明顯用得最多才算那一型；用不到三分之一的不算，不然理由會跟玩家做的事對不上
  if (top[1] * 3 < log.length) return "mix";
  return top[1] - second[1] >= 2 || (top[1] > second[1] && top[1] * 5 >= log.length * 2) ? top[0] : "mix";
}

export function wildOf(e: Pick<Entry, "q" | "reply">): number {
  const q = getQuestion(e.q);
  if (e.reply === "cat") return 5;
  if (e.reply === "silent") return q.silentWild;
  return q.answers[e.reply].wild;
}

/** 放上結果卡的那一題：先挑跟結局對得上的，再挑最荒唐的，一樣就挑後面的 */
export function starOf(g: Pick<Game, "log" | "peace" | "calm" | "end">): number {
  const ending = endingOf(g);
  const fits = (e: Entry) => {
    if (ending === "cat") return e.reply === "cat";
    if (ending === "mute") return e.reply === "silent";
    if (ending === "silence") return styleOf(e) === "flip";
    if (ending === "dishes") return styleOf(e) === "nod";
    if (ending === "mix" || ending === "pro") return isPick(e.reply);
    return styleOf(e) === ending;
  };
  let best = -1;
  let score = -1;
  g.log.forEach((e, i) => {
    const s = (fits(e) ? 10 : 0) + wildOf(e);
    if (s >= score) [best, score] = [i, s];
  });
  return best;
}

export type Told = { ask: string; who: WhoId; say: string; after: string; mood: Mood; quiet: boolean };

const catLine = (i: number, who: WhoId) => CAT_LINES[i].replaceAll("{who}", PEOPLE[who].name);

/** 把一題攤開成可以給人看的一問一答 */
export function tell(e: Pick<Entry, "q" | "reply" | "cat">): Told {
  const q = getQuestion(e.q);
  const base = { ask: q.ask, who: q.who };
  if (e.reply === "silent") return { ...base, say: "（還在想怎麼講）", after: q.silent, mood: "smug", quiet: true };
  if (e.reply === "cat") {
    return { ...base, say: "（把貓放出來）", after: catLine(e.cat, q.who), mood: "stun", quiet: true };
  }
  const a = q.answers[e.reply];
  return { ...base, say: a.say, after: a.after, mood: a.mood, quiet: false };
}

// ── 分享網址 ─────────────────────────────────────────
// 只放結局代號、題號和三個數字，沒有任何個人資料。
export type Shared = { ending: EndingId; q: string; reply: Reply; cat: number; secs: number; asked: number; usedCat: boolean };

export const secondsLasted = (g: Pick<Game, "left">) => Math.round((ROUND_MS - Math.max(0, g.left)) / 1000);

export function shareOf(g: Game, star: number): Shared {
  const e = g.log[star];
  return {
    ending: endingOf(g), q: e.q, reply: e.reply, cat: e.cat, secs: secondsLasted(g), asked: Math.min(99, g.log.length + g.quick), usedCat: g.catUsed,
  };
}

export function encodeShare(s: Shared): string {
  const reply = s.reply === "silent" ? "s" : s.reply === "cat" ? `k${s.cat}` : String(s.reply);
  return [s.ending, s.q, reply, s.secs, s.asked, s.usedCat ? 1 : 0].join("-");
}

/** 網址可能被改過，每一段都要對得上才收 */
export function decodeShare(raw: string | null): Shared | null {
  const m = /^([a-z]{3,7})-([a-h]\d)-(s|k\d|[012])-(\d{1,2})-(\d{1,2})-([01])$/.exec(raw ?? "");
  if (!m) return null;
  const [, ending, q, r, secs, asked, usedCat] = m;
  if (!Object.hasOwn(ENDINGS, ending) || !hasQuestion(q)) return null;
  const cat = r[0] === "k" ? Number(r[1]) : 0;
  const out: Shared = {
    ending: ending as EndingId,
    q,
    reply: r === "s" ? "silent" : r[0] === "k" ? "cat" : (Number(r) as 0 | 1 | 2),
    cat,
    secs: Number(secs),
    asked: Number(asked),
    usedCat: usedCat === "1",
  };
  if (cat >= CAT_LINES.length || out.secs > ROUND_MS / 1000 || out.asked < 1) return null;
  if (out.reply === "cat" && !out.usedCat) return null;
  if (survived(out.ending) && out.secs !== ROUND_MS / 1000) return null;
  return out;
}

export const statsLine = (s: Pick<Shared, "secs" | "asked" | "usedCat">) =>
  `撐了 ${s.secs} 秒｜被問 ${s.asked} 題${s.usedCat ? "｜貓出動 1 次" : ""}`;

// ── 存檔 ─────────────────────────────────────────────
const isNum = (n: unknown, lo: number, hi: number) => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;

const isRush = (r: Rush) =>
  !!r && typeof r === "object" && ["siege", "bell", "door"].includes(r.kind) &&
  Array.isArray(r.list) && r.list.length > 0 && r.list.length <= 20 && r.list.every((id) => QUICK_BY_ID.get(id)?.kind === r.kind) &&
  isNum(r.at, 0, 999) && (r.kind === "door" || r.at <= r.list.length) && isNum(r.last, -1, 2) &&
  Array.isArray(r.marks) && r.marks.length <= 99 && r.marks.every((m) => typeof m === "boolean");

/** 重新整理後接回來用。內容不對就當作沒有 */
export function restore(raw: unknown): Game | null {
  const g = raw as Game;
  if (!g || typeof g !== "object") return null;
  const ok =
    isNum(g.run, 0, 1e9) &&
    Array.isArray(g.cast) && g.cast.length === SEATS && g.cast.every((w) => WHO_IDS.includes(w)) &&
    Array.isArray(g.deck) && g.deck.every(hasQuestion) &&
    isNum(g.left, 0, ROUND_MS) && isNum(g.peace, 0, MAX) && isNum(g.calm, 0, MAX) &&
    ["ask", "react", "rush-in", "rush", "rush-out", "over", "done"].includes(g.phase) &&
    isNum(g.limit, 1, 60_000) && isNum(g.t, 0, g.limit) &&
    hasQuestion(g.q) && (g.queued === null || hasQuestion(g.queued)) &&
    Array.isArray(g.order) && [...g.order].sort().join() === "0,1,2" &&
    typeof g.catUsed === "boolean" &&
    (g.end === null ? g.phase !== "over" && g.phase !== "done" : ["time", "calm", "peace"].includes(g.end)) &&
    [g.chain, g.best, g.gifts, g.quick].every((n) => isNum(n, 0, 999)) &&
    [g.siege, g.bell].every((s) => s === null || (typeof s === "object" && isNum(s.total, 1, 20) && isNum(s.hits, 0, s.total))) &&
    (g.rush === null ? !g.phase.startsWith("rush") : isRush(g.rush)) &&
    Array.isArray(g.log) && g.log.length <= 99 &&
    g.log.every(
      (e) =>
        e && hasQuestion(e.q) && (e.reply === "silent" || e.reply === "cat" || [0, 1, 2].includes(e.reply)) &&
        isNum(e.cat, 0, CAT_LINES.length - 1) && isNum(e.peace, -MAX, MAX) && isNum(e.calm, -MAX, MAX) &&
        typeof e.stale === "boolean" && typeof e.rescue === "boolean" &&
        [e.chain, e.broke].every((n) => n === undefined || isNum(n, 0, 999)) && (e.gift === undefined || typeof e.gift === "boolean"),
    ) &&
    (g.phase === "ask" || g.log.length > 0);
  if (!ok) return null;
  // 結束畫面演到一半重新整理，直接給結果
  return g.phase === "over" ? { ...g, phase: "done" } : g;
}
