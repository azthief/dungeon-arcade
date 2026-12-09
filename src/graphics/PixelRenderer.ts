/**
 * Crisp pixel-art drawing helper for offscreen canvases.
 * Works on a virtual pixel grid scaled cleanly by `scale` (default 2x)
 * so every silhouette has sharp arcade pixel edges and dark fantasy shading.
 */
export class PixelCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  public readonly scale: number;

  constructor(pixelWidth: number, pixelHeight: number, scale = 2) {
    this.scale = scale;
    this.canvas = document.createElement('canvas');
    this.canvas.width = pixelWidth * scale;
    this.canvas.height = pixelHeight * scale;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create 2D context');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
  }

  public rect(x: number, y: number, w: number, h: number, color: string): void {
    const s = this.scale;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x) * s, Math.round(y) * s, Math.round(w) * s, Math.round(h) * s);
  }

  public px(x: number, y: number, color: string): void {
    const s = this.scale;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x) * s, Math.round(y) * s, s, s);
  }

  public outlinedRect(x: number, y: number, w: number, h: number, fill: string, outline = '#120a10'): void {
    this.rect(x - 1, y, w + 2, h, outline);
    this.rect(x, y - 1, w, h + 2, outline);
    this.rect(x, y, w, h, fill);
  }

  public circle(cx: number, cy: number, r: number, color: string): void {
    const r2 = r * r;
    this.ctx.fillStyle = color;
    const s = this.scale;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        if (dx * dx + dy * dy <= r2) {
          this.ctx.fillRect(Math.round(cx + dx) * s, Math.round(cy + dy) * s, s, s);
        }
      }
    }
  }

  public line(x0: number, y0: number, x1: number, y1: number, color: string, thickness = 1): void {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      this.rect(ix0 - Math.floor(thickness / 2), iy0 - Math.floor(thickness / 2), thickness, thickness, color);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  public slashArc(
    cx: number,
    cy: number,
    radius: number,
    startDeg: number,
    endDeg: number,
    innerColor: string,
    outerColor: string,
    thickness = 4
  ): void {
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const deg = startDeg + (endDeg - startDeg) * t;
      const rad = (deg * Math.PI) / 180;
      const fadeThick = Math.max(1, Math.round(thickness * Math.sin(t * Math.PI)));
      for (let r = radius - fadeThick; r <= radius; r++) {
        const px = cx + Math.cos(rad) * r;
        const py = cy + Math.sin(rad) * r * 0.72;
        this.px(px, py, r >= radius - 1 ? outerColor : innerColor);
      }
    }
  }
}
