// Highlights and ash are composited over the paintings. All marks use stage
// coordinates, independent of display size or device pixel ratio.
const turn = Math.PI * 2;
const fract = (n: number) => n - Math.floor(n);
const sample = (seed: number) => fract(Math.sin(seed * 37.16 + 1.9) * 42791.3);

export class Forecourt {
  private ctx: CanvasRenderingContext2D;
  private x = 0;
  private ink = '';
  private age = 0;
  private last = 0;
  private reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.ctx.setTransform(canvas.width / 960, 0, 0, canvas.height / 412, 0, 0);
  }

  focus(x: number, ink: string) {
    this.x = x;
    this.ink = ink;
    this.age = 0;
    if (this.reduce.matches) this.ctx.clearRect(0, 0, 960, 412);
  }

  private light(x: number, y: number, r: number, color: string, power: number) {
    const c = this.ctx;
    const fill = c.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, color);
    fill.addColorStop(0.42, color + '52');
    fill.addColorStop(1, color + '00');
    c.globalAlpha = power;
    c.fillStyle = fill;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  private sparks(t: number, x: number, y: number, spread: number, height: number, count: number, color: string) {
    const c = this.ctx;
    for (let i = 0; i < count; i++) {
      const k = i * 4.761 + x;
      const p = fract(t * (0.14 + 0.58 * sample(k + 2)) + sample(k));
      const r = sample(k + 4) ** 3 * 1.47 + 0.43;
      const px = x + (sample(k + 1) - 0.5) * spread + p * 28 * Math.sin(k + t * 2.23);
      const py = y - p * height * (0.58 + 0.46 * sample(k + 3));
      const a = Math.sin(p * Math.PI) * (0.63 + 0.29 * Math.cos(k + 9 * t));
      if (r > 1.35) this.light(px, py, 6 * r, color, a * 0.57);
      c.globalAlpha = a;
      c.fillStyle = i % 4 ? color : '#fff6b8';
      c.beginPath();
      c.ellipse(px, py, r * 0.59, r * 1.62, 0.4, 0, turn);
      c.fill();
    }
  }

  paint(ms: number) {
    if (this.reduce.matches || ms - this.last < 1000 / 45) return;
    this.age += Math.min(50, Math.max(0, ms - this.last)) * 0.001;
    this.last = ms;
    const t = ms * 0.001;
    const c = this.ctx;
    c.clearRect(0, 0, 960, 412);
    c.globalCompositeOperation = 'lighter';
    // Fire in both braziers and the rose windows.
    for (const x of [49, 911]) {
      this.light(x, 286, 64, '#ff630c', 0.35 + 0.12 * Math.sin(t * 11 + x));
      this.sparks(t, x, 299, 38, 127, 25, '#ffaa51');
    }
    this.light(484, 172, 72, '#ffaa5c', 0.18 + 0.09 * Math.cos(t * 1.7));
    this.light(185, 75, 43, '#ff7936', 0.1 + 0.1 * Math.sin(t * 2));
    this.sparks(t * 0.48, 480, 391, 980, 419, 82, '#ffae6a');
    const energy = Math.max(0, 1 - this.age * 1.45);
    this.sparks(t, this.x, 380, 183, 150, 34, this.ink);
    // A brief ring of sparks leaves the floor when the player moves the cursor.
    if (energy > 0) {
      const u = 1 - energy;
      for (let i = 0; i < 53; i++) {
        const angle = turn * sample(i);
        const radius = 55 + (1 - energy ** 3) * (39 + sample(i + 23) * 49);
        const dx = radius * Math.cos(angle);
        const y = 369 + 0.107 * radius * Math.sin(angle) - u * (sample(i + 1) * 187 + 18) + 69 * u * u;
        this.light(this.x + dx, y, 10, this.ink, energy * 0.58);
        c.globalAlpha = energy;
        c.fillStyle = '#fff0b1';
        c.fillRect(this.x + dx, y, 1.6, energy * 6);
      }
    }
  }
}
