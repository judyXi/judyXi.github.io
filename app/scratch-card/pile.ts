// 雞腿堆：每一支最後掉在哪裡。帳單上的動畫和分享圖用同一份，兩邊長得一樣。
import { seeded } from "./crowd";

export type Leg = { x: number; y: number; turn: number; size: number };
/** 畫面放得下的上限，再多就說「畫不下」 */
export const MAX_LEGS = 120;

export function pileOf(count: number, w: number, h: number, size: number, seed: number): Leg[] {
  const rand = seeded(seed);
  const col = size / 4;
  const tops = new Float32Array(Math.ceil(w / col) + 1);
  const n = Math.min(count, MAX_LEGS);
  // 少的時候集中在中間，多了才往兩邊滿出去
  const reach = Math.min(1, 0.5 + n / 70);
  const pad = size * 0.46, room = h - size;
  return Array.from({ length: n }, () => {
    // 試幾個位置，掉到最低的那個，堆起來才平均
    let best = { x: w / 2, base: Infinity, a: 0, b: 0 };
    for (let k = 0; k < 7; k++) {
      const x = w / 2 + (rand() - 0.5) * (w - pad * 2) * reach;
      const a = Math.max(0, Math.floor((x - size * 0.26) / col)), b = Math.min(tops.length - 1, Math.ceil((x + size * 0.26) / col));
      let base = 0;
      for (let i = a; i <= b; i++) base = Math.max(base, tops[i]);
      if (base < best.base) best = { x, base, a, b };
    }
    // 疊到頂就不再往上，掉在堆裡任何一個高度
    const base = best.base <= room ? best.base : rand() * room;
    for (let i = best.a; i <= best.b; i++) tops[i] = Math.max(tops[i], base + size * 0.25);
    return { x: best.x, y: h - size * 0.45 - base, turn: rand() * 6.283, size };
  });
}
