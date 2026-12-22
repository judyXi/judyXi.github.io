// 四隻貓分罐頭：一局的規則、記仇、結局。只算數，不碰畫面，所以可以直接測。
import { CATS, SEATS, type CatId, type Mood } from "./cats";
import { SHAPES, getShape, plateMeat } from "./shapes";
import { areaOf, centerOf, cut, type Piece, type Pt, type Ring } from "./slice";

export const GAME_TITLE = "四隻貓分罐頭";
export const GAME_PATH = "/cat-can";
export const GAME_URL = `https://judyxi.github.io${GAME_PATH}`;

export const ROUND_MS = 60_000;
/** 一罐幾公克。2、3、4 隻貓都除得盡 */
export const CAN = 120;
/** 比這還小的碎屑不切 */
export const CRUMB = 2;
/** 切完之後，貓看碗、抗議的時間 */
const SERVE_MS = { fair: 1500, short: 1300, flip: 1750 } as const;
/** 時間到，停在畫面上多久才結算 */
export const OVER_MS = 1300;

export const fairShare = (cats: number) => CAN / cats;
/** 少這幾公克以內，貓不計較 */
export const slack = (cats: number) => Math.max(1, Math.round(fairShare(cats) * 0.035));

/** 前幾盤幾隻貓分。後面都是四隻，偶爾穿插三隻 */
const TABLE = [2, 2, 3, 3, 4, 4, 3, 4, 4, 4] as const;

export type Share = {
  cat: CatId;
  grams: number;
  /** 少了幾公克。拿得比該拿的多就是 0 */
  short: number;
  mood: Mood;
  /** 牠碗裡是哪幾塊 */
  parts: { outer: Ring; holes: readonly Ring[]; at: Pt }[];
};
export type Served = { n: number; shape: string; fair: number; shares: Share[] };
export type Phase = "cut" | "serve" | "over" | "done";
export type Game = {
  run: number;
  seed: number;
  phase: Phase;
  /** 這個階段過了多久 */
  t: number;
  /** 還剩多久 */
  left: number;
  /** 第幾盤，從 0 開始 */
  n: number;
  shape: string;
  diners: CatId[];
  pieces: Piece[];
  /** 剛切出來的那盤分給誰 */
  served: Served | null;
  /** 每劃一次加一。畫面靠它知道又劃了一刀 */
  swipes: number;
  last: "cut" | "short" | "edge" | "miss" | null;
  log: Served[];
  /** 朋友傳來的那一組罐頭，帶著朋友的成績。自己開的局就沒有 */
  rival: Shared | null;
};

/** 固定種子的亂數：同一個種子，每盤都一樣 */
export function dice(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(list: readonly T[], r: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const SEED_MAX = 0xffffff;

/** 第 n 盤是什麼形狀、誰來吃 */
export function plateOf(seed: number, n: number): { shape: string; diners: CatId[]; meat: Piece } {
  const r = dice(seed);
  const tier = (l: number) => shuffle(SHAPES.filter((s) => s.level === l), r);
  const [easy, odd, weird] = [tier(1), tier(2), tier(3)];
  const order = shuffle(SEATS, r);
  const later = weird.slice();
  // 一局切不到這麼多盤；真的切完就從頭再來一輪
  const list = [easy[0], odd[0], odd[1], later[0], odd[2], ...later.slice(1), ...odd.slice(3), ...easy.slice(1)];
  const shape = list[n % list.length];
  const cats = n < TABLE.length ? TABLE[n] : 4;
  // 兩隻、三隻的盤輪流坐，開場四盤裡每隻都上得了桌
  const from = [0, 2, 0, 2][n % 4];
  const diners = SEATS.filter((c) => Array.from({ length: cats }, (_, i) => order[(from + i) % 4]).includes(c));
  const turn = dice(seed * 31 + n * 977 + 5);
  const degrees = (turn() * 2 - 1) * shape.turn;
  return { shape: shape.id, diners, meat: plateMeat(shape, degrees, !!shape.flip && turn() < 0.5) };
}

function deal(g: Game, n: number): Game {
  const { shape, diners, meat } = plateOf(g.seed, n);
  return { ...g, phase: "cut", t: 0, n, shape, diners, pieces: [meat], served: null, last: null };
}

export function newGame(run: number, seed: number, rival: Shared | null = null): Game {
  const s = Math.abs(Math.trunc(seed)) % (SEED_MAX + 1);
  return deal({ run, seed: s, phase: "cut", t: 0, left: ROUND_MS, n: 0, shape: "", diners: [], pieces: [], served: null, swipes: 0, last: null, log: [], rival }, 0);
}

/** 面積換成整數公克，加起來一定等於一整罐；一樣大的拿到一樣的數字 */
export function toGrams(areas: readonly number[]): number[] {
  const all = areas.reduce((a, b) => a + b, 0);
  if (!(all > 0)) return areas.map(() => 0);
  const exact = areas.map((a) => (a / all) * CAN);
  const grams = exact.map((x) => Math.floor(x + 1e-6));
  let rest = CAN - grams.reduce((a, b) => a + b, 0);
  const frac = exact.map((x, i) => x - grams[i]);
  const order = exact.map((_, i) => i).sort((i, j) => frac[j] - frac[i] || exact[j] - exact[i]);
  for (let k = 0; k < order.length && rest > 0; ) {
    // 小數一樣的算同一群，要加就一起加，不夠分就跳過
    let e = k;
    while (e < order.length && Math.abs(frac[order[e]] - frac[order[k]]) < 1e-6) e++;
    const same = order.slice(k, e);
    if (same.length <= rest) {
      for (const i of same) grams[i] += 1;
      rest -= same.length;
    }
    k = e;
  }
  // 還剩一兩公克分不平，就給最大塊的
  if (rest) grams[exact.indexOf(Math.max(...exact))] += rest;
  return grams;
}

/** 少了該拿的幾成：抗議、推碗 */
export const PROTEST = 0.14;
export const FLIP = 0.4;

export function moodOf(short: number, extra: number, cats: number): Mood {
  const fine = slack(cats);
  const rate = short / fairShare(cats);
  if (short <= fine) return extra > fine ? "smug" : "happy";
  if (rate >= FLIP) return "flip";
  if (rate >= PROTEST) return "protest";
  return "glare";
}

/** 塊數夠了：由左到右端給貓。多切出來的碎肉，補給目前最少的那隻 */
export function serve(pieces: readonly Piece[], diners: readonly CatId[], n: number, shape: string): Served {
  const x = (p: Piece) => centerOf(p)[0] + p.at[0];
  const big = [...pieces].sort((a, b) => areaOf(b) - areaOf(a));
  const mine = big.slice(0, diners.length).sort((a, b) => x(a) - x(b)).map((p) => [p]);
  const sum = (ps: Piece[]) => ps.reduce((s, p) => s + areaOf(p), 0);
  for (const scrap of big.slice(diners.length)) {
    mine.reduce((low, m) => (sum(m) < sum(low) ? m : low)).push(scrap);
  }
  const grams = toGrams(mine.map(sum));
  const fair = fairShare(diners.length);
  return {
    n, shape, fair,
    shares: diners.map((cat, i) => {
      const short = Math.max(0, fair - grams[i]);
      return { cat, grams: grams[i], short, mood: moodOf(short, grams[i] - fair, diners.length), parts: mine[i].map(({ outer, holes, at }) => ({ outer, holes, at })) };
    }),
  };
}

/** 有沒有記仇：少得超過牠能忍的 */
export const holdsGrudge = (s: Served, x: Share) => x.short > slack(s.shares.length);
/** 這盤少最多的，並列就都算 */
export function worstOf(s: Served): Share[] {
  const most = Math.max(...s.shares.map((x) => x.short));
  return s.shares.filter((x) => x.short === most && holdsGrudge(s, x));
}
export const isFair = (s: Served) => !s.shares.some((x) => holdsGrudge(s, x));
export const serveMs = (s: Served) => (isFair(s) ? SERVE_MS.fair : s.shares.some((x) => x.mood === "flip") ? SERVE_MS.flip : SERVE_MS.short);

/** 劃一刀。座標用盤子的 400×400 */
export function swipe(g: Game, run: number, a: Pt, b: Pt): Game {
  if (g.run !== run || g.phase !== "cut" || g.left <= 0) return g;
  const all = g.pieces.reduce((s, p) => s + areaOf(p), 0);
  const { pieces, kind } = cut(g.pieces, a, b, (all * CRUMB) / CAN);
  const next: Game = { ...g, pieces, last: kind, swipes: g.swipes + 1 };
  if (pieces.length < g.diners.length) return next;
  const served = serve(pieces, g.diners, g.n, g.shape);
  return { ...next, phase: "serve", t: 0, served, log: [...g.log, served] };
}

/** 時間走 ms 毫秒 */
export function tick(g: Game, run: number, ms: number): Game {
  if (g.run !== run || g.phase === "done" || !(ms > 0)) return g;
  if (g.phase === "over") return g.t + ms >= OVER_MS ? { ...g, phase: "done", t: OVER_MS } : { ...g, t: g.t + ms };
  const left = Math.max(0, g.left - ms);
  if (left <= 0) return { ...g, left: 0, phase: "over", t: 0 };
  const t = g.t + ms;
  if (g.phase === "serve" && g.served && t >= serveMs(g.served)) return deal({ ...g, left }, g.n + 1);
  return { ...g, left, t };
}

// ── 記仇簿和結局 ─────────────────────────────────────

export type Grudge = { plate: Served; share: Share };
export const grudgesOf = (log: readonly Served[]): Grudge[] => log.flatMap((plate) => plate.shares.filter((s) => holdsGrudge(plate, s)).map((share) => ({ plate, share })));

export type Tally = { cat: CatId; grudges: number; short: number; most: number; meals: number; flips: number };
export function tallyOf(log: readonly Served[]): Tally[] {
  return SEATS.map((cat) => {
    const t: Tally = { cat, grudges: 0, short: 0, most: 0, meals: 0, flips: 0 };
    for (const p of log) {
      const s = p.shares.find((x) => x.cat === cat);
      if (!s) continue;
      t.meals++;
      if (s.mood === "flip") t.flips++;
      if (holdsGrudge(p, s)) {
        t.grudges++;
        t.short += s.short;
      } else if (s.mood === "smug" && s.grams === Math.max(...p.shares.map((x) => x.grams))) t.most++;
    }
    return t;
  });
}

/** 公平度：每盤看最慘的那隻拿到該拿的幾成，再平均。0–100 */
export function fairness(log: readonly Served[]): number {
  if (!log.length) return 0;
  const each = log.map((p) => 1 - Math.max(...p.shares.map((s) => s.short)) / p.fair);
  return Math.round((each.reduce((a, b) => a + b, 0) / each.length) * 100);
}

export const ENDING_IDS = ["stare", "scale", "floor", "feud", "favorite", "everyone", "fast", "slow", "close", "sure"] as const;
export type EndingId = (typeof ENDING_IDS)[number];
export type Ending = { id: EndingId; title: string; line: string; cat: CatId };

const name = (c: CatId) => CATS[c].name;
/** 小加、阿黏和柚子 */
export const listCats = (cats: readonly CatId[]) => [cats.slice(0, -1).map(name).join("、"), name(cats[cats.length - 1])].filter(Boolean).join("和");
export const FAIR_ENOUGH = 97;

/** 一局的下場。句子裡的數字都從這局的紀錄算 */
export function endingOf(log: readonly Served[]): Ending {
  const plates = log.length;
  const tally = tallyOf(log);
  const byGrudge = [...tally].sort((a, b) => b.grudges - a.grudges || b.short - a.short);
  const top = byGrudge[0];
  const all = tally.reduce((s, t) => s + t.grudges, 0);
  const flips = tally.reduce((s, t) => s + t.flips, 0);
  const score = fairness(log);
  const pet = [...tally].sort((a, b) => b.most - a.most)[0];
  const make = (id: EndingId, title: string, line: string, cat: CatId = top.cat): Ending => ({ id, title, line, cat });

  if (!plates) return make("stare", "光看不切", "一分鐘過去，四隻貓看你，你看罐頭。", "xiaojia");
  if (plates >= 3 && score >= FAIR_ENOUGH) return make("scale", "行走的電子秤", `端出 ${plates} 盤，貓互相看了看碗，找不到理由抗議。`);
  if (flips >= Math.max(3, plates * 0.45)) return make("floor", "地板吃最飽", `${flips} 個碗被推下桌。今天吃最多的是地板。`, [...tally].sort((a, b) => b.flips - a.flips || b.short - a.short)[0].cat);
  if (top.grudges >= 3 && top.grudges >= byGrudge[1].grudges + 2) return make("feud", `${name(top.cat)}欠你錢嗎`, `牠吃了 ${top.meals} 盤，有 ${top.grudges} 盤分得比較少，加起來少了 ${top.short} 公克。`);
  if (pet.most >= 3 && pet.most >= pet.meals * 0.5) return make("favorite", `只有${name(pet.cat)}是親生的`, `${pet.meals} 盤裡有 ${pet.most} 盤牠拿最大塊，其他三隻都看在眼裡。`, pet.cat);
  if (plates >= 14 && score < 85) return make("fast", "快刀斬罐頭", `一分鐘端出 ${plates} 盤。手很快，秤沒跟上。`);
  if (tally.every((t) => t.grudges > 0)) return make("everyone", "四隻都得罪了", `記仇簿上有 ${all} 筆，四個名字都在。這也算一種公平。`);
  if (plates <= 3) return make("slow", "一刀想很久", `一分鐘端出 ${plates} 盤。你在瞄準，貓在咬桌腳。`);
  if (score >= 90) return make("close", "差一點點", `公平度 ${score}。差的那一點點，貓剛好算得出來。`);
  return make("sure", "以為自己很準", `下刀很有自信，貓有 ${all} 個意見。`);
}

/** 結果圖要講哪一盤，和那盤誰最委屈（並列就都列，公平的那盤沒有人） */
export type Story = { plate: Served; victims: Share[] };
export const storyOfPlate = (plate: Served): Story => ({ plate, victims: worstOf(plate) });
/** 預設挑少得最誇張的那盤；標題點名了誰，就從跟牠有關的盤裡挑。全部公平就挑最後一盤 */
export function storyOf(all: readonly Served[]): Story | null {
  if (!all.length) return null;
  const { id, cat } = endingOf(all);
  const about = all.filter((p) =>
    id === "feud" ? worstOf(p).some((s) => s.cat === cat) : id === "favorite" ? !isFair(p) && p.shares.some((s) => s.cat === cat && s.grams === Math.max(...p.shares.map((x) => x.grams))) : true);
  const log = about.length ? about : all;
  const rate = (p: Served) => (isFair(p) ? 0 : Math.max(...p.shares.map((s) => s.short)) / p.fair);
  return storyOfPlate(log.reduce((a, b) => (rate(b) > rate(a) || (rate(b) === 0 && rate(a) === 0) ? b : a)));
}

export const shapeName = (id: string) => getShape(id)?.name ?? "罐頭";
const COUNT = ["", "", "兩", "三", "四"];
export const plateName = (p: Served) => `第 ${p.n + 1} 盤，${COUNT[p.shares.length]}隻分${shapeName(p.shape)}`;

/** 一句話講清楚這盤的仇 */
export function reasonOf({ plate, victims }: Story): string {
  if (!victims.length) {
    const g = plate.shares.map((s) => s.grams);
    const gap = Math.max(...g) - Math.min(...g);
    return gap ? `一隻該拿 ${plate.fair} 公克，最多和最少只差 ${gap} 公克。` : `每隻都是 ${plate.fair} 公克，一克不差。`;
  }
  const who = listCats(victims.map((v) => v.cat));
  return victims.length > 1 ? `${who}都該拿 ${plate.fair} 公克，你只給 ${victims[0].grams}。` : `${who}該拿 ${plate.fair} 公克，你給牠 ${victims[0].grams}。`;
}

// ── 傳給朋友 ─────────────────────────────────────────

/** 網址裡帶的東西：同一組罐頭的種子，和這局的成績 */
export type Shared = { seed: number; plates: number; score: number; cat: CatId | null; short: number };

export function sharedOf(g: Game): Shared {
  const worst = storyOf(g.log)?.victims[0];
  return { seed: g.seed, plates: g.log.length, score: fairness(g.log), cat: worst?.cat ?? null, short: worst?.short ?? 0 };
}
export const encodeShared = (s: Shared) => [s.seed.toString(36), s.plates, s.score, s.cat ? SEATS.indexOf(s.cat) + 1 : 0, s.short].join("-");
export function decodeShared(text: string | null | undefined): Shared | null {
  const m = /^([0-9a-z]{1,5})-(\d{1,2})-(\d{1,3})-([0-4])-(\d{1,2})$/.exec(text ?? "");
  if (!m) return null;
  const [seed, plates, score, who, short] = [parseInt(m[1], 36), +m[2], +m[3], +m[4], +m[5]];
  if (seed > SEED_MAX || score > 100 || short > CAN / 2 || (who > 0) !== short > 0) return null;
  return { seed, plates, score, cat: who ? SEATS[who - 1] : null, short };
}

/** 跟上一局比，有沒有平反 */
export function versusLast(now: { score: number; plates: number }, before: { score: number; plates: number } | null): string {
  if (!before || !before.plates || !now.plates) return "";
  if (now.score > before.score) return `上一局 ${before.score}，這局 ${now.score}。平反成功。`;
  // 上一局幾乎全對，就不能說它也沒多好
  if (now.score < before.score) return `上一局 ${before.score}，這局 ${now.score}。${before.score >= FAIR_ENOUGH ? "手感掉了一點，貓有發現。" : "貓說上一局也沒多好。"}`;
  return `跟上一局一樣，都是 ${now.score}。至少很穩定。`;
}

/** 玩朋友傳來的罐頭，結算時跟朋友比一比 */
export function versusFriend(me: { score: number; plates: number }, friend: Shared): string {
  if (!me.plates) return friend.plates ? `朋友端出 ${friend.plates} 盤，你還沒動刀。` : "你和朋友都沒動刀，貓開始自己找開罐器。";
  if (!friend.plates) return `朋友一盤都沒切，你端出 ${me.plates} 盤。這局你贏。`;
  if (me.score > friend.score) return `朋友 ${friend.score}，你 ${me.score}。同一組罐頭，你分得比較公平。`;
  if (me.score < friend.score) return `朋友 ${friend.score}，你 ${me.score}。同一組罐頭，貓想去朋友家住。`;
  return `你和朋友都是 ${me.score}。同一組罐頭，貓分不出誰比較準。`;
}

// ── 重新整理後接回來 ─────────────────────────────────

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isPt = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every(isNum);
const isRing = (r: unknown) => Array.isArray(r) && r.length > 2 && r.every(isPt);
const isMeat = (p: unknown) => {
  const m = p as Piece | null;
  return !!m && isRing(m.outer) && Array.isArray(m.holes) && m.holes.every(isRing) && isPt(m.at);
};
const isServed = (p: unknown) => {
  const s = p as Served | null;
  return !!s && isNum(s.n) && isNum(s.fair) && !!getShape(s.shape) && Array.isArray(s.shares) && s.shares.length >= 2 &&
    s.shares.every((x) => SEATS.includes(x?.cat) && isNum(x.grams) && isNum(x.short) && Array.isArray(x.parts) && x.parts.every(isMeat));
};

/** 存起來的那一局還能不能用。壞掉的、改過的都當作沒有 */
export function restore(data: unknown): Game | null {
  const g = data as Game | null;
  if (!g || typeof g !== "object") return null;
  if (![g.run, g.seed, g.t, g.left, g.n, g.swipes].every(isNum) || g.left < 0 || g.left > ROUND_MS || g.seed < 0 || g.seed > SEED_MAX) return null;
  if (!["cut", "serve", "over", "done"].includes(g.phase) || !getShape(g.shape)) return null;
  if (!Array.isArray(g.diners) || g.diners.length < 2 || !g.diners.every((c) => SEATS.includes(c))) return null;
  if (!Array.isArray(g.pieces) || !g.pieces.length || !g.pieces.every((p) => isMeat(p) && isNum(p.id))) return null;
  if (!Array.isArray(g.log) || !g.log.every(isServed) || (g.served !== null && !isServed(g.served))) return null;
  if (g.phase === "serve" && !g.served) return null;
  const f = g.rival;
  // 朋友的成績壞掉就不比，局還是接得回來
  return { ...g, rival: f && isNum(f.seed) ? decodeShared(encodeShared(f)) : null };
}
