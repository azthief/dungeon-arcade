import type Phaser from 'phaser';
import type { Ink } from '../boss/Ink';
import type { BossPose } from '../boss/Pose';
import { flare } from '../boss/Spells';
import { OSSIAN_SKULLS } from '../../systems/BossTactics';

export const ossianArt = { skull: 'ossian_skull', trail: 'ossian_trail', rift: 'ossian_rift' } as const;
export const ossianSkullSize = 48;
export const ossianRift = {
  barrage: { width: 50, height: 102 },
  warp: { width: 32, height: 73 },
} as const;

// The six leading jewels on the barrage cel, in half-size, right-facing boss space.
const stalks = [[94, -117], [124, -97], [133, -60], [104, -42], [120, -13], [74, -4]] as const;
const cyan = '#40eeff', violet = '#bb74ff';

// At the same travel distance the three-shot fan has wider gaps than the
// five-shot fan. Grow into the actual gap between lanes on both clients.
export function ossianSpread(travel: number, vx: number): number {
  const { barrage, warp } = OSSIAN_SKULLS;
  const speed = Math.abs(vx);
  if (speed === warp.speed) return Math.min(1, travel / 46);
  const fan = speed === barrage.enraged.speed ? barrage.enraged : barrage.normal;
  const gap = travel * (fan.spread[1] - fan.spread[0]) / fan.speed;
  return Math.min(1, gap / (ossianSkullSize * 0.9));
}

function channel(d: Ink, x: number, y: number, u: number, color: string) {
  stalks.forEach(([sx, sy], i) => {
    const pulse = Math.min(1, Math.max(0, (u - Math.abs(i - 2.5) * 0.065) * 3.2));
    if (!pulse) return;
    const tint = i % 2 ? color : cyan;
    d.glow(sx, sy, 14 * pulse, tint, 0.85);
    flare(d, sx, sy, pulse * (6 + 4 * Math.sin(i + u * 11)), tint);
    // Two pulses run down each channel as the eye opens.
    const cx = sx - (sx - x) * 0.28, cy = y + (sy - y) * 0.32;
    const path = `M${sx} ${sy}Q${cx} ${cy} ${x} ${y}`;
    d.at(0, 0, 0, () => {
      d.c.globalAlpha *= pulse;
      d.stroke(path, tint + '44', 3);
      d.stroke(path, tint + 'bc', 0.85);
      const a = (u * 2 + i * 0.38) % 1, b = 1 - a;
      const px = b * b * sx + 2 * b * a * cx + a * a * x;
      const py = b * b * sy + 2 * b * a * cy + a * a * y;
      d.glow(px, py, 8, tint);
      d.oval(px, py, 2, 1.2, '#fffbe7', null);
    });
  });
}

export function paintOssianCharge(scene: Phaser.Scene, d: Ink, p: BossPose, z: number, illustrated: boolean) {
  const u = p.windup ?? 0;
  if (u <= 0) return;
  const warp = p.state === 'teleport_arrive';
  const pattern = warp ? 'warp' : 'barrage';
  const { forward, height } = OSSIAN_SKULLS[pattern];
  const color = p.phase === 2 ? violet : cyan;
  // Cancel the displacement of the hovering body. Shots have a fixed world height.
  const y = z - height;
  if (!warp && illustrated) channel(d, forward, y, u, color);
  const open = Math.min(1, u * 1.25);
  const w = ossianRift[pattern].width * (0.08 + 0.92 * open ** 2);
  const h = ossianRift[pattern].height * (1 - (1 - open) ** 3);
  const rift = scene.textures.exists(ossianArt.rift)
    ? scene.textures.get(ossianArt.rift).getSourceImage() as HTMLImageElement : undefined;
  const eye = () => {
    d.glow(0, 0, h * 0.42, color, 0.72);
    d.oval(0, 0, 0.19 * w, h * 0.32, '#10092a', color, 1);
    if (rift) d.c.drawImage(rift, -w / 2, -h / 2, w, h);
    // The vertical pupil contracts just before release.
    const pupil = 0.18 - 0.11 * u ** 5;
    d.at(0, 0, 0, () => {
      d.path('M0 -1 Q1 0 0 1 Q-1 0 0 -1', color, null);
      d.oval(0, 0, 0.13, 0.62, '#f0ffff', null);
    }, w * pupil * 1.6, h * 0.24);
    flare(d, 0, 0, (warp ? 19 : 31) * u ** 5, color);
  };
  d.at(forward, y, 0, eye);
  if (warp) d.at(-forward, y, 0, eye, -1, 1);
}

// Bake eight frames. The bright spine stays attached behind the skull while
// the hooked tips whip back, shedding gold and cyan fragments.
export function paintOssianTrail(d: Ink, trail: HTMLImageElement, u: number) {
  const a = u * Math.PI * 2;
  const length = 114 + 7 * Math.sin(a);
  d.at(-39, 0, 0, () => d.glow(0, 0, 1, '#690aff', 0.69), 76, 21);
  d.at(-26, 0, 0, () => d.glow(0, 0, 1, '#43cbff', 0.54), 63, 13);
  d.c.drawImage(trail, -length - 6, -23 + 2 * Math.cos(a), length, 44);
  for (let i = 0; i < 12; i++) {
    const f = (u + 0.618 * i) % 1, k = Math.sin(Math.PI * f);
    const x = -14 - 109 * f;
    const y = (i % 2 ? 1 : -1) * (6 + 10 * f + 6 * Math.sin(7 * f + 3 * i));
    d.glow(x, y, 5 * k, i % 3 ? violet : '#ffac35', 0.85);
    d.poly([x - 4 * k, y, x, y - k, x + 2 * k, y, x, y + k], i % 3 ? '#9efaff' : '#ffdf80', null);
  }
}
