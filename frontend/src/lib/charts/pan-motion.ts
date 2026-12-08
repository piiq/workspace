type Position = { x: number; y: number; time: number };
export class ChartPanMotion {
  private current?: { x: number; y: number };
  private samples: Position[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private frame?: number;
  constructor(private readonly moved: (dx: number, dy: number) => void) {}
  start(x: number, y: number) {
    this.cancel();
    this.current = { x, y };
    this.timer = setInterval(() => {
      if (!this.current) return;
      this.samples.push({ ...this.current, time: Date.now() });
      if (this.samples.length > 16) this.samples.shift();
    }, 16);
  }
  update(x: number, y: number) {
    const previous = this.current;
    this.current = { x, y };
    if (previous) this.moved(previous.x - x, previous.y - y);
  }
  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    const first = this.samples[0];
    const last = this.samples.at(-1);
    this.current = undefined;
    this.samples = [];
    if (!first || !last || last.time <= first.time) return;
    const vx = (last.x - first.x) / (last.time - first.time);
    const vy = (last.y - first.y) / (last.time - first.time);
    const speed = Math.hypot(vx, vy);
    if (!speed) return;
    const rate = -Math.log(0.99);
    const start = performance.now();
    let elapsed = 0;
    const tick = (time: number) => {
      const t = Math.max(0, time - start);
      const distance = (Math.exp(-rate * elapsed) - Math.exp(-rate * t)) / rate;
      this.moved(-vx * distance, -vy * distance);
      elapsed = t;
      if ((speed * Math.exp(-rate * t)) / rate >= 1)
        this.frame = requestAnimationFrame(tick);
      else this.frame = undefined;
    };
    this.frame = requestAnimationFrame((time) => {
      elapsed = Math.max(0, time - start);
      this.frame = requestAnimationFrame(tick);
    });
  }
  cancel() {
    clearInterval(this.timer);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.timer = undefined;
    this.frame = undefined;
    this.samples = [];
    this.current = undefined;
  }
}
