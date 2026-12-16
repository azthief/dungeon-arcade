import Phaser from 'phaser';
import { animateSpell, electricBurst, flare } from './SpellEffects';

type Point = [number, number];
export type Lightning = { t: 'lightning'; path: Point[]; color: number; thrust?: boolean };

// Endpoints come from the actual host target selection. Rebuild only the
// interior of each branch on the animation clock, with no gameplay RNG.
export function boltPath([x, y]: Point, [tx, ty]: Point, frame: number): Point[] {
  const dx = tx - x,
    dy = ty - y,
    d = Math.max(1, Math.hypot(dx, dy));
  const n = Math.min(32, Math.max(5, Math.ceil(d / 13)));
  const points: Point[] = [[x, y]];
  for (let i = 1; i < n; i++) {
    const u = i / n;
    const bend =
      (Math.sin(i * 1.9 + frame * 2.1) + 0.65 * Math.cos(i * 4.9 + frame + x)) *
      Math.min(d * 0.1, 13) *
      Math.sin(Math.PI * u);
    points.push([x + dx * u - (dy * bend) / d, y + dy * u + (dx * bend) / d]);
  }
  points.push([tx, ty]);
  return points;
}

export function showLightning(scene: Phaser.Scene, ev: Lightning) {
  const { path, color, thrust } = ev;
  if (path.length < 2) return;
  const g = scene.add.graphics().setName('spell:chain').setDepth(5088).setBlendMode(Phaser.BlendModes.ADD);
  function trace(pts: Point[], width: number, shade: number, alpha: number) {
    g.lineStyle(width, shade, alpha);
    g.beginPath();
    g.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]);
    g.strokePath();
  }
  const ms = thrust ? 230 : 460;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i];
    flare(scene, x, y, color, 99, ms * 0.78);
    electricBurst(scene, x, y, thrust ? 65 : 89);
  }
  let last = -1;
  animateSpell(scene, ms, [g], (p) => {
    const frame = Math.floor((p * ms) / 49);
    g.setAlpha((1 - p ** 1.4) * (0.88 + 0.12 * Math.cos(32 * p)));
    if (frame === last) return;
    last = frame;
    g.clear();
    for (let i = 1; i < path.length; i++) {
      const pts = boltPath(path[i - 1], path[i], frame + i);
      trace(pts, 19, color, 0.12);
      trace(pts, 9, color, 0.37);
      trace(pts, 4, color, 0.89);
      trace(pts, 1.85, 0xffffff, 1);
      for (let j = 2; j < pts.length - 1; j += 5) {
        const [px, py] = pts[j],
          [nx, ny] = pts[j + 1];
        const sign = j % 2 === 0 ? 1 : -1;
        const fork = boltPath(
          [px, py],
          [nx + sign * 14, ny + sign * (22 + 8 * Math.sin(j * 5 + frame))],
          frame + j
        );
        trace(fork, 4, color, 0.38);
        trace(fork, 1.1, 0xe8f6ff, 0.87);
      }
    }
  });
}
