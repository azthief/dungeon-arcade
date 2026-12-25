import type Phaser from 'phaser';
import type { Ink } from '../boss/Ink';
import { flare } from '../boss/Spells';
import { IGNIS_ORB, IGNIS_SCALE, IGNIS_VENT } from '../../systems/BossTactics';

export const ignisOrbArt = {
  orb: 'ignis_orb', trail: 'ignis_orb_trail', burst: 'ignis_orb_burst',
} as const;
export const ignisOrbSize = 46;
const tau = Math.PI * 2;

// World pixels relative to the muzzle. Each stream feeds one bright bead,
// then the beads collapse into the same point from which the shots depart.
export function paintIgnisCharge(scene: Phaser.Scene, d: Ink, count: 3 | 5, u: number) {
  const ventX = IGNIS_ORB.forward + IGNIS_VENT.x * IGNIS_SCALE;
  const ventY = IGNIS_ORB.height + IGNIS_VENT.y * IGNIS_SCALE;
  const heat = Math.min(1, u * 3);
  const seal = u ** 8;
  const { vy, speed } = IGNIS_ORB[count];
  const tail = scene.textures.exists(ignisOrbArt.trail)
    ? scene.textures.get(ignisOrbArt.trail).getSourceImage() as HTMLImageElement : undefined;
  d.c.imageSmoothingQuality = 'high';
  const channel = `M${ventX} ${ventY} Q3 -20 0 0`;
  d.glow(ventX, ventY, 35, '#ff5607', 0.76 * heat);
  d.stroke(channel, '#e03805', 1 + heat * 10);
  d.stroke(channel, '#ffbe23', 1 + heat * 6);
  d.stroke(channel, '#fffcd2', 1 + heat * 2);
  d.glow(0, 0, 36 + 39 * u, '#ff4502', 0.86);
  for (const drift of vy) {
    const a = -Math.atan2(drift, speed) * 3.25;
    const tremor = Math.sin(17 * u + drift);
    const reach = (46 + 14 * heat + tremor * 3) * (1 - seal);
    d.at(0, 0, a, () => {
      d.c.globalAlpha *= heat;
      d.at(-reach, 0, 0.08 * tremor, () => {
        d.glow(0, 0, 22, '#ff4b00', 0.9);
        if (tail) d.at(reach, 0, 0, () => d.c.drawImage(tail, 0, -8, reach, 16), -1, 1);
        // The jet thickens into a hot, glassy droplet with a cooling red lip.
        d.path('M-10 1C-8 -12 2 -9 15 -2Q6 -2 10 3C3 2 -3 14 -10 1Z',
          d.metal(-8, 16, ['#ff7214', '#ffbd17', '#c91c02', '#4b1012']), '#7b1b08', 1);
        d.path('M-8 2C-6 -11 3 -5 10 -3Q6 -3 3 1Q3 -1 1 0Q-4 7 -8 2Z',
          d.metal(-6, 10, ['#fffbe6', '#ffff88', '#ff8800']), null);
        d.stroke('M-6 0Q-4 -4 0 -4', '#fffdef', 1.8);
        d.stroke('M-8 4Q-4 10 2 5', '#ff8226', 1);
      }, 0.55 + 0.42 * heat);
    });
  }
  for (let i = 0; i < 19; i++) {
    const t = (u * 1.7 + i * 0.618) % 1;
    const r = 76 - t * 53;
    d.at(0, 0, i * 2.4 + 0.4 * t, () => {
      d.c.globalAlpha *= heat * Math.sin(t * Math.PI);
      d.glow(r, 0, 6, '#ff5905');
      d.path(`M${r} -1.3l7 1.3 -7 1.3 -2 -1.3Z`, '#ffd663', null);
    });
  }
  const size = 9 + (ignisOrbSize - 9) * (1 - (1 - u) ** 2);
  if (scene.textures.exists(ignisOrbArt.orb)) {
    const orb = scene.textures.get(ignisOrbArt.orb).getSourceImage() as HTMLImageElement;
    d.at(0, 0, 0, () => d.c.drawImage(orb, -size / 2, -size / 2, size, size), -1, 1);
  }
  flare(d, 0, 0, 2 + 39 * seal, '#ffbd2b');
}

// Bake an eight-frame loop once per texture. Streamers shear off the jet,
// lifting sparks above the wake while the heavier slag drops beneath it.
export function paintIgnisOrbTrail(d: Ink, trail: HTMLImageElement, u: number) {
  const a = tau * u;
  d.at(-38, 0, 0, () => d.glow(0, 0, 1, '#ff4700', 0.65), 87, 23);
  d.glow(0, 0, 40, '#ff730d', 0.79 + Math.sin(a) * 0.13);
  d.c.imageSmoothingQuality = 'high';
  const length = 112 + Math.sin(a) * 7;
  const half = 14 + 1.5 * Math.cos(a);
  d.c.drawImage(trail, -length - 8, -half, length, 2 * half);
  for (let i = 0; i < 18; i++) {
    const t = (u + i * 0.618) % 1;
    const k = Math.sin(Math.PI * t);
    const slag = i % 4 === 0;
    const side = i % 2 ? -1 : 1;
    const x = -9 - (76 + 36 * Math.cos(i * 4)) * t;
    const y = side * (11 + 6 * Math.sin(i * 5) + 6 * k) + (slag ? 23 : -16) * t * t;
    d.at(x, y, slag ? i + 4 * t : 0.2 * t, () => {
      d.glow(0, 0, 7, '#ff4406', 0.82);
      if (slag) {
        d.poly([-4, 0, -2, -2, 2, -3, 3, 1, -1, 2], '#271321', '#fc6709', 1);
        d.stroke('M-3 0L-1 -1L1 1', '#ffba31', 0.9);
      } else {
        d.path('M-3 0Q-1 -2 2 -1L12 0L1 1Q-2 2 -3 0', '#ff6704', null);
        d.oval(0, 0, 2.3, 0.86, '#fff5a3', null);
      }
    }, k);
  }
}
