// 真人的手：從畫面跳出來（開始喊指令）算起，過一會兒才動手，手指也不會點得剛剛好。
// 規則測試直接餵給規則，瀏覽器測試換成真的 pointer 事件，兩邊用同一份。

/** 秒數都是從看到畫面算起。first 第一次看到、again 看過了；rt 等到的東西出現以後多久才按；gap 連點、pick 換地方點；v 手指一秒滑多遠；aim 點歪多少；sd 抓時機差多少秒 */
export const PEOPLE = {
  young: { first: [0.7, 1.2], again: [0.5, 0.8], rt: [0.28, 0.45], gap: [0.17, 0.22], pick: [0.24, 0.34], v: 800, aim: 9, sd: 0.055 },
  old: { first: [1.4, 1.6], again: [0.9, 1.2], rt: [0.42, 0.62], gap: [0.24, 0.31], pick: [0.36, 0.5], v: 520, aim: 13, sd: 0.085 },
};

/** r：亂數；C：規則裡的常數。回傳一個函式，每一格問它這一刻要做什麼 */
export function hand(who, r, C) {
  const P = PEOPLE[who];
  const between = ([a, b]) => a + (b - a) * r();
  const off = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());
  const near = (v) => v + off() * P.aim;
  let [turn, t, m, queue] = [-1, 0, null, []];
  const later = (d, k, x, y) => queue.push([t + d, { k, x, y }]);
  const tap = (x, y, d = 0) => {
    const [a, b] = [near(x), near(y)];
    later(d, "down", a, b);
    later(d + 0.07, "up", a, b);
  };
  /** 按住、沿著 path 滑過去，回傳要多久 */
  const drag = (path, v = P.v) => {
    let [x, y] = path[0];
    let d = 0;
    later(0, "down", x, y);
    for (const [a, b] of path.slice(1)) {
      const long = Math.hypot(a - x, b - y) / v;
      const n = Math.max(1, Math.ceil(long / 0.012));
      for (let i = 1; i <= n; i++) later(d + (long * i) / n, "move", x + ((a - x) * i) / n, y + ((b - y) * i) / n);
      [d, x, y] = [d + long, a, b];
    }
    return d;
  };
  const wait = (d) => (m.next = t + d);
  /** 看到 on 以後過 rt 秒才按得下去。最後這 0.15 秒手已經在動了，畫面變了也收不回來 */
  const sees = (on, rt) => {
    if (on) m.saw ??= t;
    else if (m.saw !== null && t - m.saw < rt - 0.15) m.saw = null;
    if (m.saw === null || t - m.saw < rt) return false;
    m.saw = null;
    return true;
  };

  const DO = {
    straw(s, g, pace) {
      const speed = C.strawSpeed(s.hard) * pace;
      let d = (Math.PI - (s.a % Math.PI)) / speed;
      if (d < 0.14) d += Math.PI / speed;
      tap(180, 220, Math.max(0, d + off() * P.sd));
      wait(d + 0.5);
    },
    truck(s) {
      // 車開到面前才丟
      if (s.bag || !sees(Math.abs(s.x - 180) < 55, m.rt * 0.6)) return;
      const [x, y, a] = [180 + off() * 14, 380 + off() * 10, off() * 0.1];
      later(drag([[x, y], [x + a * 130, y - 130]], 900) + 0.01, "up", x + a * 130, y - 130);
      wait(0.5);
    },
    hong() {
      const [x, y] = [285 + off() * 14, 300 + off() * 12];
      const to = Math.max(25, x - 235);
      const d = drag([[x, y], [to, y]]);
      later(d + 0.01, "up", to, y);
      wait(d + 0.13);
    },
    rain(s) {
      const left = s.items.filter((c) => c.got === null);
      const path = [];
      for (let at = left[0]; left.length; ) {
        left.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
        at = left.shift();
        path.push([near(at.x), near(at.y)]);
      }
      const d = drag(path);
      later(d + 0.02, "up", ...path.at(-1));
      wait(d + 0.3);
    },
    dont() {},
    lift() {
      tap(180, 384);
      wait(between(P.gap));
    },
    cup(s) {
      if (s.press) return;
      wait(drag([[near(180), 400], [near(s.x), 400]]) + 0.45);
    },
    moz(s) {
      // 看一小段，猜牠下一刻飛到哪裡
      (m.seen ??= []).push([t, s.x, s.y]);
      const p = m.seen.findLast((e) => t - e[0] >= 0.1);
      if (!p) return;
      const [vx, vy] = [(s.x - p[1]) / (t - p[0]), (s.y - p[2]) / (t - p[0])];
      if (Math.hypot(vx, vy) > 330 && t < m.start + 0.8) return;
      tap(s.x + vx * 0.18 * r(), s.y + vy * 0.18 * r(), 0.09);
      wait(0.35 + r() * 0.12);
      m.seen = [];
    },
    nail(s) {
      if (!sees(s.eyes === "shut", m.rt)) return;
      tap(180, 300);
      wait(0.6);
    },
    herb(s) {
      const from = m.at ?? { x: 180, y: 330 };
      m.at = s.leaves.filter((l) => l.got === null).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
      if (m.at) tap(m.at.x, m.at.y);
      wait(between(P.pick));
    },
    tile(s) {
      m.think ??= m.start + 0.1 + r() * 0.3;
      if (t < m.think) return;
      tap(((s.good + 0.5) * 360) / s.n, 215);
      wait(0.45);
    },
    bill(s) {
      if (!sees(s.t >= s.at, m.rt)) return;
      tap(185, 260);
      wait(0.5);
    },
    noodle(s, g, pace) {
      const rate = (1.5 / s.limit ** 0.75 + 0.02 * s.hard) * 0.86 * pace;
      if (!s.press) {
        m.slip = off() * P.sd;
        later(0, "down", 200, 300);
        wait(0.05);
      } else if (s.v >= C.NOODLE.line - rate * (0.02 - m.slip)) {
        later(0, "up", 200, 300);
        wait(0.35);
      }
    },
    typhoon(s) {
      if (!sees(s.seq[s.i] === 0, m.rt * 0.95)) return;
      tap(180, 220);
      wait(0.5);
    },
    drip(s) {
      if (!s.press) {
        m.x ??= s.x < 180 ? 250 : 110;
        later(0, "down", m.x, 350);
        return wait(0.25);
      }
      const above = s.drops.find((d) => s.t - d.born > m.rt * 0.7 && d.y < C.DRIP.head + 40 && Math.abs(d.x - m.x) < 52);
      if (!above) return;
      // 兩邊都看一眼：會不會停在別滴下面，路上會不會剛好被滴到
      const all = s.drops.filter((d) => d.y < C.DRIP.head + 60 && s.t - d.born > 0.1);
      const bad = (x) => all.reduce((n, d) => n + (Math.abs(d.x - x) < 42 ? 3 : 0) + (d !== above && (d.x - m.x) * (d.x - x) < 0 && d.y > 200 ? 2 : 0), Math.abs(x - m.x) / 400);
      const to = [-80, 80, -150, 150].map((d) => above.x + d).filter((v) => v > 36 && v < 324).sort((a, b) => bad(a) - bad(b))[0];
      const n = Math.ceil(Math.abs(to - m.x) / P.v / 0.012);
      for (let i = 1; i <= n; i++) later(0.012 * i, "move", m.x + ((to - m.x) * i) / n, 350);
      m.x = to;
      wait(n * 0.012 + 0.03);
    },
    find(s) {
      m.think ??= m.start + 0.1 + r() * 0.5;
      if (t < m.think) return;
      const p = C.SPOT(s.spots.indexOf(0));
      tap(p.x, p.y);
      wait(0.45);
    },
  };

  return (g, dt) => {
    t += dt;
    const on = g.phase === "cue" || g.phase === "play";
    if (on && g.turn !== turn) {
      // 換一關：還沒做的都不做了，按著的手指放開
      const down = queue.some(([, a]) => a.k === "up") || (m?.held ?? false);
      [turn, t] = [g.turn, 0];
      queue = down ? [[0, { k: "up", x: 180, y: 220 }]] : [];
      m = { start: between(g.seen.includes(g.level) ? P.again : P.first), rt: between(P.rt), next: 0, held: false, saw: null };
    }
    if (on && g.s.end === null && t >= m.start && t >= m.next) DO[g.level](g.s, g, 0.7 + 0.9 / g.s.limit);
    const now = queue.filter(([d]) => d <= t).sort((a, b) => a[0] - b[0]);
    queue = queue.filter((e) => !now.includes(e));
    for (const [, a] of now) m.held = a.k !== "up";
    return now.map(([, a]) => a);
  };
}
