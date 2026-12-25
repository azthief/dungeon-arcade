import type { Ink } from '../boss/Ink';
import { flare } from '../boss/Spells';
import { MAGMA_WEB } from '../../systems/EnemyTactics';

export const webTexture = 'magma_web';
export const silkTexture = 'magma_silk';
export const burstTexture = 'magma_burst';

// The eight weighted tips in the 320px source. Lace a loose outer cord
// between them so the net stays visible against the foundry's orange glow.
const tips = [[142, 11], [245, 42], [309, 126], [283, 236], [179, 309], [48, 284], [9, 181], [31, 63]];
export function paintWebHead(d: Ink, web: HTMLImageElement) {
  const size = MAGMA_WEB.diameter;
  d.at(-size / 2, -size / 2, 0, () => {
    const cord = new Path2D();
    cord.moveTo(tips[0][0], tips[0][1]);
    for (let i = 0; i < tips.length; i++) {
      const [x, y] = tips[i];
      const [nx, ny] = tips[(i + 1) % tips.length];
      cord.quadraticCurveTo((x + nx) * 0.39 + 35, (y + ny) * 0.39 + 35, nx, ny);
    }
    const c = d.c;
    c.fillStyle = '#3b080ba6';
    c.fill(cord);
    c.shadowBlur = 5;
    c.shadowColor = '#1b0307';
    c.lineWidth = 11;
    c.strokeStyle = '#3b0a06';
    c.stroke(cord);
    c.lineWidth = 5;
    c.strokeStyle = '#ffbf58';
    c.stroke(cord);
    c.drawImage(web, 0, 0, 320, 320);
    c.shadowBlur = 0;
    for (const [x, y] of tips) {
      d.glow(x, y, 18, '#ff5700');
      d.oval(x, y, 5, 5, '#fff6c4', null);
    }
  }, size / 320);
}

// Gather silk between the mandibles. Two incandescent knots mark the split.
export function paintWebCharge(d: Ink, web: HTMLImageElement, u: number) {
  const r = 7 + u * 13;
  d.glow(0, 0, 26 + 18 * u, '#ff4708', 0.46 + 0.5 * u);
  d.at(0, 0, (u - 1) * 1.8, () => d.c.drawImage(web, -r, -r, 2 * r, 2 * r));
  for (let i = 0; i < 10; i++) {
    const t = (u + i * 0.618) % 1;
    d.at(0, 0, i * 2.4 + t * 1.7, () => {
      d.c.globalAlpha = Math.sin(Math.PI * t);
      const x = 37 - 26 * t;
      d.stroke(`M${x} 0 Q${x - 8} -8 3 0`, '#ffb942', 1);
      d.glow(x, 0, 6, '#ff540a');
      d.oval(x, 0, 1.8, 1.3, '#fff4ae', '#ff6224', 0.8);
    });
  }
  for (const side of [-1, 1]) {
    const y = side * (2 + 6 * u);
    d.glow(3, y, 8, '#ff7b0c', 0.7);
    flare(d, 3, y, 2 + 5 * u ** 3, '#fff5a4', side * 0.28);
  }
}

// Silk peels away from the rim, leaving hot beads on the thinning threads.
// Baked into eight frames, shared by all the nets on screen.
export function paintWebTrail(d: Ink, silk: HTMLImageElement, u: number) {
  d.at(-37, 0, 0, () => d.glow(0, 0, 1, '#ff5100', 0.56), 68, 19);
  d.c.drawImage(silk, -119, -23, 111, 46);
  for (let i = 0; i < 9; i++) {
    const p = (i * 0.618 + u) % 1;
    const x = -14 - 97 * p;
    const side = i % 2 ? 1 : -1;
    const y = side * (15 + 6 * Math.sin(i * 4 + p * 5)) + p * p * 16;
    d.at(0, 0, 0, () => {
      d.c.globalAlpha = Math.sin(p * Math.PI);
      d.stroke(`M-12 ${side * 12} Q-37 ${side * 4} ${x} ${y}`, '#ffbf6f', 0.8);
      d.glow(x, y, 5, '#ff6306');
      d.oval(x, y, 2.3 - p, 1.5, '#fff5a4', '#ff6306', 1);
    });
  }
}
