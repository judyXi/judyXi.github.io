// 畫布上的操作：手指塗、拉框、兩指放大、放大鏡、鍵盤微調。
// 手指的位置馬上換算成原照片座標再記下來，之後怎麼縮放、轉向都對得準。
import type { Photo } from "./photo";
import { boxFrom, drawScene, hitBox, outSize, toOut, toPhoto, type Box, type Mark, type Scene } from "./scene";

export type Tool = "brush" | "box" | "pan";
export type BoardState = { photo: Photo; scene: Scene; active: boolean; tool: Tool; brush: number; selected: number | null };
export type BoardEvents = {
  /** merge：連續按方向鍵算同一次動作，復原一次就回去 */
  commit(marks: Mark[], selected: number | null, merge?: boolean): void;
  select(id: number | null): void;
  zoomed(ratio: number): void;
};

type Pt = { x: number; y: number };
type Rect = { l: number; t: number; r: number; b: number };
type Gesture =
  | { type: "stroke"; size: number; pts: number[] }
  | { type: "draw"; from: Pt; to: Pt; css: Pt; moved: boolean }
  | { type: "move"; box: Box; from: Pt; rect: Rect; now: Rect; moved: boolean }
  | { type: "size"; box: Box; fixed: Pt; now: Rect; moved: boolean }
  | { type: "pan"; from: Pt; view: View }
  | { type: "pinch"; dist: number; mid: Pt; view: View }
  | { type: "wait" };
type View = { k: number; x: number; y: number };

const PAD = 8;
const MAX_ZOOM = 10;
const HANDLE_OUT = 9; // 把手畫在框的外面，框很小時才不會擋住
const LOUPE = 116;

export function createBoard(canvas: HTMLCanvasElement, loupe: HTMLCanvasElement, on: BoardEvents) {
  const ctx = canvas.getContext("2d")!;
  const lctx = loupe.getContext("2d")!;
  const pointers = new Map<number, Pt>();
  let s: BoardState | null = null;
  let cw = 0;
  let ch = 0;
  let view: View = { k: 1, x: 0, y: 0 };
  let fitK = 1;
  let g: Gesture | null = null;
  let hover: Pt | null = null;
  let finger: Pt | null = null;
  let raf = 0;
  let lastZoom = 0;

  const dpr = () => Math.min(3, window.devicePixelRatio || 1);
  const size = () => outSize(s!.scene.w, s!.scene.h, s!.scene.turn);
  const outAt = (p: Pt): Pt => ({ x: (p.x - view.x) / view.k, y: (p.y - view.y) / view.k });
  const photoAt = (o: Pt): [number, number] => toPhoto(o.x, o.y, s!.scene.w, s!.scene.h, s!.scene.turn);
  const isFit = () => view.k <= fitK * 1.001;

  function rectOf(b: Box): Rect {
    const { w, h, turn } = s!.scene;
    const [x0, y0] = toOut(b.x, b.y, w, h, turn);
    const [x1, y1] = toOut(b.x + b.w, b.y + b.h, w, h, turn);
    return { l: Math.min(x0, x1), t: Math.min(y0, y1), r: Math.max(x0, x1), b: Math.max(y0, y1) };
  }

  function boxOf(id: number, r: Rect): Box {
    const [x0, y0] = photoAt({ x: r.l, y: r.t });
    const [x1, y1] = photoAt({ x: r.r, y: r.b });
    return { kind: "box", id, ...boxFrom(x0, y0, x1, y1, s!.scene.w, s!.scene.h) };
  }

  const nextId = () => s!.scene.marks.reduce((n, m) => (m.kind === "box" ? Math.max(n, m.id) : n), 0) + 1;
  const selectedBox = () => s!.scene.marks.find((m): m is Box => m.kind === "box" && m.id === s!.selected) ?? null;
  const swap = (b: Box) => s!.scene.marks.map((m) => (m.kind === "box" && m.id === b.id ? b : m));

  // ─── 畫面範圍 ───────────────────────────────────────
  function fitView() {
    if (!s || !cw || !ch) return;
    const o = size();
    fitK = Math.max(0.0001, Math.min((cw - PAD * 2) / o.w, (ch - PAD * 2) / o.h));
    view = { k: fitK, x: 0, y: 0 };
    clamp();
  }

  function clamp() {
    const o = size();
    view.k = Math.min(fitK * MAX_ZOOM, Math.max(fitK, view.k));
    const axis = (v: number, len: number, room: number) => {
      const full = len * view.k;
      return full <= room - PAD * 2 + 0.5 ? (room - full) / 2 : Math.min(PAD, Math.max(room - full - PAD, v));
    };
    view.x = axis(view.x, o.w, cw);
    view.y = axis(view.y, o.h, ch);
    const z = Math.round((view.k / fitK) * 10) / 10;
    if (z !== lastZoom) on.zoomed((lastZoom = z));
    draw();
  }

  function zoomAt(p: Pt, k: number) {
    const o = outAt(p);
    const nk = Math.min(fitK * MAX_ZOOM, Math.max(fitK, k));
    view = { k: nk, x: p.x - o.x * nk, y: p.y - o.y * nk };
    clamp();
  }

  // ─── 畫 ─────────────────────────────────────────────
  function draw() {
    if (!raf) raf = requestAnimationFrame(paint);
  }

  /** 還沒放開手指的那一筆，也用同一個函式畫出來 */
  function live(): { scene: Scene; extra: Mark[] } {
    const scene = s!.scene;
    if (g?.type === "stroke") return { scene, extra: [{ kind: "stroke", size: g.size, pts: g.pts }] };
    if (g?.type === "draw" && g.moved) return { scene, extra: [boxOf(0, drawnRect(g))] };
    if ((g?.type === "move" || g?.type === "size") && g.moved) return { scene: { ...scene, marks: swap(boxOf(g.box.id, g.now)) }, extra: [] };
    return { scene, extra: [] };
  }

  function paint() {
    raf = 0;
    if (!s || !cw || !ch) return;
    const d = dpr();
    const W = Math.round(cw * d);
    const H = Math.round(ch * d);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const { scene, extra } = live();
    const source = view.k * d * scene.w > s.photo.small.width * 1.05 ? s.photo.full : s.photo.small;
    if (!source.width) return; // 剛換照片，舊的已經放掉
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(d * view.k, 0, 0, d * view.k, d * view.x, d * view.y);
    drawScene(ctx, source, scene, extra);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (s.active) {
      const b = selectedBox();
      if (b) drawHandles(g && "now" in g ? g.now : rectOf(b));
      if (hover && !g && s.tool === "brush") ring(ctx, hover.x, hover.y, s.brush / 2);
    }
    paintLoupe(d, source, scene, extra);
  }

  function ring(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.lineWidth = 3;
    c.strokeStyle = "rgba(255,255,255,.9)";
    c.stroke();
    c.lineWidth = 1.5;
    c.strokeStyle = "#17407F";
    c.stroke();
  }

  function corners(r: Rect): Pt[] {
    const l = r.l * view.k + view.x - HANDLE_OUT;
    const t = r.t * view.k + view.y - HANDLE_OUT;
    const R = r.r * view.k + view.x + HANDLE_OUT;
    const b = r.b * view.k + view.y + HANDLE_OUT;
    return [{ x: l, y: t }, { x: R, y: t }, { x: R, y: b }, { x: l, y: b }];
  }

  function drawHandles(r: Rect) {
    const c = corners(r);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFD66B";
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(c[0].x, c[0].y, c[2].x - c[0].x, c[2].y - c[0].y);
    ctx.setLineDash([]);
    for (const p of c) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#17407F";
      ctx.stroke();
    }
  }

  /** 手指會擋住正在塗的地方，所以在對面角落放大給你看 */
  function paintLoupe(d: number, source: CanvasImageSource, scene: Scene, extra: Mark[]) {
    const show = !!finger && !!g && (g.type === "stroke" || g.type === "size" || (g.type === "draw" && g.moved));
    loupe.hidden = !show;
    if (!show || !finger) return;
    loupe.dataset.side = finger.x < cw / 2 ? "right" : "left";
    const W = Math.round(LOUPE * d);
    if (loupe.width !== W) loupe.width = loupe.height = W;
    const o = outAt(finger);
    const k = view.k * 2;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.fillStyle = "#17305E";
    lctx.fillRect(0, 0, W, W);
    lctx.setTransform(d * k, 0, 0, d * k, d * (LOUPE / 2 - o.x * k), d * (LOUPE / 2 - o.y * k));
    drawScene(lctx, source, scene, extra);
    lctx.setTransform(d, 0, 0, d, 0, 0);
    ring(lctx, LOUPE / 2, LOUPE / 2, g!.type === "stroke" ? s!.brush : 5);
  }

  // ─── 手勢 ───────────────────────────────────────────
  const at = (e: PointerEvent): Pt => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** 拉框時只有橫著劃過去，也當成一條，不會什麼都沒留下 */
  function drawnRect(d: Extract<Gesture, { type: "draw" }>): Rect {
    const r = { l: Math.min(d.from.x, d.to.x), t: Math.min(d.from.y, d.to.y), r: Math.max(d.from.x, d.to.x), b: Math.max(d.from.y, d.to.y) };
    const thin = 10 / view.k;
    const half = s!.brush / 2 / view.k;
    if (r.b - r.t < thin) {
      const m = (r.t + r.b) / 2;
      r.t = m - half;
      r.b = m + half;
    }
    if (r.r - r.l < thin) {
      const m = (r.l + r.r) / 2;
      r.l = m - half;
      r.r = m + half;
    }
    return r;
  }

  function begin(p: Pt, touch: boolean): Gesture {
    const o = outAt(p);
    if (s!.tool === "pan") return { type: "pan", from: p, view: { ...view } };
    if (s!.tool === "brush") {
      const [x, y] = photoAt(o);
      return { type: "stroke", size: s!.brush / view.k, pts: [x, y] };
    }
    const box = selectedBox();
    if (box) {
      const rect = rectOf(box);
      const c = corners(rect);
      const reach = touch ? 24 : 13;
      const i = c.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) <= reach);
      if (i >= 0) {
        const fixed = [{ x: rect.r, y: rect.b }, { x: rect.l, y: rect.b }, { x: rect.l, y: rect.t }, { x: rect.r, y: rect.t }][i];
        return { type: "size", box, fixed, now: rect, moved: false };
      }
      if (o.x >= rect.l && o.x <= rect.r && o.y >= rect.t && o.y <= rect.b) return { type: "move", box, from: o, rect, now: rect, moved: false };
    }
    return { type: "draw", from: o, to: o, css: p, moved: false };
  }

  function follow(p: Pt) {
    if (!g) return;
    const o = outAt(p);
    const lim = size();
    if (g.type === "stroke") {
      const [x, y] = photoAt(o);
      const n = g.pts.length;
      if (Math.hypot(x - g.pts[n - 2], y - g.pts[n - 1]) * view.k >= 1) g.pts.push(x, y);
    } else if (g.type === "draw") {
      g.to = o;
      if (Math.hypot(p.x - g.css.x, p.y - g.css.y) > 6) g.moved = true;
    } else if (g.type === "move") {
      const { l, t, r, b } = g.rect;
      const dx = Math.min(lim.w - r, Math.max(-l, o.x - g.from.x));
      const dy = Math.min(lim.h - b, Math.max(-t, o.y - g.from.y));
      if (g.moved || Math.hypot(dx, dy) * view.k > 3) {
        g.moved = true;
        g.now = { l: l + dx, t: t + dy, r: r + dx, b: b + dy };
      }
    } else if (g.type === "size") {
      const min = 6 / view.k;
      const sx = g.fixed.x <= (g.now.l + g.now.r) / 2 ? 1 : -1;
      const sy = g.fixed.y <= (g.now.t + g.now.b) / 2 ? 1 : -1;
      // 把手在框外面一點點，扣掉這段距離，邊才會跟著手指走
      const x = Math.min(lim.w, Math.max(0, o.x - (sx * HANDLE_OUT) / view.k));
      const y = Math.min(lim.h, Math.max(0, o.y - (sy * HANDLE_OUT) / view.k));
      const ex = sx > 0 ? Math.max(g.fixed.x + min, x) : Math.min(g.fixed.x - min, x);
      const ey = sy > 0 ? Math.max(g.fixed.y + min, y) : Math.min(g.fixed.y - min, y);
      g.moved = true;
      g.now = { l: Math.min(g.fixed.x, ex), t: Math.min(g.fixed.y, ey), r: Math.max(g.fixed.x, ex), b: Math.max(g.fixed.y, ey) };
    } else if (g.type === "pan") {
      view = { k: view.k, x: g.view.x + p.x - g.from.x, y: g.view.y + p.y - g.from.y };
      clamp();
    }
  }

  function finish() {
    const done = g;
    g = null;
    finger = null;
    if (!done || !s) return draw();
    const { scene } = s;
    if (done.type === "stroke") on.commit([...scene.marks, { kind: "stroke", size: done.size, pts: done.pts }], null);
    else if (done.type === "draw") {
      if (done.moved) {
        const b = boxOf(nextId(), drawnRect(done));
        // 整個拉在照片外面就不算
        // 畫完不自動選取：不然緊接著在旁邊拉下一個框，會改到這一個
        if (b.w * view.k >= 1 && b.h * view.k >= 1) on.commit([...scene.marks, b], null);
      } else {
        const [x, y] = photoAt(done.from);
        on.select(hitBox(scene.marks, x, y, 6 / view.k)?.id ?? null);
      }
    } else if ((done.type === "move" || done.type === "size") && done.moved) on.commit(swap(boxOf(done.box.id, done.now)), done.box.id);
    draw();
  }

  function cancel() {
    pointers.clear();
    g = null;
    finger = null;
    draw();
  }

  function startPinch() {
    const [a, b] = [...pointers.values()];
    g = { type: "pinch", dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: { ...view } };
    finger = null;
  }

  function down(e: PointerEvent) {
    if (!s?.active || (e.pointerType === "mouse" && !(e.buttons & 1))) return;
    // 整頁被選取時（全選，或拖曳時不小心反白），在上面按住會變成「拖走圖片」，怎麼塗都塗不上去
    window.getSelection()?.removeAllRanges();
    const p = at(e);
    pointers.set(e.pointerId, p);
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // 指標已經離開畫面，抓不住也沒關係
    }
    canvas.focus({ preventScroll: true });
    // 第二根手指放下來就是要縮放，剛才那一筆不算
    if (pointers.size === 2) startPinch();
    else if (pointers.size > 2) g = { type: "wait" };
    else {
      g = begin(p, e.pointerType !== "mouse");
      finger = e.pointerType === "mouse" ? null : p;
    }
    hover = null;
    draw();
  }

  function move(e: PointerEvent) {
    if (!s?.active) return;
    const p = at(e);
    const mouse = e.pointerType === "mouse";
    const held = !!(e.buttons & 1);
    // 有些瀏覽器偶爾漏掉「放開」或「按下」的通知。以滑鼠真正的狀態為準，不然沒按著也會一直塗
    if (mouse && !held && pointers.delete(e.pointerId)) finish();
    if (!pointers.has(e.pointerId)) {
      if (mouse && held && hover) return down(e);
      hover = mouse && !held ? p : null;
      return draw();
    }
    pointers.set(e.pointerId, p);
    if (g?.type === "pinch") {
      const [a, b] = [...pointers.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const v = g.view;
      const k = Math.min(fitK * MAX_ZOOM, Math.max(fitK, (v.k * Math.hypot(a.x - b.x, a.y - b.y)) / g.dist));
      view = { k, x: mid.x - ((g.mid.x - v.x) / v.k) * k, y: mid.y - ((g.mid.y - v.y) / v.k) * k };
      return clamp();
    }
    const steps = g?.type === "stroke" && e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (steps.length > 1) steps.forEach((c) => follow(at(c)));
    follow(p);
    if (finger) finger = p;
    draw();
  }

  function up(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return;
    if (g?.type === "pinch" || g?.type === "wait") {
      // 放開一根手指後，剩下那根不要突然開始塗
      g = pointers.size ? { type: "wait" } : null;
      return draw();
    }
    if (s?.active) follow(at(e));
    finish();
  }

  function abort(e: PointerEvent) {
    if (pointers.has(e.pointerId)) cancel();
  }

  function leave() {
    hover = null;
    draw();
  }

  function wheel(e: WheelEvent) {
    if (!s?.active || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomAt({ x: e.clientX - r.left, y: e.clientY - r.top }, view.k * Math.exp(-e.deltaY * 0.01));
  }

  const noMenu = (e: Event) => {
    if (s?.active) e.preventDefault();
  };
  const noDrag = (e: Event) => e.preventDefault();

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", abort);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("contextmenu", noMenu);
  canvas.addEventListener("dragstart", noDrag);
  const watch = new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect();
    if (r.width === cw && r.height === ch) return;
    const wasFit = isFit();
    const mid = s && cw ? outAt({ x: cw / 2, y: ch / 2 }) : null;
    const zoom = view.k / fitK;
    cw = r.width;
    ch = r.height;
    if (g) cancel();
    fitView();
    if (!wasFit && mid && s) {
      const k = fitK * zoom;
      view = { k, x: cw / 2 - mid.x * k, y: ch / 2 - mid.y * k };
      clamp();
    }
  });
  watch.observe(canvas);

  return {
    update(next: BoardState) {
      const prev = s;
      s = next;
      const fresh = !prev || prev.photo !== next.photo || prev.scene.turn !== next.scene.turn;
      if (g && (fresh || prev.active !== next.active || prev.tool !== next.tool)) cancel();
      if (fresh || (prev.active && !next.active)) fitView();
      draw();
    },
    zoom(f: number) {
      if (s) zoomAt({ x: cw / 2, y: ch / 2 }, view.k * f);
    },
    /** 在看得到的範圍中間放一個框，不用拖曳也能遮 */
    addBox() {
      if (!s) return;
      const c = outAt({ x: cw / 2, y: ch / 2 });
      const o = size();
      const w = Math.min(o.w, (cw * 0.45) / view.k);
      const h = Math.min(o.h, Math.max(28, ch * 0.1) / view.k);
      const b = boxOf(nextId(), { l: c.x - w / 2, t: c.y - h / 2, r: c.x + w / 2, b: c.y + h / 2 });
      on.commit([...s.scene.marks, b], b.id);
      canvas.focus({ preventScroll: true });
    },
    /** 方向鍵：有選到框就動框，沒有就移動畫面。回傳 false 代表這個鍵我不處理 */
    arrow(dx: number, dy: number, resize: boolean): boolean {
      if (!s?.active) return false;
      const b = selectedBox();
      if (!b) {
        if (isFit()) return false;
        view = { ...view, x: view.x - dx * 40, y: view.y - dy * 40 };
        clamp();
        return true;
      }
      const o = size();
      const step = Math.max(1, 3 / view.k);
      const r = rectOf(b);
      if (resize) {
        r.r = Math.min(o.w, Math.max(r.l + step * 2, r.r + dx * step));
        r.b = Math.min(o.h, Math.max(r.t + step * 2, r.b + dy * step));
      } else {
        const mx = Math.min(o.w - r.r, Math.max(-r.l, dx * step));
        const my = Math.min(o.h - r.b, Math.max(-r.t, dy * step));
        r.l += mx;
        r.r += mx;
        r.t += my;
        r.b += my;
      }
      on.commit(swap(boxOf(b.id, r)), b.id, true);
      return true;
    },
    destroy() {
      cancelAnimationFrame(raf);
      watch.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", abort);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("contextmenu", noMenu);
      canvas.removeEventListener("dragstart", noDrag);
      s = null;
    },
  };
}

export type Board = ReturnType<typeof createBoard>;
