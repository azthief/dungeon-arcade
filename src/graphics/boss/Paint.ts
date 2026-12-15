import { Ink } from './Ink';
import type { BossPose } from './Pose';
import { minotaur, mimic, gargoyle } from './Guardians';
import { beast } from './Beasts';
import { ossian, arachne, vesper } from './Monsters';
import { ashvael, malakor } from './Eclipse';
import { ignis } from './Forge';

export function paintBoss(d: Ink, p: BossPose): void {
  if ('tongue' in p && p.phase === 2) {
    // Keep the rage tell attached to the body during jumps, above the floor ring.
    const shade = p.kind === 'gargoyle' && p.state === 'stone_guard' ? '#80ccff' : '#ff2942';
    d.glow(0, -53, 84, shade, 0.48);
    for (let i = 0; i < 12; i++) {
      const rise = (p.t * 0.72 + i * 0.37) % 1;
      const x = (43 + Math.sin(i * 5 + p.t * 3) * 16) * (i % 2 ? 1 : -1);
      d.at(x, -11 - rise * 114, Math.sin(i + p.t) * 0.25, () => {
        d.c.globalAlpha *= Math.sin(rise * Math.PI);
        d.poly([-2, 0, 0, -10, 2, 0, 0, 4], shade, null);
        d.glow(0, 0, 7, shade);
      });
    }
  }
  switch (p.kind) {
    case 'malakor':
      return malakor(d, p);
    case 'minotaur':
      return minotaur(d, p);
    case 'mimic':
      return mimic(d, p);
    case 'gargoyle':
      return gargoyle(d, p);
    case 'cerberus':
    case 'griffin':
    case 'chimera':
      return beast(d, p);
    case 'ossian':
      return ossian(d, p);
    case 'arachne':
      return arachne(d, p);
    case 'vesper':
      return vesper(d, p);
    case 'corona':
    case 'archdemon':
      return ashvael(d, p);
    case 'ignis':
      return ignis(d, p);
  }
}
