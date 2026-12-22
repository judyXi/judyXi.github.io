// 測試用的「神準玩家」：看得到每塊肉的形狀，算出要從哪裡劃到哪裡才最公平。
import "./cat-can-ts.mjs";
const { areaOf, centerOf, cut } = await import("../app/cat-can/slice.ts");
const { fairness, swipe } = await import("../app/cat-can/game.ts");

const [C, R] = [200, 197];
/** 角度 deg、往右下偏 off 的那條線，兩頭收在盤子裡 */
function line(deg, off) {
  const [dx, dy] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const half = Math.sqrt(Math.max(4, R * R - off * off));
  const [x, y] = [C - dy * off, C + dx * off];
  return [[x - dx * half, y - dy * half], [x + dx * half, y + dy * half]];
}
/** 手抖的方向，單位是盤子的一格 */
const SHAKE = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]];
/** 線的一邊有多少肉 */
function below(meat, deg, off) {
  const [dx, dy] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const far = [[C - dy * off - dx * 600, C + dx * off - dy * 600], [C - dy * off + dx * 600, C + dx * off + dy * 600]];
  return cut([meat], far[0], far[1], 0).pieces.reduce((s, p) => {
    const c = centerOf(p);
    return s + ((c[0] - C) * -dy + (c[1] - C) * dx < off ? areaOf(p) : 0);
  }, 0);
}

/** 這一盤要劃哪幾刀。只看一整塊還沒切的時候。goals 是每刀左邊要留多少（0–1），不給就平分 */
export function plan(g, goals) {
  const n = g.diners.length;
  const want = goals ?? Array.from({ length: n - 1 }, (_, i) => (i + 1) / n);
  const [meat] = g.pieces;
  const all = areaOf(meat);
  let best = null;
  let spare = null;
  for (let deg = 0; deg < 180; deg += 10) {
    const strokes = want.map((w, i) => {
      let [lo, hi] = [-200, 200];
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (below(meat, deg, mid) < all * w) lo = mid;
        else hi = mid;
      }
      // 每切一刀，右邊那塊會往外挪 5 格
      return line(deg, (lo + hi) / 2 + 5 * i);
    });
    let sim = g;
    for (const [a, b] of strokes) sim = swipe(sim, g.run, a, b);
    if (sim.phase !== "serve") continue;
    const got = sim.served.shares.map((s) => s.grams / 120);
    const target = goals ? [...want, 1].map((w, i) => w - (want[i - 1] ?? 0)).sort() : null;
    const score = target ? 1 - [...got].sort().reduce((s, x, i) => s + Math.abs(x - target[i]), 0) : fairness([sim.served]) / 100;
    // 剛好擦過凹口的線，手抖不到一格就會多切下一小塊、提早上桌。這種切法不要選
    const steady = SHAKE.every(([x, y]) => {
      let s = g;
      for (const [a, b] of strokes) s = swipe(s, g.run, [a[0] + x, a[1] + y], [b[0] + x, b[1] + y]);
      return s.phase === "serve" && Math.min(...s.served.shares.map((q) => q.grams)) > Math.min(...sim.served.shares.map((q) => q.grams)) - 4;
    });
    if (!steady && deg < 170) {
      spare ??= { score, strokes, served: sim.served };
      continue;
    }
    if (!best || score > best.score) best = { score, strokes, served: sim.served };
    if (best.score > 0.995) break;
  }
  return best ?? spare;
}
