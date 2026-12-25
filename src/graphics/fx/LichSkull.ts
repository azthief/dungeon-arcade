import type Phaser from 'phaser';
import type { Ink } from '../boss/Ink';
import type { BossPose } from '../boss/Pose';
import { flare } from '../boss/Spells';
import { LICH_VOLLEY } from '../../systems/BossTactics';

export const lichArt = { skull: 'lich_skull', trail: 'lich_trail', seal: 'lich_seal' } as const;
export const lichSealSize = 88;
export const lichSkullSize = 46;
const mint = '#' + LICH_VOLLEY.normal.color.toString(16);
const violet = '#' + LICH_VOLLEY.enraged.color.toString(16);

// Use the boss's pose clock for the whole windup, including on a remote client.
// The staff bobs with the painted cel, but the portal stays on the launch point.
export function paintLichCharge(scene: Phaser.Scene, d: Ink, p: BossPose, illustrated: boolean) {
  const u = p.windup ?? 0;
  if (u <= 0) return;
  const { spread, scale } = p.phase === 2 ? LICH_VOLLEY.enraged : LICH_VOLLEY.normal;
  const color = p.phase === 2 ? violet : mint;
  const x = LICH_VOLLEY.forward, y = -LICH_VOLLEY.height;
  if (illustrated) {
    const sx = 111, sy = -143 + 3 * Math.sin(p.t * 3.2) - 5 * u;
    const flow = Math.min(1, 7 * u);
    for (const side of [-1, 1]) {
      const cx = 118 + side * (10 + 10 * Math.sin(12 * u)), cy = -61 + side * 12;
      // Trace the first part of the curve as the spell leaves the staff.
      const tx = sx + (cx - sx) * flow, ty = sy + (cy - sy) * flow;
      const ex = tx * (1 - flow) + flow * (cx + (x - cx) * flow);
      const ey = ty * (1 - flow) + flow * (cy + (y - cy) * flow);
      const arc = `M${sx} ${sy}Q${tx} ${ty} ${ex} ${ey}`;
      const tint = side > 0 ? color : mint;
      d.stroke(arc, tint + '36', 4 + 3 * u);
      d.stroke(arc, tint + 'd0', 0.7 + u);
      for (let i = 0; i < 3; i++) {
        const a = (u * 1.6 + (i + 0.2 * side + 1) / 3) % 1, b = 1 - a;
        if (a > flow) continue;
        const px = sx * b * b + 2 * cx * a * b + x * a * a;
        const py = sy * b * b + 2 * cy * a * b + y * a * a;
        d.glow(px, py, 9, tint);
        flare(d, px, py, 3 + 3 * u, tint);
      }
    }
  }

  const open = Math.min(1, (u - 0.1) * 1.5);
  if (open <= 0) return;
  const radius = lichSealSize * scale * 0.5 * (1 - (1 - open) ** 2);
  d.at(x, y, 0, () => {
    d.c.globalAlpha *= Math.min(1, open * 4);
    d.glow(0, 0, radius * 1.35, color, 0.6);
    d.oval(0, 0, radius * 0.54, radius * 0.54, '#160e2bea', color, 1.5);
    if (scene.textures.exists(lichArt.seal)) {
      const seal = scene.textures.get(lichArt.seal).getSourceImage() as HTMLImageElement;
      d.c.drawImage(seal, -radius, -radius, radius * 2, radius * 2);
    }
    d.glow(0, 0, radius * 0.5, mint, 0.85);
    if (scene.textures.exists(lichArt.skull)) {
      const skull = scene.textures.get(lichArt.skull).getSourceImage() as HTMLImageElement;
      const size = lichSkullSize * 0.68 * u;
      d.c.drawImage(skull, -size / 2, -size / 2, size, size);
    }
    // Light one point along the leading rim per outgoing skull.
    for (let i = 0; i < spread.length; i++) {
      const a = (i / (spread.length - 1) - 0.5) * 2.16;
      const light = Math.min(1, Math.max(0, (u - 0.26 - 0.065 * i) * 5));
      if (!light) continue;
      const px = Math.cos(a) * radius * 0.82, py = Math.sin(a) * radius * 0.82;
      d.glow(px, py, 12 * light, color, 1);
      flare(d, px, py, 8 * light, color, Math.PI / 2);
    }
  });
}

// Baked once into the eight wake frames. Keep the bright core behind the jaw.
export function paintLichTrail(d: Ink, trail: HTMLImageElement, u: number) {
  const wave = Math.sin(u * Math.PI * 2);
  d.at(-43, 0, 0, () => d.glow(0, 0, 1, '#20f3c2', 0.37), 61, 17);
  d.c.drawImage(trail, -118, -25 + wave * 2, 114, 48);
  for (const side of [-1, 1]) {
    const y = side * 10;
    const thread = d.grad(-112, 0, 98, 0, ['#ad64ff00', '#ad64ffb0', '#7dffe9', '#beffef00']);
    d.stroke(`M-114 ${y} Q-96 ${-y + wave * 8} -72 ${y * 0.5} T-33 ${y + 5 * wave} Q-15 ${-y} -8 0`, thread, 1.2);
  }
  for (let i = 0; i < 13; i++) {
    const f = (u + i * 0.618034) % 1;
    const x = -16 - 105 * f, y = (9 + 12 * f) * Math.sin(i * 17 + f * 5);
    const color = i % 3 ? mint : violet;
    const r = Math.sin(f * Math.PI);
    d.glow(x, y, 5 * r, color);
    d.oval(x, y, 2.2 * r, r, i % 3 ? '#adfff2' : '#e6c3ff', null);
  }
}
