// 擺好姿勢的一格畫面，給結果卡和收集冊用。同一種失敗，每個人看到的都一樣。
import { seeded } from "./game";
import { WIN, begin, type Base, type LevelId, type States } from "./levels";
import { LINES } from "./lines";

type Poser<S> = (s: S, why: number | null) => void;
const POSES: { [K in LevelId]: Poser<States[K]> } = {
  straw: (s, w) => (s.x = w === 0 ? 118 : -26),
  truck(s, w) {
    s.x = w === 0 ? 112 : 196;
    if (w === 0) s.bag = { x: 262, y: 164, vx: 0 };
  },
  hong: (s, w) => (s.p = w === null ? 0.52 : 0),
  rain: () => {},
  dont: (s) => (s.shown = 4),
  lift: (s) => (s.open = 0.55),
  cup(s, w) {
    Object.assign(s, { x: 276, hand: 122, wait: w === null ? 9 : 0.5, y: w === null ? s.y : 418, spin: 1 });
  },
  moz: (s) => Object.assign(s, { a: 4.32, x: 214, y: 196 }),
  nail: (s, w) => (s.eyes = w === null ? "shut" : "wide"),
  herb: () => {},
  tile: (s, w) => (s.stepped = w === 0 ? (s.good + 1) % s.n : null),
  // 兩種都是阿姨搶走了，差在手有沒有黏在魚上
  bill: (s, w) => Object.assign(s, { at: 1, gone: 1.5, menu: null, slap: w === 0 ? 1.2 : -9 }),
  noodle: (s, w) => Object.assign(s, { v: w === 0 ? 0.85 : w === 1 ? 0.3 : 0.5, pour: w === null }),
  typhoon: (s, w) => Object.assign(s, { seq: [w === null ? 0 : w === 0 ? 1 : 3], every: 9, i: 0 }),
  drip: (s, w) => (s.drops = w === null ? [{ x: 236, born: 0, y: 214 }] : []),
  find(s, w) {
    s.spots = [1, 3, 2, 1, 0, 1];
    s.hit = w === null || w > 2 ? null : [0, 2, 1][w];
  },
};

/** why 是哪一種失敗；null 是還在玩的樣子 */
export function posed(id: LevelId, why: number | null): Base {
  const s = begin(id, seeded(11), 3, 0);
  s.t = 1.35;
  (POSES[id] as unknown as Poser<Base>)(s, why);
  if (why !== null && why !== WIN && why < LINES[id].why.length) {
    s.end = why;
    s.after = id === "bill" ? 0.14 : id === "cup" ? 0.24 : id === "nail" && why === 1 ? 0.12 : 0.42;
  }
  return s;
}
