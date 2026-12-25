import type Phaser from 'phaser';

export type Point = [number, number];

// Subdivide at irregular intervals. Long sections determine the silhouette,
// short sections add kinks. No gameplay RNG or frame-rate-dependent noise.
export function boltPath([x, y]: Point, [tx, ty]: Point, seed: number): Point[] {
  const dx = tx - x, dy = ty - y;
  const length = Math.hypot(dx, dy);
  const depth = Math.min(5, Math.max(2, Math.ceil(Math.log2(length / 9))));
  const points: Point[] = [[x, y]];
  function split(a: number, b: number, left: number, right: number, level: number) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const fraction = 0.37 + (seed & 255) / 980;
    const u = a + (b - a) * fraction;
    const bend = left + (right - left) * fraction
      + ((seed >>> 16) / 32768 - 1) * Math.min(0.09, (b - a) * 0.37);
    if (level > 1) split(a, u, left, bend, level - 1);
    points.push([x + u * dx - bend * dy, y + u * dy + bend * dx]);
    if (level > 1) split(u, b, bend, right, level - 1);
  }
  split(0, 1, 0, 0, depth);
  points.push([tx, ty]);
  return points;
}

export const boltLength = 448;
export const boltBreadth = (length: number) => Math.min(1.12, Math.sqrt(length / boltLength));
const variants = 4;

function makeChannel(id: number) {
  const seed = Math.imul(id + 7, 97531);
  const coarse = boltPath([0, 0], [0, boltLength], seed);
  const trunk: Point[] = [coarse[0]];
  for (let i = 1; i < coarse.length; i++) {
    const [x, y] = coarse[i - 1];
    const [nx, ny] = coarse[i];
    const kink = Math.sin(seed + i * 52) * Math.min(4, (ny - y) * 0.36);
    trunk.push([(x + nx) / 2 + kink, (y + ny) / 2], coarse[i]);
  }
  const forks: Point[][] = [];
  const twigs: Point[][] = [];
  // Forks cluster where the leader splits. The wisps start on those limbs.
  for (const i of [2, 3, 8, 9, 12, 19, 20, 24, 28]) {
    const start = coarse[i + id % 3];
    const side = i % 2 ? -1 : 1;
    const reach = 26 + 68 * Math.sin(seed + i * 37) ** 2;
    const endX = Math.max(-110, Math.min(110, start[0] + side * reach));
    const endY = Math.min(boltLength - 9, start[1] + reach * (1.02 + 0.59 * Math.cos(7 * i)));
    const fork = boltPath(start, [endX, endY], seed + i * 241);
    forks.push(fork);
    for (const fraction of [0.31, 0.69]) {
      const [x, y] = fork[Math.floor(fork.length * fraction)];
      const dx = 32 * Math.sin(seed + fraction * 97 + i * 9);
      const dy = 19 + 25 * Math.cos(i + fraction * 62) ** 2;
      twigs.push(boltPath([x, y], [x + dx, Math.min(boltLength - 7, y + dy)], 98431 * i));
    }
  }
  return { trunk, forks, twigs };
}

// Both the incoming leader and the discharge follow the same channel.
export const channels = Array.from({ length: variants }, (_, i) => makeChannel(i));
export const channelIndex = (x: number, y: number) =>
  ((Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(y), 19349663)) >>> 10) % channels.length;

export function drawLeader(
  g: Phaser.GameObjects.Graphics, x: number, y: number, p: number, outer: number, inner: number
) {
  const { trunk, forks } = channels[channelIndex(x, y)];
  const tip = y - 162 + 109 * p * p;
  const intensity = 0.46 + 0.4 * p + 0.13 * Math.cos(24 * p);
  const scale = (tip + 8) / boltLength;
  const breadth = boltBreadth(y + 8);
  const trace = (path: Point[]) => {
    g.moveTo(x + path[0][0] * breadth, -8 + path[0][1] * scale);
    for (let i = 1; i < path.length; i++) g.lineTo(x + path[i][0] * breadth, -8 + path[i][1] * scale);
  };
  g.lineStyle(10, outer, 0.22 * intensity).beginPath();
  trace(trunk);
  g.strokePath();
  g.lineStyle(3, outer, intensity).beginPath();
  trace(trunk);
  g.strokePath();
  g.lineStyle(1.25, inner, intensity).beginPath();
  trace(trunk);
  g.strokePath();
  for (let i = 0; i < forks.length; i++) {
    const pulse = 0.42 + 0.32 * Math.cos(26 * p + i * 4.5);
    g.lineStyle(1.15, inner, pulse * intensity).beginPath();
    trace(forks[i]);
    g.strokePath();
  }
  // A small corona gathers around the tip as it approaches the target.
  const r = 10 + 20 * p * intensity;
  for (let i = 1; i <= 8; i++) {
    const span = r / i;
    const thickness = 0.6 + i * 0.11;
    g.lineStyle(thickness, i >= 6 ? inner : outer, intensity * i * 0.1)
      .beginPath().moveTo(x - span, tip - 1).lineTo(x + span, tip - 1).strokePath();
  }
}
