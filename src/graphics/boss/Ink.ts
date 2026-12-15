// Local coordinates are in game pixels, with the origin between the feet.
// Mirroring is done once on the finished texture so the skeleton always faces right.
export type Paint = string | CanvasGradient;
export const ink = '#100d1b';
export const bone = ['#fffee0', '#edcf97', '#936757', '#493244'];
export const gold = ['#fff4af', '#eba747', '#a55126', '#4d2830'];
export const steel = ['#d8f6ff', '#89a4c3', '#495075', '#27213b'];
export const obsidian = ['#9881ab', '#46375f', '#241932', '#160e25'];

export class Ink {
  constructor(readonly c: CanvasRenderingContext2D) {}

  at(x: number, y: number, angle: number, draw: () => void, sx = 1, sy = sx): void {
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(sx, sy);
    draw();
    c.restore();
  }

  pair(draw: (side: number) => void): void {
    for (const side of [-1, 1]) this.at(0, 0, 0, () => draw(side), side, 1);
  }

  grad(x: number, y: number, dx: number, dy: number, colors: string[]): CanvasGradient {
    const g = this.c.createLinearGradient(x, y, x + dx, y + dy);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  metal(y: number, size: number, colors = steel): CanvasGradient {
    return this.grad(-size * 0.35, y, size * 0.5, size, colors);
  }

  private finish(p: Path2D, fill: Paint | null, stroke: Paint | null, w: number): void {
    const c = this.c;
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke && w > 0) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      c.stroke(p);
    }
  }

  path(d: string, fill: Paint | null, edge: Paint | null = ink, w = 2): void {
    this.finish(new Path2D(d), fill, edge, w);
  }

  poly(xy: number[], fill: Paint | null, edge: Paint | null = ink, w = 2): void {
    const p = new Path2D();
    p.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
    p.closePath();
    this.finish(p, fill, edge, w);
  }

  stroke(d: string, color: Paint, width = 1.5): void {
    this.path(d, null, color, width);
  }

  oval(x: number, y: number, rx: number, ry: number, fill: Paint | null, edge: Paint | null = ink, w = 1.8): void {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    this.finish(p, fill, edge, w);
  }

  glow(x: number, y: number, r: number, color: string, opacity = 0.65): void {
    const c = this.c;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha *= opacity;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color + '00');
    this.oval(x, y, r, r, g, null);
    c.restore();
  }

  jewel(x: number, y: number, r: number, color: string): void {
    this.at(x, y, 0, () => {
      this.poly([0, -r * 1.35, r, 0, 0, r * 1.35, -r, 0], this.metal(-r, 2 * r, gold), ink, 1.2);
      this.poly(
        [0, -r, r * 0.65, 0, 0, r, -r * 0.65, 0],
        this.grad(0, -r, 0, 2 * r, ['#ffffff', color, '#220f35']),
        ink,
        0.8
      );
      this.glow(0, 0, r * 2.2, color, 0.5);
    });
  }

  // A tapered joint-to-joint segment with a narrow bevel on the lit side.
  limb(x: number, y: number, tx: number, ty: number, r: number, end: number, palette: string[]): void {
    const len = Math.hypot(tx - x, ty - y);
    this.at(x, y, Math.atan2(ty - y, tx - x), () => {
      this.poly(
        [
          -r * 0.5,
          0,
          0,
          -r,
          len * 0.6,
          -r * 0.88,
          len,
          -end,
          len + end * 0.45,
          0,
          len,
          end,
          len * 0.34,
          r * 0.92,
          0,
          r,
        ],
        this.grad(0, -r, 0, r * 2, palette)
      );
      this.poly([0, -r + 1, len * 0.65, -r * 0.7, len, -end + 0.7, len * 0.45, -r * 0.32], palette[0], null);
    });
  }

  horn(x: number, y: number, angle: number, size: number, palette = bone): void {
    this.at(
      x,
      y,
      angle,
      () => {
        this.path('M-7 2Q-5 -8 8 -15Q21 -23 21 -36C30 -21 18 -10 12 -4L6 5Z', this.metal(-34, 36, palette), ink, 2);
        this.stroke('M-4 -2Q-1 -9 12 -15L19 -21', palette[0], 1.7);
        this.stroke('M-3 -6L10 -2M4 -12L14 -7M12 -17L19 -12', palette[3], 1.4);
        this.path('M-9 -1L-5 -6L11 1L7 7Z', this.metal(-6, 14, gold), ink, 1.3);
      },
      size
    );
  }

  flame(x: number, y: number, scale: number, t: number, color: string): void {
    this.at(
      x,
      y,
      0,
      () => {
        const a = 5 * Math.sin(t * 9 + x),
          h = 34 + Math.cos(t * 7 + y) * 6;
        this.glow(0, -11, 23, color, 0.45);
        this.path(
          `M0 0 Q-14 -4 -9 -25 L-4 -17 Q4 -22 ${a} ${-h} Q14 -22 7 -9 L12 -15 Q12 0 0 0Z`,
          this.grad(0, -h, 0, h, [color + '44', color, '#fff8c4']),
          null
        );
        this.path('M0 -1Q-7 -3 -4 -12L-1 -8L3 -19Q8 -6 0 -1', '#fffbd0', null);
      },
      scale
    );
  }
}
