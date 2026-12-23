// 十六關的規則。只算數字，不碰畫面，所以測試可以直接跑。
// 每一關都在 360×440 的格子裡，左上角是 (0, 0)。

export const BOX = { w: 360, h: 440 } as const;
export const LEVEL_IDS = [
  "straw", "truck", "hong", "rain", "dont", "lift", "cup", "moz", "nail", "herb", "tile", "bill", "noodle", "typhoon", "drip", "find",
] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

export type Rand = () => number;
export type Key = "left" | "right" | "up" | "go";
/** 玩家做的事。座標是格子裡的位置；key 是按下鍵盤，off 是放開 */
export type Act = { k: "down" | "move" | "up"; x: number; y: number } | { k: "key"; key: Key } | { k: "off"; key: Key };

export const WIN = -1;
/** 每一關都有的狀態。end：null 還沒結束、WIN 過了、其他數字是第幾種失敗 */
export type Base = {
  /** 開始了幾秒、結束後過了幾秒 */
  t: number;
  after: number;
  end: number | null;
  /** 這一關有幾秒、難度 0～3 */
  limit: number;
  hard: number;
  /** 手指按著沒 */
  press: boolean;
  /** 上一次手指的位置 */
  px: number;
  py: number;
  /** 鍵盤：往哪邊移、有沒有用過 */
  dir: number;
  keys: boolean;
  /** 這一格要響的聲音 */
  cues: string[];
};
type Def<S extends Base> = {
  /** 什麼都不做，時間到算過 */
  quiet?: true;
  /** 要等時機的關：還在喊指令就按的不算，也不會因此提早開始 */
  wait?: true;
  /** 還在喊指令就先按住的手指，開始以後接著算。any：從上一關一直按著的也算；new：看到這一關才按的才算 */
  grip?: "any" | "new";
  /** 還在喊指令，東西就已經在動了。照著畫面抓時機才抓得準 */
  sway?: (s: S, dt: number) => void;
  /** 時間到的那一刻，已經做到一半的怎麼算：wait 等它落地，WIN 算過 */
  bell?: (s: S) => "wait" | typeof WIN | null;
  begin: (r: Rand, b: Base) => S;
  step: (s: S, dt: number, acts: readonly Act[]) => void;
};

const TAU = Math.PI * 2;
/** 第一關有幾秒 */
export const SPAN = 3;
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const near = (x: number, y: number, a: number, b: number, r: number) => (x - a) ** 2 + (y - b) ** 2 < r * r;
const win = (s: Base, cue?: string) => {
  if (s.end !== null) return;
  s.end = WIN;
  if (cue) s.cues.push(cue);
};
const lose = (s: Base, why: number, cue?: string) => {
  if (s.end !== null) return;
  s.end = why;
  if (cue) s.cues.push(cue);
};
/** 按一下畫面，或按空白鍵 */
export const tapped = (a: Act) => a.k === "down" || (a.k === "key" && a.key === "go");
const pick = (r: Rand, n: number) => Math.min(n - 1, Math.floor(r() * n));

// ─── 戳珍奶 ─────────────────────────────────────────────
export type Straw = Base & { a: number; x: number };
/** 看起來在封膜上面就戳得破；碰到杯緣才會折到 */
export const STRAW = { swing: 138, film: 78, lid: 92 } as const;
/** 吸管晃多快。第一次看到要跟得上，後面再快起來 */
export const strawSpeed = (hard: number) => 3.3 + hard * 0.6;
const straw: Def<Straw> = {
  begin(r, b) {
    const a = r() * TAU;
    return { ...b, a, x: Math.sin(a) * STRAW.swing };
  },
  sway(s, dt) {
    s.a += dt * strawSpeed(s.hard);
    s.x = Math.sin(s.a) * STRAW.swing;
  },
  step(s, dt, acts) {
    if (s.end !== null) return;
    straw.sway!(s, dt);
    if (!acts.some(tapped)) return;
    if (Math.abs(s.x) < STRAW.film) win(s, "poke");
    else lose(s, 0, "snap");
  },
};

// ─── 追垃圾車 ───────────────────────────────────────────
export type Truck = Base & { a: number; x: number; bag: { x: number; y: number; vx: number } | null };
export const TRUCK = { bagY: 372, inY: 164, half: 88, swing: 98, fly: 980 } as const;
const truck: Def<Truck> = {
  grip: "new",
  begin(r, b) {
    const a = r() * TAU;
    return { ...b, a, x: 180 + Math.sin(a) * TRUCK.swing, bag: null };
  },
  sway(s, dt) {
    s.a += dt * (1.6 + s.hard * 0.22);
    s.x = 180 + Math.sin(s.a) * TRUCK.swing;
  },
  // 丟出去了就等它落地，不會飛到一半說你沒丟
  bell: (s) => (s.bag ? "wait" : null),
  step(s, dt, acts) {
    truck.sway!(s, dt);
    if (!s.bag && s.end === null) {
      let [x, y] = [s.px, s.py];
      for (const a of acts) {
        if (a.k === "down") [x, y] = [a.x, a.y];
        const [dx, dy] = a.k === "move" || a.k === "up" ? [a.x - x, y - a.y] : [0, 0];
        const go = (a.k === "move" && dy > 26) || a.k === "up" || (a.k === "key" && (a.key === "go" || a.key === "up"));
        if (!go) continue;
        // 拇指往上滑本來就會有點歪，差一點點當成直的
        const lean = dy > 10 ? dx / dy : 0;
        s.bag = { x: 180, y: TRUCK.bagY, vx: Math.abs(lean) < 0.35 ? 0 : clamp(lean, -0.8, 0.8) };
        s.cues.push("throw");
        break;
      }
    }
    const g = s.bag;
    if (!g) return;
    if (s.end === WIN) {
      g.x += (s.x - g.x) * Math.min(1, dt * 16);
      return;
    }
    if (s.end !== null) return;
    g.y -= TRUCK.fly * dt;
    g.x += g.vx * TRUCK.fly * dt;
    if (g.y > TRUCK.inY) return;
    if (Math.abs(g.x - s.x) < TRUCK.half) win(s, "thud");
    else lose(s, 0, "thud");
  },
};

// ─── 推紅包 ─────────────────────────────────────────────
/** talk：四句話各講哪一種說法 */
export type Hong = Base & { p: number; said: number; talk: number[] };
export const TALKS = 3;
const hong: Def<Hong> = {
  grip: "any",
  begin: (r, b) => ({ ...b, p: 0.3, said: 0, talk: Array.from({ length: 4 }, () => pick(r, TALKS)) }),
  step(s, dt, acts) {
    if (s.end !== null) {
      s.p = s.end === WIN ? Math.min(1.12, s.p + dt * 0.6) : Math.max(0, s.p - dt * 1.6);
      return;
    }
    const before = s.p;
    let x = s.px;
    for (const a of acts) {
      if (a.k === "down") {
        s.p += 0.02;
        x = a.x;
      } else if (a.k === "move") {
        if (a.x < x) s.p += (x - a.x) / 430;
        x = a.x;
      } else if (a.k === "key" && (a.key === "left" || a.key === "go")) s.p += 0.15;
    }
    for (const mark of [0.5, 0.75]) {
      if (before < mark && s.p >= mark && s.said < 2) {
        s.said += 1;
        s.cues.push("push");
      }
    }
    s.p = Math.max(0.1, s.p - dt * (0.18 + s.hard * 0.05));
    if (s.p >= 1) win(s, "push");
  },
};

// ─── 收衣服 ─────────────────────────────────────────────
export type Cloth = { x: number; y: number; kind: number; got: number | null };
export type Rain = Base & { items: Cloth[] };
/** 用手指一路掃過去，掃得快也不會漏 */
function swept(s: Base, acts: readonly Act[], hit: (x: number, y: number) => void) {
  let [x, y, on] = [s.px, s.py, s.press];
  for (const a of acts) {
    if (a.k === "key" || a.k === "off") continue;
    if (a.k === "down") {
      on = true;
      hit(a.x, a.y);
    } else if (a.k === "move" && on) {
      const n = Math.max(1, Math.ceil(Math.hypot(a.x - x, a.y - y) / 18));
      for (let i = 1; i <= n; i++) hit(x + ((a.x - x) * i) / n, y + ((a.y - y) * i) / n);
    } else on = false;
    [x, y] = [a.x, a.y];
  }
}
const rain: Def<Rain> = {
  grip: "any",
  begin(r, b) {
    const top = 3;
    const low = 2 + Math.min(1, b.hard);
    const kinds = [0, 1, 2, 3, 4, 0].sort(() => r() - 0.5);
    const row = (n: number, y: number, from: number) =>
      Array.from({ length: n }, (_, i) => ({ x: 180 + (i - (n - 1) / 2) * 112 + (r() - 0.5) * 14, y, kind: kinds[from + i], got: null }));
    return { ...b, items: [...row(top, 88, 0), ...row(low, 250, top)] };
  },
  step(s, _, acts) {
    if (s.end !== null) return;
    const take = (c: Cloth) => {
      if (c.got !== null) return;
      c.got = s.t;
      s.cues.push("cloth");
    };
    swept(s, acts, (x, y) => s.items.forEach((c) => Math.abs(c.x - x) < 46 && Math.abs(c.y - y) < 62 && take(c)));
    for (const a of acts) {
      const next = s.items.find((c) => c.got === null);
      if (a.k === "key" && a.key === "go" && next) take(next);
    }
    if (s.items.every((c) => c.got !== null)) win(s);
  },
};

// ─── 不回訊息 ───────────────────────────────────────────
/** says：老闆這次傳哪幾句；bye：最後那一句 */
export type Dont = Base & { shown: number; says: number[]; bye: number };
export const DONT_EVERY = 0.13;
/** 老闆有幾種句子、最後那一句有幾種 */
export const CHATS = 12;
export const BYES = 3;
const dont: Def<Dont> = {
  quiet: true,
  wait: true,
  begin(r, b) {
    const rest = Array.from({ length: CHATS - 1 }, (_, i) => i + 1);
    const says = [0];
    while (says.length < 6) says.push(...rest.splice(pick(r, rest.length), 1));
    return { ...b, shown: 0, says, bye: pick(r, BYES) };
  },
  step(s, _, acts) {
    if (s.end !== null) return;
    const n = Math.min(6, 1 + Math.floor(s.t / (s.limit * DONT_EVERY)));
    if (n > s.shown) s.cues.push("msg");
    s.shown = n;
    // 上一關還在連點的手，先放過
    if (s.t > 0.35 && acts.some((a) => a.k === "down" || a.k === "key")) lose(s, 0);
  },
};

// ─── 關電梯 ─────────────────────────────────────────────
export type Lift = Base & { open: number; hit: number };
const lift: Def<Lift> = {
  begin: (_, b) => ({ ...b, open: 0.94, hit: -9 }),
  step(s, dt, acts) {
    if (s.end !== null) {
      s.open = s.end === WIN ? 0 : Math.min(1, s.open + dt * 2.4);
      return;
    }
    for (const a of acts) {
      if (!tapped(a)) continue;
      // 時間越短，一下關越多。不然後面要一秒按八下，人的手做不到
      s.open -= 0.155 * (SPAN / s.limit) ** 0.75;
      s.hit = s.t;
      s.cues.push("press");
    }
    if (s.open <= 0) {
      s.open = 0;
      return win(s, "ding");
    }
    s.open = Math.min(0.94, s.open + dt * 0.1);
  },
};

// ─── 接杯子 ─────────────────────────────────────────────
export type Cup = Base & { x: number; y: number; vy: number; wait: number; hand: number; spin: number };
export const CUP = { table: 170, floor: 418, catchY: 366, half: 62 } as const;
const cup: Def<Cup> = {
  grip: "any",
  begin(r, b) {
    const x = r() < 0.5 ? 62 + r() * 56 : 242 + r() * 56;
    return { ...b, x, y: CUP.table, vy: 0, wait: b.limit * (0.2 + r() * 0.16), hand: 180, spin: r() < 0.5 ? -1 : 1 };
  },
  step(s, dt, acts) {
    if (s.end === null) {
      for (const a of acts) if (a.k === "down" || a.k === "move") s.hand = clamp(a.x, 40, 320);
      s.hand = clamp(s.hand + s.dir * 560 * dt, 40, 320);
    }
    if (s.t < s.wait || s.end === WIN) return;
    if (!s.vy) s.cues.push("slip");
    s.vy += (980 + s.hard * 160) * dt;
    s.y = Math.min(CUP.floor, s.y + s.vy * dt);
    if (s.end !== null) return;
    if (s.y >= CUP.catchY && s.y < CUP.catchY + 36 && Math.abs(s.x - s.hand) < CUP.half) {
      s.y = CUP.catchY;
      win(s, "soft");
    } else if (s.y >= CUP.floor) lose(s, 0, "crash");
  },
};

// ─── 打蚊子 ─────────────────────────────────────────────
export type Moz = Base & { a: number; x: number; y: number; slaps: { x: number; y: number; at: number }[] };
export const MOZ_KEY = { x: 180, y: 215, r: 92 } as const;
/** 手掌多大 */
const PALM = 58;
export const mozAt = (a: number) => ({
  x: 180 + Math.sin(a * 2.1) * 112 + Math.sin(a * 7.3) * 14,
  y: 215 + Math.cos(a * 2.7) * 128 + Math.cos(a * 8.1) * 10,
});
const moz: Def<Moz> = {
  begin(r, b) {
    const a = r() * 40;
    return { ...b, a, ...mozAt(a), slaps: [] };
  },
  sway(s, dt) {
    s.a += dt * (1 + s.hard * 0.12);
    Object.assign(s, mozAt(s.a));
  },
  step(s, dt, acts) {
    if (s.end === WIN) return;
    moz.sway!(s, dt);
    if (s.end !== null) return;
    for (const a of acts) {
      if (!tapped(a)) continue;
      const key = a.k === "key";
      const [x, y] = "x" in a ? [a.x, a.y] : [MOZ_KEY.x, MOZ_KEY.y];
      if (near(x, y, s.x, s.y, key ? MOZ_KEY.r : PALM)) {
        s.slaps.push({ x: s.x, y: s.y, at: s.t });
        return win(s, "slap");
      }
      s.slaps.push({ x, y, at: s.t });
      s.cues.push("miss");
    }
  },
};

// ─── 剪貓指甲 ───────────────────────────────────────────
export type Eyes = "wide" | "half" | "shut";
export type Nail = Base & { plan: { eyes: Eyes; until: number }[]; eyes: Eyes };
/** 眼睛一睜開就剪下去的，手其實是閉著的時候動的，算牠還在睡 */
const NAIL_LATE = 0.12;
const eyesAt = (s: Nail, t: number) => s.plan.find((p) => t < p.until)?.eyes ?? "wide";
const nail: Def<Nail> = {
  wait: true,
  begin(r, b) {
    const k = Math.max(0.7, b.limit / SPAN);
    const plan: Nail["plan"] = [];
    let at = 0;
    const add = (eyes: Eyes, d: number) => plan.push({ eyes, until: (at += d) });
    for (let i = 0; at < b.limit + 1; i++) {
      add("wide", k * (i ? 0.4 + r() * 0.2 : 0.35 + r() * 0.45));
      // 後面會騙人：眼睛瞇一下又睜開。剩下的時間不夠牠睡著，就不騙
      if (!i && b.hard && r() < 0.5 && at + k * 0.74 < b.limit - 0.75) {
        add("half", k * 0.2);
        add("wide", k * 0.3);
      }
      add("half", k * 0.24);
      add("shut", Math.max(0.56, k * (0.74 - b.hard * 0.05)));
    }
    return { ...b, plan, eyes: "wide" };
  },
  step(s, _, acts) {
    if (s.end !== null) return;
    s.eyes = eyesAt(s, s.t);
    if (!acts.some(tapped)) return;
    if (s.eyes === "shut" || eyesAt(s, s.t - NAIL_LATE) === "shut") win(s, "snip");
    else lose(s, 0, "kick");
  },
};

// ─── 挑香菜 ─────────────────────────────────────────────
export type Leaf = { x: number; y: number; turn: number; got: number | null };
export type Herb = Base & { leaves: Leaf[] };
export const BOWL = { x: 180, y: 226, r: 158 } as const;
const herb: Def<Herb> = {
  grip: "any",
  begin(r, b) {
    const leaves: Leaf[] = [];
    // 最後那段只剩一秒半，手只來得及挑四片
    const want = [4, 4, 5, 4][b.hard] ?? 4;
    for (let gap = 74; leaves.length < want; gap *= 0.995) {
      const [a, d] = [r() * TAU, Math.sqrt(r()) * 104];
      const [x, y] = [BOWL.x + Math.cos(a) * d, BOWL.y + Math.sin(a) * d];
      if (leaves.every((l) => !near(l.x, l.y, x, y, gap))) leaves.push({ x, y, turn: r() * TAU, got: null });
    }
    return { ...b, leaves };
  },
  step(s, _, acts) {
    if (s.end !== null) return;
    const pluck = (l: Leaf | undefined) => {
      if (!l) return;
      l.got = s.t;
      s.cues.push("pluck");
    };
    // 一片一片點、一路滑過去，都算挑到。手指蓋到兩片就拿近的那片
    swept(s, acts, (x, y) => {
      const far = (l: Leaf) => Math.hypot(l.x - x, l.y - y);
      pluck(s.leaves.filter((l) => l.got === null && far(l) < 40).sort((p, q) => far(p) - far(q))[0]);
    });
    for (const a of acts) if (a.k === "key" && a.key === "go") pluck(s.leaves.find((l) => l.got === null));
    if (s.leaves.every((l) => l.got !== null)) win(s);
  },
};

// ─── 踩地磚 ─────────────────────────────────────────────
/** drag：手指捏著拖鞋，還沒放到磚上 */
export type Tile = Base & { n: number; good: number; pick: number; stepped: number | null; wob: number[]; drag: boolean };
/** 能踩的那一排在哪裡 */
const ROW = { top: 96, bottom: 326 } as const;
const tile: Def<Tile> = {
  begin(r, b) {
    const n = b.hard >= 2 ? 4 : 3;
    return { ...b, n, good: pick(r, n), pick: 0, stepped: null, wob: Array.from({ length: n }, () => r() * TAU), drag: false };
  },
  step(s, _, acts) {
    if (s.end !== null) return;
    /** 手指在哪一塊上面。旁邊那些磚、拖鞋自己站的地方，都不算踩下去 */
    const under = (a: { x: number; y: number }) =>
      a.y > ROW.top && a.y < ROW.bottom && a.x > -16 && a.x < BOX.w + 16 ? clamp(Math.floor((a.x / BOX.w) * s.n), 0, s.n - 1) : null;
    for (const a of acts) {
      let i: number | null = null;
      if (a.k === "down") {
        i = under(a);
        s.drag = i === null && a.y >= ROW.bottom;
      } else if (a.k === "up") {
        if (s.drag) i = under(a);
        s.drag = false;
      } else if (a.k === "key") {
        if (a.key === "left") s.pick = Math.max(0, s.pick - 1);
        else if (a.key === "right") s.pick = Math.min(s.n - 1, s.pick + 1);
        else i = s.pick;
      }
      if (i === null) continue;
      s.stepped = i;
      return i === s.good ? win(s, "step") : lose(s, 0, "splash");
    }
  },
};

// ─── 搶帳單 ─────────────────────────────────────────────
/** menu：先送來的菜單，看清楚再搶。slap、stuck：太早拍下去，手黏在魚上到什麼時候 */
export type Bill = Base & { at: number; gone: number; menu: { from: number; to: number } | null; slap: number; stuck: number };
const bill: Def<Bill> = {
  wait: true,
  begin(r, b) {
    const fake = b.hard > 0 && r() < 0.5;
    const at = Math.max(b.limit * (0.2 + r() * 0.28), fake ? 0.86 : 0);
    return { ...b, at, gone: at + Math.max(0.56, 0.8 - b.hard * 0.07), menu: fake ? { from: at - 0.74, to: at - 0.22 } : null, slap: -9, stuck: -9 };
  },
  step(s, dt, acts) {
    if (s.end !== null) return;
    for (const on of [s.at, s.menu?.from ?? -1]) if (s.t >= on && s.t - dt < on) s.cues.push("paper");
    for (const a of acts) {
      if (!tapped(a)) continue;
      if (s.t < s.at) {
        // 帳單還沒來就拍，手會黏在魚上一下子，拔出來還搶得到
        [s.slap, s.stuck] = [s.t, s.t + 0.42];
        s.cues.push("miss");
      } else if (s.t < s.stuck) s.stuck = s.t + 0.3; // 一直亂拍就一直黏著
      else return win(s, "grab");
    }
    if (s.t >= s.gone) lose(s, s.stuck > s.gone - 0.15 ? 0 : 1, "grab");
  },
};

// ─── 泡泡麵 ─────────────────────────────────────────────
export type Noodle = Base & { v: number; pour: boolean; sung: number };
export const NOODLE = { line: 0.74, slack: 0.095 } as const;
const noodle: Def<Noodle> = {
  grip: "new",
  // 時間到的那一刻水剛好在線上，手還沒放開也算
  bell: (s) => (s.v >= NOODLE.line - NOODLE.slack ? WIN : null),
  begin: (_, b) => ({ ...b, v: 0, pour: false, sung: 0 }),
  step(s, dt, acts) {
    if (s.end !== null) {
      s.pour = false;
      return;
    }
    let stop = false;
    for (const a of acts) {
      if (tapped(a)) s.pour = true;
      else if (a.k === "up" || (a.k === "off" && a.key === "go")) {
        if (s.pour) stop = true;
        s.pour = false;
      }
    }
    // 時間越短倒得越快，剩下的時間都一樣剛好
    if (s.pour || stop) s.v += dt * (1.5 / s.limit ** 0.75 + 0.02 * s.hard) * 0.86;
    if (s.pour && s.t - s.sung > 0.11) {
      s.sung = s.t;
      s.cues.push("pour");
    }
    if (s.v > NOODLE.line + NOODLE.slack) lose(s, 0, "splash");
    else if (stop && s.v >= NOODLE.line - NOODLE.slack) win(s);
  },
};

// ─── 等颱風假 ───────────────────────────────────────────
/** seq 裡的 0 是「放假」，其他是別的公告 */
export type Typhoon = Base & { seq: number[]; every: number; i: number };
/** 剛翻過去這麼久以內按的，手是看到「放假」才動的，算有按到 */
const FLIP_LATE = 0.16;
/** 公告有幾種。最後一種「不放假」，會看了才放進來 */
export const BOARDS = 6;
const typhoon: Def<Typhoon> = {
  wait: true,
  begin(r, b) {
    const every = Math.max(0.48, b.limit / 4.8);
    const first = 1 + pick(r, 2);
    const again = first + 2 + (first === 1 ? pick(r, 2) : 0);
    const kinds = BOARDS - (b.hard ? 1 : 2);
    const seq = Array.from({ length: 12 }, (_, i) => (i === first || (i >= again && (i - again) % 3 === 0) ? 0 : 1 + pick(r, kinds)));
    // 連著兩張一樣就看不出來有翻
    for (let i = 1; i < seq.length; i++) if (seq[i] && seq[i] === seq[i - 1]) seq[i] = (seq[i] % kinds) + 1;
    return { ...b, seq, every, i: 0 };
  },
  step(s, _, acts) {
    if (s.end !== null) return;
    const i = Math.floor(s.t / s.every);
    if (i > s.i) s.cues.push("flip");
    s.i = i;
    if (!acts.some(tapped)) return;
    const late = s.t - i * s.every < FLIP_LATE && i > 0 && s.seq[i - 1] === 0;
    if (late) s.i = i - 1;
    if (s.seq[s.i] === 0) win(s, "press");
    else lose(s, 0, "press");
  },
};

// ─── 躲冷氣水 ───────────────────────────────────────────
export type Drop = { x: number; born: number; y: number };
export type Drip = Base & { x: number; goal: number; drops: Drop[]; next: number; r: Rand };
export const DRIP = { top: 104, head: 300, swell: 0.4, half: 34 } as const;
const drip: Def<Drip> = {
  quiet: true,
  grip: "any",
  begin: (r, b) => ({ ...b, x: 180, goal: 180, drops: [], next: Math.min(0.3, b.limit * 0.1), r }),
  step(s, dt, acts) {
    // 過了就不會再滴到。還在半空中的收掉，免得畫面看起來像被滴到
    if (s.end === WIN) s.drops = s.drops.filter((d) => d.y > DRIP.head + 60);
    if (s.end !== null && s.end !== WIN) return;
    if (s.end === null) {
      for (const a of acts) if (a.k === "down" || a.k === "move") s.goal = clamp(a.x, 34, 326);
      if (s.dir) s.goal = clamp(s.x + s.dir * 40, 34, 326);
      // 方向鍵一放開就停，不會再滑出去
      else if (acts.some((a) => a.k === "off")) s.goal = s.x;
      s.x += clamp(s.goal - s.x, -640 * dt, 640 * dt);
      if (s.t >= s.next && s.t < s.limit - 0.5) {
        // 專門滴你站的地方。幾乎正對頭頂，要往哪邊閃自己決定，不會被逼回剛剛那滴下面
        s.drops.push({ x: clamp(s.x + (s.r() - 0.5) * 20, 30, 330), born: s.t, y: DRIP.top });
        s.next = s.t + 0.64 - s.hard * 0.05;
        s.cues.push("drip");
      }
    }
    for (const d of s.drops) {
      if (s.t - d.born < DRIP.swell && s.end === null) continue;
      d.y += 470 * dt;
      if (s.end === null && d.y > DRIP.head - 8 && d.y < DRIP.head + 60 && Math.abs(d.x - s.x) < DRIP.half) lose(s, 0, "splash");
    }
  },
};

// ─── 找貓 ───────────────────────────────────────────────
/** 0 貓、1 安全帽、2 盆栽、3 珍奶 */
export type Find = Base & { spots: number[]; pick: number; hit: number | null };
export const SPOT = (i: number) => ({ x: 66 + (i % 3) * 114, y: i < 3 ? 128 : 322 });
const find: Def<Find> = {
  begin(r, b) {
    const spots = [0, 1, 2, 3, 1, 1 + Math.floor(r() * 3)];
    for (let i = 5; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    return { ...b, spots, pick: 0, hit: null };
  },
  step(s, _, acts) {
    if (s.end !== null) return;
    for (const a of acts) {
      let i: number | null = null;
      if (a.k === "down") {
        const k = [0, 1, 2, 3, 4, 5].find((n) => Math.abs(SPOT(n).x - a.x) < 57 && Math.abs(SPOT(n).y - a.y) < 92);
        i = k ?? null;
      } else if (a.k === "key") {
        if (a.key === "left") s.pick = (s.pick + 5) % 6;
        else if (a.key === "right") s.pick = (s.pick + 1) % 6;
        else if (a.key === "up") s.pick = (s.pick + 3) % 6;
        else i = s.pick;
      }
      if (i === null) continue;
      s.hit = i;
      return s.spots[i] === 0 ? win(s, "meow") : lose(s, s.spots[i] - 1, "miss");
    }
  },
};

const DEFS = { straw, truck, hong, rain, dont, lift, cup, moz, nail, herb, tile, bill, noodle, typhoon, drip, find };
export type States = { [K in LevelId]: ReturnType<(typeof DEFS)[K]["begin"]> };

const defOf = (id: LevelId) => DEFS[id] as unknown as Def<Base>;
export const isQuiet = (id: LevelId) => !!defOf(id).quiet;
/** 要等時機的關，還在喊指令就按的不算 */
export const waits = (id: LevelId) => !!defOf(id).wait;
export const gripOf = (id: LevelId) => defOf(id).grip ?? null;
export function begin(id: LevelId, r: Rand, limit: number, hard: number): Base {
  return DEFS[id].begin(r, { t: 0, after: 0, end: null, limit, hard, press: false, px: 0, py: 0, dir: 0, keys: false, cues: [] });
}
/** 還在喊指令，時間還沒開始算，該動的先動 */
export const sway = (id: LevelId, s: Base, dt: number) => defOf(id).sway?.(s, dt);

/** 往前走 dt 秒。pace 是東西動得多快。timeout 是時間到的時候算哪一種失敗 */
export function step(id: LevelId, s: Base, dt: number, pace: number, acts: readonly Act[], timeout: number) {
  s.cues = [];
  if (s.end !== null) s.after += dt;
  else s.t += dt;
  for (const a of acts) {
    if (a.k !== "key" && a.k !== "off") continue;
    if (a.key === "left" || a.key === "right") {
      const d = a.key === "left" ? -1 : 1;
      s.dir = a.k === "key" ? d : s.dir === d ? 0 : s.dir;
    }
    if (a.k === "key") s.keys = true;
  }
  // 上一關按下去的手指，在這一關滑動或放開都不算
  let on = s.press;
  const mine = acts.filter((a) => {
    const was = on;
    if (a.k === "down" || a.k === "up") on = a.k === "down";
    return was || (a.k !== "move" && a.k !== "up");
  });
  const def = defOf(id);
  def.step(s, dt * (s.end === null ? pace : 1), mine);
  for (const a of mine) {
    if (a.k === "key" || a.k === "off") continue;
    // 丟垃圾要量從哪裡開始滑，手指移動的時候先不更新
    if (a.k !== "move" || id !== "truck") [s.px, s.py] = [a.x, a.y];
    if (a.k !== "move") s.press = a.k === "down";
  }
  if (s.end !== null || s.t < s.limit) return;
  const late = def.bell?.(s) ?? null;
  if (late !== "wait") s.end = late ?? (def.quiet ? WIN : timeout);
}
/** 手離開了，但不是玩家自己放的（暫停、來電）。當成沒碰過，不會把垃圾丟出去 */
export function letGo(s: Base) {
  s.press = false;
  s.dir = 0;
  if ("pour" in s) s.pour = false;
  if ("drag" in s) s.drag = false;
}
