// 刮下來的銀屑：先在空中掉，落到桌上會堆起來。純裝飾，不影響任何數字。
type Flake = { x: number; y: number; vx: number; vy: number; r: number; spin: number; turn: number; tone: number };
const TONES = ["#F1F2F4", "#CDD0D6", "#A9AEB8", "#8C919C"];
const MAX = 260;
const COL = 3;

export class Flakes {
  private air: CanvasRenderingContext2D | null;
  private pile: CanvasRenderingContext2D | null;
  private list: Flake[] = [];
  private heights = new Float32Array(1);
  private w = 0;
  private h = 0;
  private raf = 0;
  private last = 0;
  private still = false;

  constructor(private airEl: HTMLCanvasElement, private pileEl: HTMLCanvasElement) {
    this.air = airEl.getContext("2d");
    this.pile = pileEl.getContext("2d");
    this.still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.resize();
  }

  /** 尺寸真的變了才重設，手機網址列收合時桌上的銀屑才不會不見 */
  resize() {
    const box = this.airEl.getBoundingClientRect();
    const w = Math.round(box.width), h = Math.round(box.height);
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    const k = Math.min(2, window.devicePixelRatio || 1);
    for (const [el, c] of [[this.airEl, this.air], [this.pileEl, this.pile]] as const) {
      el.width = w * k;
      el.height = h * k;
      c?.setTransform(k, 0, 0, k, 0, 0);
    }
    this.heights = new Float32Array(Math.ceil(w / COL) + 1);
    this.list = [];
  }

  /** 從 (x, y) 噴 n 片。座標是相對舞台左上角 */
  drop(x: number, y: number, n: number, vx = 0, vy = 0, spread = 14) {
    if (this.still) return;
    for (let i = 0; i < n && this.list.length < MAX; i++) {
      this.list.push({
        x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread,
        vx: vx * (0.1 + Math.random() * 0.25) + (Math.random() - 0.5) * 90, vy: vy * 0.12 - Math.random() * 70,
        r: 1.3 + Math.random() * 2.4, spin: Math.random() * 6, turn: (Math.random() - 0.5) * 14, tone: Math.floor(Math.random() * TONES.length),
      });
    }
    if (!this.raf && this.list.length) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.step);
    }
  }

  private draw(c: CanvasRenderingContext2D, f: Flake) {
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.spin);
    c.fillStyle = TONES[f.tone];
    c.beginPath();
    c.moveTo(-f.r, -f.r * 0.5);
    c.lineTo(f.r * 0.7, -f.r * 0.8);
    c.lineTo(f.r, f.r * 0.4);
    c.lineTo(-f.r * 0.4, f.r * 0.7);
    c.fill();
    c.restore();
  }

  private step = (now: number) => {
    const dt = Math.min(0.034, (now - this.last) / 1000);
    this.last = now;
    const c = this.air;
    if (!c) return;
    c.clearRect(0, 0, this.w, this.h);
    this.list = this.list.filter((f) => {
      f.vy += 1150 * dt;
      f.vx *= 1 - 1.6 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.spin += f.turn * dt;
      if (f.x < 1 || f.x > this.w - 1) f.vx *= -0.4;
      f.x = Math.min(this.w - 1, Math.max(1, f.x));
      let i = Math.round(f.x / COL);
      const floor = this.h - 2 - this.heights[i];
      if (f.y < floor) {
        this.draw(c, f);
        return true;
      }
      // 往比較低的那邊滑一格，堆出來才像小山
      const left = this.heights[i - 1] ?? 99, right = this.heights[i + 1] ?? 99;
      if (this.heights[i] > Math.min(left, right) + 1) i += left < right ? -1 : 1;
      if (this.heights[i] < 16) this.heights[i] += 0.5;
      f.x = i * COL + (Math.random() - 0.5) * COL;
      f.y = this.h - 2 - this.heights[i];
      if (this.pile) this.draw(this.pile, f);
      return false;
    });
    this.raf = this.list.length ? requestAnimationFrame(this.step) : 0;
  };

  clear() {
    this.list = [];
    this.heights.fill(0);
    this.air?.clearRect(0, 0, this.w, this.h);
    this.pile?.clearRect(0, 0, this.w, this.h);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.list = [];
  }
}
