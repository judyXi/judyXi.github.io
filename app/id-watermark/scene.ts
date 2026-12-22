// 畫面和存下來的圖共用這一份：照片、用途、黑框的位置都在這裡算。
// 黑框一律記「原照片的像素座標」，所以預覽放大、轉向，都不會影響存檔的位置。
// 這個檔案不碰 React，也不碰瀏覽器專用的東西，測試可以直接載入。

/** 順時針轉幾個 90 度 */
export type Turn = 0 | 1 | 2 | 3;
export type Stroke = { kind: "stroke"; size: number; pts: number[] };
export type Box = { kind: "box"; id: number; x: number; y: number; w: number; h: number };
export type Mark = Stroke | Box;
export type Words = { to: string; purpose: string; date: string };
export type Look = { size: "s" | "m" | "l"; tone: "light" | "mid" | "dark"; color: "red" | "blue" | "black" };
export type Matrix = [number, number, number, number, number, number];

export const DEFAULT_LOOK: Look = { size: "m", tone: "mid", color: "red" };
export const INK = "#000000";

// 刻意不用網站的雲端字型：那種字型是「用到哪個字才下載哪一包」，
// 打字時會連出去，等於把你打的字洩漏一點給字型主機。這裡只用裝置本來就有的字。
export const FONT_STACK = '"PingFang TC","Microsoft JhengHei","Noto Sans CJK TC",system-ui,sans-serif';

// ─── 尺寸 ─────────────────────────────────────────────
/** iPhone 的畫布上限約 1,677 萬像素；4096×3072 剛好是 4:3 的最大值 */
export const MAX_SIDE = 4096;
export const MAX_AREA = 4096 * 3072;
/** 太小的圖先放大，蓋上去的字才看得清楚 */
export const MIN_LONG_SIDE = 1200;

export function fitPhoto(w: number, h: number, shrink = 1): { w: number; h: number; scale: number } {
  const long = Math.max(w, h);
  let scale = Math.min(1, MAX_SIDE / long, Math.sqrt(MAX_AREA / (w * h)));
  if (long < MIN_LONG_SIDE) scale = MIN_LONG_SIDE / long;
  scale *= shrink;
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), scale };
}

export function outSize(w: number, h: number, turn: Turn): { w: number; h: number } {
  return turn % 2 ? { w: h, h: w } : { w, h };
}

/** 原照片座標 → 轉向之後的座標（canvas 的 transform 參數） */
export function turnMatrix(w: number, h: number, turn: Turn): Matrix {
  if (turn === 1) return [0, 1, -1, 0, h, 0];
  if (turn === 2) return [-1, 0, 0, -1, w, h];
  if (turn === 3) return [0, -1, 1, 0, 0, w];
  return [1, 0, 0, 1, 0, 0];
}

export function toOut(x: number, y: number, w: number, h: number, turn: Turn): [number, number] {
  const [a, b, c, d, e, f] = turnMatrix(w, h, turn);
  return [a * x + c * y + e, b * x + d * y + f];
}

/** 轉向之後的座標 → 原照片座標 */
export function toPhoto(X: number, Y: number, w: number, h: number, turn: Turn): [number, number] {
  if (turn === 1) return [Y, h - X];
  if (turn === 2) return [w - X, h - Y];
  if (turn === 3) return [w - Y, X];
  return [X, Y];
}

// ─── 黑框 ─────────────────────────────────────────────
/** 每個黑框往外多蓋一點點，邊緣半透明的像素才不會露出底下的字 */
export function bleedOf(w: number, h: number): number {
  return Math.max(2, Math.ceil(Math.max(w, h) / 700));
}

export function boxRect(b: Box, bleed: number): { x: number; y: number; w: number; h: number } {
  const x = Math.floor(b.x - bleed);
  const y = Math.floor(b.y - bleed);
  return { x, y, w: Math.ceil(b.x + b.w + bleed) - x, h: Math.ceil(b.y + b.h + bleed) - y };
}

/** 兩個角拉出來的框，不管從哪個角開始拉；超出照片的部分裁掉 */
export function boxFrom(x0: number, y0: number, x1: number, y1: number, w: number, h: number) {
  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
  const l = clamp(Math.min(x0, x1), w);
  const t = clamp(Math.min(y0, y1), h);
  return { x: l, y: t, w: clamp(Math.max(x0, x1), w) - l, h: clamp(Math.max(y0, y1), h) - t };
}

export function hitBox(marks: Mark[], x: number, y: number, slack = 0): Box | null {
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    if (m.kind === "box" && x >= m.x - slack && x <= m.x + m.w + slack && y >= m.y - slack && y <= m.y + m.h + slack) return m;
  }
  return null;
}

// ─── 用途文字 ─────────────────────────────────────────
export const MAX_CHARS = 30;

// 看不見的字：控制字元、改變文字方向的符號、零寬空白、空白替代字
const INVISIBLE = /[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B\u200C\u200E\u200F\u2028-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0]/g;

export function clean(s: string): string {
  const t = s.replace(/[\r\n\t]+/g, " ").replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
  // 只剩下組合用的符號（例如單獨一個變體選擇符）也算沒填
  return /[^\s\u200D\uFE00-\uFE0F\p{M}]/u.test(t) ? t : "";
}

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("zh-Hant", { granularity: "grapheme" }) : null;

/** 照人看到的「一個字」切，表情符號不會被切成兩半 */
export function chars(s: string): string[] {
  return segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s);
}

export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || +m[1] < 1950 || +m[1] > 2199) return "";
  return `${m[1]}/${m[2]}/${m[3]}`;
}

export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export type Missing = { field: "to" | "purpose" | "date"; why: string };

/** 「僅供」和「使用」印的時候會自動加上，自己也打了就只留一次。只打這兩個詞等於沒填 */
export function core(field: "to" | "purpose", s: string): string {
  const t = clean(s).replace(/^僅供\s*/, "");
  return clean(field === "purpose" ? t.replace(/\s*使用$/, "") : t);
}

export function findMissing(words: Words): Missing | null {
  for (const [field, name] of [["to", "交給誰"], ["purpose", "拿去做什麼"]] as const) {
    const s = core(field, words[field]);
    if (!s) return { field, why: `「${name}」還沒填，印出來會看不懂。` };
    const n = chars(s).length;
    if (n > MAX_CHARS) return { field, why: `最多 ${MAX_CHARS} 個字，現在 ${n} 個，縮短一點。` };
  }
  if (!formatDate(words.date)) return { field: "date", why: "選一下日期。" };
  return null;
}

/** 印在圖上的三段字；還沒填的地方先用括號占位，讓人看懂那裡會放什麼 */
export function stampParts(words: Words): string[] {
  const cut = (s: string) => {
    const c = chars(s.slice(0, 400));
    return c.length > MAX_CHARS ? `${c.slice(0, MAX_CHARS).join("")}…` : c.join("");
  };
  const to = cut(core("to", words.to)) || "（交給誰）";
  const purpose = cut(core("purpose", words.purpose)) || "（做什麼）";
  const date = formatDate(words.date);
  return [`僅供 ${to}`, `${purpose}使用`, ...(date ? [date] : [])];
}

export function stampText(words: Words): string {
  return stampParts(words).join(" ");
}

type Measure = (s: string) => number;

/** 先在段落之間換行；一段就太長時，才在字和字之間換 */
export function wrapParts(parts: string[], max: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = "";
  const push = (piece: string, gap: string) => {
    const next = line ? line + gap + piece : piece;
    if (measure(next) <= max) {
      line = next;
      return;
    }
    if (line) lines.push(line);
    line = "";
    if (measure(piece) <= max) {
      line = piece;
      return;
    }
    for (const c of chars(piece)) {
      if (line && measure(line + c) > max) {
        lines.push(line.trimEnd());
        line = "";
      }
      line += c;
    }
  };
  for (const p of parts) push(p, " ");
  if (line) lines.push(line);
  return lines;
}

const SIZE = { s: 0.034, m: 0.045, l: 0.06 } as const;
const TONE = { light: 0.24, mid: 0.38, dark: 0.58 } as const;
const COLOR = { red: "200,32,28", blue: "24,66,160", black: "20,20,20" } as const;
export const ANGLE = -27;

export function stampFontPx(W: number, H: number, size: Look["size"]): number {
  // 很細長的圖不能只看短邊，字會小到看不見
  return Math.max(Math.min(W, H) * SIZE[size], Math.max(W, H) * 0.016);
}

export type Layout = { px: number; lines: string[]; lineH: number; width: number; stepX: number; stepY: number; at: [number, number][] };

/** 把同一段字斜斜排滿整張；座標以畫面中心為原點，還沒轉 ANGLE 度 */
function arrange(W: number, H: number, parts: string[], px: number, maxWidth: number, measure: Measure): Layout {
  const lines = wrapParts(parts, Math.max(maxWidth, px * 8), measure);
  const width = Math.max(...lines.map(measure));
  const lineH = px * 1.28;
  const stepX = width + px * 1.9;
  const stepY = lineH * lines.length + px * 1.7;
  const rad = (Math.abs(ANGLE) * Math.PI) / 180;
  // 轉過之後要蓋到四個角
  const halfW = (W * Math.cos(rad) + H * Math.sin(rad)) / 2 + width;
  const halfH = (W * Math.sin(rad) + H * Math.cos(rad)) / 2 + stepY;
  const at: [number, number][] = [];
  const rows = Math.ceil(halfH / stepY);
  const cols = Math.ceil(halfW / stepX);
  for (let r = -rows; r <= rows; r++) {
    for (let c = -cols; c <= cols; c++) at.push([(c + (r % 2 ? 0.5 : 0)) * stepX, r * stepY]);
  }
  return { px, lines, lineH, width, stepX, stepY, at };
}

/** 每一段字（給誰、用途、日期）在一組裡的位置：沿著字每隔一個字寬取一點 */
function partPoints(l: Layout, parts: string[], measure: Measure): [number, number][][] {
  const left = parts.map((p) => chars(p).filter((c) => c.trim()).length);
  const out: [number, number][][] = parts.map(() => []);
  let now = 0;
  l.lines.forEach((line, i) => {
    const y = (i - (l.lines.length - 1) / 2) * l.lineH;
    const x0 = -measure(line) / 2;
    let from = 0;
    let done = "";
    const close = () => {
      const to = measure(done);
      const n = Math.max(1, Math.ceil((to - from) / l.px));
      for (let k = 0; k <= n; k++) out[now].push([x0 + from + ((to - from) * k) / n, y]);
      from = to;
    };
    for (const c of chars(line)) {
      done += c;
      if (c.trim() && --left[now] === 0) {
        close();
        if (now < parts.length - 1) now++;
      }
    }
    if (measure(done) - from > l.px * 0.5) close(); // 這一段還沒完，接到下一行
  });
  return out;
}

const EDGE = 0.12; // 四邊各裁掉這麼多
const HOLE = 0.25; // 再塗白長寬各四分之一的一塊

/** 三段字裡最少的那段，還有幾次看得完整：whole 整張、hole 塗白最要緊的一塊後、cut 四邊裁掉後、hard 裁掉又塗白 */
export function survivors(W: number, H: number, l: Layout, parts: string[], measure: Measure): { whole: number; hole: number; cut: number; hard: number } {
  const rad = (ANGLE * Math.PI) / 180;
  const [cos, sin, m] = [Math.cos(rad), Math.sin(rad), l.px * 0.45];
  // 每打一個字就要算一次，手機也要跟得上：先轉好每段字的形狀和外框，之後只搬位置；外框沒碰到就不用逐點看
  type Copy = { dx: number; dy: number; l: number; r: number; t: number; b: number };
  const shapes = partPoints(l, parts, measure).map((pts) => pts.map(([x, y]): [number, number] => [x * cos - y * sin, x * sin + y * cos]));
  const within = (edge: number) => (c: Copy) => c.l >= W * edge && c.r <= W * (1 - edge) && c.t >= H * edge && c.b <= H * (1 - edge);
  const all = shapes.map((pts) => {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...ys) - m, Math.max(...ys) + m];
    return l.at
      .map(([ax, ay]): Copy => {
        const dx = ax * cos - ay * sin + W / 2;
        const dy = ax * sin + ay * cos + H / 2;
        return { dx, dy, l: dx + x0, r: dx + x1, t: dy + y0, b: dy + y1 };
      })
      .filter(within(0));
  });
  const kept = all.map((s) => s.filter(within(EDGE)));
  const least = (sets: Copy[][]) => Math.min(...sets.map((s) => s.length));
  const [whole, cut] = [least(all), least(kept)];
  let [hole, hard] = [whole, cut];
  const N = 8;
  for (let i = 0; i <= N && hole; i++) {
    for (let j = 0; j <= N && hole; j++) {
      const x0 = (W * (1 - HOLE) * i) / N;
      const y0 = (H * (1 - HOLE) * j) / N;
      const [x1, y1] = [x0 + W * HOLE, y0 + H * HOLE];
      const clear = (s: Copy[], k: number) =>
        s.filter(
          (c) =>
            c.r <= x0 || c.l >= x1 || c.b <= y0 || c.t >= y1 ||
            !shapes[k].some(([x, y]) => c.dx + x + m > x0 && c.dx + x - m < x1 && c.dy + y + m > y0 && c.dy + y - m < y1),
        );
      hole = Math.min(hole, least(all.map(clear)));
      if (hard) hard = Math.min(hard, least(kept.map(clear)));
    }
  }
  return { whole, hole, cut, hard: Math.min(hard, hole) };
}

/** 字再小就看不清楚了 */
const MIN_PX = 0.02;

/**
 * 名字或用途很長時，一組字會大到整張只放得下一次，裁掉一邊就沒了。
 * 所以先用原本的大小，不夠再多換一行、縮小一點。「小」和「大」照「中」的結果等比例變，按了才看得出差別。
 */
export function layoutStamp(W: number, H: number, parts: string[], size: Look["size"], measureAt: (px: number) => Measure): Layout {
  const short = Math.min(W, H);
  const pick = (px: number) => {
    const measure = measureAt(px);
    const attempt = (r: number) => {
      const l = arrange(W, H, parts, px, short * r, measure);
      return { l, n: survivors(W, H, l, parts, measure) };
    };
    const rank = ({ n }: ReturnType<typeof attempt>) => Math.min(n.cut, n.hole) * 1e3 + n.whole;
    let top = attempt(0.94);
    for (const r of [0.7, 0.5, 0.4]) {
      if (top.n.hard) break; // 已經夠密，不用再試
      const next = attempt(r);
      if (next.n.hard || rank(next) > rank(top)) top = next;
    }
    return top;
  };
  const base = stampFontPx(W, H, "m");
  let px = base;
  let best = pick(px);
  while (!best.n.hard && px * 0.92 >= short * MIN_PX) best = pick((px *= 0.92));
  if (size === "m") return best.l;
  const mid = px;
  px = Math.max(short * MIN_PX, (mid * stampFontPx(W, H, size)) / base);
  best = pick(px);
  // 選「大」的人就是要大，標準放寬一點：裁邊、塗白各自撐得過就好
  while (!Math.min(best.n.cut, best.n.hole) && px * 0.95 > mid) best = pick((px *= 0.95));
  return best.l;
}

// ─── 畫 ───────────────────────────────────────────────
export type Scene = { w: number; h: number; turn: Turn; marks: Mark[]; words: Words; look: Look };
type Ctx = CanvasRenderingContext2D;

/** 塗黑時每一格畫面都要重畫，字沒改就不用重排。跟著 words 走，字清掉時這裡也一起不見 */
const laid = new WeakMap<Words, { key: string; layout: Layout }>();

function layoutFor(ctx: Ctx, W: number, H: number, words: Words, size: Look["size"]): Layout {
  const key = `${W}x${H}${size}`;
  const old = laid.get(words);
  if (old?.key === key) return old.layout;
  // 一律在沒有縮放的狀態、用 100px 量字寬再換算。有些瀏覽器量出來會跟著縮放變，預覽和成品就會排得不一樣
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `600 100px ${FONT_STACK}`;
  const seen = new Map<string, number>(); // 試不同大小時會一直量到同樣的字
  const wide = (s: string) => {
    let n = seen.get(s);
    if (n === undefined) seen.set(s, (n = ctx.measureText(s).width));
    return n;
  };
  const layout = layoutStamp(W, H, stampParts(words), size, (px) => (s) => (wide(s) * px) / 100);
  ctx.restore();
  laid.set(words, { key, layout });
  return layout;
}

export function drawStamp(ctx: Ctx, W: number, H: number, words: Words, look: Look) {
  const l = layoutFor(ctx, W, H, words, look.size);
  ctx.save();
  ctx.font = `600 ${l.px}px ${FONT_STACK}`;
  const alpha = TONE[look.tone];
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  ctx.translate(W / 2, H / 2);
  ctx.rotate((ANGLE * Math.PI) / 180);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  // 白色細邊讓字在深色背景上也看得見
  ctx.lineWidth = l.px * 0.09;
  ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.75})`;
  ctx.fillStyle = `rgba(${COLOR[look.color]},${alpha})`;
  for (const [x, y] of l.at) {
    l.lines.forEach((t, i) => {
      const ty = y + (i - (l.lines.length - 1) / 2) * l.lineH;
      ctx.strokeText(t, x, ty);
      ctx.fillText(t, x, ty);
    });
  }
  ctx.restore();
}

export function drawMark(ctx: Ctx, m: Mark, bleed: number) {
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  if (m.kind === "box") {
    const r = boxRect(m, bleed);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    return;
  }
  const width = m.size + bleed * 2;
  const p = m.pts;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  if (p.length > 2) ctx.stroke();
  // 只點一下也要有一個圓點
  ctx.beginPath();
  ctx.arc(p[0], p[1], width / 2, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 順序固定：照片 → 用途 → 黑框。黑框最後畫、完全不透明，底下的東西就不在圖裡了。
 * 呼叫前 ctx 的座標要是「轉向之後的原尺寸」；預覽只是先縮放再呼叫同一個函式。
 */
export function drawScene(ctx: Ctx, source: CanvasImageSource, s: Scene, extra: Mark[] = []) {
  const { w, h, turn } = s;
  const out = outSize(w, h, turn);
  const m = turnMatrix(w, h, turn);
  ctx.save();
  ctx.transform(...m);
  ctx.imageSmoothingEnabled = true;
  // 縮到一半以下才需要高品質；放大時用它，慢的手機會先頓一兩秒
  const now = ctx.getTransform();
  ctx.imageSmoothingQuality = Math.hypot(now.a, now.b) < 0.5 ? "high" : "low";
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();
  drawStamp(ctx, out.w, out.h, s.words, s.look);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, out.w, out.h);
  ctx.clip();
  ctx.transform(...m);
  const bleed = bleedOf(w, h);
  for (const k of s.marks) drawMark(ctx, k, bleed);
  for (const k of extra) drawMark(ctx, k, bleed);
  ctx.restore();
}

/** 存檔後要抽查的點（轉向之後的座標）：框的四邊、四角和中間，塗過的線上每一段 */
export function probePoints(s: Scene, half: number, limit = 3600): [number, number][] {
  const pts: [number, number][] = [];
  const out = outSize(s.w, s.h, s.turn);
  const add = (x: number, y: number) => {
    const [X, Y] = toOut(x, y, s.w, s.h, s.turn);
    if (X >= half && Y >= half && X <= out.w - half && Y <= out.h - half) pts.push([X, Y]);
  };
  for (const m of s.marks) {
    if (m.kind === "box") {
      const ix = Math.min(half, m.w / 2);
      const iy = Math.min(half, m.h / 2);
      const nx = Math.min(24, Math.max(2, Math.ceil(m.w / (half * 2))));
      const ny = Math.min(12, Math.max(2, Math.ceil(m.h / (half * 2))));
      for (let i = 0; i <= nx; i++)
        for (let j = 0; j <= ny; j++) add(m.x + ix + ((m.w - ix * 2) * i) / nx, m.y + iy + ((m.h - iy * 2) * j) / ny);
    } else {
      for (let i = 0; i < m.pts.length; i += 2) add(m.pts[i], m.pts[i + 1]);
    }
  }
  if (pts.length <= limit) return pts;
  const step = pts.length / limit;
  return Array.from({ length: limit }, (_, i) => pts[Math.floor(i * step)]);
}
