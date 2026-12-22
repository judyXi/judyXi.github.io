// 罐頭肉倒出來的樣子。一格一格的座標，中心在 (0,0)，大小最後會統一。
// 加一個新形狀：在 SHAPES 加一筆，level 越大越後面出現。
import { areaOf, makePiece, smooth, type Piece, type Pt, type Ring } from "./slice";

/** 盤子的座標：400×400，肉放中間 */
export const PLATE = 400;
/** 肉不會超出這個半徑 */
const REACH = 158;
/** 每塊肉看起來差不多大 */
const AREA = 47000;

export type Shape = {
  id: string;
  /** 記仇簿上怎麼叫這塊肉 */
  name: string;
  /** 1 好對半分、2 有點歪、3 很怪 */
  level: 1 | 2 | 3;
  outer: Ring;
  holes?: Ring[];
  /** 可以轉幾度（正負）。看得出上下的東西少轉一點 */
  turn: number;
  /** 可不可以左右翻 */
  flip?: boolean;
};

const oval = (rx: number, ry: number, n = 72, cx = 0, cy = 0): Pt[] => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);

/** 直線框，轉角磨圓 */
function soft(points: readonly Pt[], r: number, n = 6): Pt[] {
  const out: Pt[] = [];
  const m = points.length;
  for (let i = 0; i < m; i++) {
    const [a, b, c] = [points[(i + m - 1) % m], points[i], points[(i + 1) % m]];
    const [la, lc] = [Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(c[0] - b[0], c[1] - b[1])];
    const k = Math.min(r, la * 0.48, lc * 0.48);
    const [p, q]: Pt[] = [[b[0] + ((a[0] - b[0]) * k) / la, b[1] + ((a[1] - b[1]) * k) / la], [b[0] + ((c[0] - b[0]) * k) / lc, b[1] + ((c[1] - b[1]) * k) / lc]];
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      const u = 1 - t;
      out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]);
    }
  }
  return out;
}

const star = (n: number, r1: number, r2: number): Pt[] => Array.from({ length: n * 2 }, (_, i) => {
  const a = (i / (n * 2)) * 2 * Math.PI - Math.PI / 2;
  const r = i % 2 ? r2 : r1;
  return [r * Math.cos(a), r * Math.sin(a)];
});

export const SHAPES: readonly Shape[] = [
  { id: "round", name: "圓圓一坨", level: 1, outer: oval(100, 92), turn: 180 },
  { id: "oval", name: "橢圓一坨", level: 1, outer: oval(120, 76), turn: 180 },
  { id: "loaf", name: "長條肉凍", level: 1, outer: soft([[-120, -58], [120, -58], [120, 58], [-120, 58]], 50), turn: 70 },
  { id: "egg", name: "雞蛋形", level: 1, outer: smooth([[0, -112], [58, -62], [84, 22], [54, 88], [0, 108], [-54, 88], [-84, 22], [-58, -62]]), turn: 180 },

  { id: "drop", name: "水滴形", level: 2, outer: smooth([[4, -128], [30, -62], [78, 8], [72, 74], [0, 108], [-72, 74], [-78, 8], [-24, -62]]), turn: 180 },
  { id: "bean", name: "腰豆形", level: 2, outer: smooth([[-116, -8], [-88, -66], [-22, -78], [54, -76], [110, -36], [118, 26], [82, 66], [40, 48], [0, 24], [-42, 44], [-88, 56]]), turn: 180, flip: true },
  { id: "heart", name: "愛心形", level: 2, outer: smooth([[0, -46], [34, -88], [84, -84], [108, -36], [88, 20], [42, 70], [0, 106], [-42, 70], [-88, 20], [-108, -36], [-84, -84], [-34, -88]]), turn: 35 },
  { id: "cloud", name: "雲朵形", level: 2, outer: smooth([[-122, 26], [-112, -16], [-72, -30], [-50, -72], [-2, -80], [34, -54], [72, -56], [98, -22], [124, 4], [116, 42], [74, 58], [0, 56], [-76, 58]]), turn: 25, flip: true },
  { id: "yam", name: "番薯形", level: 2, outer: smooth([[46, -128], [84, -116], [81, -84], [65, -40], [57, 6], [35, 54], [5, 96], [-16, 130], [-35, 108], [-46, 74], [-78, 42], [-89, 2], [-65, -44], [-24, -86], [8, -116]]), turn: 20 },
  { id: "shroom", name: "香菇形", level: 2, outer: smooth([[-110, -14], [-92, -68], [-40, -100], [30, -102], [88, -70], [110, -16], [80, 8], [36, 8], [34, 52], [44, 96], [0, 108], [-44, 96], [-34, 52], [-36, 8], [-80, 8]]), turn: 30 },

  { id: "fish", name: "魚的形狀", level: 3, outer: smooth([[-126, 0], [-92, -56], [-26, -80], [40, -58], [78, -28], [124, -74], [112, 0], [124, 74], [78, 28], [40, 58], [-26, 80], [-92, 56]]), turn: 40, flip: true },
  { id: "bone", name: "骨頭形", level: 3, outer: smooth([[-128, -24], [-110, -76], [-72, -70], [-58, -32], [0, -27], [58, -32], [72, -70], [110, -76], [128, -24], [108, 5], [128, 40], [106, 81], [70, 70], [56, 32], [0, 27], [-56, 32], [-70, 70], [-106, 81], [-128, 40], [-108, 5]]), turn: 70 },
  { id: "star", name: "星星形", level: 3, outer: soft(star(5, 128, 62), 34), turn: 36 },
  { id: "ring", name: "甜甜圈", level: 3, outer: oval(112, 108), holes: [oval(44, 40, 48, 8, -6)], turn: 180 },
  { id: "moon", name: "月亮形", level: 3, outer: smooth([[58, -118], [-11, -108], [-81, -60], [-103, 6], [-74, 72], [-7, 112], [65, 112], [112, 80], [52, 74], [4, 40], [-16, -6], [2, -58]]), turn: 180, flip: true },
  { id: "arch", name: "ㄇ字形", level: 3, outer: soft([[-104, -96], [104, -96], [104, 100], [44, 100], [44, -26], [-44, -26], [-44, 100], [-104, 100]], 34), turn: 180 },
  { id: "bolt", name: "閃電形", level: 3, outer: soft([[-8, -132], [87, -132], [38, -40], [110, -40], [-49, 134], [-8, 18], [-90, 18]], 18), turn: 25, flip: true },
  { id: "cactus", name: "仙人掌形", level: 3, outer: smooth([[-30, 118], [-30, 52], [-74, 44], [-106, 14], [-106, -40], [-88, -56], [-70, -40], [-68, 0], [-32, 12], [-34, -80], [-16, -118], [16, -118], [34, -80], [32, -26], [66, -34], [70, -72], [88, -88], [106, -72], [104, -18], [78, 14], [32, 22], [30, 118], [0, 124]]), turn: 20, flip: true },
  { id: "duck", name: "鴨子形", level: 3, outer: smooth([[-118, -58], [-88, -66], [-76, -100], [-40, -118], [-6, -98], [0, -58], [-8, -24], [44, -30], [96, -56], [118, -44], [106, 22], [66, 72], [0, 88], [-58, 70], [-84, 26], [-68, -18], [-84, -40]]), turn: 18, flip: true },
  { id: "mitten", name: "手套形", level: 3, outer: smooth([[-52, 116], [-58, 40], [-62, -40], [-48, -98], [0, -120], [46, -98], [58, -44], [60, -4], [84, -34], [112, -36], [118, -6], [94, 40], [60, 72], [56, 116], [0, 122]]), turn: 30, flip: true },
  { id: "wave", name: "蚯蚓形", level: 3, outer: smooth([[-134, 10], [-120, -52], [-70, -80], [-16, -52], [8, 2], [28, 22], [50, 2], [70, -50], [106, -68], [136, -38], [128, 30], [88, 88], [28, 104], [-28, 78], [-54, 22], [-70, 8], [-82, 32], [-110, 48]]), turn: 60, flip: true },
];

const BY_ID = new Map(SHAPES.map((s) => [s.id, s]));
export const getShape = (id: string) => BY_ID.get(id);

/** 轉好、翻好、調成差不多大，放到盤子中間 */
export function plateMeat(s: Shape, degrees: number, flipped: boolean): Piece {
  const a = (degrees * Math.PI) / 180;
  const spin = (r: Ring): Pt[] => r.map(([x0, y]) => {
    const x = flipped ? -x0 : x0;
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  });
  const raw = makePiece(spin(s.outer), (s.holes ?? []).map(spin));
  const xs = raw.outer.map((p) => p[0]);
  const ys = raw.outer.map((p) => p[1]);
  const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const far = Math.max(...raw.outer.map((p) => Math.hypot(p[0] - cx, p[1] - cy)));
  const k = Math.min(REACH / far, Math.sqrt(AREA / areaOf(raw)));
  const put = (r: Ring): Pt[] => r.map(([x, y]) => [PLATE / 2 + (x - cx) * k, PLATE / 2 + (y - cy) * k]);
  return makePiece(put(raw.outer), raw.holes.map(put));
}
