// 十六關的畫面。每一關一個函式，看現在的狀態畫一格。遊戲和結果卡共用。
import type { ArtName } from "./art";
import {
  BOWL, CUP, DRIP, MOZ_KEY, NOODLE, SPOT, STRAW, TRUCK, WIN, clamp, mozAt,
  type Base, type Bill, type Cup, type Dont, type Drip, type Find, type Herb, type Hong, type LevelId, type Lift, type Moz, type Nail, type Noodle,
  type Rain, type States, type Straw, type Tile, type Truck, type Typhoon,
} from "./levels";
import { AUNT, BOARD, BYE, CHAT } from "./lines";
import { CREAM, INK, TAU, box, bubble, burst, dot, ease, floor, hash, line, pic, say, shape, splash, unit, wall, type Pen } from "./pen";

const won = (s: Base) => s.end === WIN;
const lost = (s: Base) => s.end !== null && s.end !== WIN;
/** 貓的手。(x, y) 是肉球的位置，r 是手指向哪裡：0 朝上 */
const PAW = { ax: 0.5, ay: 0.075 };
const paw = (p: Pen, x: number, y: number, r = 0, w = 150) => pic(p, "arm", x, y, w, { r, ...PAW, tail: "down" });

function straw(p: Pen, s: Straw) {
  wall(p, "#8FD3BC");
  for (let i = -6; i < 14; i++) box(p, i * 60 - 10, p.v.y0, 26, 346 - p.v.y0, "#9BDBC5");
  floor(p, 346, "#E8965A");
  floor(p, 346, "#F4B27A", 14);
  const down = ease(s.after / 0.09);
  const hit = won(s);
  // 戳進去以後順著杯子往裡面滑，不會從旁邊穿出來
  const x = 180 + s.x + (hit ? (clamp(s.x, -54, 54) - s.x) * down : 0);
  const missed = s.end === 0;
  const tip = hit ? 112 + down * 190 : missed ? 112 + down * (Math.abs(s.x) < STRAW.lid ? 54 : 232) : 112;
  const bend = missed ? ease((s.after - 0.05) / 0.2) : 0;
  p.c.save();
  p.c.translate(x, tip);
  if (bend) {
    // 折到：下半截歪掉
    line(p, [[0, -4], [-20 * bend, -44]], 17, "#D8452E");
    line(p, [[-20 * bend, -44], [34 * bend, -168]], 17, "#D8452E");
    line(p, [[-20 * bend, -46], [34 * bend, -168]], 5, "#F0806B");
  } else {
    shape(p, [[-9, -170], [9, -170], [9, -12], [-9, 4]], "#D8452E");
    box(p, -5, -168, 4, 156, "#F0806B");
  }
  p.c.restore();
  pic(p, "boba", 180, 412, 182, { ay: 1, sy: hit ? 1 - 0.05 * Math.sin(unit(s.after / 0.22) * Math.PI) : 1 });
  if (hit) {
    // 珍珠吸上來
    p.c.globalAlpha = 0.3;
    box(p, x - 9, 182, 18, tip - 186, "#D8452E", 6);
    p.c.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const k = (s.after - 0.16) / 0.3 - i * 0.24;
      if (k > 0 && k < 1) dot(p, x, tip - 10 - k * 118, 8, INK);
    }
    burst(p, x, 172, 64, s.after / 0.36, CREAM);
  }
  paw(p, x + (bend ? 34 * bend : 0), tip - 176 + 10, Math.PI, 170);
}

function truck(p: Pen, s: Truck) {
  wall(p, "#8CC8E8");
  // 對面的公寓
  for (let i = -4; i < 9; i++) {
    const h = 150 + hash(i + 9) * 110;
    box(p, i * 82 - 14, 236 - h, 78, h, i % 2 ? "#B9DDEE" : "#A8D3E9");
    for (let k = 0; k < 6; k++) box(p, i * 82 + 4 + (k % 2) * 28, 252 - h + Math.floor(k / 2) * 40, 16, 22, "#D9EEF7", 3);
  }
  floor(p, 236, "#8A8F98");
  floor(p, 236, "#B9BDC4", 16);
  shape(p, [[172, 262], [188, 262], [212, p.v.y1], [148, p.v.y1]], "#F6E7A8");
  pic(p, "scooter-b", 22, 262, 104, { ay: 1 });
  pic(p, "scooter-c", 340, 262, 104, { ay: 1, sx: -1 });
  const jig = s.end === null || won(s) ? Math.abs(Math.sin(p.clock * 9)) * 3 : 0;
  const g = s.bag;
  // 時間到，車就開走了
  const gone = s.end === 1 ? ease(s.after / 0.9) : 0;
  pic(p, "truck", s.x + (190 - s.x) * gone, 284 - jig - gone * 36, 208 * (1 - gone * 0.66), { ay: 1 });
  // 垃圾車的音樂
  for (let i = 0; i < 3; i++) {
    const k = (p.clock * 0.7 + i / 3) % 1;
    const [x, y] = [s.x + 92 + k * 44 + i * 8, 96 - k * 62];
    p.c.globalAlpha = 1 - k;
    line(p, [[x, y], [x, y - 22], [x + 11, y - 16]], 4, CREAM);
    dot(p, x - 5, y + 1, 7, CREAM, 0.75);
    p.c.globalAlpha = 1;
  }
  if (!g) {
    paw(p, 180, TRUCK.bagY + 34, Math.sin(p.clock * 7) * 0.06, 168);
    pic(p, "bag", 180, TRUCK.bagY - 6, 92, { r: Math.sin(p.clock * 7) * 0.08 });
    for (let i = 0; i < 2; i++) {
      const y = 316 - i * 26 - ((p.clock * 34) % 26);
      p.c.globalAlpha = 0.85;
      line(p, [[164, y + 11], [180, y - 4], [196, y + 11]], 8, CREAM);
      p.c.globalAlpha = 1;
    }
    return;
  }
  const k = unit((TRUCK.bagY - g.y) / (TRUCK.bagY - TRUCK.inY));
  if (won(s)) {
    pic(p, "bag", g.x, 164 - jig + ease(s.after / 0.12) * 12, 62, { r: 0.3 });
    burst(p, g.x, 172, 58, s.after / 0.36, CREAM);
  } else if (lost(s)) {
    // 掉到車旁邊的那台機車上
    const side = g.x < s.x ? 20 : 340;
    const e = unit(s.after / 0.3);
    pic(p, "bag", g.x + (side - g.x) * e, g.y + (206 - g.y) * e * e - Math.sin(e * Math.PI) * 20, 60, { r: 2.6 + e * 3.7 });
    burst(p, side, 196, 46, (s.after - 0.3) / 0.35, CREAM);
  } else pic(p, "bag", g.x, g.y, 92 - k * 32, { r: k * 2.6 });
}

function hong(p: Pen, s: Hong) {
  wall(p, "#F3A75E");
  for (let i = -5; i < 13; i++) dot(p, i * 62 + 20, 40 + (i % 2) * 34, 9, "#F7B977");
  floor(p, 330, "#C8653C");
  // 沙發
  box(p, -46, 176, 320, 190, "#D97B4A", 40);
  box(p, -66, 250, 356, 140, "#E58D5B", 40);
  const lean = Math.sin(p.clock * (lost(s) ? 16 : 7)) * (lost(s) ? 4 : 2);
  pic(p, "aunt", 118 - s.p * 26 + lean, 372, 236, { ay: 1, r: -0.05 + (1 - s.p) * 0.12 });
  floor(p, 366, "#A84F2E");
  const x = 306 - s.p * 176;
  const y = 306 + Math.sin(p.clock * 11) * 2;
  pic(p, "hand-hong", x + 6, y, 250, { ax: 0.965, ay: 0.5, r: (0.5 - s.p) * 0.12 });
  p.c.save();
  p.c.translate(x + 6, y);
  p.c.rotate((0.5 - s.p) * 0.12);
  say(p, "福", -42, -8, 50, "#F7CE6B");
  p.c.restore();
  paw(p, x + 2, y + 24, -Math.PI / 2 - 0.05, 168);
  const last = AUNT.length - 1;
  const said = won(s) ? last : s.said;
  bubble(p, AUNT[said][s.talk[said]], 180, 44, 25, [120, 92]);
  if (s.end === null && s.t < 1.1) {
    const k = (p.clock * 1.6) % 1;
    p.c.globalAlpha = 1 - k;
    line(p, [[210 - k * 50, 404], [190 - k * 50, 420], [210 - k * 50, 436]], 9, CREAM);
    line(p, [[240 - k * 50, 404], [220 - k * 50, 420], [240 - k * 50, 436]], 9, CREAM);
    p.c.globalAlpha = 1;
  }
}

const CLOTHES: readonly ArtName[] = ["tank", "floral", "boxers", "uniform", "towel"];
const WIDE = [84, 112, 88, 108, 76];
function rain(p: Pen, s: Rain) {
  wall(p, "#7F95B4");
  floor(p, 344, "#A9B4C0");
  floor(p, 344, "#C3CCD6", 12);
  for (let i = -4; i < 9; i++) dot(p, i * 84 + 10, p.v.y0 + 8, 74, i % 2 ? "#5F7493" : "#6B819F", 0.62);
  for (const y of [34, 196]) {
    line(p, Array.from({ length: 13 }, (_, i) => [p.v.x0 + ((p.v.x1 - p.v.x0) * i) / 12, y + 5 - (i / 6 - 1) ** 2 * 9] as const), 5, CREAM);
  }
  s.items.forEach((c, i) => {
    const w = WIDE[c.kind];
    const top = c.y - 54;
    if (c.got === null) {
      const sway = Math.sin(p.clock * 5 + i) * 0.05;
      pic(p, CLOTHES[c.kind], c.x, top, w, { ay: 0, r: sway });
      if (lost(s)) {
        p.c.globalAlpha = 0.5;
        for (let k = 0; k < 3; k++) dot(p, c.x + (k - 1) * 22, top + 90 + ((s.after * 150 + k * 31) % 60), 5, "#D6ECFF", 1.5);
        p.c.globalAlpha = 1;
      }
      for (const d of [-0.24, 0.24]) box(p, c.x + w * d - 4, top - 7, 8, 17, "#E9A13B", 3);
      return;
    }
    // 收走的飛到貓懷裡
    const k = unit((s.t + s.after - c.got) / 0.26);
    if (k >= 1) return;
    pic(p, CLOTHES[c.kind], c.x + (180 - c.x) * k, c.y + (420 - c.y) * k * k, w * (1 - k * 0.5), { r: k * 1.4 });
  });
  const got = s.items.filter((c) => c.got !== null).length;
  pic(p, won(s) ? "cat-yay" : lost(s) ? "cat-wet" : "cat-idle", 180, 470, 122, { ay: 1, sy: 1 + 0.03 * Math.sin(got * 2 + p.clock * 8) });
  p.c.globalAlpha = lost(s) ? 0.85 : 0.6;
  const h = p.v.y1 - p.v.y0 + 60;
  for (let i = 0; i < (lost(s) ? 70 : 38); i++) {
    const x = p.v.x0 + hash(i) * (p.v.x1 - p.v.x0 + 60);
    const y = p.v.y0 - 40 + ((hash(i + 50) * h + p.clock * (780 + hash(i + 90) * 240)) % h);
    line(p, [[x, y], [x - 7, y + 26]], 3, "#DCEBFA");
  }
  p.c.globalAlpha = 1;
}

function dont(p: Pen, s: Dont) {
  wall(p, "#A9C6E0");
  // 直的時候指令蓋在上面，名字往上放到兩顆按鈕旁邊；橫的時候照一般聊天室擺
  const tall = p.v.y0 < -60;
  const top = tall ? -52 : p.v.y0 + 26;
  const face = (x: number, y: number, r: number) => {
    dot(p, x, y, r, "#F5D9A8");
    p.c.save();
    p.c.beginPath();
    p.c.arc(x, y, r, 0, TAU);
    p.c.clip();
    pic(p, "boss", x + r * 0.05, y - r * 1.05, r * 3.9, { ay: 0.05, ax: 0.58 });
    p.c.restore();
  };
  // 老闆一則一則傳
  const texts: string[] = s.says.slice(0, s.shown).map((i) => CHAT[i]);
  const first = top + (tall ? 66 : 60);
  const gap = Math.min(47, (344 - first) / 6);
  texts.forEach((t, i) => {
    const y = first + i * gap;
    const age = s.t + s.after - i * s.limit * 0.13;
    const k = ease(age / 0.14);
    if (!i) face(34, y + 2, 21);
    const w = 34 + [...t].length * 21;
    box(p, 64, y - 19 + (1 - k) * 10, w * (0.7 + 0.3 * k), 39, "#FFFFFF", 17);
    if (k > 0.5) say(p, t, 64 + 17, y + 1, 21, INK, { align: "left" });
  });
  const y = first + Math.min(6, texts.length) * gap;
  if (won(s) && s.after > 0.05) {
    // 撐住沒回，結果
    const bye = BYE[s.bye];
    box(p, 64, y - 21, 50 + [...bye].length * 24, 43, "#FFFFFF", 19);
    say(p, bye, 82, y + 1, 24, INK, { align: "left" });
  }
  if (lost(s)) {
    box(p, 176, y - 21, 160, 43, "#8FDB7A", 19);
    say(p, "好，馬上改！", 256, y + 1, 23, INK);
    say(p, "已讀", 152, y + 9, 16, "#4B6478");
  }
  // 名字那一條
  box(p, p.v.x0, p.v.y0, p.v.x1 - p.v.x0, top + 30 - p.v.y0, "#5E86AD");
  if (tall) say(p, "老闆", 180, p.v.y0 + 32, 25, CREAM);
  else say(p, "老闆", 24, top + 2, 25, CREAM, { align: "left" });
  // 輸入框和「回覆」，貓手在上面發抖
  floor(p, 370, "#E9F1F8");
  const shake = s.end === null ? Math.sin(p.clock * 34) * (1.5 + s.t * 1.2) : 0;
  const hit = lost(s) ? ease(s.after / 0.08) : 0;
  box(p, 92, 379 + hit * 4, 176, 54, hit ? "#C9402B" : "#E8553D", 27);
  say(p, "回覆", 176, 407 + hit * 4, 27, CREAM);
  if (!won(s)) paw(p, 244 + shake, 400 + (1 - hit) * 26, -0.32, 150);
}

function lift(p: Pen, s: Lift) {
  wall(p, "#D8C7A8");
  const [L, R, T, B] = [34, 326, 34, 330];
  // 門外的走廊
  box(p, L, T, R - L, B - T, "#F3E3C0");
  shape(p, [[L, B], [118, 230], [242, 230], [R, B]], "#D49B66");
  box(p, 118, 110, 124, 120, "#E6D2A6");
  box(p, 150, 142, 60, 88, "#B98A5E", 4);
  const near = lost(s) ? 1 + ease(s.after / 0.25) * 0.22 : 0.3 + 0.5 * unit(s.t / s.limit) ** 1.4;
  const run = s.end === null ? Math.sin(p.clock * 13) : 0;
  const boss = () => {
    // 擠進來以後，近到腰以下都在畫面外
    const [w, foot] = lost(s) ? [300 * near, p.v.y1 + 4] : [250 * near, 236 + near * 100];
    const h = (w * 640) / 490;
    const legs = lost(s) ? 0 : h * 0.5;
    const waist = foot - legs - Math.abs(run) * 8 * near;
    if (legs) {
      // 跑過來的腳
      for (const d of [-1, 1]) {
        const lift = Math.max(0, run * d) * legs * 0.35;
        const x = 180 + d * w * 0.115;
        box(p, x - w * 0.105, waist - 4, w * 0.21, legs - lift, "#26262C", w * 0.03);
        dot(p, x + d * w * 0.03, waist + legs - lift - 4, w * 0.13, "#16161A", 0.42);
      }
    }
    pic(p, "boss", 180, waist, w, { ay: 1, ax: 0.572 });
  };
  if (!lost(s) && !won(s)) {
    p.c.save();
    p.c.beginPath();
    p.c.rect(L, T, R - L, B - T);
    p.c.clip();
    boss();
    p.c.restore();
  }
  // 兩片門
  const half = (R - L) / 2;
  const open = half * s.open;
  p.c.save();
  p.c.beginPath();
  p.c.rect(L, T, R - L, B - T);
  p.c.clip();
  if (!lost(s) || s.after < 0.2) {
    for (const [x, edge] of [[L - open, L - open + half - 6], [L + half + open, L + half + open]] as const) {
      box(p, x, T, half, B - T, "#9AA6B2");
      box(p, x + 14, T + 16, half - 28, B - T - 32, "#AEB9C4", 8);
      box(p, edge, T, 6, B - T, "#77838F");
    }
  }
  p.c.restore();
  // 門框
  box(p, L - 16, T - 16, 16, B - T + 16, "#6F6254");
  box(p, R, T - 16, 16, B - T + 16, "#6F6254");
  box(p, L - 16, T - 18, R - L + 32, 18, "#6F6254");
  // 沒過的時候，上面要放那一句話，樓層燈先收起來
  if (!lost(s)) {
    // 橫放的時候門框上面沒有位置，往下移，掛在門框上
    const y = Math.max(T - 58, p.v.y0 + 8);
    box(p, 138, y, 84, 34, "#3A322B", 8);
    say(p, won(s) ? "▼ 1" : "4", 180, y + 18, 24, "#FF9A4D");
  }
  floor(p, B, "#A88D6A");
  if (lost(s)) {
    boss();
    bubble(p, "剛好有事找你！", 180, p.v.y1 - 130, 31, [184, p.v.y1 - 214]);
    return;
  }
  // 關門鈕
  const push = won(s) ? 1 : unit(1 - (s.t - s.hit) / 0.11);
  dot(p, 180, 388, 44, "#5B5147");
  dot(p, 180, 384 + push * 5, 37, push > 0 ? "#FFC24A" : CREAM);
  shape(p, [[150, 372 + push * 5], [172, 384 + push * 5], [150, 396 + push * 5]], INK);
  shape(p, [[210, 372 + push * 5], [188, 384 + push * 5], [210, 396 + push * 5]], INK);
  box(p, 178, 368 + push * 5, 4, 32, INK, 2);
  paw(p, 214, 424 - push * 26, -0.3, 160);
}

function cup(p: Pen, s: Cup) {
  wall(p, "#F6CFA8");
  box(p, 44, p.v.y0, 6, 60 - p.v.y0, "#E9B98A");
  for (let i = 0; i < 2; i++) box(p, 236, p.v.y0 + 20 + i * 62, 100, 10, "#E9B98A", 5);
  floor(p, 372, "#DDA06B");
  // 貓推杯子，眼睛看著你
  const cat = 180 + (s.x - 180) * 0.12;
  const side = Math.sign(s.x - 180);
  const push = s.t < s.wait ? (Math.sin(s.t * 13) > 0.3 ? 7 : 0) : 26;
  if (s.t < s.wait + 0.3 && s.y - CUP.table < 60) {
    p.c.save();
    p.c.beginPath();
    p.c.rect(side > 0 ? cat : p.v.x0, 60, side > 0 ? 999 : cat - p.v.x0, 140);
    p.c.clip();
    paw(p, s.x - side * (42 - push), CUP.table - 32, (side * Math.PI) / 2, 116);
    p.c.restore();
  }
  pic(p, "peek", cat, CUP.table + 6, 178, { ay: 1 });
  box(p, p.v.x0, CUP.table, p.v.x1 - p.v.x0, 22, "#A5633A");
  box(p, p.v.x0, CUP.table + 22, p.v.x1 - p.v.x0, 7, "#8A4F2C");
  const shy = s.t < s.wait ? Math.sin(s.t * 38) * 0.05 : 0;
  const fallen = s.y - CUP.table;
  if (lost(s)) {
    for (let i = 0; i < 7; i++) {
      const [vx, up] = [(hash(i + 5) - 0.5) * 190, 70 + hash(i + 20) * 90];
      const k = Math.min(0.55, s.after);
      const [x, y] = [s.x + vx * k * 1.6, 414 - up * k * 3 + 300 * k * k * 1.7];
      const r = 11 + hash(i + 60) * 11;
      const a = i + k * 9;
      shape(p, [0, 2.2, 4.1].map((d) => [x + Math.cos(a + d) * r, Math.min(424, y) + Math.sin(a + d) * r * 0.8] as const), i % 3 ? "#EE6A62" : "#F7A79E");
    }
    burst(p, s.x, 404, 70, s.after / 0.35, CREAM);
  }
  const bounce = won(s) ? Math.abs(Math.sin(unit(s.after / 0.4) * Math.PI * 1.5)) * 22 * (1 - unit(s.after / 0.4)) : 0;
  const lies = won(s) ? 1 - 0.18 * (1 - unit(s.after / 0.2)) : 1;
  pic(p, "cushion", s.hand, 440, 142, { ay: 1, sy: lies });
  if (!lost(s)) {
    pic(p, "mug", s.x + (fallen > 0 ? 0 : side * push * 0.3), s.y - 34 - bounce, 84, { r: shy + (fallen / 210) * s.spin * (won(s) ? 0.5 : 0.9), sx: side });
  }
  if (s.keys && s.end === null) line(p, [[s.hand - 50, 452], [s.hand + 50, 452]], 6, INK);
}

function moz(p: Pen, s: Moz) {
  wall(p, "#3E4C82");
  // 窗外的月亮
  box(p, 206, 18, 118, 132, "#6476B4", 14);
  box(p, 214, 26, 102, 116, "#28335F", 10);
  dot(p, 278, 66, 24, "#FFE9A8");
  dot(p, 267, 59, 21, "#28335F");
  box(p, 262, 24, 6, 120, "#6476B4");
  // 床和被子
  floor(p, 372, "#6E5AA8");
  dot(p, 70, 372, 78, CREAM, 0.42);
  for (let i = -3; i < 9; i++) dot(p, i * 78, 378, 52, i % 2 ? "#8673C4" : "#7C69B8", 0.5);
  floor(p, 382, "#7C69B8");
  if (s.keys) {
    p.c.globalAlpha = 0.5;
    p.c.setLineDash([12, 12]);
    p.c.strokeStyle = CREAM;
    p.c.lineWidth = 5;
    p.c.beginPath();
    p.c.arc(MOZ_KEY.x, MOZ_KEY.y, MOZ_KEY.r - 14, 0, TAU);
    p.c.stroke();
    p.c.setLineDash([]);
    p.c.globalAlpha = 1;
  }
  const now = s.t + s.after;
  for (const h of s.slaps) {
    const k = (now - h.at) / (won(s) && h.at === s.t ? 9 : 0.3);
    if (k > 1) continue;
    pic(p, "paw", h.x, h.y + 26, 96, { ay: 0.3, a: won(s) ? 1 : 1 - k * k, r: (hash(h.at * 9) - 0.5) * 0.7 });
  }
  if (won(s)) {
    burst(p, s.x, s.y, 92, s.after / 0.4, "#FFD45E", 11);
    say(p, "啪！", clamp(s.x, 70, 290), Math.max(56, s.y - 96), 56, "#FFD45E", { edge: INK });
    return;
  }
  // 嗡嗡嗡的飛行線
  for (let i = 1; i < 9; i++) {
    const { x, y } = mozAt(s.a - i * 0.045);
    dot(p, x, y, 3.4 - i * 0.3, "#A9B6E8");
  }
  const face = Math.cos(s.a * 2.1) > 0 ? -1 : 1;
  const big = lost(s) ? 1 + ease(s.after / 0.5) * 1.5 : 1;
  pic(p, "mosquito", lost(s) ? s.x + (180 - s.x) * ease(s.after / 0.5) : s.x, lost(s) ? s.y + (200 - s.y) * ease(s.after / 0.5) : s.y, 92 * big, { sx: face, sy: 1 + Math.sin(p.clock * 60) * 0.07 });
}

const EYE_ART = { wide: "nail-side", half: "nail-calm", shut: "nail-sleep" } as const;
function nail(p: Pen, s: Nail) {
  wall(p, "#9FD6BE");
  floor(p, 372, "#7FBFA4");
  dot(p, 180, 400, 196, "#E9705A", 0.2);
  dot(p, 180, 398, 166, "#F2937F", 0.19);
  const kick = s.end === 0;
  const jump = kick ? Math.sin(p.clock * 50) * 3 : 0;
  const breath = s.eyes === "shut" ? Math.sin(p.clock * 3) * 0.008 : 0;
  const leave = s.end === 1 ? ease(s.after / 0.7) * 330 : 0;
  pic(p, kick ? "nail-angry" : s.end === 1 ? "nail-calm" : won(s) ? "nail-sleep" : EYE_ART[s.eyes], 208 + jump + leave, 416 - Math.abs(Math.sin(leave / 26)) * 9, 306, { ay: 1, sy: 1 + breath });
  if ((s.eyes === "shut" && s.end === null) || won(s)) {
    for (let i = 0; i < 3; i++) {
      const k = (p.clock * 0.8 + i / 3) % 1;
      p.c.globalAlpha = Math.sin(k * Math.PI);
      say(p, "z", 300 + k * 30, 96 - k * 70, 24 + k * 20, "#2F6F58");
      p.c.globalAlpha = 1;
    }
  }
  const snap = won(s) ? 1 - unit(s.after / 0.1) : 1;
  const away = kick ? ease(s.after / 0.2) : 0;
  pic(p, "clipper", 74 - away * 200, 304 + Math.sin(p.clock * 5) * 4 - away * 120, 78, { r: 0.5 - away * 3, sx: 0.66 + 0.34 * snap, ay: 0.06 });
  if (won(s)) {
    const k = unit(s.after / 0.45);
    p.c.save();
    p.c.translate(84 - k * 60, 296 - Math.sin(k * Math.PI) * 90 + k * 40);
    p.c.rotate(k * 9);
    shape(p, [[-9, 6], [9, 6], [0, -16]], CREAM);
    p.c.restore();
    burst(p, 84, 298, 48, s.after / 0.34, CREAM);
  }
  if (kick) {
    const k = ease((s.after - 0.05) / 0.16);
    if (k > 0) pic(p, "paw", 170, 150 + (1 - k) * 220, 60 + k * 300, { ay: 0.28, r: 0.12 });
  }
}

function herb(p: Pen, s: Herb) {
  wall(p, "#E9B25C");
  for (let i = -8; i < 14; i++) box(p, i * 58, p.v.y0, 28, p.v.y1 - p.v.y0, "#EDBB6B");
  dot(p, BOWL.x + 5, BOWL.y + 12, BOWL.r + 6, "#CF9440");
  pic(p, "soup", BOWL.x, BOWL.y, BOWL.r * 2);
  const now = s.t + s.after;
  s.leaves.forEach((l, i) => {
    if (l.got === null) {
      const tense = lost(s) ? Math.sin(p.clock * 30 + i) * 0.12 : 0;
      pic(p, "herb", l.x, l.y, 62, { r: l.turn + tense });
      return;
    }
    const k = unit((now - l.got) / 0.3);
    if (k < 1) pic(p, "herb", l.x + (330 - l.x) * k, l.y + (p.v.y0 - 40 - l.y) * k * k, 62 + k * 20, { r: l.turn + k * 7 });
    const h = (now - l.got) / 0.16;
    if (h < 1) paw(p, l.x, l.y + 6 + h * h * 120, (l.x - 180) * -0.002, 132);
  });
  if (won(s)) burst(p, BOWL.x, BOWL.y, 150, s.after / 0.4, CREAM, 12);
  if (lost(s)) {
    // 還是吃到了
    pic(p, "cat-oops", 262, p.v.y1 + 40 - ease(s.after / 0.2) * 40, 186, { ay: 0.94 });
  }
}

function tile(p: Pen, s: Tile) {
  wall(p, "#B5AFA6");
  const w = 360 / s.n;
  const [from, to] = [Math.floor(p.v.x0 / w), Math.ceil(p.v.x1 / w)];
  const brick = (i: number, y: number, h: number, fill: string, edge: string) => {
    box(p, i * w + 5, y + 7, w - 10, h - 8, edge, 10);
    box(p, i * w + 5, y, w - 10, h - 8, fill, 10);
  };
  // 前後幾排是穩的
  for (let r = -4; r < 6; r++) {
    if (r === 1) continue;
    const y = -26 + r * 164;
    if (y > p.v.y1 || y + 164 < p.v.y0) continue;
    for (let i = from; i < to; i++) brick(i, y, 164, "#C9765A", "#A85D45");
  }
  const y = 138;
  box(p, p.v.x0, y - 4, p.v.x1 - p.v.x0, 168, "#5E8199");
  const live = s.stepped === null;
  for (let i = from; i < to; i++) {
    const mine = i >= 0 && i < s.n;
    const loose = mine && i !== s.good;
    const t = p.clock * (9 - s.hard) + (s.wob[i] ?? 0);
    const tip = loose ? Math.sin(t) * (0.075 - s.hard * 0.01) : 0;
    p.c.save();
    p.c.translate((i + 0.5) * w, y + 78);
    if (s.stepped === i && loose) p.c.rotate(0.16 * (1 - unit(s.after / 0.5)));
    else p.c.rotate(tip);
    p.c.translate(-(i + 0.5) * w, -(y + 78));
    brick(i, y, 160, mine ? "#DB8565" : "#C9765A", "#A85D45");
    if (mine) {
      dot(p, (i + 0.5) * w, y + 76, w * 0.24, "#C9704F");
      dot(p, (i + 0.5) * w, y + 76, w * 0.13, "#DB8565");
    }
    p.c.restore();
    // 會晃的那幾塊，邊邊會冒水
    if (loose && live) {
      const k = unit(Math.sin(t));
      for (const [dx, d] of [[-0.36, 0], [0.36, 1.2], [0.1, 2.4]] as const) dot(p, (i + 0.5 + dx) * w, y + 156 - k * 12 - d * 2, 4 + k * 5, "#BFE4F5");
    }
    if (mine && s.keys && live && s.pick === i) {
      p.c.strokeStyle = INK;
      p.c.lineWidth = 6;
      p.c.strokeRect(i * w + 8, y + 3, w - 16, 146);
    }
  }
  const foot = s.stepped === null ? 0 : ease(s.after / 0.09);
  const goal = s.stepped === null ? 180 : (s.stepped + 0.5) * w;
  // 捏著拖鞋拖過去，拖鞋就跟著手指
  const [hx, hy] = s.drag ? [s.px, Math.min(408, s.py)] : [180, 408 + (live ? Math.sin(p.clock * 6) * 4 : 0)];
  pic(p, "slipper", hx + (goal - hx) * foot, hy + (218 - hy) * foot, 74, { sy: 1 - 0.06 * foot });
  if (lost(s) && s.stepped !== null) for (const d of [-34, 0, 34]) splash(p, goal + d, y + 120, 84, s.after * 1.7, "#BFE4F5");
  if (won(s)) burst(p, goal, y + 78, 88, s.after / 0.36, CREAM);
}

function bill(p: Pen, s: Bill) {
  wall(p, "#B9402F");
  dot(p, 180, 220, 300, "#C94D3A");
  dot(p, 180, 220, 222, "#D65B46");
  // 桌上的菜
  const plate = (x: number, y: number, r: number) => {
    dot(p, x + 3, y + 6, r, "#A83A2A");
    dot(p, x, y, r, "#FFFDF6");
    dot(p, x, y, r * 0.76, "#EFE6D6");
  };
  dot(p, 57, 84, 60, "#A83A2A");
  pic(p, "soup", 54, 78, 118);
  plate(306, 92, 58);
  for (let i = 0; i < 9; i++) dot(p, 306 + Math.cos(i * 2.4) * (8 + i * 3), 90 + Math.sin(i * 2.4) * (8 + i * 3), 13, i % 2 ? "#5FA857" : "#7BBF68");
  dot(p, 294, 352, 70, "#A83A2A", 0.56);
  pic(p, "fish", 292, 342, 142, { r: -0.06 });
  const here = s.t >= s.at;
  // 太早拍下去，手還黏在魚上
  const stuck = s.end === null ? s.t < s.stuck : s.end === 0;
  const grab = won(s) ? ease(s.after / 0.07) : stuck ? ease((s.t + s.after - s.slap) / 0.07) : 0;
  const aunt = s.end === null ? unit((s.t - s.at) / (s.gone - s.at)) : lost(s) ? 1 : unit((s.t - s.at) / (s.gone - s.at)) * (1 - ease(s.after / 0.3));
  // 先送來的菜單
  if (s.menu && s.t >= s.menu.from && s.t < s.menu.to + 0.2 && !here) {
    const [k, off] = [ease((s.t - s.menu.from) / 0.12), ease((s.t - s.menu.to) / 0.2)];
    p.c.save();
    p.c.translate(182 + off * 420, 214 + (1 - k) * -60);
    p.c.rotate(0.07 + (1 - k) * 0.5 + off * 0.6);
    p.c.scale(1 + (1 - k) * 0.5, 1 + (1 - k) * 0.5);
    box(p, -44, -56, 94, 122, "#00000022", 4);
    box(p, -48, -62, 94, 122, "#2F7D5B", 6);
    box(p, -41, -55, 80, 108, "#3C9470", 4);
    say(p, "菜單", -1, -8, 34, CREAM);
    box(p, -26, 18, 50, 4, "#BFE3CF", 2);
    p.c.restore();
  }
  // 帳單
  const pull = lost(s) ? ease((s.after - 0.08) / 0.3) * 330 : 0;
  if (here) {
    const k = ease((s.t + s.after - s.at) / 0.12);
    p.c.save();
    p.c.translate(182 - pull, 214 + (1 - k) * -60 + (won(s) ? grab * 10 : 0));
    p.c.rotate(-0.09 + (1 - k) * 0.5);
    p.c.scale(1 + (1 - k) * 0.5, 1 + (1 - k) * 0.5);
    box(p, -44, -56, 94, 122, "#00000022", 4);
    box(p, -48, -62, 94, 122, "#FFFDF6", 4);
    say(p, "帳單", -1, -40, 24, "#D8452E");
    for (let i = 0; i < 4; i++) {
      box(p, -36, -18 + i * 16, 40, 5, "#C9C0B2", 2);
      box(p, 18, -18 + i * 16, 18, 5, "#C9C0B2", 2);
    }
    box(p, -36, 48, 72, 4, INK, 2);
    p.c.restore();
  }
  // 阿姨的手指先按住就輸了
  const idle = Math.sin(p.clock * 8) * 4;
  pic(p, "hand-aunt", 20 + idle * (1 - aunt) + aunt * 176 - pull, 178, 300, { ax: 0.97, ay: 0.42, r: 0.06, tail: "left" });
  const [hx, hy] = stuck ? [276 + (s.end === null ? Math.sin(p.clock * 40) * 3 : 0), 330] : [196, 246];
  paw(p, 216 + (hx - 216) * grab, 404 + Math.sin(p.clock * 7) * 4 * (1 - grab) + (hy - 404) * grab, stuck ? 0.12 * grab : -0.05, 170);
  if (won(s)) {
    burst(p, 186, 230, 88, s.after / 0.36, CREAM);
    bubble(p, "今天我請！", 226, 128, 28, [206, 184]);
  }
  burst(p, 280, 336, 70, (s.t + s.after - s.slap) / 0.36, CREAM);
  if (lost(s)) bubble(p, "我來我來！", 128, 96, 28, [60, 150]);
}

function noodle(p: Pen, s: Noodle) {
  wall(p, "#F6D27A");
  for (let i = -6; i < 14; i++) for (let k = -8; k < 8; k++) if ((i + k) % 2) box(p, i * 48, k * 48 + 10, 48, 48, "#F8DB90");
  floor(p, 392, "#C97B4A");
  floor(p, 392, "#DE935F", 12);
  // 碗切一半給你看：上寬下窄
  const [top, bot] = [196, 402];
  const half = (y: number) => 108 - ((y - top) / (bot - top)) * 32;
  const mid = 156;
  const side = (y: number, d = 0) => [[mid - half(y) - d, y], [mid + half(y) + d, y]] as const;
  const trap = (y1: number, y2: number, fill: string, d = 0) => shape(p, [side(y1, d)[0], side(y1, d)[1], side(y2, d)[1], side(y2, d)[0]], fill);
  trap(top - 6, bot + 4, "#D8452E", 12);
  trap(top, bot - 8, "#FFF9EC");
  const inner = (v: number) => bot - 12 - v * (bot - top - 26);
  // 麵
  p.c.save();
  p.c.beginPath();
  p.c.moveTo(...side(top)[0]);
  p.c.lineTo(...side(top)[1]);
  p.c.lineTo(...side(bot - 8)[1]);
  p.c.lineTo(...side(bot - 8)[0]);
  p.c.closePath();
  p.c.clip();
  const float = s.v > 0.45 ? (s.v - 0.45) * 46 : 0;
  box(p, mid - 120, inner(0.46) - float, 240, 130, "#F0B94E", 18);
  for (let r = 0; r < 5; r++) {
    const pts = Array.from({ length: 25 }, (_, i) => [mid - 120 + i * 10, inner(0.4) - float + r * 21 + (i % 2 ? 6 : -6)] as const);
    line(p, pts, 5, r % 2 ? "#F9D67F" : "#DE9F33");
  }
  const y = inner(s.end === 0 ? s.v + (1.06 - s.v) * ease(s.after / 0.15) : s.v) + (s.pour ? Math.sin(p.clock * 26) * 2 : 0);
  if (s.v > 0) {
    p.c.globalAlpha = 0.62;
    box(p, mid - 140, y, 280, bot - y, "#D98A3C");
    p.c.globalAlpha = 1;
    box(p, mid - 140, y - 2, 280, 5, "#F7D9A6");
  }
  p.c.restore();
  // 線
  const ly = inner(NOODLE.line);
  p.c.setLineDash([13, 9]);
  p.c.lineCap = "butt";
  p.c.strokeStyle = "#D8452E";
  p.c.lineWidth = 6;
  p.c.beginPath();
  p.c.moveTo(mid - half(ly), ly);
  p.c.lineTo(mid + half(ly), ly);
  p.c.stroke();
  p.c.setLineDash([]);
  shape(p, [[mid + half(ly) + 16, ly], [mid + half(ly) + 34, ly - 13], [mid + half(ly) + 34, ly + 13]], "#D8452E");
  say(p, "這裡", mid + half(ly) + 38, ly + 1, 22, "#B3301D", { align: "left" });
  if (s.end === 0) {
    // 滿出來
    for (const d of [-1, 1]) {
      const x = mid + d * 118;
      box(p, x - 9, top - 12, 18, Math.min(1, s.after / 0.3) * 210, "#E9A757", 9);
      dot(p, x + d * 10, 408, ease(s.after / 0.5) * 54, "#E9A757", 0.24);
    }
    dot(p, mid, top - 6, 122, "#E9A757", 0.12);
  }
  const tilt = s.pour ? 1 : 0;
  if (s.pour) {
    box(p, mid + 5, 122, 18, y - 120, "#BFE3F2", 8);
    box(p, mid + 10, 122, 5, y - 120, "#E6F6FC", 2);
    dot(p, mid + 14, y, 30 + Math.sin(p.clock * 30) * 3, "#FFF3DC", 0.25);
  }
  pic(p, "kettle", 248, 86 - (1 - tilt) * 10, 172, { r: tilt ? -0.5 + Math.sin(p.clock * 20) * 0.01 : -0.06, ay: 0.55 });
  if (won(s)) {
    burst(p, mid, 210, 120, s.after / 0.4, CREAM, 11);
    for (let i = 0; i < 3; i++) {
      const k = unit(s.after / 0.5);
      p.c.globalAlpha = 0.8 * (1 - k * 0.5);
      line(p, [0, 1, 2, 3, 4].map((n) => [mid - 50 + i * 50 + Math.sin(n * 1.7 + p.clock * 5 + i) * 7, 178 - n * 15 - k * 14] as const), 8, "#FFFFFF");
      p.c.globalAlpha = 1;
    }
  }
}

function typhoon(p: Pen, s: Typhoon) {
  wall(p, "#577892");
  // 外面的風
  for (let i = 0; i < 16; i++) {
    const w = 60 + hash(i) * 90;
    const x = p.v.x1 + 100 - ((hash(i + 30) * 700 + p.clock * (420 + hash(i + 9) * 260)) % (p.v.x1 - p.v.x0 + 260));
    line(p, [[x, p.v.y0 + hash(i + 60) * (p.v.y1 - p.v.y0)], [x + w, p.v.y0 + hash(i + 60) * (p.v.y1 - p.v.y0) - 6]], 4, "#7796AF");
  }
  floor(p, 388, "#8B5E41");
  floor(p, 388, "#A87250", 12);
  // 電視
  box(p, 92, 262, 20, 134, "#33302E");
  box(p, 248, 262, 20, 134, "#33302E");
  box(p, 16, 44, 328, 232, "#33302E", 22);
  box(p, 30, 58, 300, 204, "#2F6FB3", 10);
  box(p, 30, 58, 300, 44, "#D8452E", 10);
  box(p, 30, 88, 300, 14, "#D8452E");
  say(p, "明天要不要上班", 46, 81, 23, CREAM, { align: "left" });
  // 颱風眼
  p.c.save();
  p.c.translate(300, 81);
  p.c.rotate(-p.clock * 4);
  for (const r of [0, Math.PI]) {
    p.c.rotate(r);
    p.c.strokeStyle = CREAM;
    p.c.lineWidth = 5;
    p.c.lineCap = "round";
    p.c.beginPath();
    p.c.arc(5, 0, 11, Math.PI * 0.9, Math.PI * 1.75);
    p.c.stroke();
  }
  dot(p, 0, 0, 5, CREAM);
  p.c.restore();
  // 公告翻牌
  const text = BOARD[s.seq[s.i] ?? 1];
  const off = s.seq[s.i] === 0;
  const k = s.end === null ? ease((s.t - s.i * s.every) / 0.1) : 1;
  p.c.save();
  p.c.translate(180, 182);
  p.c.scale(1, s.t ? Math.max(0.05, k) : 1);
  box(p, -138, -62, 276, 124, off ? "#FFD45E" : CREAM, 14);
  say(p, text, 0, 3, off ? 84 : 58, off ? "#C93420" : INK);
  p.c.restore();
  const cat: ArtName = won(s) ? "cat-yay" : lost(s) ? "cat-oops" : "cat-idle";
  pic(p, cat, 180, 462 - (won(s) ? Math.abs(Math.sin(s.after * 9)) * 18 : 0), 138, { ay: 1 });
  if (won(s)) {
    for (let i = 0; i < 26; i++) {
      const q = s.after * (0.9 + hash(i) * 0.6);
      p.c.save();
      p.c.translate(180 + (hash(i + 11) - 0.5) * 420 * ease(q * 1.6), 190 - 210 * q * (0.5 + hash(i + 4)) + 460 * q * q);
      p.c.rotate(i + q * 9);
      box(p, -6, -4, 12, 8, ["#FFD45E", "#F2705A", "#FFF6E3", "#7BD0A8"][i % 4], 2);
      p.c.restore();
    }
  }
}

function drip(p: Pen, s: Drip) {
  wall(p, "#E3CDA2");
  // 磁磚牆
  for (let r = -9; r < 10; r++) box(p, p.v.x0, r * 44 + 6, p.v.x1 - p.v.x0, 3, "#D6BD8E");
  for (let i = -8; i < 16; i++) box(p, i * 46 + 6, p.v.y0, 3, 392 - p.v.y0, "#D6BD8E");
  // 樓下的店
  for (const x of [-190, 60, 310]) {
    box(p, x - 6, 188, 132, 204, "#9A7B55", 6);
    box(p, x + 4, 198, 112, 194, "#F7E8C6", 4);
    for (let k = 0; k < 9; k++) box(p, x + 4, 206 + k * 21, 112, 4, "#E2CFA6");
  }
  floor(p, 392, "#A9A49B");
  floor(p, 392, "#C4BFB6", 12);
  for (const x of [-178, -56, 66, 180, 294, 416, 538]) if (x > p.v.x0 - 60 && x < p.v.x1 + 60) pic(p, "ac", x, DRIP.top + 2, 104, { ay: 1 });
  for (const d of s.drops) {
    const k = unit((s.t - d.born) / DRIP.swell);
    if (d.y > 396) {
      splash(p, d.x, 396, 26, (d.y - 396) / 200, "#4E9ED0", 6);
      continue;
    }
    if (lost(s) && d.y > DRIP.head - 20 && Math.abs(d.x - s.x) < DRIP.half) continue;
    const r = 5 + k * 9;
    const y = d.y - 4 + k * 6;
    shape(p, [[d.x - r * 0.8, y - 2], [d.x, y - r * 2.1], [d.x + r * 0.8, y - 2]], "#4E9ED0");
    dot(p, d.x, y, r, "#4E9ED0");
    dot(p, d.x - r * 0.3, y - 1, r * 0.3, "#CFEAF8");
    // 快滴下來的地方，地上先有影子
    if (s.end === null) dot(p, d.x, 402, 8 + 16 * k, "#8C877E", 0.3);
  }
  const lean = clamp((s.goal - s.x) * 0.006, -0.2, 0.2);
  dot(p, s.x, 414, 48, "#8C877E", 0.2);
  if (lost(s)) {
    pic(p, "cat-wet", s.x + Math.sin(p.clock * 40) * 2, 418, 116, { ay: 1 });
    splash(p, s.x, DRIP.head - 10, 60, s.after * 1.8, "#4E9ED0", 14);
  } else pic(p, won(s) ? "cat-yay" : "cat-sit", s.x, 418 - Math.abs(Math.sin(p.clock * 14)) * Math.min(8, Math.abs(s.goal - s.x) * 0.2), won(s) ? 104 : 96, { ay: 1, r: lean });
}

const SCOOTER: readonly ArtName[] = ["scooter-a", "scooter-b", "scooter-c", "scooter-c", "scooter-a", "scooter-b"];
function find(p: Pen, s: Find) {
  wall(p, "#CDBB9B");
  // 騎樓的柱子和地磚
  for (let r = 0; r < 2; r++) {
    const y = r ? 398 : 204;
    box(p, p.v.x0, y - 34, p.v.x1 - p.v.x0, r ? p.v.y1 - y + 34 : 60, "#B09A78");
    box(p, p.v.x0, y - 34, p.v.x1 - p.v.x0, 6, "#9C8664");
  }
  for (const x of [-49, 409]) box(p, x - 22, p.v.y0, 44, p.v.y1 - p.v.y0, "#DFD0B2");
  const thing = (i: number) => {
    const { x, y } = SPOT(i);
    const k = s.spots[i];
    const me = s.hit === i || (s.end === 3 && k === 0);
    const up = me ? ease(s.after / 0.16) : 0;
    const jig = me && lost(s) ? Math.sin(p.clock * 40) * 3 : 0;
    const peep = s.end === null ? Math.max(0, Math.sin(p.clock * 2.4)) * 3 : 0;
    if (k === 0) pic(p, "peek", x + 10 + jig, y + 40 + Math.min(1, s.hard) * 5 - peep - up * 48, 74 + up * 26, { ay: 0.72 });
    if (k === 1) pic(p, "helmet", x + 10 + jig, y - 6 - up * 20, 68, { ay: 0.5 });
    if (k === 2) pic(p, "plant", x + 10 + jig, y + 30 - up * 20, 62, { ay: 1 });
    if (k === 3) pic(p, "boba", x + 10 + jig, y + 28 - up * 20, 48, { ay: 1 });
  };
  for (let i = 0; i < 6; i++) {
    const { x, y } = SPOT(i);
    // 貓躲在後面；其他東西放在坐墊上
    thing(i);
    pic(p, SCOOTER[i], x, y + 78, 116, { ay: 1 });
    if (s.hit === i || (s.end === 3 && s.spots[i] === 0)) thing(i);
    if (s.keys && s.end === null && s.pick === i) {
      p.c.strokeStyle = INK;
      p.c.lineWidth = 6;
      p.c.strokeRect(x - 55, y - 66, 110, 152);
    }
  }
  const at = SPOT(s.spots.indexOf(0));
  if (won(s)) {
    burst(p, at.x, at.y - 10, 72, s.after / 0.36, CREAM);
    bubble(p, "喵。", clamp(at.x + 8, 50, 310), at.y - 104, 28, [at.x + 10, at.y - 66]);
  }
}

const SCENES: { [K in LevelId]: (p: Pen, s: States[K]) => void } = {
  straw, truck, hong, rain, dont, lift, cup, moz, nail, herb, tile, bill, noodle, typhoon, drip, find,
};
export function paint(p: Pen, id: LevelId, s: Base) {
  p.c.save();
  (SCENES[id] as (p: Pen, s: Base) => void)(p, s);
  p.c.restore();
}
