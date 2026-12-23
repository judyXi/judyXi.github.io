// 會玩的手和不會玩的手。規則測試直接餵給規則，瀏覽器測試換成真的觸控。
// 會玩的手：看到之後要過 REACT 秒才反應得過來，跟人差不多。
import "./mini-game/ts.mjs";
const L = await import("../app/three-seconds/levels.ts");

/** 看到、想好、按下去，最快大概這麼久（秒） */
export const REACT = 0.26;
const at = (x, y) => ({ k: "down", x, y });
const up = (x, y) => ({ k: "up", x, y });
const move = (x, y) => ({ k: "move", x, y });
const tap = (x, y) => [at(x, y), up(x, y)];

/** 每關一個產生器：給它現在的狀態，它回傳這一格要做的事 */
export const GOOD = {
  // 看得到規律的東西，人會抓提前量，所以只要等剛開始看懂的那一下
  straw: (s) => (s.t > REACT && Math.abs(s.x) < 34 ? tap(180, 200) : []),
  truck: (s) => (!s.bag && s.t > REACT && Math.abs(s.x + Math.cos(s.a) * 98 * 2 * 0.2 - 180) < 50 ? [at(180, 380), move(181, 340), up(181, 330)] : []),
  hong(s, m) {
    if (s.t < REACT) return [];
    const far = 840 * (s.t - (m.t ?? s.t)); // 一秒掃過 840，兩三下。看時間算，格數少的手機也一樣快
    m.t = s.t;
    if (!s.press) return [at((m.x = 310), 260)];
    m.x -= far;
    return m.x < 60 ? [up(m.x, 260)] : [move(m.x, 260)];
  },
  rain(s, m) {
    if (s.t < REACT) return [];
    const c = s.items.find((i) => i.got === null);
    if (!c) return [];
    m.p ??= [s.items[0].x, s.items[0].y];
    const far = 960 * (s.t - (m.t ?? s.t));
    m.t = s.t;
    if (!s.press) return [at(...m.p)];
    const [dx, dy] = [c.x - m.p[0], c.y - m.p[1]];
    const k = Math.min(1, far / (Math.hypot(dx, dy) || 1));
    m.p = [m.p[0] + dx * k, m.p[1] + dy * k];
    return [move(...m.p)];
  },
  dont: () => [],
  lift(s, m) {
    if (s.t < REACT || s.t < (m.at ?? 0)) return [];
    m.at = s.t + 0.125; // 一秒八下
    return tap(180, 372);
  },
  cup(s, m) {
    if (s.t < REACT) return [];
    const far = 900 * (s.t - (m.t ?? s.t));
    m.t = s.t;
    return s.press ? [move(s.hand + Math.max(-far, Math.min(far, s.x - s.hand)), 390)] : [at(180, 390)];
  },
  moz(s, m) {
    // 瞄準牠剛剛的位置，還在附近就打
    (m.seen ??= []).push([s.x, s.y, s.t]);
    const [x, y] = m.seen.findLast((v) => s.t - v[2] > 0.14) ?? [0, 0];
    const slow = Math.hypot(x - s.x, y - s.y) < 40;
    if (s.t < REACT || !slow || s.t < (m.at ?? 0)) return [];
    m.at = s.t + 0.3;
    return tap(x, y);
  },
  nail(s, m) {
    if (s.eyes !== "shut") m.shut = undefined;
    else m.shut ??= s.t;
    return m.shut !== undefined && s.t - m.shut > REACT ? tap(180, 330) : [];
  },
  herb(s, m) {
    if (s.t < REACT || s.t < (m.at ?? 0)) return [];
    m.at = s.t + 0.2;
    const l = s.leaves.find((i) => i.got === null);
    return l ? tap(l.x, l.y) : [];
  },
  tile: (s) => (s.t > REACT + 0.25 ? tap(((s.good + 0.5) * 360) / s.n, 260) : []),
  bill: (s) => (s.t > s.at + REACT ? tap(180, 330) : []),
  noodle(s) {
    if (s.t < REACT) return [];
    if (!s.press) return [at(180, 300)];
    return s.v >= L.NOODLE.line - 0.02 ? [up(180, 300)] : [];
  },
  typhoon(s, m) {
    if (s.seq[s.i] !== 0) m.on = undefined;
    else m.on ??= s.t;
    return m.on !== undefined && s.t - m.on > REACT ? tap(180, 200) : [];
  },
  drip(s) {
    if (!s.press) return [at(180, 330)];
    // 先在心裡走一遍：走到那裡的路上會不會被滴到
    const seen = s.drops.filter((p) => s.t - p.born > 0.2 && p.y < L.DRIP.head + 60);
    const wet = (goal) => {
      let x = s.x;
      for (let t = 0; t < 0.9; t += 0.03) {
        x += Math.max(-19, Math.min(19, goal - x));
        for (const p of seen) {
          const y = p.y + Math.max(0, t - Math.max(0, L.DRIP.swell - (s.t - p.born))) * 480;
          if (y > L.DRIP.head - 24 && y < L.DRIP.head + 70 && Math.abs(p.x - x) < L.DRIP.half + 8) return true;
        }
      }
      return false;
    };
    if (!wet(s.goal)) return [];
    const spots = Array.from({ length: 29 }, (_, i) => 40 + i * 10).sort((a, b) => Math.abs(a - s.x) + Math.abs(a - 180) * 0.5 - Math.abs(b - s.x) - Math.abs(b - 180) * 0.5);
    const x = spots.find((v) => !wet(v));
    return x === undefined ? [] : [move(x, 330)];
  },
  find(s) {
    const p = L.SPOT(s.spots.indexOf(0));
    return s.t > REACT + 0.3 ? tap(p.x, p.y) : [];
  },
};

/** 每一種失敗怎麼做出來：BAD[關][號碼]。null 代表什麼都不做，等時間到 */
export const BAD = {
  straw: [(s) => (Math.abs(s.x) > 90 ? tap(180, 200) : []), null],
  // 車正要往外開的時候丟，落下來就在旁邊
  truck: [(s) => (!s.bag && Math.abs(s.x - 180) > 90 && Math.sin(s.a * 2) > 0 ? tap(180, 380) : []), null],
  hong: [null],
  rain: [null],
  dont: [(s) => (s.t > 0.6 ? tap(180, 200) : [])],
  lift: [null],
  cup: [null],
  moz: [null],
  nail: [(s) => (s.eyes === "wide" ? tap(180, 330) : []), null],
  herb: [null],
  tile: [(s) => tap((((s.good + 1) % s.n) + 0.5) * (360 / s.n), 260), null],
  bill: [() => tap(180, 330), null],
  noodle: [(s) => (s.press ? [] : [at(180, 300)]), null],
  typhoon: [(s) => (s.seq[s.i] !== 0 && s.i !== 2 && s.t - s.i * s.every > 0.2 ? tap(180, 200) : []), null],
  drip: [null],
  find: [1, 2, 3].map((k) => (s) => tap(L.SPOT(s.spots.indexOf(k)).x, L.SPOT(s.spots.indexOf(k)).y)).concat([null]),
};

const press = (key) => ({ k: "key", key });
const free = (key) => ({ k: "off", key });
const go = () => [press("go"), free("go")];
/** 只用鍵盤玩：方向鍵和空白鍵 */
export const KEYS = {
  straw: (s, m) => (GOOD.straw(s, m).length ? go() : []),
  truck: (s, m) => (GOOD.truck(s, m).length ? go() : []),
  hong(s, m) {
    if (s.t < REACT || s.t < (m.at ?? 0)) return [];
    m.at = s.t + 0.13;
    return [press("left"), free("left")];
  },
  rain(s, m) {
    if (s.t < REACT || s.t < (m.at ?? 0)) return [];
    m.at = s.t + 0.15;
    return go();
  },
  dont: () => [],
  lift: (s, m) => (GOOD.lift(s, m).length ? go() : []),
  cup(s) {
    if (s.t < REACT) return [];
    const d = s.x - s.hand;
    const want = Math.abs(d) < 24 ? 0 : Math.sign(d);
    if (want === s.dir) return [];
    return want ? [press(want < 0 ? "left" : "right")] : [free(s.dir < 0 ? "left" : "right")];
  },
  moz: (s) => (s.t > REACT && Math.hypot(s.x - L.MOZ_KEY.x, s.y - L.MOZ_KEY.y) < 70 ? go() : []),
  nail: (s, m) => (GOOD.nail(s, m).length ? go() : []),
  herb: (s, m) => (GOOD.herb(s, m).length ? go() : []),
  tile(s, m) {
    if (s.t < REACT + 0.25 || s.t < (m.at ?? 0)) return [];
    m.at = s.t + 0.15;
    return s.pick === s.good ? go() : [press("right"), free("right")];
  },
  bill: (s, m) => (GOOD.bill(s, m).length ? go() : []),
  noodle: (s) => (s.t < REACT ? [] : !s.pour ? [press("go")] : s.v >= L.NOODLE.line - 0.02 ? [free("go")] : []),
  typhoon: (s, m) => (GOOD.typhoon(s, m).length ? go() : []),
  drip(s, m) {
    // 借會玩的手想好要去哪裡，再用方向鍵走過去
    const plan = GOOD.drip({ ...s, press: true, goal: m.to ?? s.x }, m)[0];
    if (plan) m.to = plan.x;
    const d = (m.to ?? s.x) - s.x;
    const want = Math.abs(d) < 7 ? 0 : Math.sign(d);
    if (want === s.dir) return [];
    return want ? [press(want < 0 ? "left" : "right")] : [free(s.dir < 0 ? "left" : "right")];
  },
  find(s, m) {
    if (s.t < REACT + 0.3 || s.t < (m.at ?? 0)) return [];
    m.at = s.t + 0.15;
    const cat = s.spots.indexOf(0);
    return s.pick === cat ? go() : s.pick % 3 === cat % 3 ? [press("up"), free("up")] : [press("right"), free("right")];
  },
};
