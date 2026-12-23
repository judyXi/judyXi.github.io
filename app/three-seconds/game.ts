// 一局怎麼走：報關數 → 喊指令 → 三秒 → 過或沒過 → 下一關。只算數字，不碰畫面。
import { LEVEL_IDS, SPAN, WIN, begin, clamp, gripOf, letGo, step, sway, tapped, waits, type Act, type Base, type LevelId, type Rand } from "./levels";
import { LINES, TIERS } from "./lines";

export const GAME_TITLE = "三秒台灣";
export const GAME_URL = "https://judyxi.github.io/three-seconds";
export const LIVES = 3;
/** 第一關有幾秒 */
export const SECONDS = SPAN;
/** 每過幾關變快、每過幾關撿回一隻拖鞋 */
export const FASTER_EVERY = 4;
export const LIFE_EVERY = 15;
/** 看懂就動手的人，不用等指令喊完：畫面出來這麼久以後按的就算 */
const EARLY_MS = 200;
/** 這麼久沒按，才算是看到這一關才按的，不是上一關還在連點 */
const CALM_MS = 450;
/** 剛開始玩的人，前三關從最好懂的裡面抽，先玩出信心 */
const EASY: readonly LevelId[] = ["straw", "rain", "herb", "moz", "lift"];

export type Fail = { id: LevelId; why: number };
export type News = "faster" | "life" | "rival" | null;
/** ready 開場、card 報關數、cue 喊指令、play 玩、after 看結果、done 結束 */
export type Phase = "ready" | "card" | "cue" | "play" | "after" | "done";
export type Run = {
  run: number;
  rand: Rand;
  /** 過了幾關、還剩幾隻拖鞋 */
  n: number;
  lives: number;
  /** 第幾關（每一關都不一樣，畫面用它認） */
  turn: number;
  phase: Phase;
  since: number;
  bag: LevelId[];
  level: LevelId;
  s: Base;
  /** 這一局出現過的、過了的 */
  seen: LevelId[];
  passed: LevelId[];
  fails: Fail[];
  news: News;
  /** 剛剛那一關沒過 */
  missed: boolean;
  /** 朋友撐過幾關。不是從朋友的網址來的就是 null */
  rival: number | null;
  /** 剛從暫停回來，先停一下再開始（毫秒） */
  hold: number;
  cues: string[];
  /** 這一關的圖到齊了沒 */
  has: (id: LevelId) => boolean;
  /** 現在按著的手指和按鍵，還有它們是第幾關按下去的 */
  touch: { x: number; y: number; turn: number } | null;
  arrow: "left" | "right" | null;
  go: number | null;
  /** 多久沒按了（毫秒） */
  calm: number;
  /** 剛開始這一關，或剛從暫停回來 */
  fresh: boolean;
};

export const speedOf = (n: number) => Math.min(2, 1 + 0.11 * Math.floor(n / FASTER_EVERY));
export const hardOf = (n: number) => (n < 8 ? 0 : n < 20 ? 1 : n < 35 ? 2 : 3);
export const limitOf = (n: number) => SECONDS / speedOf(n);
/** 東西動得多快。不跟時間等比例，不然後面會快到看不見 */
export const paceOf = (n: number) => 0.7 + 0.3 * speedOf(n);
export const tensionOf = (n: number): 0 | 1 | 2 => (n < 8 ? 0 : n < 20 ? 1 : 2);

/** 固定種子的亂數，測試才重播得出來 */
export function seeded(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(list: readonly T[], r: Rand): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** 一袋十六關，抽完才重新洗。前一袋的最後三關，不會馬上又遇到 */
function fill(r: Rand, last: readonly LevelId[], has: Run["has"] | null, easy = false): LevelId[] {
  if (has) {
    const lead = shuffle(easy ? EASY : LEVEL_IDS, r).sort((a, b) => Number(has(b)) - Number(has(a))).slice(0, 3);
    return [...lead, ...shuffle(LEVEL_IDS.filter((id) => !lead.includes(id)), r)];
  }
  const all = shuffle(LEVEL_IDS, r);
  return [...all.filter((id) => !last.includes(id)).slice(0, 5), ...shuffle(all.filter((id) => last.includes(id) || all.filter((x) => !last.includes(x)).indexOf(id) >= 5), r)];
}

/** easy：前三關挑最好懂的 */
export function newRun(run: number, seed: number, rival: number | null = null, has: Run["has"] = () => true, easy = true): Run {
  const rand = seeded(seed);
  const bag = fill(rand, [], has, easy);
  const level = bag.shift()!;
  return {
    run, rand, n: 0, lives: LIVES, turn: 0, phase: "ready", since: 0, bag, level, s: begin(level, rand, SECONDS, 0),
    seen: [], passed: [], fails: [], news: null, missed: false, rival, hold: 0, cues: [], has,
    touch: null, arrow: null, go: null, calm: Infinity, fresh: false,
  };
}

/** 每個階段多久（毫秒）。越後面越趕 */
export function lengthOf(g: Run): number {
  const k = Math.sqrt(speedOf(g.n));
  switch (g.phase) {
    case "ready": return 900;
    case "card": return g.news ? 1000 : 520 / k;
    // 第一次遇到的關，多給一點時間看懂
    case "cue": return (g.seen.includes(g.level) ? 430 : 760) / k;
    // 沒過的那一句要讀得完
    case "after": return g.s.end === WIN ? 520 / k : 1500;
    default: return Infinity;
  }
}

function next(g: Run) {
  if (!g.bag.length) g.bag = fill(g.rand, g.seen.slice(-3), null);
  const at = g.bag.findIndex(g.has);
  // 網路斷了，袋子裡的關都沒有圖：從玩過、有圖的裡面抽，盡量不連續兩次一樣
  const back = at < 0 ? LEVEL_IDS.filter((id) => g.has(id) && id !== g.level) : [];
  g.level = back.length ? back[Math.floor(g.rand() * back.length)] : at < 0 && g.has(g.level) ? g.level : g.bag.splice(Math.max(0, at), 1)[0];
  g.s = begin(g.level, g.rand, limitOf(g.n), hardOf(g.n));
  g.turn += 1;
}
const go = (g: Run, phase: Phase) => {
  g.phase = phase;
  g.since = 0;
};
function open(g: Run) {
  g.seen = [...g.seen.filter((id) => id !== g.level), g.level];
  go(g, "play");
}

/** 記下現在按著什麼，回傳開始以前就按著、這一關也算數的那些 */
function feel(g: Run, ms: number, acts: readonly Act[]): Act[] {
  const grip = gripOf(g.level);
  const mine = (turn: number | undefined) => turn !== undefined && (grip === "any" || (grip === "new" && turn === g.turn));
  const held: Act[] = [];
  if (g.touch && mine(g.touch.turn)) held.push({ k: "down", x: g.touch.x, y: g.touch.y });
  if (g.arrow && grip === "any") held.push({ k: "key", key: g.arrow });
  if (g.go === g.turn && grip === "new") held.push({ k: "key", key: "go" });
  for (const a of acts) {
    if (a.k === "down") g.touch = { x: a.x, y: a.y, turn: g.turn };
    else if (a.k === "move") g.touch &&= { ...g.touch, x: a.x, y: a.y };
    else if (a.k === "up") g.touch = null;
    else if (a.k === "key" || a.k === "off") {
      const { key } = a;
      if (key === "go") g.go = a.k === "key" ? g.turn : null;
      else if (key !== "up") g.arrow = a.k === "key" ? key : g.arrow === key ? null : g.arrow;
    }
  }
  g.calm = acts.some(tapped) ? 0 : g.calm + ms;
  return held;
}
/** 暫停、來電：手一定離開了 */
export function release(g: Run) {
  letGo(g.s);
  g.touch = g.arrow = g.go = null;
}

/** 往前走 ms 毫秒。acts 是這段時間裡玩家做的事 */
export function tick(g: Run, ms: number, acts: readonly Act[]) {
  g.cues = [];
  if (g.phase === "done") return;
  const { calm } = g;
  const held = feel(g, ms, acts);
  if (g.hold > 0) {
    g.hold = Math.max(0, g.hold - ms);
    g.fresh = true;
    return;
  }
  g.since += ms;
  const pace = paceOf(g.n);
  if (g.phase === "cue") {
    sway(g.level, g.s, (Math.min(ms, 250) / 1000) * pace);
    if (g.since >= EARLY_MS && calm >= CALM_MS && !waits(g.level) && acts.some(tapped)) {
      open(g);
      g.fresh = false;
    }
  }
  if (g.phase === "play" || g.phase === "after") {
    // 切成小步走，慢的手機也不會穿過去
    let left = Math.min(ms, 250);
    let now = g.fresh ? [...held, ...acts] : acts;
    g.fresh = false;
    while (left > 0) {
      const d = Math.min(left, 17);
      left -= d;
      const was = g.s.end;
      step(g.level, g.s, d / 1000, pace, was === null ? now : [], LINES[g.level].why.length - 1);
      g.cues.push(...g.s.cues);
      now = [];
      if (was === null && g.s.end !== null) {
        settle(g);
        break;
      }
    }
  }
  if (g.since < lengthOf(g)) return;
  switch (g.phase) {
    case "ready":
    case "card":
      go(g, "cue");
      g.cues.push("cue");
      break;
    case "cue":
      open(g);
      g.fresh = true;
      break;
    case "after":
      if (!g.lives) {
        go(g, "done");
        break;
      }
      next(g);
      go(g, "card");
      if (g.news) g.cues.push(g.news === "faster" ? "faster" : "life");
      break;
  }
}

/** 這一關有結果了 */
function settle(g: Run) {
  go(g, "after");
  g.news = null;
  g.missed = g.s.end !== WIN;
  if (!g.missed) {
    g.n += 1;
    if (!g.passed.includes(g.level)) g.passed = [...g.passed, g.level];
    if (speedOf(g.n) > speedOf(g.n - 1)) g.news = "faster";
    if (g.n % LIFE_EVERY === 0 && g.lives < LIVES) {
      g.lives += 1;
      g.news = "life";
    }
    // 剛好同一關超過朋友：說這一句，拖鞋照樣撿
    if (g.rival !== null && g.n === g.rival + 1) g.news = "rival";
    g.cues.push("pass");
    return;
  }
  g.lives -= 1;
  g.fails = [...g.fails, { id: g.level, why: g.s.end ?? 0 }];
  g.cues.push(g.lives ? "fail" : "over");
}

// ─── 結果和分享碼 ───────────────────────────────────────
/** 撐過幾關、最後敗給誰。敗因最多帶三個，最後一個是壓垮你的那個 */
export type Shared = { n: number; fails: Fail[] };
export const MAX_N = 1295;
export const resultOf = (g: Run): Shared => ({ n: Math.min(g.n, MAX_N), fails: g.fails.slice(-3) });
export const tierIndex = (n: number) => TIERS.reduce((at, t, i) => (n >= t.from ? i : at), 0);
export const tierOf = (n: number) => TIERS[tierIndex(n)];
/** 下一個稱號。已經最高了就沒有 */
export const nextTier = (n: number) => TIERS[tierIndex(n) + 1] ?? null;

const two = (n: number) => n.toString(36).padStart(2, "0");
/** 兩個字的檢查碼。網址被截斷或改到一個字，就不會冒出一張朋友沒玩過的成績 */
const check = (s: string) => two([...s].reduce((n, ch) => (n * 37 + parseInt(ch, 36) + 1) % 1291, 7));

/** 1＝版本，兩碼檢查，兩碼關數（36 進位），再來每個敗因兩碼：哪一關、哪一種 */
export function encodeShare(s: Shared): string {
  const body = two(s.n) + s.fails.map((f) => LEVEL_IDS.indexOf(f.id).toString(36) + f.why).join("");
  return `1${check(body)}${body}`;
}
/** 網址是別人給的，每一格都要檢查 */
export function decodeShare(code: string | null): Shared | null {
  // 貼網址的時候，後面常常黏到句號或空白
  const m = /^1([0-9a-z]{2})([0-9a-z]{2})((?:[0-9a-z]\d){1,3})[^0-9a-z]*$/i.exec(code ?? "")?.map((v) => v.toLowerCase());
  if (!m || check(m[2] + m[3]) !== m[1]) return null;
  const fails: Fail[] = [];
  for (let i = 0; i < m[3].length; i += 2) {
    const id = LEVEL_IDS[parseInt(m[3][i], 36)];
    const why = Number(m[3][i + 1]);
    if (!id || why >= LINES[id].why.length) return null;
    fails.push({ id, why });
  }
  return { n: clamp(parseInt(m[2], 36), 0, MAX_N), fails };
}
