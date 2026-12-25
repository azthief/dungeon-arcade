import type { Ink } from '../boss/Ink';

export type CarmillaWebSkin = 'carmilla_web' | 'carmilla_snare';

export function isCarmillaWeb(skin?: string): skin is CarmillaWebSkin {
  return skin === 'carmilla_web' || skin === 'carmilla_snare';
}

export const CARMILLA_WEB = {
  diameter: 400, radiusX: 200, radiusY: 90, duration: 0.95, rise: 122,
} as const;

export function carmillaWebSize(progress: number) {
  const t = Math.min(1, Math.max(0, progress));
  const f = Math.min(1, t / 0.65);
  const width = CARMILLA_WEB.diameter * (0.13 + 0.87 * f * (2 - f));
  // The bunched silk opens into a shallow canopy, then settles onto the
  // same ellipse the players saw on the ground during the windup.
  const flat = CARMILLA_WEB.radiusY / CARMILLA_WEB.radiusX;
  return { width, height: width * (flat + 0.39 * (1 - t) ** 2) };
}

const venom = { shade: '#28133d', base: '#4dbb41', silk: '#aeff54', edge: '#f4ffac', gem: '#79ff23' };
const snare = { shade: '#380524', base: '#ff1a52', silk: '#ff7583', edge: '#ffe197', gem: '#ff093e' };
const count = 16;
const tau = Math.PI * 2;

// Follow each slightly bowed spoke for both the tied loops and moving dewdrops.
// The four cardinal weights touch the diameter, with slack between them.
function knot(i: number, u: number) {
  const a = i * tau / count;
  const theta = a + 0.052 * Math.sin(5 * a) * Math.sin(Math.PI * u);
  const r = (192 - 9 * Math.sin(6 * a) ** 2) * u;
  return { x: Math.cos(theta) * r, y: Math.sin(theta) * r };
}

// Frame zero is a single open lace. The eight small highlight passes travel
// along that same weave, so neither the mesh nor its shadow needs to rotate.
export function paintCarmillaWeb(d: Ink, skin: CarmillaWebSkin, frame = 0) {
  const grab = skin === 'carmilla_snare';
  const { shade, base, silk, edge, gem } = grab ? snare : venom;
  if (frame > 0) {
    for (let i = 0; i < count; i++) {
      const f = ((frame - 1) / 8 + i * 0.618034) % 1;
      const { x, y } = knot(i, 0.12 + 0.84 * f);
      const r = Math.sin(f * Math.PI);
      d.glow(x, y, 11, gem, 0.94 * r);
      d.oval(x, y, 2.6 * r, 2.6 * r, edge, null);
      if (i % 2 === 0) {
        const tip = knot(i, 1);
        d.glow(tip.x, tip.y, 12, edge, 0.75 * r);
      }
    }
    return;
  }

  const { c } = d;
  c.lineCap = c.lineJoin = 'round';
  const silkLine = (path: Path2D, rim: boolean) => {
    c.strokeStyle = shade + 'ac';
    c.lineWidth = rim ? 6.2 : 3.4;
    c.stroke(path);
    c.strokeStyle = rim ? base : silk + 'be';
    c.lineWidth = rim ? 4.2 : 1.65;
    c.stroke(path);
    if (rim) {
      c.strokeStyle = edge;
      c.lineWidth = 1.55;
      c.stroke(path);
    }
  };

  const spokes = new Path2D();
  const loops = new Path2D();
  const border = new Path2D();
  for (let i = 0; i < count; i++) {
    spokes.moveTo(0, 0);
    for (const u of [0.14, 0.31, 0.51, 0.73, 1]) {
      const p = knot(i, u), q = knot(i + 1, u);
      spokes.lineTo(p.x, p.y);
      const path = u === 1 ? border : loops;
      const slack = 0.435 + 0.018 * Math.sin(i * 2.7 + u * 5);
      path.moveTo(p.x, p.y);
      path.quadraticCurveTo((p.x + q.x) * slack, (p.y + q.y) * slack, q.x, q.y);
    }
  }
  silkLine(spokes, false);
  silkLine(loops, false);
  silkLine(border, true);
  for (let i = 0; i < count; i++) {
    const tip = knot(i, 1);
    const bead = knot(i, i % 2 ? 0.51 : 0.73);
    d.oval(bead.x, bead.y, 2.3, 2.3, edge, shade, 0.9);
    d.at(tip.x, tip.y, i * tau / count, () => {
      d.glow(-2, 0, 15, gem, 0.74);
      if (grab) {
        // Gilded barbs on the queen's tether instead of venom sacs.
        d.path('M7 0Q0 15 -13 17L-6 7L-17 0L-6 -7L-13 -17Q0 -15 7 0Z',
          d.grad(0, -12, 0, 24, [edge, '#b0612b', '#ffdf71', '#ac5a2f']), shade, 2);
        d.poly([5, 0, -3, -6, -12, 0, -3, 6], gem, edge, 1.5);
      } else {
        d.path('M-18 0Q5 -17 7 0Q5 17 -18 0Z',
          d.grad(0, -8, 0, 16, [edge, gem, '#158b5a']), shade, 2);
        d.oval(1, -2, 3, 1.7, '#ffffdb', null);
      }
    });
  }
  d.glow(0, 0, 35, gem, 0.82);
  d.jewel(0, 0, 11, gem);
}
